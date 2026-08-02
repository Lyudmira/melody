import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { GPT_5_6_MAX_MODEL } from '@/lib/answer-quality';
import { appendLearnerProfilePrompt, buildLearnerProfilePrompt } from '@/lib/learner-profile';
import { consumeQuestionInTransaction } from '@/lib/usage';
import { bindMessageAttachments, WorkspaceNotFoundError } from '@/lib/server/workspace/repository';
import { defaultSettingsValue, settingsValueSchema } from '@/lib/workspace-contract';
import type { GenerationConfigResolver } from './config';
import { resolveGenerationConfig } from './config';
import type { GenerationCreateInput } from './contract';
import { resolveConfiguredModel } from '@/lib/server/model-routing';
import type { ModelStage, ServerModelCatalogEntry } from '@/lib/server/model-catalog';
import { GenerationRepository, inGenerationTransaction, type GenerationDatabase } from './repository';

export class GenerationConflictError extends Error {}
export class GenerationModelError extends Error {}
export class QuotaExceededError extends Error {
  constructor(public readonly reason: 'global-limit' | 'user-limit') {
    super('Question quota exceeded');
  }
}

const defaultDatabase = async (): Promise<GenerationDatabase> => (await import('@/lib/server/db')).postgresPool;
const dateTitle = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

export const generationRequestFingerprint = (input: GenerationCreateInput) => createHash('sha256').update(JSON.stringify({
  attachmentIds: input.attachmentIds ?? [],
  content: input.content,
  forkFromMessageId: input.forkFromMessageId ?? null,
  sessionId: input.sessionId,
  ...(input.options.htmlModel ? { htmlModel: input.options.htmlModel } : {}),
  ...(input.options.sourceModel ? { sourceModel: input.options.sourceModel } : {}),
  webSearch: input.options.webSearch ?? false,
})).digest('hex');

export type GenerationModelResolver = (id: string, stage: ModelStage) => ServerModelCatalogEntry | undefined;

export class GenerationService {
  constructor(
    private readonly database?: GenerationDatabase,
    private readonly configResolver: GenerationConfigResolver = resolveGenerationConfig,
    private readonly modelResolver: GenerationModelResolver = resolveConfiguredModel,
  ) {}

  private async db() {
    return this.database ?? defaultDatabase();
  }

