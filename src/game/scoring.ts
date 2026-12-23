import { CONFIG } from './config.ts';
import type { State } from './sim.ts';

export interface Trick { name: string; points: number; mult: number }

export interface Score {
  distance: number;
  tricks: number;
  gates: number;
  time: number; // 早くゴールした分の点
  mult: number;
  hold: number; // 最後に技か旗門を決めてからの秒数
  trick: Trick | null; // 最後に決めた技
  trickCount: number;
  best: Trick | null; // 一番点が高かった技
  gateGain: number; // 最後の旗門で入った点
  lost: number; // 最後に転んだときの倍率
  falls: number;
  done: boolean; // 点が確定した
  // 前のコマの様子
  wasAir: boolean;
  wasDown: boolean;
  gate: number;
  wasRail: boolean;
}

export const createScore = (): Score => ({
  distance: 0, tricks: 0, gates: 0, time: 0, mult: 1, hold: 0, trick: null, trickCount: 0, best: null,
  gateGain: 0, lost: 1, falls: 0, done: false, wasAir: false, wasDown: false, gate: 0, wasRail: false,
});

export const total = (p: Score) => p.distance + p.tricks + p.gates + p.time;

const { score: RULE } = CONFIG;

/** 半回転の数と、つかんでいた秒数から、技の名前と点（倍率をかける前）を決める。技でなければ null */
export function judge(halves: number, grab: number): { name: string; points: number } | null {
  const table = RULE.spins;
  const most = table.length - 1;
  const spin = table[Math.min(halves, most)]! + Math.max(0, halves - most) * RULE.spinMore;
  const held = grab >= RULE.grabMin ? RULE.grab + grab * RULE.grabSecond : 0;
  if (!spin && !held) return null;
  const turns = Math.floor(halves / 2);
  const spinName = halves === 1 ? '半回転' : `${turns}回転${halves % 2 ? '半' : ''}`;
  return {
    name: [spin ? spinName : '', held ? 'グラブ' : ''].filter(Boolean).join('＋'),
    points: Math.round((spin + held) * (spin && held ? RULE.combo : 1)),
  };
}

/** 技を1つ決めた。倍率をかけて足し、倍率を1段上げる */
function award(p: Score, name: string, base: number): void {
  const points = Math.round(base * p.mult);
  p.trick = { name, points, mult: p.mult };
  p.trickCount++;
  p.tricks += points;
  if (!p.best || points > p.best.points) p.best = p.trick;
  p.mult = Math.min(RULE.multMax, p.mult + RULE.multStep);
  p.hold = 0;
}

/** レールの点。板を横にして乗ると高い */
export const judgeRail = (seconds: number, sideways: boolean) => ({
  name: sideways ? 'ボードスライド' : 'レール',
  points: Math.round((RULE.rail + seconds * RULE.railSecond) * (sideways ? RULE.railSlide : 1)),
});

/** sim の step のあとに毎回呼ぶ */
export function track(p: Score, s: State, dt: number): void {
  if (p.done) return;
  p.distance = Math.floor(Math.min(CONFIG.goal, Math.max(0, s.d)));

  const down = s.crash > 0;
  if (down && !p.wasDown) {
    p.lost = p.mult;
    p.falls++;
    p.mult = 1;
    p.hold = 0;
  } else if (p.wasAir && !s.air && !down) {
    const t = judge(Math.round(Math.abs(s.spin - s.from) / Math.PI - 0.01), s.grabTime);
    if (t) award(p, t.name, t.points);
  }
  const rail = s.rail >= 0;
  if (p.wasRail && !rail && !down && s.railTime >= RULE.railMinTime) {
    const t = judgeRail(s.railTime, s.railSlide);
    award(p, t.name, t.points);
  }
  p.wasRail = rail;
  p.wasDown = down;
  p.wasAir = s.air;

  if (s.gate !== p.gate) {
    p.gate = s.gate;
    p.gateGain = 0;
    if (s.gateOk) {
      const perfect = s.passed === CONFIG.gates;
      p.gateGain = Math.round((RULE.gate + (perfect ? RULE.gatePerfect : 0)) * p.mult);
      p.gates += p.gateGain;
      p.hold = 0;
    }
  }

  // しばらく何も決めないと、倍率が1段下がる
  if (p.mult > 1 && !s.air && !rail && !s.finish && (p.hold += dt) >= RULE.holdTime) {
    p.mult = Math.max(1, p.mult - RULE.multStep);
    p.hold = 0;
  }

  // 空中でゴールしたら、着地した技まで数えてから確定する
  if (s.finish && !s.air) {
    p.time = Math.max(0, Math.floor(RULE.parTime - s.finish)) * RULE.second;
    p.done = true;
  }
}
