const polyfillScriptPattern = /<script\b[^>]*\bsrc=["']https:\/\/(?:cdn\.)?polyfill\.io\/[^"']*["'][^>]*>\s*<\/script\s*>/gi;
const polyfillUrlPattern = /https:\/\/(?:cdn\.)?polyfill\.io\/[^"'\s<>]*/gi;

export const rewriteExternalResources = (content: string) => content
  .replace(polyfillScriptPattern, '')
  .replace(polyfillUrlPattern, '');

export const isBlockedPreviewUrl = (value: string) => {
  try {
    const url = new URL(value, 'about:blank');
    return url.hostname === 'polyfill.io' || url.hostname === 'cdn.polyfill.io';
  } catch { return false; }
};
