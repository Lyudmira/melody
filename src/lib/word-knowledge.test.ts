import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const directories: string[] = [];

const loadModules = async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'melody-word-knowledge-'));
  directories.push(directory);
  vi.resetModules();
  vi.stubEnv('MELODY_LEXICON_DB_PATH', path.join(directory, 'lexicon.sqlite'));
  const lexicon = await import('./lexicon');
  const wordKnowledge = await import('./word-knowledge');
  return { lexicon, wordKnowledge };
};

describe('assessWordsKnown', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-07-17T12:00:00Z') }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    for (const directory of directories.splice(0)) rmSync(directory, { force: true, recursive: true });
  });

  it('treats a brand-new account as knowing common seed words but not rare ones', async () => {
    const { wordKnowledge } = await loadModules();
    const result = wordKnowledge.assessWordsKnown('account-1', 'en', ['the', 'of', 'quantum', 'entanglement']);
    expect(result.the).toBe(true);
    expect(result.of).toBe(true);
    expect(result.quantum).toBe(false);
    expect(result.entanglement).toBe(false);
  });

  it('lets real observed exposure override the absence of a seed match', async () => {
    const { lexicon, wordKnowledge } = await loadModules();
    lexicon.recordWordExposures('account-2', 'en', new Array(lexicon.KNOWN_READING_THRESHOLD).fill('entropy'), 'reading');
    const result = wordKnowledge.assessWordsKnown('account-2', 'en', ['entropy']);
    expect(result.entropy).toBe(true);
  });

  it('does not apply CJK transfer without a declared CJK-known language', async () => {
    const { wordKnowledge } = await loadModules();
    const result = wordKnowledge.assessWordsKnown('account-3', 'ja', ['歴史'], []);
    expect(result['歴史']).toBe(false);
  });

  it('applies CJK transfer when the account knows another CJK language', async () => {
    const { wordKnowledge } = await loadModules();
    const result = wordKnowledge.assessWordsKnown('account-4', 'ja', ['歴史'], ['简体中文']);
    expect(result['歴史']).toBe(true);
  });

  it('does not apply CJK transfer to a mixed kana/kanji word', async () => {
    const { wordKnowledge } = await loadModules();
    const result = wordKnowledge.assessWordsKnown('account-5', 'ja', ['勉強する'], ['简体中文']);
    expect(result['勉強する']).toBe(false);
  });

  it('lets an explicit false-friend flag override both the seed list and transfer', async () => {
    const { lexicon, wordKnowledge } = await loadModules();
    lexicon.setFalseFriend('account-6', 'ja', '手紙', true);
    const result = wordKnowledge.assessWordsKnown('account-6', 'ja', ['手紙'], ['简体中文']);
    expect(result['手紙']).toBe(false);
  });

  it('resolves native-language display names to locales for seed and transfer matching', async () => {
    const { wordKnowledge } = await loadModules();
    // primaryLanguage/fluentLanguages are stored as onboarding's native-name strings, not locale codes.
    const result = wordKnowledge.assessWordsKnown('account-7', '日本語', ['歴史'], ['简体中文']);
    expect(result['歴史']).toBe(true);
  });
});
