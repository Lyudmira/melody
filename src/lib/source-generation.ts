export const buildSourceCompletionBody = (messages: Array<{ content: string; role: 'assistant' | 'system' | 'user' }>, model: string) => ({ messages, model, reasoning_effort: 'none', stream: true });
