import { describe, expect, it } from 'vitest';
import { uploadRequestSchema } from './contract';
describe('attachment upload limits', () => {
  it('accepts a valid upload and optional SHA-256', () => expect(uploadRequestSchema.parse({ files: [{ name: 'a.png', mimeType: 'image/png', sizeBytes: 10, sha256: 'a'.repeat(64) }] }).files).toHaveLength(1));
  it('rejects too many files, oversized files, batches, and control MIME values', () => {
    expect(() => uploadRequestSchema.parse({ files: Array.from({ length: 21 }, () => ({ name: 'a', mimeType: 'image/png', sizeBytes: 1 })) })).toThrow();
    expect(() => uploadRequestSchema.parse({ files: [{ name: 'a', mimeType: 'image/png', sizeBytes: 25 * 1024 * 1024 + 1 }] })).toThrow();
    expect(() => uploadRequestSchema.parse({ files: Array.from({ length: 5 }, () => ({ name: 'a', mimeType: 'image/png', sizeBytes: 25 * 1024 * 1024 })) })).toThrow();
    expect(() => uploadRequestSchema.parse({ files: [{ name: 'a', mimeType: 'image/png\ntext', sizeBytes: 1 }] })).toThrow();
  });
});
