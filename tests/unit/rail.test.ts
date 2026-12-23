import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config.ts';
import { course, useCourse } from '../../src/game/course.ts';
import { createScore, judgeRail, track } from '../../src/game/scoring.ts';
import { createState, step, type Input } from '../../src/game/sim.ts';
import { heightAt, railTop } from '../../src/game/terrain.ts';

const DT = 1 / 120;
const none: Input = { steer: 0, lean: 0, jump: false, spin: false, grab: false };
afterEach(() => useCourse(CONFIG.seed));

/** レールの before m 手前、横に side m ずれた所で跳ぶ */
const hop = (index: number, before: number, side: number, speed: number, charge: number, input: (t: number) => Partial<Input> = () => ({})) => {
  const r = course.rails[index]!;
  const s = createState();
  const p = createScore();
  Object.assign(s, { x: r.x + side, d: r.d - before, y: heightAt(r.x + side, r.d - before), speed, charge });
  let rode = 0;
  let t = 0;
  do {
    step(s, { ...none, ...input(t) }, DT);
    track(p, s, DT);
    if (s.rail >= 0) rode = Math.max(rode, s.railTime);
    t += DT;
  } while ((s.air || s.rail >= 0) && t < 12);
  return { s, p, rode };
};

describe('レール', () => {
  it('どのコースにも3本以上あり、まわりに木も岩もない', () => {
    for (let seed = 1; seed <= 50; seed++) {
      useCourse(seed);
      expect(course.rails.length, `シード${seed}`).toBeGreaterThan(2);
      for (const r of course.rails)
        for (const o of course.obstacles) if (o.d > r.d - 20 && o.d < r.d + CONFIG.railLength + 20) expect(Math.abs(o.x - r.x) - o.r).toBeGreaterThan(3);
    }
  });

  it('近くで跳べば、ずれていても吸い寄せられて乗れ、転ばずに降りる', () => {
    let n = 0;
    let on = 0;
    let falls = 0;
    course.rails.forEach((_, i) => {
      for (const before of [3, 6, 10, 14])
        for (const side of [-3, -1.5, 0, 1.5, 3])
          for (const speed of [11, 16, 22, 27])
            for (const charge of [0.1, 0.5, 1]) {
              const r = hop(i, before, side, speed, charge);
              n++;
              if (r.rode > CONFIG.score.railMinTime) on++;
              if (r.s.crash > 0) falls++;
            }
    });
    if (process.env.SHOW) process.stdout.write(`RAIL ${on}/${n} falls ${falls}\n`);
    expect(on / n).toBeGreaterThan(0.93);
    expect(falls).toBe(0);
  });

  it('横に離れすぎているときと、はっきり反対へ倒しているときは乗らない', () => {
    expect(hop(0, 8, 5, 18, 0.5).rode).toBe(0);
    expect(hop(0, 8, 2.5, 18, 0.5, () => ({ steer: 1 })).rode).toBe(0);
  });

  it('レールの上で回転を押すとボードスライドになり、押したまま降りても転ばない', () => {
    let slides = 0;
    for (let hold = 0; hold < 0.9; hold += 0.03) {
      const { s, p } = hop(0, 12, 1, 18, 0.7, (t) => ({ spin: t > hold + 0.5 && t < hold + 1.5 }));
      expect(s.crash, `回転${hold.toFixed(2)}秒`).toBe(0);
      expect(s.rail).toBe(-1);
      if (p.trick?.name === 'ボードスライド' || p.best?.name === 'ボードスライド') slides++;
    }
    expect(slides).toBeGreaterThan(0);
    expect(judgeRail(1, false)).toEqual({ name: 'レール', points: 350 });
    expect(judgeRail(1, true)).toEqual({ name: 'ボードスライド', points: 525 });
  });

  it('途中でためて離すと、跳んで降りる。すぐには乗り直さない', () => {
    const r = course.rails[0]!;
    const { s, rode } = hop(0, 5, 0, 16, 0.3, (t) => ({ jump: t > 0.6 && t < 1.2 }));
    expect(rode).toBeGreaterThan(0.1);
    expect(rode).toBeLessThan(1.3);
    expect(s.d).toBeGreaterThan(r.d + 5);
  });

  it('跳ばずに触れても、転ばずに横へよける', () => {
    const r = course.rails[0]!;
    const s = createState();
    Object.assign(s, { x: r.x, d: r.d - 5, y: heightAt(r.x, r.d - 5), speed: 18 });
    while (s.d < r.d + CONFIG.railLength) {
      step(s, none, DT);
      expect(s.crash).toBe(0);
      expect(s.rail).toBe(-1);
    }
    expect(Math.abs(s.x - r.x)).toBeGreaterThan(0.3);
  });

  it('レールは雪に埋まらない', () => {
    for (const r of course.rails) for (let d = r.d; d < r.d + CONFIG.railLength; d++) expect(railTop(r, d) - heightAt(r.x, d)).toBeGreaterThan(0.25);
  });
});
