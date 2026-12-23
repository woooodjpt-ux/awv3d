import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../game/config.ts';
import { course } from '../game/course.ts';
import { baseAt, heightAt, railTop } from '../game/terrain.ts';
import { createFairyLights, neon, selfLit } from './lamps.ts';
import { HIGH } from './quality.ts';
import { NIGHT } from './theme.ts';

export interface Kinds { geos: THREE.BufferGeometry[]; mat: THREE.Material }

const paint = (g: THREE.BufferGeometry, c: THREE.Color) => {
  const n = g.attributes.position!.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
};
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);

/** コースの中の木と岩。近くにある分だけを描く */
export function createObstacles(scene: THREE.Scene, trees: Kinds, rocks: Kinds) {
  const BEHIND = 30;
  const AHEAD = HIGH ? 420 : 300;
  const MAX = 90;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const sets = (['tree', 'rock'] as const).flatMap((kind) => {
    const { geos, mat } = kind === 'tree' ? trees : rocks;
    return geos.map((geo, k) => {
      const mesh = new THREE.InstancedMesh(geo, mat, MAX);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      const list = course.obstacles.filter((o, i) => o.kind === kind && i % geos.length === k);
      const place = list.map((o) => {
        const tree = kind === 'tree';
        q.setFromAxisAngle(up, o.turn);
        const y = baseAt(o.x, o.d) + o.s * (tree ? -0.03 : 0.1);
        return m.compose(new THREE.Vector3(o.x, y, -o.d), q, new THREE.Vector3(o.s, o.s * (tree ? 1 : 0.85), o.s)).clone();
      });
      // 夜は、よける木がすべて電球で光る
      const lights = kind === 'tree' ? createFairyLights(scene, mesh, 1) : null;
      return { mesh, list, place, lights };
    });
  });
  let done = NaN;
  return {
    update(d: number) {
      const cell = Math.floor(d / 10);
      if (cell === done) return;
      done = cell;
      for (const { mesh, list, place, lights } of sets) {
        let n = 0;
        list.forEach((o, i) => {
          if (o.d > d - BEHIND && o.d < d + AHEAD && n < MAX) mesh.setMatrixAt(n++, place[i]!);
        });
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
        lights?.sync();
      }
    },
  };
}

/** ジャンプ台：雪の坂に青い線を引き、左右に旗を立てる */
export function createKickers(scene: THREE.Scene, snow: THREE.MeshStandardMaterial): void {
  const L = CONFIG.kickerLength;
  const W = CONFIG.kickerHalf + CONFIG.kickerSide;
  const white = new THREE.Color(1, 1, 1);
  const blue = new THREE.Color(0.05, 0.22, 0.62);
  const cloth = selfLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 0.3);
  const COLS = 76;
  const ROWS = 48;
  for (const k of course.kickers) {
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const c = new THREE.Color();
    for (let r = 0; r <= ROWS; r++)
      for (let i = 0; i <= COLS; i++) {
        const u = (i / COLS) * 2 - 1;
        const x = k.x + u * W;
        const d = k.d + (r / ROWS) * L;
        const rim = i === 0 || i === COLS || r === 0;
        pos.push(x, heightAt(x, d) + (rim ? -0.12 : 0.035), -d);
        // 両わきと台の先を染めて、遠くからでも分かるようにする
        const ax = Math.abs(x - k.x);
        const line = Math.abs(ax - CONFIG.kickerHalf + 0.25) < 0.13 || (r / ROWS > 0.95 && ax < CONFIG.kickerHalf);
        c.copy(line ? blue : white);
        col.push(c.r, c.g, c.b);
        if (r < ROWS && i < COLS) {
          const a = r * (COLS + 1) + i;
          const b = a + COLS + 1;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    // 台の先の切り立った壁
    const top = ROWS * (COLS + 1);
    const wall = pos.length / 3;
    for (let i = 0; i <= COLS; i++) {
      const x = pos[(top + i) * 3]!;
      for (const y of [pos[(top + i) * 3 + 1]!, baseAt(x, k.d + L) - 0.2]) {
        pos.push(x, y, -(k.d + L));
        col.push(1, 1, 1);
      }
      if (i < COLS) {
        const a = wall + i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const ramp = new THREE.Mesh(geo, snow);
    ramp.castShadow = ramp.receiveShadow = true;
    scene.add(ramp);
    if (NIGHT) {
      // ふちを光らせて、夜でも遠くから分かるようにする
      const glow = new THREE.Color(0.35, 1.9, 3.6);
      const edge = CONFIG.kickerHalf - 0.25;
      const p = (x: number, d: number) => new THREE.Vector3(x, heightAt(x, d) + 0.06, -d);
      for (const s of [-1, 1]) scene.add(neon(Array.from({ length: 13 }, (_, i) => p(k.x + s * edge, k.d + 0.3 + (i / 12) * (L - 0.5))), glow));
      scene.add(neon(Array.from({ length: 13 }, (_, i) => p(k.x + (i / 6 - 1) * edge, k.d + L - 0.2)), glow));
    }

    const parts: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1])
      for (const d of [k.d + 0.4, k.d + L - 0.3]) {
        const x = k.x + s * (W + 0.35);
        const y = baseAt(x, d);
        parts.push(at(paint(new THREE.CylinderGeometry(0.025, 0.03, 2.5, 8), new THREE.Color(0.08, 0.09, 0.1)), x, y + 1.15, -d));
        const flag = new THREE.PlaneGeometry(0.62, 1.15, 6, 1);
        const p = flag.attributes.position!;
        for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.31) * 6 + d) * 0.06 * (p.getX(i) + 0.31));
        flag.computeVertexNormals();
        if (s < 0) flag.rotateY(Math.PI);
        parts.push(at(paint(flag, new THREE.Color(0.85, 0.2, 0.03)), x + s * 0.33, y + 1.78, -d));
      }
    const flags = new THREE.Mesh(mergeGeometries(parts), cloth);
    flags.castShadow = flags.receiveShadow = true;
    scene.add(flags);
  }
}

