import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../game/config.ts';
import { hash } from '../game/noise.ts';
import { baseAt } from '../game/terrain.ts';
import { HIGH } from './quality.ts';
import { NIGHT } from './theme.ts';

// ナイターの照明：コースの左右に、同じ間隔で交互に立てる
const GAP = 44;
const SIDE = 29.5; // 滑れる範囲の外
const TALL = 13;
const f = (n: number) => n.toFixed(4);

/**
 * 照明の光を、すべての物の明るさの計算に足す。
 * 柱は規則正しく並んでいるので、光源を置かなくても、近くの3本の位置を式で出せる。軽くて、遠くまで照らせる
 */
export function installLamps(): void {
  if (!NIGHT) return;
  const c = THREE.ShaderChunk as Record<string, string>;
  c.lights_fragment_end = /* glsl */ `
  #if defined(RE_Direct) && defined(USE_FOG)
  {
    // 月の影の中は、照明の光も少し弱めて、物が雪から浮いて見えないようにする
    float inShade = 1.;
    #if NUM_DIR_LIGHTS > 0
      inShade = mix(.38, 1., clamp(directLight.color.b / max(directionalLights[0].color.b, 1e-4), 0., 1.));
    #endif
    vec3 lampW = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
    float lampK = floor(-lampW.z / ${f(GAP)});
    for (int i = -1; i <= 1; i++) {
      float k = lampK + float(i);
      float way = mod(k, 2.) < .5 ? -1. : 1.;
      float d = (k + .5) * ${f(GAP)};
      vec3 head = vec3(way * ${f(SIDE - 1.2)}, -d * ${f(Math.tan(CONFIG.slope))} + ${f(TALL)}, -d);
      vec3 to = head - lampW;
      float far2 = dot(to, to);
      to /= sqrt(far2);
      // コースの真ん中へ向けた明かり
      float cone = smoothstep(.40, .93, dot(-to, normalize(vec3(-way * .86, -.62, 0.))));
      directLight.color = vec3(1., .86, .66) * (${f(6400)} / (far2 + 260.)) * (cone + .05) * inShade;
      directLight.direction = normalize((viewMatrix * vec4(to, 0.)).xyz);
      ${HIGH ? 'RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);' : 'reflectedLight.directDiffuse += saturate(dot(geometryNormal, directLight.direction)) * directLight.color * BRDF_Lambert(material.diffuseColor);'}
    }
  }
  #endif
  ${c.lights_fragment_end}`;
}

