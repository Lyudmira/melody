import { describe, expect, it } from 'vitest';
import { FRAME_HEIGHT, FRAME_READY } from '../protocol/messages';
import { parseFrameMessage } from '../protocol/validateMessage';
const identity = { frameId: 'f', nonce: 'n' };
describe('parseFrameMessage', () => {
  it('accepts valid ready and height messages', () => { expect(parseFrameMessage({ type: FRAME_READY, ...identity }, identity)?.type).toBe(FRAME_READY); expect(parseFrameMessage({ type: FRAME_HEIGHT, ...identity, height: 200 }, identity)?.type).toBe(FRAME_HEIGHT); });
  it('rejects forged and invalid messages', () => { expect(parseFrameMessage({ type: FRAME_READY, frameId: 'x', nonce: 'n' }, identity)).toBeNull(); expect(parseFrameMessage({ type: FRAME_HEIGHT, ...identity, height: Infinity }, identity)).toBeNull(); });
});
