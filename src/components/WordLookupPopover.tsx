'use client';

import { useEffect, useRef, useState } from 'react';
import type { WordLookupEvent } from '@/components/HtmlPreview';

interface WordLookupState {
  context: string;
  definition: string;
  known: boolean;
  loading: boolean;
  rect: { height: number; width: number; x: number; y: number };
  stage: 'anchor' | 'explain' | '';
  word: string;
}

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

const fetchDefinition = async (word: string, context: string, language: string, knownLanguages: string[], signal: AbortSignal) => {
  const response = await fetch('/api/lexicon/define', {
    body: JSON.stringify({ context, knownLanguages, language, word }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
    signal,
  });
  if (!response.ok) return { definition: '', stage: '' as const };
  const payload = await response.json() as { definition?: string; stage?: string };
  return { definition: payload.definition || '', stage: (payload.stage || '') as 'anchor' | 'explain' | '' };
};

/** Hover popover with inline definitions. Hovering shows a quick known/unknown check; clicking a new word fetches a lightweight one-line definition from the jimmy-api model and renders it in-place. A secondary "Explore" button triggers a full fork-session deep explanation if the learner wants more. */
export default function WordLookupPopover({ hover, knownLanguages = [], language, onClickWord, onDeepExplain }: { hover: WordLookupEvent | null; knownLanguages?: string[]; language: string; onClickWord: (event: WordLookupEvent) => void; onDeepExplain?: (event: WordLookupEvent) => void }) {
  const [state, setState] = useState<WordLookupState | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeWordRef = useRef('');

  useEffect(() => {
    if (!hover) { setState(null); activeWordRef.current = ''; return; }
    let cancelled = false;
    setState({ context: hover.context, definition: '', known: false, loading: true, rect: hover.rect, stage: '', word: hover.word });
    const timer = setTimeout(() => {
      void fetchWordState(language, hover.word, knownLanguages).then((result) => {
        if (cancelled) return;
        setState({ context: hover.context, definition: '', known: result.known, loading: false, rect: hover.rect, stage: '', word: hover.word });
      });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [hover, knownLanguages, language]);

  const handleClick = () => {
    if (!state || state.loading) return;
    if (state.known) {
      // Already known word — clicking it opens full explanation directly.
      onClickWord({ context: state.context, rect: state.rect, word: state.word });
      return;
    }
    // If we already have a definition loaded for this word, skip re-fetching.
    if (state.definition && activeWordRef.current === state.word) return;

    // Abort any prior in-flight definition request.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    activeWordRef.current = state.word;

    setState((current) => current ? { ...current, loading: true } : current);
    void fetchDefinition(state.word, state.context, language, knownLanguages, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setState((current) => current ? { ...current, definition: result.definition, loading: false, stage: result.stage } : current);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState((current) => current ? { ...current, definition: 'Definition unavailable.', loading: false } : current);
      });
  };

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  if (!state) return null;

  const hasDefinition = !!state.definition;

  return <div className="wordLookupPopover" style={{ left: state.rect.x, top: state.rect.y + state.rect.height + 6 }} onClick={handleClick}>
    <strong>{state.word}</strong>
    {state.loading
      ? <small>Checking…</small>
      : hasDefinition
        ? <>
            <small className="wordDefinition">{state.definition}</small>
            {onDeepExplain && <button className="wordLookupExplore" onClick={(event) => { event.stopPropagation(); onDeepExplain({ context: state.context, rect: state.rect, word: state.word }); }} type="button">Explore</button>}
          </>
        : <small>{state.known ? 'Already in your known words.' : 'Click for definition'}</small>
    }
  </div>;
}
