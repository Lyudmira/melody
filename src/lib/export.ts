import { strToU8, unzipSync, zipSync } from 'fflate';
import { z } from 'zod';
import type { AttachmentRecord, FolderRecord, MelodySettings, MessageRecord, SessionRecord } from '@/types';
import { MelodyDB } from './db';

const manifestSchema = z.object({ app: z.literal('Melody'), version: z.literal(1) });
const dataSchema = z.object({
  attachments: z.array(z.object({ createdAt: z.number(), id: z.string(), mime: z.string(), name: z.string(), size: z.number().nonnegative() })),
  folders: z.array(z.any()), messages: z.array(z.any()), sessions: z.array(z.any()), settings: z.any().optional(),
});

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
  const parsed = dataSchema.parse(JSON.parse(new TextDecoder().decode(archive['data.json']))) as {
    attachments: Array<Omit<AttachmentRecord, 'blob'>>; folders: FolderRecord[]; messages: MessageRecord[]; sessions: SessionRecord[]; settings?: MelodySettings;
  };
  const attachments = parsed.attachments.map((meta) => {
    const bytes = archive[`blobs/${meta.id}`];
    if (!bytes || bytes.byteLength !== meta.size) throw new Error(`Attachment ${meta.name} is missing or corrupted.`);
    return { ...meta, blob: new Blob([bytes], { type: meta.mime }) };
  });
  const sessionIds = new Set(parsed.sessions.map(({ id }) => id));
  const attachmentIds = new Set(parsed.attachments.map(({ id }) => id));
  if (parsed.messages.some((message) => !sessionIds.has(message.sessionId) || (message.attachmentIds || []).some((id) => !attachmentIds.has(id)))) throw new Error('Backup references are invalid.');
  await db.transaction('rw', [db.attachments, db.folders, db.messages, db.sessions, db.settings], async () => {
    await Promise.all([db.attachments.clear(), db.folders.clear(), db.messages.clear(), db.sessions.clear(), db.settings.clear()]);
    await db.attachments.bulkPut(attachments); await db.folders.bulkPut(parsed.folders); await db.sessions.bulkPut(parsed.sessions); await db.messages.bulkPut(parsed.messages);
    if (parsed.settings) await db.settings.put(parsed.settings);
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
