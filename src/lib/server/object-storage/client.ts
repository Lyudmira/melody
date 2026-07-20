import 'server-only';

import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { objectStorageConfig } from './config';

export interface ObjectHead {
  contentLength?: number;
  contentType?: string;
  checksumSHA256?: string;
  metadata?: Record<string, string>;
}
export interface ObjectStorage {
  presignPut(input: { bucket: string; key: string; contentType: string; sha256?: string }, expiresIn: number): Promise<string>;
  presignGet(input: { bucket: string; key: string; contentDisposition: string }, expiresIn: number): Promise<string>;
  head(input: { bucket: string; key: string }): Promise<ObjectHead>;
  delete(input: { bucket: string; key: string }): Promise<void>;
}

export function createObjectStorage(): ObjectStorage {
  const config = objectStorageConfig();
  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  return {
    async presignPut(input, expiresIn) {
      return getSignedUrl(client, new PutObjectCommand({
        Bucket: input.bucket, Key: input.key, ContentType: input.contentType,
        Metadata: input.sha256 ? { sha256: input.sha256 } : undefined,
      }), { expiresIn });
    },
    async presignGet(input, expiresIn) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket: input.bucket, Key: input.key, ResponseContentDisposition: input.contentDisposition, ResponseContentType: 'application/octet-stream' }), { expiresIn });
    },
    async head(input) {
      const result = await client.send(new HeadObjectCommand({ Bucket: input.bucket, Key: input.key }));
      return { contentLength: result.ContentLength, contentType: result.ContentType, checksumSHA256: result.ChecksumSHA256, metadata: result.Metadata };
    },
    async delete(input) { await client.send(new DeleteObjectCommand({ Bucket: input.bucket, Key: input.key })); },
  };
}
