import 'server-only';
import { getGatewayConfig, getGeminiSourceGatewayConfig, getHtmlGatewayConfig, getPreambleGatewayConfig } from '@/lib/config';
import type { GenerationProvider, ProviderChunk, ProviderRequest } from './types';

export class ProviderError extends Error {
  constructor(message: string, public readonly retryable: boolean, public readonly status?: number) { super(message); }
}

export async function* parseOpenAiSse(body: ReadableStream<Uint8Array>): AsyncIterable<ProviderChunk> {
  const reader = body.getReader(); const decoder = new TextDecoder(); let buffer = '';
  const consume = (event: string) => {
    const chunks: ProviderChunk[] = [];
    for (const line of event.split('\n')) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      const value = JSON.parse(data) as { error?: { message?: string }; choices?: Array<{ delta?: { content?: string } }>; usage?: { prompt_tokens?: number; completion_tokens?: number; input_tokens?: number; output_tokens?: number } };
      if (value.error) throw new ProviderError(value.error.message || 'Upstream stream error', false);
      const text = value.choices?.[0]?.delta?.content; if (text) chunks.push({ text });
      if (value.usage) chunks.push({ usage: { inputTokens: value.usage.prompt_tokens ?? value.usage.input_tokens ?? 0, outputTokens: value.usage.completion_tokens ?? value.usage.output_tokens ?? 0 } });
    }
    return chunks;
  };
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    buffer += decoder.decode(next.value, { stream: true }).replace(/\r\n/g, '\n');
    const events = buffer.split('\n\n'); buffer = events.pop() || '';
    for (const event of events) for (const chunk of consume(event)) yield chunk;
  }
  buffer += decoder.decode().replace(/\r\n/g, '\n');
  if (buffer.trim()) for (const chunk of consume(buffer)) yield chunk;
}

export class GatewayGenerationProvider implements GenerationProvider {
  async *stream(request: ProviderRequest): AsyncIterable<ProviderChunk> {
    const config = request.provider === 'chat'
      ? getGatewayConfig()
      : request.provider === 'gemini'
        ? getHtmlGatewayConfig()
        : request.stage === 'source'
          ? getGeminiSourceGatewayConfig()
          : request.stage === 'html' || request.stage === 'direct'
            ? getHtmlGatewayConfig()
            : getPreambleGatewayConfig();
    const body = typeof request.body === 'object' && request.body !== null ? { ...(request.body as Record<string, unknown>), stream_options: { include_usage: true } } : request.body;
    const response = await fetch(`${config.baseURL}/chat/completions`, { body: JSON.stringify(body), headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' }, method: 'POST', signal: request.signal });
    if (!response.ok || !response.body) throw new ProviderError(`Upstream request failed with ${response.status}`, response.status === 408 || response.status === 429 || response.status >= 500, response.status);
    yield* parseOpenAiSse(response.body);
  }
}

export const configuredSourceModel = (mode: 'direct_html' | 'source_html') => mode === 'direct_html' ? getHtmlGatewayConfig().model : getGeminiSourceGatewayConfig().model;
export const validatePublicModel = (model: string) => getGatewayConfig().allowedModels.includes(model);
