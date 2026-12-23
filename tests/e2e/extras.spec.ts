import { expect, test } from '@playwright/test';

const ready = (page: any) => page.waitForFunction(() => (window as any).__awv?.state.time > 0.5, null, { timeout: 30_000 });

test('触ると音が鳴り始め、切り替えが次も残る', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await ready(page);
  expect(await page.evaluate(() => (window as any).__awv.sound)).toBe('none');
  await page.touchscreen.tap(200, 200);
  await page.waitForFunction(() => (window as any).__awv.sound === 'running');
  await expect(page.locator('#sound')).toHaveText('♪ 音あり');
  await page.locator('#sound').tap();
  await expect(page.locator('#sound')).toHaveText('♪ 効果音だけ');
  await page.locator('#sound').tap();
  await expect(page.locator('#sound')).toHaveText('♪ 音なし');
  await page.reload();
  await ready(page);
  await expect(page.locator('#sound')).toHaveText('♪ 音なし');
  expect(errors).toEqual([]);
});

test('着せ替え中は止まり、選んだ服が次も残る', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await ready(page);
  await page.locator('#wear').tap();
  await expect(page.locator('#dress')).toBeVisible();
  const before = await page.evaluate(() => (window as any).__awv.state.time);
  await page.getByRole('button', { name: 'ジャケット サンタ' }).tap();
  await page.getByRole('button', { name: '板 クリスマス' }).tap();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).__awv.state.time)).toBe(before);
  await page.locator('#dressed').tap();
  await expect(page.locator('#dress')).toBeHidden();
  await page.waitForFunction((t) => (window as any).__awv.state.time > t + 0.2, before);
  await page.reload();
  await ready(page);
  await page.locator('#wear').tap();
  await expect(page.getByRole('button', { name: 'ジャケット サンタ' })).toHaveClass('on');
  await expect(page.getByRole('button', { name: '板 クリスマス' })).toHaveClass('on');
  await expect(page.getByRole('button', { name: 'パンツ オリーブ' })).toHaveClass('on');
  expect(errors).toEqual([]);
});
