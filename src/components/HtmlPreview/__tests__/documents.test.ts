import { describe, expect, it } from 'vitest';
import { buildShellDocument } from '../source/buildShellDocument';
import { buildStaticDocument } from '../source/buildStaticDocument';

describe('preview documents', () => {
  it('builds an isolated shell with generated runtime', () => { const output = buildShellDocument({ frameId: 'f', nonce: 'n' }); expect(output).toContain('about:blank'); expect(output).toContain('Idiomorph'); expect(output).toContain('melody-html-preview:update'); });
  it('injects dark adaptation while excluding visual media', () => { const output = buildShellDocument({ darkMode: true, frameId: 'f', nonce: 'n' }); expect(output).toContain('filter:invert(.9) hue-rotate(180deg)'); expect(output).toContain('img,picture,video,canvas{filter:invert(1) hue-rotate(180deg)}'); });
  it('rewrites unsafe polyfill.io scripts to the Cloudflare mirror', () => { const output = buildStaticDocument({ content: '<html><head><script src="https://polyfill.io/v3/polyfill.min.js?features=es6"></script></head><body></body></html>', frameId: 'f', nonce: 'n' }); expect(output).not.toContain('https://polyfill.io'); expect(output).toContain('https://cdnjs.cloudflare.com/polyfill/v3/polyfill.min.js?features=es6'); });
  it('injects static bridge before user scripts and replaces user base', () => { const output = buildStaticDocument({ content: '<!doctype html><html><head><base href="https://bad"><script>window.x=1</script></head><body>x</body></html>', frameId: 'f', nonce: 'n' }); expect(output.match(/<base/g)).toHaveLength(1); expect(output.indexOf('localStorage')).toBeLessThan(output.indexOf('window.x=1')); expect(output).toContain('<!doctype html>'); });
});
