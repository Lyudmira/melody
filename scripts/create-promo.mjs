import { createRequire } from 'node:module';
import { randomBytes, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const durationDays = Number.parseInt(process.argv[2] || '30', 10);
if (!Number.isInteger(durationDays) || durationDays <= 0) {
  console.error('Usage: npm run promo:create -- [positive duration days]');
  process.exit(1);
}
const dataDir = process.env.MELODY_SERVER_DATA_DIR?.trim() || path.join(process.cwd(), 'data');
const databasePath = process.env.MELODY_USAGE_DB_PATH?.trim() || path.join(dataDir, 'melody.sqlite');
mkdirSync(path.dirname(databasePath), { recursive: true });
const database = new Database(databasePath);
database.exec(`CREATE TABLE IF NOT EXISTS promo_codes (code_hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL, duration_days INTEGER NOT NULL, redeemed_at INTEGER, redeemed_by TEXT)`);
const code = `MELODY-${randomBytes(9).toString('base64url').toUpperCase()}`;
const codeHash = createHash('sha256').update(code).digest('hex');
database.prepare('INSERT INTO promo_codes (code_hash, created_at, duration_days) VALUES (?, ?, ?)').run(codeHash, Date.now(), durationDays);
console.log(code);
database.close();
