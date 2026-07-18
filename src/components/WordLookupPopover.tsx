'use client';

import { useEffect, useState } from 'react';
import type { WordLookupEvent } from '@/components/HtmlPreview';

interface WordLookupState { context: string; entry: string; known: boolean; loading: boolean; rect: { height: number; width: number; x: number; y: number }; word: string; }

const wordStateCache = new Map<string, { known: boolean }>();

const fetchWordState = async (language: string, word: string, knownLanguages: string[]) => {
  const cacheKey = `${language}:${knownLanguages.join(',')}:${word.toLocaleLowerCase()}`;
  const cached = wordStateCache.get(cacheKey);
  if (cached) return cached;
  const response = await fetch('/api/lexicon/word', { body: JSON.stringify({ knownLanguages, language, words: [word] }), headers: { 'Content-Type': 'application/json' }, method: 'POST' });
  if (!response.ok) return { known: false };
  const payload = await response.json() as Record<string, { known: boolean }>;
  const result = payload[word] || { known: false };
  wordStateCache.set(cacheKey, result);
  return result;
};

/** Hover popover: a pure lookup against the account's known-word table, no model call. Click escalates to a real generated explanation via onClickWord. */
export default function WordLookupPopover({ hover, knownLanguages = [], language, onClickWord }: { hover: WordLookupEvent | null; knownLanguages?: string[]; language: string; onClickWord: (event: WordLookupEvent) => void }) {
  const [state, setState] = useState<WordLookupState | null>(null);

  useEffect(() => {
    if (!hover) { setState(null); return; }
    let cancelled = false;
    setState({ context: hover.context, entry: '', known: false, loading: true, rect: hover.rect, word: hover.word });
    const timer = setTimeout(() => {
      void fetchWordState(language, hover.word, knownLanguages).then((result) => {
        if (cancelled) return;
        setState({ context: hover.context, entry: result.known ? 'Already in your known words.' : 'New word — click for an explanation in context.', known: result.known, loading: false, rect: hover.rect, word: hover.word });
      });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [hover, knownLanguages, language]);

  if (!state) return null;
  return <div className="wordLookupPopover" style={{ left: state.rect.x, top: state.rect.y + state.rect.height + 6 }} onClick={() => onClickWord({ context: state.context, rect: state.rect, word: state.word })}>
    <strong>{state.word}</strong>
    <small>{state.loading ? 'Checking…' : state.entry}</small>
  </div>;
}
