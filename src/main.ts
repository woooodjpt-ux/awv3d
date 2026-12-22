import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { CONFIG } from './game/config.ts';
import { createState, step } from './game/sim.ts';
import { heightAt } from './game/terrain.ts';
import { createStick } from './input/stick.ts';
import { createRider } from './view/rider.ts';
import { createMountains, createTrees } from './view/scenery.ts';
import { createSnow } from './view/snow.ts';
import { createSpray, createTrail } from './view/spray.ts';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.6;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb7d0ea, 90, 330);
const camera = new THREE.PerspectiveCamera(62, 2, 0.1, 2000);

const sunDir = new THREE.Vector3(-0.65, 0.5, -0.35).normalize();
const sky = new Sky();
sky.scale.setScalar(1500);
const u = sky.material.uniforms;
u.turbidity!.value = 2;
u.rayleigh!.value = 0.7;
u.mieCoefficient!.value = 0.003;
u.sunPosition!.value.copy(sunDir);
scene.add(sky);

scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x8ea2bd, 1.5));
const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = sc.bottom = -32;
sc.right = sc.top = 32;
sc.near = 1;
sc.far = 160;
sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);

const snow = createSnow(scene);
const trees = createTrees(scene);
const mountains = createMountains(scene);
const rider = createRider();
scene.add(rider.object);
const spray = createSpray(scene);
const trail = createTrail(scene);
const stick = createStick();
const state = createState();

const speedEl = document.getElementById('speed')!;
const distEl = document.getElementById('dist')!;

const resize = () => {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
};
window.addEventListener('resize', resize);
resize();

const portrait = window.matchMedia('(orientation: portrait)');
const ground = (x: number, d: number) => new THREE.Vector3(x, heightAt(x, d), -d);
const normalAt = (x: number, d: number) =>
  new THREE.Vector3(heightAt(x - 0.5, d) - heightAt(x + 0.5, d), 1, heightAt(x, d + 0.5) - heightAt(x, d - 0.5)).normalize();

const STEP = 1 / 120;
let acc = 0;
let last = performance.now();
let lean = 0;
let tuck = 0;
let camHeading = 0;
const up = new THREE.Vector3(0, 1, 0);
const normal = normalAt(0, 0);
const q = new THREE.Quaternion();

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (portrait.matches || document.hidden) {
    stick.reset();
    requestAnimationFrame(frame);
    return;
  }
  const input = stick.read();
  acc += dt;
  while (acc >= STEP) {
    step(state, input, STEP);
    acc -= STEP;
  }

  const ease = 1 - Math.exp(-8 * dt);
  lean += (input.steer - lean) * ease;
  tuck += (Math.max(0, input.lean) + Math.max(0, -input.lean) * 0.5 - tuck) * ease;
  rider.setPose({ lean, tuck });

  const at = ground(state.x, state.d);
  normal.lerp(normalAt(state.x, state.d), ease).normalize();
  rider.object.position.copy(at);
  rider.object.quaternion.setFromUnitVectors(up, normal).multiply(q.setFromAxisAngle(up, -state.heading));

  const forward = new THREE.Vector3(Math.sin(state.heading), 0, -Math.cos(state.heading));
  const side = new THREE.Vector3(-forward.z, 0, forward.x);
  const lift = (v: THREE.Vector3) => v.setY(heightAt(v.x, -v.z) + 0.03);
  trail.add(lift(at.clone().addScaledVector(side, -0.16)), lift(at.clone().addScaledVector(side, 0.16)));
  const carve = Math.abs(input.steer) + Math.max(0, -input.lean) * 1.5;
  if (carve > 0.25) {
    const dir = side.clone().multiplyScalar(-input.steer * 4).addScaledVector(forward, state.speed * 0.45);
    spray.emit(at, dir, Math.round(carve * state.speed * 0.4));
  }
  spray.update(dt);

  camHeading += (state.heading * 0.6 - camHeading) * (1 - Math.exp(-4 * dt));
  const camD = state.d - Math.cos(camHeading) * 5.2;
  const camX = state.x - Math.sin(camHeading) * 5.2;
  camera.position.set(camX, Math.max(heightAt(camX, camD) + 1.2, at.y + 3.1), -camD);
  camera.lookAt(state.x + Math.sin(camHeading) * 6, at.y - 0.9, -(state.d + Math.cos(camHeading) * 6));
  const fov = 58 + Math.min(16, Math.max(0, state.speed - 8) * 0.85);
  camera.fov += (fov - camera.fov) * ease;
  camera.updateProjectionMatrix();

  snow.update(state.d);
  trees.update(state.d);
  mountains.position.copy(camera.position);
  sky.position.copy(camera.position);
  sun.target.position.copy(at);
  sun.position.copy(at).addScaledVector(sunDir, 70);

  speedEl.textContent = `${Math.round(state.speed * 3.6)} km/h`;
  distEl.textContent = `${Math.floor(state.d)} m`;
  renderer.render(scene, camera);
  Object.assign(window, { __awv: { state, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, half: CONFIG.maxX } });
  requestAnimationFrame(frame);
}
// 滑り出しで固まらないように、描画の準備を先に済ませる
snow.update(0);
trees.update(0);
renderer.compile(scene, camera);
last = performance.now();
requestAnimationFrame(frame);
