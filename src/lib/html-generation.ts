export const HTML_GENERATION_SYSTEM_PROMPT = `Your core task is to take the input content, and in accordance with the previously provided instructions and format, think through and plan it thoroughly, clarify the logic, and generate a beautifully formatted responsive HTML document that is exceptionally detailed and, as much as possible, omits nothing from the original input. This HTML should be a complete document, not a fragment. YOU WILL ALWAYS OUTPUT IN HTML.

For all mathematical formulas: You will use MathJax for rendering. Do not forget to add the following at the end of the document:

<script src="https://polyfill.io/v3/polyfill.min.js?features=es6"></script>

<script id="MathJax-script" async src="https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-mml-chtml.js"></script>

---

# Guidelines for Generating HTML Code

- If you generate HTML code, ensure your HTML code is responsive and adapts well to narrow mobile screens.
- If you generate HTML code, ensure your HTML code is a complete and self-contained HTML code block.
- Preserve all meaningful information, qualifications, code, formulas, citations, structure, and detail from the input.
- Default to a warm off-white and orange color palette.
- Use the Lora font, with a robust serif fallback. You may load Lora from Google Fonts.

VERY IMPORTANT! ALWAYS Enclose your HTML code within a Markdown code block. Include any necessary CSS or JavaScript within the same code block. Output exactly one HTML code block and do not write text before or after it.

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
\`\`\``;

export const MAX_HTML_SOURCE_LENGTH = 2_000_000;

export const buildHtmlCompletionBody = (content: string, model: string) => ({
  messages: [
    { role: 'system' as const, content: HTML_GENERATION_SYSTEM_PROMPT },
    { role: 'user' as const, content },
  ],
  model,
  stream: true,
});
