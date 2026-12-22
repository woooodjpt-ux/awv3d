import * as THREE from 'three';

export interface Pose {
  lean: number; // 曲がる向きへの傾き（正が右）
  tuck: number; // しゃがみ具合 0〜1
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const std = (color: number, roughness = 0.75, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** YUUDAI と板。板は進む向き（-z）に長く、体は横向き（+x が胸側） */
export function createRider(): { object: THREE.Group; setPose(p: Pose): void } {
  const object = new THREE.Group();
  const body = new THREE.Group();
  object.add(body);

  const jacket = std(0xd9472b, 0.65);
  const pants = std(0x23303f, 0.85);
  const boot = std(0x15171b, 0.6);
  const skin = std(0xc98d6b, 0.7);
  const glove = std(0x1a1c20, 0.7);
  const helmet = std(0x1f6fb2, 0.3, 0.2);
  const lens = std(0xff9c2a, 0.08, 0.9);

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // 板：両端が丸く反り上がった形
  const shape = new THREE.Shape();
  const half = 0.62;
  const w = 0.15;
  shape.moveTo(-w, -half);
  shape.lineTo(-w, half);
  shape.quadraticCurveTo(-w, half + 0.17, 0, half + 0.17);
  shape.quadraticCurveTo(w, half + 0.17, w, half);
  shape.lineTo(w, -half);
  shape.quadraticCurveTo(w, -half - 0.17, 0, -half - 0.17);
  shape.quadraticCurveTo(-w, -half - 0.17, -w, -half);
  const boardGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false, curveSegments: 10 });
  boardGeo.rotateX(-Math.PI / 2);
  const bp = boardGeo.attributes.position!;
  for (let i = 0; i < bp.count; i++) {
    const tip = Math.max(0, Math.abs(bp.getZ(i)) - half + 0.05);
    bp.setY(i, bp.getY(i) + tip * tip * 2.6);
  }
  boardGeo.computeVertexNormals();
  add(boardGeo, std(0x101318, 0.25, 0.3));
  add(new THREE.BoxGeometry(0.29, 0.006, 0.5), std(0x19c3b2, 0.3)).position.set(0, 0.028, 0);

  for (const z of [-0.27, 0.27]) {
    const b = add(new THREE.CapsuleGeometry(0.085, 0.14, 6, 12), boot);
    b.rotation.z = Math.PI / 2;
    b.position.set(0.02, 0.11, z);
  }

  // 手足：2点を結ぶ丸い筒
  const limb = (r1: number, r2: number, mat: THREE.Material) => {
    const m = add(new THREE.CylinderGeometry(r2, r1, 1, 14, 1, true), mat);
    const a = add(new THREE.SphereGeometry(r1, 14, 10), mat);
    const b = add(new THREE.SphereGeometry(r2, 14, 10), mat);
    return (from: THREE.Vector3, to: THREE.Vector3) => {
      const dir = to.clone().sub(from);
      m.position.copy(from).addScaledVector(dir, 0.5);
      m.scale.y = dir.length();
      m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
      a.position.copy(from);
      b.position.copy(to);
    };
  };

  const legs = [0, 1].map(() => ({ shin: limb(0.075, 0.095, pants), thigh: limb(0.095, 0.115, pants) }));
  const arms = [0, 1].map(() => ({ upper: limb(0.085, 0.07, jacket), fore: limb(0.07, 0.055, jacket), hand: add(new THREE.SphereGeometry(0.062, 12, 10), glove) }));
  const hips = limb(0.14, 0.14, pants);
  const torso = limb(0.16, 0.2, jacket);
  const neck = limb(0.055, 0.055, skin);

  const head = new THREE.Group();
  body.add(head);
  add(new THREE.SphereGeometry(0.12, 24, 18), skin, head);
  add(new THREE.SphereGeometry(0.14, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), helmet, head).position.y = 0.012;
  const goggle = add(new THREE.TorusGeometry(0.118, 0.032, 10, 24, Math.PI * 0.8), lens, head);
  goggle.rotation.set(Math.PI / 2, 0, -Math.PI * 0.4);
  goggle.position.y = 0.015;

  const setPose = ({ lean, tuck }: Pose) => {
    const hipY = 0.82 - tuck * 0.24;
    const hip = V(-0.08 - tuck * 0.08, hipY, 0);
    legs.forEach((leg, i) => {
      const z = i ? 0.27 : -0.27;
      const ankle = V(0.01, 0.16, z);
      const knee = V(0.15 + tuck * 0.12, (hipY + 0.16) / 2 + 0.02, z * 0.85);
      const top = V(hip.x, hip.y, z * 0.4);
      leg.shin(ankle, knee);
      leg.thigh(knee, top);
    });
    hips(V(hip.x, hipY, -0.1), V(hip.x, hipY, 0.1));
    const chest = V(hip.x + 0.1 + tuck * 0.2, hipY + 0.48 - tuck * 0.1, -0.02);
    torso(V(hip.x, hipY + 0.05, 0), chest);
    const neckTop = chest.clone().add(V(0.03, 0.24, -0.02));
    neck(chest, neckTop);
    head.position.copy(neckTop).add(V(0, 0.07, 0));
    head.rotation.y = 0.75; // 顔は進む方を向く
    arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      const shoulder = chest.clone().add(V(0, 0.07, side * 0.22));
      const elbow = shoulder.clone().add(V(0.04 + tuck * 0.12, -0.19 + side * lean * 0.08, side * (0.2 - tuck * 0.1)));
      const wrist = elbow.clone().add(V(0.14, -0.11, side * (0.13 - tuck * 0.1)));
      arm.upper(shoulder, elbow);
      arm.fore(elbow, wrist);
      arm.hand.position.copy(wrist);
    });
    body.rotation.z = -lean * 0.45;
  };
  setPose({ lean: 0, tuck: 0 });
  return { object, setPose };
}
