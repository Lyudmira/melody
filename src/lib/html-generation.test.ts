import { describe, expect, it } from 'vitest';

import { buildHtmlCompletionBody, HTML_GENERATION_SYSTEM_PROMPT } from './html-generation';

describe('HTML completion request', () => {
  it('places the fixed prompt before the GPT source and streams the pinned model', () => {
    const body = buildHtmlCompletionBody('GPT source', 'gemini-3-flash-preview');
    expect(body).toEqual({
      messages: [
        { role: 'system', content: HTML_GENERATION_SYSTEM_PROMPT },
        { role: 'user', content: 'GPT source' },
      ],
      model: 'gemini-3-flash-preview',
      stream: true,
    });
  });

  it('contains the required visual and MathJax instructions', () => {
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('warm off-white and orange');
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('Lora');
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('mathjax@3.2.2');
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('```html');
  });
});
