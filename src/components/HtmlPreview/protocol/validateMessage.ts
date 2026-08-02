import { FRAME_ERROR, FRAME_HEIGHT, FRAME_READY, FRAME_SCROLL, FRAME_VISIBLE, FRAME_WORD_CLICK, FRAME_WORD_HOVER, FRAME_WORD_LEAVE, type FrameMessage, type WordRect } from './messages';
import type { PreviewIdentity } from '../types';

const parseRect = (value: unknown): WordRect | null => {
  if (!value || typeof value !== 'object') return null;
  const rect = value as Record<string, unknown>;
  if (typeof rect.x !== 'number' || typeof rect.y !== 'number' || typeof rect.width !== 'number' || typeof rect.height !== 'number') return null;
  if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y) || !Number.isFinite(rect.width) || !Number.isFinite(rect.height)) return null;
  return { height: rect.height, width: rect.width, x: rect.x, y: rect.y };
};

export const parseFrameMessage = (value: unknown, identity: PreviewIdentity): FrameMessage | null => {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (data.frameId !== identity.frameId || data.nonce !== identity.nonce) return null;
  if (data.type === FRAME_READY) return { type: FRAME_READY, frameId: identity.frameId, nonce: identity.nonce };
  if (data.type === FRAME_SCROLL && typeof data.deltaY === 'number' && Number.isFinite(data.deltaY)) return { type: FRAME_SCROLL, frameId: identity.frameId, nonce: identity.nonce, deltaY: Math.max(-200, Math.min(200, data.deltaY)) };
  if (data.type === FRAME_VISIBLE) return { type: FRAME_VISIBLE, frameId: identity.frameId, nonce: identity.nonce };
  if (data.type === FRAME_HEIGHT && typeof data.height === 'number' && Number.isFinite(data.height) && data.height > 0) {
    return { type: FRAME_HEIGHT, frameId: identity.frameId, nonce: identity.nonce, height: data.height };
  }
  if (data.type === FRAME_ERROR && typeof data.message === 'string') {
    return { type: FRAME_ERROR, frameId: identity.frameId, nonce: identity.nonce, message: data.message.slice(0, 1000) };
  }
  if (data.type === FRAME_WORD_LEAVE) return { type: FRAME_WORD_LEAVE, frameId: identity.frameId, nonce: identity.nonce };
  if ((data.type === FRAME_WORD_HOVER || data.type === FRAME_WORD_CLICK) && typeof data.word === 'string' && data.word.trim() && typeof data.context === 'string') {
    const rect = parseRect(data.rect);
    if (!rect) return null;
    return { type: data.type, frameId: identity.frameId, nonce: identity.nonce, word: data.word.slice(0, 200), context: data.context.slice(0, 600), rect };
  }
  return null;
};
