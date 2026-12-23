import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../game/config.ts';
import { hash, valueNoise } from '../game/noise.ts';
import { baseAt } from '../game/terrain.ts';
import { NOISE_GLSL } from './atmosphere.ts';
import type { Kinds } from './course.ts';
import { createFairyLights } from './lamps.ts';
import { Q } from './quality.ts';
import { NIGHT, SUN, SUN_GLSL, THEME } from './theme.ts';

/** 雪をかぶった針葉樹の枝を1本、絵として描く */
function branchTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  let k = 0;
  const rnd = () => hash(k++, 0, 77);
  const needles = (x0: number, y0: number, x1: number, y1: number, len: number) => {
    const n = Math.hypot(x1 - x0, y1 - y0) / 1.5;
    const a = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      for (const s of [-1, 1]) {
        const b = a + s * (0.55 + rnd() * 0.5);
        const l = len * (1 - t * 0.45) * (0.7 + rnd() * 0.6);
        const v = rnd();
        g.strokeStyle = `rgb(${18 + v * 26},${38 + v * 34},${26 + v * 20})`;
        g.lineWidth = 1.9;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
        g.stroke();
      }
    }
  };
  const twigs: [number, number, number, number][] = [];
  for (let i = 0; i < 17; i++) {
    const t = 0.06 + i * 0.054;
    const len = (1 - t) * 118 + 16;
    for (const s of [-1, 1]) {
      const x = t * W * 0.94;
      twigs.push([x, H / 2, x + len * (0.62 + rnd() * 0.2), H / 2 + s * len * (0.82 + rnd() * 0.2)]);
    }
  }
  twigs.push([0, H / 2, W * 0.96, H / 2]);
  for (const t of twigs) needles(...t, 17);
  // 雪
  for (const [x0, y0, x1, y1] of twigs) {
    for (let i = 0; i < 21; i++) {
      const t = rnd() ** 0.8;
      const r = 1.6 + rnd() * 6.5 * (1 - t * 0.5);
      const v = 205 + rnd() * 50;
      g.fillStyle = `rgba(${v - 8},${v - 2},${Math.min(255, v + 6)},${0.75 + rnd() * 0.25})`;
      g.beginPath();
      g.ellipse(x0 + (x1 - x0) * t + (rnd() - 0.5) * 9, y0 + (y1 - y0) * t + (rnd() - 0.5) * 9, r * 1.25, r * 0.8, rnd() * 3, 0, 7);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** 高さ約1の木。枝の絵を、段ごとに向きを変えて並べる */
function treeGeometry(seed: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const tiers = 20;
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    const y = 0.08 + 0.885 * k ** 0.86;
    const len = (0.225 * (1 - k) ** 0.78 + 0.03) * (0.85 + hash(t, seed, 41) * 0.3);
    const count = Math.round(9 - k * 3);
    for (let b = 0; b < count; b++) {
      const a = ((b + hash(t, seed, 42)) / count) * Math.PI * 2 + hash(b, t + seed * 50, 43) * 0.5;
      const l = len * (0.75 + hash(b, t + seed * 50, 44) * 0.5);
      const w = l * (0.36 + k * 0.16);
      const droop = 0.72 - k * 1.25 + hash(b, t, 45) * 0.35;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const first = pos.length / 3;
      for (let i = 0; i <= 2; i++) {
        const u = i / 2;
        const yy = y - l * droop * u * u * 1.1 + l * 0.12 * u;
        for (const s of [-1, 0, 1]) {
          const r = l * u;
          pos.push(ca * r - sa * w * s, yy - Math.abs(s) * w * 0.45, sa * r + ca * w * s);
          v.set(ca * (0.45 + u * 0.5) - sa * s * 0.4, 0.75, sa * (0.45 + u * 0.5) + ca * s * 0.4).normalize();
          nor.push(v.x, v.y, v.z);
          uv.push(u, 0.5 + s * 0.5);
        }
      }
      for (let i = 0; i < 2; i++)
        for (let s = 0; s < 2; s++) {
          const q = first + i * 3 + s;
          idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3);
        }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const trunk = new THREE.CylinderGeometry(0.0015, 0.017, 0.97, 7, 1, true);
  trunk.translate(0, 0.47, 0);
  const tu = trunk.attributes.uv!;
  for (let i = 0; i < tu.count; i++) tu.setXY(i, 0.03, 0.5);
  return mergeGeometries([geo, trunk]);
}

// カメラのすぐ近くは細かい点で透かし、ぶつかったときに滑る人が隠れないようにする
const NEAR_FADE = /* glsl */ `#include <clipping_planes_fragment>
  if (smoothstep(2.4, 5.2, length(vViewPosition)) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;`;

function foliageMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.38, roughness: 0.9, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', NEAR_FADE)
      // 裏から見ても同じ明るさにする
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace(
        '#include <opaque_fragment>',
        `vec3 dW = normalize(transpose(mat3(viewMatrix)) * -vViewPosition);
         float thru = pow(max(dot(dW, ${SUN_GLSL}), 0.), 4.);
         outgoingLight += diffuseColor.rgb * ${THEME.leaf} * thru * .9;
         #include <opaque_fragment>`,
      );
  };
  return mat;
}

