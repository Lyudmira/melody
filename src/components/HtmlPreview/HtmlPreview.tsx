'use client';

import { useEffect, useRef, useState } from 'react';
import { SNAPSHOT_INTERVAL } from './constants';
import HtmlPreviewFrame, { type WordLookupEvent } from './HtmlPreviewFrame';
import PreparingView from './PreparingView';
import { hasDangerousTail, parsePreviewSnapshot } from './source/parsePreviewSnapshot';
import { isPreviewReady } from './source/extractHtmlEnvelope';
import type { GenerationStatus, PreviewSnapshot } from './types';

export default function HtmlPreview({ content, onWordClick, onWordHover, onWordLeave, status }: { content: string; onWordClick?: (event: WordLookupEvent) => void; onWordHover?: (event: WordLookupEvent) => void; onWordLeave?: () => void; status: GenerationStatus }) {
  const streaming = status === 'streaming';
  const [snapshot, setSnapshot] = useState<PreviewSnapshot>();
  const latest = useRef(content);
  const lastCommit = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = isPreviewReady(content) || !streaming;

  useEffect(() => { latest.current = content; if (streaming && ready && typeof DOMParser !== 'undefined' && !hasDangerousTail(content)) setSnapshot((current) => current || parsePreviewSnapshot(content)); }, [content, ready, streaming]);
  useEffect(() => {
    if (!streaming || !ready) return;
    const commit = () => { timer.current = null; lastCommit.current = Date.now(); if (!hasDangerousTail(latest.current)) setSnapshot(parsePreviewSnapshot(latest.current)); };
    const remaining = SNAPSHOT_INTERVAL - (Date.now() - lastCommit.current);
    if (remaining <= 0) commit(); else if (!timer.current) timer.current = setTimeout(commit, remaining);
  }, [content, ready, streaming]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const staticAllowed = status === 'completed' && /<\/html\s*>/i.test(content.slice(-2048));
  const currentSnapshot = snapshot || (typeof DOMParser !== 'undefined' ? parsePreviewSnapshot(content) : undefined);
  return <div className="htmlPreview">{!ready ? <PreparingView/> : <HtmlPreviewFrame content={content} onWordClick={onWordClick} onWordHover={onWordHover} onWordLeave={onWordLeave} snapshot={currentSnapshot} streaming={!staticAllowed}/>}</div>;
}
