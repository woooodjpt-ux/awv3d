import * as THREE from 'three';
import { hash } from '../game/noise.ts';

// 「この点は形の表面からどれだけ離れているか」の式で形を決め、なめらかな立体にする
export type Shape = (x: number, y: number, z: number) => number;
type V = THREE.Vector3;

export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

/** 太さが変わる棒 */
export const cone = (a: V, b: V, r1: number, r2: number): Shape => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const px = x - a.x;
    const py = y - a.y;
    const pz = z - a.z;
    const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / l2));
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (r1 + (r2 - r1) * t);
  };
};
export const ball = (c: V, rx: number, ry: number, rz: number): Shape => {
  const m = Math.min(rx, ry, rz);
  return (x, y, z) => {
    const k = Math.hypot((x - c.x) / rx, (y - c.y) / ry, (z - c.z) / rz);
    return (k - 1) * (k < 1 ? m : (m + Math.max(rx, ry, rz)) / 2);
  };
};
export const box = (c: V, hx: number, hy: number, hz: number, r: number): Shape => (x, y, z) => {
  const a = Math.abs(x - c.x) - hx + r;
  const b = Math.abs(y - c.y) - hy + r;
  const d = Math.abs(z - c.z) - hz + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r;
};
export const join = (k: number, ...s: Shape[]): Shape => (x, y, z) => {
  let d = s[0]!(x, y, z);
  for (let i = 1; i < s.length; i++) d = smin(d, s[i]!(x, y, z), k);
  return d;
};

export function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - ix);
  const fy = s(y - iy);
  const fz = s(z - iz);
  const at = (a: number, b: number, c: number) => hash(ix + a, iy + b + (iz + c) * 157, seed);
  const m = (a: number, b: number, t: number) => a + (b - a) * t;
  return m(
    m(m(at(0, 0, 0), at(1, 0, 0), fx), m(at(0, 1, 0), at(1, 1, 0), fx), fy),
    m(m(at(0, 0, 1), at(1, 0, 1), fx), m(at(0, 1, 1), at(1, 1, 1), fx), fy),
    fz,
  );
}

/** 形の式を、三角形の集まりに変える（surface nets という方法） */
export function sculpt(f: Shape, min: V, max: V, cell: number): THREE.BufferGeometry {
  const nx = Math.ceil((max.x - min.x) / cell) + 1;
  const ny = Math.ceil((max.y - min.y) / cell) + 1;
  const nz = Math.ceil((max.z - min.z) / cell) + 1;
  const val = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[id(i, j, k)] = f(min.x + i * cell, min.y + j * cell, min.z + k * cell);
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  const idx: number[] = [];
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = id(i, j, k);
        let n = 0;
        let x = 0;
        let y = 0;
        let z = 0;
        for (const [a, b] of edges) {
          const va = val[o + corner[a]!]!;
          const vb = val[o + corner[b]!]!;
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          x += (a & 1) + ((b & 1) - (a & 1)) * t;
          y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
          n++;
        }
        if (!n) continue;
        vert[o] = pos.length / 3;
        pos.push(min.x + (i + x / n) * cell, min.y + (j + y / n) * cell, min.z + (k + z / n) * cell);
      }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  const X = 1;
  const Y = nx;
  const Z = nx * ny;
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = id(i, j, k);
        const s = val[o]! < 0;
        if (s !== val[o + X]! < 0) quad(vert[o - Y - Z]!, vert[o - Z]!, vert[o]!, vert[o - Y]!, !s);
        if (s !== val[o + Y]! < 0) quad(vert[o - X - Z]!, vert[o - X]!, vert[o]!, vert[o - Z]!, !s);
        if (s !== val[o + Z]! < 0) quad(vert[o - X - Y]!, vert[o - Y]!, vert[o]!, vert[o - X]!, !s);
      }
  const e = cell * 0.5;
  const nor = new Float32Array(pos.length);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i]!, pos[i + 1]!, pos[i + 2]!];
    n.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    nor.set([n.x, n.y, n.z], i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}