/** レール：雪に立てた鉄の手すり。入り口は低く曲げ、オレンジの旗で目立たせる */
export function createRails(scene: THREE.Scene): void {
  const steel = selfLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55 }), 0.5);
  const cloth = selfLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 0.3);
  const top = new THREE.Color(0.95, 0.3, 0.04);
  const post = new THREE.Color(0.1, 0.12, 0.15);
  const R = 0.055;
  for (const r of course.rails) {
    const L = CONFIG.railLength;
    const line: THREE.Vector3[] = [];
    for (let k = 0; k <= L; k += 1) line.push(new THREE.Vector3(r.x, railTop(r, r.d + k) - R, -(r.d + k)));
    // 両はしは雪の中へ曲げる
    const start = line[0]!;
    const end = line[line.length - 1]!;
    line.unshift(new THREE.Vector3(r.x, baseAt(r.x, r.d - 1.1) - 0.15, start.z + 1.1), new THREE.Vector3(r.x, start.y - 0.12, start.z + 0.4));
    line.push(new THREE.Vector3(r.x, end.y - 0.16, end.z - 0.4), new THREE.Vector3(r.x, baseAt(r.x, r.d + L + 0.9) - 0.15, end.z - 0.9));
    const parts = [paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 110, R, 10), top)];
    for (let k = 1; k < L; k += 5) {
      const y = railTop(r, r.d + k) - R;
      const low = baseAt(r.x, r.d + k) - 0.3;
      parts.push(at(paint(new THREE.CylinderGeometry(0.035, 0.035, y - low, 8), post), r.x, (y + low) / 2, -(r.d + k)));
    }
    const flags: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const x = r.x + s * 2.3;
      const d = r.d - 0.5;
      const y = baseAt(x, d);
      parts.push(at(paint(new THREE.CylinderGeometry(0.035, 0.045, 4.4, 8), post), x, y + 2.1, -d));
      const flag = new THREE.PlaneGeometry(0.95, 1.9, 8, 1);
      const p = flag.attributes.position!;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.47) * 6) * 0.05);
      flag.computeVertexNormals();
      flags.push(at(paint(flag, top), x + s * 0.5, y + 3.25, -d));
    }
    if (NIGHT) scene.add(neon(Array.from({ length: L / 2 + 1 }, (_, i) => new THREE.Vector3(r.x, railTop(r, r.d + i * 2) - R * 2.6, -(r.d + i * 2))), new THREE.Color(3.4, 1.2, 0.25), 0.03));
    for (const mesh of [new THREE.Mesh(mergeGeometries(parts), steel), new THREE.Mesh(mergeGeometries(flags), cloth)]) {
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
}

