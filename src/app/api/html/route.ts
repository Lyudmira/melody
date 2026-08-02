import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { authorizeQuestionStage } from '@/lib/usage';
import { includeStreamUsage, withUsageStreaming } from '@/lib/server/generation/metered-stream';
import { getHtmlGatewayConfig } from '@/lib/config';
import { gatewayConfigForProvider, resolveConfiguredModel } from '@/lib/server/model-routing';
import { buildHtmlCompletionBody, HTML_GENERATION_SYSTEM_PROMPT, MAX_HTML_SOURCE_LENGTH } from '@/lib/html-generation';

export const runtime = 'nodejs';

interface HtmlBody { content?: unknown; model?: unknown; systemPrompt?: unknown }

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

  if (body.systemPrompt !== undefined && typeof body.systemPrompt !== 'string') {
    return Response.json({ error: 'Invalid system prompt' }, { status: 400 });
  }
  const requestToken = request.headers.get('x-melody-question-token');
  if (!requestToken || !(await authorizeQuestionStage(accessIdentity(request.auth).accountKey, requestToken, 'html'))) return Response.json({ error: 'A valid question token is required.' }, { status: 403 });
  if (body.model !== undefined && typeof body.model !== 'string') return Response.json({ error: 'Invalid model' }, { status: 400 });
  const defaultConfig = getHtmlGatewayConfig();
  const selectedModel = typeof body.model === 'string' ? resolveConfiguredModel(body.model, 'html') : undefined;
  if (typeof body.model === 'string' && !selectedModel) return Response.json({ error: `Model ${body.model} is not allowed for HTML generation` }, { status: 400 });
  const config = selectedModel ? gatewayConfigForProvider(selectedModel.provider) : defaultConfig;
  const model = selectedModel?.id ?? defaultConfig.model;
  const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : HTML_GENERATION_SYSTEM_PROMPT;
  const upstream = await fetch(`${config.baseURL}/chat/completions`, {
    body: JSON.stringify(includeStreamUsage(buildHtmlCompletionBody(body.content, model, systemPrompt))),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    method: 'POST',
    signal: request.signal,
  });
  return withUsageStreaming(upstream, accessIdentity(request.auth), requestToken, 'html');
});
