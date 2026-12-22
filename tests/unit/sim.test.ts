import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/game/config.ts';
import { createState, step, type Input, type State } from '../../src/game/sim.ts';
import { heightAt } from '../../src/game/terrain.ts';

const run = (input: Input, seconds: number, s: State = createState()) => {
  for (let i = 0; i < seconds * 120; i++) step(s, input, 1 / 120);
  return s;
};
const none = { steer: 0, lean: 0 };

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

describe('雪面', () => {
  it('下るほど低くなる', () => {
    expect(heightAt(0, 500)).toBeLessThan(heightAt(0, 0) - 100);
  });
});
