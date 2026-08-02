import { injectFlashThinkingInstruction } from './flash-thinking';

export const FIM_MAX_TEXT_LENGTH = 2_000_000;

/**
 * Spans are corrected in batches, not as a single all-or-nothing request and not one word at a
 * time. A single long document (Melody's HTML generation allows up to FIM_MAX_TEXT_LENGTH, and a
 * typical answer is easily on the order of a thousand words) can contain far more than a handful
 * of words outside a beginner's known vocabulary — there is no fixed cap on how many spans get
 * corrected, only a cap on how many spans one downstream request handles at once, so batches are
 * dispatched in parallel and none of the document is silently skipped.
 */
export const FIM_BATCH_SIZE = 40;

export interface FimSpan { end: number; start: number; word: string }

/**
 * If nearly all tokens in a batch are flagged, there is not enough surrounding known-vocabulary
 * context left for a completion model to infer replacements from — this is not a batch-size
 * problem, it is a structural limit of fill-in-the-middle correction itself, which relies on
 * context the learner already understands. Rather than send a request the model cannot
 * meaningfully answer (and silently fall back to the original, unflagged words), batches this
 * dense are skipped and reported as such, most plausible for a brand-new account with almost no
 * recorded vocabulary yet in a given language.
 */
export const MAX_FLAGGED_RATIO = 0.7;

export const isBatchCorrectable = (batchSpanCount: number, totalWordCount: number) => totalWordCount === 0 || batchSpanCount / totalWordCount <= MAX_FLAGGED_RATIO;

export const buildFimBatches = <T>(items: T[], batchSize = FIM_BATCH_SIZE): T[][] => {
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += batchSize) batches.push(items.slice(index, index + batchSize));
  return batches;
};

export const FIM_SYSTEM_PROMPT = `You complete blanks in a passage of text. The passage contains numbered blank markers like [[1]], [[2]], and so on, each replacing one word that was removed. You do not know and are not told what the removed word was; infer a natural replacement purely from the surrounding text.

For each blank, output a short replacement (usually a single word, matching the grammar, meaning, and language of the surrounding sentence) that keeps the passage natural and correct. Prefer common, simple vocabulary over rare or technical alternatives when more than one word would fit grammatically.

Output a single JSON array of strings, one per blank marker, in numeric order, and nothing else. The array length must exactly match the number of blank markers in the passage.`;

/** Blanks out each span with a numbered marker, e.g. "the [[1]] of entropy", so the flagged word itself is never present in the prompt sent to the model — structurally avoiding the priming/override failure modes documented for negative ("don't use word X") constraints, since there is no forbidden word in the prompt to prime against in the first place. */
export const buildBlankedText = (text: string, spans: FimSpan[]) => {
  let result = '';
  let cursor = 0;
  spans.forEach((span, index) => {
    result += text.slice(cursor, span.start);
    result += `[[${index + 1}]]`;
    cursor = span.end;
  });
  result += text.slice(cursor);
  return result;
};

export const buildFimCompletionBody = (text: string, spans: FimSpan[], model: string, systemPrompt = FIM_SYSTEM_PROMPT) => ({
  messages: [
    { role: 'system' as const, content: injectFlashThinkingInstruction(systemPrompt, model) },
    { role: 'user' as const, content: buildBlankedText(text, spans) },
  ],
  model,
  stream: false,
});

export const parseFimReplacements = (content: string, expectedCount: number): string[] => {
  const jsonStart = content.indexOf('[');
  const jsonEnd = content.lastIndexOf(']');
  if (jsonStart < 0 || jsonEnd < jsonStart) return [];
  try {
    const parsed = JSON.parse(content.slice(jsonStart, jsonEnd + 1)) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, expectedCount).map((item) => (typeof item === 'string' ? item.trim() : ''));
  } catch {
    return [];
  }
};
