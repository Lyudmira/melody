import 'server-only';

import { z } from 'zod';

const booleanString = z.string().trim().toLowerCase().transform((value, context) => {
  if (['1', 'true', 'yes', 'on'].includes(value)) return true;
  if (['0', 'false', 'no', 'off'].includes(value)) return false;
  context.addIssue({ code: z.ZodIssueCode.custom, message: 'Expected a boolean value' });
  return z.NEVER;
});

const schema = z.object({
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().trim().min(1),
  S3_BUCKET: z.string().trim().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: booleanString.default('false'),
}).strict();

export interface ObjectStorageConfig {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

export function parseObjectStorageConfig(environment: Record<string, string | undefined>): ObjectStorageConfig {
  const value = schema.parse({
    S3_ENDPOINT: environment.S3_ENDPOINT || undefined,
    S3_REGION: environment.S3_REGION,
    S3_BUCKET: environment.S3_BUCKET,
    S3_ACCESS_KEY_ID: environment.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: environment.S3_SECRET_ACCESS_KEY,
    S3_FORCE_PATH_STYLE: environment.S3_FORCE_PATH_STYLE,
  });
  return {
    endpoint: value.S3_ENDPOINT,
    region: value.S3_REGION,
    bucket: value.S3_BUCKET,
    accessKeyId: value.S3_ACCESS_KEY_ID,
    secretAccessKey: value.S3_SECRET_ACCESS_KEY,
    forcePathStyle: value.S3_FORCE_PATH_STYLE,
  };
}

let cached: ObjectStorageConfig | undefined;
export function objectStorageConfig() {
  cached ??= parseObjectStorageConfig(process.env);
  return cached;
}
