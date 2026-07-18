/** Locale mapping from Melody's language fields (BCP-47 UI locales, and the native-language strings collected by Onboarding) to a locale Intl.Segmenter understands. Falls back to the input itself since Intl.Segmenter accepts most BCP-47 tags directly. */
const NATIVE_NAME_TO_LOCALE: Record<string, string> = {
  'english': 'en', 'français': 'fr', 'français ': 'fr', 'français (fr)': 'fr',
  'français (france)': 'fr', 'français, french': 'fr', 'french': 'fr',
  '简体中文': 'zh', '繁體中文': 'zh-Hant', 'español': 'es', 'deutsch': 'de',
  '日本語': 'ja', '한국어': 'ko', 'português': 'pt', 'русский': 'ru',
  'العربية': 'ar', 'türkçe': 'tr', 'tiếng việt': 'vi',
};

export const resolveSegmenterLocale = (language: string): string => {
  const trimmed = language.trim();
  if (!trimmed) return 'en';
  const mapped = NATIVE_NAME_TO_LOCALE[trimmed.toLocaleLowerCase()];
  if (mapped) return mapped;
  try {
    // eslint-disable-next-line no-new
    new Intl.Segmenter(trimmed, { granularity: 'word' });
    return trimmed;
  } catch {
    return 'en';
  }
};

/** Splits text into word-like tokens using the ECMAScript Intl.Segmenter (available in Node 22+ and all modern browsers). Handles space-delimited languages (English, French, ...) and script-based segmentation (Chinese, Japanese) without any external tokenizer dependency or service. */
export const tokenizeWords = (text: string, language: string): string[] => {
  if (!text.trim()) return [];
  const locale = resolveSegmenterLocale(language);
  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' });
  const words: string[] = [];
  for (const segment of segmenter.segment(text)) {
    if (segment.isWordLike) words.push(segment.segment);
  }
  return words;
};
