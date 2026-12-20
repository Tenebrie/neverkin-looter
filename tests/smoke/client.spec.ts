import { expect, test } from '@playwright/test';

test('client starts and renders without errors', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  await expect(page.locator('body[data-ready="true"]')).toBeAttached({ timeout: 15_000 });
  await page.screenshot({ path: testInfo.outputPath('room.png') });

  expect(errors).toEqual([]);
});
