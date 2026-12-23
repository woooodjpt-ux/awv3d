import * as THREE from 'three';
import { createSound, type Mode } from './audio/sound.ts';
import { loadRanking, rankOf, ready as rankingReady, sendBest } from './net/ranking.ts';
import { CONFIG } from './game/config.ts';
import { createScore, total, track } from './game/scoring.ts';
import { createState, step } from './game/sim.ts';
import { cleanName, loadBest, loadId, loadLook, loadName, loadSound, saveBest, saveLook, saveName, saveSound, saveStage } from './game/storage.ts';
import { STAGES, stage, type Stage } from './game/stages.ts';
import { pick, SLOTS, WARDROBE } from './game/wardrobe.ts';
import { baseAt, heightAt, railTop } from './game/terrain.ts';
import { createControls } from './input/controls.ts';
import { createCloudSea, createSky, installHaze } from './view/atmosphere.ts';
import { course } from './game/course.ts';
import { createGates, createGoal, createKickers, createObstacles, createRails } from './view/course.ts';
import { createLamps, installLamps, twinkle } from './view/lamps.ts';
import { createPost } from './view/post.ts';
import { HIGH, Q } from './view/quality.ts';
import { createRider } from './view/rider.ts';
import { createMountains, createRocks, createTrees } from './view/scenery.ts';
import { createSnow, createSnowMaterial } from './view/snow.ts';
import { createDust, createPowder, createTrail } from './view/spray.ts';
import { SUN, THEME } from './view/theme.ts';

const loading = document.getElementById('loading')!;
const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;

const CLOUDS = -330;
const scene = new THREE.Scene();
installHaze(scene);
installLamps();
const camera = new THREE.PerspectiveCamera(60, 2, 0.25, 12000);
createSky(renderer, scene);

const sun = new THREE.DirectionalLight(THEME.sunColor, THEME.sunPower);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
const REACH = HIGH ? 52 : 40;
Object.assign(sun.shadow.camera, { left: -REACH, right: REACH, bottom: -REACH, top: REACH, near: 1, far: 420 });
sun.shadow.normalBias = 0.035;
sun.shadow.bias = -0.0004;
sun.shadow.radius = 2;
scene.add(sun, sun.target);

const load = async (name: string) => {
  const t = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}assets/${name}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
const [nor, rough] = await Promise.all([load('snow_nor_gl.jpg'), load('snow_rough.jpg')]);

const snow = createSnow(scene, createSnowMaterial(nor, rough));
const trees = createTrees(renderer, scene);
const rocks = createRocks(scene);
createKickers(scene, createSnowMaterial(nor, rough, true));
createGoal(scene);
createRails(scene);
const gates = createGates(scene);
const obstacles = createObstacles(scene, trees, rocks);
const mountains = createMountains(scene, CLOUDS);
const clouds = createCloudSea(scene, CLOUDS);
const rider = createRider();
scene.add(rider.object);
const pointScale = { value: 1 };
const powder = createPowder(scene, pointScale);
const dust = createDust(scene, pointScale);
const trail = createTrail(scene);
createLamps(scene, pointScale);
const controls = createControls();
const state = createState();
const score = createScore();
const post = createPost(renderer);

const speedEl = document.getElementById('speed')!;
const distEl = document.getElementById('dist')!;
const jumpEl = document.getElementById('jump')!;
const hint = document.getElementById('hint')!;
// パソコンでは、操作の案内をいつも出しておく。スマホはボタンがあるので、最初に跳んだら消す
const keyboard = !window.matchMedia('(pointer: coarse)').matches;
if (keyboard)
  hint.innerHTML = '<span><kbd>←</kbd> <kbd>→</kbd> 曲がる</span><span><kbd>↑</kbd> 加速</span><span><kbd>↓</kbd> ブレーキ</span><span><kbd>スペース</kbd> ジャンプ（長押しで高く）</span><span>空中やレールで <kbd>D</kbd> 回転</span><span>空中で <kbd>F</kbd> グラブ</span><span><kbd>M</kbd> 音</span><span><kbd>Esc</kbd> メニュー</span>';

// 音：BGMと効果音 → 効果音だけ → 音なし、の順に切り替わる
const sound = createSound(loadSound());
const soundEls = document.querySelectorAll<HTMLElement>('.snd'); // 滑っている間とメニューの2か所にある
const MODES: Record<Mode, { label: string; next: Mode }> = {
  all: { label: '♪ 音あり', next: 'sfx' },
  sfx: { label: '♪ 効果音だけ', next: 'off' },
  off: { label: '♪ 音なし', next: 'all' },
};
const labelSound = () => soundEls.forEach((b) => (b.textContent = MODES[sound.mode].label));
labelSound();
const switchSound = () => {
  sound.setMode(MODES[sound.mode].next);
  saveSound(sound.mode);
  labelSound();
  soundEls.forEach((b) => b.blur()); // スペースで跳ぶときに、ボタンが押されないようにする
};
soundEls.forEach((b) => b.addEventListener('click', switchSound));
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !(e.target instanceof HTMLInputElement)) switchSound();
});

