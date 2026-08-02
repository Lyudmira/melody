import { describe, expect, it } from 'vitest';

import { defaultSettings, hydrateSettings } from './db';

describe('settings hydration', () => {
  it('defaults new settings to the experimental Gemini stage models', () => {
    expect(defaultSettings()).toMatchObject({
      experimentalModelMode: false,
      htmlModel: 'gemini-3.5-flash-extra-low',
      sourceModel: 'gemini-3.5-flash-extra-low',
    });
  });

  it('maps legacy quality settings only when sourceModel is absent', () => {
    const base = defaultSettings();
    expect(hydrateSettings({ ...base, betterAnswer: true, sourceModel: undefined }).sourceModel).toBe('gpt-5.5');
    expect(hydrateSettings({ ...base, veryComplexAnswer: true, sourceModel: undefined }).sourceModel).toBe('gpt-5.6-xhigh');
    expect(hydrateSettings({ ...base, betterAnswer: true, sourceModel: 'gpt-5.6-medium' }).sourceModel).toBe('gpt-5.6-medium');
  });
});
