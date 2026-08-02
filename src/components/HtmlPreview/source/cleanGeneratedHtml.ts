import { extractHtmlEnvelope } from './extractHtmlEnvelope';

const invisibleSelector = 'script,style,noscript,template,head,svg[aria-hidden="true"],[hidden],[aria-hidden="true"]';
const blockSelector = 'p,li,small,address,footer';
const sentenceEnd = /[.!?。！？]/;

const visibleText = (root: ParentNode) => {
  const clone = root.cloneNode(true) as ParentNode;
  clone.querySelectorAll(invisibleSelector).forEach((node) => node.remove());
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
};

const textNodes = (root: Node) => {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) nodes.push(node as Text);
  return nodes;
};

const deleteTextRange = (root: Element, start: number, end: number) => {
  const nodes = textNodes(root);
  let offset = 0;
  for (const node of nodes) {
    const nodeStart = offset;
    const nodeEnd = nodeStart + node.data.length;
    offset = nodeEnd;
    const overlapStart = Math.max(start, nodeStart);
    const overlapEnd = Math.min(end, nodeEnd);
    if (overlapStart >= overlapEnd) continue;
    const localStart = overlapStart - nodeStart;
    const localEnd = overlapEnd - nodeStart;
    node.data = node.data.slice(0, localStart) + node.data.slice(localEnd);
  }
};

const removeTrailingCopyright = (doc: Document) => {
  const bodyText = visibleText(doc.body);
  const copyright = bodyText.lastIndexOf('©');
  if (copyright < 0 || copyright < bodyText.length - 50) return;

  const node = Array.from(textNodes(doc.body)).reverse().find((item) => item.data.includes('©'));
  if (!node) return;
  const parent = node.parentElement;
  const block = parent?.closest(blockSelector) || parent;
  if (!block) return;
  const blockText = visibleText(block);
  if (blockText.length <= 50) { block.remove(); return; }

  const raw = block.textContent || '';
  const marker = raw.lastIndexOf('©');
  if (marker < 0) return;
  let start = marker;
  while (start > 0 && !sentenceEnd.test(raw[start - 1])) start -= 1;
  while (start < marker && /\s/.test(raw[start])) start += 1;
  let end = marker;
  while (end < raw.length && !sentenceEnd.test(raw[end])) end += 1;
  if (end < raw.length) end += 1;
  deleteTextRange(block, start, end);
  if (!visibleText(block)) block.remove();
};

const serialize = (doc: Document, source: string) => `${/^\s*<!doctype\s+html/i.test(source) ? '<!doctype html>' : ''}${doc.documentElement.outerHTML}`;

export const cleanGeneratedHtml = (content: string) => {
  if (typeof DOMParser === 'undefined') return content;
  const envelope = extractHtmlEnvelope(content);
  const html = envelope.detected ? envelope.html : content;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  removeTrailingCopyright(doc);
  const cleaned = serialize(doc, html);
  if (!envelope.detected || envelope.kind === 'direct') return cleaned;
  const index = content.indexOf(envelope.html);
  return index < 0 ? cleaned : content.slice(0, index) + cleaned + content.slice(index + envelope.html.length);
};
