import { createHash } from 'node:crypto';
import type { UsageDatabase, UsageDatabaseClient } from './usage';

export type WordExposureKind = 'production' | 'reading';
export interface WordState { falseFriend: boolean; lastReadingAt: number | null; lastProductionAt: number | null; productionCount: number; readingCount: number; word: string }
export interface ConceptState { conceptId: string; exposureCount: number; formsShown: string[]; lastResult: string | null; lastShownAt: number | null }
export type ConceptResult = 'read' | 'skip-fast' | 'skip-slow';
export const KNOWN_READING_THRESHOLD = 6;
export const isWordKnown = (state: Pick<WordState, 'productionCount' | 'readingCount'>) => state.productionCount > 0 || state.readingCount >= KNOWN_READING_THRESHOLD;
const defaultDatabase = async (): Promise<UsageDatabase> => (await import('./server/db')).postgresPool;
const toMilliseconds = (value: Date | string | null) => value === null ? null : new Date(value).getTime();

async function transaction<T>(database: UsageDatabase, operation: (client: UsageDatabaseClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try { await client.query('BEGIN'); const result = await operation(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

const normalizeWords = (words: string[]) => {
  const counted = new Map<string, { count: number; displayWord: string }>();
  for (const raw of words) {
    const displayWord = raw.trim();
    const word = displayWord.toLocaleLowerCase();
    if (!word) continue;
    const existing = counted.get(word);
    counted.set(word, { count: (existing?.count ?? 0) + 1, displayWord: existing?.displayWord ?? displayWord });
  }
  return counted;
};
const wordEventKey = (eventId: string, language: string, word: string, kind: WordExposureKind) => `${eventId}:${createHash('sha256').update(`${language}\0${word}\0${kind}`).digest('hex')}`;

export const recordWordExposuresInTransaction = async (client: UsageDatabaseClient, accountKey: string, language: string, words: string[], kind: WordExposureKind, eventId: string, messageId?: string) => {
  const counted = normalizeWords(words);
  if (!counted.size) return 0;
  const accepted: Array<{ count: number; displayWord: string; word: string }> = [];
    for (const [word, value] of counted) {
      const eventKey = wordEventKey(eventId, language, word, kind);
      const previous = await client.query(`SELECT id FROM learning_exposure_events WHERE user_id = $1 AND event_key = $2`, [accountKey, eventKey]);
      if (previous.rows.length) continue;
      const event = await client.query(`
        INSERT INTO learning_exposure_events (user_id, event_key, event_type, language, normalized_word, message_id, count)
        VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (user_id, event_key) DO NOTHING RETURNING id
      `, [accountKey, eventKey, `word-${kind}`, language, word, messageId ?? null, value.count]);
      if (event.rows.length === 1) accepted.push({ ...value, word });
    }
    if (!accepted.length) return 0;
    const values: unknown[] = [];
    const tuples = accepted.map((item, index) => {
      const offset = index * 4;
      values.push(item.word, item.displayWord, item.count, new Date());
      return `($1, $2, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7})`;
    });
    await client.query(`
      INSERT INTO word_states (user_id, language, normalized_word, display_word, reading_exposure_count, production_exposure_count, last_reading_at, last_production_at)
      SELECT v.user_id, v.language, v.normalized_word, v.display_word,
        CASE WHEN $3 = 'reading' THEN v.exposure_count::integer ELSE 0 END,
        CASE WHEN $3 = 'production' THEN v.exposure_count::integer ELSE 0 END,
        CASE WHEN $3 = 'reading' THEN v.occurred_at::timestamptz ELSE NULL END,
        CASE WHEN $3 = 'production' THEN v.occurred_at::timestamptz ELSE NULL END
      FROM (VALUES ${tuples.join(', ')}) AS v(user_id, language, normalized_word, display_word, exposure_count, occurred_at)
      ON CONFLICT (user_id, language, normalized_word) DO UPDATE SET
        display_word = EXCLUDED.display_word,
        reading_exposure_count = word_states.reading_exposure_count + EXCLUDED.reading_exposure_count,
        production_exposure_count = word_states.production_exposure_count + EXCLUDED.production_exposure_count,
        last_reading_at = coalesce(EXCLUDED.last_reading_at, word_states.last_reading_at),
        last_production_at = coalesce(EXCLUDED.last_production_at, word_states.last_production_at),
        updated_at = now()
    `, [accountKey, language, kind, ...values]);
  return accepted.length;
};

export const recordWordExposures = async (accountKey: string, language: string, words: string[], kind: WordExposureKind, eventId: string, database?: UsageDatabase) => transaction(database ?? await defaultDatabase(), (client) => recordWordExposuresInTransaction(client, accountKey, language, words, kind, eventId));

export const getWordStates = async (accountKey: string, language: string, words: string[], database?: UsageDatabase): Promise<Record<string, WordState>> => {
  const unique = [...new Set(words.map((word) => word.trim().toLocaleLowerCase()).filter(Boolean))];
  if (!unique.length) return {};
  database ??= await defaultDatabase();
  const rows = await database.query<{ display_word: string; false_friend: boolean; last_production_at: Date | string | null; last_reading_at: Date | string | null; normalized_word: string; production_exposure_count: number; reading_exposure_count: number }>(`
    SELECT normalized_word, display_word, reading_exposure_count, production_exposure_count, last_reading_at, last_production_at, false_friend
    FROM word_states WHERE user_id = $1 AND language = $2 AND normalized_word = ANY($3::text[])
  `, [accountKey, language, unique]);
  return Object.fromEntries(rows.rows.map((row) => [row.normalized_word, { falseFriend: row.false_friend, lastProductionAt: toMilliseconds(row.last_production_at), lastReadingAt: toMilliseconds(row.last_reading_at), productionCount: row.production_exposure_count, readingCount: row.reading_exposure_count, word: row.normalized_word }]));
};

export const setFalseFriend = async (accountKey: string, language: string, word: string, falseFriend: boolean, database?: UsageDatabase) => {
  const displayWord = word.trim();
  const normalized = displayWord.toLocaleLowerCase();
  database ??= await defaultDatabase();
  await database.query(`
    INSERT INTO word_states (user_id, language, normalized_word, display_word, false_friend) VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (user_id, language, normalized_word) DO UPDATE SET false_friend = EXCLUDED.false_friend, display_word = EXCLUDED.display_word, updated_at = now()
  `, [accountKey, language, normalized, displayWord, falseFriend]);
};

export const getConceptStates = async (accountKey: string, language: string, conceptIds: string[], database?: UsageDatabase): Promise<Record<string, ConceptState>> => {
  const unique = [...new Set(conceptIds.map((value) => value.trim()).filter(Boolean))];
  if (!unique.length) return {};
  database ??= await defaultDatabase();
  const states = await database.query<{ canonical_key: string; exposure_count: number; id: string; last_result: string | null; last_shown_at: Date | string | null }>(`
    SELECT id, canonical_key, exposure_count, last_result, last_shown_at FROM concept_states
    WHERE user_id = $1 AND language = $2 AND canonical_key = ANY($3::text[])
  `, [accountKey, language, unique]);
  if (!states.rows.length) return {};
  const forms = await database.query<{ concept_id: string; form: string }>(`SELECT concept_id, form FROM concept_forms WHERE user_id = $1 AND concept_id = ANY($2::uuid[]) ORDER BY first_shown_at`, [accountKey, states.rows.map((row) => row.id)]);
  const formsByConcept = new Map<string, string[]>();
  for (const row of forms.rows) formsByConcept.set(row.concept_id, [...(formsByConcept.get(row.concept_id) ?? []), row.form]);
  return Object.fromEntries(states.rows.map((row) => [row.canonical_key, { conceptId: row.canonical_key, exposureCount: row.exposure_count, formsShown: formsByConcept.get(row.id) ?? [], lastResult: row.last_result, lastShownAt: toMilliseconds(row.last_shown_at) }]));
};

export const recordConceptExposure = async (accountKey: string, language: string, conceptId: string, displayName: string, form: string, result: ConceptResult, eventId: string, database?: UsageDatabase) => transaction(database ?? await defaultDatabase(), async (client) => {
  const existing = await client.query<{ id: string }>(`SELECT id FROM concept_states WHERE user_id = $1 AND language = $2 AND canonical_key = $3`, [accountKey, language, conceptId]);
  let stateId = existing.rows[0]?.id;
  if (!stateId) {
    const inserted = await client.query<{ id: string }>(`
      INSERT INTO concept_states (user_id, language, canonical_key, display_name) VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id, language, canonical_key) DO UPDATE SET display_name = EXCLUDED.display_name RETURNING id
    `, [accountKey, language, conceptId, displayName]);
    stateId = inserted.rows[0].id;
  }
  const previous = await client.query(`SELECT id FROM learning_exposure_events WHERE user_id = $1 AND event_key = $2`, [accountKey, eventId]);
  if (previous.rows.length) return false;
  const event = await client.query(`
    INSERT INTO learning_exposure_events (user_id, event_key, event_type, language, concept_id)
    VALUES ($1, $2, 'concept-dwell', $3, $4) ON CONFLICT (user_id, event_key) DO NOTHING RETURNING id
  `, [accountKey, eventId, language, stateId]);
  if (event.rows.length !== 1) return false;
  await client.query(`UPDATE concept_states SET exposure_count = exposure_count + 1, last_result = $3, last_shown_at = now(), display_name = $4, updated_at = now() WHERE user_id = $1 AND id = $2`, [accountKey, stateId, result, displayName]);
  await client.query(`
    INSERT INTO concept_forms (user_id, concept_id, form) VALUES ($1, $2, $3)
    ON CONFLICT (user_id, concept_id, form) DO UPDATE SET exposure_count = concept_forms.exposure_count + 1, last_shown_at = now()
  `, [accountKey, stateId, form]);
  return true;
});
