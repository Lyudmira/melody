'use client';

import { useMemo, useState } from 'react';
import type { MelodySettings } from '@/types';

const INTERESTS = ['History', 'Science', 'Technology', 'Literature', 'Languages', 'Philosophy', 'Art', 'Economics', 'Psychology', 'Mathematics', 'Music', 'Health'];
const LANGUAGES = [
  { english: 'English', native: 'English', locale: 'en-US' },
  { english: 'Simplified Chinese', native: '简体中文', locale: 'zh-CN' },
  { english: 'Traditional Chinese', native: '繁體中文', locale: 'zh-TW' },
  { english: 'Spanish', native: 'Español', locale: 'es-ES' },
  { english: 'French', native: 'Français', locale: 'fr-FR' },
  { english: 'German', native: 'Deutsch', locale: 'de-DE' },
  { english: 'Japanese', native: '日本語', locale: 'ja-JP' },
  { english: 'Korean', native: '한국어', locale: 'ko-KR' },
  { english: 'Portuguese', native: 'Português', locale: 'pt-BR' },
  { english: 'Russian', native: 'Русский', locale: 'ru-RU' },
  { english: 'Arabic', native: 'العربية', locale: 'ar' },
  { english: 'Turkish', native: 'Türkçe', locale: 'tr-TR' },
  { english: 'Vietnamese', native: 'Tiếng Việt', locale: 'vi-VN' },
];

const localeLanguage = (locale: string) => LANGUAGES.find((language) => language.locale === locale) || LANGUAGES[0];
const toggle = (values: string[], value: string) => values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

function LanguageChoice({ language, selected, onClick }: { language: typeof LANGUAGES[number]; selected: boolean; onClick: () => void }) {
  return <button aria-pressed={selected} className={`onboardingChoice ${selected ? 'selected' : ''}`} onClick={onClick} type="button"><strong>{language.native}</strong><small>{language.english}</small></button>;
}

