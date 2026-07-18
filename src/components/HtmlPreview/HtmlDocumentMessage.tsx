'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import HtmlPreview from './HtmlPreview';
import { extractHtmlEnvelope } from './source/extractHtmlEnvelope';
import type { WordLookupEvent } from './HtmlPreviewFrame';
import type { GenerationStatus } from './types';

const HtmlPreparingMessage = ({ status }: { status: GenerationStatus }) => <div className="htmlPreviewPreparingMessage" aria-live="polite">{status === 'error' ? 'The HTML model did not produce a preview.' : status === 'aborted' ? 'Generation stopped before an HTML preview was available.' : 'Preparing the full answer…'}</div>;

export default function HtmlDocumentMessage({ content, onWordClick, onWordHover, onWordLeave, preamble, status }: { content: string; onWordClick?: (event: WordLookupEvent) => void; onWordHover?: (event: WordLookupEvent) => void; onWordLeave?: () => void; preamble?: string; status: GenerationStatus }) {
  const envelope = extractHtmlEnvelope(content);
  return <div className="htmlResponse">
    {preamble && <div className="htmlPreamble"><ReactMarkdown remarkPlugins={[remarkGfm]}>{preamble}</ReactMarkdown></div>}
    {!envelope.detected ? (status !== 'completed' ? <HtmlPreparingMessage status={status}/> : <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>) : <HtmlPreview content={envelope.html} onWordClick={onWordClick} onWordHover={onWordHover} onWordLeave={onWordLeave} status={status}/>}
  </div>;
}
