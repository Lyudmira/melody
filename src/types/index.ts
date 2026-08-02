export type ReasoningEffort = 'low' | 'medium' | 'high';

export type ModelStage = 'direct' | 'html' | 'source';

export interface FolderRecord {
  createdAt: number;
  id: string;
  name: string;
  sort: number;
  updatedAt: number;
}

export interface SessionRecord {
  avatar?: string;
  createdAt: number;
  favorite: boolean;
  folderId?: string;
  forkedFromMessageId?: string;
  id: string;
  parentSessionId?: string;
  pinned: boolean;
  serverId?: string;
  systemPrompt?: string;
  title: string;
  updatedAt: number;
}

export interface MessageRecord {
  attachmentIds?: string[];
  content: string;
  createdAt: number;
  fromModel?: string;
  id: string;
  parentId?: string;
  preamble?: string;
  role: 'assistant' | 'system' | 'user';
  serverId?: string;
  sessionId: string;
  sourceContent?: string;
  updatedAt: number;
}

export interface AttachmentRecord {
  blob: Blob;
  createdAt: number;
  id: string;
  mime: string;
  name: string;
  serverId?: string;
  size: number;
}

export interface MelodySettings {
  id: 'app';
  experimentalModelMode?: boolean;
  directHtmlTestMode?: boolean;
  betterAnswer?: boolean;
  veryComplexAnswer?: boolean;
  directHtmlSystemPrompt?: string;
  htmlModel?: string;
  htmlSystemPrompt?: string;
  sourceModel?: string;
  sourceSystemPrompt?: string;
  onboardingCompleted?: boolean;
  learningInterests?: string[];
  learningGoal?: string;
  primaryLanguage?: string;
  fluentLanguages?: string[];
  learningLanguages?: string[];
  language: string;
  model: string;
  reasoningEffort: ReasoningEffort;
  sendMode: 'cmdEnter' | 'enter';
  theme: 'dark' | 'light' | 'system';
  updatedAt: number;
}

export interface ModelCard {
  capabilities?: readonly ModelStage[];
  id: string;
  label?: string;
  name?: string;
  stages?: readonly ModelStage[];
}
