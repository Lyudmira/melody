import { loadEnvConfig } from '@next/env';

async function main() {
  loadEnvConfig(process.cwd());
  const value = process.argv[2] ?? '20';
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('limit must be an integer from 1 to 1000');
  const [{ closeDatabasePool }, { ObjectDeletionProcessor }] = await Promise.all([
    import('../src/lib/server/db'), import('../src/lib/server/attachments/deletion'),
  ]);
  try { console.log(JSON.stringify(await new ObjectDeletionProcessor().process(limit))); }
  finally { await closeDatabasePool(); }
}
void main().catch((error) => { console.error(error instanceof Error ? error.message : 'Object cleanup failed.'); process.exitCode = 1; });
