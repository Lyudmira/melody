const POLYFILL_MIRROR = 'https://cdnjs.cloudflare.com/polyfill/v3/polyfill.min.js';
const polyfillPattern = /https:\/\/(?:cdn\.)?polyfill\.io\/v3\/polyfill(?:\.min)?\.js(\?[^"'\s<>]*)?/gi;

export const rewriteExternalResources = (content: string) => content.replace(polyfillPattern, (_match, query: string | undefined) => `${POLYFILL_MIRROR}${query || ''}`);
export const isBlockedPreviewUrl = (value: string) => {
  try {
    const url = new URL(value, 'about:blank');
    return url.hostname === 'polyfill.io' || url.hostname === 'cdn.polyfill.io';
  } catch { return false; }
};
