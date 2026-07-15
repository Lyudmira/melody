import { describe, expect, it } from 'vitest';
import { buildPreambleCompletionBody, parsePreambleEnvelope, PREAMBLE_SYSTEM_PROMPT } from './preamble-generation';

describe('preamble generation', () => {
  it('pins mini, no reasoning, no storage, and fixed messages', () => {
    expect(buildPreambleCompletionBody('Question', true, 'gpt-5.4-mini')).toEqual({
      messages: [{ role: 'system', content: PREAMBLE_SYSTEM_PROMPT }, { role: 'user', content: '这是第一个问题。\n\nQuestion' }],
      model: 'gpt-5.4-mini', reasoning_effort: 'none', store: false, stream: true,
    });
  });
  it('streams the first brace before completion', () => expect(parsePreambleEnvelope('noise{铺垫内容', true)).toEqual({ preamble: '铺垫内容' }));
  it('extracts a valid first-turn title', () => expect(parsePreambleEnvelope('{铺垫内容}{完整回答标题}', true)).toEqual({ preamble: '铺垫内容', title: '完整回答标题' }));
  it('ignores title on later turns', () => expect(parsePreambleEnvelope('{铺垫内容}{完整回答标题}', false)).toEqual({ preamble: '铺垫内容' }));
  it('rejects titles outside the configured length', () => expect(parsePreambleEnvelope('{铺垫内容}{短}', true)).toEqual({ preamble: '铺垫内容' }));
});
