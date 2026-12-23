import * as THREE from 'three';

// 体の姿勢。絵を描く部分から切り離してあり、画面なしで確かめられる
export interface Pose {
  steer: number; // -1（左）〜 1（右）
  bank: number; // 体を倒す角度（ラジアン、正が右）
  tuck: number; // 前かがみ 0〜1
  brake: number; // ブレーキ 0〜1
  bob: number; // 雪面の揺れをひざで吸う量
  crouch: number; // ジャンプのためと、着地の沈み込み 0〜1
  air: number; // 空中 0〜1
  grab: number; // 板をつかむ 0〜1
  fall: number; // 雪の上に倒れて滑る 0〜1
  flail: number; // 転がりながら手足が投げ出される 0〜1
  rise: number; // 手をついて起き上がる 0〜1
  back: number; // 後ろ向きに滑る 0〜1
  spin: number; // 空中で回る勢い -1〜1（正が右回り）
  time: number;
}

export type V = THREE.Vector3;
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// 板は進む向き（-z）に長い。体の正面は +x、前の手足は -z 側
export interface Key { pelvis: V; neck: V; front: V; back: V; yaw: number; inner?: number } // inner は、後ろのひじをひざの前に出す量 0〜1
export const KEYS: Record<'ride' | 'toe' | 'heel' | 'tuck' | 'brake' | 'crouch' | 'air' | 'grab' | 'fall' | 'flail' | 'rise', Key> = {
  ride: { pelvis: V(-0.15, 0.66, 0.04), neck: V(0.09, 1.1, -0.05), front: V(0.3, 0.86, -0.5), back: V(0.12, 0.92, 0.5), yaw: 0.45 },
  toe: { pelvis: V(-0.02, 0.6, 0.03), neck: V(0.17, 1.04, -0.05), front: V(0.52, 0.72, -0.4), back: V(0.3, 0.98, 0.5), yaw: 0.35 },
  heel: { pelvis: V(-0.3, 0.5, 0.03), neck: V(0.05, 0.92, -0.06), front: V(0.33, 0.95, -0.48), back: V(-0.12, 0.92, 0.5), yaw: 0.6 },
  tuck: { pelvis: V(-0.22, 0.48, 0.07), neck: V(0.12, 0.83, -0.16), front: V(0.36, 0.56, -0.36), back: V(0.08, 0.68, 0.55), yaw: 0.7 },
  brake: { pelvis: V(-0.34, 0.5, 0.0), neck: V(0.02, 0.94, 0.0), front: V(0.3, 1.0, -0.5), back: V(0.25, 1.02, 0.52), yaw: 0.15 },
  crouch: { pelvis: V(-0.27, 0.42, 0.02), neck: V(0.12, 0.8, -0.05), front: V(0.34, 0.5, -0.42), back: V(-0.08, 0.72, 0.58), yaw: 0.45 },
  air: { pelvis: V(-0.17, 0.55, 0.02), neck: V(0.08, 0.98, -0.03), front: V(0.28, 1.0, -0.6), back: V(0.12, 0.98, 0.6), yaw: 0.35 },
  // 後ろの手で、両足の間のつま先側をつかむ
  grab: { pelvis: V(-0.24, 0.38, 0.03), neck: V(0.1, 0.68, 0.0), front: V(-0.02, 1.0, -0.62), back: V(0.24, 0.17, 0.05), yaw: 0.25, inner: 1 },
  flail: { pelvis: V(-0.12, 0.5, 0.06), neck: V(0.16, 0.86, -0.12), front: V(0.5, 1.05, -0.5), back: V(-0.3, 1.1, 0.5), yaw: 0.2 },
  // 後ろの手を雪について、体を押し上げる
  rise: { pelvis: V(-0.42, 0.3, 0.04), neck: V(-0.2, 0.7, 0.1), front: V(0.28, 0.5, -0.4), back: V(-0.55, 0.1, 0.42), yaw: 0.2 },
  fall: { pelvis: V(-0.5, 0.17, 0.02), neck: V(-0.82, 0.5, 0.04), front: V(-0.6, 0.72, -0.62), back: V(-0.95, 0.12, 0.6), yaw: 0.1 },
};

