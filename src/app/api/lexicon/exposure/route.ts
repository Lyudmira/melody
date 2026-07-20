import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { recordWordExposures, type WordExposureKind } from '@/lib/lexicon';
import { tokenizeWords } from '@/lib/tokenize';

export const runtime = 'nodejs';

const MAX_TEXT_LENGTH = 200_000;

interface ExposureBody { eventId?: unknown; kind?: unknown; language?: unknown; text?: unknown }

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: ExposureBody;
  try { body = (await request.json()) as ExposureBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.text !== 'string' || !body.text.trim()) return Response.json({ error: 'text is required' }, { status: 400 });
  if (body.text.length > MAX_TEXT_LENGTH) return Response.json({ error: 'text is too large' }, { status: 413 });
  if (typeof body.language !== 'string' || !body.language.trim()) return Response.json({ error: 'language is required' }, { status: 400 });
  if (typeof body.eventId !== 'string' || !body.eventId.trim() || body.eventId.length > 200) return Response.json({ error: 'eventId is required' }, { status: 400 });
  if (body.kind !== 'reading' && body.kind !== 'production') return Response.json({ error: 'kind must be reading or production' }, { status: 400 });

  const words = tokenizeWords(body.text, body.language);
  const accountKey = accessIdentity(request.auth).accountKey;
  const uniqueCount = await recordWordExposures(accountKey, body.language, words, body.kind as WordExposureKind, body.eventId);
  return Response.json({ tokenCount: words.length, uniqueCount });
});
