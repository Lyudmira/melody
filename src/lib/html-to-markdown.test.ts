import { describe, expect, it } from 'vitest';
import { visibleHtmlToMarkdown } from './html-to-markdown';

describe('visibleHtmlToMarkdown', () => {
  it('preserves visible semantic structure and removes invisible implementation content', () => {
    const html = '<html><head><style>.x{color:red}</style></head><body><h1>Title</h1><p>Text <a href="https://example.com">link</a></p><ul><li>Item</li></ul><pre><code>const x = 1;</code></pre><script>secret()</script><div hidden>Hidden</div></body></html>';
    const markdown = visibleHtmlToMarkdown(html);
    expect(markdown).toContain('# Title'); expect(markdown).toContain('[link](https://example.com)'); expect(markdown).toMatch(/-\s+Item/); expect(markdown).toContain('```'); expect(markdown).not.toContain('secret'); expect(markdown).not.toContain('Hidden'); expect(markdown).not.toContain('.x');
  });
});
