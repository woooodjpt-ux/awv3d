import * as THREE from 'three';
import { heightAt } from '../game/terrain.ts';
import { NOISE_GLSL, SUN } from './atmosphere.ts';
import { Q } from './quality.ts';

const SUN_G = `vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)})`;

/** 舞い上がる粉雪。朝日が透けて光る */
export function createPowder(scene: THREE.Scene, scale: { value: number }) {
  const N = Q.powder;
  const pos = new Float32Array(N * 3).fill(1e6);
  const info = new Float32Array(N * 3); // 大きさ、濃さ、模様の番号
  const vel = new Float32Array(N * 3);
  const age = new Float32Array(N).fill(9);
  const span = new Float32Array(N).fill(1);
  const kind = new Uint8Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('info', new THREE.BufferAttribute(info, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale },
    vertexShader: /* glsl */ `
      attribute vec3 info; varying vec2 vI; varying vec3 vRel; uniform float scale;
      void main(){ vI = info.yz; vRel = position - cameraPosition; vec4 mv = viewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mv; float s = info.x * scale / max(.3, -mv.z); gl_PointSize = min(s, scale * .3);
        // カメラに近い雪は透明にする。画面を覆ってちかちかするのを防ぐ
        vI.x *= smoothstep(1.7, 3.9, -mv.z); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vI; varying vec3 vRel; ${NOISE_GLSL}
      void main(){
        vec2 p = gl_PointCoord - .5; float r = length(p) * 2.;
        float n = vn(p * 5. + vI.y * 40.) * .6 + vn(p * 12. + vI.y * 70.) * .4;
        if (vI.x > .3) n = .5; // 小さな粒は丸く
        float a = smoothstep(1., .1, r + (n - .5) * .7) * vI.x;
        if (a < .004) discard;
        float thru = pow(max(dot(normalize(vRel), ${SUN_G}), 0.), 3.);
        vec3 c = vec3(.62,.72,.92) * .85 + vec3(1.35,.98,.68) * (.42 + thru * .75) * (.55 + n * .7);
        c = min(c, vec3(1.25, 1.16, 1.08));
        gl_FragColor = vec4(c, a);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 10;
  scene.add(pts);
  let next = 0;
  let debt = 0;
  const r = () => Math.random() - 0.5;
  return {
    /** at と to の間から、dir の向きへ吹き上げる */
    emit(at: THREE.Vector3, to: THREE.Vector3, dir: THREE.Vector3, rate: number, power: number) {
      debt += rate;
      for (; debt >= 1; debt--) {
        const i = next;
        next = (next + 1) % N;
        const t = Math.random();
        for (let a = 0; a < 3; a++) pos[i * 3 + a] = at.getComponent(a) + (to.getComponent(a) - at.getComponent(a)) * t + r() * 0.12;
        const grain = Math.random() < 0.55;
        kind[i] = grain ? 1 : 0;
        const k = (0.35 + Math.random() * 0.9) * (grain ? 1.25 : 0.8);
        vel[i * 3] = dir.x * k + r() * 1.4 * power;
        vel[i * 3 + 1] = (0.5 + Math.random() * 3.4) * power * (grain ? 1.2 : 0.75) + dir.y * k;
        vel[i * 3 + 2] = dir.z * k + r() * 1.4 * power;
        age[i] = 0;
        span[i] = grain ? 0.4 + Math.random() * 0.5 : 0.7 + Math.random() * 1.1;
        info[i * 3 + 2] = Math.random();
      }
    },
    update(dt: number) {
      for (let i = 0; i < N; i++) {
        if (age[i]! >= span[i]!) {
          info[i * 3 + 1] = 0;
          continue;
        }
        age[i]! += dt;
        const t = Math.min(1, age[i]! / span[i]!); // 1 を超えると濃さが計算できない値になり、画面が真っ白に壊れる
        const grain = kind[i] === 1;
        const slow = Math.exp(-(grain ? 0.8 : 3.2) * dt);
        for (let a = 0; a < 3; a++) {
          vel[i * 3 + a]! *= slow;
          pos[i * 3 + a]! += vel[i * 3 + a]! * dt;
        }
        vel[i * 3 + 1]! -= (grain ? 8.5 : 1.7) * dt;
        const floor = heightAt(pos[i * 3]!, -pos[i * 3 + 2]!) + 0.02;
        if (pos[i * 3 + 1]! < floor) pos[i * 3 + 1] = floor;
        info[i * 3] = grain ? 0.012 + 0.02 * info[i * 3 + 2]! ** 2 : 0.22 + t * 1.15;
        info[i * 3 + 1] = grain ? 0.35 + 0.5 * (1 - t * t) : 0.2 * (1 - t) ** 1.4 * Math.min(1, t * 9);
      }
      geo.attributes.position!.needsUpdate = true;
      geo.attributes.info!.needsUpdate = true;
    },
  };
}

/** 空気中でちらちら光る氷の粒 */
export function createDust(scene: THREE.Scene, scale: { value: number }): { value: number } {
  const time = { value: 0 };
  const p = new Float32Array(Q.dust * 3).map(() => Math.random());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time, scale },
    vertexShader: /* glsl */ `
      uniform float time; uniform float scale; varying float vA;
      void main(){
        vec3 size = vec3(16., 8., 16.);
        vec3 w = position * size + vec3(time*.5, -time*.35, time*.2) + sin(time*.9 + position.zxy*30.)*.15;
        w = mod(w - cameraPosition, size) - size*.5;
        vec4 mv = viewMatrix * vec4(w + cameraPosition, 1.);
        float tw = pow(.5 + .5*sin(time*(3.+position.x*5.) + position.y*60.), 6.);
        float thru = pow(max(dot(normalize(w), ${SUN_G}), 0.), 4.);
        vA = (.08 + tw*.9) * (.15 + thru*2.2) * smoothstep(8., 4., length(w)) * smoothstep(.6, 1.6, length(w));
        gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, .014 * scale / max(.4, -mv.z));
      }`,
    fragmentShader: 'varying float vA; void main(){ float a = smoothstep(.5,.0,length(gl_PointCoord-.5)); gl_FragColor = vec4(vec3(2.2,1.7,1.2), a*min(vA,1.)); }',
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 11;
  scene.add(pts);
  return time;
}

const MARKS = 220;
// 溝の断面：横の位置、色の濃さ、面の傾き
const PROFILE = [[-2.1, 0, 0], [-1.45, 0.5, -0.9], [-1.05, 0.9, 0.9], [-0.7, 1, 1.1], [0, 1, 0], [0.7, 1, -1.1], [1.05, 0.9, -0.9], [1.45, 0.5, 0.9], [2.1, 0, 0]] as const;

/** 滑った跡。平らな帯だが、光の当たり方だけ溝の形にして深く見せる */
export function createTrail(scene: THREE.Scene) {
  const P = PROFILE.length;
  const pos = new Float32Array(MARKS * P * 3);
  const nor = new Float32Array(MARKS * P * 3);
  const col = new Float32Array(MARKS * P * 4);
  const idx: number[] = [];
  for (let i = 0; i < MARKS - 1; i++)
    for (let j = 0; j < P - 1; j++) {
      const a = i * P + j;
      idx.push(a, a + 1, a + P, a + 1, a + P + 1, a + P);
    }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = 7;
  scene.add(mesh);
  const last = new THREE.Vector3(1e9, 0, 0);
  let started = false;
  const row = P * 3;
  const write = (r: number, at: THREE.Vector3, side: THREE.Vector3, half: number, depth: number) => {
    PROFILE.forEach(([u, a, n], j) => {
      const o = r * row + j * 3;
      const x = at.x + side.x * u * half;
      const z = at.z + side.z * u * half;
      pos.set([x, heightAt(x, -z) + 0.012, z], o);
      const v = new THREE.Vector3(side.x * n, 1.1, side.z * n).normalize();
      nor.set([v.x, v.y, v.z], o);
      col.set([0.8, 0.86, 0.95, a * depth], (r * P + j) * 4);
    });
  };
  return {
    /** 跡を消して、新しい場所から引き直す */
    reset() {
      started = false;
      last.set(1e9, 0, 0);
    },
    add(at: THREE.Vector3, side: THREE.Vector3, half: number, depth: number) {
      if (!started) {
        for (let r = 0; r < MARKS; r++) write(r, at, side, half, 0);
        started = true;
      } else if (last.distanceTo(at) > 0.28) {
        pos.copyWithin(0, row);
        nor.copyWithin(0, row);
        col.copyWithin(0, P * 4);
        last.copy(at);
      }
      write(MARKS - 1, at, side, half, depth);
      for (const k of ['position', 'normal', 'color']) geo.attributes[k]!.needsUpdate = true;
    },
  };
}
