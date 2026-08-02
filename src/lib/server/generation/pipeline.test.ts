/** @vitest-environment node */
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createTestPostgres } from '@/lib/test-postgres';
import { GenerationPipeline, CancelledError } from './pipeline';
import { ProviderError } from './provider';
import { GenerationRepository, LeaseLostError, type GenerationDatabase } from './repository';
import type { GenerationProvider, Lease, ProviderChunk, ProviderRequest } from './types';

const pools: Array<{ end(): Promise<void> }> = [];
afterEach(async () => { while (pools.length) await pools.pop()!.end(); });

class FakeProvider implements GenerationProvider {
  calls: ProviderRequest[] = [];
  constructor(private readonly handlers: Partial<Record<ProviderRequest['stage'], () => AsyncIterable<ProviderChunk>>>) {}
  stream(request: ProviderRequest) {
    this.calls.push(request);
    const handler = this.handlers[request.stage];
    if (!handler) throw new Error(`Unexpected stage ${request.stage}`);
    return handler();
  }
}
const chunks = (...values: string[]) => async function* () { for (const value of values) yield { text: value }; yield { usage: { inputTokens: 100, outputTokens: 50 } }; };
const failure = (error: Error) => async function* () { throw error; };

async function setup(mode: 'source_html' | 'direct_html' = 'source_html', stage = 'queued', source = '', html = '', sourceProvider: 'chat' | 'gemini' = 'gemini', htmlProvider: 'chat' | 'gemini' = 'gemini') {
  const test = await createTestPostgres();
  pools.push(test.pool);
  const userId = randomUUID(), sessionId = randomUUID(), requestId = randomUUID(), assistantId = randomUUID(), runId = randomUUID(), jobId = randomUUID();
  await test.pool.query('INSERT INTO users(id) VALUES($1)', [userId]);
  await test.pool.query("INSERT INTO chat_sessions(id,user_id,title,message_count) VALUES($1,$2,'session',2)", [sessionId, userId]);
  await test.pool.query("INSERT INTO messages(id,user_id,session_id,ordinal,role,status,content,completed_at) VALUES($1,$2,$3,0,'user','completed','Explain queues',now())", [requestId, userId, sessionId]);
  await test.pool.query("INSERT INTO messages(id,user_id,session_id,ordinal,role,status,content) VALUES($1,$2,$3,1,'assistant','pending','')", [assistantId, userId, sessionId]);
  await test.pool.query(`INSERT INTO generation_runs(id,user_id,session_id,request_message_id,assistant_message_id,client_request_id,request_fingerprint,kind,mode,status,stage,source_provider,source_model,html_provider,html_model,preamble_provider,preamble_model,reasoning_effort,configuration,source_content,html_content) VALUES($1,$2,$3,$4,$5,'request','${'a'.repeat(64)}',$6,$6,'pending',$7,$11,'source-model',$12,'html-model','gateway','preamble-model','medium',$8::jsonb,$9,$10)`, [runId, userId, sessionId, requestId, assistantId, mode, stage, JSON.stringify({ sourcePrompt: 'source', directPrompt: 'direct', htmlPrompt: 'html', profilePrompt: '', language: 'en-US' }), source || null, html || null, sourceProvider, htmlProvider]);
  await test.pool.query("INSERT INTO generation_jobs(id,user_id,run_id,job_type) VALUES($1,$2,$3,'generation')", [jobId, userId, runId]);
  const repository = new GenerationRepository(test.pool as GenerationDatabase);
  const lease = await repository.claim('worker', 30_000) as Lease;
  return { pool: test.pool, repository, lease, userId, runId, assistantId };
}

async function runPipeline(setupResult: Awaited<ReturnType<typeof setup>>, provider: FakeProvider) {
  const pipeline = new GenerationPipeline(setupResult.pool as GenerationDatabase, setupResult.repository, provider, { checkpointBytes: 1, checkpointMs: 0 });
  await pipeline.run(setupResult.lease, new AbortController().signal);
  return pipeline;
}

const validHtml = '<!doctype html><html><body>Hello durable world</body></html>';

