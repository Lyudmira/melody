import { describe, expect, it } from 'vitest';
import { buildShellDocument } from '../source/buildShellDocument';
import { buildStaticDocument } from '../source/buildStaticDocument';

describe('preview documents', () => {
  it('builds an isolated shell with generated runtime', () => { const output = buildShellDocument({ frameId: 'f', nonce: 'n' }); expect(output).toContain('about:blank'); expect(output).toContain('Idiomorph'); expect(output).toContain('melody-html-preview:update'); });
  it('injects static bridge before user scripts and replaces user base', () => { const output = buildStaticDocument({ content: '<!doctype html><html><head><base href="https://bad"><script>window.x=1</script></head><body>x</body></html>', frameId: 'f', nonce: 'n' }); expect(output.match(/<base/g)).toHaveLength(1); expect(output.indexOf('localStorage')).toBeLessThan(output.indexOf('window.x=1')); expect(output).toContain('<!doctype html>'); });
});
