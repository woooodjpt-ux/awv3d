import { expect, test, type Page } from '@playwright/test';

/** にせの共有ノート。置き場ごとに分けて覚える */
async function books(page: Page, data: Record<string, Record<string, { name: string; score: number }>>) {
  const puts: { board: string; name: string; score: number }[] = [];
  await page.route('https://ranking.test/**', async (route) => {
    const req = route.request();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, PUT' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const [, board, id] = req.url().match(/ranking\.test\/(\w+?)(?:\/([0-9a-f]{24}))?\.json/)!;
    if (req.method() === 'PUT') {
      (data[board!] ??= {})[id!] = req.postDataJSON();
      puts.push({ board: board!, ...req.postDataJSON() });
      return route.fulfill({ json: req.postDataJSON(), headers });
    }
    return route.fulfill({ json: data[board!] ?? null, headers });
  });
  return puts;
}
const pick = (page: Page, box: string, name: string) => page.locator(`${box} button`, { hasText: name });
const ride = async (page: Page) => {
  await page.locator('#start').click();
  await page.waitForFunction(() => (window as any).__awv?.state.time > 0.3);
};
const goal = (page: Page) => page.evaluate(() => Object.assign((window as any).__awv.state, { x: 0, d: 3390, y: -1e4, heading: 0, speed: 20 }));

test('ナイターを選んで滑ると、自己ベストとランキングが朝と別に残る', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
  await page.addInitScript(() => localStorage.getItem('awv3d_best') ?? localStorage.setItem('awv3d_best', '43210'));
  const puts = await books(page, { scores: { a: { name: 'あさ', score: 99000 } }, scores_night: { b: { name: 'よる', score: 88000 } } });
  await page.goto('./');
  await expect(pick(page, '#stages', '朝の雪山')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#home-best')).toHaveText('自己ベスト 43,210');
  await expect.poll(() => puts.length).toBe(1);
  expect(puts[0]).toEqual({ board: 'scores', name: 'テスト', score: 43210 });

  await pick(page, '#stages', 'ナイター').tap();
  await page.waitForFunction(() => (window as any).__awv?.stage === 'night');
  await expect(pick(page, '#stages', 'ナイター')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#home-best')).toHaveText('');
  await ride(page);
  await goal(page);
  await expect(page.locator('#where')).toHaveText('ナイター');
  await expect(page.locator('#best')).toHaveText('はじめての記録！');
  await expect.poll(() => puts.length).toBe(2);
  expect(puts[1]!.board).toBe('scores_night');
  expect(await page.evaluate(() => localStorage.getItem('awv3d_best'))).toBe('43210');
  expect(await page.evaluate(() => localStorage.getItem('awv3d_best_night'))).toBe(String(puts[1]!.score));

  // ランキングは滑ったステージから開き、切り替えて見られる
  await page.locator('#to-home').tap();
  await page.locator('#show-ranking').tap();
  await expect(page.locator('#ranks li')).toHaveCount(2);
  await expect(page.locator('#ranks li').first()).toHaveText('1よる88,000');
  await pick(page, '#boards', '朝の雪山').tap();
  await expect(page.locator('#ranks li').first()).toHaveText('1あさ99,000');
  await expect(page.locator('#ranks li').nth(1)).toHaveText('2テスト43,210');
  await page.locator('#rank-close').tap();

  // 名前を変えると、両方のランキングの名前が変わる
  await page.locator('#home-rename').tap();
  await page.locator('#name').fill('はるか');
  await page.locator('#naming button').tap();
  await expect.poll(() => puts.length).toBe(4);
  expect(puts.slice(2).map((p) => [p.board, p.name]).sort()).toEqual([['scores', 'はるか'], ['scores_night', 'はるか']]);

  // 選んだステージは、次に開いたときも残る
  await page.reload();
  await page.waitForFunction(() => (window as any).__awv?.stage === 'night');
  expect(errors).toEqual([]);
});

for (const height of [402, 330])
  test(`高さ${height}でも、ホームとランキングのボタンが重ならず、はみ出さない`, async ({ page }) => {
    await books(page, {});
    await page.addInitScript(() => localStorage.setItem('awv3d_best', '43210'));
    await page.setViewportSize({ width: 734, height });
    await page.goto('./');
    await page.waitForFunction(() => (window as any).__awv);
    const check = (box: string) =>
      page.evaluate((box) => {
        const r = [...document.querySelectorAll<HTMLElement>(`${box} button, ${box} h1, ${box} h2, ${box} p`)].filter((e) => e.offsetParent && e.textContent).map((e) => ({ t: e.textContent, ...e.getBoundingClientRect().toJSON() }));
        const bad: string[] = [];
        r.forEach((a, i) => {
          if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) bad.push(`はみ出し ${a.t}`);
          for (const b of r.slice(i + 1)) if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(`重なり ${a.t} と ${b.t}`);
        });
        return bad;
      }, box);
    expect(await check('#home')).toEqual([]);
    await page.locator('#show-ranking').tap();
    await expect(page.locator('#ranks li')).toHaveText('1テスト43,210');
    expect(await check('#board')).toEqual([]);
  });
