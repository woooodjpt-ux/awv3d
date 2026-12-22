import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config.ts';
import { buildCourse, course, useCourse } from '../../src/game/course.ts';
import { createState, step, type Input, type State } from '../../src/game/sim.ts';
import { heightAt } from '../../src/game/terrain.ts';

const DT = 1 / 120;
const none: Input = { steer: 0, lean: 0, jump: false, spin: false, grab: false };

/** 通れる道をたどる自動操縦 */
const pilot = (s: State, lean: number): Input => {
  const ahead = 6 + s.speed * 0.45;
  const want = Math.atan2(course.lane(s.d + ahead) - s.x, ahead);
  return { ...none, lean, steer: Math.max(-1, Math.min(1, (want - s.heading) * 5)) };
};
const ride = (lean: (d: number) => number) => {
  const s = createState();
  let crashes = 0;
  let flights = 0;
  let airTime = 0;
  let longest = 0;
  while (!s.finish && s.time < 900) {
    const { crash, air } = s;
    step(s, pilot(s, lean(s.d)), DT);
    if (s.crash > 0 && crash === 0) crashes++;
    if (s.air && !air) flights++;
    airTime = s.air ? airTime + DT : 0;
    longest = Math.max(longest, airTime);
  }
  return { s, crashes, flights, longest };
};

afterEach(() => useCourse(CONFIG.seed));

describe('コース', () => {
  it('同じシードなら同じ、違うシードなら違う', () => {
    const plain = (n: number) => JSON.stringify(buildCourse(n));
    expect(plain(3)).toBe(plain(3));
    expect(plain(3)).not.toBe(plain(4));
  });

  it('シード1〜50のどれも、どの速さでも、ぶつからずにゴールできる', () => {
    for (let seed = 1; seed <= 50; seed++) {
      useCourse(seed);
      expect(course.kickers.length, `シード${seed}の台`).toBeGreaterThan(7);
      expect(course.obstacles.length, `シード${seed}の障害物`).toBeGreaterThan(90);
      // 台でいっぱいまでためて跳んでも、木や岩のある所まで飛ばない
      for (const k of course.kickers) {
        const s = createState();
        Object.assign(s, { x: k.x, d: k.d - 1, y: heightAt(k.x, k.d - 1), speed: 29, charge: 1 });
        while (!s.air || s.d < k.d + 3) step(s, { ...none, jump: true, lean: 1 }, DT);
        while (s.air) step(s, none, DT);
        expect(s.d, `シード${seed} 台${k.d}`).toBeLessThan(k.d + CONFIG.kickerLength + CONFIG.landing);
        expect(s.crash).toBe(0);
      }
      const styles = [() => 0, () => 1, (d: number) => (Math.floor(d / 60) % 2 ? -0.5 : 1)];
      for (const [i, lean] of styles.entries()) {
        const r = ride(lean);
        expect(r.s.finish, `シード${seed} 滑り方${i} ゴール`).toBeGreaterThan(0);
        expect(r.crashes, `シード${seed} 滑り方${i} 転倒`).toBe(0);
        expect(r.flights).toBe(course.kickers.length);
      }
    }
  }, 60_000);

  it('旗門は3区間あり、普通の速さなら全部通れて、真っすぐだと外す', () => {
    for (let seed = 1; seed <= 50; seed++) {
      useCourse(seed);
      expect(course.gates.length).toBe(CONFIG.gates * 3);
      expect(ride(() => 0).s.gatesPassed, `シード${seed}`).toBe(CONFIG.gates * 3);
    }
    useCourse(1);
    const s = createState();
    const first = course.gates[0]!;
    Object.assign(s, { x: first.x, d: first.d - 3, y: heightAt(first.x, first.d - 3), speed: 20 });
    while (s.gate < CONFIG.gates) step(s, none, DT);
    expect(s.passed).toBeLessThan(CONFIG.gates);
    expect(s.passed).toBeGreaterThan(0);
    expect(s.crash).toBe(0);
  });

  it('普通に滑ると2〜3分でゴールする', () => {
    const { s, longest } = ride(() => 0);
    expect(s.finish).toBeGreaterThan(120);
    expect(s.finish).toBeLessThan(180);
    expect(longest).toBeGreaterThan(1.6);
    expect(longest).toBeLessThan(3);
  });

  it('よけずに真っすぐ滑るとぶつかる', () => {
    let hits = 0;
    for (let seed = 1; seed <= 10; seed++) {
      useCourse(seed);
      const s = createState();
      while (!s.finish) {
        const before = s.crash;
        step(s, none, DT);
        if (s.crash > 0 && before === 0) hits++;
      }
    }
    expect(hits).toBeGreaterThan(20);
  });
});

describe('木と岩', () => {
  const crashInto = (kind: 'tree' | 'rock', offset: number, y = 0) => {
    useCourse(1);
    const o = course.obstacles.find((q) => q.kind === kind)!;
    course.obstacles.splice(0, Infinity, o);
    course.kickers.length = 0;
    const s = createState();
    Object.assign(s, { x: o.x + offset, d: o.d - 5, speed: 20 });
    s.y = heightAt(s.x, s.d) + y;
    if (y) Object.assign(s, { air: true, vy: -4 });
    for (let i = 0; i < 0.4 / DT && !s.crash; i++) step(s, none, DT);
    return { o, s };
  };
  it('ぶつかると転び、すり抜けず、また滑り出す', () => {
    for (const kind of ['tree', 'rock'] as const)
      for (const offset of [0, 0.3, -0.3]) {
        const { o, s } = crashInto(kind, offset);
        expect(s.crash).toBeGreaterThan(0);
        expect(s.speed).toBeLessThan(10);
        for (let i = 0; i < 4 / DT; i++) {
          step(s, none, DT);
          expect(Math.hypot(s.x - o.x, s.d - o.d)).toBeGreaterThan(o.r);
        }
        expect(s.crash).toBe(0);
        expect(s.d).toBeGreaterThan(o.d + 3);
      }
  });
  it('岩は高く跳べば越えられる', () => {
    expect(crashInto('rock', 0, 3.5).s.crash).toBe(0);
  });
});

describe('ゴール', () => {
  it('ゴールしたら自動で止まり、時間が決まる', () => {
    const s = createState();
    Object.assign(s, { d: CONFIG.goal - 5, y: heightAt(0, CONFIG.goal - 5), speed: 24 });
    for (let i = 0; i < 12 / DT; i++) step(s, { ...none, lean: 1, jump: true }, DT);
    expect(s.finish).toBeGreaterThan(0);
    expect(s.finish).toBeLessThan(1);
    expect(s.speed).toBe(0);
    expect(s.air).toBe(false);
  });
});
