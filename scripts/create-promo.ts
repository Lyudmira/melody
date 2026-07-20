import { loadEnvConfig } from '@next/env';
import { createHash, randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import { requirePostgresDatabaseUrl } from '../src/lib/server/db/database-url';

async function main() {
  const durationDays = Number.parseInt(process.argv[2] || '30', 10);
  const maxRedemptions = Number.parseInt(process.argv[3] || '1', 10);
  if (!Number.isInteger(durationDays) || durationDays <= 0 || !Number.isInteger(maxRedemptions) || maxRedemptions <= 0) {
    console.error('Usage: npm run promo:create -- [positive duration days] [positive max redemptions]');
    process.exitCode = 2;
    return;
  }
  const { combinedEnv } = loadEnvConfig(process.cwd());
  const pool = new Pool({ connectionString: requirePostgresDatabaseUrl(combinedEnv.DATABASE_URL), max: 1 });
  try {
    const code = `MELODY-${randomBytes(9).toString('base64url').toUpperCase()}`;
    const codeHash = createHash('sha256').update(code).digest('hex');
    await pool.query('INSERT INTO promo_codes (code_hash, duration_days, max_redemptions) VALUES ($1, $2, $3)', [codeHash, durationDays, maxRedemptions]);
    console.log(code);
  } finally {
    await pool.end();
  }
}

void main().catch((error) => { console.error(error instanceof Error ? error.message : 'Promo creation failed.'); process.exitCode = 1; });
