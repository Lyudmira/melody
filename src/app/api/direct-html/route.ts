import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { authorizeQuestionStage } from '@/lib/usage';
import { includeStreamUsage, withUsageStreaming } from '@/lib/server/generation/metered-stream';
import { getHtmlGatewayConfig } from '@/lib/config';
import { gatewayConfigForProvider, resolveConfiguredModel } from '@/lib/server/model-routing';
import { buildDirectHtmlCompletionBody, DIRECT_HTML_SYSTEM_PROMPT } from '@/lib/direct-html-generation';

export const runtime = 'nodejs';

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const body = (await request.json()) as { messages?: unknown; model?: unknown; systemPrompt?: unknown };
  if (!Array.isArray(body.messages) || body.messages.length === 0) return Response.json({ error: 'Messages are required' }, { status: 400 });
  const messages = body.messages.filter((message): message is { content: string; role: 'assistant' | 'system' | 'user' } => { const value = message as { content?: unknown; role?: unknown }; return !!value && typeof value.content === 'string' && ['assistant','system','user'].includes(String(value.role)); });
  if (messages.length !== body.messages.length) return Response.json({ error: 'Invalid messages' }, { status: 400 });
  if (body.systemPrompt !== undefined && typeof body.systemPrompt !== 'string') return Response.json({ error: 'Invalid system prompt' }, { status: 400 });
  const requestToken = request.headers.get('x-melody-question-token');
  if (!requestToken || !(await authorizeQuestionStage(accessIdentity(request.auth).accountKey, requestToken, 'direct'))) return Response.json({ error: 'A valid question token is required.' }, { status: 403 });
  if (body.model !== undefined && typeof body.model !== 'string') return Response.json({ error: 'Invalid model' }, { status: 400 });
  const defaultConfig = getHtmlGatewayConfig();
  const selectedModel = typeof body.model === 'string' ? resolveConfiguredModel(body.model, 'direct') : undefined;
  if (typeof body.model === 'string' && !selectedModel) return Response.json({ error: `Model ${body.model} is not allowed for direct HTML generation` }, { status: 400 });
  const config = selectedModel ? gatewayConfigForProvider(selectedModel.provider) : defaultConfig;
  const model = selectedModel?.id ?? defaultConfig.model;
  const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : DIRECT_HTML_SYSTEM_PROMPT;
  const upstream = await fetch(`${config.baseURL}/chat/completions`, { body: JSON.stringify(includeStreamUsage(buildDirectHtmlCompletionBody(messages, model, systemPrompt))), headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' }, method: 'POST', signal: request.signal });
  return withUsageStreaming(upstream, accessIdentity(request.auth), requestToken, 'direct');
});
