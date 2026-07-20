export function requirePostgresDatabaseUrl(value = process.env.DATABASE_URL) {
  if (!value) {
    throw new Error('DATABASE_URL is required');
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL');
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
    throw new Error('DATABASE_URL must be a PostgreSQL URL with a host and database name');
  }

  return value;
}
