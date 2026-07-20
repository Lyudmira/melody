/** @vitest-environment node */
import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { parseObjectStorageConfig } from './config';
describe('object storage config', () => {
  it('accepts AWS without an endpoint and parses false', () => expect(parseObjectStorageConfig({ S3_REGION: 'us-east-1', S3_BUCKET: 'bucket', S3_ACCESS_KEY_ID: 'key', S3_SECRET_ACCESS_KEY: 'secret', S3_FORCE_PATH_STYLE: 'false' })).toMatchObject({ endpoint: undefined, forcePathStyle: false }));
  it('accepts MinIO path-style configuration', () => expect(parseObjectStorageConfig({ S3_ENDPOINT: 'http://localhost:9000', S3_REGION: 'us-east-1', S3_BUCKET: 'bucket', S3_ACCESS_KEY_ID: 'key', S3_SECRET_ACCESS_KEY: 'secret', S3_FORCE_PATH_STYLE: 'yes' }).forcePathStyle).toBe(true));
  it('rejects missing credentials and ambiguous booleans', () => expect(() => parseObjectStorageConfig({ S3_REGION: 'r', S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's', S3_FORCE_PATH_STYLE: 'sometimes' })).toThrow());
});
