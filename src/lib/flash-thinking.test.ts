import { describe, expect, it } from 'vitest';
import { FLASH_THINKING_SYSTEM_INSTRUCTION, injectFlashThinkingInstruction } from './flash-thinking';

describe('Flash thinking instruction', () => {
  it.each(['gemini-3.5-flash', 'gemini-3.5-flash-extra-low', 'GEMINI-FLASH-LITE'])('appends the instruction to %s', (model) => {
    expect(injectFlashThinkingInstruction('Base prompt', model)).toBe(`Base prompt\n\n${FLASH_THINKING_SYSTEM_INSTRUCTION}`);
  });

  it('leaves non-Flash model prompts unchanged', () => {
    expect(injectFlashThinkingInstruction('Base prompt', 'gpt-5.6-xhigh')).toBe('Base prompt');
  });
});
