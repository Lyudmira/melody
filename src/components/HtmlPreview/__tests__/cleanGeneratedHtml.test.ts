import { describe, expect, it } from 'vitest';
import { cleanGeneratedHtml } from '../source/cleanGeneratedHtml';

const bodyText = (value: string) => new DOMParser().parseFromString(value, 'text/html').body.textContent?.replace(/\s+/g, ' ').trim();

describe('cleanGeneratedHtml', () => {
  it('removes a short trailing copyright block in the final 50 visible characters', () => {
    const output = cleanGeneratedHtml('<!doctype html><html><body><main>Useful answer.</main><footer>© 2026 Fictional Academy</footer></body></html>');
    expect(bodyText(output)).toBe('Useful answer.');
  });

  it('keeps copyright text outside the final 50 visible characters', () => {
    const value = '<html><body><p>© is the copyright symbol.</p><p>' + 'Later useful text '.repeat(8) + '</p></body></html>';
    expect(bodyText(cleanGeneratedHtml(value))).toContain('© is the copyright symbol.');
  });

  it('removes only the natural sentence when the containing line exceeds 50 characters', () => {
    const value = '<html><body><footer>This concluding note remains because it is meaningful and deliberately longer than fifty characters. <span>© 2026 Fictional Academy.</span> Final fact stays.</footer></body></html>';
    expect(bodyText(cleanGeneratedHtml(value))).toBe('This concluding note remains because it is meaningful and deliberately longer than fifty characters. Final fact stays.');
  });

  it('removes from the previous sentence boundary through the end when no following period exists', () => {
    const value = '<html><body><footer>This long concluding sentence remains intact for readers and contains substantially more than fifty characters. Copyright notice © 2026 Fictional Academy</footer></body></html>';
    expect(bodyText(cleanGeneratedHtml(value))).toBe('This long concluding sentence remains intact for readers and contains substantially more than fifty characters.');
  });
});
