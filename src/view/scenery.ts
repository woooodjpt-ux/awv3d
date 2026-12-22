import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../game/config.ts';
import { hash, valueNoise } from '../game/noise.ts';
import { heightAt } from '../game/terrain.ts';

const paint = (geo: THREE.BufferGeometry, color: (y: number, i: number) => THREE.Color) => {
  const p = geo.attributes.position!;
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) color(p.getY(i), i).toArray(colors, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
};

/** 枝の先がぎざぎざで、雪がのった針葉樹 */
function pineGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.14, 0.24, 1.6, 7).toNonIndexed();
  trunk.translate(0, 0.8, 0);
  parts.push(paint(trunk, () => new THREE.Color(0x3b2a1f)));
  const tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers;
    const radius = 2.1 * (1 - k * 0.82);
    const h = 1.7 - k * 0.7;
    const cone = new THREE.ConeGeometry(radius, h, 18, 2, true).toNonIndexed();
    const p = cone.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const a = Math.round((Math.atan2(z, x) / Math.PI) * 9);
      const s = y < 0 ? 0.72 + hash(a, t, 5) * 0.5 : 1;
      p.setXYZ(i, x * s, y - (s - 0.95) * 0.5 * Number(y < 0), z * s);
    }
    cone.computeVertexNormals();
    cone.translate(0, 1.3 + t * 0.72 + h / 2, 0);
    const base = 1.3 + t * 0.72;
    parts.push(
      paint(cone, (y, i) => {
        const up = (y - base) / h;
        const snowy = hash(i, t, 9) * 0.5 + up > 0.62;
        return new THREE.Color(snowy ? 0xdfe9f2 : 0x1d3b2a).multiplyScalar(0.85 + hash(i, t, 3) * 0.3);
      }),
    );
  }
  for (const g of parts) g.deleteAttribute('uv');
  return mergeGeometries(parts);
}

const PER_SIDE = 260;
const SPACING = 1.4;

/** コースの両側の木（飾り。コースの中には生えない） */
export function createTrees(scene: THREE.Scene): { update(d: number): void } {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(pineGeometry(), mat, PER_SIDE * 2);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let current = NaN;
  return {
    update(d: number) {
      const first = Math.floor((d - 25) / SPACING);
      if (first === current) return;
      current = first;
      for (let n = 0; n < PER_SIDE; n++) {
        const row = first + n;
        const slot = ((row % PER_SIDE) + PER_SIDE) % PER_SIDE;
        for (let side = 0; side < 2; side++) {
          const r = hash(row, side, 21);
          const x = (side ? 1 : -1) * (CONFIG.maxX + 1.5 + r * r * 38);
          const dd = row * SPACING + hash(row, side, 22) * SPACING;
          const s = (0.6 + hash(row, side, 23) * 0.9) * (valueNoise(row / 14, side * 7, 24) * 0.8 + 0.6);
          q.setFromAxisAngle(up, hash(row, side, 25) * Math.PI * 2);
          m.compose(new THREE.Vector3(x, heightAt(x, dd) - 0.3, -dd), q, new THREE.Vector3(s, s, s));
          mesh.setMatrixAt(slot * 2 + side, m);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}


/** 遠くの雪山。カメラについてくるので、いつも遠くに見える */
export function createMountains(scene: THREE.Scene): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, fog: false });
  const haze = new THREE.Color(0xa9c6e4);
  for (let i = 0; i < 16; i++) {
    const h = 130 + hash(i, 0, 31) * 170;
    const geo = new THREE.ConeGeometry(h * 1.25, h, 48, 24).toNonIndexed();
    const p = geo.attributes.position!;
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v);
      const y = p.getY(v);
      const z = p.getZ(v);
      const fade = (h / 2 - y) / h;
      const n =
        (valueNoise(x / 45 + i * 9, (y + z) / 45, 32) - 0.5) * 70 + (valueNoise(x / 16, (y - z) / 16, 33) - 0.5) * 22;
      const s = 1 + (n / (h * 0.6)) * fade;
      p.setXYZ(v, x * s, y + n * 0.35 * fade, z * s);
    }
    geo.computeVertexNormals();
    paint(geo, (y, v) => {
      const rock = valueNoise(p.getX(v) / 18, y / 40, 34) > 0.56 || y < -h * 0.3;
      const c = new THREE.Color(rock ? 0x4d5766 : 0xeef4fb);
      return c.lerp(haze, 0.35 + Math.max(0, -y / h) * 0.6);
    });
    const mesh = new THREE.Mesh(geo, mat);
    const a = (i / 16) * Math.PI * 2 + hash(i, 1, 35) * 0.3;
    const dist = 620 + hash(i, 2, 36) * 180;
    mesh.position.set(Math.sin(a) * dist, h / 2 - 300, -Math.cos(a) * dist);
    group.add(mesh);
  }
  scene.add(group);
  return group;
}
