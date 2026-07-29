/** @vitest-environment node */
import { describe,expect,it,vi } from 'vitest';vi.mock('server-only',()=>({}));
import { parseOpenAiSse } from './provider';
const stream=(...chunks:string[])=>new ReadableStream<Uint8Array>({start(controller){for(const chunk of chunks)controller.enqueue(new TextEncoder().encode(chunk));controller.close();}});
describe('parseOpenAiSse',()=>{it('parses split replay-safe upstream chunks and usage',async()=>{const values:string[]=[];let usage;for await(const value of parseOpenAiSse(stream('data: {"choices":[{"delta":{"content":"Hel','lo"}}]}\n\ndata: {"choices":[{"delta":{"content":" world"}}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":1000,"completion_tokens":500}}\n\ndata: [DONE]\n\n'))){if(value.text)values.push(value.text);if(value.usage)usage=value.usage;}expect(values).toEqual(['Hello',' world']);expect(usage).toEqual({inputTokens:1000,outputTokens:500});});});
