import { injectFlashThinkingInstruction } from './flash-thinking';

export const STARTER_QUESTIONS_SYSTEM_PROMPT = `You generate short starter questions for a learner who has not typed anything yet. You will receive the learner's declared interests and a free-form learning goal. Produce exactly five distinct, concrete questions the learner could tap to start a topic. Each question must be answerable as a standalone deep-dive, phrased in the learner's preferred response language, short enough to read at a glance (under 90 characters), and varied in angle across the five (do not repeat the same phrasing pattern). Do not add numbering, quotes, or commentary.

Place each question inside its own pair of {}. Output exactly five pairs of {}, one per line, and nothing else. Do not use curly braces within the content inside {}.`;

export const MAX_STARTER_QUESTIONS_PROFILE_LENGTH = 4_000;

export const buildStarterQuestionsCompletionBody = (profile: string, model: string, systemPrompt = STARTER_QUESTIONS_SYSTEM_PROMPT) => ({
  messages: [
    { role: 'system' as const, content: injectFlashThinkingInstruction(systemPrompt, model) },
    { role: 'user' as const, content: profile },
  ],
  model,
  stream: true,
});

export const parseStarterQuestions = (content: string): string[] => {
  const questions: string[] = [];
  let cursor = 0;
  while (questions.length < 5) {
    const open = content.indexOf('{', cursor);
    if (open < 0) break;
    const close = content.indexOf('}', open + 1);
    if (close < 0) break;
    const question = content.slice(open + 1, close).trim();
    if (question) questions.push(question);
    cursor = close + 1;
  }
  return questions;
};
