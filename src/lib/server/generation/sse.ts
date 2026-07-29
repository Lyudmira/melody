import type { GenerationEvent } from './types';
export const encodeGenerationEvent=(event:GenerationEvent)=>`id: ${event.sequence}\nevent: ${event.type}\ndata: ${JSON.stringify(event.payload)}\n\n`;
export const generationCursor=(after:string|null,lastEventId:string|null)=>Math.max(0,Number(after??lastEventId??0)||0);

export const shouldCloseGenerationStream = (status: string, replayedEventCount: number) => ['completed', 'failed', 'cancelled'].includes(status) && replayedEventCount === 0;
