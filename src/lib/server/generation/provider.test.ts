/** @vitest-environment node */
import { describe,expect,it,vi } from 'vitest';vi.mock('server-only',()=>({}));
import { parseOpenAiSse } from './provider';
const stream=(...chunks:string[])=>new ReadableStream<Uint8Array>({start(controller){for(const chunk of chunks)controller.enqueue(new TextEncoder().encode(chunk));controller.close();}});
describe('parseOpenAiSse',()=>{it('parses split replay-safe upstream chunks',async()=>{const values:string[]=[];for await(const value of parseOpenAiSse(stream('data: {"choices":[{"delta":{"content":"Hel','lo"}}]}\n\ndata: {"choices":[{"delta":{"content":" world"}}]}\n\ndata: [DONE]\n\n')))values.push(value);expect(values).toEqual(['Hello',' world']);});});