describe('GenerationPipeline', () => {
  it('completes source to HTML with ordered durable events and exactly-once exposure', async () => {
    const state = await setup();
    const provider = new FakeProvider({ source: chunks('source words'), html: chunks(validHtml), preamble: chunks('{Intro}{Queue title}') });
    const pipeline = await runPipeline(state, provider);
    const rows = await state.pool.query('SELECT status,stage FROM generation_runs WHERE id=$1', [state.runId]);
    expect(rows.rows[0]).toEqual({ status: 'completed', stage: 'completed' });
    const billed=(await state.pool.query('SELECT points_used FROM quota_daily WHERE user_id=$1',[state.userId])).rows[0];
    expect(billed.points_used).toBeGreaterThan(0);
    expect((await state.pool.query('SELECT status,content,source_content FROM messages WHERE id=$1', [state.assistantId])).rows[0]).toEqual({ status: 'completed', content: validHtml, source_content: 'source words' });
    expect((await state.pool.query('SELECT status FROM generation_jobs WHERE id=$1', [state.lease.jobId])).rows[0].status).toBe('completed');
    const events = await state.repository.getEvents(state.userId, state.runId, 0);
    expect(events.map((event) => event.sequence)).toEqual(events.map((_, index) => index + 1));
    expect(events.at(-1)?.type).toBe('completed');
    expect(Number((await state.pool.query('SELECT count(*) AS count FROM learning_exposure_events')).rows[0].count)).toBeGreaterThan(0);
    await expect((pipeline as unknown as { complete(lease: Lease, html: string, source: string, context: unknown): Promise<void> }).complete(state.lease, validHtml, 'source words', {})).rejects.toBeInstanceOf(LeaseLostError);
  });

  it('completes direct HTML without invoking source or HTML formatting stages', async () => {
    const state = await setup('direct_html');
    const provider = new FakeProvider({ direct: chunks(validHtml), preamble: chunks('{Intro}{Title}') });
    await runPipeline(state, provider);
    expect(provider.calls.map((call) => call.stage).sort()).toEqual(['direct', 'preamble'].sort());
    expect(provider.calls.find((call) => call.stage === 'direct')?.provider).toBe('gemini');
    expect((await state.pool.query('SELECT status FROM generation_runs WHERE id=$1', [state.runId])).rows[0].status).toBe('completed');
  });

  it('routes each durable stage through its persisted provider', async () => {
    const state = await setup('source_html', 'queued', '', '', 'gemini', 'chat');
    const provider = new FakeProvider({ source: chunks('source'), html: chunks(validHtml), preamble: chunks('{Intro}{Title}') });
    await runPipeline(state, provider);
    expect(provider.calls.find((call) => call.stage === 'source')?.provider).toBe('gemini');
    expect(provider.calls.find((call) => call.stage === 'html')?.provider).toBe('chat');
  });

  it('routes direct HTML through the persisted HTML provider', async () => {
    const state = await setup('direct_html', 'queued', '', '', 'gemini', 'chat');
    const provider = new FakeProvider({ direct: chunks(validHtml), preamble: chunks('{Intro}{Title}') });
    await runPipeline(state, provider);
    expect(provider.calls.find((call) => call.stage === 'direct')?.provider).toBe('chat');
  });

  it('degrades preamble failure and still completes the main answer', async () => {
    const state = await setup();
    const provider = new FakeProvider({ source: chunks('source'), html: chunks(validHtml), preamble: failure(new ProviderError('preamble failed', true)) });
    await runPipeline(state, provider);
    expect((await state.pool.query('SELECT status,preamble_status FROM generation_runs WHERE id=$1', [state.runId])).rows[0]).toEqual({ status: 'completed', preamble_status: 'degraded' });
  });

  it('terminates invalid HTML as failed', async () => {
    const state = await setup();
    const provider = new FakeProvider({ source: chunks('source'), html: chunks('invalid'), preamble: chunks('{Intro}{Title}') });
    const pipeline = new GenerationPipeline(state.pool as GenerationDatabase, state.repository, provider, { checkpointBytes: 1 });
    let error: unknown;
    try { await pipeline.run(state.lease, new AbortController().signal); } catch (caught) { error = caught; }
    expect(error).toBeInstanceOf(ProviderError);
    await pipeline.terminate(state.lease, error);
    expect((await state.pool.query('SELECT status FROM generation_runs WHERE id=$1', [state.runId])).rows[0].status).toBe('failed');
  });

  it('retries source with reset then completes', async () => {
    const state = await setup();
    const firstProvider = new FakeProvider({ source: failure(new ProviderError('retry source', true)), preamble: chunks('{Intro}{Title}') });
    const firstPipeline = new GenerationPipeline(state.pool as GenerationDatabase, state.repository, firstProvider, { checkpointBytes: 1 });
    let error: unknown;
    try { await firstPipeline.run(state.lease, new AbortController().signal); } catch (caught) { error = caught; }
    await state.repository.retry(state.lease, error as Error, 0);
    const secondLease = await state.repository.claim('worker-2', 30_000) as Lease;
    const secondProvider = new FakeProvider({ source: chunks('source after retry'), html: chunks(validHtml), preamble: chunks('{Intro}{Title}') });
    await runPipeline({ ...state, lease: secondLease }, secondProvider);
    const events = await state.repository.getEvents(state.userId, state.runId, 0);
    expect(events.some((event) => event.type === 'reset' && event.payload.stage === 'source')).toBe(true);
  });

  it('retries HTML without calling source again', async () => {
    const state = await setup('source_html', 'html', 'saved source', 'partial html');
    await state.pool.query('UPDATE generation_jobs SET attempt_count=1 WHERE id=$1', [state.lease.jobId]);
    const provider = new FakeProvider({ html: chunks(validHtml), preamble: chunks('{Intro}{Title}') });
    await runPipeline({ ...state, lease: { ...state.lease, attempt: 2 } }, provider);
    expect(provider.calls.map((call) => call.stage)).not.toContain('source');
    expect(provider.calls.find((call) => call.stage === 'html')?.provider).toBe('gemini');
  });

  it('cancels during streaming and persists cancelled state', async () => {
    const state = await setup();
    const provider = new FakeProvider({
      source: async function* () { yield { text: 'first' }; await state.repository.cancel(state.userId, state.runId); yield { text: 'second' }; },
      preamble: chunks('{Intro}{Title}'),
    });
    const pipeline = new GenerationPipeline(state.pool as GenerationDatabase, state.repository, provider, { checkpointBytes: 1 });
    let error: unknown;
    try { await pipeline.run(state.lease, new AbortController().signal); } catch (caught) { error = caught; }
    expect(error).toBeInstanceOf(CancelledError);
    await pipeline.terminate(state.lease, error);
    expect((await state.pool.query('SELECT status FROM generation_runs WHERE id=$1', [state.runId])).rows[0].status).toBe('cancelled');
    expect((await state.pool.query('SELECT source_content FROM generation_runs WHERE id=$1', [state.runId])).rows[0].source_content).toBe('first');
  });
});
