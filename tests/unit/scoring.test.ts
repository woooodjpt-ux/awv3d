import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config.ts';
import { course } from '../../src/game/course.ts';
import { createScore, judge, total, track } from '../../src/game/scoring.ts';
import { createState, step, type Input } from '../../src/game/sim.ts';
import { cleanName } from '../../src/game/storage.ts';
import { heightAt } from '../../src/game/terrain.ts';

const DT = 1 / 120;
const none: Input = { steer: 0, lean: 0, jump: false, spin: false, grab: false };

/** 道をたどりながら、跳べるときに跳んで技を出す */
const run = (style: { hop: boolean; spin: number; grab: boolean; lean: number }) => {
  const s = createState();
  const p = createScore();
  let air = 0;
  let last = 0;
  let falls = 0;
  while (!p.done && s.time < 900) {
    const ahead = 6 + s.speed * 0.45;
    const want = Math.atan2(course.lane(s.d + ahead) - s.x, ahead);
    air = s.air ? air + DT : 0;
    step(s, {
      steer: Math.max(-1, Math.min(1, (want - s.heading) * 5)),
      lean: style.lean,
      jump: style.hop && !s.air && s.charge < 1,
      spin: air > 0 && air < style.spin,
      grab: style.grab && air > 0.1,
    }, DT);
    track(p, s, DT);
    expect(total(p)).toBeGreaterThanOrEqual(last); // 点は絶対に減らない
    last = total(p);
    falls = p.falls;
  }
  return { s, p, falls };
};

/** 空中に置いて、着地させる */
const drop = (p = createScore(), extra: object = {}, input = none) => {
  const s = createState();
  Object.assign(s, { d: 40, y: heightAt(0, 40) + 1, air: true, speed: 15, ...extra });
  p.wasAir = true;
  while (s.air) {
    step(s, input, DT);
    track(p, s, DT);
  }
  return { s, p };
};

describe('点', () => {
  it('技の名前と点', () => {
    expect(judge(0, 0)).toBeNull();
    expect(judge(0, 0.1)).toBeNull();
    expect([1, 2, 3, 4, 5].map((h) => judge(h, 0))).toEqual([
      { name: '半回転', points: 100 }, { name: '1回転', points: 300 }, { name: '1回転半', points: 600 },
      { name: '2回転', points: 1000 }, { name: '2回転半', points: 1500 },
    ]);
    expect(judge(0, 1)).toEqual({ name: 'グラブ', points: 300 });
    expect(judge(2, 1)).toEqual({ name: '1回転＋グラブ', points: 900 });
  });

  it('決めるたびに倍率が0.5ずつ上がり、5倍で止まる', () => {
    const p = createScore();
    for (let i = 0; i < 12; i++) {
      expect(p.mult).toBe(Math.min(5, 1 + i * 0.5));
      drop(p, { spin: Math.PI * 2 });
      expect(p.trick!.points).toBe(300 * Math.min(5, 1 + i * 0.5));
    }
  });

  it('ただ跳んだだけでは点も倍率も変わらない', () => {
    const { p } = drop();
    expect([p.tricks, p.mult, p.trickCount]).toEqual([0, 1, 0]);
  });

  it('転ぶと倍率が1に戻り、その技の点は入らず、持っている点は減らない', () => {
    const p = createScore();
    drop(p, { spin: Math.PI * 2 });
    drop(p, { spin: Math.PI * 2 });
    const before = p.tricks;
    const { s } = drop(p, { spin: Math.PI / 2, late: true, reckless: true });
    expect(s.crash).toBeGreaterThan(0);
    expect([p.mult, p.tricks, p.falls, p.lost]).toEqual([1, before, 1, 2]);
  });

  it('10秒何も決めないと1段だけ下がる', () => {
    const p = createScore();
    p.mult = 3;
    const s = createState();
    for (let i = 0; i < 9.9 / DT; i++) track(p, s, DT);
    expect(p.mult).toBe(3);
    for (let i = 0; i < 0.2 / DT; i++) track(p, s, DT);
    expect(p.mult).toBe(2.5);
  });

  it('旗門は1つ50点、全部で+500点。倍率がかかる', () => {
    const p = createScore();
    const s = createState();
    p.mult = 2;
    for (let n = 1; n <= CONFIG.gates; n++) {
      Object.assign(s, { gate: n, passed: n, gateOk: true });
      track(p, s, DT);
    }
    expect(p.gates).toBe((CONFIG.gates * 50 + 500) * 2);
    Object.assign(s, { gate: CONFIG.gates + 1, passed: 0, gateOk: false });
    track(p, s, DT);
    expect(p.gateGain).toBe(0);
  });

  it('空中でゴールしても、着地した技まで数えて、点が確定したら動かない', () => {
    const { p, s } = drop(createScore(), { d: CONFIG.goal - 2, y: heightAt(0, CONFIG.goal - 2) + 1, spin: Math.PI * 2, time: 119.5 });
    expect(s.finish).toBeGreaterThan(0);
    expect(p.done).toBe(true);
    expect(p.tricks).toBe(300);
    expect(p.time).toBe(30 * 30);
    expect(p.distance).toBe(CONFIG.goal);
    const end = total(p);
    for (let i = 0; i < 600; i++) {
      step(s, none, DT);
      track(p, s, DT);
    }
    expect(total(p)).toBe(end);
  });

  it('滑り通すと、技を出すほど点が高い', () => {
    const plain = run({ hop: false, spin: 0, grab: false, lean: 0 });
    const some = run({ hop: false, spin: 0.6, grab: true, lean: 0 });
    const lots = run({ hop: true, spin: 0.6, grab: true, lean: 0 });
    const fast = run({ hop: false, spin: 0, grab: false, lean: 1 });
    if (process.env.SHOW)
      for (const [n, r] of Object.entries({ plain, some, lots, fast }))
        process.stdout.write(`RUN ${n} ${JSON.stringify({ t: r.s.finish.toFixed(1), total: total(r.p), d: r.p.distance, tricks: r.p.tricks, n: r.p.trickCount, gates: r.p.gates, time: r.p.time, best: r.p.best, falls: r.falls })}\n`);
    expect(plain.p.tricks).toBe(0);
    expect(total(plain.p)).toBeGreaterThan(CONFIG.goal);
    expect(total(some.p)).toBeGreaterThan(total(plain.p));
    expect(fast.p.time).toBeGreaterThan(plain.p.time);
  });
});

describe('名前', () => {
  it('見える文字がなければ空、長ければ10文字まで', () => {
    for (const blank of ['', '  ', '　', '\u200b\u200b']) expect(cleanName(blank)).toBe('');
    expect(cleanName(' ゆう  だい ')).toBe('ゆう だい');
    expect(cleanName('あいうえおかきくけこさ')).toBe('あいうえおかきくけこ');
    expect(cleanName('🏂'.repeat(12))).toBe('🏂'.repeat(10));
  });
});