let ratio = Math.min(window.devicePixelRatio, Q.pixelRatio);
const resize = () => {
  const w = Math.round(window.innerWidth * ratio);
  const h = Math.round(window.innerHeight * ratio);
  renderer.setSize(w, h, false);
  post.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};
window.addEventListener('resize', resize);
// 向きを変えた直後は、画面の大きさがまだ古いことがあるので、少し後にも合わせ直す
window.addEventListener('orientationchange', () => setTimeout(resize, 400));
resize();

const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
const ground = (x: number, d: number) => new THREE.Vector3(x, heightAt(x, d), -d);
// 前後の傾きは足元と後ろで測る。台の先の切れ目をまたがないため
const normalAt = (x: number, d: number) =>
  new THREE.Vector3(heightAt(x - 0.6, d) - heightAt(x + 0.6, d), 1.2, (heightAt(x, d) - heightAt(x, d - 1)) * 1.2).normalize();

const STEP = 1 / 120;
const UP = new THREE.Vector3(0, 1, 0);
const normal = normalAt(0, 0);
const q = new THREE.Quaternion();
const view = { x: 0, y: 0, d: 0 };
let acc = 0;
let last = 0;
let steer = 0;
let bank = 0;
let tuck = 0;
let brake = 0;
let bob = 0;
let bobV = 0;
let lastSlope = 0;
let crouch = 0;
let squash = 0; // 着地の沈み込み
let airy = 0;
let grab = 0;
let fall = 0;
let flail = 0;
let rise = 0;
let jolt = 0; // 転んで体を打ったときの、カメラの揺れ
let hits = 0; // 転がる間に、体を打った回数
let lean = 1; // どちら側へひねって転がるか
let back = 0;
let wasAir = false;
let wasDown = false;
let burst = 0; // これから舞わせる着地の雪の量
let burstPower = 0;
let camHeading = 0;
let camRoll = 0;
let pace = 1 / 60;
let frames = 0;

/** 重いときは、滑らかさを守るために少しずつ解像度を下げる */
function keepSmooth(raw: number) {
  if (raw > 0.08) return; // 一瞬の引っかかりは数えない
  pace += (raw - pace) * 0.02;
  if (++frames < 120) return;
  if (pace > 1 / 55 && ratio > 0.8) {
    ratio = Math.max(0.8, ratio * 0.88);
    frames = 0;
    pace = 1 / 60;
    resize();
  }
}

