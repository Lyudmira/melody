import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestPostgres } from './test-postgres';
import { KNOWN_READING_THRESHOLD, recordWordExposures, setFalseFriend } from './lexicon';
import { assessWordsKnown } from './word-knowledge';
const pools: Array<{ end(): Promise<void> }> = [];
const setup = async () => { const { pool } = await createTestPostgres(); pools.push(pool); const id = randomUUID(); await pool.query('INSERT INTO users(id) VALUES($1)', [id]); return { id, pool }; };
afterEach(async () => { await Promise.all(pools.splice(0).map((pool) => pool.end())); });
describe('assessWordsKnown', () => {
  it('combines seed, observed exposure, transfer, and false-friend evidence asynchronously', async () => {
    const { id, pool } = await setup();
    await recordWordExposures(id, 'en', Array(KNOWN_READING_THRESHOLD).fill('entropy'), 'reading', 'known-1', pool);
    await setFalseFriend(id, 'ja', '手紙', true, pool);
    const english = await assessWordsKnown(id, 'en', ['the', 'entropy', 'quantum'], [], pool);
    const japanese = await assessWordsKnown(id, 'ja', ['歴史', '手紙', '勉強する'], ['简体中文'], pool);
    expect(english).toEqual({ the: true, entropy: true, quantum: false });
    expect(japanese).toEqual({ '歴史': true, '手紙': false, '勉強する': false });
  });
});