/** 旗門：赤と青が交互のポール。触れるとしなって戻る */
export function createGates(scene: THREE.Scene) {
  const cloth = selfLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), 0.9);
  const kinds = [new THREE.Color(0.78, 0.03, 0.03), new THREE.Color(0.02, 0.13, 0.7)].map((color) => {
    const pole = paint(new THREE.CylinderGeometry(0.042, 0.048, 2.5, 10), color);
    const band = paint(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), new THREE.Color(0.9, 0.9, 0.88));
    const flag = new THREE.PlaneGeometry(1.05, 0.7, 8, 1);
    const p = flag.attributes.position!;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 8) * 0.045);
    flag.computeVertexNormals();
    return mergeGeometries([at(pole, 0, 1.15, 0), at(band, 0, 1.45, 0), at(paint(flag, color), 0.55, 2.0, 0)]);
  });
  const poles = course.gates.flatMap((g) =>
    [-1, 1].map((s) => {
      const mesh = new THREE.Mesh(kinds[g.n % 2], cloth);
      const x = g.x + s * CONFIG.gateHalf;
      mesh.position.set(x, baseAt(x, g.d), -g.d);
      mesh.scale.x = s; // 旗は門の外側へ
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      return { mesh, x, d: g.d, bend: 0, speed: 0, way: s };
    }),
  );
  return {
    update(x: number, d: number, height: number, dt: number) {
      for (const p of poles) {
        const near = Math.abs(p.d - d);
        p.mesh.visible = p.d > d - 20 && p.d < d + 330;
        if (near < 0.7 && Math.abs(p.x - x) < 0.6 && height < 2.1) {
          p.speed = 16;
          p.way = Math.sign(p.x - x) || p.way;
        }
        if (p.bend === 0 && p.speed === 0) continue;
        p.speed += (-p.bend * 190 - p.speed * 5) * dt;
        p.bend = Math.min(1.35, p.bend + p.speed * dt);
        if (Math.abs(p.bend) + Math.abs(p.speed) < 0.01) p.bend = p.speed = 0;
        p.mesh.rotation.set(-p.bend, 0, -p.way * p.bend * 0.35);
      }
    },
  };
}

/** ゴール：左右の柱に張った横断幕と、雪の上の線 */
export function createGoal(scene: THREE.Scene): void {
  const D = CONFIG.goal;
  const HALF = 17;
  const LOW = 5.2;
  const TALL = 2.6;
  const feet = [-HALF, HALF].map((x) => baseAt(x, D));
  const level = Math.max(...feet, baseAt(0, D));

  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#14202e';
  g.fillRect(0, 0, 2048, 160);
  ['#1d5a68', '#e08a3c', '#c9502a'].forEach((color, i) => {
    g.fillStyle = color;
    for (const x0 of [0, 1448]) {
      g.beginPath();
      g.moveTo(x0, 160);
      for (let x = 0; x <= 600; x += 50) g.lineTo(x0 + x, 60 + i * 26 + Math.abs(((x * (1.3 + i * 0.4) + i * 70) % 200) - 100) * 0.55);
      g.lineTo(x0 + 600, 160);
      g.fill();
    }
  });
  g.fillStyle = '#f7ecd8';
  g.font = '900 132px system-ui';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('G O A L', 1024, 86);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, TALL, 0.14), new THREE.MeshStandardMaterial({ map, roughness: 0.8, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: NIGHT ? 1.3 : 0.28 }));
  banner.position.set(0, level + LOW + TALL / 2, -D);

  const metal = new THREE.Color(0.1, 0.11, 0.13);
  const parts: THREE.BufferGeometry[] = [];
  for (const [i, s] of [-1, 1].entries()) {
    const tall = level + LOW + TALL + 0.5 - feet[i]!;
    for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as const)
      parts.push(at(paint(new THREE.CylinderGeometry(0.055, 0.055, tall + 0.6, 8), metal), s * (HALF + 0.5) + dx, feet[i]! + tall / 2 - 0.3, -D + dz));
    for (let y = 0.4; y < tall - 0.6; y += 0.85)
      for (const dz of [-0.4, 0.4]) {
        const bar = paint(new THREE.CylinderGeometry(0.03, 0.03, 1.17, 6), metal);
        bar.rotateZ((Math.floor(y / 0.85) % 2 ? 1 : -1) * 0.75);
        parts.push(at(bar, s * (HALF + 0.5), feet[i]! + y + 0.42, -D + dz));
      }
  }
  const towers = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.6 }));

  // 雪に沿わせた赤い線
  const line = new THREE.PlaneGeometry(HALF * 2, 0.7, 60, 1);
  const p = line.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const d = D + p.getY(i);
    p.setXYZ(i, p.getX(i), baseAt(p.getX(i), d) + 0.07, -d);
  }
  line.computeVertexNormals();
  const stripe = new THREE.Mesh(line, new THREE.MeshStandardMaterial({ color: 0xb3260f, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  for (const mesh of [banner, towers]) mesh.castShadow = true;
  for (const mesh of [banner, towers, stripe]) {
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