function draw(dt: number) {
  const input = controls.read();
  acc += dt;
  while (acc >= STEP) {
    step(state, input, STEP);
    track(score, state, STEP);
    acc -= STEP;
  }
  // 計算の1コマより細かい動きをならして、かくつきをなくす
  const ax = state.x + Math.sin(state.heading) * state.speed * acc;
  const ad = state.d + Math.cos(state.heading) * state.speed * acc;

  const ease = (rate: number) => 1 - Math.exp(-rate * dt);
  const down = state.crash > 0;
  const rail = state.rail >= 0 ? course.rails[state.rail]! : null;
  const riding = !state.air && !down && !rail;
  steer += ((riding ? input.steer : 0) - steer) * ease(6);
  tuck += ((riding ? Math.max(0, input.lean) : 0) - tuck) * ease(5);
  brake += ((riding ? Math.max(0, -input.lean) : 0) - brake) * ease(7);
  bank += (steer * Math.min(0.78, 0.2 + state.speed * 0.028) - bank) * ease(7);

  const landed = wasAir && !state.air;
  const left = !wasAir && state.air;
  wasAir = state.air;
  const crashed = down && !wasDown;
  wasDown = down;
  if (landed) squash = Math.min(1, 0.3 + state.impact * 0.12);
  squash *= 1 - ease(5);
  crouch += (Math.max(state.charge * 0.95, squash, rail ? 0.35 : 0) - crouch) * ease(landed ? 60 : 16);
  airy += ((rail ? 0.4 : Number(state.air)) - airy) * ease(9);
  grab += (Number(state.grab) - grab) * ease(13);
  // 転倒：板が引っかかって前へ投げ出され、転がり、滑って、手をついて起き上がる
  const since = CONFIG.crashTime - state.crash;
  const roll = down ? Math.min(1, since / CONFIG.tumbleTime) : 1; // 転がりの進み具合
  const big = state.hit > CONFIG.tumbleSpeed;
  const rising = down && state.crash < CONFIG.riseTime;
  flail += (Number(down && roll < (big ? 0.58 : 0.35)) - flail) * ease(16);
  fall += (Number(down && !rising) - fall) * ease(down ? 9 : 6);
  rise += (Number(rising && state.crash > 0.22) - rise) * ease(11);
  const spin = state.spin + state.spinV * acc;
  const facing = Math.cos(spin); // 1 は前向き、-1 は後ろ向き
  if (riding || rail) back += (Number(facing < 0) - back) * ease(7);
  else if (down) back *= 1 - ease(7);

  const at = ground(ax, ad);
  const floor = at.y;
  if (state.air) at.y = Math.max(floor, state.y + state.vy * acc);
  else if (rail) at.y = state.y + railTop(rail, ad) - railTop(rail, state.d);
  else if (down && state.y > floor + 0.15) at.y = state.y; // ぶつかって落ちていく途中
  // カメラは台を除いた雪面を基準にして、台の先でがくんと下がらないようにする
  const plain = baseAt(ax, ad);
  const height = at.y - plain;
  const up = rail ? new THREE.Vector3(0, 1, railTop(rail, ad + 0.5) - railTop(rail, ad - 0.5)).normalize() : normalAt(ax, ad);
  normal.lerp(up, ease(state.air ? 2.5 : rail ? 20 : 10)).normalize();
  const slope = (heightAt(ax, ad + 0.4) - heightAt(ax, ad - 0.4)) / 0.8;
  if (dt > 0) {
    bobV += ((slope - lastSlope) * state.speed * 0.5 - bob * 130 - bobV * 13 * 1) * dt + (slope - lastSlope) * -state.speed * 0.12;
    bob = THREE.MathUtils.clamp(bob + bobV * dt, -0.12, 0.07);
  }
  lastSlope = slope;

  const skid = brake * 1.15 * facing + steer * 0.16;
  rider.setPose({
    steer: steer * facing, bank: bank * facing - brake * 0.3 + state.spinV * 0.03 * airy, tuck, brake, bob: bob * (1 - airy),
    crouch, air: airy, grab, fall, flail, rise, back, time: state.time,
    spin: state.air ? THREE.MathUtils.clamp(state.spinV / CONFIG.spinRate, -1, 1) : 0,
  });
  const fwd = new THREE.Vector3(Math.sin(state.heading), 0, -Math.cos(state.heading));
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
  rider.object.position.copy(at);
  rider.object.quaternion.setFromUnitVectors(UP, normal).multiply(q.setFromAxisAngle(UP, -(state.heading + skid + spin)));
  let hop = 0;
  if (down && roll < 1) {
    // 体の真ん中を軸に、進む向きへ転がる。頭と背中を打つたびに小さくはねる
    const turn = big ? Math.PI * 2 * (1 - (1 - roll) ** 1.5) : -Math.sin(Math.PI * roll) * 0.9;
    const wild = Math.sin(Math.PI * roll);
    hop = big ? Math.abs(Math.sin(turn)) * 0.42 * (1 - roll * 0.6) : 0;
    const middle = new THREE.Vector3(0, 0.45, 0).applyQuaternion(rider.object.quaternion);
    const tumble = new THREE.Quaternion().setFromAxisAngle(side, -turn).premultiply(q.setFromAxisAngle(fwd, wild * lean * (big ? 0.75 : 0.35)));
    rider.object.quaternion.premultiply(tumble);
    rider.object.position.add(middle).sub(middle.clone().applyQuaternion(tumble)).addScaledVector(UP, hop + wild * 0.1);
  }

  // 跡と粉雪
  const edge = Math.min(1, Math.abs(bank) * 1.6);
  trail.add(at.clone().addScaledVector(side, Math.sign(bank) * edge * 0.09), side, 0.13 - edge * 0.05 + brake * 0.42 + fall * 0.35, state.air || rail || hop > 0.12 ? 0 : 0.75 + edge * 0.25);
  const nose = new THREE.Vector3(Math.sin(state.heading + skid + spin), 0, -Math.cos(state.heading + skid + spin));
  const inside = side.clone().multiplyScalar(Math.sign(bank || 1) * edge * 0.12);
  const on = (k: number) => {
    const p = at.clone().addScaledVector(nose, k).add(inside);
    p.y = heightAt(p.x, -p.z) + 0.03;
    return p;
  };
  const cut = Math.min(1, Math.abs(steer) ** 1.3 + brake * 1.2);
  const flow = state.speed / 22;
  const throwDir = side.clone().multiplyScalar(-Math.sign(bank || 1) * cut * 4.5 * flow * (1 - brake)).addScaledVector(fwd, state.speed * (0.35 + 0.75 * brake));
  // ブレーキの雪は、カメラに向かわないように、前と左右の低い所へ飛ばす
  throwDir.addScaledVector(side, brake * (Math.random() < 0.5 ? -1 : 1) * (2 + state.speed * 0.16));
  const budget = Q.powder * dt * flow;
  if (riding) powder.emit(on(-0.7), on(0.35), throwDir, budget * (0.1 + cut * 0.95) * (1 - brake * 0.6), (0.35 + cut * 0.75 * Math.min(1.3, flow + 0.3)) * (1 - brake * 0.5));
  // 跳び出し、着地、転倒の雪。左右と前へ低く飛ばす
  const puff = (amount: number, power: number) => {
    for (const s of [-1, 1])
      powder.emit(on(-0.7), on(0.7), side.clone().multiplyScalar(s * (1.5 + power * 2.5)).addScaledVector(fwd, state.speed * 0.8), Q.powder * amount * 0.5, power);
  };
  const mounted = landed && !!rail;
  if (left) {
    if (state.offRail < 0) puff(0.03, 0.4);
    sound.jump();
  }
  if (mounted) sound.clank();
  else if (landed && !down) sound.land(state.impact);
  if ((landed && !mounted) || crashed) {
    burst = down ? 0.16 : 0.04 + state.impact * 0.01;
    burstPower = down ? 0.9 : 0.3 + state.impact * 0.06;
  }
  puff(burst * ease(9), burstPower);
  burst *= 1 - ease(9);
  if (crashed) {
    sound.hit(1);
    jolt = 1;
    hits = 1;
    lean = Math.random() < 0.5 ? -1 : 1;
  }
  // 転がって体を打つたびに、雪が上がって画面が揺れる
  if (down && big && hits < 3 && roll > (hits === 1 ? 0.37 : 0.9)) {
    burst += 0.07;
    jolt = hits === 1 ? 0.8 : 0.5;
    sound.hit(jolt);
    hits++;
  }
  jolt *= 1 - ease(6);
  if (down && hop < 0.15) puff(dt * 0.7 * Math.min(1, state.speed / 10), 0.7);
  powder.update(dt);
  if (dt > 0) sound.update({ speed: state.speed, cut: riding ? Math.min(1, Math.abs(steer) * 1.1) : 0, brake, air: state.air, rail: !!rail, down, mult: score.mult });

  // カメラ：低く、近く。速いほど広く見せる
  camHeading += (state.heading * 0.72 - camHeading) * ease(3.6);
  camRoll += (-bank * 0.16 - camRoll) * ease(4);
  view.x += (ax - view.x) * ease(16);
  view.y = plain + height * 0.62; // 跳ぶと、画面の中でも体が上がって見える
  view.d = ad;
  const fast = THREE.MathUtils.smoothstep(state.speed, 8, 26);
  const away = 3.7 - fast * 0.35 + height * 0.45;
  const cx = view.x - Math.sin(camHeading) * away + 0.25;
  const cd = view.d - Math.cos(camHeading) * away;
  const shake = fast * 0.012 + jolt * 0.07;
  const t = state.time;
  camera.position.set(cx + Math.sin(t * 31) * shake, Math.max(heightAt(cx, cd) + 0.75, view.y + 1.95 - tuck * 0.25) + Math.sin(t * 37 + 1) * shake, -cd);
  camera.up.set(Math.sin(-camRoll), Math.cos(camRoll), 0);
  camera.lookAt(view.x + Math.sin(camHeading) * 7 - 0.35, view.y - 0.55, -(view.d + Math.cos(camHeading) * 7));
  camera.fov += (58 + fast * 14 + tuck * 3 - camera.fov) * ease(3);
  if (home || dressing) {
    // 滑る前と着せ替え中は、前から見せる。体は画面の左に寄せる
    const a = 0.75 + Math.sin(performance.now() * 0.0005) * 0.75;
    const from = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
    camera.position.copy(at).addScaledVector(from, 4.1).addScaledVector(UP, 0.2);
    camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, -camera.position.z) + 0.5);
    camera.up.copy(UP);
    camera.lookAt(at.clone().addScaledVector(new THREE.Vector3().crossVectors(from, UP), -0.8).addScaledVector(UP, 0.62));
    camera.fov = 36;
  }
  camera.updateProjectionMatrix();
  pointScale.value = (window.innerHeight * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));

  snow.update(ad);
  trees.update(ad);
  rocks.update(ad);
  obstacles.update(ad);
  gates.update(ax, ad, at.y - floor, dt);
  showGates();
  showScore();
  mountains.position.set(camera.position.x, camera.position.y, camera.position.z);
  clouds.mesh.position.set(camera.position.x, camera.position.y + CLOUDS, camera.position.z);
  clouds.offset.value.set(camera.position.x, camera.position.z);
  clouds.time.value = t;
  dust.value = t;
  twinkle(home || dressing ? performance.now() / 1000 : t);

  // 影の範囲は進む先に寄せ、影の画素の目に合わせてちらつきを防ぐ
  const focus = ground(ax * 0.6, ad + REACH * 0.62);
  const texel = (REACH * 2) / Q.shadow;
  const lz = SUN;
  const lx = new THREE.Vector3().crossVectors(UP, lz).normalize();
  const ly = new THREE.Vector3().crossVectors(lz, lx);
  const a = Math.round(focus.dot(lx) / texel) * texel;
  const b = Math.round(focus.dot(ly) / texel) * texel;
  sun.target.position.set(0, 0, 0).addScaledVector(lx, a).addScaledVector(ly, b).addScaledVector(lz, focus.dot(lz));
  sun.position.copy(sun.target.position).addScaledVector(SUN, 210);

  speedEl.textContent = `${Math.round(state.speed * 3.6)} km/h`;
  distEl.textContent = state.finish ? '' : `ゴールまで ${Math.max(0, Math.ceil(CONFIG.goal - state.d))} m`;
  if (score.done && !shown) showResult();
  jumpEl.style.setProperty('--charge', state.charge.toFixed(3));
  document.body.classList.toggle('air', state.air || !!rail);
  if (left && !keyboard) hint.style.opacity = '0';
  renderer.info.reset();
  post.render(scene, camera, dt, t);
}

