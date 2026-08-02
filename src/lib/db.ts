import Dexie, { type Table } from 'dexie';
import type { AttachmentRecord, FolderRecord, MelodySettings, MessageRecord, SessionRecord } from '@/types';
import { DIRECT_HTML_SYSTEM_PROMPT } from './direct-html-generation';
import { HTML_GENERATION_SYSTEM_PROMPT } from './html-generation';
import { SOURCE_GENERATION_SYSTEM_PROMPT } from './source-generation';

const hash = (input: string) => {
  let value = 2166136261;
  for (const char of input) { value ^= char.charCodeAt(0); value = Math.imul(value, 16777619); }
  return (value >>> 0).toString(16).padStart(8, '0');
};

export class MelodyDB extends Dexie {
  attachments!: Table<AttachmentRecord, string>;
  folders!: Table<FolderRecord, string>;
  messages!: Table<MessageRecord, string>;
  sessions!: Table<SessionRecord, string>;
  settings!: Table<MelodySettings, string>;

  constructor(storageKey: string) {
    super(`MELODY_DB_${hash(storageKey)}`);
    this.version(1).stores({
      attachments: '&id, createdAt, name, mime',
      folders: '&id, sort, name, updatedAt',
      messages: '&id, sessionId, parentId, createdAt, [sessionId+createdAt]',
      sessions: '&id, folderId, pinned, favorite, updatedAt, title',
      settings: '&id',
    });
  }
}

export const id = () => crypto.randomUUID();
export const dateTitle = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
};

export const DEFAULT_EXPERIMENTAL_MODEL = 'gemini-3.5-flash-extra-low';
export const GPT_5_6_MAX_MODEL = 'gpt-5.6-xhigh';

export const defaultSettings = (): MelodySettings => ({
  id: 'app', experimentalModelMode: false, directHtmlTestMode: false, betterAnswer: false, veryComplexAnswer: false, directHtmlSystemPrompt: DIRECT_HTML_SYSTEM_PROMPT, htmlModel: DEFAULT_EXPERIMENTAL_MODEL, htmlSystemPrompt: HTML_GENERATION_SYSTEM_PROMPT, sourceModel: DEFAULT_EXPERIMENTAL_MODEL, sourceSystemPrompt: SOURCE_GENERATION_SYSTEM_PROMPT, onboardingCompleted: false, learningInterests: [], learningGoal: '', primaryLanguage: '', fluentLanguages: [], learningLanguages: [], language: 'en-US', model: 'gpt-5.5', reasoningEffort: 'medium', sendMode: 'enter', theme: 'system', updatedAt: Date.now(),
});

export const legacySourceModel = (settings: Pick<MelodySettings, 'betterAnswer' | 'model' | 'veryComplexAnswer'>) =>
  settings.veryComplexAnswer ? GPT_5_6_MAX_MODEL : settings.betterAnswer ? 'gpt-5.5' : DEFAULT_EXPERIMENTAL_MODEL;

export const hydrateSettings = (settings: MelodySettings): MelodySettings => {
  const defaults = defaultSettings();
  return {
    ...defaults,
    ...settings,
    experimentalModelMode: settings.experimentalModelMode ?? false,
    htmlModel: settings.htmlModel ?? DEFAULT_EXPERIMENTAL_MODEL,
    sourceModel: settings.sourceModel ?? legacySourceModel(settings),
  };
};