/** 柱と、まぶしい明かり、そのまわりのにじみ */
export function createLamps(scene: THREE.Scene, scale: { value: number }): void {
  if (!NIGHT) return;
  const from = -3;
  const count = Math.ceil(CONFIG.goal / GAP) + 6;
  const pole = new THREE.CylinderGeometry(0.09, 0.16, TALL + 1.4, 8);
  pole.translate(0, (TALL + 1.4) / 2 - 1, 0);
  const arm = new THREE.BoxGeometry(1.5, 0.1, 0.1);
  arm.translate(-0.6, TALL + 0.25, 0);
  const cross = new THREE.BoxGeometry(0.1, 0.1, 2.7);
  cross.translate(-1.2, TALL + 0.25, 0);
  const steel = mergeGeometries([pole, arm, cross]);
  const faces = [-1, 0, 1].map((k) => {
    const box = new THREE.BoxGeometry(0.16, 0.5, 0.72);
    box.rotateZ(0.62);
    box.translate(-1.3, TALL, k * 0.98);
    return box;
  });
  const metal = new THREE.InstancedMesh(steel, new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.5, metalness: 0.5 }), count);
  const light = new THREE.InstancedMesh(mergeGeometries(faces), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7.6, 5.6) }), count);
  const heads = new Float32Array(count * 3);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const k = from + i;
    const way = ((k % 2) + 2) % 2 === 0 ? -1 : 1;
    const d = (k + 0.5) * GAP;
    const x = way * SIDE;
    const y = baseAt(x, d);
    m.makeScale(way, 1, 1).setPosition(x, y, -d);
    metal.setMatrixAt(i, m);
    light.setMatrixAt(i, m);
    heads.set([x - way * 1.45, y + TALL - 0.05, -d], i * 3);
  }
  metal.material.side = light.material.side = THREE.DoubleSide; // 左右を反転して並べるため
  metal.frustumCulled = light.frustumCulled = false;
  metal.castShadow = true;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(heads, 3));
  const halo = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { scale },
      vertexShader: /* glsl */ `uniform float scale; varying float vA; void main(){
        vec4 mv = viewMatrix * vec4(position, 1.); float far = -mv.z;
        vA = smoothstep(3., 16., far) * exp(-far / 420.);
        mv.xyz *= 1. - .6 / max(far, 1.); // 自分の明かりに隠れないように、少し手前に描く
        gl_Position = projectionMatrix * mv; gl_PointSize = min(9. * scale / max(far, 1.), scale * .42) + 3.; }`,
      fragmentShader: /* glsl */ `varying float vA; void main(){
        float r = length(gl_PointCoord - .5) * 2.;
        float g = pow(max(1. - r, 0.), 3.2) * .55 + exp(-r * r * 90.) * 1.6;
        gl_FragColor = vec4(vec3(1., .84, .60) * g * vA, 1.); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    }),
  );
  halo.frustumCulled = false;
  halo.renderOrder = 9;
  scene.add(metal, light, halo);
}

const time = { value: 0 };
export const twinkle = (t: number) => {
  time.value = t;
};

/** 木に巻いた電球。木と同じ場所に、同じ数だけ重ねて描く */
export function createFairyLights(scene: THREE.Scene, tree: THREE.InstancedMesh, share: number): { sync(): void } {
  if (!NIGHT) return { sync() {} };
  const BULBS = HIGH ? 84 : 52;
  const TURNS = 7;
  const pos: number[] = [];
  const mid: number[] = [];
  const seed: number[] = [];
  const corner = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as const;
  const face = [0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2];
  for (let i = 0; i < BULBS; i++) {
    const k = ((i + 0.5) / BULBS) ** 1.25; // 下の段ほど一周が長いので、多めに付ける
    const y = 0.07 + 0.86 * k;
    const r = 0.2 * (1 - k) ** 0.8 + 0.012;
    const a = ((i + 0.5) / BULBS) * TURNS * Math.PI * 2;
    for (const v of face) {
      pos.push(...corner[v]!);
      mid.push(Math.cos(a) * r, y - r * 0.3, Math.sin(a) * r);
      seed.push(hash(i, 3, 91));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('mid', new THREE.Float32BufferAttribute(mid, 3));
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time },
    vertexShader: /* glsl */ `
      attribute vec3 mid; attribute float seed; uniform float time; varying vec3 vC;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 id = floor(instanceMatrix[3].xz * 4.);
        float pick = h(id), hue = h(id + 7.);
        vec4 w = instanceMatrix * vec4(mid, 1.);
        float far = length(w.xyz - cameraPosition);
        // 遠くでも点が消えないように、離れるほど大きくする
        float size = max(.044, far * .0015);
        float on = step(pick, ${share.toFixed(2)}) * step(abs(instanceMatrix[3].x), 46.) * step(.01, instanceMatrix[1].y); // 木を置かなかった場所には付けない
        vec3 gold = vec3(3.4, 1.75, .55), ice = vec3(.8, 1.9, 3.4), rose = vec3(3.2, .65, .9), leaf = vec3(.6, 2.6, 1.);
        vec3 mixd = seed < .25 ? gold : seed < .5 ? ice : seed < .75 ? rose : leaf;
        vC = hue < .5 ? gold : hue < .74 ? ice : mixd;
        vC *= (.6 + .4 * sin(time * (1.2 + seed * 2.) + seed * 40.)) * exp(-far / 260.) * 1.9;
        gl_Position = projectionMatrix * viewMatrix * vec4(w.xyz + position * size * on, 1.);
      }`,
    fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }',
  });
  const mesh = new THREE.InstancedMesh(geo, mat, tree.instanceMatrix.count);
  mesh.instanceMatrix = tree.instanceMatrix; // 置き場所は木と共有する
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    sync() {
      mesh.count = tree.count;
    },
  };
}

/** 夜は、色の付いた所を自分でも光らせて、遠くから見えるようにする */
export function selfLit<T extends THREE.MeshStandardMaterial>(mat: T, power: number): T {
  if (NIGHT)
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * ${power.toFixed(2)};`);
    };
  return mat;
}

/** 光る線。ジャンプ台のふちと、レールの足元に使う */
export function neon(points: THREE.Vector3[], color: THREE.Color, radius = 0.035): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 2, radius, 6), new THREE.MeshBasicMaterial({ color }));
  return mesh;
}
