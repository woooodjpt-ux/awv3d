import { expect, test } from '@playwright/test';

const ready = (page: any) => page.waitForFunction(() => (window as any).__awv?.state.time > 0.5, null, { timeout: 30_000 });

test('ゴールすると時間が出て、もう一度滑れる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await ready(page);
  await expect(page.locator('#dist')).toContainText('ゴールまで');
  await page.evaluate(() => Object.assign((window as any).__awv.state, { x: 0, d: 3390, y: -1e4, heading: 0, speed: 20 }));
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#time')).toHaveText(/^\d+:\d\d\.\d\d$/);
  await expect(page.locator('#jump')).toBeHidden();
  await page.locator('#again').tap();
  await expect(page.locator('#result')).toBeHidden();
  await expect(page.locator('#jump')).toBeVisible();
  const s = await page.evaluate(() => (window as any).__awv.state);
  expect(s.d).toBeLessThan(60);
  expect(s.finish).toBe(0);
  expect(errors).toEqual([]);
});

test('キーボードでも、もう一度滑れる', async ({ page }) => {
  await page.goto('./');
  await ready(page);
  await page.evaluate(() => Object.assign((window as any).__awv.state, { x: 0, d: 3390, y: -1e4, heading: 0, speed: 20 }));
  await page.waitForFunction(() => (window as any).__awv.state.finish && (window as any).__awv.state.time > (window as any).__awv.state.finish + 1.2);
  await page.keyboard.press('Space');
  await expect(page.locator('#result')).toBeHidden();
});
