import { describe, expect, it } from 'vitest';
import { adminPromptPatchRequestSchema, defaultSettingsValue, hydrateSettingsValue, publicSettingsPatchSchema, settingsPatchRequestSchema } from './workspace-contract';

describe('workspace contracts', () => {
  it('rejects prompt fields from public settings mutations', () => {
    expect(publicSettingsPatchSchema.safeParse({ directHtmlSystemPrompt: 'unsafe' }).success).toBe(false);
    expect(settingsPatchRequestSchema.safeParse({ settings: { htmlSystemPrompt: 'unsafe' }, version: 0 }).success).toBe(false);
  });
  it('accepts the maximum-effort answer setting', () => {
    expect(publicSettingsPatchSchema.parse({ veryComplexAnswer: true })).toEqual({ veryComplexAnswer: true });
  });

  it('hydrates experimental model defaults from legacy quality settings', () => {
    expect(defaultSettingsValue()).toMatchObject({
      experimentalModelMode: false,
      htmlModel: 'gemini-3.5-flash-extra-low',
      sourceModel: 'gemini-3.5-flash-extra-low',
    });
    expect(hydrateSettingsValue({ betterAnswer: true }).sourceModel).toBe('gpt-5.5');
    expect(hydrateSettingsValue({ veryComplexAnswer: true }).sourceModel).toBe('gpt-5.6-xhigh');
    expect(hydrateSettingsValue({ betterAnswer: true, sourceModel: 'gpt-5.6-medium' }).sourceModel).toBe('gpt-5.6-medium');
  });
  it('accepts experimental model choices through public settings mutations', () => {
    expect(publicSettingsPatchSchema.parse({ experimentalModelMode: true, htmlModel: 'gpt-5.5', sourceModel: 'gpt-5.6-medium' })).toEqual({
      experimentalModelMode: true,
      htmlModel: 'gpt-5.5',
      sourceModel: 'gpt-5.6-medium',
    });
  });
  it('accepts prompts only through the admin contract', () => {
    expect(adminPromptPatchRequestSchema.parse({ prompts: { sourceSystemPrompt: 'admin' }, version: 0 }).prompts.sourceSystemPrompt).toBe('admin');
  });
});
