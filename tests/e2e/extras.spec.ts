import { expect, test } from '@playwright/test';

const ready = async (page: any) => {
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 0.5, null, { timeout: 30_000 });
};

test('触ると音が鳴り始め、切り替えが次も残る', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.waitForFunction(() => (window as any).__awv);
  expect(await page.evaluate(() => (window as any).__awv.sound)).toBe('none');
  await ready(page);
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

test('着せ替えは滑る前と後だけでき、選んだ服が残る', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const dress = page.locator('#dress');
  await page.goto('./');
  await page.locator('#wear').tap();
  await expect(dress).toBeVisible();
  await page.getByRole('button', { name: 'ジャケット サンタ' }).tap();
  await page.getByRole('button', { name: '板 クリスマス' }).tap();
  await page.locator('#dressed').tap();
  await expect(dress).toBeHidden();
  await expect(page.locator('#start')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__awv.state.time)).toBe(0);

  // 滑っている間は、ボタンもキーも効かない
  await ready(page);
  await expect(page.locator('#wear')).toBeHidden();
  await page.keyboard.press('c');
  await expect(dress).toBeHidden();

  // ゴールしたあとは着替えられて、閉じると結果に戻る
  await page.evaluate(() => Object.assign((window as any).__awv.state, { x: 0, d: 3390, y: -1e4, heading: 0, speed: 20 }));
  await page.locator('#rewear').tap();
  await expect(dress).toBeVisible();
  await expect(page.locator('#result')).toBeHidden();
  await page.getByRole('button', { name: 'パンツ サンタ' }).tap();
  await page.keyboard.press('Enter'); // 選んだ丸ボタンの上なので、閉じない
  await expect(dress).toBeVisible();
  await page.locator('#dressed').tap();
  await expect(page.locator('#result')).toBeVisible();

  await page.reload();
  await page.locator('#wear').tap();
  for (const name of ['ジャケット サンタ', '板 クリスマス', 'パンツ サンタ', 'ヘルメット ブラック']) await expect(page.getByRole('button', { name })).toHaveClass('on');
  expect(errors).toEqual([]);
});

test('キーボードだけで、着せ替えて滑り始められる', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#start')).toBeVisible();
  await page.keyboard.press('c');
  await expect(page.locator('#dress')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#dress')).toBeHidden();
  await expect(page.locator('#start')).toBeVisible(); // 1回で滑り出してしまわない
  await page.keyboard.press('Space');
  await expect(page.locator('#start')).toBeHidden();
  await page.waitForFunction(() => (window as any).__awv.state.time > 0.3);
});

test('ホームと滑っている間で曲が変わり、結果からホームへ戻れる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const song = (s: string) => page.waitForFunction((x) => (window as any).__awv?.song === x, s, { timeout: 20_000 });
  await page.goto('./');
  await page.touchscreen.tap(200, 200);
  await song('home');
  await ready(page);
  await song('ride');
  await page.waitForFunction(() => (window as any).__awv.layers === 3); // 太鼓と鐘も、あとから加わる
  await page.evaluate(() => Object.assign((window as any).__awv.state, { x: 0, d: 3390, y: -1e4, heading: 0, speed: 20 }));
  await page.locator('#to-home').tap();
  await expect(page.locator('#start')).toBeVisible();
  await expect(page.locator('#result')).toBeHidden();
  await song('home');
  expect(await page.evaluate(() => (window as any).__awv.state.d)).toBe(0);
  await ready(page);
  await song('ride');
  expect(errors).toEqual([]);
});
