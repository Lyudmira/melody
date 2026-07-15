import { DEFAULT_SANDBOX } from '../constants';
import { FRAME_ERROR, FRAME_HEIGHT, FRAME_READY, FRAME_UPDATE } from '../protocol/messages';
import { FRAME_RUNTIME_SOURCE } from '../generated/frameRuntime.generated';
import { escapeInlineScript, inlineScript } from './escapeInlineScript';

export { DEFAULT_SANDBOX };

export const buildShellDocument = ({ background, darkMode = false, frameId, nonce }: { background?: string; darkMode?: boolean; frameId: string; nonce: string }) => {
  const config = escapeInlineScript(`window.__MELODY_PREVIEW_CONFIG__=${JSON.stringify({ errorType: FRAME_ERROR, frameId, heightType: FRAME_HEIGHT, nonce, readyType: FRAME_READY, updateType: FRAME_UPDATE })};`);
  const dark = darkMode ? 'html{filter:invert(.9) hue-rotate(180deg);background:#fff}img,picture,video,canvas{filter:invert(1) hue-rotate(180deg)}' : '';
  const base = `html,body{margin:0;padding:0;${background ? `background:${background};` : ''}color-scheme:light dark}${dark}`;
  return `<!doctype html><html><head><meta charset="utf-8"><base href="about:blank"><style>${base}</style><style id="melody-user-style"></style>${inlineScript(config)}${inlineScript(FRAME_RUNTIME_SOURCE)}</head><body></body></html>`;
};
