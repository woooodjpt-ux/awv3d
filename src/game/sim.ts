import { CONFIG } from './config.ts';
import { course, kickerAt } from './course.ts';
import { heightAt, railTop } from './terrain.ts';

export interface Input {
  steer: number; // -1（左）〜 1（右）。空中では回転の向き
  lean: number; // -1（ブレーキ）〜 1（前かがみ）
  jump: boolean; // 押している間ためて、離すと跳ぶ
  spin: boolean;
  grab: boolean;
}

export interface State {
  x: number;
  d: number; // 下った距離
  y: number; // 板の高さ
  heading: number; // 0 が真下、正が右
  speed: number;
  time: number;
  air: boolean;
  vy: number; // 空中での上下の速さ
  charge: number; // ジャンプのため 0〜1
  spin: number; // 進む向きに対する板の回転。πの倍数ならまっすぐ（奇数倍は後ろ向き）
  spinV: number;
  spinDir: number;
  late: boolean; // 着地寸前に入った
  reckless: boolean; // 着地寸前まで回し続け、そのままだと板が横向きで着く。もう助けない
  grab: boolean;
  from: number; // 跳び出したときの spin
  grabTime: number; // このジャンプで板をつかんでいた秒数
  crash: number; // 転んでいる残り時間。0 なら転んでいない
  impact: number; // 最後の着地の強さ（m/秒）
  hit: number; // 転んだ瞬間の速さ（m/秒）
  climb: number; // 滑っているときの上下の速さ。台の先から飛び出す勢いになる
  rail: number; // 乗っているレールの番号。-1 なら乗っていない
  railTime: number; // 乗っていた秒数
  railSlide: boolean; // 板を横にして滑ったか
  spinLock: boolean; // レールで押していた回転ボタンを、離すまで効かせない
  railSpin: number; // レールの上での板の向き（90度きざみ）
  offRail: number; // 今のジャンプで降りたレール。すぐに乗り直さない
  finish: number; // ゴールした時刻。0 ならまだ
  gate: number; // 次に通る旗門の番号（コース全体で）
  passed: number; // 今の区間で通れた旗門の数
  gatesPassed: number; // 全部で通れた旗門の数
  gateOk: boolean; // 最後の旗門を通れたか
}

export const createState = (): State => ({
  x: 0, d: 0, y: heightAt(0, 0), heading: 0, speed: CONFIG.startSpeed, time: 0,
  air: false, vy: 0, charge: 0, spin: 0, spinV: 0, spinDir: 1, late: false, reckless: false, grab: false, from: 0, grabTime: 0, crash: 0, impact: 0, hit: 0, climb: 0, rail: -1, railTime: 0, railSlide: false, spinLock: false, railSpin: 0, offRail: -1, finish: 0, gate: 0, passed: 0, gatesPassed: 0, gateOk: false,
});

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 板がまっすぐな向き（前か後ろ）から、どれだけずれているか */
export const misalign = (spin: number) => spin - Math.round(spin / Math.PI) * Math.PI;

/** 空中で離したときに戻る向き。前を優先し、ほぼ後ろ向きのときだけ後ろにそろえる */
const settle = (spin: number) => {
  const front = Math.round(spin / (2 * Math.PI)) * 2 * Math.PI;
  const off = spin - front;
  return Math.abs(off) < CONFIG.frontBias ? front : front + Math.sign(off) * Math.PI;
};

/** あと何秒で着地するか（目安） */
const timeToLand = (s: State) => {
  const v = s.vy + Math.tan(CONFIG.slope) * Math.cos(s.heading) * s.speed;
  const h = Math.max(0, s.y - heightAt(s.x, s.d));
  return (v + Math.sqrt(v * v + 2 * CONFIG.airGravity * h)) / CONFIG.airGravity;
};

/** 進む向きに少し進んだときの、雪面の上下の速さ */
const groundRate = (s: State) => {
  const dx = Math.sin(s.heading) * 0.3;
  const dd = Math.cos(s.heading) * 0.3;
  return ((heightAt(s.x + dx, s.d + dd) - heightAt(s.x - dx, s.d - dd)) / 0.6) * s.speed;
};

function move(s: State, dt: number): void {
  s.x += Math.sin(s.heading) * s.speed * dt;
  s.d += Math.cos(s.heading) * s.speed * dt;
  if (Math.abs(s.x) > CONFIG.maxX) {
    s.x = clamp(s.x, -CONFIG.maxX, CONFIG.maxX);
    s.heading *= Math.exp(-6 * dt);
  }
}

function fall(s: State): void {
  s.crash = CONFIG.crashTime;
  s.hit = s.speed;
}

/** 木と岩。ぶつかった瞬間なら true。すり抜けないように、いつも横へ押し出す */
function bump(s: State): boolean {
  let hit = false;
  for (const o of course.obstacles) {
    const dd = s.d - o.d;
    if (dd < -3) break;
    const r = o.r + 0.35;
    if (Math.abs(dd) >= r) continue;
    const half = Math.sqrt(r * r - dd * dd);
    const dx = s.x - o.x;
    if (Math.abs(dx) >= half || s.y - heightAt(o.x, o.d) > o.top) continue;
    s.x = o.x + (dx < 0 ? -half : half);
    hit = true;
  }
  return hit;
}