const plus = (n: number) => `＋${n.toLocaleString()}`;
const gatesEl = document.getElementById('gates')!;
let gateSeen = 0;
let gateUntil = 0;
let gateTold = -1;
let railTold = -1;
/** 旗門を通るたびに、いくつ通れたかを出す */
function showGates() {
  if (state.gate !== gateSeen) {
    gateSeen = state.gate;
    const g = course.gates[state.gate - 1];
    if (g) {
      const end = g.n === CONFIG.gates - 1;
      const perfect = end && state.passed === CONFIG.gates;
      gatesEl.textContent = perfect ? `パーフェクト！ ${state.passed} / ${CONFIG.gates}　${plus(score.gateGain)}` : `${state.gateOk ? '旗門' : 'ミス'} ${state.passed} / ${CONFIG.gates}${state.gateOk ? `　${plus(score.gateGain)}` : ''}`;
      gatesEl.className = `show${perfect ? ' perfect' : state.gateOk ? '' : ' miss'}`;
      if (perfect) sound.perfect();
      else sound.gate(state.gateOk, state.passed);
      gateUntil = state.time + (end ? 2.6 : 2);
    }
  }
  // 区間の手前で予告する
  const next = course.gates[state.gate];
  if (next?.n === 0 && next.run !== gateTold && next.d - state.d < 75) {
    gateTold = next.run;
    gatesEl.textContent = 'この先 旗門　ポールの間を通ろう';
    gatesEl.className = 'show';
    gateUntil = state.time + 3;
  }
  const ahead = course.rails.findIndex((r) => r.d > state.d && r.d - state.d < 60);
  if (ahead >= 0 && ahead !== railTold) {
    railTold = ahead;
    gatesEl.textContent = 'この先 レール　近くで跳ぶと乗れる';
    gatesEl.className = 'show';
    gateUntil = state.time + 3;
  }
  if (gateUntil && state.time > gateUntil) {
    gateUntil = 0;
    gatesEl.classList.remove('show');
  }
}

