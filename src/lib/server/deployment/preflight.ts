import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { z } from 'zod';

const requiredEnvironment = z.object({
  AUTH_SECRET: z.string().min(32),
  LLM_GATEWAY_API_KEY: z.string().min(1),
  LLM_GATEWAY_BASE_URL: z.string().url(),
  DATABASE_URL: z.string().url(),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1),
  GOOGLE_GEMINI_BASE_URL: z.string().url(),
});

const hasCompleteProvider = (environment: NodeJS.ProcessEnv) => Boolean(
  (environment.AUTH_GOOGLE_ID && environment.AUTH_GOOGLE_SECRET)
  || (environment.AUTH_GITHUB_ID && environment.AUTH_GITHUB_SECRET)
  || (environment.AUTHENTIK_CLIENT_ID && environment.AUTHENTIK_CLIENT_SECRET && environment.AUTHENTIK_ISSUER),
);

export type PreflightCheck = { detail?: string; name: string; ok: boolean };
export type PreflightReport = { checks: PreflightCheck[]; ok: boolean };

async function expectedMigrationCount() {
  const journal = JSON.parse(await readFile(resolve(process.cwd(), 'drizzle/meta/_journal.json'), 'utf8')) as { entries?: unknown[] };
  return journal.entries?.length ?? 0;
}

async function databaseCheck(environment: NodeJS.ProcessEnv): Promise<PreflightCheck> {
  const pool = new Pool({ connectionString: environment.DATABASE_URL, max: 1 });
  try {
    const expected = await expectedMigrationCount();
    const result = await pool.query<{ count: string }>('select count(*)::text as count from drizzle.__drizzle_migrations');
    const actual = Number(result.rows[0]?.count ?? 0);
    return { name: 'database', ok: actual === expected, detail: `${actual}/${expected} migrations applied` };
  } catch (error) {
    return { name: 'database', ok: false, detail: error instanceof Error ? error.message : String(error) };
  } finally {
    await pool.end().catch(() => undefined);
  }
}

async function objectStorageCheck(environment: NodeJS.ProcessEnv): Promise<PreflightCheck> {
  try {
    const config = { endpoint: environment.S3_ENDPOINT || undefined, region: environment.S3_REGION!, bucket: environment.S3_BUCKET!, accessKeyId: environment.S3_ACCESS_KEY_ID!, secretAccessKey: environment.S3_SECRET_ACCESS_KEY!, forcePathStyle: ['1', 'true', 'yes', 'on'].includes((environment.S3_FORCE_PATH_STYLE || 'false').toLowerCase()) };
    z.object({ S3_REGION: z.string().min(1), S3_BUCKET: z.string().min(1), S3_ACCESS_KEY_ID: z.string().min(1), S3_SECRET_ACCESS_KEY: z.string().min(1) }).parse(environment);
    const client = new S3Client({ endpoint: config.endpoint, forcePathStyle: config.forcePathStyle, region: config.region, credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey } });
    try {
      await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
      return { name: 'object-storage', ok: true, detail: `bucket ${config.bucket} is accessible` };
    } finally {
      client.destroy();
    }
  } catch (error) {
    return { name: 'object-storage', ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

export async function deploymentPreflight(environment: NodeJS.ProcessEnv = process.env): Promise<PreflightReport> {
  const parsed = requiredEnvironment.safeParse(environment);
  const checks: PreflightCheck[] = [
    { name: 'environment', ok: parsed.success, detail: parsed.success ? 'required environment is valid' : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ') },
    { name: 'auth-provider', ok: hasCompleteProvider(environment), detail: hasCompleteProvider(environment) ? 'at least one OAuth provider is configured' : 'no complete OAuth provider configuration' },
  ];
  checks.push(await databaseCheck(environment), await objectStorageCheck(environment));
  return { checks, ok: checks.every((check) => check.ok) };
}
