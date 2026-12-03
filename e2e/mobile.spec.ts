import { expect, test } from '@playwright/test';

test('a question page fits a phone screen', async ({ page }) => {
  await page.goto('exams/toukei-2/questions/o-120/');
  await expect(page.locator('h1').first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
