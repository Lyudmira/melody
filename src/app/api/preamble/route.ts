import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { authorizeQuestionStage } from '@/lib/usage';
import { getPreambleGatewayConfig } from '@/lib/config';
import { buildPreambleCompletionBody, MAX_PREAMBLE_QUESTION_LENGTH } from '@/lib/preamble-generation';

export const runtime = 'nodejs';

interface PreambleBody { firstTurn?: unknown; question?: unknown }

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: PreambleBody;
  try { body = (await request.json()) as PreambleBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.question !== 'string' || !body.question.trim()) return Response.json({ error: 'Question is required' }, { status: 400 });
  if (body.question.length > MAX_PREAMBLE_QUESTION_LENGTH) return Response.json({ error: 'Question is too large' }, { status: 413 });
  if (typeof body.firstTurn !== 'boolean') return Response.json({ error: 'firstTurn must be a boolean' }, { status: 400 });

  const requestToken = request.headers.get('x-melody-question-token');
  if (!requestToken || !authorizeQuestionStage(accessIdentity(request.auth).accountKey, requestToken, 'preamble')) return Response.json({ error: 'A valid question token is required.' }, { status: 403 });
  const config = getPreambleGatewayConfig();
  const upstream = await fetch(`${config.baseURL}/chat/completions`, {
    body: JSON.stringify(buildPreambleCompletionBody(body.question, body.firstTurn, config.model)),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    method: 'POST',
    signal: request.signal,
  });
  return new Response(upstream.body, {
    headers: { 'Cache-Control': 'no-cache', 'Content-Type': upstream.headers.get('content-type') || 'text/event-stream' },
    status: upstream.status,
  });
});
