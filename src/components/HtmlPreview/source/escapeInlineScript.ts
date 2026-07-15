export const escapeInlineScript = (source: string) => source
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '<\\!--')
  .replace(/-->/g, '--\\>')
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029');

export const inlineScript = (source: string) => `<script>${escapeInlineScript(source)}</script>`;
