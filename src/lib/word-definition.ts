import 'server-only';
import { getJimmyGatewayConfig } from './config';
import { injectFlashThinkingInstruction } from './flash-thinking';
import { assessWordsKnown } from './word-knowledge';
import { getWordStates, KNOWN_READING_THRESHOLD } from './lexicon';
import type { UsageDatabase } from './usage';

/**
 * System prompt for the lightweight word-definition endpoint. The model receives a single word,
 * a sentence-level context, and the learner's stage information, and must return exactly one line
 * of explanation — never a full article, never multiple definitions.
 *
 * The two stages map directly to the product design:
 *   1. Early stage (the learner has very few recorded words in this language): return the
 *      equivalent word in the learner's fluent language(s), anchoring the unknown word to
 *      something the learner already knows across languages.
 *   2. Later stage (the learner has built up vocabulary in this language): explain the word
 *      using only simple words the learner has already encountered in this same language,
 *      producing a monolingual, context-aware, one-line definition.
 */
export const WORD_DEFINITION_SYSTEM_PROMPT = `You are a concise vocabulary helper inside a language-learning reader. You will receive:
- TARGET_WORD: the word to define
- CONTEXT: the sentence where it appeared
- STAGE: either "anchor" or "explain"
- ANCHOR_LANGUAGES: (only when STAGE is "anchor") the learner's fluent languages

Rules:
- Output exactly ONE short line, no heading, no bullet, no extra commentary.
- If STAGE is "anchor": give the equivalent word(s) in the learner's fluent language(s). Format: "fluent_language: equivalent". If multiple anchor languages, separate with " / ". Do not add the target-language definition.
- If STAGE is "explain": define the word using only simple, common vocabulary in the same language as the context. Keep it to one clause. Do not use the target word itself in the definition.
- Always respect the meaning as it appears in CONTEXT, not every possible meaning.`;

export type DefinitionStage = 'anchor' | 'explain';

/** Threshold: if the learner has fewer than this many recorded words in the target language, use cross-language anchoring; otherwise use monolingual explanation. */
const EXPLAIN_STAGE_WORD_COUNT_THRESHOLD = 80;

export const inferDefinitionStage = async (
  accountKey: string,
  language: string,
  database?: UsageDatabase,
): Promise<DefinitionStage> => {
  const db: UsageDatabase = database ?? (await import('./server/db')).postgresPool;
  const result = await db.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM word_states WHERE user_id = $1 AND language = $2 AND reading_exposure_count >= $3`,
    [accountKey, language, KNOWN_READING_THRESHOLD],
  );
  const knownCount = parseInt(result.rows[0]?.count || '0', 10);
  return knownCount >= EXPLAIN_STAGE_WORD_COUNT_THRESHOLD ? 'explain' : 'anchor';
};

export const buildDefinitionPrompt = (
  word: string,
  context: string,
  stage: DefinitionStage,
  anchorLanguages: string[],
) => {
  const lines = [
    `TARGET_WORD: ${word}`,
    `CONTEXT: ${context}`,
    `STAGE: ${stage}`,
  ];
  if (stage === 'anchor' && anchorLanguages.length) {
    lines.push(`ANCHOR_LANGUAGES: ${anchorLanguages.join(', ')}`);
  }
  return lines.join('\n');
};

export const fetchWordDefinition = async (
  word: string,
  context: string,
  stage: DefinitionStage,
  anchorLanguages: string[],
  signal?: AbortSignal,
): Promise<string> => {
  const config = getJimmyGatewayConfig();
  const response = await fetch(`${config.baseURL}/chat/completions`, {
    body: JSON.stringify({
      messages: [
        { role: 'system', content: injectFlashThinkingInstruction(WORD_DEFINITION_SYSTEM_PROMPT, config.model) },
        { role: 'user', content: buildDefinitionPrompt(word, context, stage, anchorLanguages) },
      ],
      model: config.model,
      stream: false,
    }),
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    method: 'POST',
    signal,
  });
  if (!response.ok) throw new Error(`Definition model returned ${response.status}`);
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
  const content = payload.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('Definition model returned empty content');
  return content;
};
