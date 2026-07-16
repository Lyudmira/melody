import { expect, test } from '@playwright/test';

test('shows only configured SSO options on the public login page', async ({ page }) => {
  await page.goto('/login');

  await expect(page).toHaveTitle(/Melody — Learn in a flow/);
  await expect(page.getByRole('heading', { name: /Follow an idea/i })).toBeVisible();
  await expect(page.getByText('Welcome back')).toBeVisible();
  await expect(page.getByText(/reading history/i)).toHaveCount(0);
  await expect(page.getByPlaceholder('Administrator username')).toHaveCount(0);
  await expect(page.locator('img.loginMark')).toHaveJSProperty('naturalWidth', 1064);
});

test('keeps the built-in administrator on a separate login route', async ({ page }) => {
  await page.goto('/login/admin');

  await expect(page.getByText('Administrator sign in')).toBeVisible();
  await expect(page.getByPlaceholder('Administrator username')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in as administrator' })).toBeVisible();
});
