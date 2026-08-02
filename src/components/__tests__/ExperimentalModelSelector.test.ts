import { describe, expect, it } from 'vitest';
import { FALLBACK_MODEL_CATALOG, modelLabel, modelsForStage, normalizeModelCatalog, resolveModelId } from '../ExperimentalModelSelector';

const models = [
  { id: 'writer', label: 'Writer', stages: ['source'] as const },
  { id: 'renderer', label: 'Renderer', stages: ['direct', 'html'] as const },
];

describe('experimental model selector helpers', () => {
  it('filters catalog entries independently by generation stage', () => {
    expect(modelsForStage(models, 'source').map(modelLabel)).toEqual(['Writer']);
    expect(modelsForStage(models, 'html').map(modelLabel)).toEqual(['Renderer']);
  });

  it('normalizes the temporary name and capabilities aliases', () => {
    expect(normalizeModelCatalog([{ capabilities: ['source'], id: 'legacy', name: 'Legacy' }])).toEqual([
      expect.objectContaining({ id: 'legacy', label: 'Legacy', stages: ['source'] }),
    ]);
  });

  it('keeps a valid selection and falls back within the requested stage', () => {
    expect(resolveModelId(models, 'source', 'writer', 'missing')).toBe('writer');
    expect(resolveModelId(models, 'html', 'missing', 'renderer')).toBe('renderer');
    expect(resolveModelId(FALLBACK_MODEL_CATALOG, 'direct', undefined, 'missing')).toBe('gemini-3.5-flash-extra-low');
  });
});
