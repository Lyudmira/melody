import type { HtmlEnvelope } from '../types';

const documentPattern = /<!doctype\s+html\b|<html\b/i;
const fencedPattern = /```(?:html|htm)[ \t]*\r?\n/ig;

export const extractHtmlEnvelope = (content: string): HtmlEnvelope => {
  const withoutBom = content.replace(/^\uFEFF/, '');
  const leadingWhitespace = withoutBom.match(/^\s*/)?.[0] || '';
  const candidate = withoutBom.slice(leadingWhitespace.length);
  const directDocument = candidate.match(documentPattern);
  if (directDocument?.index === 0) return { detected: true, html: candidate, kind: 'direct' };

  for (const openingFence of candidate.matchAll(fencedPattern)) {
    const start = (openingFence.index ?? 0) + openingFence[0].length;
    let html = candidate.slice(start);
    const closingFence = html.match(/\r?\n```[ \t]*(?:\r?\n|$)/);
    if (closingFence?.index !== undefined) html = html.slice(0, closingFence.index);
    const document = html.match(documentPattern);
    if (document?.index !== undefined) return { detected: true, html: html.slice(document.index), kind: 'fenced' };
  }

  if (directDocument?.index !== undefined) return { detected: true, html: candidate.slice(directDocument.index), kind: 'direct' };
  return { detected: false, html: content, kind: null };
};

export const isHtmlDocumentClosed = (content: string) => /<\/html\s*>/i.test(content.slice(-2048));
export const isPreviewReady = (content: string) => /<\/style\s*>|<\/head\s*>|<body(?:\s|>)/i.test(content);
