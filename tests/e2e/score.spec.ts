import { expect, test } from '@playwright/test';

const ready = async (page: any) => {
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 0.5, null, { timeout: 30_000 });
};
const num = async (page: any, id: string) => Number((await page.locator(id).textContent())!.replace(/,/g, ''));
/** 空中に置いて、1回転したところから着地させる */
const trick = (page: any) =>
  page.evaluate(() => {
    const s = (window as any).__awv.state;
    Object.assign(s, { air: true, y: s.y + 1.2, vy: 1, from: 0, spin: Math.PI * 2, spinV: 0, grabTime: 0, late: false, reckless: false });
  });
const goal = (page: any) => page.evaluate(() => Object.assign((window as any).__awv.state, { x: 0, d: 3390, y: -1e4, heading: 0, speed: 20, time: 200 }));

test('技の点と倍率が出て、結果の合計が内訳と合い、自己ベストが残る', async ({ page }) => {
  await page.goto('./');
  await ready(page);
  await expect(page.locator('#mult')).not.toHaveClass(/show/);
  await trick(page);
  await expect(page.locator('#trick b')).toHaveText('1回転');
  await expect(page.locator('#trick span')).toHaveText('＋300');
  await expect(page.locator('#mult')).toHaveText('×1.5');
  await goal(page);
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#best')).toHaveText('はじめての記録！');
  await expect(page.locator('#who')).toHaveText('テスト');
  const sum = await num(page, '#total');
  const parts = await Promise.all(['#p-distance', '#p-tricks', '#p-gates', '#p-time'].map((id) => num(page, id)));
  expect(sum).toBe(parts.reduce((a, b) => a + b));
  expect(parts[1]).toBe(300);
  expect(await page.evaluate(() => localStorage.getItem('awv3d_best'))).toBe(String(sum));

  // 読み込み直しても残り、低い点では書き換わらない
  await page.reload();
  await ready(page);
  await goal(page);
  await expect(page.locator('#best')).toHaveText(`自己ベスト ${sum.toLocaleString()}`);
  await page.locator('#again').tap();
  await expect(page.locator('#result')).toBeHidden();
  await page.evaluate(() => localStorage.setItem('awv3d_best', '10'));
  await goal(page);
  await expect(page.locator('#best')).toContainText('自己ベスト更新！（前は 10）');
});

test.describe('はじめて遊ぶとき', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('名前を決めるまで待ち、次からは聞かず、あとで変えられる', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('#loading')).toHaveCount(0, { timeout: 30_000 });
    await expect(page.locator('#name')).toHaveValue('');
    await expect(page.locator('#naming button')).toBeDisabled();
    // 空や空白だけでは進めない
    for (const blank of ['', '   ', '　']) {
      await page.locator('#name').fill(blank);
      await expect(page.locator('#naming button')).toBeDisabled();
      await page.locator('#name').press('Enter');
      await expect(page.locator('#naming')).toBeVisible();
    }
    expect(await page.evaluate(() => localStorage.getItem('awv3d_name'))).toBeNull();
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as any).__awv.state.time)).toBe(0);
    await page.locator('#name').fill('');
    await page.locator('#name').pressSequentially('Dad fun');
    await expect(page.locator('#name')).toHaveValue('Dad fun');
    await page.keyboard.press('Enter');
    await expect(page.locator('#naming')).toBeHidden();
    await ready(page);
    await page.reload();
    await ready(page);
    await expect(page.locator('#naming')).toBeHidden();
    await goal(page);
    await expect(page.locator('#who')).toHaveText('Dad fun');
    await page.locator('#rename').tap();
    await page.locator('#name').fill('ゆうだい');
    await page.locator('#naming button').tap();
    await expect(page.locator('#who')).toHaveText('ゆうだい');
    await expect(page.locator('#result')).toBeVisible();
  });
});
