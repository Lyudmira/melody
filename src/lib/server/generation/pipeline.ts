import 'server-only';
import { extractHtmlEnvelope } from '@/components/HtmlPreview/source/extractHtmlEnvelope';
import { buildDirectHtmlCompletionBody } from '@/lib/direct-html-generation';
import { buildHtmlCompletionBody } from '@/lib/html-generation';
import { injectFlashThinkingInstruction } from '@/lib/flash-thinking';
import { buildPreambleCompletionBody, parsePreambleEnvelope } from '@/lib/preamble-generation';
import { buildSourceCompletionBody } from '@/lib/source-generation';
import { recordWordExposuresInTransaction } from '@/lib/lexicon';
import { settleGenerationCharge } from '@/lib/server/billing/metering';
import { tokenizeWords } from '@/lib/tokenize';
import { searchContext, searchWeb } from '@/lib/web-search';
import type { UsageDatabase } from '@/lib/usage';
import { GenerationRepository, LeaseLostError } from './repository';
import { ProviderError } from './provider';
import type { GenerationProvider, Lease, ProviderUsage } from './types';

export class CancelledError extends Error {}
type Context={mode:'direct_html'|'source_html';stage:string;source:string;html:string;preamble:string;firstTurn:boolean;question:string;messages:Array<{role:'assistant'|'user';content:string}>;sourceProvider:'chat'|'gemini';sourceModel:string;htmlProvider:'chat'|'gemini';htmlModel:string;preambleModel:string;reasoning:'low'|'medium'|'high';webSearch:boolean;configuration:{sourcePrompt:string;directPrompt:string;htmlPrompt:string;profilePrompt:string;language:string};cancel:boolean};
export interface PipelineOptions { checkpointBytes?:number; checkpointMs?:number; webSearch?:typeof searchWeb }

