import { FRAME_ERROR, FRAME_HEIGHT, FRAME_READY, type FrameMessage } from './messages';
import type { PreviewIdentity } from '../types';

export const parseFrameMessage = (value: unknown, identity: PreviewIdentity): FrameMessage | null => {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (data.frameId !== identity.frameId || data.nonce !== identity.nonce) return null;
  if (data.type === FRAME_READY) return { type: FRAME_READY, frameId: identity.frameId, nonce: identity.nonce };
  if (data.type === FRAME_HEIGHT && typeof data.height === 'number' && Number.isFinite(data.height) && data.height > 0) {
    return { type: FRAME_HEIGHT, frameId: identity.frameId, nonce: identity.nonce, height: data.height };
  }
  if (data.type === FRAME_ERROR && typeof data.message === 'string') {
    return { type: FRAME_ERROR, frameId: identity.frameId, nonce: identity.nonce, message: data.message.slice(0, 1000) };
  }
  return null;
};
