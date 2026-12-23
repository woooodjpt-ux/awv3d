import { CONFIG } from './config.ts';
import { hash } from './noise.ts';
import { setStage, stage, type Stage } from './stages.ts';

export interface Kicker { x: number; d: number } // d は坂の始まり。台の先は d + kickerLength
export interface Obstacle { kind: 'tree' | 'rock'; x: number; d: number; s: number; r: number; top: number; turn: number }
export interface Gate { x: number; d: number; run: number; n: number } // run は何番目の区間、n はその中の順番
export interface Rail { x: number; d: number } // d は始まり。終わりは d + railLength
export interface Course { rails: Rail[]; kickers: Kicker[]; gates: Gate[]; obstacles: Obstacle[]; lane(d: number): number }

/**
 * 同じシードなら同じコース。
 * 先に「必ず通れる道」を決め、ジャンプ台はその上に、木と岩はその外に置く
 */
export function buildCourse(seed: number, plan: Stage = stage): Course {
  let n = 0;
  const rnd = () => hash(n++, 7, seed * 31 + 900);
  const points = [{ d: -100, x: 0 }, { d: CONFIG.firstObstacle, x: 0 }];
  const kickers: Kicker[] = [];
  const gates: Gate[] = [];
  const rails: Rail[] = [];
  let feature = 0;
  let run = 0;
  const last = CONFIG.goal - CONFIG.goalClear;
  let d: number = CONFIG.firstObstacle;
  let x = 0;
  let turns = 1; // 次のジャンプ台までに曲がる回数
  while (d < last) {
    if (run < plan.slaloms.length && d > plan.slaloms[run]! * CONFIG.goal) {
      // 旗門の区間：道がポールの間を左右交互に通る
      const mid = x * 0.5;
      const first = rnd() < 0.5 ? -1 : 1;
      d += 34;
      for (let n = 0; n < CONFIG.gates; n++, d += CONFIG.gateGap) {
        x = mid + CONFIG.gateSwing * (n % 2 ? -first : first);
        points.push({ d, x });
        gates.push({ x, d, run, n });
      }
      x = mid;
      points.push({ d, x });
      run++;
      turns = 1;
    } else if (turns-- > 0) {
      const len = 42 + rnd() * 26;
      // 行き過ぎないように、端に近いほど反対側へ戻る
      const way = rnd() * CONFIG.laneMax * 2 > x + CONFIG.laneMax ? 1 : -1;
      x = Math.max(-CONFIG.laneMax, Math.min(CONFIG.laneMax, x + way * len * (0.08 + rnd() * 0.11)));
      d += len;
      points.push({ d, x });
    } else if (plan.features[feature % plan.features.length] === 'rail') {
      const start = d + 24;
      const end = start + CONFIG.railLength + 20;
      if (end > last) break;
      // 道のすぐ横に、道と並べて置く。端に近いときは内側
      const side = x > 6 ? -1 : x < -6 ? 1 : rnd() < 0.5 ? -1 : 1;
      rails.push({ x: x + side * CONFIG.railSide, d: start });
      d = end;
      points.push({ d, x });
      feature++;
      turns = 1 + Math.floor(rnd() * plan.turns);
    } else {
      const start = d + 14;
      const end = start + CONFIG.kickerLength + CONFIG.landing;
      if (end > last) break;
      kickers.push({ x, d: start });
      d = end;
      points.push({ d, x });
      feature++;
      turns = 1 + Math.floor(rnd() * plan.turns);
    }
  }
  points.push({ d: 1e6, x });

  const lane = (at: number) => {
    let i = 1;
    while (points[i]!.d < at) i++;
    const a = points[i - 1]!;
    const b = points[i]!;
    const t = Math.max(0, (at - a.d) / (b.d - a.d));
    return a.x + (b.x - a.x) * t * t * (3 - 2 * t);
  };
  const railZone = (at: number) => rails.some((r) => at > r.d - 26 && at < r.d + CONFIG.railLength + 24);
  const jumpZone = (at: number) => railZone(at) || kickers.some((k) => at > k.d - 16 && at < k.d + CONFIG.kickerLength + CONFIG.landing);

  const gateZone = (at: number) => gates.some((g) => Math.abs(at - g.d) < CONFIG.gateGap);

  const obstacles: Obstacle[] = [];
  for (let row = CONFIG.firstObstacle; row < last; row += CONFIG.obstacleGap) {
    const hard = row / CONFIG.goal; // 進むほど、数が増えて道が狭くなる
    if (rnd() > plan.crowd[0] + hard * plan.crowd[1]) continue;
    const at = row + rnd() * CONFIG.obstacleGap;
    const tree = rnd() < 0.6;
    const s = tree ? 5 + rnd() * 4.5 : 0.9 + rnd() * 1.1;
    const r = tree ? 0.45 + s * 0.03 : s * 0.72;
    // 着地する場所は広く空ける
    const clear = r + (gateZone(at) ? 9.5 : jumpZone(at) ? 6.5 : CONFIG.laneHalf + (1 - hard) * 1.5);
    const side = rnd() < 0.5 ? -1 : 1;
    const ox = rnd() < 0.55 ? lane(at) + side * (clear + rnd() * 5) : (rnd() * 2 - 1) * CONFIG.pisteHalfWidth;
    const turn = rnd() * 6.28;
    if (Math.abs(ox) > CONFIG.pisteHalfWidth) continue;
    // 道は斜めにも通るので、前後も含めて空いているか見る
    if ([-4, -2, 0, 2, 4].some((k) => Math.abs(ox - lane(at + k)) < clear)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - ox, o.d - at) < 3 + o.r + r)) continue;
    obstacles.push({ kind: tree ? 'tree' : 'rock', x: ox, d: at, s, r, top: tree ? s * 0.8 : s * 0.7, turn });
  }
  obstacles.sort((a, b) => a.d - b.d);
  return { kickers, gates, rails, obstacles, lane };
}

export let course = buildCourse(stage.seed);
/** 別のステージや、別の並びのコースに切り替える */
export const useCourse = (seed = stage.seed) => {
  course = buildCourse(seed);
};
export const useStage = (id: string, seed?: number) => {
  setStage(id);
  useCourse(seed);
};

/** ジャンプ台の分だけ雪面が高くなる量。進むほど反り上がり、先で切れ落ちる */
export function kickerAt(x: number, d: number): number {
  for (const k of course.kickers) {
    const t = (d - k.d) / CONFIG.kickerLength;
    if (t <= 0 || t > 1) continue;
    const e = Math.max(0, Math.min(1, CONFIG.kickerHalf + CONFIG.kickerSide - Math.abs(x - k.x)) / CONFIG.kickerSide);
    return CONFIG.kickerHeight * t * t * e * e * (3 - 2 * e);
  }
  return 0;
}
