
test('keeps the GPT source stage hidden behind an HTML preparing view', async ({ page }) => {
  await page.goto('/html-preview-test');
  const sourceStage = page.getByTestId('source-stage');
  await expect(sourceStage).toContainText('这段铺垫语会先出现');
  await expect(sourceStage).toContainText('Preparing the full answer');
  await expect(sourceStage.locator('pre')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Source' })).toHaveCount(0);
  await expect(page.getByText('HTML document')).toHaveCount(0);
});

import { expect, test } from '@playwright/test';


test('grows the streaming frame with generated content', async ({ page }) => {
  await page.goto('/html-preview-test');
  const iframe = page.locator('iframe[title="Generated HTML preview"]');
  const before = await iframe.evaluate((node) => node.getBoundingClientRect().height);
  await page.getByRole('button', { name: 'Grow' }).click();
  await expect(page.frameLocator('iframe[title="Generated HTML preview"]').locator('#tall')).toBeAttached();
  await expect.poll(() => iframe.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(before + 400);
});


test('keeps existing formulas rendered while later streaming content arrives', async ({ page }) => {
  await page.goto('/html-preview-test');
  const frame = page.frameLocator('iframe[title="Generated HTML preview"]');
  await page.getByRole('button', { name: 'Math', exact: true }).click();
  await expect(frame.locator('#formula mjx-container')).toBeAttached();
  await page.getByRole('button', { name: 'Append after math' }).click();
  await expect(frame.locator('#after-math')).toBeAttached();
  await expect(frame.locator('#formula mjx-container')).toBeAttached();
  await expect(frame.locator('#formula')).not.toContainText('$x^2+y^2$');
});

test('shrinks the streaming frame after a stable smaller measurement', async ({ page }) => {
  await page.goto('/html-preview-test');
  const iframe = page.locator('iframe[title="Generated HTML preview"]');
  await page.getByRole('button', { name: 'Grow' }).click();
  await expect.poll(() => iframe.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(600);
  await page.getByRole('button', { name: 'Shrink' }).click();
  await expect.poll(() => iframe.evaluate((node) => node.getBoundingClientRect().height)).toBeLessThan(400);
});


test('preserves the reader scroll position when streaming completes', async ({ page }) => {
  await page.goto('/html-preview-test');
  await page.getByRole('button', { name: 'Grow' }).click();
  const iframe = page.locator('iframe[title="Generated HTML preview"]');
  await expect.poll(() => iframe.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(600);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const before = await page.evaluate(() => window.scrollY);
  await page.getByRole('button', { name: 'Finish current' }).click();
  await expect.poll(() => iframe.evaluate((node) => (node as HTMLIFrameElement).srcdoc.includes('</html>'))).toBe(true);
  const after = await page.evaluate(() => window.scrollY);
  expect(Math.abs(after - before)).toBeLessThan(40);
});

test('adapts generated HTML to Melody dark mode without inverting images twice', async ({ page }) => {
  await page.goto('/html-preview-test');
  await page.locator('html').evaluate((node) => node.classList.add('dark'));
  const frame = page.frameLocator('iframe[title="Generated HTML preview"]');
  await expect.poll(() => frame.locator('html').evaluate((node) => getComputedStyle(node).filter)).toContain('invert(0.9)');
  await expect.poll(() => frame.locator('canvas').evaluate((node) => getComputedStyle(node).filter)).toContain('invert(1)');
});

test('streams in one stable shell and executes scripts once after completion', async ({ page }) => {
  await page.goto('/html-preview-test');
  const iframe = page.locator('iframe[title="Generated HTML preview"]');
  await expect(iframe).toHaveCount(1);
  const shellElement = await iframe.evaluate((node) => { (node as HTMLIFrameElement & { marker?: string }).marker = 'shell'; return true; });
  expect(shellElement).toBe(true);
  const frame = page.frameLocator('iframe[title="Generated HTML preview"]');
  await expect(frame.locator('#card')).toContainText('Hello');
  await frame.locator('#name').fill('typed value');
  await page.getByRole('button', { name: 'Append', exact: true }).click();
  await expect(frame.locator('#more')).toContainText('More');
  expect(await frame.locator('#name').inputValue()).toBe('typed value');
  expect(await iframe.evaluate((node) => (node as HTMLIFrameElement & { marker?: string }).marker)).toBe('shell');
  expect(await frame.locator('body').first().evaluate(() => (window as typeof window & { executionCount?: number }).executionCount)).toBeUndefined();

  await page.getByRole('button', { name: 'Complete' }).click();
  await expect.poll(() => iframe.evaluate((node) => (node as HTMLIFrameElement & { marker?: string }).marker)).toBeUndefined();
  const staticFrame = page.frameLocator('iframe[title="Generated HTML preview"]');
  await expect.poll(() => staticFrame.locator('body').first().evaluate(() => (window as typeof window & { executionCount?: number }).executionCount)).toBe(1);
  expect(await staticFrame.locator('body').first().evaluate(() => localStorage.getItem('ok'))).toBe('1');
});

test('keeps permanent canvas identity during streaming morphs', async ({ page }) => {
  await page.goto('/html-preview-test');
  const iframe = page.locator('iframe[title="Generated HTML preview"]');
  await expect(iframe).toHaveCount(1);
  await expect(page.frameLocator('iframe[title="Generated HTML preview"]').locator('#chart')).toBeAttached();
  const frame = page.frameLocator('iframe[title="Generated HTML preview"]');
  await frame.locator('#chart').evaluate((node) => { (node as HTMLCanvasElement & { marker?: string }).marker = 'kept'; });
  await page.getByRole('button', { name: 'Append', exact: true }).click();
  await expect.poll(() => frame.locator('#chart').evaluate((node) => (node as HTMLCanvasElement & { marker?: string }).marker)).toBe('kept');
});
