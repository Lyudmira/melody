import { auth } from '@/lib/auth';
import { getHtmlGatewayConfig } from '@/lib/config';
import { buildDirectHtmlCompletionBody } from '@/lib/direct-html-generation';

export const runtime = 'nodejs';

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const body = (await request.json()) as { messages?: unknown };
  if (!Array.isArray(body.messages) || body.messages.length === 0) return Response.json({ error: 'Messages are required' }, { status: 400 });
  const messages = body.messages.filter((message): message is { content: string; role: 'assistant' | 'system' | 'user' } => { const value = message as { content?: unknown; role?: unknown }; return !!value && typeof value.content === 'string' && ['assistant','system','user'].includes(String(value.role)); });
  if (messages.length !== body.messages.length) return Response.json({ error: 'Invalid messages' }, { status: 400 });
  const config = getHtmlGatewayConfig();
  const upstream = await fetch(`${config.baseURL}/chat/completions`, { body: JSON.stringify(buildDirectHtmlCompletionBody(messages, config.model)), headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' }, method: 'POST', signal: request.signal });
  return new Response(upstream.body, { headers: { 'Cache-Control': 'no-cache', 'Content-Type': upstream.headers.get('content-type') || 'text/event-stream' }, status: upstream.status });
});
