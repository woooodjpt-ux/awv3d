import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config.ts';
import { course, useCourse } from '../../src/game/course.ts';
import { createState, step, type Input } from '../../src/game/sim.ts';

const none: Input = { steer: 0, lean: 0, jump: false, spin: false, grab: false };
const DT = 1 / 120;
beforeAll(() => {
  course.obstacles.length = course.kickers.length = 0;
});
afterAll(() => useCourse(CONFIG.seed));

/** いろいろな長さで回転を押し、転んだ割合を調べる。early は、着地の何秒前に離すか（0 なら着地まで押しっぱなし） */
const falls = (early: number) => {
  let n = 0;
  let crashed = 0;
  for (let start = 0; start < 1; start += 0.02)
    for (const charge of [0.3, 0.6, 1]) {
      const fly = (until: number) => {
        const s = createState();
        for (let i = 0; i < 4 / DT; i++) step(s, none, DT);
        s.charge = charge;
        step(s, none, DT);
        let t = 0;
        for (; s.air; t += DT) step(s, { ...none, spin: t > start * 0.8 && t < until }, DT);
        return { t, s };
      };
      const total = fly(99).t;
      if (start * 0.8 > total - early - 0.1) continue;
      n++;
      if (fly(total - early).s.crash > 0) crashed++;
    }
  return crashed / n;
};

describe('着地の補正', () => {
  it('着地の少し前に離せばほとんど転ばず、押しっぱなしだとときどき転ぶ', () => {
    expect(falls(0.4)).toBeLessThan(0.05);
    expect(falls(0.2)).toBeLessThan(0.25);
    expect(falls(0)).toBeGreaterThan(0.25);
    expect(falls(0)).toBeLessThan(0.5);
  });
  it('横向きで着く勢いで回し続けたら、着地寸前に離しても転ぶ', () => {
    for (const spin of [1.4, 1.57, 1.7, 4.6]) {
      const s = createState();
      Object.assign(s, { air: true, y: s.y + 0.6, vy: -9, spinDir: 1, spin, speed: 18 });
      step(s, { ...none, spin: true }, DT);
      while (s.air) step(s, none, DT);
      expect(s.crash, `向き${spin}`).toBeGreaterThan(0);
    }
  });
});
