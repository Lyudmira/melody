import { describe, expect, it } from 'vitest';
import { buildBlankedText, buildFimBatches, buildFimCompletionBody, FIM_BATCH_SIZE, FIM_SYSTEM_PROMPT, isBatchCorrectable, MAX_FLAGGED_RATIO, parseFimReplacements } from './fim-correction';

describe('isBatchCorrectable', () => {
  it('rejects a batch where nearly every word in the document is flagged', () => {
    // This is the exact failure mode observed live: a brand-new account with no seed/transfer
    // match flagged all 13 words in a 13-word sentence, leaving the completion model with a
    // passage of nothing but blank markers and no context to infer replacements from.
    expect(isBatchCorrectable(13, 13)).toBe(false);
  });

  it('accepts a batch where most of the document remains as context', () => {
    expect(isBatchCorrectable(5, 100)).toBe(true);
  });

  it('treats the configured ratio as the boundary', () => {
    expect(isBatchCorrectable(Math.floor(100 * MAX_FLAGGED_RATIO), 100)).toBe(true);
    expect(isBatchCorrectable(Math.ceil(100 * MAX_FLAGGED_RATIO) + 1, 100)).toBe(false);
  });

  it('treats an empty document as trivially correctable', () => {
    expect(isBatchCorrectable(0, 0)).toBe(true);
  });
});

describe('buildFimBatches', () => {
  it('does not drop any items when the input exceeds one batch', () => {
    const items = Array.from({ length: FIM_BATCH_SIZE * 3 + 7 }, (_, index) => index);
    const batches = buildFimBatches(items);
    expect(batches.flat()).toEqual(items);
  });

  it('splits into batches no larger than the batch size', () => {
    const items = Array.from({ length: 125 }, (_, index) => index);
    const batches = buildFimBatches(items, 40);
    expect(batches.length).toBe(4);
    for (const batch of batches) expect(batch.length).toBeLessThanOrEqual(40);
  });

  it('returns a single empty result set for empty input', () => {
    expect(buildFimBatches([])).toEqual([]);
  });

  it('places all items in one batch when input is smaller than the batch size', () => {
    const items = [1, 2, 3];
    expect(buildFimBatches(items, 40)).toEqual([[1, 2, 3]]);
  });
});

describe('buildBlankedText', () => {
  it('replaces each span with a numbered marker and never includes the removed word', () => {
    const text = 'The gravitational singularity collapses spacetime.';
    const spans = [
      { end: text.indexOf('singularity') + 'singularity'.length, start: text.indexOf('singularity'), word: 'singularity' },
    ];
    const blanked = buildBlankedText(text, spans);
    expect(blanked).toBe('The gravitational [[1]] collapses spacetime.');
    expect(blanked).not.toContain('singularity');
  });

  it('numbers multiple spans in order', () => {
    const text = 'entropy and enthalpy are related';
    const spans = [
      { end: 'entropy'.length, start: 0, word: 'entropy' },
      { end: text.indexOf('enthalpy') + 'enthalpy'.length, start: text.indexOf('enthalpy'), word: 'enthalpy' },
    ];
    expect(buildBlankedText(text, spans)).toBe('[[1]] and [[2]] are related');
  });

  it('returns the original text unchanged when there are no spans', () => {
    expect(buildBlankedText('hello world', [])).toBe('hello world');
  });
});

describe('buildFimCompletionBody', () => {
  it('does not stream and sends the blanked text as the user message', () => {
    const body = buildFimCompletionBody('The [[1]] word', [], 'llama3.1-8B');
    expect(body).toEqual({
      messages: [{ role: 'system', content: FIM_SYSTEM_PROMPT }, { role: 'user', content: 'The [[1]] word' }],
      model: 'llama3.1-8B', stream: false,
    });
  });
});

describe('parseFimReplacements', () => {
  it('parses a well-formed JSON array', () => {
    expect(parseFimReplacements('["gravity", "mass"]', 2)).toEqual(['gravity', 'mass']);
  });

  it('parses a JSON array embedded in surrounding prose', () => {
    expect(parseFimReplacements('Here you go: ["gravity", "mass"] hope that helps', 2)).toEqual(['gravity', 'mass']);
  });

  it('returns an empty array for malformed JSON', () => {
    expect(parseFimReplacements('not json at all', 2)).toEqual([]);
  });

  it('returns an empty array when the content is not an array', () => {
    expect(parseFimReplacements('{"a":1}', 2)).toEqual([]);
  });

  it('truncates to the expected count and coerces non-string entries to empty strings', () => {
    expect(parseFimReplacements('["gravity", 42, "mass", "extra"]', 3)).toEqual(['gravity', '', 'mass']);
  });
});
