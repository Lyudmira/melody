import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { configuredModelCatalog, publicModelCard, requireCatalogModel, SERVER_MODEL_CATALOG } from './model-catalog';

describe('server model catalog', () => {
  it('publishes the initial display mapping with all stage capabilities', () => {
    expect(SERVER_MODEL_CATALOG.map(publicModelCard)).toEqual([
      { capabilities: ['source', 'html', 'direct'], id: 'gpt-5.5', name: 'GPT-5.5' },
      { capabilities: ['source', 'html', 'direct'], id: 'gpt-5.6-low', name: 'GPT-5.6 Sol Min' },
      { capabilities: ['source', 'html', 'direct'], id: 'gpt-5.6-medium', name: 'GPT-5.6 Sol' },
      { capabilities: ['source', 'html', 'direct'], id: 'gpt-5.6-xhigh', name: 'GPT-5.6 Sol Max' },
      { capabilities: ['source', 'html', 'direct'], id: 'gemini-3.5-flash-extra-low', name: 'Gemini 3.5 Flash' },
    ]);
  });

  it('derives providers server-side and filters by provider allowlists', () => {
    expect(requireCatalogModel('gpt-5.6-medium', 'direct').provider).toBe('chat');
    expect(requireCatalogModel('gemini-3.5-flash-extra-low', 'source').provider).toBe('gemini');
    expect(configuredModelCatalog({ chat: ['gpt-5.5'], gemini: [] }).map(({ id }) => id)).toEqual(['gpt-5.5']);
    expect(() => requireCatalogModel('unknown', 'html')).toThrow('Unsupported html model');
  });
});
