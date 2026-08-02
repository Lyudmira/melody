import { describe, expect, it } from 'vitest';
import { FRAME_HEIGHT, FRAME_READY, FRAME_SCROLL, FRAME_WORD_CLICK, FRAME_WORD_HOVER, FRAME_WORD_LEAVE } from '../protocol/messages';
import { parseFrameMessage } from '../protocol/validateMessage';
const identity = { frameId: 'f', nonce: 'n' };
describe('parseFrameMessage', () => {
  it('accepts valid ready and height messages', () => { expect(parseFrameMessage({ type: FRAME_READY, ...identity }, identity)?.type).toBe(FRAME_READY); expect(parseFrameMessage({ type: FRAME_HEIGHT, ...identity, height: 200 }, identity)?.type).toBe(FRAME_HEIGHT); });
  it('rejects forged and invalid messages', () => { expect(parseFrameMessage({ type: FRAME_READY, frameId: 'x', nonce: 'n' }, identity)).toBeNull(); expect(parseFrameMessage({ type: FRAME_HEIGHT, ...identity, height: Infinity }, identity)).toBeNull(); });


  it('accepts and bounds vertical scroll forwarding', () => {
    expect(parseFrameMessage({ type: FRAME_SCROLL, ...identity, deltaY: 35 }, identity)).toEqual({ type: FRAME_SCROLL, ...identity, deltaY: 35 });
    expect(parseFrameMessage({ type: FRAME_SCROLL, ...identity, deltaY: 500 }, identity)).toEqual({ type: FRAME_SCROLL, ...identity, deltaY: 200 });
  });
  it('accepts a valid word-hover message with a rect', () => {
    const message = parseFrameMessage({ type: FRAME_WORD_HOVER, ...identity, word: 'entropy', context: 'Entropy is a measure of disorder.', rect: { x: 10, y: 20, width: 30, height: 12 } }, identity);
    expect(message).toEqual({ type: FRAME_WORD_HOVER, ...identity, word: 'entropy', context: 'Entropy is a measure of disorder.', rect: { x: 10, y: 20, width: 30, height: 12 } });
  });

  it('accepts a word-leave message with no payload', () => {
    expect(parseFrameMessage({ type: FRAME_WORD_LEAVE, ...identity }, identity)?.type).toBe(FRAME_WORD_LEAVE);
  });

  it('accepts a valid word-click message', () => {
    const message = parseFrameMessage({ type: FRAME_WORD_CLICK, ...identity, word: 'gravity', context: 'Gravity pulls objects together.', rect: { x: 0, y: 0, width: 10, height: 10 } }, identity);
    expect(message?.type).toBe(FRAME_WORD_CLICK);
  });

  it('rejects a word-hover message missing a rect', () => {
    expect(parseFrameMessage({ type: FRAME_WORD_HOVER, ...identity, word: 'entropy', context: 'x' }, identity)).toBeNull();
  });

  it('rejects a word-hover message with a non-finite rect value', () => {
    expect(parseFrameMessage({ type: FRAME_WORD_HOVER, ...identity, word: 'entropy', context: 'x', rect: { x: Infinity, y: 0, width: 10, height: 10 } }, identity)).toBeNull();
  });

  it('rejects a word-hover message with an empty word', () => {
    expect(parseFrameMessage({ type: FRAME_WORD_HOVER, ...identity, word: '  ', context: 'x', rect: { x: 0, y: 0, width: 10, height: 10 } }, identity)).toBeNull();
  });

  it('truncates overly long word and context values', () => {
    const message = parseFrameMessage({ type: FRAME_WORD_HOVER, ...identity, word: 'a'.repeat(500), context: 'b'.repeat(2000), rect: { x: 0, y: 0, width: 1, height: 1 } }, identity);
    expect(message && 'word' in message ? message.word.length : 0).toBe(200);
    expect(message && 'context' in message ? message.context.length : 0).toBe(600);
  });
});
