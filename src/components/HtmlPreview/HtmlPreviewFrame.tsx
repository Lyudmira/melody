'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { DEFAULT_HEIGHT, DEFAULT_SANDBOX, MAX_INLINE_HTML_LENGTH, MIN_HEIGHT } from './constants';
import { FRAME_ERROR, FRAME_HEIGHT, FRAME_READY, FRAME_UPDATE, type ParentUpdateMessage } from './protocol/messages';
import { parseFrameMessage } from './protocol/validateMessage';
import { buildShellDocument } from './source/buildShellDocument';
import { buildStaticDocument } from './source/buildStaticDocument';
import type { PreviewSnapshot } from './types';

export default function HtmlPreviewFrame({ content, snapshot, streaming }: { content: string; snapshot?: PreviewSnapshot; streaming: boolean }) {
  const id = useId();
  const frameId = useMemo(() => `melody-preview-${id.replace(/:/g, '')}`, [id]);
  const [nonce, setNonce] = useState('');
  const identity = useMemo(() => ({ frameId, nonce }), [frameId, nonce]);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const sequence = useRef(0);
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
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
  const source = useMemo(() => !nonce || tooLarge ? '' : streaming ? buildShellDocument({ ...identity, darkMode }) : buildStaticDocument({ ...identity, content, darkMode }), [content, darkMode, identity, nonce, streaming, tooLarge]);

  useEffect(() => { setReady(false); setRuntimeError(''); sequence.current = 0; }, [source]);
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const message = parseFrameMessage(event.data, identity);
      if (!message) return;
      if (message.type === FRAME_READY) setReady(true);
      if (message.type === FRAME_ERROR) setRuntimeError(message.message);
      if (message.type === FRAME_HEIGHT) {
        const measured = Math.max(message.height, MIN_HEIGHT);
        setHeight((current) => streaming ? Math.max(current, measured) : measured);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [identity, streaming]);
  useEffect(() => {
    if (!streaming || !ready || !snapshot) return;
    const message: ParentUpdateMessage = { type: FRAME_UPDATE, ...identity, sequence: ++sequence.current, payload: snapshot };
    frameRef.current?.contentWindow?.postMessage(message, '*');
  }, [identity, ready, snapshot, streaming]);

  if (!nonce) return <div className="htmlPreviewFallback">Preparing preview…</div>;
  if (tooLarge) return <div className="htmlPreviewFallback">HTML document is too large to preview inline.</div>;
  if (runtimeError) return <div className="htmlPreviewFallback">Preview runtime failed: {runtimeError}</div>;
  return <iframe className="htmlPreviewIframe" key={streaming ? 'shell' : 'static'} ref={frameRef} referrerPolicy="no-referrer" sandbox={DEFAULT_SANDBOX} srcDoc={source} style={{ height }} title="Generated HTML preview"/>;
}
