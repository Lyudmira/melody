import Database from 'better-sqlite3';
import path from 'node:path';
import { mkdirSync } from 'node:fs';

const dataDir = process.env.MELODY_SERVER_DATA_DIR?.trim() || path.join(process.cwd(), 'data');
const databasePath = process.env.MELODY_LEXICON_DB_PATH?.trim() || path.join(dataDir, 'melody-lexicon.sqlite');
mkdirSync(path.dirname(databasePath), { recursive: true });

const database = new Database(databasePath);
database.pragma('journal_mode = WAL');
database.pragma('busy_timeout = 5000');
database.exec(`
  CREATE TABLE IF NOT EXISTS word_state (
    account_key TEXT NOT NULL,
    language TEXT NOT NULL,
    word TEXT NOT NULL,
    reading_count INTEGER NOT NULL DEFAULT 0,
    production_count INTEGER NOT NULL DEFAULT 0,
    last_reading_at INTEGER,
    last_production_at INTEGER,
    false_friend INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (account_key, language, word)
  );
  CREATE TABLE IF NOT EXISTS concept_state (
    account_key TEXT NOT NULL,
    concept_id TEXT NOT NULL,
    exposure_count INTEGER NOT NULL DEFAULT 0,
    forms_shown TEXT NOT NULL DEFAULT '[]',
    last_result TEXT,
    last_shown_at INTEGER,
    PRIMARY KEY (account_key, concept_id)
  );
`);

export type WordExposureKind = 'production' | 'reading';

export interface WordState {
  falseFriend: boolean;
  lastReadingAt: number | null;
  lastProductionAt: number | null;
  productionCount: number;
  readingCount: number;
  word: string;
}

/** Word considered "known" once it has crossed the incidental-acquisition threshold from second-language reading research (Zahar, Cobb & Spada 2001; Horst 2000): roughly six to ten reading exposures, or any confirmed production. */
export const KNOWN_READING_THRESHOLD = 6;

export const isWordKnown = (state: Pick<WordState, 'productionCount' | 'readingCount'>) => state.productionCount > 0 || state.readingCount >= KNOWN_READING_THRESHOLD;

const upsertWordStatement = database.prepare(`
  INSERT INTO word_state (account_key, language, word, reading_count, production_count, last_reading_at, last_production_at)
  VALUES (@accountKey, @language, @word, @readingDelta, @productionDelta, @readingAt, @productionAt)
  ON CONFLICT(account_key, language, word) DO UPDATE SET
    reading_count = reading_count + @readingDelta,
    production_count = production_count + @productionDelta,
    last_reading_at = COALESCE(@readingAt, last_reading_at),
    last_production_at = COALESCE(@productionAt, last_production_at)
`);

export const recordWordExposures = database.transaction((accountKey: string, language: string, words: string[], kind: WordExposureKind) => {
  const now = Date.now();
  const counted = new Map<string, number>();
  for (const raw of words) {
    const word = raw.trim().toLocaleLowerCase();
    if (!word) continue;
    counted.set(word, (counted.get(word) || 0) + 1);
  }
  for (const [word, count] of counted) {
    upsertWordStatement.run({
      accountKey,
      language,
      word,
      readingAt: kind === 'reading' ? now : null,
      readingDelta: kind === 'reading' ? count : 0,
      productionAt: kind === 'production' ? now : null,
      productionDelta: kind === 'production' ? count : 0,
    });
  }
  return counted.size;
});

const wordStateRow = (row: { false_friend: number; last_production_at: number | null; last_reading_at: number | null; production_count: number; reading_count: number; word: string }): WordState => ({
  falseFriend: row.false_friend === 1,
  lastProductionAt: row.last_production_at,
  lastReadingAt: row.last_reading_at,
  productionCount: row.production_count,
  readingCount: row.reading_count,
  word: row.word,
});

export const getWordStates = (accountKey: string, language: string, words: string[]): Record<string, WordState> => {
  const unique = Array.from(new Set(words.map((word) => word.trim().toLocaleLowerCase()).filter(Boolean)));
  if (!unique.length) return {};
  const placeholders = unique.map(() => '?').join(',');
  const rows = database.prepare(`SELECT word, reading_count, production_count, last_reading_at, last_production_at, false_friend FROM word_state WHERE account_key = ? AND language = ? AND word IN (${placeholders})`).all(accountKey, language, ...unique) as Array<{ false_friend: number; last_production_at: number | null; last_reading_at: number | null; production_count: number; reading_count: number; word: string }>;
  const result: Record<string, WordState> = {};
  for (const row of rows) result[row.word] = wordStateRow(row);
  return result;
};

export const setFalseFriend = (accountKey: string, language: string, word: string, falseFriend: boolean) => {
  const normalized = word.trim().toLocaleLowerCase();
  database.prepare(`
    INSERT INTO word_state (account_key, language, word, false_friend) VALUES (?, ?, ?, ?)
    ON CONFLICT(account_key, language, word) DO UPDATE SET false_friend = excluded.false_friend
  `).run(accountKey, language, normalized, falseFriend ? 1 : 0);
};

export interface ConceptState {
  conceptId: string;
  exposureCount: number;
  formsShown: string[];
  lastResult: string | null;
  lastShownAt: number | null;
}

const conceptStateRow = (row: { concept_id: string; exposure_count: number; forms_shown: string; last_result: string | null; last_shown_at: number | null }): ConceptState => ({
  conceptId: row.concept_id,
  exposureCount: row.exposure_count,
  formsShown: JSON.parse(row.forms_shown) as string[],
  lastResult: row.last_result,
  lastShownAt: row.last_shown_at,
});

export const getConceptStates = (accountKey: string, conceptIds: string[]): Record<string, ConceptState> => {
  const unique = Array.from(new Set(conceptIds.filter(Boolean)));
  if (!unique.length) return {};
  const placeholders = unique.map(() => '?').join(',');
  const rows = database.prepare(`SELECT concept_id, exposure_count, forms_shown, last_result, last_shown_at FROM concept_state WHERE account_key = ? AND concept_id IN (${placeholders})`).all(accountKey, ...unique) as Array<{ concept_id: string; exposure_count: number; forms_shown: string; last_result: string | null; last_shown_at: number | null }>;
  const result: Record<string, ConceptState> = {};
  for (const row of rows) result[row.concept_id] = conceptStateRow(row);
  return result;
};

/** skip-fast on an already-shown concept means "raise depth"; skip-fast on a never-shown concept only rotates presentation form, it must never lower how often the concept is offered (avoids filter-bubble narrowing from a single noisy skip). */
export type ConceptResult = 'read' | 'skip-fast' | 'skip-slow';

export const recordConceptExposure = database.transaction((accountKey: string, conceptId: string, form: string, result: ConceptResult) => {
  const now = Date.now();
  const existing = database.prepare('SELECT forms_shown FROM concept_state WHERE account_key = ? AND concept_id = ?').get(accountKey, conceptId) as { forms_shown: string } | undefined;
  const forms = existing ? (JSON.parse(existing.forms_shown) as string[]) : [];
  if (!forms.includes(form)) forms.push(form);
  database.prepare(`
    INSERT INTO concept_state (account_key, concept_id, exposure_count, forms_shown, last_result, last_shown_at)
    VALUES (?, ?, 1, ?, ?, ?)
    ON CONFLICT(account_key, concept_id) DO UPDATE SET
      exposure_count = exposure_count + 1,
      forms_shown = excluded.forms_shown,
      last_result = excluded.last_result,
      last_shown_at = excluded.last_shown_at
  `).run(accountKey, conceptId, JSON.stringify(forms), result, now);
});
