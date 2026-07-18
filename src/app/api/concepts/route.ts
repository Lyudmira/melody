import { auth } from '@/lib/auth';
import { getJimmyGatewayConfig } from '@/lib/config';
import { buildConceptCardCompletionBody, MAX_CONCEPT_CARD_PROFILE_LENGTH } from '@/lib/concept-card-generation';

export const runtime = 'nodejs';

interface ConceptCardBody { avoidNames?: unknown; goal?: unknown; interests?: unknown; primaryLanguage?: unknown; steering?: unknown }

const buildProfileText = (body: ConceptCardBody) => {
  const interests = Array.isArray(body.interests) ? body.interests.filter((item): item is string => typeof item === 'string' && !!item.trim()) : [];
  const avoidNames = Array.isArray(body.avoidNames) ? body.avoidNames.filter((item): item is string => typeof item === 'string' && !!item.trim()) : [];
  const goal = typeof body.goal === 'string' ? body.goal.trim() : '';
  const primaryLanguage = typeof body.primaryLanguage === 'string' ? body.primaryLanguage.trim() : '';
  const steering = typeof body.steering === 'string' ? body.steering.trim() : '';
  const lines = [
    primaryLanguage ? `Respond in: ${primaryLanguage}.` : '',
    interests.length ? `Learner interests: ${interests.join(', ')}.` : '',
    goal ? `What the learner wants to become or learn: ${goal}.` : '',
    avoidNames.length ? `Concepts already shown, do not repeat any of these: ${avoidNames.slice(-40).join('; ')}.` : '',
    steering ? `Steering for this card: ${steering}.` : '',
  ].filter(Boolean);
  return lines.join('\n');
};

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: ConceptCardBody;
  try { body = (await request.json()) as ConceptCardBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (body.interests !== undefined && !Array.isArray(body.interests)) return Response.json({ error: 'interests must be an array' }, { status: 400 });
  if (body.avoidNames !== undefined && !Array.isArray(body.avoidNames)) return Response.json({ error: 'avoidNames must be an array' }, { status: 400 });
  if (body.goal !== undefined && typeof body.goal !== 'string') return Response.json({ error: 'goal must be a string' }, { status: 400 });
  if (body.primaryLanguage !== undefined && typeof body.primaryLanguage !== 'string') return Response.json({ error: 'primaryLanguage must be a string' }, { status: 400 });
  if (body.steering !== undefined && typeof body.steering !== 'string') return Response.json({ error: 'steering must be a string' }, { status: 400 });

  const profile = buildProfileText(body);
  if (profile.length > MAX_CONCEPT_CARD_PROFILE_LENGTH) return Response.json({ error: 'Profile is too large' }, { status: 413 });

  const config = getJimmyGatewayConfig();
  const upstream = await fetch(`${config.baseURL}/chat/completions`, {
    body: JSON.stringify(buildConceptCardCompletionBody(profile || 'The learner has not declared any interests yet. Pick a broadly interesting, accessible concept.', config.model)),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    method: 'POST',
    signal: request.signal,
  });
  return new Response(upstream.body, {
    headers: { 'Cache-Control': 'no-cache', 'Content-Type': upstream.headers.get('content-type') || 'text/event-stream' },
    status: upstream.status,
  });
});
