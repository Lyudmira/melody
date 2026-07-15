import { describe, expect, it } from 'vitest';
import { extractHtmlEnvelope, isPreviewReady } from '../source/extractHtmlEnvelope';

describe('extractHtmlEnvelope', () => {
  it.each(['<!doctype html><html></html>', ' \n<HTML></HTML>', '\uFEFF<html></html>'])('detects direct documents', (value) => expect(extractHtmlEnvelope(value).detected).toBe(true));
  it('extracts open and closed HTML fences', () => {
    expect(extractHtmlEnvelope('```html\n<html>partial').html).toBe('<html>partial');
    expect(extractHtmlEnvelope('```htm\n<html></html>\n```').html).toBe('<html></html>');
  });
  it.each(['<div>fragment</div>', 'Explanation\n```html\n<html></html>\n```', 'text'])('leaves ordinary content alone', (value) => expect(extractHtmlEnvelope(value).detected).toBe(false));
  it('opens preview only after a useful document boundary', () => { expect(isPreviewReady('<html><head><style>x')).toBe(false); expect(isPreviewReady('<html><head><style>x</style>')).toBe(true); });
});