const $ = (id: string) => document.getElementById(id)!;
const pointsEl = $('points');
const multEl = $('mult');
const trickEl = $('trick');
let tricksSeen = 0;
let fallsSeen = 0;
/** 真ん中に大きく出す知らせ */
function announce(title: string, sub: string, bad = false) {
  trickEl.querySelector('b')!.textContent = title;
  trickEl.querySelector('span')!.textContent = sub;
  trickEl.className = '';
  void trickEl.offsetWidth; // 続けて決めても、動きを最初からやり直す
  trickEl.className = bad ? 'show bad' : 'show';
}
function showScore() {
  pointsEl.textContent = total(score).toLocaleString();
  multEl.classList.toggle('show', score.mult > 1);
  if (score.mult > 1) {
    multEl.firstElementChild!.textContent = `×${score.mult}`;
    multEl.style.setProperty('--left', (1 - score.hold / CONFIG.score.holdTime).toFixed(3));
  }
  if (score.trickCount !== tricksSeen) {
    tricksSeen = score.trickCount;
    const t = score.trick!;
    sound.trick(t.mult);
    announce(t.name, `${plus(t.points)}${t.mult > 1 ? `（×${t.mult}）` : ''}`);
  }
  if (score.falls !== fallsSeen) {
    fallsSeen = score.falls;
    if (score.lost > 1) announce('倍率が1倍に戻った', '', true);
  }
}

