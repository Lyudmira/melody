import type { MelodySettings } from '@/types';

export const buildLearnerProfilePrompt = (settings: Pick<MelodySettings, 'fluentLanguages' | 'learningGoal' | 'learningInterests' | 'learningLanguages' | 'primaryLanguage'>) => {
  const interests = settings.learningInterests?.filter(Boolean) || [];
  const fluent = settings.fluentLanguages?.filter(Boolean) || [];
  const learning = settings.learningLanguages?.filter(Boolean) || [];
  const goal = settings.learningGoal?.trim() || '';
  const primary = settings.primaryLanguage?.trim() || '';
  if (!interests.length && !fluent.length && !learning.length && !goal && !primary) return '';

  const lines = [
    'Use the following learner profile across the conversation. Adapt the language, vocabulary, examples, and explanations to it without repeatedly mentioning the profile.',
    primary ? `Preferred response language: ${primary}.` : '',
    fluent.length ? `Languages the learner is proficient in: ${fluent.join(', ')}.` : '',
    learning.length ? `Languages the learner wants to learn: ${learning.join(', ')}. When useful, support learning these languages without sacrificing the requested subject matter.` : '',
    interests.length ? `Learning interests: ${interests.join(', ')}.` : '',
    goal ? `What the learner wants to become or learn: ${goal}.` : '',
  ].filter(Boolean);
  return lines.join('\n');
};

export const appendLearnerProfilePrompt = (basePrompt: string, profilePrompt: string) => profilePrompt ? `${basePrompt}\n\n${profilePrompt}` : basePrompt;
