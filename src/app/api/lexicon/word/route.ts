import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { getWordStates } from '@/lib/lexicon';
import { assessWordsKnown } from '@/lib/word-knowledge';

export const runtime = 'nodejs';

const MAX_WORDS = 200;

interface WordStateBody { knownLanguages?: unknown; language?: unknown; words?: unknown }

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: WordStateBody;
  try { body = (await request.json()) as WordStateBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.language !== 'string' || !body.language.trim()) return Response.json({ error: 'language is required' }, { status: 400 });
  if (!Array.isArray(body.words) || !body.words.every((word) => typeof word === 'string')) return Response.json({ error: 'words must be a string array' }, { status: 400 });
  if (body.words.length > MAX_WORDS) return Response.json({ error: `at most ${MAX_WORDS} words per request` }, { status: 413 });
  if (body.knownLanguages !== undefined && (!Array.isArray(body.knownLanguages) || !body.knownLanguages.every((item) => typeof item === 'string'))) return Response.json({ error: 'knownLanguages must be a string array' }, { status: 400 });

  const accountKey = accessIdentity(request.auth).accountKey;
  const words = body.words as string[];
  const knownLanguages = (body.knownLanguages as string[] | undefined) || [];
  const known = await assessWordsKnown(accountKey, body.language, words, knownLanguages);
  const states = await getWordStates(accountKey, body.language, words);
  const result: Record<string, { known: boolean; productionCount: number; readingCount: number }> = {};
  for (const raw of words) {
    const key = raw.trim().toLocaleLowerCase();
    const state = states[key];
    result[raw] = { known: known[raw] ?? false, productionCount: state?.productionCount || 0, readingCount: state?.readingCount || 0 };
  }
  return Response.json(result);
});
