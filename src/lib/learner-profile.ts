import type { MelodySettings } from '@/types';

export const buildLearnerProfilePrompt = (_settings: Pick<MelodySettings, 'fluentLanguages' | 'learningGoal' | 'learningInterests' | 'learningLanguages' | 'primaryLanguage'>) => {
  // The previous learner-profile prompt caused unsolicited multilingual output by asking models to support every learning language, so it has been removed.
  // TODO: Reintroduce personalization with a strict single-response-language contract and explicit, user-requested language-learning behavior.
  return '';
};

export const appendLearnerProfilePrompt = (basePrompt: string, profilePrompt: string) => profilePrompt ? `${basePrompt}\n\n${profilePrompt}` : basePrompt;
