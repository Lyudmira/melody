import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { fetchWordDefinition, inferDefinitionStage } from '@/lib/word-definition';
import { recordWordExposuresInTransaction } from '@/lib/lexicon';
import { postgresPool } from '@/lib/server/db';

export const runtime = 'nodejs';

interface DefineBody {
  context?: unknown;
  knownLanguages?: unknown;
  language?: unknown;
  word?: unknown;
}

/**
 * Lightweight word-definition endpoint. Returns a single-line contextual definition for a word,
 * using the jimmy-api gateway (local LLM). The definition style adapts to the learner's stage:
 *
 * - Early learners (few recorded words): cross-language anchoring — the word is mapped to
 *   an equivalent in the learner's fluent language(s).
 * - Later learners (substantial recorded vocabulary): monolingual explanation — the word is
 *   defined using only simple vocabulary the learner has already encountered.
 *
 * This endpoint does NOT consume a question token or generate a full HTML answer; it is a
 * fire-and-forget lookup suitable for inline popover rendering.
 */
export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: DefineBody;
  try { body = (await request.json()) as DefineBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.word !== 'string' || !body.word.trim()) return Response.json({ error: 'word is required' }, { status: 400 });
  if (typeof body.context !== 'string' || !body.context.trim()) return Response.json({ error: 'context is required' }, { status: 400 });
  if (typeof body.language !== 'string' || !body.language.trim()) return Response.json({ error: 'language is required' }, { status: 400 });
  if (body.knownLanguages !== undefined && (!Array.isArray(body.knownLanguages) || !body.knownLanguages.every((item) => typeof item === 'string'))) return Response.json({ error: 'knownLanguages must be a string array' }, { status: 400 });

  const word = body.word.trim();
  const context = body.context.trim().slice(0, 500);
  const language = body.language.trim();
  const knownLanguages = (body.knownLanguages as string[] | undefined) || [];
  const accountKey = accessIdentity(request.auth).accountKey;

  try {
    const stage = await inferDefinitionStage(accountKey, language);
    const definition = await fetchWordDefinition(word, context, stage, knownLanguages, request.signal);

    // Record this as a reading exposure — the learner just encountered the word in context.
    try {
      const client = await postgresPool.connect();
      try {
        await client.query('BEGIN');
        await recordWordExposuresInTransaction(client, accountKey, language, [word], 'reading', `define:${crypto.randomUUID()}`);
        await client.query('COMMIT');
      } catch { await client.query('ROLLBACK'); } finally { client.release(); }
    } catch {
      // Exposure recording is best-effort; do not fail the definition response.
    }

    return Response.json({ definition, stage, word });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Definition failed' }, { status: 502 });
  }
});