interface Spot { x: number; d: number; s: number; a: number }

/** 木を生やす場所。左は景色が見えるようにまばら、右は森 */
function treeSpot(row: number, spacing: number, seed: number, reach: number): Spot | null {
  const right = hash(row, seed, 20) < 0.66;
  const r = hash(row, seed, 21);
  const d = (row + hash(row, seed, 22)) * spacing;
  const clump = valueNoise(d / 45, right ? 9 : 3, 24);
  if (hash(row, seed, 26) > (right ? 0.35 + clump : clump * 1.3 - 0.12)) return null;
  const x = right ? CONFIG.maxX + 1.5 + r ** 1.5 * reach : -(CONFIG.maxX + 1.5 + r ** 1.3 * reach * 0.8);
  return { x, d, s: 5 + hash(row, seed, 23) ** 1.6 * 11, a: hash(row, seed, 25) * 6.28 };
}

/** 決まった数の置き場所を、進むにつれて前へ使い回す */
function recycler(count: number, spacing: number, behind: number, place: (slot: number, row: number) => void) {
  let done = NaN;
  return (d: number): boolean => {
    const first = Math.floor((d - behind) / spacing);
    if (first === done) return false;
    const from = Number.isNaN(done) || first < done || first - done > count ? first : done + count;
    for (let row = from; row < first + count; row++) place(((row % count) + count) % count, row);
    done = first;
    return true;
  };
}

