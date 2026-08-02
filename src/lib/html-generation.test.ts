import { describe, expect, it } from 'vitest';

import { buildHtmlCompletionBody, HTML_GENERATION_SYSTEM_PROMPT } from './html-generation';
import { FLASH_THINKING_SYSTEM_INSTRUCTION } from './flash-thinking';

describe('HTML completion request', () => {
  it('places the fixed prompt before the GPT source and streams the pinned model', () => {
    const body = buildHtmlCompletionBody('GPT source', 'gemini-3.5-flash-extra-low');
    expect(body).toEqual({
      messages: [
        { role: 'system', content: `${HTML_GENERATION_SYSTEM_PROMPT}\n\n${FLASH_THINKING_SYSTEM_INSTRUCTION}` },
        { role: 'user', content: 'GPT source' },
      ],
      model: 'gemini-3.5-flash-extra-low',
      stream: true,
    });
  });

  it('uses an edited global renderer prompt when provided', () => {
    const body = buildHtmlCompletionBody('GPT source', 'gemini-3.5-flash-extra-low', 'Custom HTML prompt');
    expect(body.messages[0]).toEqual({ role: 'system', content: `Custom HTML prompt\n\n${FLASH_THINKING_SYSTEM_INSTRUCTION}` });
  });

  it('contains the required visual and MathJax instructions', () => {
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('off-white and orange');
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('Lora');
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('mathjax@4/tex-chtml.js');
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain("inlineMath: [['$', '$']");
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('processEscapes: true');
    expect(HTML_GENERATION_SYSTEM_PROMPT).not.toContain('polyfill.io');
    expect(HTML_GENERATION_SYSTEM_PROMPT).toContain('```html');
  });
});