export class GenerationPipeline {
  private readonly checkpointBytes:number; private readonly checkpointMs:number;
  private readonly usageByStage = new Map<string, ProviderUsage>();
  constructor(private readonly database:UsageDatabase,private readonly repository:GenerationRepository,private readonly provider:GenerationProvider,options:PipelineOptions={}){this.checkpointBytes=options.checkpointBytes??4096;this.checkpointMs=options.checkpointMs??500;this.webSearch=options.webSearch??searchWeb;}
  private readonly webSearch:typeof searchWeb;
  private async context(lease:Lease):Promise<Context>{ const row=await this.database.query<{mode:'direct_html'|'source_html';stage:string;source_content:string|null;html_content:string|null;preamble_content:string|null;source_provider:'chat'|'gemini';source_model:string;html_provider:'chat'|'gemini';html_model:string;preamble_model:string;reasoning_effort:'low'|'medium'|'high';web_search:boolean;configuration:Context['configuration'];cancel_requested_at:Date|string|null;request_message_id:string;session_id:string}>(`SELECT mode,stage,source_content,html_content,preamble_content,source_provider,source_model,html_provider,html_model,preamble_model,reasoning_effort,web_search,configuration,cancel_requested_at,request_message_id,session_id FROM generation_runs WHERE id=$1 AND user_id=$2`,[lease.runId,lease.userId]); if(!row.rows[0])throw new LeaseLostError(); const value=row.rows[0]; const messages=await this.database.query<{role:'assistant'|'user';content:string}>('SELECT role,COALESCE(source_content,content) AS content FROM messages WHERE user_id=$1 AND session_id=$2 AND ordinal<=(SELECT ordinal FROM messages WHERE id=$3) ORDER BY ordinal',[lease.userId,value.session_id,value.request_message_id]); return {mode:value.mode,stage:value.stage,source:value.source_content??'',html:value.html_content??'',preamble:value.preamble_content??'',firstTurn:messages.rows.filter(m=>m.role==='user').length===1,question:messages.rows.at(-1)?.content??'',messages:messages.rows,sourceProvider:value.source_provider,sourceModel:value.source_model,htmlProvider:value.html_provider,htmlModel:value.html_model,preambleModel:value.preamble_model,reasoning:value.reasoning_effort,webSearch:value.web_search,configuration:value.configuration,cancel:value.cancel_requested_at!==null}; }
  private async cancelled(lease:Lease){const result=await this.database.query<{cancel_requested_at:Date|string|null}>('SELECT cancel_requested_at FROM generation_runs WHERE id=$1 AND lease_token=$2 AND lease_version=$3',[lease.runId,lease.token,lease.version]);if(!result.rows[0])throw new LeaseLostError();return result.rows[0].cancel_requested_at!==null;}
  private async streamStage(lease:Lease,stage:'source'|'html'|'direct'|'preamble',body:unknown,initial:string,onFlush:(full:string,delta:string)=>Promise<void>,signal:AbortSignal,provider?:'chat'|'gemini'|'gateway'){let full=initial,pending='',last=Date.now();for await(const chunk of this.provider.stream({stage,provider,body,signal})){if(await this.cancelled(lease))throw new CancelledError();if(chunk.usage){this.usageByStage.set(stage,chunk.usage);continue;}const text=chunk.text??'';if(!text)continue;full+=text;pending+=text;if(pending.length>=this.checkpointBytes||Date.now()-last>=this.checkpointMs){const delta=pending;pending='';last=Date.now();await onFlush(full,delta);}}if(pending)await onFlush(full,pending);return full;}
  async run(lease: Lease, signal: AbortSignal) {
    let context = await this.context(lease);
    if (context.cancel) throw new CancelledError();

    const attemptController = new AbortController();
    const abortAttempt = () => attemptController.abort(signal.reason);
    signal.addEventListener('abort', abortAttempt, { once: true });
    if (signal.aborted) abortAttempt();

    let mainError: unknown;
    const preamblePromise = (async () => {
      if (context.preamble) return context.preamble;
      let raw = '';
      try {
        await this.repository.checkpoint(lease, { preambleStatus: 'running', eventType: 'status', payload: { preambleStatus: 'running' } });
        raw = await this.streamStage(
          lease,
          'preamble',
          buildPreambleCompletionBody(context.question, context.firstTurn, context.preambleModel, undefined),
          raw,
          async (full, delta) => {
            const parsed = parsePreambleEnvelope(full, context.firstTurn);
            await this.repository.checkpoint(lease, { preambleContent: parsed.preamble, titleCandidate: parsed.title ?? null, eventType: 'preamble_delta', payload: { delta, preamble: parsed.preamble } });
            if (parsed.title) await this.repository.checkpoint(lease, { titleCandidate: parsed.title, eventType: 'title', payload: { title: parsed.title } });
          },
          attemptController.signal,
        );
        const parsed = parsePreambleEnvelope(raw, context.firstTurn);
        await this.repository.checkpoint(lease, { preambleContent: parsed.preamble, preambleStatus: 'completed', titleCandidate: parsed.title ?? null, eventType: 'status', payload: { preambleStatus: 'completed' } });
        return parsed.preamble;
      } catch (error) {
        if (error instanceof CancelledError || error instanceof LeaseLostError) throw error;
        if (attemptController.signal.aborted && mainError !== undefined) throw error;
        if (attemptController.signal.aborted) throw error;
        await this.repository.checkpoint(lease, { preambleStatus: 'degraded', eventType: 'error', payload: { stage: 'preamble', degraded: true, message: error instanceof Error ? error.message : String(error) } });
        return '';
      }
    })();

    try {
      let html = context.html;
      let source = context.source;
      if (context.mode === 'direct_html') {
        if (!html) {
          await this.repository.checkpoint(lease, { stage: 'html', eventType: 'status', payload: { stage: 'html' } });
          html = await this.streamStage(
            lease,
            'direct',
            buildDirectHtmlCompletionBody(context.messages, context.htmlModel, context.configuration.directPrompt),
            html,
            (full, delta) => this.repository.checkpoint(lease, { stage: 'html', htmlContent: full, eventType: 'html_delta', payload: { delta } }).then(() => {}),
            attemptController.signal,
            context.htmlProvider,
          );
        }
      } else {
        const sourceIncomplete = context.stage === 'queued' || context.stage === 'source';
        if (sourceIncomplete) {
          if (lease.attempt > 1) {
            source = '';
            await this.repository.checkpoint(lease, { stage: 'source', sourceContent: '', eventType: 'reset', payload: { stage: 'source' } });
          }
          await this.repository.checkpoint(lease, { stage: 'source', eventType: 'status', payload: { stage: 'source' } });
          let messages = context.messages;
          if (context.webSearch) {
            const results = await this.webSearch(context.question, attemptController.signal);
            messages = [{ role: 'user', content: searchContext(context.question, results) }, ...messages];
          }
          source = await this.streamStage(
            lease,
            'source',
            context.sourceProvider === 'chat'
              ? { messages: [{ role: 'system', content: injectFlashThinkingInstruction(context.configuration.sourcePrompt, context.sourceModel) }, ...messages], model: context.sourceModel, ...(context.sourceModel.endsWith('-thinking') ? { reasoning_effort: context.reasoning } : {}), stream: true }
              : buildSourceCompletionBody(messages, context.sourceModel, context.configuration.sourcePrompt),
            source,
            (full, delta) => this.repository.checkpoint(lease, { stage: 'source', sourceContent: full, eventType: 'source_delta', payload: { delta } }).then(() => {}),
            attemptController.signal,
            context.sourceProvider,
          );
        }
        if ((context.stage !== 'completed' && !html) || context.stage === 'html') {
          if (lease.attempt > 1 && context.stage === 'html') {
            html = '';
            await this.repository.checkpoint(lease, { stage: 'html', htmlContent: '', eventType: 'reset', payload: { stage: 'html' } });
          }
          await this.repository.checkpoint(lease, { stage: 'html', eventType: 'status', payload: { stage: 'html' } });
          html = await this.streamStage(
            lease,
            'html',
            buildHtmlCompletionBody(source, context.htmlModel, context.configuration.htmlPrompt),
            html,
            (full, delta) => this.repository.checkpoint(lease, { stage: 'html', htmlContent: full, eventType: 'html_delta', payload: { delta } }).then(() => {}),
            attemptController.signal,
            context.htmlProvider,
          );
        }
      }

      const envelope = extractHtmlEnvelope(html);
      if (!envelope.detected || !/<\/html\s*>/i.test(envelope.html)) throw new ProviderError('HTML provider returned an invalid document', false);
      await preamblePromise;
      context = await this.context(lease);
      await this.complete(lease, html, source, context, this.totalUsage());
    } catch (error) {
      mainError = error;
      attemptController.abort(error);
      await Promise.allSettled([preamblePromise]);
      throw error;
    } finally {
      signal.removeEventListener('abort', abortAttempt);
    }
  }
  private totalUsage(){let inputTokens=0,outputTokens=0;for(const usage of this.usageByStage.values()){inputTokens+=usage.inputTokens;outputTokens+=usage.outputTokens;}return {inputTokens,outputTokens};}
  private async complete(lease:Lease,html:string,source:string,context:Context,usage:ProviderUsage){await this.repository.fenced(lease,async client=>{const run=await client.query<{assistant_message_id:string;session_id:string;title_candidate:string|null;preamble_content:string|null;html_model:string;configuration:Context['configuration']}>('SELECT assistant_message_id,session_id,title_candidate,preamble_content,html_model,configuration FROM generation_runs WHERE id=$1 FOR UPDATE',[lease.runId]);if(!run.rows[0])throw new LeaseLostError();const row=run.rows[0];const membership=await client.query('SELECT id FROM memberships WHERE user_id=$1 AND status=\'active\' AND (ends_at IS NULL OR ends_at>now()) LIMIT 1',[lease.userId]);const settlement=membership.rows[0]?{points:0,freePointsUsed:0,balancePointsUsed:0,unpaidPoints:0}:await settleGenerationCharge(client,lease.userId,usage.inputTokens,usage.outputTokens,'Durable generation usage');await client.query(`UPDATE messages SET content=$3,source_content=$4,preamble=$5,from_model=$6,status='completed',completed_at=now(),revision=revision+1,updated_at=now() WHERE user_id=$1 AND id=$2 AND status<>'completed'`,[lease.userId,row.assistant_message_id,html,source||null,row.preamble_content,row.html_model]);if(row.title_candidate&&context.firstTurn)await client.query('UPDATE chat_sessions SET title=$3,revision=revision+1,updated_at=now() WHERE user_id=$1 AND id=$2',[lease.userId,row.session_id,row.title_candidate]);await recordWordExposuresInTransaction(client,lease.userId,row.configuration.language,tokenizeWords(source||html,row.configuration.language),'reading',`message:${row.assistant_message_id}`,row.assistant_message_id);const nextConfiguration={...row.configuration,usage:{...usage,...settlement}};await client.query(`UPDATE generation_runs SET configuration=$2::jsonb WHERE id=$1`,[lease.runId,JSON.stringify(nextConfiguration)]);await client.query(`UPDATE generation_runs SET status='completed',stage='completed',completed_at=now(),lease_owner=NULL,lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=$1`,[lease.runId]);await client.query(`UPDATE generation_jobs SET status='completed',completed_at=now(),lease_owner=NULL,lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=$1`,[lease.jobId]);await GenerationRepository.appendEvent(client,lease.userId,lease.runId,'snapshot',{htmlContent:html,sourceContent:source,preambleContent:row.preamble_content??''});await GenerationRepository.appendEvent(client,lease.userId,lease.runId,'completed',{status:'completed'});});}
  async terminate(lease:Lease,error:unknown){const cancelled=error instanceof CancelledError;await this.repository.fenced(lease,async client=>{const status=cancelled?'cancelled':'failed';const payload={message:error instanceof Error?error.message:String(error),retryable:false};await client.query(`UPDATE generation_runs SET status=$2,stage=$2,error=$3::jsonb,completed_at=now(),lease_owner=NULL,lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=$1`,[lease.runId,status,JSON.stringify(payload)]);await client.query(`UPDATE messages SET status=$3,completed_at=now(),updated_at=now() WHERE user_id=$1 AND id=(SELECT assistant_message_id FROM generation_runs WHERE id=$2)`,[lease.userId,lease.runId,cancelled?'cancelled':'failed']);await client.query(`UPDATE generation_jobs SET status=$2,completed_at=now(),lease_owner=NULL,lease_token=NULL,lease_expires_at=NULL,last_error=$3,updated_at=now() WHERE id=$1`,[lease.jobId,cancelled?'cancelled':'failed',payload.message]);await GenerationRepository.appendEvent(client,lease.userId,lease.runId,cancelled?'completed':'error',{status,message:payload.message});});}
}
