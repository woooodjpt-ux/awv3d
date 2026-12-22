import * as THREE from 'three';
import { valueNoise } from '../game/noise.ts';

// 端がつながる雪の凹凸を、プログラムで作る（外の画像は使わない）
export function snowNormalMap(): THREE.Texture {
  const size = 256;
  const height = (x: number, y: number) => {
    const tile = (period: number, seed: number) => {
      const u = x / size;
      const v = y / size;
      const at = (a: number, b: number) => valueNoise(a * period, b * period, seed);
      return (
        at(u, v) * (1 - u) * (1 - v) + at(u - 1, v) * u * (1 - v) + at(u, v - 1) * (1 - u) * v + at(u - 1, v - 1) * u * v
      );
    };
    return tile(8, 11) * 3 + tile(24, 12) * 1.2 + tile(96, 13) * 0.5;
  };
  const data = new Uint8Array(size * size * 4);
  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      n.set(height(x - 1, y) - height(x + 1, y), height(x, y - 1) - height(x, y + 1), 1).normalize();
      data.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
