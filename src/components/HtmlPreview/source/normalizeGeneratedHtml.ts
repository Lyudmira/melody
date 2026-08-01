const singleLineDisplayMathPattern = /\$\$([^\r\n$]+?)\$\$/g;
const casesEnvironmentPattern = /\\begin\{cases\}[\s\S]*?\\end\{cases\}/g;
const sec9IdPattern = /(\bid\s*=\s*["'])sec9(["'])/gi;
const sec9HrefPattern = /(\bhref\s*=\s*["']#)sec9(["'])/gi;

export const normalizeGeneratedHtml = (content: string) => content
  .replace(singleLineDisplayMathPattern, (_match, formula: string) => `$${formula}$`)
  .replace(casesEnvironmentPattern, (environment) => environment.replace(/>(?![a-z][a-z0-9]+;|#\d+;|#x[\da-f]+;)/gi, '&gt;'))
  .replace(sec9IdPattern, '$1sec8$2')
  .replace(sec9HrefPattern, '$1sec8$2');
