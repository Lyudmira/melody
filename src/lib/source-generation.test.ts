import { describe, expect, it } from 'vitest';
import { buildSourceCompletionBody } from './source-generation';

describe('Gemini source generation', () => {
  it('disables visible reasoning by default', () => {
    const messages = [{ role: 'user' as const, content: 'Question' }];
    expect(buildSourceCompletionBody(messages, 'gemini-3-flash-preview')).toEqual({
      messages,
      model: 'gemini-3-flash-preview',
      reasoning_effort: 'none',
      stream: true,
    });
  });
});
