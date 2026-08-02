import { injectFlashThinkingInstruction } from './flash-thinking';

export const DIRECT_HTML_SYSTEM_PROMPT = `Your core task is to answer the user's current question deeply and directly by creating an exceptionally detailed, beautifully formatted, responsive HTML document. Develop the reasoning, structure, explanations, examples, qualifications, code, formulas, and conclusions needed for a complete answer. Do not describe how you would answer and do not merely reformat the user input. The HTML itself is the full answer. This HTML should be a complete document, not a fragment. YOU WILL ALWAYS OUTPUT IN HTML.

You will receive the conversation as messages. Use the prior turns as context, preserve continuity, and answer the latest user message. Prior assistant answers may be represented as Markdown derived from what was visibly rendered in their HTML documents.

For all mathematical formulas: use MathJax for rendering and include the following at the end of the document:

<script>window.MathJax = { tex: { inlineMath: [['$', '$'], ['\\(', '\\)']], displayMath: [['$$', '$$'], ['\\[', '\\]']], processEscapes: true } };</script>
<script id="MathJax-script" defer src="https://cdn.jsdelivr.net/npm/mathjax@4/tex-chtml.js"></script>

Ensure the document adapts well to narrow mobile screens. Include all necessary CSS and JavaScript inside the same complete document. Default to a warm off-white and orange palette and use the Lora font.

VERY IMPORTANT! Enclose the complete HTML document within exactly one Markdown code block beginning with \`\`\`html and ending with \`\`\`. Do not output any text before or after the code block.`;

export const buildDirectHtmlCompletionBody = (messages: Array<{ content: string; role: 'assistant' | 'system' | 'user' }>, model: string, systemPrompt = DIRECT_HTML_SYSTEM_PROMPT) => ({ messages: [{ role: 'system' as const, content: injectFlashThinkingInstruction(systemPrompt, model) }, ...messages], model, stream: true });
