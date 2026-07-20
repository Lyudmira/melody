import { requirePostgresDatabaseUrl } from './db/database-url';

export const resolveAdminDatabaseUrl = (
  processEnvironment: { DATABASE_URL?: string },
  loadedEnvironment: { DATABASE_URL?: string },
) => requirePostgresDatabaseUrl(processEnvironment.DATABASE_URL || loadedEnvironment.DATABASE_URL);
