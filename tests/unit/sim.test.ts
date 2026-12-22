import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config.ts';
import { createState, misalign, step, type Input, type State } from '../../src/game/sim.ts';
import { course, useCourse } from '../../src/game/course.ts';
import { heightAt } from '../../src/game/terrain.ts';

const run = (part: Partial<Input>, seconds: number, s: State = createState()) => {
  const input: Input = { steer: 0, lean: 0, jump: false, spin: false, grab: false, ...part };
  for (let i = 0; i < seconds * 120; i++) step(s, input, 1 / 120);
  return s;
};
const none = { steer: 0, lean: 0 };

// 滑りと技は、障害物とジャンプ台のない斜面で確かめる
beforeAll(() => {
  course.obstacles.length = course.kickers.length = 0;
});
afterAll(() => useCourse(CONFIG.seed));

describe('滑り', () => {
  it('何もしなくても加速し、速くなりすぎない', () => {
    const s = run(none, 30);
    expect(s.speed).toBeGreaterThan(18);
    expect(s.speed * 3.6).toBeLessThan(100);
  });
  it('右に倒すと右へ、左に倒すと左へ曲がる', () => {
    expect(run({ steer: 1, lean: 0 }, 1).x).toBeGreaterThan(1);
    expect(run({ steer: -1, lean: 0 }, 1).x).toBeLessThan(-1);
  });
  it('前かがみは速く、ブレーキは遅い', () => {
    const normal = run(none, 10).speed;
    expect(run({ steer: 0, lean: 1 }, 10).speed).toBeGreaterThan(normal);
    expect(run({ steer: 0, lean: -1 }, 10).speed).toBe(CONFIG.minSpeed);
  });
  it('コースの外には出られない', () => {
    expect(run({ steer: 1, lean: 0 }, 20).x).toBeLessThanOrEqual(CONFIG.maxX);
  });
});

/** ためて跳び、着地するまで進める。air は空中の入力を経過時間で決める */
const jump = (hold: number, air: (t: number) => Partial<Input> = () => ({}), s: State = run(none, 5)) => {
  run({ jump: true }, hold, s);
  run(none, 1 / 120, s);
  const spin0 = s.spin;
  let t = 0;
  let top = 0;
  for (; s.air && t < 5; t += 1 / 120) {
    run(air(t), 1 / 120, s);
    top = Math.max(top, s.y - heightAt(s.x, s.d));
  }
  return { s, t, top, turned: s.spin - spin0 };
};

describe('ジャンプと技', () => {
  it('離すまでは跳ばず、長くためるほど高く長く跳ぶ', () => {
    expect(run({ jump: true }, 2).air).toBe(false);
    const low = jump(0.02);
    const high = jump(1);
    expect(low.top).toBeGreaterThan(0.3);
    expect(high.top).toBeGreaterThan(low.top * 2);
    expect(high.t).toBeGreaterThan(1.2);
    expect(high.t).toBeLessThan(2.3);
  });
  it('回さなければ、どの向きや場所で跳んでも転ばない', () => {
    for (let i = 0; i < 40; i++) {
      const s = run({ steer: Math.sin(i) }, 1, run(none, 1 + i * 0.7));
      expect(jump((i % 8) / 8 + 0.01, undefined, s).s.crash).toBe(0);
    }
  });
  it('1回転をちょうどで止めると成功し、速さが残る', () => {
    const before = run(none, 5).speed;
    const r = jump(1, (t) => ({ spin: t < (Math.PI * 2) / CONFIG.spinRate, grab: true }));
    expect(r.turned).toBeCloseTo(Math.PI * 2, 0);
    expect(r.s.crash).toBe(0);
    expect(r.s.grab).toBe(false);
    expect(r.s.speed).toBeGreaterThan(before * 0.9);
  });
  it('スティックの向きに回る', () => {
    expect(jump(1, () => ({ spin: true, steer: -1 })).turned).toBeLessThan(-3);
    expect(jump(1, () => ({ spin: true, steer: 1 })).turned).toBeGreaterThan(3);
  });
  it('半回転なら後ろ向きのまま滑れる', () => {
    const { s } = jump(1, (t) => ({ spin: t < Math.PI / CONFIG.spinRate }));
    expect(s.crash).toBe(0);
    run(none, 1, s);
    expect(Math.cos(s.spin)).toBeCloseTo(-1, 2);
  });
  it('板が横向きだと転び、少ししてまた滑り出す', () => {
    // 地面のすぐ上で、板が横を向いた瞬間
    const s = run(none, 5);
    Object.assign(s, { air: true, y: s.y + 0.01, vy: -8, spin: Math.PI / 2 });
    run(none, 0.05, s);
    expect(Math.abs(misalign(s.spin))).toBeGreaterThan(CONFIG.landTolerance);
    expect(s.crash).toBeGreaterThan(0);
    const before = s.speed;
    run({ jump: true }, CONFIG.crashTime * 0.8, s);
    expect(s.crash).toBeGreaterThan(0);
    expect(s.speed).toBeLessThan(before * 0.4);
    run(none, 2, s);
    expect(s.crash).toBe(0);
    expect(s.air).toBe(false);
    expect(Math.cos(s.spin)).toBeCloseTo(1, 2);
    expect(s.speed).toBeGreaterThan(CONFIG.minSpeed);
  });
});

describe('雪面', () => {
  it('下るほど低くなる', () => {
    expect(heightAt(0, 500)).toBeLessThan(heightAt(0, 0) - 100);
  });
});
