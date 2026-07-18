import { describe, expect, it } from 'vitest';
import { resolveSegmenterLocale, tokenizeWords } from './tokenize';

describe('tokenize', () => {
  it('splits English on word boundaries and drops punctuation/whitespace tokens', () => {
    expect(tokenizeWords('I love learning about history.', 'English')).toEqual(['I', 'love', 'learning', 'about', 'history']);
  });

  it('splits Chinese text into words without spaces', () => {
    expect(tokenizeWords('我喜欢学习历史', '简体中文')).toEqual(['我', '喜欢', '学习', '历史']);
  });

  it('splits Japanese text using script-aware segmentation', () => {
    const words = tokenizeWords('私は歴史を勉強するのが好きです', '日本語');
    expect(words.length).toBeGreaterThan(0);
    expect(words).toContain('歴史');
    expect(words).toContain('勉強');
  });

  it('splits French text and keeps contractions as single tokens', () => {
    expect(tokenizeWords("J'aime l'histoire.", 'Français')).toEqual(["J'aime", "l'histoire"]);
  });

  it('returns an empty array for empty input', () => {
    expect(tokenizeWords('', 'English')).toEqual([]);
    expect(tokenizeWords('   ', 'English')).toEqual([]);
  });

  it('falls back to English when the language is unrecognized', () => {
    expect(resolveSegmenterLocale('')).toBe('en');
    expect(resolveSegmenterLocale('Not A Real Language')).toBe('en');
  });

  it('resolves native language names collected during onboarding', () => {
    expect(resolveSegmenterLocale('简体中文')).toBe('zh');
    expect(resolveSegmenterLocale('日本語')).toBe('ja');
    expect(resolveSegmenterLocale('Français')).toBe('fr');
  });

  it('accepts BCP-47 locale tags directly', () => {
    expect(resolveSegmenterLocale('zh-CN')).toBe('zh-CN');
    expect(resolveSegmenterLocale('ja-JP')).toBe('ja-JP');
  });
});
