export type GenerationStatus = 'preparing' | 'streaming' | 'completed' | 'aborted' | 'error';

export interface HtmlEnvelope { detected: boolean; html: string; kind: 'direct' | 'fenced' | null; }
export interface PreviewSnapshot { bodyHtml: string; sourceLength: number; styleContent: string; }
export interface PreviewIdentity { frameId: string; nonce: string; }
