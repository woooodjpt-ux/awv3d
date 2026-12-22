import { CONFIG } from './config.ts';

export interface Input {
  steer: number; // -1（左）〜 1（右）
  lean: number; // -1（ブレーキ）〜 1（前かがみ）
}

export interface State {
  x: number;
  d: number; // 下った距離
  heading: number; // 0 が真下、正が右
  speed: number;
  time: number;
}

export const createState = (): State => ({ x: 0, d: 0, heading: 0, speed: CONFIG.startSpeed, time: 0 });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function step(s: State, input: Input, dt: number): void {
  const steer = clamp(input.steer, -1, 1);
  const lean = clamp(input.lean, -1, 1);
  const turn = steer * CONFIG.turnRate * dt;
  s.heading = clamp(s.heading + turn, -CONFIG.maxHeading, CONFIG.maxHeading);
  // 指を離すと、ゆっくり真下を向く
  if (Math.abs(steer) < 0.05) s.heading *= Math.exp(-0.7 * dt);

  const tuck = Math.max(0, lean);
  const drag = CONFIG.drag + (CONFIG.tuckDrag - CONFIG.drag) * tuck;
  const accel =
    CONFIG.gravity * (Math.sin(CONFIG.slope) * Math.cos(s.heading) - CONFIG.friction * Math.cos(CONFIG.slope)) -
    drag * s.speed * s.speed -
    Math.max(0, -lean) * CONFIG.brake;
  s.speed += accel * dt - Math.abs(turn) * s.speed * CONFIG.turnScrub;
  s.speed = Math.max(CONFIG.minSpeed, s.speed);

  s.x += Math.sin(s.heading) * s.speed * dt;
  s.d += Math.cos(s.heading) * s.speed * dt;
  if (Math.abs(s.x) > CONFIG.maxX) {
    s.x = clamp(s.x, -CONFIG.maxX, CONFIG.maxX);
    s.heading *= Math.exp(-6 * dt);
  }
  s.time += dt;
}
