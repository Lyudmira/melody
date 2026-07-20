import { z } from 'zod';

export const MAX_ATTACHMENT_FILES = 20;
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_UPLOAD_BATCH_BYTES = 100 * 1024 * 1024;

const safeMime = z.string().min(1).max(255).refine((value) => !/[\u0000-\u001f\u007f]/.test(value) && /^[^\s/]+\/[^\s/]+$/.test(value), 'Invalid MIME type');
export const uploadRequestSchema = z.object({ files: z.array(z.object({
  name: z.string().min(1).max(1024).refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Invalid filename'),
  mimeType: safeMime,
  sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
  sha256: z.string().regex(/^[0-9a-f]{64}$/).optional(),
}).strict()).min(1).max(MAX_ATTACHMENT_FILES) }).strict().superRefine((value, context) => {
  const total = value.files.reduce((sum, file) => sum + file.sizeBytes, 0);
  if (total > MAX_UPLOAD_BATCH_BYTES) context.addIssue({ code: z.ZodIssueCode.custom, path: ['files'], message: 'Upload batch exceeds 100 MiB' });
});

export type UploadFileInput = z.infer<typeof uploadRequestSchema>['files'][number];
