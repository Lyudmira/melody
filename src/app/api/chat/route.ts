import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { authorizeQuestionStage } from '@/lib/usage';
import { includeStreamUsage, withUsageStreaming } from '@/lib/server/generation/metered-stream';
import { injectFlashThinkingInstruction } from '@/lib/flash-thinking';
import { gatewayConfigForProvider, resolveConfiguredModel } from '@/lib/server/model-routing';
import type { ReasoningEffort } from '@/types';
import { searchContext, searchWeb } from '@/lib/web-search';

export const runtime = 'nodejs';

interface ChatBody {
  messages: Array<{ content: string; role: 'assistant' | 'system' | 'user' }>;
  model: string;
  reasoningEffort: ReasoningEffort;
  systemPrompt?: string;
  webSearch?: boolean;
}

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const body = (await request.json()) as ChatBody;
  const selectedModel = resolveConfiguredModel(body.model, 'source');
  if (!selectedModel) {
    return Response.json({ error: `Model ${body.model} is not allowed` }, { status: 400 });
  }
  const config = gatewayConfigForProvider(selectedModel.provider);
  if (!['low', 'medium', 'high'].includes(body.reasoningEffort)) {
    return Response.json({ error: 'Invalid reasoning effort' }, { status: 400 });
  }
  if (body.systemPrompt !== undefined && typeof body.systemPrompt !== 'string') {
    return Response.json({ error: 'Invalid system prompt' }, { status: 400 });
  }
  const requestToken = request.headers.get('x-melody-question-token');
  if (!requestToken || !(await authorizeQuestionStage(accessIdentity(request.auth).accountKey, requestToken, 'source'))) return Response.json({ error: 'A valid question token is required.' }, { status: 403 });
  let messages = body.systemPrompt === undefined ? body.messages : [{ role: 'system' as const, content: injectFlashThinkingInstruction(body.systemPrompt, body.model) }, ...body.messages];
  if (body.webSearch) {
    const query = [...body.messages].reverse().find((message) => message.role === 'user')?.content.trim();
    if (!query) return Response.json({ error: 'A user query is required for web search' }, { status: 400 });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const results = await searchWeb(query, controller.signal);
      if (!results.length) throw new Error('Web search returned no usable results');
      messages = [{ role: 'system', content: searchContext(query, results) }, ...body.messages];
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : 'Web search failed' }, { status: 502 });
    } finally {
      clearTimeout(timeout);
    }
  }
  const upstream = await fetch(`${config.baseURL}/chat/completions`, {
    body: JSON.stringify(includeStreamUsage({
      messages,
      model: body.model,
      ...(body.model.endsWith('-thinking') ? { reasoning_effort: body.reasoningEffort } : {}),
      stream: true,
    })),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    method: 'POST',
    signal: request.signal,
  });
  return withUsageStreaming(upstream, accessIdentity(request.auth), requestToken, 'source');
});
