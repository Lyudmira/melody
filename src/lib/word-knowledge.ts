import { getWordStates, isWordKnown, type WordState } from './lexicon';
import type { UsageDatabase } from './usage';
import { CJK_TRANSFER_LANGUAGES, isPureHanWord, SEED_CORE_WORDS } from './seed-vocabulary';
import { resolveSegmenterLocale } from './tokenize';

/**
 * Combines three layers into a single "does this account already know this word" verdict:
 *
 * 1. Real observed exposure (word_state table: reading/production counts actually recorded
 *    for this account in Melody). This is ground truth and takes priority whenever a word has
 *    been explicitly marked a false friend — a confirmed miscue overrides any assumption below,
 *    since it is stronger evidence than either a heuristic baseline or a transfer guess.
 * 2. A1 baseline seeding: a brand-new account with zero observed history in a language is
 *    assumed to already know a small set of the highest-frequency core words (see
 *    seed-vocabulary.ts for what this placeholder list is and is not), rather than being treated
 *    as knowing literally nothing, which left fill-in-the-middle correction with no context to
 *    infer from when almost every word in a sentence was flagged.
 * 3. Cross-script transfer: if the account's declared primary/fluent languages include a CJK
 *    language and the target-language word is entirely Han characters, assume it transfers
 *    (see seed-vocabulary.ts for why this is limited to Han-script overlap and not extended to
 *    fuzzy Latin-script cognates).
 *
 * Layers 2 and 3 are computed at query time rather than written into word_state, because they
 * are inferences, not observations — keeping them separate preserves word_state's meaning as a
 * record of what actually happened in this account's own reading and production, and lets an
 * explicit false-friend correction cleanly override an inference without having to first undo a
 * fabricated exposure count.
 */
export const assessWordsKnown = async (accountKey: string, language: string, words: string[], knownLanguages: string[] = [], database?: UsageDatabase): Promise<Record<string, boolean>> => {
  const states = await getWordStates(accountKey, language, words, database);
  // SEED_CORE_WORDS and CJK_TRANSFER_LANGUAGES are keyed by BCP-47-ish locale codes (e.g. 'en',
  // 'ja'), but `language` as stored in word_state/passed by callers may be the raw native-name
  // string collected during onboarding (e.g. '日本語') to preserve compatibility with exposure
  // records already written under that value. Normalize only for these locale-keyed lookups;
  // getWordStates above intentionally still queries with the raw, un-normalized language.
  const targetLocale = resolveSegmenterLocale(language);
  const seedSet = new Set((SEED_CORE_WORDS[targetLocale] || []).map((word) => word.toLocaleLowerCase()));
  const knownLocales = knownLanguages.map((item) => resolveSegmenterLocale(item));
  const transferEligible = CJK_TRANSFER_LANGUAGES.has(targetLocale) && knownLocales.some((known) => CJK_TRANSFER_LANGUAGES.has(known));

  const result: Record<string, boolean> = {};
  for (const raw of words) {
    const key = raw.trim().toLocaleLowerCase();
    if (!key) continue;
    const state: Pick<WordState, 'falseFriend' | 'productionCount' | 'readingCount'> | undefined = states[key];
    if (state?.falseFriend) { result[raw] = false; continue; }
    if (state && isWordKnown(state)) { result[raw] = true; continue; }
    if (seedSet.has(key)) { result[raw] = true; continue; }
    if (transferEligible && isPureHanWord(raw)) { result[raw] = true; continue; }
    result[raw] = false;
  }
  return result;
};
