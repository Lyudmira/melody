import type { PreviewSnapshot } from '../types';

export const FRAME_ERROR = 'melody-html-preview:error';
export const FRAME_HEIGHT = 'melody-html-preview:height';
export const FRAME_READY = 'melody-html-preview:ready';
export const FRAME_UPDATE = 'melody-html-preview:update';

export interface ParentUpdateMessage { type: typeof FRAME_UPDATE; frameId: string; nonce: string; sequence: number; payload: PreviewSnapshot; }
export type FrameMessage =
  | { type: typeof FRAME_READY; frameId: string; nonce: string }
  | { type: typeof FRAME_HEIGHT; frameId: string; nonce: string; height: number }
  | { type: typeof FRAME_ERROR; frameId: string; nonce: string; message: string };
