'use client';

import { useEffect, useState } from 'react';

const copy = {
  en: {
    eyebrow: 'A living stream of ideas',
    title: 'Learn by following your curiosity.',
    description: 'Turn questions, concepts, and new languages into a continuous reading flow. Open one idea, follow the next, and make progress without turning study into a chore.',
    primary: 'Start exploring',
    secondary: 'Sign in',
    sectionTitle: 'A feed that leaves you knowing more.',
    sectionDescription: 'Melody keeps explanations connected, readable, and easy to continue whenever a new question appears.',
    cards: [
      ['Follow the thread', 'Move from a quick question to a deeper explanation without losing the path that brought you there.'],
      ['Read across languages', 'Explore an idea in the language you are learning, with context close enough to keep you moving.'],
      ['Keep what matters', 'Organize useful topics, revisit earlier branches, and build a reading history around your interests.'],
    ],
    samples: ['Why do languages change over time?', 'How does memory become long-term?', 'Understand an unfamiliar idea through a story', 'Read the same idea from another angle'],
    footer: 'Knowledge should be easy to enter and rewarding to continue.',
  },
  zh: {
    eyebrow: '持续生长的知识文字流',
    title: '顺着好奇心，一直学下去。',
    description: '把问题、概念和新语言变成连续的阅读体验。点开一个想法，自然走向下一个，让学习像刷文字流一样轻松，也始终有所收获。',
    primary: '开始探索',
    secondary: '登录',
    sectionTitle: '每次往下读，都多懂一点。',
    sectionDescription: 'Melody 把解释连接成清晰、可继续的文字流。新的疑问出现时，你可以立刻沿着它读下去。',
    cards: [
      ['顺着问题深入', '从一个简单问题走向更完整的解释，同时保留一路形成的思路与上下文。'],
      ['在语言中学习语言', '直接用正在学习的语言探索感兴趣的主题，让词汇、表达和知识一起进入阅读。'],
      ['留下真正有用的内容', '整理主题、回到旧分支，并围绕自己的兴趣积累一条持续生长的阅读记录。'],
    ],
    samples: ['语言为什么会不断变化？', '记忆如何变成长期记忆？', '用故事理解一个陌生概念', '换一个角度继续读同一件事'],
    footer: '知识应该容易进入，也值得一直读下去。',
  },
} as const;

type Locale = keyof typeof copy;

export default function HomePage() {
  const [locale, setLocale] = useState<Locale>('en');

  useEffect(() => {
    const saved = window.localStorage.getItem('melody-public-locale');
    const detected: Locale = saved === 'zh' || saved === 'en' ? saved : navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
    setLocale(detected);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  }, [locale]);

  const selectLocale = (next: Locale) => {
    setLocale(next);
    window.localStorage.setItem('melody-public-locale', next);
  };
  const text = copy[locale];

  return (
    <main className="publicHome dark">
      <nav className="publicNav" aria-label="Primary navigation">
        <a className="publicBrand" href="/">
          <img alt="" className="publicBrandMark melodyClefImage" src="/icons/melody-bass-clef.png" />
          <span>Melody</span>
        </a>
        <div className="publicNavActions">
          <div className="localeSwitch" aria-label="Language">
            <button aria-pressed={locale === 'zh'} onClick={() => selectLocale('zh')}>中文</button>
            <button aria-pressed={locale === 'en'} onClick={() => selectLocale('en')}>English</button>
          </div>
          <a className="publicSignIn" href="/login">{text.secondary}</a>
        </div>
      </nav>

      <section className="publicHero">
        <div className="publicHeroCopy">
          <span className="publicEyebrow">{text.eyebrow}</span>
          <h1>{text.title}</h1>
          <p>{text.description}</p>
          <div className="publicHeroActions">
            <a className="publicPrimary" href="/login">{text.primary}</a>
            <a className="publicSecondary" href="#how-it-works">{text.sectionTitle}</a>
          </div>
        </div>
        <div className="feedPreview" aria-label="Example learning feed">
          {text.samples.map((sample, index) => (
            <article className="feedPreviewItem" key={sample}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <p>{sample}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="publicHow" id="how-it-works">
        <div className="publicSectionIntro">
          <h2>{text.sectionTitle}</h2>
          <p>{text.sectionDescription}</p>
        </div>
        <div className="publicFeatureGrid">
          {text.cards.map(([title, description], index) => (
            <article className="publicFeature" key={title}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="publicFooter">
        <strong>Melody.academy</strong>
        <p>{text.footer}</p>
        <a href="/login">{text.primary}</a>
      </footer>
    </main>
  );
}