let shown = false;
let shownAt = 0;
const result = $('result');
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
function showResult() {
  shown = true;
  shownAt = state.time;
  const sum = total(score);
  const old = loadBest(stage);
  const isNew = sum > old;
  if (isNew) saveBest(stage, sum);
  void sendBest();
  sound.goal(isNew);
  const put = (id: string, text: string) => ($(id).textContent = text);
  put('where', stage.name);
  put('who', name);
  put('total', sum.toLocaleString());
  put('best', !isNew ? `自己ベスト ${old.toLocaleString()}` : old ? `自己ベスト更新！（前は ${old.toLocaleString()}）` : 'はじめての記録！');
  $('best').className = isNew ? 'new' : '';
  put('p-distance-n', `${CONFIG.goal} m`);
  put('p-distance', score.distance.toLocaleString());
  put('p-tricks-n', `${score.trickCount} 回`);
  put('p-tricks', score.tricks.toLocaleString());
  put('p-gates-n', `${state.gatesPassed} / ${course.gates.length}`);
  put('p-gates', score.gates.toLocaleString());
  put('time', clock(state.finish));
  put('p-time', score.time.toLocaleString());
  put('p-best-n', score.best?.name ?? 'なし');
  put('p-best', score.best ? `（${score.best.points.toLocaleString()}）` : '');
  result.classList.add('show');
  document.body.classList.add('done');
}

// 着せ替え：滑りを止めて選ぶ。選んだ服はすぐに反映され、次に開いたときも残る
let dressing = false;
let home = true; // 滑る前の画面
let ranking = false;
let paused = false; // 滑っている途中でメニューを開いている
let guiding = false; // 全画面のやり方を見せている
/** いま出すべき画面だけを出す */
const refresh = () => {
  $('home').classList.toggle('show', home && !dressing && !naming && !ranking && !guiding);
  $('guide').classList.toggle('show', guiding);
  $('ranking').classList.toggle('show', ranking);
  $('dress').classList.toggle('show', dressing);
  $('naming').classList.toggle('show', naming);
  $('pause').classList.toggle('show', paused);
  document.body.classList.toggle('paused', paused);
  document.body.classList.toggle('menu', home || dressing);
  $('rider-name').textContent = $('who').textContent = name;
  const best = loadBest(stage);
  $('home-best').textContent = best ? `自己ベスト ${best.toLocaleString()}` : '';
};
let used: KeyboardEvent | null = null;
const start = () => {
  if (!home || dressing || naming || ranking || guiding) return;
  home = false;
  sound.setScene('ride');
  camera.fov = 58;
  controls.reset();
  (document.activeElement as HTMLElement | null)?.blur();
  refresh();
};
$('start').addEventListener('click', start);

