import { auth } from '@/lib/auth';
import { getHtmlGatewayConfig } from '@/lib/config';
import { buildHtmlCompletionBody, MAX_HTML_SOURCE_LENGTH } from '@/lib/html-generation';

export const runtime = 'nodejs';

interface HtmlBody { content?: unknown }

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  let body: HtmlBody;
  try {
    body = (await request.json()) as HtmlBody;
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (typeof body.content !== 'string' || !body.content.trim()) {
    return Response.json({ error: 'GPT source content is required' }, { status: 400 });
  }
  if (body.content.length > MAX_HTML_SOURCE_LENGTH) {
    return Response.json({ error: 'GPT source content is too large' }, { status: 413 });
  }

  const config = getHtmlGatewayConfig();
  const upstream = await fetch(`${config.baseURL}/chat/completions`, {
    body: JSON.stringify(buildHtmlCompletionBody(body.content, config.model)),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    method: 'POST',
    signal: request.signal,
  });
  return new Response(upstream.body, {
    headers: { 'Cache-Control': 'no-cache', 'Content-Type': upstream.headers.get('content-type') || 'text/event-stream' },
    status: upstream.status,
  });
});
