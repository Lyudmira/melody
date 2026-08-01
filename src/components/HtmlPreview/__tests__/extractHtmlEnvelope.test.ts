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
  it('recovers the first valid HTML document after other fences or a long model preface', () => {
    expect(extractHtmlEnvelope('Explanation\n```text\nignored\n```\n```html\n<html></html>\n```')).toMatchObject({ detected: true, html: '<html></html>', kind: 'fenced' });
    expect(extractHtmlEnvelope(`${'x'.repeat(2048)}\n\`\`\`html\n<!doctype html><html></html>\n\`\`\``)).toMatchObject({ detected: true, html: '<!doctype html><html></html>', kind: 'fenced' });
  });
  it('recovers a complete unfenced document after model commentary', () => {
    expect(extractHtmlEnvelope('Here is the requested page:\n<!DOCTYPE html><html></html>')).toMatchObject({ detected: true, html: '<!DOCTYPE html><html></html>', kind: 'direct' });
  });
  it('does not accept an HTML-labelled fence without a document root', () => {
    expect(extractHtmlEnvelope('```html\n<div>fragment</div>\n```').detected).toBe(false);
  });
  it.each(['<div>fragment</div>', 'text'])('leaves ordinary content alone', (value) => expect(extractHtmlEnvelope(value).detected).toBe(false));
  it('opens preview only after a useful document boundary', () => { expect(isPreviewReady('<html><head><style>x')).toBe(false); expect(isPreviewReady('<html><head><style>x</style>')).toBe(true); });
});
