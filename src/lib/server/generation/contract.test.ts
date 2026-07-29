import { describe,expect,it } from 'vitest';import { generationCreateSchema } from './contract';
const valid={sessionId:'6d9031f6-1007-4ad8-b1c4-3cc74034f6ac',clientRequestId:'request-1',content:'hello',options:{webSearch:true}};
describe('generation contract',()=>{it('accepts the public creation surface',()=>expect(generationCreateSchema.parse(valid)).toEqual(valid));it.each(['model','systemPrompt','price'] as const)('rejects client-controlled %s',key=>expect(()=>generationCreateSchema.parse({...valid,[key]:'x'})).toThrow());});
