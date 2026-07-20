import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { recordConceptExposure, type ConceptResult } from '@/lib/lexicon';
import { conceptIdFromName } from '@/lib/concept-card-generation';

export const runtime = 'nodejs';

interface ConceptExposureBody { eventId?: unknown; form?: unknown; language?: unknown; name?: unknown; result?: unknown }

const RESULTS: ConceptResult[] = ['read', 'skip-fast', 'skip-slow'];

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: ConceptExposureBody;
  try { body = (await request.json()) as ConceptExposureBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.eventId !== 'string' || !body.eventId.trim() || body.eventId.length > 200) return Response.json({ error: 'eventId is required' }, { status: 400 });
  if (typeof body.language !== 'string' || !body.language.trim()) return Response.json({ error: 'language is required' }, { status: 400 });
  if (typeof body.name !== 'string' || !body.name.trim()) return Response.json({ error: 'name is required' }, { status: 400 });
  if (typeof body.form !== 'string' || !body.form.trim()) return Response.json({ error: 'form is required' }, { status: 400 });
  if (typeof body.result !== 'string' || !RESULTS.includes(body.result as ConceptResult)) return Response.json({ error: `result must be one of ${RESULTS.join(', ')}` }, { status: 400 });

  const accountKey = accessIdentity(request.auth).accountKey;
  const conceptId = conceptIdFromName(body.name);
  if (!conceptId) return Response.json({ error: 'name did not resolve to a valid concept id' }, { status: 400 });
  await recordConceptExposure(accountKey, body.language, conceptId, body.name, body.form, body.result as ConceptResult, body.eventId);
  return Response.json({ conceptId });
});
