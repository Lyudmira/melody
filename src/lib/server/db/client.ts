import 'server-only';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { requirePostgresDatabaseUrl } from './database-url';
import * as schema from './schema';

const databaseUrl = requirePostgresDatabaseUrl(process.env.DATABASE_URL);

const globalForDatabase = globalThis as typeof globalThis & {
  melodyPostgresPool?: Pool;
};

export const postgresPool = globalForDatabase.melodyPostgresPool ?? new Pool({
  connectionString: databaseUrl,
  max: process.env.NODE_ENV === 'development' ? 5 : 20,
});

if (process.env.NODE_ENV !== 'production') {
  globalForDatabase.melodyPostgresPool = postgresPool;
}

export const database = drizzle(postgresPool, { schema });

export async function closeDatabasePool() {
  await postgresPool.end();
  if (globalForDatabase.melodyPostgresPool === postgresPool) {
    delete globalForDatabase.melodyPostgresPool;
  }
}
