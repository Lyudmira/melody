import { describe, expect, it } from 'vitest';
import { wordExposureEventId } from './learning-event-id';

describe('wordExposureEventId', () => {
  it('derives a stable kind-prefixed key from the persisted message id', () => {
    expect(wordExposureEventId('production', 'message-123')).toBe('production:message-123');
    expect(wordExposureEventId('production', 'message-123')).toBe('production:message-123');
    expect(wordExposureEventId('reading', 'message-123')).toBe('reading:message-123');
  });
});
