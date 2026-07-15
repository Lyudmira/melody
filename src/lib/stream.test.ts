import { afterEach, describe, expect, it, vi } from 'vitest';

import { streamChat } from './stream';

const encode = (value: string) => new TextEncoder().encode(value);

const responseStream = (...chunks: string[]) => new ReadableStream<Uint8Array>({
  start(controller) {
    for (const chunk of chunks) controller.enqueue(encode(chunk));
    controller.close();
  },
});

describe('streamChat', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('emits text from SSE events split across network chunks', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(responseStream(
      'data: {"choices":[{"delta":{"content":"Hel',
      'lo"}}]}\n\ndata: {"choices":[{"delta":{"content":" world"}}]}\n\n',
      'data: [DONE]\n\n',
    ), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const output: string[] = [];
    await streamChat({
      body: { messages: [] },
      onText: (text) => output.push(text),
      signal: new AbortController().signal,
    });

    expect(output).toEqual(['Hello', ' world']);
    expect(fetchMock).toHaveBeenCalledWith('/api/chat', expect.objectContaining({ method: 'POST' }));
  });

  it('surfaces upstream stream errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(responseStream(
      'data: {"error":{"message":"gateway failed"}}\n\n',
    ), { status: 200 })));

    await expect(streamChat({
      body: {},
      onText: vi.fn(),
      signal: new AbortController().signal,
    })).rejects.toThrow('gateway failed');
  });
});
