import { test, expect } from 'playwright/test';

const APP_TITLE = 'QA Verify & Track';

test('root route redirects to the login screen', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: APP_TITLE })).toBeVisible();
  await expect(page).toHaveURL(/#\/login$/);
  await expect(page.locator('#email')).toBeVisible();
  await expect(page.locator('#password')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
});

test('unknown hash route lands on the login screen', async ({ page }) => {
  await page.goto('/#/does-not-exist');

  await expect(page.getByRole('heading', { name: APP_TITLE })).toBeVisible();
  await expect(page).toHaveURL(/#\/login$/);
});

test('login screen has no horizontal scroll on a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: APP_TITLE })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
