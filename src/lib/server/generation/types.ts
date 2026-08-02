export type GenerationMode = 'direct_html' | 'source_html';
export type GenerationStage = 'queued' | 'source' | 'html' | 'finalizing' | 'completed' | 'failed' | 'cancelled';
export type GenerationEventType = 'snapshot' | 'status' | 'preamble_delta' | 'source_delta' | 'html_delta' | 'title' | 'reset' | 'error' | 'completed';
export interface GenerationEvent { sequence: number; type: GenerationEventType; payload: Record<string, unknown>; createdAt: string }
export interface GenerationSnapshot { id: string; sessionId: string; requestMessageId: string; assistantMessageId: string; mode: GenerationMode; status: string; stage: string; checkpointVersion: number; sourceContent: string; htmlContent: string; preambleContent: string; titleCandidate: string | null; cancelRequestedAt: string | null; error: Record<string, unknown> | null; createdAt: string; updatedAt: string; completedAt: string | null }
export interface Lease { jobId: string; runId: string; userId: string; token: string; version: number; attempt: number; maxAttempts: number }
export interface ProviderUsage { inputTokens: number; outputTokens: number }
export interface ProviderChunk { text?: string; usage?: ProviderUsage }
export interface ProviderRequest { stage: 'source' | 'html' | 'direct' | 'preamble'; provider?: 'chat' | 'gemini' | 'gateway'; body: unknown; signal: AbortSignal }
export interface GenerationProvider { stream(request: ProviderRequest): AsyncIterable<ProviderChunk> }
