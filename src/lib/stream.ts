const streamCompletion = async ({ body, endpoint, onText, signal, token }: {
  body: unknown;
  endpoint: string;
  onText: (text: string) => void;
  signal: AbortSignal;
  token: string;
}) => {
  const response = await fetch(endpoint, { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Melody-Question-Token': token }, method: 'POST', signal });
  if (!response.ok || !response.body) {
    const text = await response.text();
    try {
      const payload = JSON.parse(text) as { error?: string };
      throw new Error(payload.error || `Request failed: ${response.status}`);
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error(text || `Request failed: ${response.status}`);
      throw error;
    }
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const consume = (event: string) => {
    for (const line of event.split('\n')) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      const parsed = JSON.parse(data) as { error?: { message?: string }; choices?: Array<{ delta?: { content?: string } }> };
      if (parsed.error) throw new Error(parsed.error.message || 'Upstream stream error');
      const text = parsed.choices?.[0]?.delta?.content;
      if (text) onText(text);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    const events = buffer.split('\n\n');
    buffer = events.pop() || '';
    for (const event of events) consume(event);
  }
  buffer += decoder.decode().replace(/\r\n/g, '\n');
  if (buffer.trim()) consume(buffer);
};

export const streamChat = (options: Omit<Parameters<typeof streamCompletion>[0], 'endpoint'>) => streamCompletion({ ...options, endpoint: '/api/chat' });
export const streamHtml = (options: Omit<Parameters<typeof streamCompletion>[0], 'endpoint'>) => streamCompletion({ ...options, endpoint: '/api/html' });
export const streamPreamble = (options: Omit<Parameters<typeof streamCompletion>[0], 'endpoint'>) => streamCompletion({ ...options, endpoint: '/api/preamble' });
export const streamSource = (options: Omit<Parameters<typeof streamCompletion>[0], 'endpoint'>) => streamCompletion({ ...options, endpoint: '/api/source' });
export const streamDirectHtml = (options: Omit<Parameters<typeof streamCompletion>[0], 'endpoint'>) => streamCompletion({ ...options, endpoint: '/api/direct-html' });
export const streamStarterQuestions = (options: Omit<Parameters<typeof streamCompletion>[0], 'endpoint'>) => streamCompletion({ ...options, endpoint: '/api/starter-questions' });
export const streamConceptCard = (options: Omit<Parameters<typeof streamCompletion>[0], 'endpoint'>) => streamCompletion({ ...options, endpoint: '/api/concepts' });
