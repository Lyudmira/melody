export const streamChat = async ({ body, onText, signal }: {
  body: unknown;
  onText: (text: string) => void;
  signal: AbortSignal;
}) => {
  const response = await fetch('/api/chat', { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, method: 'POST', signal });
  if (!response.ok || !response.body) throw new Error((await response.text()) || `Request failed: ${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() || '';
    for (const event of events) {
      for (const line of event.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        const parsed = JSON.parse(data) as { error?: { message?: string }; choices?: Array<{ delta?: { content?: string } }> };
        if (parsed.error) throw new Error(parsed.error.message || 'Upstream stream error');
        const text = parsed.choices?.[0]?.delta?.content;
        if (text) onText(text);
      }
    }
  }
};
