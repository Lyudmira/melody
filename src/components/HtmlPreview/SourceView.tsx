'use client';

import { useEffect, useRef } from 'react';

export default function SourceView({ content, preparing = false }: { content: string; preparing?: boolean }) {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => { if (preparing && ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [content, preparing]);
  return <pre className="htmlPreviewSource" ref={ref}><code>{content}</code></pre>;
}
