import { injectFlashThinkingInstruction } from './flash-thinking';

const PREAMBLE_PROMPT_BASE = `You are about to receive a question. Another model is developing a detailed explanation of this question. Your task is simple: write one to three introductory paragraphs for a very long answer, usually about 500 words in length, meaning one long paragraph or two or three medium-length paragraphs, to lead into that model's answer. Do not reveal what that model will do, and do not try to constrain that model by saying things such as, ‘If one were to explain xxx in detail, then one should xxx.’ Write as though your only task is to provide your audience with an elegant introduction or a short prologue. NEVER output any formula, equation, mathematical notation, or mathematical expression. Do not use LaTeX, TeX, MathJax delimiters, dollar-sign math delimiters, backslash commands, superscript notation, subscript notation, or curly braces for mathematical content. Describe any mathematical idea entirely in ordinary prose without symbols.`;

export const PREAMBLE_SYSTEM_PROMPT = `${PREAMBLE_PROMPT_BASE}

Place the introductory text inside one pair of {}. Do not use curly braces within the content inside {}.`;

export const FIRST_TURN_PREAMBLE_SYSTEM_PROMPT = `${PREAMBLE_PROMPT_BASE}

Place the introductory text inside the first pair of {}. Do not use curly braces within the content inside the first pair of {}. After that, output a second pair of {}, containing the title that you think the complete answer should use. If the user's input does not contain meaningful content, such as “Hello,” “What model are you?”, or “You are a catgirl,” skip the introduction: output an empty first pair of {}, followed by the title inside the second pair of {}.`;

export const MAX_PREAMBLE_QUESTION_LENGTH = 200_000;

export const buildPreambleCompletionBody = (question: string, firstTurn: boolean, model: string, systemPrompt = firstTurn ? FIRST_TURN_PREAMBLE_SYSTEM_PROMPT : PREAMBLE_SYSTEM_PROMPT) => ({
  messages: [
    { role: 'system' as const, content: injectFlashThinkingInstruction(systemPrompt, model) },
    { role: 'user' as const, content: question },
  ],
  model,
  reasoning_effort: 'none',
  store: false,
  stream: true,
});

export interface PreambleEnvelope { preamble: string; title?: string }

export const parsePreambleEnvelope = (content: string, firstTurn: boolean): PreambleEnvelope => {
  const firstOpen = content.indexOf('{');
  if (firstOpen < 0) return { preamble: '' };
  const firstClose = content.indexOf('}', firstOpen + 1);
  const preamble = content.slice(firstOpen + 1, firstClose < 0 ? undefined : firstClose).trim();
  if (!firstTurn || firstClose < 0) return { preamble };
  const secondOpen = content.indexOf('{', firstClose + 1);
  if (secondOpen < 0) return { preamble };
  const secondClose = content.indexOf('}', secondOpen + 1);
  if (secondClose < 0) return { preamble };
  const title = content.slice(secondOpen + 1, secondClose).replace(/\s+/g, ' ').trim();
  return title ? { preamble, title } : { preamble };
};
