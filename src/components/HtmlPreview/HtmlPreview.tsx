'use client';

import { useEffect, useRef, useState } from 'react';
import { SNAPSHOT_INTERVAL } from './constants';
import HtmlPreviewFrame from './HtmlPreviewFrame';
import PreparingView from './PreparingView';
import SourceView from './SourceView';
import { hasDangerousTail, parsePreviewSnapshot } from './source/parsePreviewSnapshot';
import { isPreviewReady } from './source/extractHtmlEnvelope';
import type { GenerationStatus, PreviewSnapshot } from './types';

export default function HtmlPreview({ content, status }: { content: string; status: GenerationStatus }) {
  const streaming = status === 'streaming';
  const [mode, setMode] = useState<'preview' | 'source'>('preview');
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
  return <div className="htmlPreview">
    <div className="htmlPreviewToolbar"><span>{streaming ? (ready ? 'Live HTML' : 'Preparing HTML') : staticAllowed ? 'HTML document' : 'Incomplete HTML'}</span><div className="htmlPreviewTabs" role="group" aria-label="HTML display mode"><button aria-pressed={mode === 'preview'} onClick={() => setMode('preview')} type="button">Preview</button><button aria-pressed={mode === 'source'} onClick={() => setMode('source')} type="button">Source</button></div></div>
    {mode === 'source' ? <SourceView content={content}/> : !ready ? <PreparingView content={content}/> : <HtmlPreviewFrame content={content} snapshot={currentSnapshot} streaming={!staticAllowed}/>}
  </div>;
}
