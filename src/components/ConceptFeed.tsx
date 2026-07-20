'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { MelodySettings } from '@/types';
import { conceptIdFromName, parseConceptCard, type ConceptCard } from '@/lib/concept-card-generation';
import { streamConceptCard } from '@/lib/stream';

/** Dwell-time thresholds used to classify how a card was read. These are a starting heuristic (not derived from measured Melody usage data) and should be tuned once real engagement data is available; see the dwell-time normalization discussion in prior product notes. */
const FAST_SKIP_MS = 1_500;
const READ_MS = 4_000;

interface FeedCard extends ConceptCard { conceptId: string; exposureEventId: string; form: string; key: string; priorExposureCount: number }

const FORMS = ['definition', 'analogy', 'application', 'history', 'comparison'] as const;

const pickForm = (formsShown: string[]) => FORMS.find((form) => !formsShown.includes(form)) || FORMS[Math.floor(Math.random() * FORMS.length)];

const fetchConceptState = async (conceptIds: string[], language: string): Promise<Record<string, { exposureCount: number; formsShown: string[] }>> => {
  if (!conceptIds.length) return {};
  const response = await fetch('/api/concepts/state', { body: JSON.stringify({ conceptIds, language }), headers: { 'Content-Type': 'application/json' }, method: 'POST' });
  if (!response.ok) return {};
  return response.json() as Promise<Record<string, { exposureCount: number; formsShown: string[] }>>;
};

const recordExposure = (eventId: string, language: string, name: string, form: string, result: 'read' | 'skip-fast' | 'skip-slow') => {
  void fetch('/api/concepts/exposure', { body: JSON.stringify({ eventId, form, language, name, result }), headers: { 'Content-Type': 'application/json' }, method: 'POST' }).catch(() => {});
};

export default function ConceptFeed({ onClose, settings }: { onClose: () => void; settings: MelodySettings }) {
  const [cards, setCards] = useState<FeedCard[]>([]);
  const [loadingNext, setLoadingNext] = useState(false);
  const shownNamesRef = useRef<string[]>([]);
  const pendingRef = useRef(false);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const dwellStartRef = useRef(new Map<string, number>());
  const resultRecordedRef = useRef(new Set<string>());
  const steeringRef = useRef('');

  const loadNextCard = useCallback(async () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setLoadingNext(true);
    try {
      let raw = '';
      await streamConceptCard({
        token: '',
        body: { avoidNames: shownNamesRef.current, goal: settings.learningGoal, interests: settings.learningInterests, primaryLanguage: settings.primaryLanguage, steering: steeringRef.current },
        signal: new AbortController().signal,
        onText: (chunk) => { raw += chunk; },
      });
      steeringRef.current = '';
      const parsed = parseConceptCard(raw);
      if (!parsed) return;
      const conceptId = conceptIdFromName(parsed.name);
      if (!conceptId) return;
      const state = await fetchConceptState([conceptId], settings.primaryLanguage || settings.language);
      const priorExposureCount = state[conceptId]?.exposureCount || 0;
      const form = pickForm(state[conceptId]?.formsShown || []);
      shownNamesRef.current = [...shownNamesRef.current, parsed.name].slice(-40);
      setCards((current) => [...current, { ...parsed, conceptId, exposureEventId: crypto.randomUUID(), form, key: `${conceptId}-${current.length}`, priorExposureCount }]);
    } catch {
      // Swallow: a missed prefetch just means the feed pauses until the next scroll-triggered attempt.
    } finally {
      pendingRef.current = false;
      setLoadingNext(false);
    }
  }, [settings.language, settings.learningGoal, settings.learningInterests, settings.primaryLanguage]);

  useEffect(() => { void loadNextCard(); }, [loadNextCard]);

  const finalizeCard = useCallback((card: FeedCard) => {
    if (resultRecordedRef.current.has(card.key)) return;
    const start = dwellStartRef.current.get(card.key);
    if (start === undefined) return;
    const dwellMs = Date.now() - start;
    const result = dwellMs < FAST_SKIP_MS ? 'skip-fast' : dwellMs < READ_MS ? 'skip-slow' : 'read';
    resultRecordedRef.current.add(card.key);
    recordExposure(card.exposureEventId, settings.primaryLanguage || settings.language, card.name, card.form, result);
    if (result === 'skip-fast') {
      steeringRef.current = card.priorExposureCount > 0
        ? `The learner already knows about "${card.name}" and skipped past it quickly; go deeper — pick a related but more advanced sub-topic, not the same concept restated.`
        : `The previous concept "${card.name}" was skipped quickly on first exposure; try a substantially different presentation angle next time (a concrete analogy, a surprising application, or a short narrative). Do not assume the learner is uninterested in this topic area, only vary the framing.`;
    }
  }, [settings.language, settings.primaryLanguage]);

  const observer = useMemo(() => {
    if (typeof IntersectionObserver === 'undefined') return null;
    return new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const key = entry.target.getAttribute('data-card-key');
        if (!key) continue;
        const card = cards.find((item) => item.key === key);
        if (!card) continue;
        if (entry.isIntersecting) {
          if (!dwellStartRef.current.has(key)) dwellStartRef.current.set(key, Date.now());
          // Prefetch the next card once the current one is about to be fully read, well before the user reaches the end.
          if (entry.intersectionRatio > 0.6 && cards.at(-1)?.key === key) void loadNextCard();
        } else {
          finalizeCard(card);
        }
      }
    }, { threshold: [0, 0.6, 1] });
  }, [cards, finalizeCard, loadNextCard]);

  useEffect(() => {
    if (!observer) return;
    for (const element of cardRefs.current.values()) observer.observe(element);
    return () => observer.disconnect();
  }, [observer, cards.length]);

  const registerCard = (key: string) => (element: HTMLElement | null) => {
    if (element) cardRefs.current.set(key, element);
    else cardRefs.current.delete(key);
  };

  return <div className="conceptFeed">
    <header className="conceptFeedHeader"><span>Concepts for you</span><button aria-label="Close" className="iconButton" onClick={onClose} type="button"><X size={17}/></button></header>
    <div className="conceptFeedScroll">
      {cards.map((card) => <article className="conceptCard" data-card-key={card.key} key={card.key} ref={registerCard(card.key)}>
        <h2>{card.name}</h2>
        <p className="conceptCardWhy">{card.why}</p>
        <p className="conceptCardBenefit">{card.benefit}</p>
      </article>)}
      {loadingNext && <div className="conceptCard conceptCardLoading" />}
    </div>
  </div>;
}
