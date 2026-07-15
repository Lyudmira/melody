import { FRAME_ERROR, FRAME_HEIGHT } from '../protocol/messages';
import { AUTO_HEIGHT_SOURCE, STORAGE_SHIM_SOURCE } from '../generated/frameRuntime.generated';
import { inlineScript } from './escapeInlineScript';
import { rewriteExternalResources } from './rewriteExternalResources';

const baseTagPattern = /<base\b[^>]*>/i;

export const buildStaticDocument = ({ background, content, darkMode = false, frameId, nonce }: { background?: string; content: string; darkMode?: boolean; frameId: string; nonce: string }) => {
  const withoutBase = rewriteExternalResources(content).replace(baseTagPattern, '');
  const config = `window.__MELODY_PREVIEW_CONFIG__=${JSON.stringify({ errorType: FRAME_ERROR, frameId, heightType: FRAME_HEIGHT, nonce })};`;
  const dark = darkMode ? 'html{filter:invert(.9) hue-rotate(180deg);background:#fff}img,picture,video,canvas{filter:invert(1) hue-rotate(180deg)}' : '';
  const injected = `<base href="about:blank"><style>html,body{margin:0;padding:0;${background ? `background:${background};` : ''}color-scheme:light dark}${dark}</style>${inlineScript(config)}${inlineScript(STORAGE_SHIM_SOURCE)}${inlineScript(AUTO_HEIGHT_SOURCE)}`;
  const head = withoutBase.match(/<head\b[^>]*>/i);
  if (head?.index !== undefined) {
    const index = head.index + head[0].length;
    return withoutBase.slice(0, index) + injected + withoutBase.slice(index);
  }
  const html = withoutBase.match(/<html\b[^>]*>/i);
  if (html?.index !== undefined) {
    const index = html.index + html[0].length;
    return withoutBase.slice(0, index) + `<head><meta charset="utf-8">${injected}</head>` + withoutBase.slice(index);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${injected}</head><body>${withoutBase}</body></html>`;
};
