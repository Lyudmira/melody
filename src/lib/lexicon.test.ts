import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestPostgres } from './test-postgres';
import { getConceptStates, getWordStates, recordConceptExposure, recordWordExposures, setFalseFriend } from './lexicon';
const pools: Array<{ end(): Promise<void> }> = [];
const setup = async () => { const { pool } = await createTestPostgres(); pools.push(pool); const users = [randomUUID(), randomUUID()]; await pool.query('INSERT INTO users(id) VALUES($1),($2)', users); return { pool, users }; };
afterEach(async () => { await Promise.all(pools.splice(0).map((pool) => pool.end())); });

describe('PostgreSQL lexicon repository', () => {
  it('batch-accumulates words, isolates language/users, preserves false-friend, and deduplicates event retries', async () => {
    const { pool, users: [owner, other] } = await setup();
    expect(await recordWordExposures(owner, 'en', ['History', 'history'], 'reading', 'event-1', pool)).toBe(1);
    expect(await recordWordExposures(owner, 'en', ['History', 'history'], 'reading', 'event-1', pool)).toBe(0);
    await recordWordExposures(owner, 'fr', ['history'], 'production', 'event-2', pool);
    await recordWordExposures(other, 'en', ['history'], 'production', 'event-3', pool);
    await setFalseFriend(owner, 'en', 'History', true, pool);
    const en = await getWordStates(owner, 'en', ['history'], pool); const fr = await getWordStates(owner, 'fr', ['history'], pool); const isolated = await getWordStates(other, 'en', ['history'], pool);
    expect(en.history).toMatchObject({ readingCount: 2, productionCount: 0, falseFriend: true });
    expect(fr.history.productionCount).toBe(1); expect(isolated.history.productionCount).toBe(1);
  });

  it('updates concept state/forms transactionally and makes events idempotent', async () => {
    const { pool, users: [owner, other] } = await setup();
    expect(await recordConceptExposure(owner, 'en', 'entropy', 'Entropy', 'analogy', 'read', 'concept-1', pool)).toBe(true);
    expect(await recordConceptExposure(owner, 'en', 'entropy', 'Entropy', 'analogy', 'read', 'concept-1', pool)).toBe(false);
    await recordConceptExposure(owner, 'en', 'entropy', 'Entropy', 'definition', 'skip-fast', 'concept-2', pool);
    const state = await getConceptStates(owner, 'en', ['entropy'], pool); const isolated = await getConceptStates(other, 'en', ['entropy'], pool);
    expect(state.entropy).toMatchObject({ exposureCount: 2, lastResult: 'skip-fast' });
    expect(state.entropy.formsShown.sort()).toEqual(['analogy', 'definition']); expect(isolated.entropy).toBeUndefined();
  });
});
