import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { getWordStates, isWordKnown } from '@/lib/lexicon';

export const runtime = 'nodejs';

const MAX_WORDS = 200;

interface WordStateBody { language?: unknown; words?: unknown }

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: WordStateBody;
  try { body = (await request.json()) as WordStateBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.language !== 'string' || !body.language.trim()) return Response.json({ error: 'language is required' }, { status: 400 });
  if (!Array.isArray(body.words) || !body.words.every((word) => typeof word === 'string')) return Response.json({ error: 'words must be a string array' }, { status: 400 });
  if (body.words.length > MAX_WORDS) return Response.json({ error: `at most ${MAX_WORDS} words per request` }, { status: 413 });

  const accountKey = accessIdentity(request.auth).accountKey;
  const states = getWordStates(accountKey, body.language, body.words as string[]);
  const result: Record<string, { known: boolean; productionCount: number; readingCount: number }> = {};
  for (const raw of body.words as string[]) {
    const key = raw.trim().toLocaleLowerCase();
    const state = states[key];
    result[raw] = state
      ? { known: isWordKnown(state), productionCount: state.productionCount, readingCount: state.readingCount }
      : { known: false, productionCount: 0, readingCount: 0 };
  }
  return Response.json(result);
});
