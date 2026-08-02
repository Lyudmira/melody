import { describe, expect, it } from 'vitest';
import { buildPreambleCompletionBody, FIRST_TURN_PREAMBLE_SYSTEM_PROMPT, parsePreambleEnvelope, PREAMBLE_SYSTEM_PROMPT } from './preamble-generation';

describe('preamble generation', () => {
  it('pins mini, no reasoning, no storage, and fixed messages', () => {
    expect(buildPreambleCompletionBody('Question', true, 'gpt-5.4-mini')).toEqual({
      messages: [{ role: 'system', content: FIRST_TURN_PREAMBLE_SYSTEM_PROMPT }, { role: 'user', content: 'Question' }],
      model: 'gpt-5.4-mini', reasoning_effort: 'none', store: false, stream: true,
    });
  });
  it('uses an appended learner profile prompt when provided', () => {
    expect(buildPreambleCompletionBody('Question', true, 'gpt-5.4-mini', 'Custom profile prompt').messages[0]).toEqual({ role: 'system', content: 'Custom profile prompt' });
  });
  it('uses a separate prompt without title instructions after the first turn', () => {
    const body = buildPreambleCompletionBody('Follow-up', false, 'gpt-5.4-mini');
    expect(body.messages).toEqual([{ role: 'system', content: PREAMBLE_SYSTEM_PROMPT }, { role: 'user', content: 'Follow-up' }]);
    expect(PREAMBLE_SYSTEM_PROMPT).not.toContain('title');
    expect(PREAMBLE_SYSTEM_PROMPT).not.toContain('before or after the structure');
    expect(FIRST_TURN_PREAMBLE_SYSTEM_PROMPT).not.toContain('before or after the structure');
    expect(FIRST_TURN_PREAMBLE_SYSTEM_PROMPT).toContain('a second pair of {}');
    expect(FIRST_TURN_PREAMBLE_SYSTEM_PROMPT).toContain('output an empty first pair of {}, followed by the title inside the second pair of {}');
    expect(PREAMBLE_SYSTEM_PROMPT).toContain('a short prologue');
    expect(PREAMBLE_SYSTEM_PROMPT).toContain('Do not reveal what that model will do');
    expect(PREAMBLE_SYSTEM_PROMPT).toContain('NEVER output any formula');
    expect(PREAMBLE_SYSTEM_PROMPT).toContain('Do not use LaTeX');
    expect(FIRST_TURN_PREAMBLE_SYSTEM_PROMPT).toContain('NEVER output any formula');
    expect(FIRST_TURN_PREAMBLE_SYSTEM_PROMPT).toContain('Do not use LaTeX');
  });
  it('streams the first brace before completion', () => expect(parsePreambleEnvelope('noise{铺垫内容', true)).toEqual({ preamble: '铺垫内容' }));
  it('extracts a valid first-turn title', () => expect(parsePreambleEnvelope('{铺垫内容}{完整回答标题}', true)).toEqual({ preamble: '铺垫内容', title: '完整回答标题' }));
  it('extracts only a title when the first-turn introduction is empty', () => expect(parsePreambleEnvelope('{}{Short greeting}', true)).toEqual({ preamble: '', title: 'Short greeting' }));
  it('ignores title on later turns', () => expect(parsePreambleEnvelope('{铺垫内容}{完整回答标题}', false)).toEqual({ preamble: '铺垫内容' }));
  it('accepts any non-empty title', () => expect(parsePreambleEnvelope('{铺垫内容}{短}', true)).toEqual({ preamble: '铺垫内容', title: '短' }));
});
