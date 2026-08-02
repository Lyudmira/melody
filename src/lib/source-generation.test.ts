import { describe, expect, it } from 'vitest';
import { buildSourceCompletionBody, SOURCE_GENERATION_SYSTEM_PROMPT } from './source-generation';

describe('Gemini source generation', () => {
  it('uses the active global prompt and disables visible reasoning', () => {
    const messages = [{ role: 'user' as const, content: 'Question' }];
    expect(buildSourceCompletionBody(messages, 'gemini-3.5-flash-extra-low')).toEqual({
      messages: [{ role: 'system', content: SOURCE_GENERATION_SYSTEM_PROMPT }, ...messages],
      model: 'gemini-3.5-flash-extra-low',
      reasoning_effort: 'none',
      stream: true,
    });
    expect(buildSourceCompletionBody(messages, 'gemini-3.5-flash-extra-low', 'Custom source prompt').messages[0]).toEqual({ role: 'system', content: 'Custom source prompt' });
  });
});
