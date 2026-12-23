import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { blend, lookOf, solve, type Pose } from '../../src/view/pose.ts';

const still: Pose = { steer: 0, bank: 0, tuck: 0, brake: 0, bob: 0, crouch: 0, air: 0, grab: 0, fall: 0, flail: 0, rise: 0, back: 0, spin: 0, time: 0 };
const body = (p: Partial<Pose>) => {
  const pose = { ...still, ...p };
  return solve(blend(pose), lookOf(pose));
};
const gapTo = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => {
  const ab = b.clone().sub(a);
  const t = Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq())));
  return p.distanceTo(a.clone().addScaledVector(ab, t));
};
/** 腕が、体・太もも・頭・リュックに入っている深さ（m） */
const depth = (p: Partial<Pose>) => {
  const r = body(p);
  let deep = 0;
  for (const s of [r.f, r.b]) {
    const on = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);
    const points: [THREE.Vector3, number][] = [
      [on(s.shoulder, s.elbow, 0.75), 0.066], [s.elbow, 0.07], [on(s.elbow, s.wrist, 0.35), 0.064], [on(s.elbow, s.wrist, 0.7), 0.06], [s.wrist, 0.05], [s.tip, 0.04],
    ];
    for (const [q, thick] of points) for (const part of r.parts) deep = Math.max(deep, thick + part.r - gapTo(q, part.a, part.b));
  }
  return deep;
};

describe('YUUDAIの体', () => {
  it('どの姿勢でも、腕が体に食い込まない', () => {
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const some = (rate: number) => (rnd() < rate ? rnd() : 0);
    const n = 3000;
    let bad = 0;
    let worst = 0;
    for (let i = 0; i < n; i++) {
      const d = depth({
        steer: rnd() * 2 - 1, tuck: some(0.5), brake: some(0.2), crouch: some(0.5), air: some(0.5), grab: some(0.3),
        back: some(0.4), fall: some(0.1), rise: some(0.1), spin: rnd() * 2 - 1, time: rnd() * 50,
      });
      if (d > 0.03) bad++;
      worst = Math.max(worst, d);
    }
    if (process.env.SHOW) process.stdout.write(`POSE bad ${((bad / n) * 100).toFixed(2)}% worst ${(worst * 100).toFixed(1)}cm\n`);
    expect(bad / n).toBeLessThan(0.01);
    expect(worst).toBeLessThan(0.06);
  });

  it('姿勢が少しずつ変わるとき、ひじや手が急に飛ばない', () => {
    const paths: ((t: number) => Partial<Pose>)[] = [
      (t) => ({ crouch: t }), (t) => ({ tuck: t }), (t) => ({ steer: t * 2 - 1 }), (t) => ({ air: 1, grab: t }), (t) => ({ air: 1, spin: t * 2 - 1 }),
      (t) => ({ back: t }), (t) => ({ back: t, crouch: 0.6 }), (t) => ({ crouch: 1 - t, air: t }), (t) => ({ fall: 1 - t, rise: t }), (t) => ({ rise: 1 - t }), (t) => ({ tuck: 1, crouch: t }),
    ];
    paths.forEach((path, n) => {
      let last = body(path(0));
      let jump = 0;
      for (let i = 1; i <= 200; i++) {
        const now = body(path(i / 200));
        for (const s of ['f', 'b'] as const) for (const j of ['elbow', 'wrist'] as const) jump = Math.max(jump, now[s][j].distanceTo(last[s][j]));
        last = now;
      }
      if (process.env.SHOW) process.stdout.write(`JUMP ${n} ${(jump * 100).toFixed(1)}cm\n`);
      expect(jump, `動き${n}`).toBeLessThan(0.05);
    });
  });
});
