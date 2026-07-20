import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'drizzle-kit';

import { requirePostgresDatabaseUrl } from './src/lib/server/db/database-url';

const { combinedEnv } = loadEnvConfig(process.cwd());

const databaseUrl = requirePostgresDatabaseUrl(combinedEnv.DATABASE_URL);

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/lib/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: databaseUrl },
  strict: true,
  verbose: true,
});