export default function Onboarding({ initial, onComplete }: { initial: MelodySettings; onComplete: (settings: MelodySettings) => Promise<void> }) {
  const detected = useMemo(() => localeLanguage(navigator.language || initial.language), [initial.language]);
  const [step, setStep] = useState<1 | 2>(1);
  const [interests, setInterests] = useState<string[]>(initial.learningInterests || []);
  const [goal, setGoal] = useState(initial.learningGoal || '');
  const [primary, setPrimary] = useState(initial.primaryLanguage || detected.native);
  const [primaryLocale, setPrimaryLocale] = useState(initial.primaryLanguage ? initial.language : detected.locale);
  const [primaryCustom, setPrimaryCustom] = useState('');
  const [fluent, setFluent] = useState<string[]>(initial.fluentLanguages || []);
  const [fluentCustom, setFluentCustom] = useState('');
  const [learning, setLearning] = useState<string[]>(initial.learningLanguages || []);
  const [learningCustom, setLearningCustom] = useState('');
  const [languageStep, setLanguageStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);

  const choosePrimary = (language: typeof LANGUAGES[number]) => { setPrimary(language.native); setPrimaryLocale(language.locale); setPrimaryCustom(''); };
  const customPrimaryLanguage = LANGUAGES.find((language) => language.native.toLocaleLowerCase() === primaryCustom.trim().toLocaleLowerCase() || language.english.toLocaleLowerCase() === primaryCustom.trim().toLocaleLowerCase());
  const confirmPrimary = () => { if (primaryCustom.trim() && customPrimaryLanguage) choosePrimary(customPrimaryLanguage); if (!primaryCustom.trim() || customPrimaryLanguage) setLanguageStep(2); };
  const addCustomLanguage = (values: string[], custom: string) => custom.trim() ? [...values, custom.trim()] : values;
  const complete = async () => {
    const selectedPrimary = primary;
    if (!selectedPrimary) return;
    setSaving(true);
    await onComplete({
      ...initial,
      fluentLanguages: addCustomLanguage(fluent, fluentCustom),
      language: primaryLocale,
      learningGoal: goal.trim(),
      learningInterests: interests,
      learningLanguages: addCustomLanguage(learning, learningCustom),
      onboardingCompleted: true,
      primaryLanguage: selectedPrimary,
      updatedAt: Date.now(),
    });
    setSaving(false);
  };

  return <main className="onboarding"><div className="onboardingBrand"><img alt="" className="publicBrandMark melodyClefImage" src="/icons/melody-bass-clef.png"/><span>Melody</span></div>{step === 1 ? <section className="onboardingPanel onboardingIntroPanel"><p className="onboardingEyebrow">Learning brings you closer every day to the person you want to be.</p><h1>Who do you want to become?</h1><p className="onboardingLead">Choose the fields you want to follow, or describe what you want to learn here.</p><div className="onboardingChoices">{INTERESTS.map((interest) => <button aria-pressed={interests.includes(interest)} className={`onboardingPill ${interests.includes(interest) ? 'selected' : ''}`} key={interest} onClick={() => setInterests((values) => toggle(values, interest))} type="button">{interest}</button>)}</div><textarea autoFocus className="onboardingGoal" placeholder="I want to learn…" value={goal} onChange={(event) => setGoal(event.target.value)}/><div className="onboardingActions"><button className="button primary" disabled={!goal.trim() && !interests.length} onClick={() => setStep(2)} type="button">Continue</button></div></section> : <section className="onboardingPanel onboardingLanguagePanel"><div className="onboardingProgress"><span className={languageStep >= 1 ? 'active' : ''}/><span className={languageStep >= 2 ? 'active' : ''}/><span className={languageStep >= 3 ? 'active' : ''}/></div><div className="onboardingQuestion"><h2>Your current language is {detected.native}. Would you like to change it?</h2><div className="onboardingChoices languageChoices">{LANGUAGES.slice(0, 8).map((language) => <LanguageChoice key={language.locale} language={language} selected={!primaryCustom && primary === language.native} onClick={() => choosePrimary(language)}/>)}</div><input aria-invalid={!!primaryCustom.trim() && !customPrimaryLanguage} list="onboarding-language-options" placeholder="Choose another listed language" value={primaryCustom} onChange={(event) => setPrimaryCustom(event.target.value)}/>{primaryCustom.trim() && !customPrimaryLanguage && <small className="onboardingValidation">Choose one of the suggested languages.</small>}<div className="onboardingQuestionAction"><button className="button primary" disabled={!!primaryCustom.trim() && !customPrimaryLanguage} onClick={confirmPrimary} type="button">Continue</button></div></div>{languageStep >= 2 && <div className="onboardingQuestion"><h2>Besides that, which languages are you proficient in?</h2><div className="onboardingChoices languageChoices">{LANGUAGES.slice(0, 8).map((language) => <LanguageChoice key={language.locale} language={language} selected={fluent.includes(language.native)} onClick={() => setFluent((values) => toggle(values, language.native))}/>)}</div><input list="onboarding-language-options" placeholder="Add any language" value={fluentCustom} onChange={(event) => setFluentCustom(event.target.value)}/>{languageStep === 2 && <div className="onboardingQuestionAction"><button className="button primary" onClick={() => setLanguageStep(3)} type="button">Continue</button></div>}</div>}{languageStep >= 3 && <div className="onboardingQuestion"><h2>Are there languages you want to learn? Which ones?</h2><div className="onboardingChoices languageChoices">{LANGUAGES.slice(0, 8).map((language) => <LanguageChoice key={language.locale} language={language} selected={learning.includes(language.native)} onClick={() => setLearning((values) => toggle(values, language.native))}/>)}</div><input list="onboarding-language-options" placeholder="Add any language" value={learningCustom} onChange={(event) => setLearningCustom(event.target.value)}/></div>}<datalist id="onboarding-language-options">{LANGUAGES.map((language) => <option key={language.locale} value={language.native}>{language.english}</option>)}</datalist><div className="onboardingActions"><button className="button" onClick={() => languageStep === 1 ? setStep(1) : setLanguageStep((value) => Math.max(1, value - 1) as 1 | 2 | 3)} type="button">Back</button>{languageStep === 3 && <button className="button primary" disabled={saving || !primary} onClick={() => void complete()} type="button">{saving ? 'Saving…' : 'Start learning'}</button>}</div></section>}</main>;
}
