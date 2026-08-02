import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { authorizeQuestionStage } from '@/lib/usage';
import { includeStreamUsage, withUsageStreaming } from '@/lib/server/generation/metered-stream';
import { getGeminiSourceGatewayConfig } from '@/lib/config';
import { gatewayConfigForProvider, resolveConfiguredModel } from '@/lib/server/model-routing';
import { buildSourceCompletionBody, SOURCE_GENERATION_SYSTEM_PROMPT } from '@/lib/source-generation';

export const runtime = 'nodejs';

interface SourceBody { messages?: unknown; model?: unknown; systemPrompt?: unknown }

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: SourceBody;
  try { body = (await request.json()) as SourceBody; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (!Array.isArray(body.messages) || body.messages.length === 0) return Response.json({ error: 'Messages are required' }, { status: 400 });
  const messages = body.messages.filter((message): message is { content: string; role: 'assistant' | 'system' | 'user' } => {
    if (!message || typeof message !== 'object') return false;
    const value = message as { content?: unknown; role?: unknown };
    return typeof value.content === 'string' && ['assistant', 'system', 'user'].includes(String(value.role));
  });
  if (messages.length !== body.messages.length) return Response.json({ error: 'Invalid messages' }, { status: 400 });
  if (body.systemPrompt !== undefined && typeof body.systemPrompt !== 'string') return Response.json({ error: 'Invalid system prompt' }, { status: 400 });
  const requestToken = request.headers.get('x-melody-question-token');
  if (!requestToken || !(await authorizeQuestionStage(accessIdentity(request.auth).accountKey, requestToken, 'source'))) return Response.json({ error: 'A valid question token is required.' }, { status: 403 });
  if (body.model !== undefined && typeof body.model !== 'string') return Response.json({ error: 'Invalid model' }, { status: 400 });
  const defaultConfig = getGeminiSourceGatewayConfig();
  const selectedModel = typeof body.model === 'string' ? resolveConfiguredModel(body.model, 'source') : undefined;
  if (typeof body.model === 'string' && !selectedModel) return Response.json({ error: `Model ${body.model} is not allowed for source generation` }, { status: 400 });
  const config = selectedModel ? gatewayConfigForProvider(selectedModel.provider) : defaultConfig;
  const model = selectedModel?.id ?? defaultConfig.model;
  const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : SOURCE_GENERATION_SYSTEM_PROMPT;
  const upstream = await fetch(`${config.baseURL}/chat/completions`, {
    body: JSON.stringify(includeStreamUsage(buildSourceCompletionBody(messages, model, systemPrompt))),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    method: 'POST', signal: request.signal,
  });
  return withUsageStreaming(upstream, accessIdentity(request.auth), requestToken, 'source');
});
