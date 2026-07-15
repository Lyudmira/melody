import { afterEach, describe, expect, it, vi } from 'vitest';

import { getHtmlGatewayConfig } from './config';

describe('getHtmlGatewayConfig', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('normalizes gateway roots and pins the configured model', () => {
    vi.stubEnv('GOOGLE_GEMINI_BASE_URL', 'https://api.muskapi.cc/v1/');
    vi.stubEnv('GEMINI_API_KEY', 'secret');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3-flash-preview');

    expect(getHtmlGatewayConfig()).toEqual({
      apiKey: 'secret',
      baseURL: 'https://api.muskapi.cc/v1',
      model: 'gemini-3-flash-preview',
    });
  });

  it('rejects missing HTML gateway credentials', () => {
    vi.stubEnv('GOOGLE_GEMINI_BASE_URL', 'https://api.muskapi.cc');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3-flash-preview');
    expect(() => getHtmlGatewayConfig()).toThrow();
  });
});
