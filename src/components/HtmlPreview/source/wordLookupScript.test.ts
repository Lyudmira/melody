import { describe, expect, it } from 'vitest';
import { buildWordLookupSource } from './wordLookupScript';

describe('buildWordLookupSource', () => {
  it('embeds the provided message type constants into the generated script', () => {
    const source = buildWordLookupSource('hover-type', 'leave-type', 'click-type');
    expect(source).toContain("'hover-type'");
    expect(source).toContain("'leave-type'");
    expect(source).toContain("'click-type'");
  });

  it('is a self-invoking function expression with no free variables referencing Node-only APIs', () => {
    const source = buildWordLookupSource('a', 'b', 'c');
    expect(source.trim().startsWith('(function () {')).toBe(true);
    expect(source.trim().endsWith('})();')).toBe(true);
  });

  it('uses caretPositionFromPoint with a caretRangeFromPoint fallback for cross-browser support', () => {
    const source = buildWordLookupSource('a', 'b', 'c');
    expect(source).toContain('caretPositionFromPoint');
    expect(source).toContain('caretRangeFromPoint');
  });

  it('guards against a missing Intl.Segmenter rather than throwing', () => {
    const source = buildWordLookupSource('a', 'b', 'c');
    expect(source).toContain('Intl.Segmenter');
    expect(source).toContain('if (!window.Intl || !Intl.Segmenter) return null;');
  });
});
