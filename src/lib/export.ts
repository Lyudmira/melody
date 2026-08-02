import { strToU8, unzipSync, zipSync } from 'fflate';
import { z } from 'zod';
import type { AttachmentRecord, FolderRecord, MelodySettings, MessageRecord, SessionRecord } from '@/types';
import { hydrateSettings, MelodyDB } from './db';

const idSchema = z.string().min(1);
const timestampSchema = z.number().finite().nonnegative();
const attachmentSchema = z.object({
  createdAt: timestampSchema,
  id: idSchema,
  mime: z.string(),
  name: z.string().min(1),
  size: z.number().int().nonnegative(),
}).strict();
const folderSchema = z.object({
  createdAt: timestampSchema,
  id: idSchema,
  name: z.string().min(1),
  sort: z.number().finite(),
  updatedAt: timestampSchema,
}).strict();
const messageSchema = z.object({
  attachmentIds: z.array(idSchema).optional(),
  content: z.string(),
  createdAt: timestampSchema,
  fromModel: z.string().optional(),
  id: idSchema,
  parentId: idSchema.optional(),
  preamble: z.string().optional(),
  role: z.enum(['assistant', 'system', 'user']),
  sessionId: idSchema,
  sourceContent: z.string().optional(),
  updatedAt: timestampSchema,
}).strict();
const sessionSchema = z.object({
  avatar: z.string().optional(),
  createdAt: timestampSchema,
  favorite: z.boolean(),
  folderId: idSchema.optional(),
  forkedFromMessageId: idSchema.optional(),
  id: idSchema,
  parentSessionId: idSchema.optional(),
  pinned: z.boolean(),
  systemPrompt: z.string().optional(),
  title: z.string(),
  updatedAt: timestampSchema,
}).strict();
const settingsSchema = z.object({
  id: z.literal('app'),
  experimentalModelMode: z.boolean().optional(),
  directHtmlTestMode: z.boolean().optional(),
  betterAnswer: z.boolean().optional(),
  veryComplexAnswer: z.boolean().optional(),
  directHtmlSystemPrompt: z.string().optional(),
  htmlModel: z.string().min(1).optional(),
  htmlSystemPrompt: z.string().optional(),
  sourceModel: z.string().min(1).optional(),
  sourceSystemPrompt: z.string().optional(),
  onboardingCompleted: z.boolean().optional(),
  learningInterests: z.array(z.string()).optional(),
  learningGoal: z.string().optional(),
  primaryLanguage: z.string().optional(),
  fluentLanguages: z.array(z.string()).optional(),
  learningLanguages: z.array(z.string()).optional(),
  language: z.string().min(1),
  model: z.string().min(1),
  reasoningEffort: z.enum(['low', 'medium', 'high']),
  sendMode: z.enum(['cmdEnter', 'enter']),
  theme: z.enum(['dark', 'light', 'system']),
  updatedAt: timestampSchema,
}).strict();
const manifestSchema = z.object({ app: z.literal('Melody'), version: z.literal(1) }).passthrough();
const dataSchema = z.object({
  attachments: z.array(attachmentSchema),
  folders: z.array(folderSchema),
  messages: z.array(messageSchema),
  sessions: z.array(sessionSchema),
  settings: settingsSchema.optional(),
}).strict();

type BackupData = z.infer<typeof dataSchema>;

const duplicateIds = (records: Array<{ id: string }>) => records.length !== new Set(records.map(({ id }) => id)).size;
const hasParentCycle = (parents: Map<string, string | undefined>) => {
  for (const start of parents.keys()) {
    const visited = new Set<string>();
    let current: string | undefined = start;
    while (current) {
      if (visited.has(current)) return true;
      visited.add(current);
      current = parents.get(current);
    }
  }
  return false;
};