/** 近くのレールへ吸い寄せ、ちょうど乗れる跳び方に導く。戻り値は下向きに引く強さ */
function aim(s: State, input: Input, dt: number): number {
  const free = CONFIG.airGravity;
  const ahead = Math.cos(s.heading) * s.speed;
  const land = s.d + ahead * timeToLand(s);
  for (const [i, r] of course.rails.entries()) {
    const end = r.d + CONFIG.railLength;
    const dx = r.x - s.x;
    if (i === s.offRail || s.d > end - 2 || land < r.d - CONFIG.railEarly || r.d - s.d > 45 || Math.abs(dx) > CONFIG.railReach) continue;
    // はっきり反対へ倒しているときは、乗る気がないとみなす
    if (!input.spin && input.steer * Math.sign(dx) < -0.6 && Math.abs(dx) > 0.5) continue;
    const arrive = Math.max(0.1, (r.d - s.d) / Math.max(1, ahead));
    s.heading *= Math.exp(-5 * dt);
    s.x += dx * Math.min(1, dt * Math.max(CONFIG.railPull, 2.5 / arrive));

    const top = railTop(r, s.d);
    const slope = (railTop(r, s.d + 0.5) - railTop(r, s.d - 0.5)) * s.speed;
    if (s.d >= r.d && Math.abs(dx) < 0.5 && s.y < top + 0.15 && s.vy < slope + 1) {
      s.rail = i;
      s.railTime = 0;
      s.railSlide = Math.abs(Math.sin(s.spin)) > 0.7;
      s.railSpin = Math.round(s.spin / (Math.PI / 2)) * (Math.PI / 2);
      s.impact = Math.max(0, slope - s.vy);
      s.air = s.grab = false;
      s.vy = s.spinV = 0;
      return free;
    }
    // レールの始まりの少し先に、ちょうど降りる弧を描かせる
    const time = Math.max(0.3, (r.d + 3 - s.d) / Math.max(1, ahead));
    const goal = railTop(r, s.d + ahead * time);
    return clamp((2 * (s.y + s.vy * time - goal)) / (time * time), free * 0.4, free * 7);
  }
  return free;
}

/** レールの上を滑る。落ちることはない */
function grind(s: State, input: Input, dt: number): void {
  const r = course.rails[s.rail]!;
  s.railTime += dt;
  s.x += (r.x - s.x) * (1 - Math.exp(-18 * dt));
  s.heading *= Math.exp(-10 * dt);
  // 回転ボタンを押している間は、板を横にして滑る
  if (input.spin) s.railSlide = true;
  const across = s.railSpin + (input.spin && Math.abs(Math.sin(s.railSpin)) < 0.5 ? (s.spinDir * Math.PI) / 2 : 0);
  s.spin += (across - s.spin) * (1 - Math.exp(-14 * dt));
  s.speed += (CONFIG.gravity * (Math.sin(CONFIG.slope) - 0.02) - CONFIG.drag * s.speed * s.speed) * dt;
  s.speed = Math.max(CONFIG.railMin, s.speed);
  s.y -= railTop(r, s.d);
  s.d += s.speed * dt;
  const top = railTop(r, s.d);
  s.y += top;
  s.y += (top - s.y) * (1 - Math.exp(-28 * dt));
  if (input.jump) s.charge = Math.min(1, s.charge + dt / CONFIG.chargeTime);
  const end = s.d >= r.d + CONFIG.railLength;
  if (!end && (input.jump || s.charge === 0)) return;
  s.climb = (railTop(r, s.d) - railTop(r, s.d - 1)) * s.speed;
  s.y = Math.max(s.y, top);
  s.offRail = s.rail;
  s.rail = -1;
  leap(s, false);
  s.spinLock = input.spin;
  if (end) s.vy += CONFIG.railPop;
}

/** 跳ばずにレールへ触れたら、転ばせずに横へよける */
function brush(s: State, dt: number): void {
  for (const r of course.rails) {
    const dx = s.x - r.x;
    if (s.d > r.d - 0.6 && s.d < r.d + CONFIG.railLength && Math.abs(dx) < 0.45) s.x += (dx < 0 ? -1 : 1) * 4 * dt;
  }
}

