import 'server-only';
import type { AccessIdentity, QuestionStage } from '@/lib/usage';
import { settleQuestionStage } from '@/lib/usage';

interface Usage { inputTokens: number; outputTokens: number }

const parseUsage = (event: string): Usage | null => {
  for (const line of event.split('\n')) {
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') continue;
    try {
      const value = JSON.parse(data) as { usage?: { prompt_tokens?: number; completion_tokens?: number; input_tokens?: number; output_tokens?: number } };
      if (value.usage) return { inputTokens: value.usage.prompt_tokens ?? value.usage.input_tokens ?? 0, outputTokens: value.usage.completion_tokens ?? value.usage.output_tokens ?? 0 };
    } catch {}
  }
  return null;
};

export const withUsageStreaming = (upstream: Response, identity: AccessIdentity, requestToken: string, stage: QuestionStage) => {
  if (!upstream.body) return upstream;
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let usage: Usage | null = null;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          controller.enqueue(next.value);
          buffer += decoder.decode(next.value, { stream: true }).replace(/\r\n/g, '\n');
          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';
          for (const event of events) usage = parseUsage(event) ?? usage;
        }
        buffer += decoder.decode().replace(/\r\n/g, '\n');
        usage = parseUsage(buffer) ?? usage;
        if (usage) await settleQuestionStage(identity, requestToken, stage, usage.inputTokens, usage.outputTokens);
        controller.close();
      } catch (error) { controller.error(error); }
    },
    cancel(reason) { return reader.cancel(reason); },
  });
  return new Response(stream, { headers: { 'Cache-Control': 'no-cache', 'Content-Type': upstream.headers.get('content-type') || 'text/event-stream' }, status: upstream.status });
};

export const includeStreamUsage = <T extends Record<string, unknown>>(body: T): T & { stream_options: { include_usage: true } } => ({ ...body, stream_options: { include_usage: true } });
