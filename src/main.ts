import * as THREE from 'three';
import { createState, step } from './game/sim.ts';
import { heightAt } from './game/terrain.ts';
import { createStick } from './input/stick.ts';
import { createCloudSea, createSky, installHaze, SUN } from './view/atmosphere.ts';
import { createPost } from './view/post.ts';
import { HIGH, Q } from './view/quality.ts';
import { createRider } from './view/rider.ts';
import { createMountains, createRocks, createTrees } from './view/scenery.ts';
import { createSnow, createSnowMaterial } from './view/snow.ts';
import { createDust, createPowder, createTrail } from './view/spray.ts';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;

const CLOUDS = -330;
const scene = new THREE.Scene();
installHaze(scene);
const camera = new THREE.PerspectiveCamera(60, 2, 0.25, 12000);
createSky(renderer, scene);

const sun = new THREE.DirectionalLight(0xffc48a, 6.2);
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
const mountains = createMountains(scene, CLOUDS);
const clouds = createCloudSea(scene, CLOUDS);
const rider = createRider();
scene.add(rider.object);
const pointScale = { value: 1 };
const powder = createPowder(scene, pointScale);
const dust = createDust(scene, pointScale);
const trail = createTrail(scene);
const stick = createStick();
const state = createState();
const post = createPost(renderer);

const speedEl = document.getElementById('speed')!;
const distEl = document.getElementById('dist')!;
const hint = document.getElementById('hint')!;
if (!window.matchMedia('(pointer: coarse)').matches) hint.textContent = '← → で曲がる　↑ で加速　↓ でブレーキ';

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
resize();

const portrait = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
const ground = (x: number, d: number) => new THREE.Vector3(x, heightAt(x, d), -d);
const normalAt = (x: number, d: number) =>
  new THREE.Vector3(heightAt(x - 0.6, d) - heightAt(x + 0.6, d), 1.2, heightAt(x, d + 0.6) - heightAt(x, d - 0.6)).normalize();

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
  const input = stick.read();
  acc += dt;
  while (acc >= STEP) {
    step(state, input, STEP);
    acc -= STEP;
  }
  // 計算の1コマより細かい動きをならして、かくつきをなくす
  const ax = state.x + Math.sin(state.heading) * state.speed * acc;
  const ad = state.d + Math.cos(state.heading) * state.speed * acc;

  const ease = (rate: number) => 1 - Math.exp(-rate * dt);
  steer += (input.steer - steer) * ease(6);
  tuck += (Math.max(0, input.lean) - tuck) * ease(5);
  brake += (Math.max(0, -input.lean) - brake) * ease(7);
  bank += (steer * Math.min(0.78, 0.2 + state.speed * 0.028) - bank) * ease(7);

  const at = ground(ax, ad);
  normal.lerp(normalAt(ax, ad), ease(10)).normalize();
  const slope = (heightAt(ax, ad + 0.4) - heightAt(ax, ad - 0.4)) / 0.8;
  if (dt > 0) {
    bobV += ((slope - lastSlope) * state.speed * 0.5 - bob * 130 - bobV * 13 * 1) * dt + (slope - lastSlope) * -state.speed * 0.12;
    bob = THREE.MathUtils.clamp(bob + bobV * dt, -0.12, 0.07);
  }
  lastSlope = slope;

  const skid = brake * 1.15 + steer * 0.16;
  rider.setPose({ steer, bank: bank - brake * 0.3, tuck, brake, bob, time: state.time });
  rider.object.position.copy(at);
  rider.object.quaternion.setFromUnitVectors(UP, normal).multiply(q.setFromAxisAngle(UP, -(state.heading + skid)));

  // 跡と粉雪
  const fwd = new THREE.Vector3(Math.sin(state.heading), 0, -Math.cos(state.heading));
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const edge = Math.min(1, Math.abs(bank) * 1.6);
  trail.add(at.clone().addScaledVector(side, Math.sign(bank) * edge * 0.09), side, 0.13 - edge * 0.05 + brake * 0.42, 0.75 + edge * 0.25);
  const nose = new THREE.Vector3(Math.sin(state.heading + skid), 0, -Math.cos(state.heading + skid));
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
  powder.emit(on(-0.7), on(0.35), throwDir, budget * (0.1 + cut * 0.95) * (1 - brake * 0.6), (0.35 + cut * 0.75 * Math.min(1.3, flow + 0.3)) * (1 - brake * 0.5));
  powder.update(dt);

  // カメラ：低く、近く。速いほど広く見せる
  camHeading += (state.heading * 0.72 - camHeading) * ease(3.6);
  camRoll += (-bank * 0.16 - camRoll) * ease(4);
  view.x += (ax - view.x) * ease(16);
  view.y = at.y;
  view.d = ad;
  const fast = THREE.MathUtils.smoothstep(state.speed, 8, 26);
  const back = 3.7 - fast * 0.35;
  const cx = view.x - Math.sin(camHeading) * back + 0.25;
  const cd = view.d - Math.cos(camHeading) * back;
  const shake = fast * 0.012;
  const t = state.time;
  camera.position.set(cx + Math.sin(t * 31) * shake, Math.max(heightAt(cx, cd) + 0.75, view.y + 1.95 - tuck * 0.25) + Math.sin(t * 37 + 1) * shake, -cd);
  camera.up.set(Math.sin(-camRoll), Math.cos(camRoll), 0);
  camera.lookAt(view.x + Math.sin(camHeading) * 7 - 0.35, view.y - 0.55, -(view.d + Math.cos(camHeading) * 7));
  camera.fov += (58 + fast * 14 + tuck * 3 - camera.fov) * ease(3);
  camera.updateProjectionMatrix();
  pointScale.value = (window.innerHeight * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));

  snow.update(ad);
  trees.update(ad);
  rocks.update(ad);
  mountains.position.set(camera.position.x, camera.position.y, camera.position.z);
  clouds.mesh.position.set(camera.position.x, camera.position.y + CLOUDS, camera.position.z);
  clouds.offset.value.set(camera.position.x, camera.position.z);
  clouds.time.value = t;
  dust.value = t;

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
  distEl.textContent = `${Math.floor(state.d)} m`;
  renderer.info.reset();
  post.render(scene, camera, dt, t);
}

function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  if (portrait.matches || document.hidden) return stick.reset();
  keepSmooth(raw);
  draw(Math.min(0.05, raw));
  Object.assign(window, { __awv: { state, ratio, high: HIGH, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } });
}

// 最初の1枚を描いて準備を済ませてから、滑り出す
draw(0);
document.getElementById('loading')!.remove();
last = performance.now();
requestAnimationFrame(frame);
