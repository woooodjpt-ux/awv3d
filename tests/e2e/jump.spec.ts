import { expect, test } from '@playwright/test';

const awv = (page: any, f: string) => page.evaluate(`window.__awv.state.${f}`);

test('曲がりながら右のボタンでため、離すと跳び、回転とグラブを同時に押せる', async ({ page }) => {
  await page.goto('./');
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 2, null, { timeout: 30_000 });
  // 本物の複数の指を使う
  const cdp = await page.context().newCDPSession(page);
  const centre = async (id: string) => {
    const b = (await page.locator(id).boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const stick = { x: 190, y: 280, id: 1 };
  const jump = { ...(await centre('#jump')), id: 2 };
  const spin = { ...(await centre('#spin')), id: 3 };
  const grab = { ...(await centre('#grab')), id: 4 };
  const touch = (type: string, touchPoints: object[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as any);

  await touch('touchStart', [{ ...stick, x: 150 }]);
  await touch('touchMove', [stick]);
  await touch('touchStart', [stick, jump]);
  await page.waitForFunction(() => (window as any).__awv.state.charge === 1);
  expect(await awv(page, 'air')).toBe(false);
  expect(await awv(page, 'heading')).toBeGreaterThan(0.2);
  // ジャンプの指だけを離す。スティックの指は残り、ボタンの指だけが外れる
  await touch('touchEnd', [jump]);
  await page.waitForFunction(() => (window as any).__awv.state.air);
  await expect(page.locator('#stick')).toBeVisible();
  await expect(page.locator('#jump')).not.toHaveClass(/on/);
  await touch('touchStart', [stick, spin, grab]);
  await page.waitForFunction(() => (window as any).__awv.state.grab && (window as any).__awv.state.spin > 1);
  await page.screenshot({ path: 'test-results/air.png' });
  await touch('touchEnd', []);
  await page.waitForFunction(() => !(window as any).__awv.state.air);
});

test('キーボードのスペース・D・Fで技が出る', async ({ page }) => {
  await page.goto('./');
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 1, null, { timeout: 30_000 });
  await page.keyboard.down('Space');
  await page.waitForFunction(() => (window as any).__awv.state.charge === 1);
  await page.keyboard.up('Space');
  await page.keyboard.down('d');
  await page.keyboard.down('f');
  await page.waitForFunction(() => (window as any).__awv.state.grab && (window as any).__awv.state.spin > 1);
});
