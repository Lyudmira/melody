'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import HtmlPreview from './HtmlPreview';
import { extractHtmlEnvelope } from './source/extractHtmlEnvelope';
import type { GenerationStatus } from './types';

const HtmlPreparingMessage = ({ status }: { status: GenerationStatus }) => <div className="htmlPreview">
  <div className="htmlPreviewToolbar"><span>{status === 'error' ? 'HTML generation failed' : status === 'aborted' ? 'HTML generation stopped' : 'Preparing HTML'}</span></div>
  <div className="htmlPreviewFallback" aria-live="polite">{status === 'error' ? 'The HTML model did not produce a preview.' : status === 'aborted' ? 'Generation stopped before an HTML preview was available.' : 'Generating the source content for the HTML model…'}</div>
</div>;

export default function HtmlDocumentMessage({ content, status }: { content: string; status: GenerationStatus }) {
  const envelope = extractHtmlEnvelope(content);
  if (!envelope.detected) {
    if (status !== 'completed') return <HtmlPreparingMessage status={status}/>;
    return <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>;
  }
  return <HtmlPreview content={envelope.html} status={status}/>;
}
