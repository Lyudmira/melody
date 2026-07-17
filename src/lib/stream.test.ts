import { afterEach, describe, expect, it, vi } from 'vitest';

import { streamChat, streamDirectHtml, streamHtml, streamPreamble, streamSource } from './stream';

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
      token: 'test-token',
    });

    expect(output).toEqual(['Hello', ' world']);
    expect(fetchMock).toHaveBeenCalledWith('/api/chat', expect.objectContaining({ method: 'POST' }));
  });

  it('streams HTML through the dedicated endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(responseStream(
      'data: {"choices":[{"delta":{"content":"```html\\n<html>"}}]}\r\n\r\n',
      'data: {"choices":[{"delta":{"content":"</html>\\n```"}}]}\r\n\r\n',
      'data: [DONE]\r\n\r\n',
    ), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const output: string[] = [];
    await streamHtml({
      body: { content: 'source' },
      onText: (text) => output.push(text),
      signal: new AbortController().signal,
      token: 'test-token',
    });

    expect(output.join('')).toBe('```html\n<html></html>\n```');
    expect(fetchMock).toHaveBeenCalledWith('/api/html', expect.objectContaining({ method: 'POST' }));
  });

  it('streams direct HTML test answers through the dedicated endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(responseStream('data: {"choices":[{"delta":{"content":"html"}}]}\n\n'), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock); const output: string[] = [];
    await streamDirectHtml({ body: { messages: [] }, onText: (text) => output.push(text), signal: new AbortController().signal, token: 'test-token' });
    expect(output).toEqual(['html']); expect(fetchMock).toHaveBeenCalledWith('/api/direct-html', expect.objectContaining({ method: 'POST' }));
  });

  it('streams default formal answers through the Gemini source endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(responseStream('data: {"choices":[{"delta":{"content":"source"}}]}\n\n'), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const output: string[] = [];
    await streamSource({ body: { messages: [] }, onText: (text) => output.push(text), signal: new AbortController().signal, token: 'test-token' });
    expect(output).toEqual(['source']);
    expect(fetchMock).toHaveBeenCalledWith('/api/source', expect.objectContaining({ method: 'POST' }));
  });

  it('streams the preamble through its dedicated endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(responseStream('data: {"choices":[{"delta":{"content":"{intro}"}}]}\n\n'), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const output: string[] = [];
    await streamPreamble({ body: { question: 'q', firstTurn: true }, onText: (text) => output.push(text), signal: new AbortController().signal, token: 'test-token' });
    expect(output).toEqual(['{intro}']);
    expect(fetchMock).toHaveBeenCalledWith('/api/preamble', expect.objectContaining({ method: 'POST' }));
  });

  it('consumes a final SSE event without a trailing separator', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(responseStream(
      'data: {"choices":[{"delta":{"content":"final"}}]}',
    ), { status: 200 })));

    const output: string[] = [];
    await streamHtml({ body: {}, onText: (text) => output.push(text), signal: new AbortController().signal, token: 'test-token' });
    expect(output).toEqual(['final']);
  });

  it('surfaces upstream stream errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(responseStream(
      'data: {"error":{"message":"gateway failed"}}\n\n',
    ), { status: 200 })));

    await expect(streamChat({
      body: {},
      onText: vi.fn(),
      signal: new AbortController().signal,
      token: 'test-token',
    })).rejects.toThrow('gateway failed');
  });
});