function fly(s: State, input: Input, dt: number): void {
  if (!input.spin) s.spinLock = false;
  const wants = input.spin && !s.spinLock;
  if (Math.abs(input.steer) > 0.25) s.spinDir = Math.sign(input.steer);
  const left = timeToLand(s);
  if (!s.late && left < CONFIG.landHelp) {
    s.late = true;
    s.reckless = wants && Math.abs(misalign(s.spin + s.spinV * left)) > CONFIG.helpLimit;
  }
  const spinning = wants && (!s.late || s.reckless);
  s.spinV += ((spinning ? s.spinDir * CONFIG.spinRate : 0) - s.spinV) * (1 - Math.exp(-CONFIG.spinEase * dt));
  s.spin += s.spinV * dt;
  if (!spinning && !s.reckless) {
    // 回る勢いが残っている間は弱く、おさまるにつれて強くそろえる
    const pull = CONFIG.spinAssist * Math.max(0.35, 1 - Math.abs(s.spinV) / CONFIG.spinRate) * dt;
    s.spin += clamp(settle(s.spin) - s.spin, -pull, pull);
  }
  const pull = aim(s, input, dt);
  if (s.rail >= 0) return;
  s.grab = input.grab;
  if (s.grab) s.grabTime += dt;
  s.vy -= pull * dt;
  s.y += s.vy * dt;
  move(s, dt);
  if (bump(s)) return knock(s);

  const ground = heightAt(s.x, s.d);
  if (s.y > ground) return;
  s.impact = Math.max(0, groundRate(s) - s.vy);
  s.y = ground;
  s.air = s.grab = false;
  s.vy = s.spinV = 0;
  s.climb = groundRate(s);
  if (Math.abs(misalign(s.spin)) > CONFIG.landTolerance) fall(s);
}

/** 木や岩にぶつかって転ぶ */
function knock(s: State): void {
  fall(s);
  s.speed *= CONFIG.bumpSlow;
  s.air = s.grab = false;
  s.vy = Math.min(0, s.vy);
  s.spinV = s.charge = 0;
}

function slide(s: State, input: Input, dt: number): void {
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
  s.speed = Math.max(s.finish ? 0 : CONFIG.minSpeed, s.speed);
  // 着地で残った小さなずれを、滑りながら直す
  s.spin -= misalign(s.spin) * (1 - Math.exp(-9 * dt));

  if (input.jump) {
    s.charge = Math.min(1, s.charge + dt / CONFIG.chargeTime);
  } else if (s.charge > 0) {
    return leap(s, kickerAt(s.x, s.d) > 0.2);
  }
  move(s, dt);
  brush(s, dt);
  s.offRail = -1;
  if (bump(s)) return knock(s);
  const ground = heightAt(s.x, s.d);
  // 台の先で足元がなくなったら、その勢いのまま飛び出す
  if (s.y - ground > 0.25) return leap(s, true);
  s.climb = (ground - s.y) / dt;
  s.y = ground;
}

/** 跳び出す。ためていれば、その分だけ高くなる */
function leap(s: State, kicker: boolean): void {
  // 下り坂の途中でも損をしないように、平均の斜面より下向きには跳び出さない
  const slope = -Math.tan(CONFIG.slope) * Math.cos(s.heading) * s.speed;
  const pop = s.charge > 0 ? CONFIG.jumpMin + (CONFIG.jumpMax - CONFIG.jumpMin) * s.charge : 0;
  s.vy = Math.min(slope + CONFIG.kickerMax, Math.max(slope, s.climb)) + pop * (kicker ? CONFIG.kickerPop : 1);
  s.charge = 0;
  s.air = true;
  s.late = s.reckless = false;
  s.from = s.spin;
  s.grabTime = 0;
}

function tumble(s: State, dt: number): void {
  s.charge = 0;
  s.crash = Math.max(0, s.crash - dt);
  s.speed += (CONFIG.minSpeed * 0.4 - s.speed) * (1 - Math.exp(-CONFIG.crashSlow * dt));
  s.heading *= Math.exp(-2 * dt);
  // 起き上がりながら、前向きに戻る
  const front = Math.round(s.spin / (2 * Math.PI)) * 2 * Math.PI;
  if (s.crash < CONFIG.riseTime + 0.2) s.spin += (front - s.spin) * (1 - Math.exp(-8 * dt));
  if (s.crash === 0) {
    s.spin = front;
    s.speed = Math.max(CONFIG.minSpeed, s.speed);
  }
  move(s, dt);
  bump(s);
  // 空中でぶつかったときや、台の先から落ちたときは、地面まで落ちる
  const ground = heightAt(s.x, s.d);
  s.vy = s.y > ground ? s.vy - CONFIG.gravity * dt : 0;
  s.y = Math.max(ground, s.y + s.vy * dt);
}

/** 旗門を通ったか、外したかを数える。外しても転ばない */
function countGates(s: State): void {
  for (let g = course.gates[s.gate]; g && g.d <= s.d; g = course.gates[s.gate]) {
    if (g.n === 0) s.passed = 0;
    s.gateOk = Math.abs(s.x - g.x) <= CONFIG.gateHalf + 0.2;
    if (s.gateOk) {
      s.passed++;
      s.gatesPassed++;
    }
    s.gate++;
  }
}

const STOP: Input = { steer: 0, lean: -1, jump: false, spin: false, grab: false };

export function step(s: State, player: Input, dt: number): void {
  // ゴールしたら、自動でブレーキをかけて止まる
  const input = s.finish ? STOP : player;
  if (s.crash > 0) tumble(s, dt);
  else if (s.air) fly(s, input, dt);
  else if (s.rail >= 0) grind(s, input, dt);
  else slide(s, input, dt);
  s.time += dt;
  countGates(s);
  if (!s.finish && s.d >= CONFIG.goal) s.finish = s.time;
}
