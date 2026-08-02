import { describe, expect, it } from 'vitest';
import { adminPromptPatchRequestSchema, publicSettingsPatchSchema, settingsPatchRequestSchema } from './workspace-contract';

describe('workspace contracts', () => {
  it('rejects prompt fields from public settings mutations', () => {
    expect(publicSettingsPatchSchema.safeParse({ directHtmlSystemPrompt: 'unsafe' }).success).toBe(false);
    expect(settingsPatchRequestSchema.safeParse({ settings: { htmlSystemPrompt: 'unsafe' }, version: 0 }).success).toBe(false);
  });
  it('accepts the maximum-effort answer setting', () => {
    expect(publicSettingsPatchSchema.parse({ veryComplexAnswer: true })).toEqual({ veryComplexAnswer: true });
  });
  it('accepts prompts only through the admin contract', () => {
    expect(adminPromptPatchRequestSchema.parse({ prompts: { sourceSystemPrompt: 'admin' }, version: 0 }).prompts.sourceSystemPrompt).toBe('admin');
  });
});
