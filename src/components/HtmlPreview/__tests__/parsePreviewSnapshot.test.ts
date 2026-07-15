import { describe, expect, it } from 'vitest';
import { hasDangerousTail, parsePreviewSnapshot } from '../source/parsePreviewSnapshot';

describe('parsePreviewSnapshot', () => {
  it('separates styles and removes executable streaming markup', () => {
    const result = parsePreviewSnapshot('<html><head><style>.x{color:red}</style></head><body><div class="x" onclick="bad()"><script>bad()</script><a href="javascript:bad()">x</a><iframe srcdoc="x"></iframe></div></body></html>');
    expect(result.styleContent).toContain('.x{color:red}');
    expect(result.bodyHtml).toContain('class="x"');
    expect(result.bodyHtml).not.toMatch(/script|onclick|javascript:|iframe|srcdoc/i);
  });
  it('detects unsafe incomplete tails', () => { expect(hasDangerousTail('<div class="x')).toBe(true); expect(hasDangerousTail('<div>x</div>')).toBe(false); });
});
