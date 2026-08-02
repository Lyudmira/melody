import { DEFAULT_SANDBOX } from '../constants';
import { FRAME_ERROR, FRAME_HEIGHT, FRAME_READY, FRAME_SCROLL, FRAME_UPDATE } from '../protocol/messages';
import { FRAME_RUNTIME_SOURCE } from '../generated/frameRuntime.generated';
import { escapeInlineScript, inlineScript } from './escapeInlineScript';

const mathJaxConfig = `window.MathJax={tex:{inlineMath:[['$','$'],['\\\(','\\\)']],displayMath:[['$$','$$'],['\\\[','\\\]']],processEscapes:true},startup:{ready:function(){MathJax.startup.defaultReady();MathJax.startup.promise.then(function(){if(window.__MELODY_MATHJAX_READY__)window.__MELODY_MATHJAX_READY__();});}}};`;
const mathJaxLoader = '<script id="MathJax-script" defer src="https://cdn.jsdelivr.net/npm/mathjax@4/tex-chtml.js"></script>';

export { DEFAULT_SANDBOX };

export const buildShellDocument = ({ background, darkMode = false, frameId, nonce }: { background?: string; darkMode?: boolean; frameId: string; nonce: string }) => {
  const config = escapeInlineScript(`window.__MELODY_PREVIEW_CONFIG__=${JSON.stringify({ errorType: FRAME_ERROR, frameId, heightType: FRAME_HEIGHT, nonce, readyType: FRAME_READY, scrollType: FRAME_SCROLL, updateType: FRAME_UPDATE })};`);
  const dark = darkMode ? 'html{filter:invert(.9) hue-rotate(180deg);background:#fff}img,picture,video,canvas{filter:invert(1) hue-rotate(180deg)}' : '';
  const base = `html,body{margin:0;padding:0;min-height:0!important;height:auto!important;overflow-y:hidden!important;overscroll-behavior-y:none!important}html{overflow-x:auto!important}body{overflow-x:visible!important;${background ? `background:${background};` : ''}color-scheme:light dark}${dark}`;
  return `<!doctype html><html><head><meta charset="utf-8"><base href="about:blank"><style>${base}</style><style id="melody-user-style"></style>${inlineScript(config)}${inlineScript(FRAME_RUNTIME_SOURCE)}${inlineScript(mathJaxConfig)}${mathJaxLoader}</head><body></body></html>`;
};
