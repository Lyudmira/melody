import type { PreviewSnapshot } from '../types';

export const FRAME_ERROR = 'melody-html-preview:error';
export const FRAME_HEIGHT = 'melody-html-preview:height';
export const FRAME_READY = 'melody-html-preview:ready';
export const FRAME_SCROLL = 'melody-html-preview:scroll';
export const FRAME_UPDATE = 'melody-html-preview:update';
export const FRAME_VISIBLE = 'melody-html-preview:visible';
export const FRAME_WORD_HOVER = 'melody-html-preview:word-hover';
export const FRAME_WORD_LEAVE = 'melody-html-preview:word-leave';
export const FRAME_WORD_CLICK = 'melody-html-preview:word-click';

export interface ParentUpdateMessage { type: typeof FRAME_UPDATE; frameId: string; nonce: string; sequence: number; payload: PreviewSnapshot; }
export interface WordRect { height: number; width: number; x: number; y: number; }
export type FrameMessage =
  | { type: typeof FRAME_READY; frameId: string; nonce: string }
  | { type: typeof FRAME_SCROLL; frameId: string; nonce: string; deltaY: number }
  | { type: typeof FRAME_VISIBLE; frameId: string; nonce: string }
  | { type: typeof FRAME_HEIGHT; frameId: string; nonce: string; height: number }
  | { type: typeof FRAME_ERROR; frameId: string; nonce: string; message: string }
  | { type: typeof FRAME_WORD_HOVER; frameId: string; nonce: string; word: string; context: string; rect: WordRect }
  | { type: typeof FRAME_WORD_LEAVE; frameId: string; nonce: string }
  | { type: typeof FRAME_WORD_CLICK; frameId: string; nonce: string; word: string; context: string; rect: WordRect };
