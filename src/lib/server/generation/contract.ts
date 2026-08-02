import { z } from 'zod';
import { MAX_PREAMBLE_QUESTION_LENGTH } from '@/lib/preamble-generation';

export const generationCreateSchema = z.object({
  sessionId: z.string().uuid(),
  clientRequestId: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(MAX_PREAMBLE_QUESTION_LENGTH),
  attachmentIds: z.array(z.string().uuid()).max(20).optional(),
  forkFromMessageId: z.string().uuid().optional(),
  options: z.object({
    htmlModel: z.string().trim().min(1).max(500).optional(),
    sourceModel: z.string().trim().min(1).max(500).optional(),
    webSearch: z.boolean().optional(),
  }).strict(),
}).strict();
export type GenerationCreateInput = z.infer<typeof generationCreateSchema>;
