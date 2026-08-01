import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));

import { buildDefinitionPrompt, WORD_DEFINITION_SYSTEM_PROMPT } from './word-definition';

describe('word-definition', () => {
  it('builds an anchor-stage prompt with fluent languages', () => {
    const prompt = buildDefinitionPrompt('entropy', 'The entropy of the system increases.', 'anchor', ['简体中文', 'English']);
    expect(prompt).toContain('TARGET_WORD: entropy');
    expect(prompt).toContain('CONTEXT: The entropy of the system increases.');
    expect(prompt).toContain('STAGE: anchor');
    expect(prompt).toContain('ANCHOR_LANGUAGES: 简体中文, English');
  });

  it('builds an explain-stage prompt without anchor languages', () => {
    const prompt = buildDefinitionPrompt('entropy', 'The entropy of the system increases.', 'explain', []);
    expect(prompt).toContain('STAGE: explain');
    expect(prompt).not.toContain('ANCHOR_LANGUAGES');
  });

  it('system prompt instructs single-line output for both stages', () => {
    expect(WORD_DEFINITION_SYSTEM_PROMPT).toContain('exactly ONE short line');
    expect(WORD_DEFINITION_SYSTEM_PROMPT).toContain('anchor');
    expect(WORD_DEFINITION_SYSTEM_PROMPT).toContain('explain');
  });

  it('system prompt forbids using the target word in explain-stage definitions', () => {
    expect(WORD_DEFINITION_SYSTEM_PROMPT).toContain('Do not use the target word itself in the definition');
  });
});
