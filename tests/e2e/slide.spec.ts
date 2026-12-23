import { expect, test } from '@playwright/test';

test('横向きで滑り、左側のスティックで曲がる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./');
  await page.locator('#start').click();
  // 最初の1回は描画の準備に時間がかかるので、時計ではなくゲーム内の時間を待つ
  await page.waitForFunction(() => (window as any).__awv?.state.time > 3, null, { timeout: 30_000 });
  await page.screenshot({ path: 'test-results/start.png' });
  const before = await page.evaluate(() => (window as any).__awv.state.x);
  await page.mouse.move(150, 280);
  await page.mouse.down();
  await page.mouse.move(195, 270, { steps: 5 });
  const start = await page.evaluate(() => (window as any).__awv.state.time);
  await page.waitForFunction((t) => (window as any).__awv.state.time > t + 0.7, start);
  await page.screenshot({ path: 'test-results/turn.png' });
  await page.mouse.up();
  const after = await page.evaluate(() => (window as any).__awv.state);
  expect(after.x).toBeGreaterThan(before + 1);
  expect(after.d).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

test('縦向きでは「横にしてね」と出て止まる', async ({ page }) => {
  await page.goto('./');
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv.state.d > 3);
  // 「滑る」で全画面になっている間は、テストから画面の大きさを変えられない
  await page.waitForFunction(() => document.fullscreenElement);
  await page.evaluate(() => document.exitFullscreen());
  await page.setViewportSize({ width: 402, height: 874 });
  await expect(page.locator('#rotate')).toBeVisible();
  const before = await page.evaluate(() => (window as any).__awv.state.d);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).__awv.state.d)).toBe(before);
});
