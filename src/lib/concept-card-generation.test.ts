import { describe, expect, it } from 'vitest';
import { buildConceptCardCompletionBody, conceptIdFromName, CONCEPT_CARD_SYSTEM_PROMPT, parseConceptCard } from './concept-card-generation';

describe('concept card generation', () => {
  it('pins the model, streams, and uses the profile as the user message', () => {
    expect(buildConceptCardCompletionBody('Interests: History.', 'llama3.1-8B')).toEqual({
      messages: [{ role: 'system', content: CONCEPT_CARD_SYSTEM_PROMPT }, { role: 'user', content: 'Interests: History.' }],
      model: 'llama3.1-8B', stream: true,
    });
  });

  it('accepts a custom system prompt', () => {
    expect(buildConceptCardCompletionBody('profile', 'llama3.1-8B', 'Custom prompt').messages[0]).toEqual({ role: 'system', content: 'Custom prompt' });
  });

  it('parses a complete three-part card', () => {
    const content = '{Entropy}{Entropy explains why processes run in one direction, from ice melting to eggs breaking.}{Understanding it clarifies why perpetual motion machines are impossible.}';
    expect(parseConceptCard(content)).toEqual({
      benefit: 'Understanding it clarifies why perpetual motion machines are impossible.',
      name: 'Entropy',
      why: 'Entropy explains why processes run in one direction, from ice melting to eggs breaking.',
    });
  });

  it('returns null while the stream has not produced all three parts yet', () => {
    expect(parseConceptCard('{Entropy}{Entropy explains why')).toBeNull();
  });

  it('returns null for content without any braces', () => {
    expect(parseConceptCard('no braces here')).toBeNull();
  });

  it('returns null when a part is empty', () => {
    expect(parseConceptCard('{}{why}{benefit}')).toBeNull();
  });
});

describe('conceptIdFromName', () => {
  it('lowercases and hyphenates a plain English name', () => {
    expect(conceptIdFromName('Entropy')).toBe('entropy');
    expect(conceptIdFromName('Special Relativity')).toBe('special-relativity');
  });

  it('produces stable, non-empty ids for CJK names', () => {
    expect(conceptIdFromName('相対性理論')).toBe('相対性理論');
    expect(conceptIdFromName('熵')).toBe('熵');
  });

  it('trims stray punctuation from the edges', () => {
    expect(conceptIdFromName('  Entropy!  ')).toBe('entropy');
  });

  it('is stable across repeated calls with the same name', () => {
    expect(conceptIdFromName('Quantum Entanglement')).toBe(conceptIdFromName('Quantum Entanglement'));
  });
});
