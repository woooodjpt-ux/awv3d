import { expect, test } from '@playwright/test';

const ready = async (page: any) => {
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 0.5, null, { timeout: 30_000 });
};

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

test('旗門を通ると数が出る', async ({ page }) => {
  await page.goto('./');
  await ready(page);
  await page.evaluate(() => Object.assign((window as any).__awv.state, { x: (window as any).__awv.gate.x, d: (window as any).__awv.gate.d - 8, y: -1e4, heading: 0, speed: 18 }));
  await expect(page.locator('#gates')).toHaveText(/^旗門 1 \/ 8\s*＋50$/);
});

test.describe('パソコン', () => {
  test.use({ hasTouch: false, isMobile: false, viewport: { width: 1280, height: 720 } });
  test('操作の案内は、跳んだあとも出たまま', async ({ page }) => {
    await page.goto('./?q=low');
    await ready(page);
    await page.keyboard.down('Space');
    await page.waitForFunction(() => (window as any).__awv.state.charge > 0.2);
    await page.keyboard.up('Space');
    await page.waitForFunction(() => (window as any).__awv.state.air);
    await page.waitForFunction(() => !(window as any).__awv.state.air);
    await expect(page.locator('#hint')).toHaveCSS('opacity', '1');
    await expect(page.locator('#hint')).toContainText('グラブ');
  });
});
