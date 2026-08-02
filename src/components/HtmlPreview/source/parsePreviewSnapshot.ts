import type { PreviewSnapshot } from '../types';
import { cleanGeneratedHtml } from './cleanGeneratedHtml';
import { normalizeGeneratedHtml } from './normalizeGeneratedHtml';
import { sanitizeStreamingDocument } from './sanitizeStreamingDocument';

export const hasDangerousTail = (content: string) => {
  const lastOpen = content.lastIndexOf('<');
  const lastClose = content.lastIndexOf('>');
  if (lastOpen > lastClose) return true;
  if (content.lastIndexOf('<!--') > content.lastIndexOf('-->')) return true;
  const lower = content.toLowerCase();
  if (lower.lastIndexOf('<script') > lower.lastIndexOf('</script>')) return true;
  return false;
};

export const parsePreviewSnapshot = (content: string): PreviewSnapshot => {
  const doc = new DOMParser().parseFromString(normalizeGeneratedHtml(cleanGeneratedHtml(content)), 'text/html');
  const styleContent = Array.from(doc.querySelectorAll('style')).map((node) => node.textContent || '').join('\n');
  const body = doc.body.cloneNode(true) as HTMLBodyElement;
  body.querySelectorAll('style').forEach((node) => node.remove());
  sanitizeStreamingDocument(body);
  return { bodyHtml: body.innerHTML, sourceLength: content.length, styleContent };
};
