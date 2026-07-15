import { expect, test } from '@playwright/test';

test('shows the login page', async ({ page }) => {
  await page.goto('/login');

  await expect(page).toHaveTitle('Melody');
  await expect(page.getByRole('heading', { name: /Your quiet place/i })).toBeVisible();
  await expect(page.getByText('Welcome back')).toBeVisible();
});
