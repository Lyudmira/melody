import { describe, expect, it } from 'vitest';
import { buildPreambleCompletionBody, FIRST_TURN_PREAMBLE_SYSTEM_PROMPT, parsePreambleEnvelope, PREAMBLE_SYSTEM_PROMPT } from './preamble-generation';

describe('preamble generation', () => {
  it('pins mini, no reasoning, no storage, and fixed messages', () => {
    expect(buildPreambleCompletionBody('Question', true, 'gpt-5.4-mini')).toEqual({
      messages: [{ role: 'system', content: FIRST_TURN_PREAMBLE_SYSTEM_PROMPT }, { role: 'user', content: 'Question' }],
      model: 'gpt-5.4-mini', reasoning_effort: 'none', store: false, stream: true,
    });
  });
  it('uses a separate prompt without title instructions after the first turn', () => {
    const body = buildPreambleCompletionBody('Follow-up', false, 'gpt-5.4-mini');
    expect(body.messages).toEqual([{ role: 'system', content: PREAMBLE_SYSTEM_PROMPT }, { role: 'user', content: 'Follow-up' }]);
    expect(PREAMBLE_SYSTEM_PROMPT).not.toContain('标题');
    expect(PREAMBLE_SYSTEM_PROMPT).not.toContain('结构前后');
    expect(FIRST_TURN_PREAMBLE_SYSTEM_PROMPT).not.toContain('结构前后');
    expect(FIRST_TURN_PREAMBLE_SYSTEM_PROMPT).toContain('第二个{}');
    expect(PREAMBLE_SYSTEM_PROMPT).toContain('一个短短的序章');
    expect(PREAMBLE_SYSTEM_PROMPT).toContain('不要透露那个模型会做什么');
  });
  it('streams the first brace before completion', () => expect(parsePreambleEnvelope('noise{铺垫内容', true)).toEqual({ preamble: '铺垫内容' }));
  it('extracts a valid first-turn title', () => expect(parsePreambleEnvelope('{铺垫内容}{完整回答标题}', true)).toEqual({ preamble: '铺垫内容', title: '完整回答标题' }));
  it('ignores title on later turns', () => expect(parsePreambleEnvelope('{铺垫内容}{完整回答标题}', false)).toEqual({ preamble: '铺垫内容' }));
  it('accepts any non-empty title', () => expect(parsePreambleEnvelope('{铺垫内容}{短}', true)).toEqual({ preamble: '铺垫内容', title: '短' }));
});
