import * as THREE from 'three';
import { baseAt } from '../game/terrain.ts';
import { NOISE_GLSL, SUN } from './atmosphere.ts';
import { HIGH } from './quality.ts';

/** 雪の見え方：写真の凹凸、昔の滑り跡、きらめき */
export function createSnowMaterial(nor: THREE.Texture, rough: THREE.Texture, vertexColors = false): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, vertexColors });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.sNor = { value: nor };
    sh.uniforms.sRough = { value: rough };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position,1.)).xyz; vNW = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vW; varying vec3 vNW; uniform sampler2D sNor; uniform sampler2D sRough;
        ${NOISE_GLSL}
        // 前に滑った人たちの跡：溝の傾きと深さ
        vec2 oldTracks(vec3 w){
          float slope = 0., deep = 0.;
          for (int i = 0; i < 7; i++) {
            float f = float(i);
            float c = -18. + f * 5.7 + sin(w.z * (.045 + f*.006) + f*2.1) * (3.2 + sin(f*4.)*2.) + sin(w.z*.011 + f) * 4.;
            float x = (w.x - c) / .17;
            float g = exp(-x*x);
            float rim = exp(-(abs(x)-1.7)*(abs(x)-1.7)*2.);
            slope += x * g * 1.1 - sign(x) * (abs(x)-1.7) * rim * .8;
            deep += g;
          }
          return vec2(slope, deep);
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float dist = length(vViewPosition);
         float roughnessFactor = roughness * (.75 + .4 * texture2D(sRough, vW.xz / 3.1).r);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec3 nA = texture2D(sNor, vW.xz / 3.1).xyz * 2. - 1.;
        vec3 nB = texture2D(sNor, vW.zx / 11.7 + .37).xyz * 2. - 1.;
        float nearF = exp(-dist / 45.);
        vec2 bump = nA.xy * (.55 * nearF + .12) + nB.yx * .38;
        // 風でできた細長い波
        vec2 rp = vec2(vW.x * .55 + vW.z * .16, vW.z * 1.5 - vW.x * .5);
        float r0 = vn(rp), r1 = vn(rp + vec2(.12, 0.)), r2 = vn(rp + vec2(0., .12));
        bump += vec2(r0 - r1, r0 - r2) * 1.1 * exp(-dist / 90.);
        vec2 tr = dist < 160. ? oldTracks(vW) * exp(-dist / 60.) : vec2(0.);
        bump.x += tr.x * .55;
        vec3 nW = normalize(normalize(vNW) + vec3(bump.x, 0., bump.y));
        normal = normalize((viewMatrix * vec4(nW, 0.)).xyz);
        diffuseColor.rgb *= vec3(.93,.95,.985) * (1. - .10 * tr.y) * (.95 + .07 * vn(vW.xz * .21));`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float lit = clamp(reflectedLight.directDiffuse.r * .9, 0., 1.);
        // 雪の中を通った光で、影の際がほんのり暖かくなる
        vec3 vDir = normalize(vW - cameraPosition);
        vec3 sunD = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
        outgoingLight += vec3(1., .62, .34) * pow(max(dot(vDir, sunD), 0.), 5.) * lit * .30;
        // 氷の粒のきらめき
        float cell = ${HIGH ? '95.' : '60.'};
        vec2 gp = floor(vW.xz * cell);
        float g = h21(gp);
        vec3 gn = normalize(nW + (vec3(h21(gp+3.), h21(gp+7.), h21(gp+13.)) - .5) * 1.5);
        float gl = pow(max(dot(gn, normalize(sunD - vDir)), 0.), 260.) * step(.82, g);
        vec2 gf = fract(vW.xz * cell) - .5;
        outgoingLight += vec3(1., .86, .68) * gl * 26. * lit * smoothstep(.5, .1, length(gf)) * exp(-dist / 9.);
        #include <opaque_fragment>`,
      );
  };
  return mat;
}

interface Patch { cols: number; rows: number; cellX: number; cellZ: number; behind: number; centerX: number; hole?: { x: number; ahead: number; behind: number } }

/** 滑る人の周りの雪面。格子の目に合わせて動かすので、地形は揺れない */
function createPatch(scene: THREE.Scene, mat: THREE.Material, p: Patch) {
  const { cols, rows, cellX, cellZ } = p;
  const n = (cols + 1) * (rows + 1);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const index: number[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + cols + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  // 高さは列ごとに覚えておき、新しく見えた所だけ計算する
  const cache = new Map<number, Float32Array>();
  const x0 = p.centerX - (cols * cellX) / 2;
  const row = (r: number) => {
    let h = cache.get(r);
    if (!h) {
      h = new Float32Array(cols + 3);
      for (let c = 0; c < cols + 3; c++) h[c] = baseAt(x0 + (c - 1) * cellX, r * cellZ);
      cache.set(r, h);
    }
    return h;
  };
  let current = NaN;
  const v = new THREE.Vector3();
  return (d: number) => {
    const start = Math.floor((d - p.behind) / cellZ);
    if (start === current) return;
    current = start;
    for (const k of cache.keys()) if (k < start - 1 || k > start + rows + 1) cache.delete(k);
    let i = 0;
    for (let r = 0; r <= rows; r++) {
      const dd = (start + r) * cellZ;
      const up = row(start + r - 1);
      const mid = row(start + r);
      const down = row(start + r + 1);
      for (let c = 0; c <= cols; c++, i += 3) {
        const x = x0 + c * cellX;
        const sunk = p.hole && Math.abs(x) < p.hole.x && dd < d + p.hole.ahead && dd > d - p.hole.behind;
        pos[i] = x;
        pos[i + 1] = mid[c + 1]! - (sunk ? 6 : 0);
        pos[i + 2] = -dd;
        v.set((mid[c]! - mid[c + 2]!) / (2 * cellX), 1, (down[c + 1]! - up[c + 1]!) / (2 * cellZ)).normalize();
        nor[i] = v.x;
        nor[i + 1] = v.y;
        nor[i + 2] = v.z;
      }
    }
    geo.attributes.position!.needsUpdate = true;
    geo.attributes.normal!.needsUpdate = true;
  };
}

export function createSnow(scene: THREE.Scene, mat: THREE.Material): { update(d: number): void } {
  const near = createPatch(scene, mat, { cols: 110, rows: 190, cellX: 1.2, cellZ: 1.2, behind: 26, centerX: 0 });
  const far = createPatch(scene, mat, { cols: 110, rows: 130, cellX: 7, cellZ: 8, behind: 60, centerX: 40, hole: { x: 56, ahead: 178, behind: 12 } });
  return {
    update(d) {
      near(d);
      far(d);
    },
  };
}
