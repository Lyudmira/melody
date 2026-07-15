import TurndownService from 'turndown';
import { extractHtmlEnvelope } from '@/components/HtmlPreview/source/extractHtmlEnvelope';

const invisibleSelector = 'script,style,noscript,template,head,svg[aria-hidden="true"],[hidden],[aria-hidden="true"]';

export const visibleHtmlToMarkdown = (content: string) => {
  const envelope = extractHtmlEnvelope(content);
  const html = envelope.detected ? envelope.html : content;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll(invisibleSelector).forEach((node) => node.remove());
  const service = new TurndownService({ bulletListMarker: '-', codeBlockStyle: 'fenced', headingStyle: 'atx' });
  service.addRule('visiblePre', { filter: 'pre', replacement: (_content, node) => { const code = node.textContent || ''; return `\n\n\`\`\`\n${code.replace(/\n$/, '')}\n\`\`\`\n\n`; } });
  return service.turndown(doc.body).replace(/\n{3,}/g, '\n\n').trim();
};
