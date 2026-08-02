import { describe, expect, it } from 'vitest';
import { appendLearnerProfilePrompt, buildLearnerProfilePrompt } from './learner-profile';

describe('learner profile prompt', () => {
  it('returns no prompt for an empty profile', () => {
    expect(buildLearnerProfilePrompt({ fluentLanguages: [], learningGoal: '', learningInterests: [], learningLanguages: [], primaryLanguage: '' })).toBe('');
  });

  it('keeps the removed learner-profile prompt empty until a safe replacement is designed', () => {
    const prompt = buildLearnerProfilePrompt({
      fluentLanguages: ['English', '简体中文'],
      learningGoal: 'Understand modern European history',
      learningInterests: ['History', 'Languages'],
      learningLanguages: ['Français'],
      primaryLanguage: 'English',
    });
    expect(prompt).toBe('');
    expect(appendLearnerProfilePrompt('Base prompt', prompt)).toBe('Base prompt');
  });
});
