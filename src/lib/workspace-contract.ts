import { z } from 'zod';

import { DIRECT_HTML_SYSTEM_PROMPT } from './direct-html-generation';
import { HTML_GENERATION_SYSTEM_PROMPT } from './html-generation';
import { SOURCE_GENERATION_SYSTEM_PROMPT } from './source-generation';

export const MELODY_API_VERSION = '1.0.0';
export const DEFAULT_SESSION_AVATAR = '𝄢';

export const settingsValueSchema = z.object({
  betterAnswer: z.boolean().default(false),
  veryComplexAnswer: z.boolean().default(false),
  directHtmlSystemPrompt: z.string().default(DIRECT_HTML_SYSTEM_PROMPT),
  experimentalModelMode: z.boolean().default(false),
  directHtmlTestMode: z.boolean().default(false),
  fluentLanguages: z.array(z.string()).default([]),
  htmlModel: z.string().min(1).default('gemini-3.5-flash-extra-low'),
  htmlSystemPrompt: z.string().default(HTML_GENERATION_SYSTEM_PROMPT),
  language: z.string().min(1).default('en-US'),
  learningGoal: z.string().default(''),
  learningInterests: z.array(z.string()).default([]),
  learningLanguages: z.array(z.string()).default([]),
  model: z.string().min(1).default('gpt-5.5'),
  onboardingCompleted: z.boolean().default(false),
  primaryLanguage: z.string().default(''),
  reasoningEffort: z.enum(['low', 'medium', 'high']).default('medium'),
  sendMode: z.enum(['cmdEnter', 'enter']).default('enter'),
  sourceModel: z.string().min(1).default('gemini-3.5-flash-extra-low'),
  sourceSystemPrompt: z.string().default(SOURCE_GENERATION_SYSTEM_PROMPT),
  theme: z.enum(['dark', 'light', 'system']).default('system'),
});

export type SettingsValue = z.infer<typeof settingsValueSchema>;
export const defaultSettingsValue = (): SettingsValue => settingsValueSchema.parse({});
export const hydrateSettingsValue = (settings: Partial<SettingsValue>): SettingsValue => settingsValueSchema.parse({
  ...settings,
  sourceModel: settings.sourceModel ?? (settings.veryComplexAnswer ? 'gpt-5.6-xhigh' : settings.betterAnswer ? 'gpt-5.5' : undefined),
});

export const publicSettingsPatchSchema = settingsValueSchema
  .omit({ directHtmlSystemPrompt: true, htmlSystemPrompt: true, sourceSystemPrompt: true })
  .partial()
  .strict();
export const adminPromptPatchSchema = settingsValueSchema
  .pick({ directHtmlSystemPrompt: true, htmlSystemPrompt: true, sourceSystemPrompt: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'At least one prompt is required');
export const settingsPatchRequestSchema = z.object({ version: z.number().int().nonnegative(), settings: publicSettingsPatchSchema }).strict();
export const adminPromptPatchRequestSchema = z.object({ version: z.number().int().nonnegative(), prompts: adminPromptPatchSchema }).strict();

export const folderCreateSchema = z.object({ name: z.string().trim().min(1).max(200), sort: z.number().int().optional() }).strict();
export const folderPatchSchema = folderCreateSchema.partial().refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export const folderDeleteQuerySchema = z.object({ mode: z.enum(['detach', 'cascade']).default('detach') });

export const sessionCreateSchema = z.object({
  avatar: z.string().max(64).optional(), favorite: z.boolean().optional(), folderId: z.string().uuid().nullable().optional(),
  pinned: z.boolean().optional(), title: z.string().trim().min(1).max(500).optional(),
}).strict();
export const sessionPatchSchema = z.object({
  avatar: z.string().max(64).nullable().optional(), archived: z.boolean().optional(), favorite: z.boolean().optional(),
  folderId: z.string().uuid().nullable().optional(), pinned: z.boolean().optional(), revision: z.number().int().nonnegative().optional(),
  title: z.string().trim().min(1).max(500).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export const sessionListQuerySchema = z.object({
  cursor: z.string().optional(), folderId: z.union([z.string().uuid(), z.literal('unfiled')]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30), search: z.string().trim().max(200).optional(),
});
export const messageListQuerySchema = z.object({ cursor: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).default(100) });
export const messageAppendSchema = z.object({
  attachmentIds: z.array(z.string().uuid()).max(20).optional(),
  clientRequestId: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(2_000_000),
  fromModel: z.string().max(500).optional(),
  metadata: z.record(z.unknown()).optional(),
  parentId: z.string().uuid().optional(),
  preamble: z.string().max(2_000_000).optional(),
  role: z.enum(['system', 'user', 'assistant']),
  sourceContent: z.string().max(2_000_000).optional(),
  status: z.enum(['pending', 'streaming', 'completed', 'failed', 'cancelled']).optional(),
}).strict();
export const forkSessionSchema = z.object({ throughMessageId: z.string().uuid(), title: z.string().trim().min(1).max(500).optional() }).strict();

export const billingCheckoutSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('subscription') }).strict(),
  z.object({ kind: z.literal('points'), packageId: z.enum(['starter', 'popular', 'premium']) }).strict(),
]);

export interface SettingsDto { settings: SettingsValue; version: number; updatedAt: string }
export interface FolderDto { id: string; name: string; sort: number; createdAt: string; updatedAt: string }
export interface SessionDto {
  archivedAt: string | null; avatar: string | null; createdAt: string; favorite: boolean; folderId: string | null;
  forkedFromMessageId: string | null; id: string; lastMessageAt: string | null; messageCount: number;
  parentSessionId: string | null; pinned: boolean; revision: number; title: string; updatedAt: string;
}
export interface AttachmentMetadataDto { id: string; name: string; mimeType: string; sizeBytes: number; sha256: string | null }
export interface MessageDto {
  attachments: AttachmentMetadataDto[]; completedAt: string | null; content: string; createdAt: string; fromModel: string | null; id: string;
  importSource: string | null; metadata: Record<string, unknown>; ordinal: number; parentId: string | null; preamble: string | null;
  revision: number; role: 'system' | 'user' | 'assistant' | 'tool'; sessionId: string; sourceContent: string | null;
  status: 'pending' | 'streaming' | 'completed' | 'failed' | 'cancelled'; updatedAt: string;
}
