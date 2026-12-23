import { expect, test } from '@playwright/test';

test('レールの近くで跳ぶと乗り、回転を押すとボードスライドになる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 0.5, null, { timeout: 30_000 });
  await page.evaluate(() => {
    const { state, rail } = (window as any).__awv;
    Object.assign(state, { x: rail.x + 2, d: rail.d - 32, y: -1e4, heading: 0, speed: 13, air: false, crash: 0 });
  });
  await page.keyboard.down('Space');
  await expect(page.locator('#gates')).toContainText('この先 レール');
  await page.waitForFunction(() => (window as any).__awv.rail.d - (window as any).__awv.state.d < 11);
  await page.keyboard.up('Space');
  await page.waitForFunction(() => (window as any).__awv.state.rail === 0);
  await page.keyboard.down('d');
  await expect(page.locator('#trick')).toContainText('ボードスライド');
  expect(await page.evaluate(() => (window as any).__awv.state.crash)).toBe(0);
  expect(errors).toEqual([]);
});
