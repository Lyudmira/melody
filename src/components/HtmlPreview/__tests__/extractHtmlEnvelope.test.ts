import { describe, expect, it } from 'vitest';
import { extractHtmlEnvelope, isPreviewReady } from '../source/extractHtmlEnvelope';

describe('extractHtmlEnvelope', () => {
  it.each(['<!doctype html><html></html>', ' \n<HTML></HTML>', '\uFEFF<html></html>'])('detects direct documents', (value) => expect(extractHtmlEnvelope(value).detected).toBe(true));
  it('extracts open and closed HTML fences', () => {
    expect(extractHtmlEnvelope('```html\n<html>partial').html).toBe('<html>partial');
    expect(extractHtmlEnvelope('```htm\n<html></html>\n```').html).toBe('<html></html>');
  });
  it('extracts an HTML fence after introductory text within the first 1024 characters', () => {
    const value = `${'Introduction '.repeat(30)}\n\n\`\`\`html\n<html></html>\n\`\`\``;
    expect(extractHtmlEnvelope(value)).toMatchObject({ detected: true, html: '<html></html>', kind: 'fenced' });
  });
  it('uses the first fence and limits prefix recovery to 1024 characters', () => {
    expect(extractHtmlEnvelope('Explanation\n```text\nignored\n```\n```html\n<html></html>\n```').detected).toBe(false);
    expect(extractHtmlEnvelope(`${'x'.repeat(1025)}\`\`\`html\n<html></html>\n\`\`\``).detected).toBe(false);
  });
  it.each(['<div>fragment</div>', 'text'])('leaves ordinary content alone', (value) => expect(extractHtmlEnvelope(value).detected).toBe(false));
  it('opens preview only after a useful document boundary', () => { expect(isPreviewReady('<html><head><style>x')).toBe(false); expect(isPreviewReady('<html><head><style>x</style>')).toBe(true); });
});