  async create(user: { id: string; isAdmin: boolean }, input: GenerationCreateInput) {
    const requestFingerprint = generationRequestFingerprint(input);
    return inGenerationTransaction(await this.db(), async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${user.id}:${input.clientRequestId}`]);
      const existing = await client.query<{ id: string; request_fingerprint: string }>(
        'SELECT id,request_fingerprint FROM generation_runs WHERE user_id=$1 AND client_request_id=$2 FOR UPDATE',
        [user.id, input.clientRequestId],
      );
      if (existing.rows[0]) {
        if (existing.rows[0].request_fingerprint !== requestFingerprint) throw new GenerationConflictError();
        return {
          created: false,
          snapshot: await new GenerationRepository(client as never).getSnapshot(user.id, existing.rows[0].id),
        };
      }

      const sourceSession = await client.query<{ avatar: string | null; folder_id: string | null; message_count: number; system_prompt: string | null }>(
        'SELECT avatar,folder_id,message_count,system_prompt FROM chat_sessions WHERE user_id=$1 AND id=$2 FOR UPDATE',
        [user.id, input.sessionId],
      );
      if (!sourceSession.rows[0]) throw new WorkspaceNotFoundError();

      let sessionId = input.sessionId;
      if (input.forkFromMessageId) {
        const point = await client.query<{ ordinal: number }>(
          'SELECT ordinal FROM messages WHERE user_id=$1 AND session_id=$2 AND id=$3',
          [user.id, input.sessionId, input.forkFromMessageId],
        );
        if (!point.rows[0]) throw new WorkspaceNotFoundError();
        sessionId = randomUUID();
        await client.query(
          `INSERT INTO chat_sessions(id,user_id,folder_id,parent_session_id,forked_from_message_id,title,avatar)
           VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [sessionId, user.id, sourceSession.rows[0].folder_id, input.sessionId, input.forkFromMessageId, dateTitle(), sourceSession.rows[0].avatar],
        );
        const copied = await client.query<{
          id: string; parent_id: string | null; ordinal: number; role: string; status: string; content: string;
          source_content: string | null; preamble: string | null; from_model: string | null; metadata: Record<string, unknown>;
          completed_at: Date | string | null; revision: number; import_source: string | null; created_at: Date | string; updated_at: Date | string;
        }>(
          `SELECT id,parent_id,ordinal,role,status,content,source_content,preamble,from_model,metadata,completed_at,revision,import_source,created_at,updated_at
           FROM messages WHERE user_id=$1 AND session_id=$2 AND ordinal<=$3 ORDER BY ordinal`,
          [user.id, input.sessionId, point.rows[0].ordinal],
        );
        const ids = new Map(copied.rows.map((row) => [row.id, randomUUID()]));
        for (const row of copied.rows) {
          await client.query(
            `INSERT INTO messages(id,user_id,session_id,parent_id,ordinal,role,status,content,source_content,preamble,from_model,metadata,completed_at,revision,import_source,created_at,updated_at)
             VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17)`,
            [ids.get(row.id), user.id, sessionId, row.parent_id ? ids.get(row.parent_id) ?? null : null, row.ordinal, row.role, row.status, row.content, row.source_content, row.preamble, row.from_model, JSON.stringify(row.metadata), row.completed_at, row.revision, row.import_source, row.created_at, row.updated_at],
          );
          await client.query(
            'INSERT INTO message_attachments(user_id,message_id,attachment_id,ordinal) SELECT user_id,$1,attachment_id,ordinal FROM message_attachments WHERE user_id=$2 AND message_id=$3',
            [ids.get(row.id), user.id, row.id],
          );
        }
        await client.query(
          'UPDATE chat_sessions SET message_count=$3,last_message_at=(SELECT max(created_at) FROM messages WHERE user_id=$1 AND session_id=$2) WHERE user_id=$1 AND id=$2',
          [user.id, sessionId, copied.rows.length],
        );
      }

      const locked = await client.query<{ message_count: number; system_prompt: string | null }>(
        'SELECT message_count,system_prompt FROM chat_sessions WHERE user_id=$1 AND id=$2 FOR UPDATE',
        [user.id, sessionId],
      );
      const settingsResult = await client.query<{ settings: Record<string, unknown> }>('SELECT settings FROM user_settings WHERE user_id=$1', [user.id]);
      const settings = settingsValueSchema.parse({ ...defaultSettingsValue(), ...(settingsResult.rows[0]?.settings ?? {}) });
      const providerConfig = this.configResolver();
      const mode = settings.directHtmlTestMode ? 'direct_html' : 'source_html';
      const profile = buildLearnerProfilePrompt(settings);
      const parent = await client.query<{ id: string }>('SELECT id FROM messages WHERE user_id=$1 AND session_id=$2 ORDER BY ordinal DESC LIMIT 1', [user.id, sessionId]);
      const requestId = randomUUID();
      const assistantId = randomUUID();
      const runId = randomUUID();
      const now = new Date();
      for (const attachmentId of input.attachmentIds ?? []) {
        const attachment = await client.query(
          "SELECT id FROM attachments WHERE user_id=$1 AND id=$2 AND upload_status='verified' AND deleted_at IS NULL FOR UPDATE",
          [user.id, attachmentId],
        );
        if (!attachment.rows[0]) throw new WorkspaceNotFoundError();
      }

