/** @vitest-environment node */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('PWA API caching', () => {
  it('uses NetworkOnly for versioned and auth APIs before defaults', () => {
    const config = readFileSync(resolve(process.cwd(), 'next.config.mjs'), 'utf8');
    expect(config).toContain("url.pathname.startsWith('/api/v1/') || url.pathname.startsWith('/api/auth/')");
    expect(config).toContain("handler: 'NetworkOnly'");
    expect(config.indexOf("handler: 'NetworkOnly'")).toBeLessThan(config.indexOf('...defaultRuntimeCaching'));
  });
});
