'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { DEFAULT_HEIGHT, DEFAULT_SANDBOX, MAX_INLINE_HTML_LENGTH, MIN_HEIGHT } from './constants';
import { FRAME_ERROR, FRAME_HEIGHT, FRAME_READY, FRAME_SCROLL, FRAME_UPDATE, FRAME_VISIBLE, FRAME_WORD_CLICK, FRAME_WORD_HOVER, FRAME_WORD_LEAVE, type ParentUpdateMessage, type WordRect } from './protocol/messages';
import { parseFrameMessage } from './protocol/validateMessage';
import { buildShellDocument } from './source/buildShellDocument';
import { buildStaticDocument } from './source/buildStaticDocument';
import type { PreviewSnapshot } from './types';

export interface WordLookupEvent { context: string; rect: WordRect; word: string; }

export default function HtmlPreviewFrame({ content, onWordClick, onWordHover, onWordLeave, snapshot, streaming }: { content: string; onWordClick?: (event: WordLookupEvent) => void; onWordHover?: (event: WordLookupEvent) => void; onWordLeave?: () => void; snapshot?: PreviewSnapshot; streaming: boolean }) {
  const id = useId();
  const frameId = useMemo(() => `melody-preview-${id.replace(/:/g, '')}`, [id]);
  const [nonce, setNonce] = useState('');
  const identity = useMemo(() => ({ frameId, nonce }), [frameId, nonce]);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const staticFrameRef = useRef<HTMLIFrameElement>(null);
  const sequence = useRef(0);
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [staticHeight, setStaticHeight] = useState(DEFAULT_HEIGHT);
  const [staticVisible, setStaticVisible] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [ready, setReady] = useState(false);
  const [runtimeError, setRuntimeError] = useState('');
  const tooLarge = content.length > MAX_INLINE_HTML_LENGTH;
  useEffect(() => setNonce(crypto.randomUUID()), []);
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setDarkMode(root.classList.contains('dark'));
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributeFilter: ['class'], attributes: true });
    return () => observer.disconnect();
  }, []);
  const shellSource = useMemo(() => !nonce || tooLarge ? '' : buildShellDocument({ ...identity, darkMode }), [darkMode, identity, nonce, tooLarge]);
  const staticSource = useMemo(() => !nonce || tooLarge || streaming ? '' : buildStaticDocument({ ...identity, content, darkMode }), [content, darkMode, identity, nonce, streaming, tooLarge]);

  useEffect(() => { setReady(false); setRuntimeError(''); sequence.current = 0; }, [shellSource]);
  useEffect(() => { if (staticSource) { setStaticHeight(height); setStaticVisible(false); } }, [height, staticSource]);
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const fromStreaming = event.source === frameRef.current?.contentWindow;
      const fromStatic = event.source === staticFrameRef.current?.contentWindow;
      if (!fromStreaming && !fromStatic) return;
      const message = parseFrameMessage(event.data, identity);
      if (!message) return;
      if (message.type === FRAME_READY && fromStreaming) setReady(true);
      if (message.type === FRAME_VISIBLE && fromStatic) setStaticVisible(true);
      if (message.type === FRAME_SCROLL) {
        const activeFrame = fromStatic ? staticFrameRef.current : frameRef.current;
        const scrollContainer = activeFrame?.closest('.messages') as HTMLElement | null;
        if (scrollContainer) scrollContainer.scrollTop += message.deltaY; else window.scrollBy(0, message.deltaY);
      }
      if (message.type === FRAME_ERROR && fromStreaming) setRuntimeError(message.message);
      if (message.type === FRAME_HEIGHT) {
        const measured = Math.max(message.height, MIN_HEIGHT);
        if (fromStatic) setStaticHeight(measured); else setHeight(measured);
      }
      if (message.type === FRAME_WORD_HOVER) onWordHover?.(offsetRect(message, fromStatic));
      if (message.type === FRAME_WORD_LEAVE) onWordLeave?.();
      if (message.type === FRAME_WORD_CLICK) onWordClick?.(offsetRect(message, fromStatic));
    };
    const offsetRect = (message: { context: string; rect: WordRect; word: string }, fromStatic: boolean): WordLookupEvent => {
      const activeFrame = fromStatic ? staticFrameRef.current : frameRef.current;
      const frameBounds = activeFrame?.getBoundingClientRect();
      const rect = frameBounds ? { height: message.rect.height, width: message.rect.width, x: message.rect.x + frameBounds.x, y: message.rect.y + frameBounds.y } : message.rect;
      return { context: message.context, rect, word: message.word };
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [identity, onWordClick, onWordHover, onWordLeave]);
  useEffect(() => {
    if (!streaming || !ready || !snapshot) return;
    const message: ParentUpdateMessage = { type: FRAME_UPDATE, ...identity, sequence: ++sequence.current, payload: snapshot };
    frameRef.current?.contentWindow?.postMessage(message, '*');
  }, [identity, ready, snapshot, streaming]);

  if (!nonce) return <div className="htmlPreviewFallback">Preparing preview…</div>;
  if (tooLarge) return <div className="htmlPreviewFallback">HTML document is too large to preview inline.</div>;
  if (runtimeError) return <div className="htmlPreviewFallback">Preview runtime failed: {runtimeError}</div>;
  return <div style={{ height: staticVisible ? staticHeight : height, position: 'relative' }}>
    <iframe aria-hidden={staticVisible} className="htmlPreviewIframe" data-preview-frame="streaming" ref={frameRef} referrerPolicy="no-referrer" sandbox={DEFAULT_SANDBOX} srcDoc={shellSource} style={{ height, left: 0, opacity: 1, position: 'absolute', top: 0, zIndex: 1 }} title={staticVisible ? 'Generated HTML preview placeholder' : 'Generated HTML preview'}/>
    {!!staticSource&&<iframe className="htmlPreviewIframe" data-preview-frame="static" ref={staticFrameRef} referrerPolicy="no-referrer" sandbox={DEFAULT_SANDBOX} srcDoc={staticSource} style={{ height: staticHeight, left: 0, opacity: staticVisible ? 1 : 0, pointerEvents: staticVisible ? 'auto' : 'none', position: 'absolute', top: 0, zIndex: 2 }} title={staticVisible ? 'Generated HTML preview' : 'Generated HTML preview loading'}/>}
  </div>;
}
