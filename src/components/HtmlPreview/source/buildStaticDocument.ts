import { FRAME_ERROR, FRAME_HEIGHT, FRAME_SCROLL, FRAME_VISIBLE, FRAME_WORD_CLICK, FRAME_WORD_HOVER, FRAME_WORD_LEAVE } from '../protocol/messages';
import { AUTO_HEIGHT_SOURCE, STORAGE_SHIM_SOURCE, TOUCH_SCROLL_SOURCE } from '../generated/frameRuntime.generated';
import { inlineScript } from './escapeInlineScript';
import { cleanGeneratedHtml } from './cleanGeneratedHtml';
import { normalizeGeneratedHtml } from './normalizeGeneratedHtml';
import { rewriteExternalResources } from './rewriteExternalResources';
import { buildWordLookupSource } from './wordLookupScript';

const baseTagPattern = /<base\b[^>]*>/i;
const mathJaxLoaderPattern = /<script\b[^>]*\bsrc=["'][^"']*mathjax[^"']*["'][^>]*>\s*<\/script\s*>/gi;
const mathJaxConfigPattern = /<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?\b(?:window\.)?MathJax\b[\s\S]*?<\/script\s*>/gi;
const texPattern = /(?:\$\$[\s\S]+?\$\$|\$(?!\s)[^$\n]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/;
const mathJaxConfig = `document.documentElement.classList.add('melody-math-loading');window.MathJax=Object.assign({},window.MathJax||{},{tex:Object.assign({},window.MathJax&&window.MathJax.tex||{},{inlineMath:[['$','$'],['\\\(','\\\)']],displayMath:[['$$','$$'],['\\\[','\\\]']],processEscapes:true}),startup:{ready:function(){MathJax.startup.defaultReady();MathJax.startup.promise.finally(function(){document.documentElement.classList.remove('melody-math-loading');window.__MELODY_PREVIEW_REQUEST_VISIBLE__();});}}});`;
const mathJaxLoader = '<script id="MathJax-script" defer src="https://cdn.jsdelivr.net/npm/mathjax@4/tex-chtml.js"></script>';

const mathJaxBootstrap = (content: string) => texPattern.test(content)
  ? `${inlineScript(mathJaxConfig)}${mathJaxLoader}`
  : '';

export const buildStaticDocument = ({ background, content, darkMode = false, frameId, nonce }: { background?: string; content: string; darkMode?: boolean; frameId: string; nonce: string }) => {
  const normalized = normalizeGeneratedHtml(cleanGeneratedHtml(rewriteExternalResources(content)))
    .replace(mathJaxLoaderPattern, '')
    .replace(mathJaxConfigPattern, '');
  const withoutBase = normalized.replace(baseTagPattern, '');
  const config = `window.__MELODY_PREVIEW_CONFIG__=${JSON.stringify({ errorType: FRAME_ERROR, frameId, heightType: FRAME_HEIGHT, nonce, scrollType: FRAME_SCROLL, visibleType: FRAME_VISIBLE })};`;
  const visible = `window.__MELODY_PREVIEW_REQUEST_VISIBLE__=(function(){var requested=false;return function(){if(requested)return;requested=true;var reveal=function(){var fonts=document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve();Promise.resolve(fonts).catch(function(){}).then(function(){requestAnimationFrame(function(){requestAnimationFrame(function(){parent.postMessage({type:window.__MELODY_PREVIEW_CONFIG__.visibleType,frameId:window.__MELODY_PREVIEW_CONFIG__.frameId,nonce:window.__MELODY_PREVIEW_CONFIG__.nonce},'*');});});});};if(document.readyState==='complete')reveal();else window.addEventListener('load',reveal,{once:true});};})();`;
  const reveal = `if(!document.documentElement.classList.contains('melody-math-loading'))window.__MELODY_PREVIEW_REQUEST_VISIBLE__();`;
  const dark = darkMode ? 'html{filter:invert(.9) hue-rotate(180deg);background:#fff}img,picture,video,canvas{filter:invert(1) hue-rotate(180deg)}' : '';
  const wordLookup = buildWordLookupSource(FRAME_WORD_HOVER, FRAME_WORD_LEAVE, FRAME_WORD_CLICK);
  const injected = `<base href="about:blank"><style>html,body{margin:0;padding:0;min-height:0!important;height:auto!important;overflow-y:hidden!important;overscroll-behavior-y:none!important}html{overflow-x:auto!important}body{overflow-x:visible!important;${background ? `background:${background};` : ''}color-scheme:light dark}.melody-math-loading body{visibility:hidden}${dark}</style>${inlineScript(config)}${inlineScript(STORAGE_SHIM_SOURCE)}${inlineScript(AUTO_HEIGHT_SOURCE)}${inlineScript(TOUCH_SCROLL_SOURCE)}${inlineScript(wordLookup)}${inlineScript(visible)}${mathJaxBootstrap(withoutBase)}${inlineScript(reveal)}`;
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
