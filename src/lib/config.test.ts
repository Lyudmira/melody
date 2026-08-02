import { afterEach, describe, expect, it, vi } from 'vitest';

import { getGeminiSourceGatewayConfig, getHtmlGatewayConfig, getPreambleGatewayConfig } from './config';

describe('getHtmlGatewayConfig', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('normalizes gateway roots and pins the configured model', () => {
    vi.stubEnv('GOOGLE_GEMINI_BASE_URL', 'https://gateway.example.com/v1/');
    vi.stubEnv('GEMINI_API_KEY', 'secret');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash-extra-low');

    expect(getHtmlGatewayConfig()).toEqual({
      apiKey: 'secret',
      baseURL: 'https://gateway.example.com/v1',
      model: 'gemini-3.5-flash-extra-low',
    });
  });

  it('uses the configured Gemini model for default formal answers', () => {
    vi.stubEnv('GOOGLE_GEMINI_BASE_URL', 'https://gateway.example.com');
    vi.stubEnv('GEMINI_API_KEY', 'secret');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash-extra-low');
    expect(getGeminiSourceGatewayConfig()).toEqual({ apiKey: 'secret', baseURL: 'https://gateway.example.com/v1', model: 'gemini-3.5-flash-extra-low' });
  });

  it('reuses the MuskAPI credential for the fixed mini model', () => {
    vi.stubEnv('GOOGLE_GEMINI_BASE_URL', 'https://gateway.example.com');
    vi.stubEnv('GEMINI_API_KEY', 'secret');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash-extra-low');
    expect(getPreambleGatewayConfig()).toEqual({ apiKey: 'secret', baseURL: 'https://gateway.example.com/v1', model: 'gpt-5.4-mini' });
  });

  it('rejects missing HTML gateway credentials', () => {
    vi.stubEnv('GOOGLE_GEMINI_BASE_URL', 'https://gateway.example.com');
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash-extra-low');
    expect(() => getHtmlGatewayConfig()).toThrow();
  });
});
