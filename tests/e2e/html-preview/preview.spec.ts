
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



test('clips vertical overflow and scales moderate horizontal overflow', async ({ page }) => {
  await page.goto('/html-preview-test');
  const iframe = page.locator('iframe[data-preview-frame="streaming"]');
  const frame = page.frameLocator('iframe[data-preview-frame="streaming"]');
  await page.getByRole('button', { name: 'Grow' }).click();
  await expect(frame.locator('#tall')).toBeAttached();
  await expect.poll(() => iframe.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(600);
  await expect(frame.locator('html')).toHaveCSS('overflow-y', 'hidden');

  await page.getByRole('button', { name: 'Moderate width' }).click();
  await expect(frame.locator('#wide')).toBeAttached();
  await expect.poll(() => frame.locator('body').first().evaluate((body) => Number.parseFloat(body.style.zoom))).toBeLessThan(1);
  await expect.poll(() => frame.locator('html').evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(await frame.locator('html').evaluate((html) => html.clientWidth));
});

test('caps width reduction at 1.5 and leaves the remainder scrollable', async ({ page }) => {
  await page.goto('/html-preview-test');
  const frame = page.frameLocator('iframe[data-preview-frame="streaming"]');
  await page.getByRole('button', { name: 'Extreme width' }).click();
  await expect(frame.locator('#wide')).toBeAttached();
  await expect.poll(() => frame.locator('body').first().evaluate((body) => Number.parseFloat(body.style.zoom))).toBeCloseTo(2 / 3, 2);
  await expect.poll(() => frame.locator('#wide').evaluate((node) => node.getBoundingClientRect().width)).toBeCloseTo(1600 / 1.5, 0);
  await expect.poll(() => frame.locator('html').evaluate((html) => html.scrollWidth > html.clientWidth)).toBe(true);
  await expect(frame.locator('html')).toHaveCSS('overflow-x', 'auto');
});


test('forwards vertical touch drags over the iframe to the Melody message scroller', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/html-preview-test');
  const iframe = page.locator('iframe[data-preview-frame="streaming"]');
  await page.locator('main').evaluate((main) => { main.classList.add('messages'); main.style.height = '240px'; main.style.overflow = 'auto'; });
  await iframe.evaluate((node) => node.closest('.messages')?.scrollTo(0, 100));
  await page.frameLocator('iframe[data-preview-frame="streaming"]').locator('body').first().evaluate(() => {
    const touch = (identifier: number, clientX: number, clientY: number) => new Touch({ identifier, target: document.body, clientX, clientY });
    document.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(1, 180, 420)] }));
    document.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [touch(1, 182, 350)] }));
  });
  await expect.poll(() => iframe.evaluate((node) => node.closest('.messages')?.scrollTop || 0)).toBeGreaterThan(100);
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

test('keeps the streaming frame visible until the completed document is painted', async ({ page }) => {
  await page.addInitScript(() => {
    const addEventListener = window.addEventListener.bind(window);
    window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
      if (type !== 'message') return addEventListener(type, listener, options);
      const delayedListener = (event: Event) => {
        const message = event as MessageEvent;
        const dispatch = () => typeof listener === 'function' ? listener(message) : listener.handleEvent(message);
        if (message.data?.type === 'melody-html-preview:visible') window.setTimeout(dispatch, 500); else dispatch();
      };
      return addEventListener(type, delayedListener, options);
    }) as typeof window.addEventListener;
  });
  await page.goto('/html-preview-test');
  const shell = page.locator('iframe[data-preview-frame="streaming"]');
  await expect(shell).toHaveAttribute('title', 'Generated HTML preview');
  await shell.evaluate((node) => { (node as HTMLIFrameElement & { marker?: string }).marker = 'shell'; });
  const frame = page.frameLocator('iframe[data-preview-frame="streaming"]');
  await expect(frame.locator('#card')).toContainText('Hello');
  await frame.locator('#name').fill('typed value');
  await page.getByRole('button', { name: 'Append', exact: true }).click();
  await expect(frame.locator('#more')).toContainText('More');
  expect(await frame.locator('#name').inputValue()).toBe('typed value');
  expect(await frame.locator('body').first().evaluate(() => (window as typeof window & { executionCount?: number }).executionCount)).toBeUndefined();

  await page.getByRole('button', { name: 'Complete' }).click();
  const loadingFrame = page.locator('iframe[data-preview-frame="static"]');
  await expect(loadingFrame).toHaveAttribute('title', 'Generated HTML preview loading');
  await expect(shell).toHaveCSS('opacity', '1');
  await expect(loadingFrame).toHaveCSS('opacity', '0');
  expect(await shell.evaluate((node) => (node as HTMLIFrameElement & { marker?: string }).marker)).toBe('shell');

  await expect(loadingFrame).toHaveAttribute('title', 'Generated HTML preview', { timeout: 2_000 });
  await expect(loadingFrame).toHaveCSS('opacity', '1');
  const staticFrame = page.frameLocator('iframe[data-preview-frame="static"]');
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
