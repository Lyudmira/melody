import { expect, test } from '@playwright/test';

test('shows the public English learning-flow homepage', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('melody-public-locale', 'en'));
  await page.goto('/');

  await expect(page).toHaveTitle(/Melody — Learn in a flow/);
  await expect(page.getByRole('heading', { name: 'Learn by following your curiosity.' })).toBeVisible();
  await expect(page.getByText('A feed that leaves you knowing more.').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start exploring' }).first()).toHaveAttribute('href', '/login');
});

test('switches the public homepage to Chinese', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '中文' }).click();

  await expect(page.getByRole('heading', { name: '顺着好奇心，一直学下去。' })).toBeVisible();
  await expect(page.getByText('每次往下读，都多懂一点。').first()).toBeVisible();
});

test('keeps the learning workspace protected', async ({ page }) => {
  await page.goto('/chat');
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fchat/);
});
