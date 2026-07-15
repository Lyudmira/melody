'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import HtmlPreview from './HtmlPreview';
import { extractHtmlEnvelope } from './source/extractHtmlEnvelope';
import type { GenerationStatus } from './types';

export default function HtmlDocumentMessage({ content, status }: { content: string; status: GenerationStatus }) {
  const envelope = extractHtmlEnvelope(content);
  if (!envelope.detected) return <ReactMarkdown remarkPlugins={[remarkGfm]}>{content || (status === 'streaming' ? '…' : '')}</ReactMarkdown>;
  return <HtmlPreview content={envelope.html} status={status}/>;
}
