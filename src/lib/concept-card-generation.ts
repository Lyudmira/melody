import { injectFlashThinkingInstruction } from './flash-thinking';

export const CONCEPT_CARD_SYSTEM_PROMPT = `You produce a single short "concept card" for a learner's endless-scroll knowledge feed, similar in spirit to a Wikipedia entry teaser, not a full explanation. You will receive the learner's interests, an optional list of concepts already shown to avoid repeating, and an optional steering instruction describing what angle or difficulty to use this time.

Produce exactly one new concept, distinct from anything already shown. Write three parts:
1. The concept's name, short (a few words).
2. One or two sentences on why it matters.
3. One or two sentences on what the learner gains from understanding it.

Match the learner's preferred response language. Keep every part concrete and free of filler. Do not add a heading, numbering, or any markup.

Place the name inside the first pair of {}, the "why it matters" text inside the second pair of {}, and the "benefit" text inside the third pair of {}. Output exactly three pairs of {} and nothing else. Do not use curly braces within the content inside {}.`;

export const MAX_CONCEPT_CARD_PROFILE_LENGTH = 6_000;

export const buildConceptCardCompletionBody = (profile: string, model: string, systemPrompt = CONCEPT_CARD_SYSTEM_PROMPT) => ({
  messages: [
    { role: 'system' as const, content: injectFlashThinkingInstruction(systemPrompt, model) },
    { role: 'user' as const, content: profile },
  ],
  model,
  stream: true,
});

export interface ConceptCard { benefit: string; name: string; why: string }

export const parseConceptCard = (content: string): ConceptCard | null => {
  const parts: string[] = [];
  let cursor = 0;
  while (parts.length < 3) {
    const open = content.indexOf('{', cursor);
    if (open < 0) break;
    const close = content.indexOf('}', open + 1);
    if (close < 0) break;
    parts.push(content.slice(open + 1, close).trim());
    cursor = close + 1;
  }
  if (parts.length < 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  return { benefit: parts[2], name: parts[0], why: parts[1] };
};

/** Derives a stable identifier for a concept from its generated name, so the model does not need to invent or remember ids across requests; state tracking keys on this slug. */
export const conceptIdFromName = (name: string) => name.trim().toLocaleLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
