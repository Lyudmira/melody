import { describe, expect, it } from 'vitest';
import { appendLearnerProfilePrompt, buildLearnerProfilePrompt } from './learner-profile';

describe('learner profile prompt', () => {
  it('returns no prompt for an empty profile', () => {
    expect(buildLearnerProfilePrompt({ fluentLanguages: [], learningGoal: '', learningInterests: [], learningLanguages: [], primaryLanguage: '' })).toBe('');
  });

  it('preserves the selected learning and language preferences', () => {
    const prompt = buildLearnerProfilePrompt({
      fluentLanguages: ['English', '简体中文'],
      learningGoal: 'Understand modern European history',
      learningInterests: ['History', 'Languages'],
      learningLanguages: ['Français'],
      primaryLanguage: 'English',
    });
    expect(prompt).toContain('Preferred response language: English.');
    expect(prompt).toContain('Languages the learner is proficient in: English, 简体中文.');
    expect(prompt).toContain('Languages the learner wants to learn: Français.');
    expect(prompt).toContain('Learning interests: History, Languages.');
    expect(prompt).toContain('What the learner wants to become or learn: Understand modern European history.');
    expect(appendLearnerProfilePrompt('Base prompt', prompt)).toBe(`Base prompt

${prompt}`);
  });
});