export function createTrees(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Kinds & { update(d: number): void } {
  const mat = foliageMaterial(branchTexture());
  const kinds = [1, 2, 3].map(treeGeometry);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const NEAR = 190;
  const near = kinds.map((geo, k) => {
    const n = Math.ceil(Q.trees / 3);
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    createFairyLights(scene, mesh, 0.4);
    const spacing = (NEAR + 45) / n;
    const move = recycler(n, spacing, 45, (slot, row) => {
      const t = treeSpot(row, spacing, 100 + k, 34);
      if (!t) return mesh.setMatrixAt(slot, m.makeScale(0, 0, 0));
      q.setFromAxisAngle(up, t.a);
      mesh.setMatrixAt(slot, m.compose(new THREE.Vector3(t.x, baseAt(t.x, t.d) - t.s * 0.03, -t.d), q, new THREE.Vector3(t.s, t.s, t.s)));
    });
    return (d: number) => {
      if (move(d)) mesh.instanceMatrix.needsUpdate = true;
    };
  });

  // 遠くの森：同じ木を絵に焼いて、板として並べる
  const rt = new THREE.WebGLRenderTarget(256, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const stage = new THREE.Scene();
  stage.environment = scene.environment;
  const flat = new THREE.MeshStandardMaterial({ map: mat.map, alphaTest: 0.3, roughness: 1, side: THREE.DoubleSide });
  stage.add(new THREE.Mesh(kinds[0], flat));
  const key = new THREE.DirectionalLight(NIGHT ? THEME.sunColor : 0xffc890, NIGHT ? 0.9 : 2.2);
  key.position.set(SUN.x, SUN.y, -0.15);
  stage.add(key);
  const cam = new THREE.OrthographicCamera(-0.27, 0.27, 1.0, -0.04, 0.1, 10);
  cam.position.z = 5;
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x1a2620, 0);
  renderer.clear();
  renderer.render(stage, cam);
  renderer.setRenderTarget(null);

  const card = new THREE.PlaneGeometry(0.54, 1.04);
  card.translate(0, 0.48, 0);
  const cardMat = new THREE.MeshBasicMaterial({ map: rt.texture, alphaTest: 0.35, side: THREE.DoubleSide });
  cardMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      `vec3 c = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
       float sc = length(instanceMatrix[1].xyz);
       vec2 f = normalize(cameraPosition.xz - c.xz);
       vec3 wp = c + vec3(f.y, 0., -f.x) * position.x * sc + vec3(0., position.y * sc, 0.);
       vec4 mvPosition = viewMatrix * vec4(wp, 1.);
       gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  const farMesh = new THREE.InstancedMesh(card, cardMat, Q.farTrees);
  farMesh.frustumCulled = false;
  scene.add(farMesh);
  const LEN = 760;
  const spacing = LEN / Q.farTrees;
  const moveFar = recycler(Q.farTrees, spacing, -NEAR + 4, (slot, row) => {
    const t = treeSpot(row, spacing, 200, 210);
    if (!t) return farMesh.setMatrixAt(slot, m.makeScale(0, 0, 0));
    const s = t.s * 1.1;
    farMesh.setMatrixAt(slot, m.makeScale(s, s, s).setPosition(t.x, baseAt(t.x, t.d) - 0.4, -t.d));
  });
  return {
    geos: kinds,
    mat,
    update(d) {
      for (const f of near) f(d);
      if (moveFar(d)) farMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

const ROCK_GLSL = /* glsl */ `
vec3 rockColor(vec3 p, float up){
  float a = fbm(p.xy*.9 + p.z*.7), b = fbm(p.zy*3.1 + p.x*2.);
  vec3 r = mix(vec3(.075,.070,.072), vec3(.27,.235,.205), a*.9 + b*.35 - .15);
  return r * (.65 + .6 * vn(vec2(p.x+p.z, p.y*2.6)*2.3));
}`;

/** 斜面から突き出た岩。上には雪が積もる */
export function createRocks(scene: THREE.Scene): Kinds & { update(d: number): void } {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 rockM = modelMatrix * instanceMatrix; vW = (rockM * vec4(position,1.)).xyz; vNW = mat3(rockM) * normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', NEAR_FADE)
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vNW; ${NOISE_GLSL} ${ROCK_GLSL}`)
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 nW = normalize(vNW);
         vec2 pa = vec2(vW.x + vW.z, vW.y * 1.7) * 1.9;
         float e0 = fbm(pa), e1 = fbm(pa + vec2(.07,0.)), e2 = fbm(pa + vec2(0.,.07));
         nW = normalize(nW + vec3((e0-e1)*5., (e0-e2)*4., (e0-e1)*4.));
         float cap = smoothstep(.50, .68, nW.y + (fbm(vW.xz*1.3) - .5) * .5);
         diffuseColor.rgb = mix(rockColor(vW, nW.y), vec3(.90,.93,.97), cap);
         nW = normalize(mix(nW, normalize(vNW), cap * .7));
         normal = normalize((viewMatrix * vec4(nW,0.)).xyz);`,
      );
  };
  const geos = [0, 1, 2].map((k) => {
    let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 8);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    geo = mergeVertices(geo, 1e-4);
    const p = geo.attributes.position!;
    const v = new THREE.Vector3();
    // 平らな面で何度も切って、割れた岩の形にする
    const cuts = Array.from({ length: 15 }, (_, i) => {
      const n = new THREE.Vector3(hash(i, k, 51) - 0.5, (hash(i, k, 52) - 0.4) * 0.8, hash(i, k, 53) - 0.5).normalize();
      return { n, r: 0.52 + hash(i, k, 54) * 0.33 };
    });
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      for (const c of cuts) {
        const over = v.dot(c.n) - c.r;
        if (over > 0) v.addScaledVector(c.n, -over * 0.93);
      }
      const n = valueNoise(v.x * 4 + k * 9, v.y * 4 + v.z * 5, 55) - 0.5;
      v.multiplyScalar(1 + n * 0.14);
      p.setXYZ(i, v.x, v.y * 1.15, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  });
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const n = Math.ceil(Q.rocks / 3);
  const spacing = 330 / n;
  const updates = geos.map((geo, k) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    const move = recycler(n, spacing, 40, (slot, row) => {
      const d = (row + hash(row, k, 61)) * spacing;
      const right = hash(row, k, 62) < 0.8;
      const cliff = valueNoise(d / 60, 5, 63);
      const r = hash(row, k, 64);
      const x = right ? CONFIG.maxX + 5 + r * 38 : -(CONFIG.maxX + 6 + r * 26);
      const s = (0.8 + hash(row, k, 65) ** 2 * 5.5) * (right ? 0.45 + cliff * 1.25 : 0.55);
      e.set(hash(row, k, 66) * 0.5, hash(row, k, 67) * 6.28, hash(row, k, 68) * 0.5);
      mesh.setMatrixAt(slot, m.compose(new THREE.Vector3(x, baseAt(x, d) + s * 0.12, -d), q.setFromEuler(e), new THREE.Vector3(s, s * (0.8 + hash(row, k, 69) * 0.7), s * 1.1)));
    });
    return (d: number) => {
      if (move(d)) mesh.instanceMatrix.needsUpdate = true;
    };
  });
  return { geos, mat, update: (d) => updates.forEach((f) => f(d)) };
}

/** 遠くの雪山の連なり。カメラについてくるので、いつも遠くに見える */
export function createMountains(scene: THREE.Scene, cloudLevel: number): THREE.Mesh {
  const A = 720;
  const R = 90;
  const ridged = (x: number, y: number) => {
    let a = 0.5;
    let s = 0;
    let w = 1;
    for (let i = 0; i < 7; i++) {
      const n = (1 - Math.abs(valueNoise(x, y, 70 + i) * 2 - 1)) ** 2;
      s += n * a * w;
      w = Math.min(1, n * 1.7);
      const t = x * 1.7 + y * 1.1;
      y = -x * 1.1 + y * 1.7;
      x = t;
      a *= 0.5;
    }
    return s;
  };
  const pos = new Float32Array((A + 1) * (R + 1) * 3);
  const idx: number[] = [];
  let i = 0;
  for (let r = 0; r <= R; r++) {
    const rad = 1300 + 6200 * (r / R) ** 1.25;
    for (let a = 0; a <= A; a++) {
      const t = ((a % A) / A) * Math.PI * 2;
      const x = Math.sin(t) * rad;
      const z = -Math.cos(t) * rad;
      // 太陽の方は低めにして、朝日が見えるようにする
      const toSun = Math.max(0, (x * SUN.x + z * SUN.z) / (rad * Math.hypot(SUN.x, SUN.z)));
      const big = valueNoise(x / 1500 + 20, z / 1500 + 20, 80);
      const amp = (500 + 1150 * big) * (0.45 + 0.55 * Math.min(1, rad / 3200)) * (1 - 0.45 * toSun ** 10);
      const h = (ridged(x / 1450 + 40, z / 1450 + 40) - 0.28) * amp * 1.55;
      pos.set([x, cloudLevel - 90 + h, z], i);
      i += 3;
      if (r < R && a < A) {
        const q = r * (A + 1) + a;
        idx.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vNP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNP = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vP; varying vec3 vNP; ${NOISE_GLSL}`)
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 nW = normalize(vNP); if (nW.y < 0.) nW = -nW;
         vec2 mp = vP.xz * .011;
         float f0 = fbm(mp), f1 = fbm(mp + vec2(.06,0.)), f2 = fbm(mp + vec2(0.,.06));
         nW = normalize(nW + vec3(f0-f1, 0., f0-f2) * 5.);
         float rock = smoothstep(.70, .56, nW.y + (fbm(vP.xz*.004 + vP.y*.006) - .5) * .34);
         diffuseColor.rgb = mix(vec3(.88,.91,.96), vec3(.12,.115,.13) * (.6 + f0), rock);
         normal = normalize((viewMatrix * vec4(nW,0.)).xyz);`,
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
