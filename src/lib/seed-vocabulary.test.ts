import { describe, expect, it } from 'vitest';
import { CJK_TRANSFER_LANGUAGES, isHanCharacter, isPureHanWord, SEED_CORE_WORDS } from './seed-vocabulary';

describe('seed vocabulary', () => {
  it('includes uncontroversial high-frequency English function words', () => {
    for (const word of ['the', 'a', 'is', 'to', 'in', 'of', 'and']) expect(SEED_CORE_WORDS.en).toContain(word);
  });

  it('does not include a real CEFR-A1 list yet, only a placeholder core-word seed', () => {
    // This test documents the known limitation rather than asserting a fabricated dataset:
    // the seed list should stay small (nowhere near a real ~1000-2000 word A1 list) until a
    // real dataset is imported, so nobody mistakes it for one.
    expect(SEED_CORE_WORDS.en.length).toBeLessThan(200);
  });
});

describe('isHanCharacter', () => {
  it('recognizes Han characters shared across Chinese and Japanese', () => {
    expect(isHanCharacter('手')).toBe(true);
    expect(isHanCharacter('紙')).toBe(true);
  });

  it('rejects non-Han scripts', () => {
    expect(isHanCharacter('a')).toBe(false);
    expect(isHanCharacter('あ')).toBe(false); // hiragana
    expect(isHanCharacter('한')).toBe(false); // hangul
  });
});

describe('isPureHanWord', () => {
  it('accepts a word made entirely of Han characters', () => {
    expect(isPureHanWord('手紙')).toBe(true);
    expect(isPureHanWord('歴史')).toBe(true);
  });

  it('rejects a mixed kana/kanji word', () => {
    expect(isPureHanWord('勉強する')).toBe(false);
  });

  it('rejects an empty string', () => {
    expect(isPureHanWord('')).toBe(false);
  });
});

describe('CJK_TRANSFER_LANGUAGES', () => {
  it('includes Simplified Chinese, Traditional Chinese, and Japanese only', () => {
    expect(CJK_TRANSFER_LANGUAGES.has('zh')).toBe(true);
    expect(CJK_TRANSFER_LANGUAGES.has('zh-Hant')).toBe(true);
    expect(CJK_TRANSFER_LANGUAGES.has('ja')).toBe(true);
    expect(CJK_TRANSFER_LANGUAGES.has('ko')).toBe(false);
    expect(CJK_TRANSFER_LANGUAGES.has('en')).toBe(false);
  });
});
