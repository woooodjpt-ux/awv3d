import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config.ts';
import { buildCourse, course, useCourse, useStage } from '../../src/game/course.ts';
import { createState, step, type Input, type State } from '../../src/game/sim.ts';
import { findStage, stage, STAGES } from '../../src/game/stages.ts';
import { baseAt, heightAt } from '../../src/game/terrain.ts';

const DT = 1 / 120;
const none: Input = { steer: 0, lean: 0, jump: false, spin: false, grab: false };
beforeAll(() => useStage('night'));
afterAll(() => useStage('day'));

/** 通れる道をたどる自動操縦 */
const pilot = (s: State, lean: number): Input => {
  const ahead = 6 + s.speed * 0.45;
  const want = Math.atan2(course.lane(s.d + ahead) - s.x, ahead);
  return { ...none, lean, steer: Math.max(-1, Math.min(1, (want - s.heading) * 5)) };
};
const ride = (lean: (d: number) => number) => {
  const s = createState();
  let crashes = 0;
  while (!s.finish && s.time < 900) {
    const { crash } = s;
    step(s, pilot(s, lean(s.d)), DT);
    if (s.crash > 0 && crash === 0) crashes++;
  }
  return { s, crashes };
};

describe('ナイター', () => {
  it('朝の雪山とは別の並びと雪面で、台とレールが多い', () => {
    const day = buildCourse(1, findStage('day'));
    const night = buildCourse(1, findStage('night'));
    expect(night.rails.length).toBeGreaterThanOrEqual(day.rails.length * 2);
    expect(night.kickers.length).toBeGreaterThanOrEqual(day.kickers.length);
    expect(night.obstacles.length).toBeLessThan(day.obstacles.length);
    const here = baseAt(3, 500);
    useStage('day');
    expect(baseAt(3, 500)).not.toBe(here);
    useStage('night');
    expect(stage.id).toBe('night');
  });

  it('シード1〜50のどれも、どの速さでも、ぶつからずにゴールできる', () => {
    for (let seed = 1; seed <= 50; seed++) {
      useCourse(seed);
      expect(course.kickers.length, `シード${seed}の台`).toBeGreaterThan(7);
      expect(course.rails.length, `シード${seed}のレール`).toBeGreaterThan(7);
      expect(course.gates.length).toBe(CONFIG.gates);
      for (const r of course.rails)
        for (const o of course.obstacles) if (o.d > r.d - 20 && o.d < r.d + CONFIG.railLength + 20) expect(Math.abs(o.x - r.x) - o.r).toBeGreaterThan(3);
      for (const k of course.kickers) {
        const s = createState();
        Object.assign(s, { x: k.x, d: k.d - 1, y: heightAt(k.x, k.d - 1), speed: 29, charge: 1 });
        while (!s.air || s.d < k.d + 3) step(s, { ...none, jump: true, lean: 1 }, DT);
        while (s.air) step(s, none, DT);
        expect(s.d, `シード${seed} 台${k.d}`).toBeLessThan(k.d + CONFIG.kickerLength + CONFIG.landing);
        expect(s.crash).toBe(0);
      }
      for (const [i, lean] of [() => 0, () => 1, (d: number) => (Math.floor(d / 60) % 2 ? -0.5 : 1)].entries()) {
        const r = ride(lean);
        expect(r.s.finish, `シード${seed} 滑り方${i} ゴール`).toBeGreaterThan(0);
        expect(r.crashes, `シード${seed} 滑り方${i} 転倒`).toBe(0);
      }
    }
    useCourse();
  }, 60_000);

  it('2〜3分でゴールし、旗門も全部通れる', () => {
    const { s } = ride(() => 0);
    expect(s.finish).toBeGreaterThan(120);
    expect(s.finish).toBeLessThan(180);
    expect(s.gatesPassed).toBe(CONFIG.gates);
  });

  it('どのレールも、近くで跳べば乗れて、転ばない', () => {
    let on = 0;
    let n = 0;
    for (const r of course.rails)
      for (const before of [4, 9, 14])
        for (const side of [-3, 0, 3])
          for (const speed of [12, 18, 26]) {
            const s = createState();
            Object.assign(s, { x: r.x + side, d: r.d - before, y: heightAt(r.x + side, r.d - before), speed, charge: 0.5 });
            let rode = 0;
            for (let t = 0; t < 12; t += DT) {
              step(s, none, DT);
              if (s.rail >= 0) rode = Math.max(rode, s.railTime);
              if (!s.air && s.rail < 0) break;
            }
            n++;
            if (rode > CONFIG.score.railMinTime) on++;
            expect(s.crash).toBe(0);
          }
    expect(on / n).toBeGreaterThan(0.93);
  });
});

describe('ステージ', () => {
  it('保存先とランキングの置き場が、ステージごとに別で、前からの名前は変わらない', () => {
    for (const key of ['id', 'name', 'best', 'sent', 'board'] as const) expect(new Set(STAGES.map((s) => s[key])).size).toBe(STAGES.length);
    expect(STAGES[0]).toMatchObject({ id: 'day', best: 'awv3d_best', sent: 'awv3d_sent', board: 'scores' });
    expect(findStage('なにか').id).toBe('day');
    expect(findStage(null).id).toBe('day');
  });
});
