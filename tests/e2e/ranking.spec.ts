import { expect, test, type Page } from '@playwright/test';

/** にせの共有ノート */
async function book(page: Page, scores: Record<string, { name: string; score: number }>, net = { down: false }) {
  const puts: { id: string; name: string; score: number }[] = [];
  await page.route('https://ranking.test/**', async (route) => {
    if (net.down) return route.abort();
    const req = route.request();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (req.method() === 'PUT') {
      const id = req.url().match(/scores\/([0-9a-f]{24})\.json$/)![1]!;
      scores[id] = req.postDataJSON();
      puts.push({ id, ...scores[id]! });
      return route.fulfill({ json: scores[id], headers });
    }
    expect(new URL(req.url()).searchParams.get('orderBy')).toBe('"score"');
    return route.fulfill({ json: scores, headers });
  });
  return { puts, net };
}
const goal = (page: Page) => page.evaluate(() => Object.assign((window as any).__awv.state, { x: 0, d: 3390, y: -1e4, heading: 0, speed: 20 }));

test('ゴールすると点が自動で送られ、ランキングに名前と点が並ぶ', async ({ page }) => {
  const { puts } = await book(page, { a: { name: 'ゆき', score: 52000 }, b: { name: '<b>けん</b>', score: 1200 } });
  await page.goto('./');
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 0.3);
  await goal(page);
  await page.locator('#to-home').tap();
  await expect.poll(() => puts.length).toBe(1);
  expect(puts[0]!.name).toBe('テスト');
  expect(puts[0]!.score).toBeGreaterThan(3000);

  await page.locator('#show-ranking').tap();
  const rows = page.locator('#ranks li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveText('1ゆき52,000');
  await expect(rows.nth(1)).toHaveText(`2テスト${puts[0]!.score.toLocaleString()}`);
  await expect(rows.nth(1)).toHaveClass(/me/);
  await expect(rows.nth(2)).toContainText('<b>けん</b>'); // 名前は文字のまま出す
  await page.keyboard.press('Enter'); // 閉じるだけで、滑り出さない
  await expect(page.locator('#ranking')).toBeHidden();
  await expect(page.locator('#start')).toBeVisible();

  // 名前を変えると、点はそのままで名前だけ変わる
  await page.locator('#home-rename').tap();
  await page.locator('#name').fill('はるか');
  await page.locator('#naming button').tap();
  await expect.poll(() => puts.length).toBe(2);
  expect(puts[1]).toEqual({ ...puts[0], name: 'はるか' });
});

test('つながらなくても遊べて、あとでつながったときに点を送る', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { puts, net } = await book(page, {}, { down: true });
  await page.goto('./');
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 0.3);
  await goal(page);
  await page.locator('#to-home').tap();
  await page.locator('#show-ranking').tap();
  await expect(page.locator('#rank-note')).toContainText('つながりませんでした');
  net.down = false;
  await page.locator('#rank-again').tap();
  await expect(page.locator('#ranks li')).toHaveCount(1);
  expect(puts.length).toBe(1);
  await page.locator('#rank-close').tap();
  await expect(page.locator('#start')).toBeVisible();
  expect(errors).toEqual([]);
});
