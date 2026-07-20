import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { getConceptStates } from '@/lib/lexicon';

export const runtime = 'nodejs';

const MAX_CONCEPT_IDS = 50;

interface ConceptStateBody { conceptIds?: unknown; language?: unknown }

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: ConceptStateBody;
  try { body = (await request.json()) as ConceptStateBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.language !== 'string' || !body.language.trim()) return Response.json({ error: 'language is required' }, { status: 400 });
  if (!Array.isArray(body.conceptIds) || !body.conceptIds.every((item) => typeof item === 'string')) return Response.json({ error: 'conceptIds must be a string array' }, { status: 400 });
  if (body.conceptIds.length > MAX_CONCEPT_IDS) return Response.json({ error: `at most ${MAX_CONCEPT_IDS} conceptIds per request` }, { status: 413 });

  const accountKey = accessIdentity(request.auth).accountKey;
  const states = await getConceptStates(accountKey, body.language, body.conceptIds as string[]);
  const result: Record<string, { exposureCount: number; formsShown: string[] }> = {};
  for (const conceptId of body.conceptIds as string[]) {
    const state = states[conceptId];
    result[conceptId] = { exposureCount: state?.exposureCount || 0, formsShown: state?.formsShown || [] };
  }
  return Response.json(result);
});