/** ステージの名前のボタンを並べる */
const stageButtons = (box: HTMLElement, choose: (s: Stage) => void) => {
  const buttons = STAGES.map((s) => {
    const b = document.createElement('button');
    b.textContent = s.name;
    b.dataset.stage = s.id;
    b.addEventListener('click', () => choose(s));
    return b;
  });
  box.append(...buttons);
  return (now: Stage) => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.stage === now.id)));
};
// ステージを変えるときは、読み込み直して作り直す。前の景色の分の重さを、スマホに残さないため
stageButtons($('stages'), (s) => {
  if (s === stage) return;
  saveStage(s.id);
  $('stages').inert = true;
  document.body.append(loading);
  location.reload();
})(stage);
const look = loadLook();
rider.setLook(look);
const racks = $('racks');
for (const { slot, label } of SLOTS) {
  const rack = document.createElement('div');
  rack.className = 'rack';
  const title = document.createElement('b');
  title.textContent = label;
  const chosen = document.createElement('span');
  const row = document.createElement('div');
  const show = () => {
    chosen.textContent = pick(slot, look[slot]).name;
    [...row.children].forEach((b, i) => b.classList.toggle('on', WARDROBE[slot][i]!.id === look[slot]));
  };
  for (const o of WARDROBE[slot]) {
    const b = document.createElement('button');
    const [one, two] = 'peaks' in o ? [o.deck, o.peaks[1]] : 'yoke' in o ? [o.main, o.plaid ? '#24262b' : o.line] : 'band' in o ? [o.main, o.band] : [o.main, o.main];
    b.style.background = `linear-gradient(135deg, ${one} 58%, ${two} 58%)`;
    b.setAttribute('aria-label', `${label} ${o.name}`);
    b.addEventListener('click', () => {
      look[slot] = o.id;
      rider.setLook(look);
      saveLook(look);
      show();
    });
    row.append(b);
  }
  show();
  rack.append(title, chosen, row);
  racks.append(rack);
}
const setDressing = (on: boolean) => {
  // 滑っている間は着替えられない
  if (naming || ranking || guiding || on === dressing || (on && !home && !shown)) return;
  dressing = on;
  camera.fov = 58;
  controls.reset();
  (document.activeElement as HTMLElement | null)?.blur();
  refresh();
};
// 滑っている途中のメニュー：止めて、続ける・最初から・ホームを選ぶ
const setPause = (on: boolean) => {
  if (on === paused || (on && (home || shown || naming || dressing || ranking || guiding))) return;
  paused = on;
  controls.reset();
  (document.activeElement as HTMLElement | null)?.blur();
  refresh();
};
$('open-menu').addEventListener('click', () => setPause(true));
$('resume').addEventListener('click', () => setPause(false));
$('retry').addEventListener('click', () => {
  setPause(false);
  restart();
});
$('quit').addEventListener('click', () => goHome());
$('wear').addEventListener('click', () => setDressing(true));
$('rewear').addEventListener('click', () => setDressing(true));
$('dressed').addEventListener('click', () => setDressing(false));
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.target instanceof HTMLInputElement) return;
  const button = e.target instanceof HTMLButtonElement;
  const go = !button && (e.code === 'Enter' || e.code === 'Space');
  if (guiding && (e.code === 'Escape' || go)) setGuide(false);
  else if (ranking && (e.code === 'Escape' || go)) setRanking(false);
  else if (paused ? e.code === 'Escape' || go : e.code === 'Escape' && !home && !shown && !dressing && !naming) setPause(!paused);
  else if (e.code === 'KeyR') setRanking(!ranking);
  else if (e.code === 'KeyC') setDressing(!dressing);
  else if (dressing && (e.code === 'Escape' || go)) setDressing(false);
  else if (home && !naming && go) start();
  else return;
  used = e; // 1回押しただけで、次の画面まで進まないようにする
  e.preventDefault();
});

// 全画面：できる機種は押すだけ。iPhone の Safari はできないので、ホーム画面に追加するやり方を見せる
const fullButton = $('full');
const setGuide = (on: boolean) => {
  guiding = on;
  refresh();
};
const alone = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)');
const canFull = document.fullscreenEnabled === true;
const showFull = () => {
  const phone = window.matchMedia('(pointer: coarse)').matches;
  const already = alone.matches || (navigator as { standalone?: boolean }).standalone === true || !!document.fullscreenElement;
  fullButton.hidden = !phone || already || !(canFull || 'standalone' in navigator);
};
showFull();
// iPhone の不具合：横向きのままアイコンから開くと、画面の高さが時計の分だけ短くなり、下に何も描けない帯が残る。
// 一度たてにして戻すと直るので、短いときだけ知らせる（WebKit の報告 336512、313800）
const showTilt = () => {
  const long = Math.max(screen.width, screen.height);
  const short = Math.min(screen.width, screen.height);
  const app = (navigator as { standalone?: boolean }).standalone === true;
  $('tilt').hidden = !(app && Math.abs(window.innerWidth - long) < 3 && short - window.innerHeight > 20);
};
showTilt();
window.addEventListener('resize', showTilt);
window.addEventListener('orientationchange', () => setTimeout(showTilt, 400));
alone.addEventListener('change', showFull);
document.addEventListener('fullscreenchange', showFull);
const goFull = async () => {
  if (!canFull || fullButton.hidden) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch {
    /* 全画面や向きの固定ができない機種でも、そのまま遊べる */
  }
};
fullButton.addEventListener('click', () => (canFull ? void goFull() : setGuide(true)));
// Android などは「滑る」を押すと、そのまま全画面になる
$('start').addEventListener('click', () => void goFull());
$('guide-close').addEventListener('click', () => setGuide(false));

