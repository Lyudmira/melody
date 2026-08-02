import { injectFlashThinkingInstruction } from './flash-thinking';

export const SOURCE_GENERATION_SYSTEM_PROMPT = `Answer the user's latest request as a complete, rigorous, and self-contained response. Use the prior conversation for continuity and follow the user's instructions precisely. Develop the reasoning, explanations, examples, qualifications, code, and formulas needed for a strong final answer. Write structured Markdown content for a separate rendering model to format as HTML. Do not wrap the response in an HTML document and do not discuss the rendering stage.`;

export const buildSourceCompletionBody = (messages: Array<{ content: string; role: 'assistant' | 'system' | 'user' }>, model: string, systemPrompt = SOURCE_GENERATION_SYSTEM_PROMPT) => ({ messages: [{ role: 'system' as const, content: injectFlashThinkingInstruction(systemPrompt, model) }, ...messages], model, reasoning_effort: 'none', stream: true });
