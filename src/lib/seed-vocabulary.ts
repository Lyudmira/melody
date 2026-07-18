/**
 * Baseline vocabulary seeding for new accounts.
 *
 * Per-product decision: a brand-new account is assumed to be at an A1 (absolute beginner) level
 * in a language it has no recorded history in, rather than left with an empty word-state table.
 * An empty table is what caused post-generation correction to blank out nearly every word in a
 * technical sentence and hand the completion model a passage with no remaining context to infer
 * from (see fim-correction.ts) — seeding a baseline closes that gap at the source instead of
 * papering over it downstream.
 *
 * Honesty note: SEED_CORE_WORDS below is NOT a real CEFR-A1 or CEFR-J wordlist. Producing a
 * genuine ~1000-2000 word A1 list requires importing an actual dataset (e.g. CEFR-J, the English
 * Profile wordlists, or a comparable licensed source) that is not bundled here and should not be
 * fabricated. What is included is a small, linguistically uncontroversial set of the highest-
 * frequency English function words and core vocabulary — the kind of list any frequency corpus
 * agrees on — sufficient to unblock the fill-in-the-middle correction step from having zero
 * context to work with. Treat this as a placeholder seed to be replaced with a real dataset
 * before relying on it for genuine level-appropriate content generation.
 */
export const SEED_CORE_WORDS: Record<string, string[]> = {
  en: ['a', 'about', 'after', 'all', 'also', 'an', 'and', 'are', 'as', 'at', 'be', 'because', 'been', 'before', 'big', 'but', 'by', 'can', 'come', 'day', 'do', 'down', 'eat', 'for', 'from', 'go', 'good', 'had', 'has', 'have', 'he', 'her', 'here', 'him', 'his', 'how', 'i', 'if', 'in', 'is', 'it', 'its', 'like', 'little', 'look', 'make', 'me', 'more', 'my', 'new', 'no', 'not', 'now', 'of', 'on', 'one', 'or', 'other', 'our', 'out', 'people', 'said', 'see', 'she', 'so', 'some', 'take', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'time', 'to', 'up', 'us', 'use', 'want', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'will', 'with', 'would', 'year', 'you', 'your'],
};

/**
 * Deterministic cross-script transfer for CJK: Simplified Chinese, Traditional Chinese, and
 * Japanese share large portions of their character inventories through Han characters, so a word
 * that is a shared Han-character string is a confirmed-form match across those languages, not a
 * fuzzy guess. This is the only cross-language transfer implemented automatically; Latin-script
 * cognates (e.g. English/French/Spanish) require fuzzy orthographic matching that was previously
 * discussed as not worth self-building at this stage, and is deliberately left to the generation
 * model's own zero-shot judgment rather than encoded here.
 */
export const CJK_TRANSFER_LANGUAGES = new Set(['ja', 'zh', 'zh-Hant']);

export const isHanCharacter = (char: string) => /\p{Script=Han}/u.test(char);

/** True only if every character in the word is a Han character — mixed kana/hangul/latin words are not eligible for this deterministic transfer. */
export const isPureHanWord = (word: string) => word.length > 0 && Array.from(word).every(isHanCharacter);
