import { FRAME_ERROR, FRAME_HEIGHT, FRAME_WORD_CLICK, FRAME_WORD_HOVER, FRAME_WORD_LEAVE } from '../protocol/messages';
import { AUTO_HEIGHT_SOURCE, STORAGE_SHIM_SOURCE } from '../generated/frameRuntime.generated';
import { inlineScript } from './escapeInlineScript';
import { rewriteExternalResources } from './rewriteExternalResources';
import { buildWordLookupSource } from './wordLookupScript';

const baseTagPattern = /<base\b[^>]*>/i;
const mathJaxScriptPattern = /<script\b[^>]*\bsrc=["'][^"']*mathjax[^"']*["'][^>]*>/i;
const texPattern = /(?:\$\$[\s\S]+?\$\$|\$(?!\s)[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/;
const mathJaxConfig = `window.MathJax=Object.assign({},window.MathJax||{},{tex:Object.assign({},window.MathJax&&window.MathJax.tex||{},{inlineMath:[['$','$'],['\\\(','\\\)']],displayMath:[['$$','$$'],['\\\[','\\\]']],processEscapes:true})});`;
const mathJaxLoader = '<script id="MathJax-script" async src="https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-mml-chtml.js"></script>';

const mathJaxBootstrap = (content: string) => texPattern.test(content)
  ? `${inlineScript(mathJaxConfig)}${mathJaxScriptPattern.test(content) ? '' : mathJaxLoader}`
  : '';

export const buildStaticDocument = ({ background, content, darkMode = false, frameId, nonce }: { background?: string; content: string; darkMode?: boolean; frameId: string; nonce: string }) => {
  const withoutBase = rewriteExternalResources(content).replace(baseTagPattern, '');
  const config = `window.__MELODY_PREVIEW_CONFIG__=${JSON.stringify({ errorType: FRAME_ERROR, frameId, heightType: FRAME_HEIGHT, nonce })};`;
  const dark = darkMode ? 'html{filter:invert(.9) hue-rotate(180deg);background:#fff}img,picture,video,canvas{filter:invert(1) hue-rotate(180deg)}' : '';
  const wordLookup = buildWordLookupSource(FRAME_WORD_HOVER, FRAME_WORD_LEAVE, FRAME_WORD_CLICK);
  const injected = `<base href="about:blank"><style>html,body{margin:0;padding:0;${background ? `background:${background};` : ''}color-scheme:light dark}${dark}</style>${inlineScript(config)}${inlineScript(STORAGE_SHIM_SOURCE)}${inlineScript(AUTO_HEIGHT_SOURCE)}${inlineScript(wordLookup)}${mathJaxBootstrap(withoutBase)}`;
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
