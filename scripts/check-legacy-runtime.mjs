import { readFile, readdir } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';

const roots = ['src', 'systemd', 'Dockerfile', 'docker-compose.yml'];
const forbiddenText = ['MELODY_LEXICON_DB_PATH', 'MELODY_SERVER_DATA_DIR', 'MELODY_ADMIN_USERNAME', 'MELODY_ADMIN_PASSWORD'];
const forbiddenExtensions = new Set(['.sqlite', '.sqlite3', '.db', '.db3']);
const violations = [];
async function scan(path) {
  const entries = await readdir(path, { withFileTypes: true }).catch(() => null);
  if (entries) {
    for (const entry of entries) await scan(join(path, entry.name));
    return;
  }
  if (forbiddenExtensions.has(extname(path))) violations.push(`${relative('.', path)}: legacy database file`);
  const text = await readFile(path, 'utf8').catch(() => null);
  if (text !== null) for (const token of forbiddenText) if (text.includes(token)) violations.push(`${relative('.', path)}: ${token}`);
}
for (const root of roots) await scan(root);
if (violations.length) { console.error(violations.join('\n')); process.exitCode = 1; }
else console.log('No legacy SQLite runtime configuration found.');
