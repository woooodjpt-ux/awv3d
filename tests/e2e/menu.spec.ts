import { expect, test, type Page } from '@playwright/test';

const time = (page: Page) => page.evaluate(() => (window as any).__awv.state.time as number);
const ride = async (page: Page) => {
  await page.goto('./');
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv.state.time > 0.8);
};

test('メニューで止まり、続ける・最初から・ホームを選べる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await ride(page);
  const menu = page.locator('#pause');

  // 開いている間は進まない
  await page.locator('#open-menu').tap();
  await expect(menu).toBeVisible();
  await expect(page.locator('#jump')).toBeHidden();
  await page.waitForTimeout(100);
  const at = await time(page);
  await page.waitForTimeout(500);
  expect(await time(page)).toBe(at);

  // 音は、滑っている間のボタンと同じ表示になる
  await page.locator('#pause-sound').tap();
  await expect(page.locator('#pause-sound')).toHaveText('♪ 効果音だけ');
  await expect(page.locator('#sound')).toHaveText('♪ 効果音だけ');

  // 続けると、止めた所から進む
  await page.locator('#resume').tap();
  await expect(menu).toBeHidden();
  await page.waitForFunction((t) => (window as any).__awv.state.time > t + 0.3, at);

  // 最初から：距離も点も0に戻って、滑り出す
  await page.evaluate(() => Object.assign((window as any).__awv.state, { d: 900 }));
  await page.locator('#open-menu').tap();
  await page.locator('#retry').tap();
  await expect(menu).toBeHidden();
  await page.waitForFunction(() => (window as any).__awv.state.time > 0.2);
  expect(await page.evaluate(() => (window as any).__awv.state.d)).toBeLessThan(200);

  // ホームに戻り、もう一度滑れる
  await page.locator('#open-menu').tap();
  await page.locator('#quit').tap();
  await expect(menu).toBeHidden();
  await expect(page.locator('#start')).toBeVisible();
  expect(await time(page)).toBe(0);
  await page.locator('#start').tap();
  await page.waitForFunction(() => (window as any).__awv.state.time > 0.3);
  expect(errors).toEqual([]);
});

test('Esc でも開け閉めでき、続けたときに勝手に跳ばない。ゴール後とホームでは開かない', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#start')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeHidden();
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv.state.time > 0.8);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  await page.keyboard.press('c'); // 滑っている途中なので着替えられない
  await expect(page.locator('#dress')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeHidden();
  await page.keyboard.press('Escape');
  const at = await time(page);
  await page.keyboard.press('Space');
  await expect(page.locator('#pause')).toBeHidden();
  await page.waitForFunction((t) => (window as any).__awv.state.time > t + 0.3, at);
  expect(await page.evaluate(() => (window as any).__awv.state.air)).toBe(false);

  await page.evaluate(() => Object.assign((window as any).__awv.state, { x: 0, d: 3390, y: -1e4, heading: 0, speed: 20 }));
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#open-menu')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeHidden();
});