/** 2本の骨（ももとすね、上腕と前腕）の曲がる場所を求める */
function bend(a: V, end: V, l1: number, l2: number, pole: V): V {
  const dir = end.clone().sub(a);
  const len = Math.min(dir.length(), (l1 + l2) * 0.995);
  dir.normalize();
  end.copy(a).addScaledVector(dir, len);
  const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return a.clone().addScaledVector(dir, along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
}

function frame(a: V, b: V, pole: V): THREE.Matrix4 {
  const y = b.clone().sub(a).normalize();
  const x = pole.clone().addScaledVector(y, -pole.dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(a);
}

/** 体の部分を、太さのある棒で表したもの */
export interface Part { a: V; b: V; r: number }
const nearest = (p: V, { a, b }: Part) => {
  const ab = b.clone().sub(a);
  const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
  return a.clone().addScaledVector(ab, t);
};
/** 点 p（太さ r）が体に入っている分だけ、外へ押し出す向きと量 */
function pushOut(p: V, r: number, parts: Part[]): V {
  const out = V(0, 0, 0);
  for (const part of parts) {
    const away = p.clone().add(out).sub(nearest(p, part));
    const d = away.length();
    if (d < part.r + r) out.addScaledVector(d > 1e-4 ? away.divideScalar(d) : V(0, 1, 0), part.r + r - d);
  }
  return out;
}

const UPPER = 0.29;
const FORE = 0.26;
/** 腕が体・太もも・頭・リュックに食い込まないように、手とひじを外へ逃がす */
function reach(shoulder: V, target: V, s: number, parts: Part[], inner = 0) {
  const wrist = target.clone();
  const pole = V(-0.5, -0.7, s * 0.6).lerp(V(1, -0.1, 0.15), Math.min(1, inner * 2.2));
  let elbow = bend(shoulder, wrist, UPPER, FORE, pole);
  for (let i = 0; i < 14; i++) {
    const fore = wrist.clone().sub(elbow).normalize();
    const hand = pushOut(wrist, 0.052, parts).add(pushOut(wrist.clone().addScaledVector(fore, 0.12), 0.042, parts));
    const low = pushOut(elbow.clone().lerp(wrist, 0.65), 0.06, parts);
    const arm = pushOut(elbow, 0.07, parts).add(pushOut(shoulder.clone().lerp(elbow, 0.75), 0.066, parts)).add(pushOut(elbow.clone().lerp(wrist, 0.3), 0.064, parts));
    if (hand.lengthSq() + low.lengthSq() + arm.lengthSq() < 1e-7) break;
    wrist.addScaledVector(hand, 0.6).addScaledVector(low, 0.5).addScaledVector(arm, 0.25);
    pole.copy(elbow).sub(shoulder.clone().lerp(wrist, 0.5)).addScaledVector(arm, 1.6).addScaledVector(low, 0.5);
    elbow = bend(shoulder, wrist, UPPER, FORE, pole);
  }
  return { wrist, elbow };
}

export const FOOT_Z = 0.265;

export function solve(raw: Key, look: number) {
  const k = { ...raw, neck: raw.neck.clone() };
  const face = V(Math.cos(k.yaw), 0, -Math.sin(k.yaw));
  const hipFace = V(Math.cos(k.yaw * 0.35), 0, -Math.sin(k.yaw * 0.35));
  const hipLat = hipFace.clone().cross(V(0, 1, 0)).normalize();
  const leg = (s: number) => {
    const hip = k.pelvis.clone().addScaledVector(hipLat, s * 0.095);
    const ankle = V(-0.03, 0.17, s * FOOT_Z);
    const knee = bend(hip, ankle, 0.42, 0.42, V(1, 0.15, s * 0.5));
    return { hip, knee, ankle };
  };
  const legF = leg(-1);
  const legB = leg(1);
  // 深くしゃがんで肩が太ももに近づきすぎるときは、上体を少し起こす
  const thighs: Part[] = [legF, legB].flatMap((l) => [{ a: l.hip, b: l.knee, r: 0.1 }, { a: l.knee, b: l.ankle, r: 0.088 }]);
  const trunk = () => {
    const mid = k.pelvis.clone().lerp(k.neck, 0.45).addScaledVector(face, -0.05);
    const up = k.neck.clone().sub(mid).normalize();
    const lat = face.clone().cross(up).normalize();
    return { mid, up, lat };
  };
  const shoulderAt = ({ up, lat }: ReturnType<typeof trunk>, s: number) => k.neck.clone().addScaledVector(up, -0.075).addScaledVector(lat, s * 0.185);
  let body = trunk();
  for (let i = 0; i < 8; i++) {
    const lift = pushOut(shoulderAt(body, -1), 0.13, thighs).add(pushOut(shoulderAt(body, 1), 0.13, thighs));
    if (lift.lengthSq() < 1e-7) break;
    k.neck.add(V(lift.x * 0.35, Math.abs(lift.y) * 0.7 + lift.length() * 0.2, lift.z * 0.35));
    body = trunk();
  }
  const { mid, up, lat } = body;
  const head = k.neck.clone().addScaledVector(up.clone().lerp(V(0, 1, 0), 0.6).normalize(), 0.2).add(V(0.02, 0, -0.03));
  const pack = mid.clone().addScaledVector(face, -0.2);
  const parts: Part[] = [
    { a: k.pelvis, b: mid, r: 0.15 },
    { a: mid, b: mid.clone().lerp(k.neck, 0.62), r: 0.135 },
    { a: pack, b: pack.clone().addScaledVector(up, 0.18), r: 0.1 },
    { a: head, b: head, r: 0.13 },
    ...thighs,
  ];
  const side = (s: number, limb: typeof legF) => {
    const shoulder = shoulderAt(body, s);
    const { wrist, elbow } = reach(shoulder, s < 0 ? k.front : k.back, s, parts, s < 0 ? 0 : k.inner);
    const fore = wrist.clone().sub(elbow).normalize();
    return { ...limb, shoulder, elbow, wrist, tip: wrist.clone().addScaledVector(fore, 0.12) };
  };
  const gaze = V(Math.cos(look), -0.12, -Math.sin(look));
  const f = side(-1, legF);
  const b = side(1, legB);
  const armPole = (s: typeof f) => s.elbow.clone().sub(s.shoulder.clone().lerp(s.wrist, 0.5));
  const legPole = (s: typeof f) => s.knee.clone().sub(s.hip.clone().lerp(s.ankle, 0.5));
  return {
    k, mid, face, lat, head, f, b, parts,
    frames: [
      frame(k.pelvis, mid, hipFace), // 0 腰
      frame(mid, k.neck, face), // 1 胸
      frame(f.shoulder, f.elbow, armPole(f)), // 2
      frame(f.elbow, f.wrist, armPole(f)), // 3
      frame(b.shoulder, b.elbow, armPole(b)), // 4
      frame(b.elbow, b.wrist, armPole(b)), // 5
      frame(f.hip, f.knee, legPole(f)), // 6
      frame(f.knee, f.ankle, legPole(f)), // 7
      frame(b.hip, b.knee, legPole(b)), // 8
      frame(b.knee, b.ankle, legPole(b)), // 9
    ],
    headFrame: frame(head.clone().addScaledVector(V(0, 1, 0), -0.01), head.clone().add(V(0.02, 1, -0.03)), gaze),
    handF: frame(f.wrist, f.tip, V(0.2, -1, 0)),
    handB: frame(b.wrist, b.tip, V(0.2, -1, 0)),
  };
}

export const mixKey = (a: Key, b: Key, t: number): Key => ({
  pelvis: a.pelvis.clone().lerp(b.pelvis, t),
  neck: a.neck.clone().lerp(b.neck, t),
  front: a.front.clone().lerp(b.front, t),
  back: a.back.clone().lerp(b.back, t),
  yaw: a.yaw + (b.yaw - a.yaw) * t,
  inner: (a.inner ?? 0) + ((b.inner ?? 0) - (a.inner ?? 0)) * t,
});

/** 後ろ向きに滑るときは、前後の役割を入れかえる */
const flipped = (k: Key): Key => {
  const z = (v: V) => V(v.x, v.y, -v.z);
  return { pelvis: z(k.pelvis), neck: z(k.neck), front: z(k.back), back: z(k.front), yaw: -k.yaw };
};

/** いくつもの姿勢を混ぜて、今の姿勢を決める */
export function blend({ steer, tuck, brake, bob, crouch, air, grab, fall, flail, rise, back: rev, spin, time }: Pose): Key {
  const s = Math.abs(steer);
  let key = mixKey(KEYS.ride, steer > 0 ? KEYS.toe : KEYS.heel, s);
  key = mixKey(key, KEYS.tuck, tuck * (1 - s * 0.45));
  key = mixKey(key, KEYS.brake, brake);
  if (rev > 0) key = mixKey(key, flipped(key), rev);
  key = mixKey(key, KEYS.air, air);
  key = mixKey(key, KEYS.crouch, crouch);
  key = mixKey(key, KEYS.grab, grab);
  // 手は太ももを突き抜けず、ひざの前を回って板へ伸ばす
  const round = Math.sin(Math.PI * Math.min(1, grab * 1.15) ** 0.85);
  key.back.add(V(round * 0.4, round * 0.06, round * -0.08));
  key = mixKey(key, KEYS.fall, fall);
  if (flail > 0) {
    const wild = KEYS.flail;
    const swing = (f: number, p: number, a: number) => Math.sin(time * f + p) * a;
    key = mixKey(key, {
      pelvis: wild.pelvis.clone().add(V(swing(9, 0, 0.05), swing(11, 1, 0.06), swing(8, 2, 0.07))),
      neck: wild.neck.clone().add(V(swing(10, 2, 0.12), swing(9, 0, 0.05), swing(12, 1, 0.12))),
      front: wild.front.clone().add(V(swing(13, 0, 0.3), swing(11, 2, 0.28), swing(9, 1, 0.2))),
      back: wild.back.clone().add(V(swing(12, 3, 0.32), swing(14, 1, 0.26), swing(10, 0, 0.2))),
      yaw: wild.yaw + swing(8, 1, 0.4),
    }, flail);
  }
  key = mixKey(key, KEYS.rise, rise);
  // 回るときは、肩と腕を先に回して、体を引き締める
  const wind = spin * air * (1 - fall) * (1 - flail);
  if (wind) {
    const turn = -wind * 0.5;
    const about = key.pelvis.clone().lerp(key.neck, 0.7);
    for (const [h, free] of [[key.front, 1], [key.back, 1 - grab]] as const) {
      h.sub(about);
      const c = Math.cos(turn * free);
      const n = Math.sin(turn * free);
      const pull = 1 - 0.22 * Math.abs(wind) * free;
      h.set((h.x * c + h.z * n) * pull, h.y, (h.z * c - h.x * n) * pull).add(about);
    }
    key.yaw += turn;
  }
  // 呼吸と、雪面の細かい揺れ
  const sway = Math.sin(time * 2.1) * 0.012;
  key.pelvis.y += bob;
  key.neck.y += bob * 0.7;
  key.neck.z += sway;
  key.front.add(V(Math.sin(time * 3.3) * 0.02, bob * 0.4 + Math.sin(time * 4.7) * 0.018, 0));
  key.back.add(V(Math.sin(time * 2.9 + 1) * 0.02, bob * 0.3 + Math.sin(time * 4.1 + 2) * 0.022, 0));
  return key;
}

/** 顔の向き。曲がる先や、回る先を見る */
export const lookOf = ({ steer, brake, back, fall, spin, air }: Pose) => (1.25 + steer * -0.42 + brake * 0.25 - spin * air * 0.55) * (1 - back * 2) * (1 - fall * 0.7);
