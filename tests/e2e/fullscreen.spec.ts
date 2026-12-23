import { expect, test } from '@playwright/test';

const open = async (page: import('@playwright/test').Page, standalone: boolean, canFull: boolean) => {
  await page.addInitScript(
    ([alone, full]) => {
      localStorage.setItem('awv3d_name', 'テスト');
      Object.defineProperty(Navigator.prototype, 'standalone', { value: alone, configurable: true });
      Object.defineProperty(Document.prototype, 'fullscreenEnabled', { value: full, configurable: true });
      Element.prototype.requestFullscreen = async () => void ((window as unknown as { asked: number }).asked = 1);
    },
    [standalone, canFull],
  );
  await page.goto('./?q=low');
  await page.locator('#loading').waitFor({ state: 'detached' });
};
const asked = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { asked?: number }).asked ?? 0);

test.use({ viewport: { width: 874, height: 292 }, hasTouch: true, isMobile: true });

test('iPhone の Safari では、ホーム画面に追加するやり方が出る', async ({ page }) => {
  await open(page, false, false);
  await page.locator('#full').click();
  await expect(page.locator('#guide')).toBeVisible();
  await page.locator('#guide-close').click();
  await expect(page.locator('#guide')).toBeHidden();
  await page.locator('#start').click();
  await expect(page.locator('#jump')).toBeVisible();
  expect(await asked(page)).toBe(0);
});

test('ホーム画面から開いたときは、全画面のボタンを出さない', async ({ page }) => {
  await open(page, true, false);
  await expect(page.locator('#start')).toBeVisible();
  await expect(page.locator('#full')).toBeHidden();
});

test('全画面にできる機種は「滑る」で全画面になる', async ({ page }) => {
  await open(page, false, true);
  await page.locator('#start').click();
  await expect.poll(() => asked(page)).toBe(1);
});

test('ホーム画面に追加するための情報とアイコンがそろっている', async ({ page, request }) => {
  await open(page, false, false);
  const url = await page.evaluate(() => (document.querySelector('link[rel=manifest]') as HTMLLinkElement).href);
  const m = await (await request.get(url)).json();
  expect(m.orientation).toBe('landscape');
  const icons = [...m.icons.map((i: { src: string }) => new URL(i.src, url).href), await page.evaluate(() => (document.querySelector('link[rel=apple-touch-icon]') as HTMLLinkElement).href)];
  for (const i of icons) expect((await request.get(i)).headers()['content-type']).toContain('image/png');
});

test('iPhone の不具合で画面が短いときだけ、直し方を知らせる', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Screen.prototype, 'width', { get: () => 402, configurable: true });
    Object.defineProperty(Screen.prototype, 'height', { get: () => 874, configurable: true });
  });
  await page.setViewportSize({ width: 874, height: 340 });
  await open(page, true, false);
  await expect(page.locator('#tilt')).toBeVisible();
  await page.setViewportSize({ width: 402, height: 874 }); // たてにして
  await page.setViewportSize({ width: 874, height: 402 }); // 横に戻す
  await expect(page.locator('#tilt')).toBeHidden();
  const box = await page.locator('#view').boundingBox();
  expect(box).toMatchObject({ width: 874, height: 402 });
  expect(await page.evaluate(() => { const c = document.getElementById('view') as HTMLCanvasElement; return c.width / c.height; })).toBeCloseTo(874 / 402, 1);
});