      await client.query(
        `INSERT INTO messages(id,user_id,session_id,parent_id,ordinal,role,status,content,client_request_id,metadata,completed_at)
         VALUES($1,$2,$3,$4,$5,'user','completed',$6,$7,'{}',now())`,
        [requestId, user.id, sessionId, parent.rows[0]?.id ?? null, locked.rows[0].message_count, input.content, input.clientRequestId],
      );
      await bindMessageAttachments(client, user.id, requestId, input.attachmentIds ?? []);
      await client.query(
        `INSERT INTO messages(id,user_id,session_id,parent_id,ordinal,role,status,content,metadata)
         VALUES($1,$2,$3,$4,$5,'assistant','pending','','{}')`,
        [assistantId, user.id, sessionId, requestId, locked.rows[0].message_count + 1],
      );
      const quota = await consumeQuestionInTransaction(client, { accountKey: user.id, isAdmin: user.isAdmin }, now);
      if (!quota.allowed) throw new QuotaExceededError(quota.reason);

      const sourcePrompt = appendLearnerProfilePrompt(locked.rows[0].system_prompt ?? settings.sourceSystemPrompt, profile);
      const directPrompt = appendLearnerProfilePrompt(locked.rows[0].system_prompt ?? settings.directHtmlSystemPrompt, profile);
      const configuration = {
        sourcePrompt,
        directPrompt,
        htmlPrompt: settings.htmlSystemPrompt,
        profilePrompt: profile,
        language: settings.primaryLanguage || settings.language,
      };
      const legacySourceProvider = settings.betterAnswer || settings.veryComplexAnswer ? 'chat' : 'gemini';
      const legacySourceModel = settings.veryComplexAnswer ? GPT_5_6_MAX_MODEL : settings.betterAnswer ? settings.model : providerConfig.geminiSourceModel;
      const selectedSource = input.options.sourceModel ? this.modelResolver(input.options.sourceModel, 'source') : undefined;
      const htmlStage = mode === 'direct_html' ? 'direct' : 'html';
      const selectedHtml = input.options.htmlModel ? this.modelResolver(input.options.htmlModel, htmlStage) : undefined;
      if (input.options.sourceModel && !selectedSource) throw new GenerationModelError(`Model ${input.options.sourceModel} is not allowed for source generation`);
      if (input.options.htmlModel && !selectedHtml) throw new GenerationModelError(`Model ${input.options.htmlModel} is not allowed for ${htmlStage} generation`);
      const sourceProvider = selectedSource?.provider ?? legacySourceProvider;
      const sourceModel = selectedSource?.id ?? legacySourceModel;
      const htmlProvider = selectedHtml?.provider ?? 'gemini';
      const htmlModel = selectedHtml?.id ?? providerConfig.htmlModel;

      await client.query(
        `INSERT INTO generation_runs(
          id,user_id,session_id,request_message_id,assistant_message_id,client_request_id,request_fingerprint,
          kind,mode,status,stage,source_provider,source_model,html_provider,html_model,preamble_provider,
          preamble_model,reasoning_effort,web_search,configuration
        ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8,'pending','queued',$9,$10,$11,$12,'gateway',$13,$14,$15,$16::jsonb)`,
        [runId, user.id, sessionId, requestId, assistantId, input.clientRequestId, requestFingerprint, mode, sourceProvider, sourceModel, htmlProvider, htmlModel, providerConfig.preambleModel, settings.reasoningEffort, input.options.webSearch ?? false, JSON.stringify(configuration)],
      );
      await client.query("INSERT INTO generation_jobs(user_id,run_id,job_type,payload,max_attempts) VALUES($1,$2,'generation','{}',3)", [user.id, runId]);
      await GenerationRepository.appendEvent(client, user.id, runId, 'status', { status: 'queued', stage: 'queued' });
      await client.query(
        'UPDATE chat_sessions SET message_count=message_count+2,last_message_at=$3,revision=revision+1,updated_at=$3 WHERE user_id=$1 AND id=$2',
        [user.id, sessionId, now],
      );
      return { created: true, snapshot: await new GenerationRepository(client as never).getSnapshot(user.id, runId) };
    });
  }
}
