import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const directories: string[] = [];

const loadLexicon = async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'melody-lexicon-'));
  directories.push(directory);
  vi.resetModules();
  vi.stubEnv('MELODY_LEXICON_DB_PATH', path.join(directory, 'lexicon.sqlite'));
  return import('./lexicon');
};

describe('lexicon word state', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-07-17T12:00:00Z') }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    for (const directory of directories.splice(0)) rmSync(directory, { force: true, recursive: true });
  });

  it('accumulates reading exposures per word without crossing the known threshold too early', async () => {
    const lexicon = await loadLexicon();
    lexicon.recordWordExposures('account-1', 'en', ['history', 'history', 'history'], 'reading');
    const states = lexicon.getWordStates('account-1', 'en', ['history']);
    expect(states.history.readingCount).toBe(3);
    expect(states.history.productionCount).toBe(0);
    expect(lexicon.isWordKnown(states.history)).toBe(false);
  });

  it('marks a word known once reading exposures cross the threshold', async () => {
    const lexicon = await loadLexicon();
    lexicon.recordWordExposures('account-2', 'en', new Array(lexicon.KNOWN_READING_THRESHOLD).fill('entropy'), 'reading');
    const states = lexicon.getWordStates('account-2', 'en', ['entropy']);
    expect(states.entropy.readingCount).toBe(lexicon.KNOWN_READING_THRESHOLD);
    expect(lexicon.isWordKnown(states.entropy)).toBe(true);
  });

  it('marks a word known immediately on a single production exposure, unlike reading', async () => {
    const lexicon = await loadLexicon();
    lexicon.recordWordExposures('account-3', 'en', ['osmosis'], 'production');
    const states = lexicon.getWordStates('account-3', 'en', ['osmosis']);
    expect(states.osmosis.productionCount).toBe(1);
    expect(lexicon.isWordKnown(states.osmosis)).toBe(true);
  });

  it('is case-insensitive and isolates languages from each other', async () => {
    const lexicon = await loadLexicon();
    lexicon.recordWordExposures('account-4', 'en', ['History'], 'production');
    lexicon.recordWordExposures('account-4', 'fr', ['history'], 'reading');
    const en = lexicon.getWordStates('account-4', 'en', ['history']);
    const fr = lexicon.getWordStates('account-4', 'fr', ['history']);
    expect(en.history.productionCount).toBe(1);
    expect(fr.history.readingCount).toBe(1);
    expect(fr.history.productionCount).toBe(0);
  });

  it('returns no entry for words never observed', async () => {
    const lexicon = await loadLexicon();
    const states = lexicon.getWordStates('account-5', 'en', ['neverseen']);
    expect(states.neverseen).toBeUndefined();
  });

  it('persists a false-friend flag independent of exposure counts', async () => {
    const lexicon = await loadLexicon();
    lexicon.setFalseFriend('account-6', 'ja', '手紙', true);
    const states = lexicon.getWordStates('account-6', 'ja', ['手紙']);
    expect(states['手紙'].falseFriend).toBe(true);
  });
});

describe('lexicon concept state', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-07-17T12:00:00Z') }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    for (const directory of directories.splice(0)) rmSync(directory, { force: true, recursive: true });
  });

  it('tracks exposure count and accumulates distinct presentation forms', async () => {
    const lexicon = await loadLexicon();
    lexicon.recordConceptExposure('account-7', 'entropy', 'analogy', 'read');
    lexicon.recordConceptExposure('account-7', 'entropy', 'definition', 'skip-fast');
    const states = lexicon.getConceptStates('account-7', ['entropy']);
    expect(states.entropy.exposureCount).toBe(2);
    expect(states.entropy.formsShown.slice().sort()).toEqual(['analogy', 'definition']);
    expect(states.entropy.lastResult).toBe('skip-fast');
  });

  it('does not duplicate a form already recorded', async () => {
    const lexicon = await loadLexicon();
    lexicon.recordConceptExposure('account-8', 'gravity', 'story', 'read');
    lexicon.recordConceptExposure('account-8', 'gravity', 'story', 'read');
    const states = lexicon.getConceptStates('account-8', ['gravity']);
    expect(states.gravity.formsShown).toEqual(['story']);
    expect(states.gravity.exposureCount).toBe(2);
  });
});
