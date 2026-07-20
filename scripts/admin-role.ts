import { loadEnvConfig } from '@next/env';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { resolveAdminDatabaseUrl } from '../src/lib/server/admin-cli-config';

async function main() {
  const [action, rawEmail, ...extra] = process.argv.slice(2);
  if ((action !== 'grant' && action !== 'revoke') || !rawEmail || extra.length) {
    console.error('Usage: npm run admin:grant -- <email> or npm run admin:revoke -- <email>');
    process.exitCode = 2;
  } else {
    let databaseUrl: string;
    try {
      const { combinedEnv } = loadEnvConfig(process.cwd());
      databaseUrl = resolveAdminDatabaseUrl(process.env, combinedEnv);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'DATABASE_URL configuration failed.');
      process.exitCode = 2;
      return;
    }

    const pool = new Pool({ connectionString: databaseUrl, max: 1 });
    try {
      const { setAdminRole } = await import('../src/lib/server/admin-role');
      const result = await setAdminRole(drizzle(pool), rawEmail, action === 'grant');
      console.log(`Administrator access ${action === 'grant' ? 'granted to' : 'revoked from'} ${result.email}.`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Administrator role update failed.');
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  }
}

void main();