export const parseBackupData = (input: unknown): BackupData => {
  const parsed = dataSchema.parse(input);
  if ([parsed.attachments, parsed.folders, parsed.messages, parsed.sessions].some(duplicateIds)) {
    throw new Error('Backup contains duplicate record IDs.');
  }

  const attachmentIds = new Set(parsed.attachments.map(({ id }) => id));
  const folderIds = new Set(parsed.folders.map(({ id }) => id));
  const messageIds = new Set(parsed.messages.map(({ id }) => id));
  const sessionIds = new Set(parsed.sessions.map(({ id }) => id));
  if (parsed.sessions.some((session) =>
    (session.folderId && !folderIds.has(session.folderId))
    || (session.parentSessionId && !sessionIds.has(session.parentSessionId))
    || (session.forkedFromMessageId && !messageIds.has(session.forkedFromMessageId)))
    || hasParentCycle(new Map(parsed.sessions.map((session) => [session.id, session.parentSessionId])))) {
    throw new Error('Backup session references are invalid.');
  }
  const messagesById = new Map(parsed.messages.map((message) => [message.id, message]));
  if (parsed.messages.some((message) => {
    const parent = message.parentId ? messagesById.get(message.parentId) : undefined;
    return !sessionIds.has(message.sessionId)
      || (message.parentId && (!parent || parent.sessionId !== message.sessionId))
      || (message.attachmentIds || []).some((id) => !attachmentIds.has(id));
  }) || hasParentCycle(new Map(parsed.messages.map((message) => [message.id, message.parentId])))) {
    throw new Error('Backup message references are invalid.');
  }
  return parsed;
};

const download = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const exportBackup = async (db: MelodyDB) => {
  const [attachments, folders, messages, sessions, settings] = await Promise.all([
    db.attachments.toArray(), db.folders.toArray(), db.messages.toArray(), db.sessions.toArray(), db.settings.get('app'),
  ]);
  const files: Record<string, Uint8Array> = {};
  for (const attachment of attachments) files[`blobs/${attachment.id}`] = new Uint8Array(await attachment.blob.arrayBuffer());
  const attachmentMeta = attachments.map(({ blob: _blob, ...meta }) => meta);
  files['manifest.json'] = strToU8(JSON.stringify({ app: 'Melody', createdAt: new Date().toISOString(), counts: { attachments: attachments.length, folders: folders.length, messages: messages.length, sessions: sessions.length }, version: 1 }));
  files['data.json'] = strToU8(JSON.stringify({ attachments: attachmentMeta, folders, messages, sessions, settings }));
  download(new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' }), `Melody-backup-${Date.now()}.zip`);
};

export const importBackup = async (db: MelodyDB, file: File) => {
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()));
  if (!archive['manifest.json'] || !archive['data.json']) throw new Error('Invalid Melody backup archive.');
  manifestSchema.parse(JSON.parse(new TextDecoder().decode(archive['manifest.json'])));
  const parsed = parseBackupData(JSON.parse(new TextDecoder().decode(archive['data.json'])));
  const attachments: AttachmentRecord[] = parsed.attachments.map((meta) => {
    const bytes = archive[`blobs/${meta.id}`];
    if (!bytes || bytes.byteLength !== meta.size) throw new Error(`Attachment ${meta.name} is missing or corrupted.`);
    return { ...meta, blob: new Blob([bytes], { type: meta.mime }) };
  });
  await db.transaction('rw', [db.attachments, db.folders, db.messages, db.sessions, db.settings], async () => {
    await Promise.all([db.attachments.clear(), db.folders.clear(), db.messages.clear(), db.sessions.clear(), db.settings.clear()]);
    await db.attachments.bulkPut(attachments);
    await db.folders.bulkPut(parsed.folders as FolderRecord[]);
    await db.sessions.bulkPut(parsed.sessions as SessionRecord[]);
    await db.messages.bulkPut(parsed.messages as MessageRecord[]);
    if (parsed.settings) await db.settings.put(hydrateSettings(parsed.settings as MelodySettings));
  });
};

export const exportSessionMarkdown = async (db: MelodyDB, session: SessionRecord) => {
  const messages = await db.messages.where('sessionId').equals(session.id).sortBy('createdAt');
  const ids = messages.flatMap((message) => message.attachmentIds || []);
  const attachments = new Map((await db.attachments.bulkGet(ids)).filter(Boolean).map((item) => [item!.id, item!]));
  const output = [`# ${session.title}`, '', `Created: ${new Date(session.createdAt).toLocaleString()}`, ''];
  if (session.systemPrompt) output.push('## System prompt', '', session.systemPrompt, '');
  for (const message of messages) {
    const exportedContent = message.role === 'assistant' ? (message.sourceContent || message.content) : message.content;
    if (message.role === 'assistant' && message.preamble) output.push(message.preamble, '');
    output.push(`## ${message.role[0].toUpperCase()}${message.role.slice(1)}`, '', exportedContent || '', '');
    const names = (message.attachmentIds || []).map((id) => attachments.get(id)?.name).filter(Boolean);
    if (names.length) output.push('Attachments:', '', ...names.map((name) => `- ${name}`), '');
  }
  download(new Blob([output.join('\n')], { type: 'text/markdown;charset=utf-8' }), `${session.title.replace(/[\\/:*?"<>|]/g, '-')}.md`);
};
