import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { authorizeQuestionStage } from '@/lib/usage';
import { includeStreamUsage, withUsageStreaming } from '@/lib/server/generation/metered-stream';
import { getPreambleGatewayConfig } from '@/lib/config';
import { appendLearnerProfilePrompt } from '@/lib/learner-profile';
import { buildPreambleCompletionBody, FIRST_TURN_PREAMBLE_SYSTEM_PROMPT, MAX_PREAMBLE_QUESTION_LENGTH, PREAMBLE_SYSTEM_PROMPT } from '@/lib/preamble-generation';

export const runtime = 'nodejs';

interface PreambleBody { firstTurn?: unknown; profilePrompt?: unknown; question?: unknown }

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: PreambleBody;
  try { body = (await request.json()) as PreambleBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.question !== 'string' || !body.question.trim()) return Response.json({ error: 'Question is required' }, { status: 400 });
  if (body.question.length > MAX_PREAMBLE_QUESTION_LENGTH) return Response.json({ error: 'Question is too large' }, { status: 413 });
  if (typeof body.firstTurn !== 'boolean') return Response.json({ error: 'firstTurn must be a boolean' }, { status: 400 });
  if (body.profilePrompt !== undefined && typeof body.profilePrompt !== 'string') return Response.json({ error: 'profilePrompt must be a string' }, { status: 400 });

  const requestToken = request.headers.get('x-melody-question-token');
  if (!requestToken || !(await authorizeQuestionStage(accessIdentity(request.auth).accountKey, requestToken, 'preamble'))) return Response.json({ error: 'A valid question token is required.' }, { status: 403 });
  const config = getPreambleGatewayConfig();
  const upstream = await fetch(`${config.baseURL}/chat/completions`, {
    body: JSON.stringify(includeStreamUsage(buildPreambleCompletionBody(body.question, body.firstTurn, config.model, appendLearnerProfilePrompt(body.firstTurn ? FIRST_TURN_PREAMBLE_SYSTEM_PROMPT : PREAMBLE_SYSTEM_PROMPT, typeof body.profilePrompt === 'string' ? body.profilePrompt : '')))),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    method: 'POST',
    signal: request.signal,
  });
  return withUsageStreaming(upstream, accessIdentity(request.auth), requestToken, 'preamble');
});