// ランキング：みんなの名前と、一番いい点
const note = $('rank-note');
let board = stage; // 見ているランキングのステージ
const markBoard = stageButtons($('boards'), (s) => {
  if (s === board) return;
  board = s;
  void fillRanking();
});
const rankRow = (tag: string, place: number | string, who: string, points: number) => {
  const row = document.createElement(tag);
  for (const [cls, text] of [['place', `${place}`], ['who', who], ['pts', points.toLocaleString()]] as const) {
    const cell = document.createElement('span');
    cell.className = cls;
    cell.textContent = text;
    row.append(cell);
  }
  return row;
};
let asked = 0;
async function fillRanking() {
  const ask = ++asked;
  markBoard(board);
  const list = $('ranks');
  const mine = $('my-rank');
  list.replaceChildren();
  mine.replaceChildren();
  $('rank-again').hidden = true;
  if (!rankingReady) return void (note.textContent = 'ランキングは準備中です');
  note.textContent = '読み込み中…';
  try {
    const all = await loadRanking(board);
    if (ask !== asked) return;
    note.textContent = all.length ? '' : 'まだ記録がありません。一番乗りになろう！';
    for (const e of all) {
      const place = rankOf(all, e.score);
      const row = rankRow('li', place, e.name, e.score);
      row.classList.toggle('top', place <= 3);
      row.classList.toggle('me', e.id === loadId());
      list.append(row);
    }
    // 表に入っていないときは、自分の点を下に出す
    const best = loadBest(board);
    if (best && !all.some((e) => e.id === loadId())) mine.append(...rankRow('div', '―', name, best).children);
    list.querySelector('.me')?.scrollIntoView({ block: 'nearest' });
  } catch {
    if (ask !== asked) return;
    note.textContent = 'つながりませんでした';
    $('rank-again').hidden = false;
  }
}
const setRanking = (on: boolean) => {
  if (on === ranking || (on && (!home || naming || dressing || guiding))) return;
  ranking = on;
  (document.activeElement as HTMLElement | null)?.blur();
  refresh();
  board = stage;
  if (on) void fillRanking();
};
$('show-ranking').addEventListener('click', () => setRanking(true));
$('rank-close').addEventListener('click', () => setRanking(false));
$('rank-again').addEventListener('click', () => void fillRanking());

// 名前：最初に一度だけ聞く。自分で入れるまで先へ進めない。あとからいつでも変えられる
let name = loadName() ?? '';
let naming = false;
const nameBox = $('name') as HTMLInputElement;
const nameDone = document.querySelector('#naming button') as HTMLButtonElement;
const checkName = () => {
  nameDone.disabled = !cleanName(nameBox.value);
};
nameBox.addEventListener('input', checkName);
function askName() {
  naming = true;
  nameBox.value = name;
  checkName();
  refresh();
  if (keyboard) nameBox.select();
}
document.querySelector('#naming form')!.addEventListener('submit', (e) => {
  e.preventDefault();
  const typed = cleanName(nameBox.value);
  if (!typed) return nameBox.focus();
  saveName(typed);
  name = typed;
  naming = false;
  nameBox.blur();
  window.scrollTo(0, 0); // スマホのキーボードでずれた画面を戻す
  refresh();
  controls.reset();
  void sendBest();
});
$('rename').addEventListener('click', askName);
$('home-rename').addEventListener('click', askName);

/** 最初の場所に戻って、もう一度滑る */
function restart() {
  Object.assign(state, createState());
  Object.assign(score, createScore());
  tricksSeen = fallsSeen = 0;
  trickEl.className = '';
  gateSeen = gateUntil = 0;
  gateTold = railTold = -1;
  gatesEl.className = '';
  shown = wasAir = wasDown = false;
  result.classList.remove('show');
  document.body.classList.remove('done');
  controls.reset();
  trail.reset();
  view.x = steer = bank = brake = tuck = back = camHeading = camRoll = burst = jolt = fall = flail = rise = squash = bob = bobV = 0;
  normal.copy(normalAt(0, 0));
  // 一時的に重くて下がった画質を、元に戻して試し直す
  ratio = Math.min(window.devicePixelRatio, Q.pixelRatio);
  pace = 1 / 60;
  frames = 0;
  resize();
}
document.getElementById('again')!.addEventListener('click', restart);
function goHome() {
  setPause(false);
  restart();
  home = true;
  sound.setScene('home');
  camera.fov = 58;
  refresh();
}
$('to-home').addEventListener('click', goHome);
window.addEventListener('keydown', (e) => {
  // ゴールの瞬間に押していたスペースで、すぐ始まってしまわないようにする
  if (shown && e !== used && !naming && !dressing && !e.repeat && state.time > shownAt + 1 && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    restart();
  }
});

function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  sound.pause(portrait.matches);
  if (portrait.matches || document.hidden) return controls.reset();
  // メニューや、名前や服を選んでいる間は、止めて待つ
  const waiting = home || naming || dressing || paused;
  sound.hush(waiting);
  if (!waiting) keepSmooth(raw);
  draw(waiting ? 0 : Math.min(0.05, raw));
  Object.assign(window, { __awv: { stage: stage.id, state, score, sound: sound.state, song: sound.song, layers: sound.layers, gate: course.gates[0], rail: course.rails[0], ratio, high: HIGH, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } });
}

if (loadName() === null) askName();
refresh();
void sendBest();
// 最初の1枚を描いて準備を済ませてから、滑り出す
draw(0);
loading.remove();
last = performance.now();
requestAnimationFrame(frame);
