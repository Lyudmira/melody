import { describe, expect, it } from 'vitest';
import { buildDirectHtmlCompletionBody, DIRECT_HTML_SYSTEM_PROMPT } from './direct-html-generation';
import { FLASH_THINKING_SYSTEM_INSTRUCTION } from './flash-thinking';

describe('direct HTML generation', () => {
  it('places the independent answer prompt before the visible conversation', () => {
    const messages = [{ role: 'user' as const, content: 'Question' }];
    expect(buildDirectHtmlCompletionBody(messages, 'gemini-3.5-flash-extra-low')).toEqual({ messages: [{ role: 'system', content: `${DIRECT_HTML_SYSTEM_PROMPT}\n\n${FLASH_THINKING_SYSTEM_INSTRUCTION}` }, ...messages], model: 'gemini-3.5-flash-extra-low', stream: true });
  });
  it('uses an edited global prompt when provided', () => {
    const messages = [{ role: 'user' as const, content: 'Question' }];
    expect(buildDirectHtmlCompletionBody(messages, 'gemini-3.5-flash-extra-low', 'Custom direct prompt').messages[0]).toEqual({ role: 'system', content: `Custom direct prompt\n\n${FLASH_THINKING_SYSTEM_INSTRUCTION}` });
  });
  it('asks for a deep answer rather than reformatting input', () => { expect(DIRECT_HTML_SYSTEM_PROMPT).toContain('answer the user'); expect(DIRECT_HTML_SYSTEM_PROMPT).toContain('do not merely reformat'); });
  it('requests current configured MathJax without polyfill.io', () => { expect(DIRECT_HTML_SYSTEM_PROMPT).toContain('mathjax@4/tex-chtml.js'); expect(DIRECT_HTML_SYSTEM_PROMPT).toContain("inlineMath: [['$', '$']"); expect(DIRECT_HTML_SYSTEM_PROMPT).toContain('processEscapes: true'); expect(DIRECT_HTML_SYSTEM_PROMPT).not.toContain('polyfill.io'); });
});
