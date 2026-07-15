import SourceView from './SourceView';

export default function PreparingView({ content }: { content: string }) {
  return <div className="htmlPreviewPreparing" aria-live="polite"><div>Waiting for completed styles or body structure</div><SourceView content={content} preparing/></div>;
}
