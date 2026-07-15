import { DEFAULT_SANDBOX } from '../constants';
import { FRAME_ERROR, FRAME_HEIGHT, FRAME_READY, FRAME_UPDATE } from '../protocol/messages';
import { FRAME_RUNTIME_SOURCE } from '../generated/frameRuntime.generated';
import { escapeInlineScript, inlineScript } from './escapeInlineScript';

export { DEFAULT_SANDBOX };

export const buildShellDocument = ({ background, frameId, nonce }: { background?: string; frameId: string; nonce: string }) => {
  const config = escapeInlineScript(`window.__MELODY_PREVIEW_CONFIG__=${JSON.stringify({ errorType: FRAME_ERROR, frameId, heightType: FRAME_HEIGHT, nonce, readyType: FRAME_READY, updateType: FRAME_UPDATE })};`);
  const base = `html,body{margin:0;padding:0;${background ? `background:${background};` : ''}color-scheme:light dark}`;
  return `<!doctype html><html><head><meta charset="utf-8"><base href="about:blank"><style>${base}</style><style id="melody-user-style"></style>${inlineScript(config)}${inlineScript(FRAME_RUNTIME_SOURCE)}</head><body></body></html>`;
};
