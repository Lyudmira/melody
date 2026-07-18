import { describe, expect, it } from 'vitest';
import { buildStarterQuestionsCompletionBody, parseStarterQuestions, STARTER_QUESTIONS_SYSTEM_PROMPT } from './starter-questions-generation';

describe('starter questions generation', () => {
  it('pins the model, streams, and uses the profile as the user message', () => {
    expect(buildStarterQuestionsCompletionBody('Interests: History.', 'llama3.1-8B')).toEqual({
      messages: [{ role: 'system', content: STARTER_QUESTIONS_SYSTEM_PROMPT }, { role: 'user', content: 'Interests: History.' }],
      model: 'llama3.1-8B', stream: true,
    });
  });

  it('accepts a custom system prompt', () => {
    expect(buildStarterQuestionsCompletionBody('profile', 'llama3.1-8B', 'Custom prompt').messages[0]).toEqual({ role: 'system', content: 'Custom prompt' });
  });

  it('parses five questions from consecutive brace pairs', () => {
    const content = '{What is entropy?}{How do tides form?}{Why do languages drift?}{What is a Markov chain?}{How do vaccines work?}';
    expect(parseStarterQuestions(content)).toEqual(['What is entropy?', 'How do tides form?', 'Why do languages drift?', 'What is a Markov chain?', 'How do vaccines work?']);
  });

  it('parses fewer than five questions when the stream is still in progress', () => {
    expect(parseStarterQuestions('{What is entropy?}{How do tides')).toEqual(['What is entropy?']);
  });

  it('skips empty brace pairs', () => {
    expect(parseStarterQuestions('{}{Real question}')).toEqual(['Real question']);
  });

  it('returns nothing for content without braces', () => {
    expect(parseStarterQuestions('no braces here')).toEqual([]);
  });
});
