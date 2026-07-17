import type { HtmlEnvelope } from '../types';

const directPattern = /^(?:<!doctype\s+html\b|<html\b)/i;
const fencedPattern = /^```(?:html|htm)[ \t]*\r?\n/i;

export const extractHtmlEnvelope = (content: string): HtmlEnvelope => {
  const withoutBom = content.replace(/^\uFEFF/, '');
  const leadingWhitespace = withoutBom.match(/^\s*/)?.[0] || '';
  const candidate = withoutBom.slice(leadingWhitespace.length);
  if (directPattern.test(candidate)) return { detected: true, html: candidate, kind: 'direct' };

  const firstFenceIndex = candidate.slice(0, 1024).indexOf('```');
  if (firstFenceIndex < 0) return { detected: false, html: content, kind: null };
  const fencedCandidate = candidate.slice(firstFenceIndex);
  const openingFence = fencedCandidate.match(fencedPattern);
  if (!openingFence) return { detected: false, html: content, kind: null };
  let html = fencedCandidate.slice(openingFence[0].length);
  const closingFence = html.match(/\r?\n```[ \t]*$/);
  if (closingFence?.index !== undefined) html = html.slice(0, closingFence.index);
  return { detected: true, html, kind: 'fenced' };
};

export const isHtmlDocumentClosed = (content: string) => /<\/html\s*>/i.test(content.slice(-2048));
export const isPreviewReady = (content: string) => /<\/style\s*>|<\/head\s*>|<body(?:\s|>)/i.test(content);
