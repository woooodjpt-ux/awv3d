import * as THREE from 'three';
import { heightAt } from '../game/terrain.ts';
import { snowNormalMap } from './textures.ts';

const COLS = 96;
const ROWS = 180;
const WIDTH = 144;
const CELL_Z = 1.5;
const BEHIND = 30;

/** 滑る人の周りの雪面。格子の目に合わせて動かすので、地形は揺れない */
export function createSnow(scene: THREE.Scene): { update(d: number): void } {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((COLS + 1) * (ROWS + 1) * 3);
  const uv = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
  const index: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = r * (COLS + 1) + c;
      const b = a + COLS + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));

  const normalMap = snowNormalMap();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf2f6fb, roughness: 0.82, normalMap, normalScale: new THREE.Vector2(0.55, 0.55) });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);

  let current = NaN;
  return {
    update(d: number) {
      const start = Math.floor((d - BEHIND) / CELL_Z / 2) * 2;
      if (start === current) return;
      current = start;
      let i = 0;
      for (let r = 0; r <= ROWS; r++) {
        const dd = (start + r) * CELL_Z;
        for (let c = 0; c <= COLS; c++) {
          const x = (c / COLS - 0.5) * WIDTH;
          pos.set([x, heightAt(x, dd), -dd], i * 3);
          uv.set([x / 9, (dd % 900) / 9], i * 2);
          i++;
        }
      }
      geo.attributes.position!.needsUpdate = true;
      geo.attributes.uv!.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}
