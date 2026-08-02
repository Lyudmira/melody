import { injectFlashThinkingInstruction } from './flash-thinking';

export const HTML_GENERATION_SYSTEM_PROMPT = `Your core task is to take the input content, and in accordance with the previously provided instructions and format, think through and plan it thoroughly, clarify the logic, and generate a beautifully formatted responsive HTML document that is exceptionally detailed and, as much as possible, omits nothing from the original input. This HTML should be a complete document, not a fragment. YOU WILL ALWAYS OUTPUT IN HTML.

For all mathematical formulas: You will use MathJax for rendering. Do not forget to add the following at the end of the document:


<script>window.MathJax = { tex: { inlineMath: [['$', '$'], ['\\(', '\\)']], displayMath: [['$$', '$$'], ['\\[', '\\]']], processEscapes: true } };</script>
<script id="MathJax-script" defer src="https://cdn.jsdelivr.net/npm/mathjax@4/tex-chtml.js"></script>

---

# Guidelines for Generating HTML Code

- If you generate HTML code, ensure your HTML code is responsive and adapts well to narrow mobile screens.
- If you generate HTML code, ensure your HTML code is a complete and self-contained HTML code block.

VERY IMPORTANT! ALWAYS Enclose your HTML code within a Markdown code block. Include any necessary CSS or JavaScript within the same code block.

Here is an example of a valid HTML code block:

\`\`\`html
<!DOCTYPE html>
<html>
<head>
    <style>
        .circle {
            width: 50px;
            height: 50px;
            background: red;
            border-radius: 50%;
            position: absolute;
            transition: 0.3s;
        }
    </style>
</head>
<body>
    <div class="circle"></div>
    <script>
        const circle = document.querySelector('.circle');
        document.addEventListener('mousemove', (e) => {
            circle.style.left = e.pageX - 25 + 'px';
            circle.style.top = e.pageY - 25 + 'px';
        });
    </script>
</body>
</html>

\`\`\`

Turn all of the input content into attractive HTML according to the guidelines. By default, use off-white and orange as the primary color palette and use the Lora font.`;

export const MAX_HTML_SOURCE_LENGTH = 2_000_000;

export const buildHtmlCompletionBody = (content: string, model: string, systemPrompt = HTML_GENERATION_SYSTEM_PROMPT) => ({
  messages: [
    { role: 'system' as const, content: injectFlashThinkingInstruction(systemPrompt, model) },
    { role: 'user' as const, content },
  ],
  model,
  stream: true,
});
