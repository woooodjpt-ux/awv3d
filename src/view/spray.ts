import * as THREE from 'three';

const COUNT = 700;

/** 曲がったりブレーキしたりすると舞う雪 */
export function createSpray(scene: THREE.Scene) {
  const pos = new Float32Array(COUNT * 3).fill(1e6);
  const vel = new Float32Array(COUNT * 3);
  const life = new Float32Array(COUNT);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const mat = new THREE.PointsMaterial({ size: 0.28, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.85 });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;
  return {
    emit(at: THREE.Vector3, dir: THREE.Vector3, amount: number) {
      for (let n = 0; n < amount; n++) {
        const i = next;
        next = (next + 1) % COUNT;
        const r = () => Math.random() - 0.5;
        pos.set([at.x + r() * 0.3, at.y + 0.05, at.z + r() * 0.8], i * 3);
        vel.set([dir.x + r() * 2, 1 + Math.random() * 2.5, dir.z + r() * 2], i * 3);
        life[i] = 0.35 + Math.random() * 0.4;
      }
    },
    update(dt: number) {
      for (let i = 0; i < COUNT; i++) {
        if (life[i]! <= 0) continue;
        life[i]! -= dt;
        if (life[i]! <= 0) {
          pos[i * 3 + 1] = 1e6;
          continue;
        }
        vel[i * 3 + 1]! -= 9 * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k]! += vel[i * 3 + k]! * dt;
      }
      geo.attributes.position!.needsUpdate = true;
    },
  };
}

const MARKS = 400;

/** 滑った跡 */
export function createTrail(scene: THREE.Scene) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MARKS * 6);
  const index: number[] = [];
  for (let i = 0; i < MARKS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.MeshBasicMaterial({ color: 0x8fabc9, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let started = false;
  return {
    add(left: THREE.Vector3, right: THREE.Vector3) {
      if (!started) {
        for (let i = 0; i < MARKS; i++) pos.set([left.x, left.y, left.z, right.x, right.y, right.z], i * 6);
        started = true;
      }
      pos.copyWithin(0, 6);
      pos.set([left.x, left.y, left.z, right.x, right.y, right.z], (MARKS - 1) * 6);
      geo.attributes.position!.needsUpdate = true;
    },
  };
}
