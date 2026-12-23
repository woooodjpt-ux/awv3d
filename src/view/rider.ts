import * as THREE from 'three';
import { pick, type Board, type Look } from '../game/wardrobe.ts';
import { NOISE_GLSL } from './atmosphere.ts';
import { Q } from './quality.ts';
import { blend, FOOT_Z, KEYS, lookOf, solve, V, type Pose } from './pose.ts';
import { ball, box, cone, join, noise3, sculpt, smax, smin, type Shape } from './sculpt.ts';

/** 布や革の質感。color には rest（体に貼りついた座標）から色を決める式を書く */
function cloth(color: string, roughness: number, fold: number, weave = 0.25, dye: Record<string, { value: THREE.Color | number }> = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness });
  // 服ごとに別の描き方として扱わせる（ないと最初の服の色が全部に使われる）
  mat.customProgramCacheKey = () => `${color}|${fold}|${weave}`;
  const dyes = Object.entries(dye).map(([n, u]) => `uniform ${typeof u.value === 'number' ? 'float' : 'vec3'} ${n};`).join(' ');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, dye);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vRest; ${dyes} ${NOISE_GLSL}
        float foldAt(vec3 p){
          float a = vn(vec2(p.y*21. + p.x*6. - p.z*5., p.z*8. - p.x*7.)), b = vn(vec2(p.y*37. - p.z*13., p.x*15. + p.z*9.));
          return smoothstep(0., 1., a)*.68 + smoothstep(0., 1., b)*.32;
        }
        vec3 bumpBy(vec3 n, float h){
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, n), r2 = cross(n, sx);
          float det = dot(sx, r1);
          vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          return normalize(abs(det) * n - g);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec3 rest = vRest;
        float fo = foldAt(rest);
        float wv = sin(rest.y*1500.) * sin((rest.x+rest.z)*1500.);
        normal = bumpBy(normal, fo * ${(fold * 0.011).toFixed(5)});
        ${color}
        diffuseColor.rgb *= (.82 + .3*fo) * (1. + ${weave.toFixed(2)} * .3 * wv * smoothstep(5., 2., length(vViewPosition)));`,
      )
      // 人は、背景のぶれから外すための目印（透明度 0）を書いておく
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 0.;');
  };
  return mat;
}
const plain = (color: number, roughness: number, metalness = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 0.;');
  };
  return mat;
};

const segDist = (p: V, a: V, b: V) => {
  const ab = b.clone().sub(a);
  const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
  return p.distanceTo(a.clone().addScaledVector(ab, t));
};

export function createRider(): { object: THREE.Group; setPose(p: Pose): void; setLook(l: Look): void } {
  const object = new THREE.Group();
  // 着せ替えで変わる色
  const dye = () => ({ value: new THREE.Color() });
  const color = { uMain: dye(), uYoke: dye(), uLine: dye(), uPants: dye(), uBand: dye(), uStripe: dye(), uPlaid: { value: 0 }, uFur: { value: 0 } };
  const roll = new THREE.Group(); // 板ごと傾く
  object.add(roll);
  const cell = Q.bodyCell;
  const rest = solve(KEYS.ride, 1.25);
  const { f, b, k, mid, lat, face } = rest;
  const along = (a: V, c: V, t: number) => a.clone().lerp(c, t);

  // ── 服のしわ
  const folds = (amp: number, y: number, x: number): Shape => (px, py, pz) => {
    const w = noise3(px * 6, py * 6, pz * 6, 90) * 1.4;
    const n = Math.abs(noise3(px * x + w, py * y + w, pz * x - w, 91) * 2 - 1);
    const m = Math.abs(noise3(px * x * 2 - w, py * y * 1.7, pz * x * 2 + w, 92) * 2 - 1);
    return (n * 0.7 + m * 0.3 - 0.45) * amp;
  };

  // ── ジャケット
  const torso = join(
    0.09,
    cone(k.pelvis.clone().add(V(0, -0.05, 0)), mid, 0.158, 0.15),
    // すそは、腰まわりでズボンの外にかぶさる
    cone(f.hip.clone().add(V(-0.012, 0.0, 0)), b.hip.clone().add(V(-0.012, 0.0, 0)), 0.16, 0.16),
    cone(mid, along(mid, k.neck, 0.62), 0.152, 0.14),
    cone(along(mid, k.neck, 0.55).addScaledVector(lat, -0.09), along(mid, k.neck, 0.55).addScaledVector(lat, 0.09), 0.13, 0.13),
    cone(along(f.shoulder, b.shoulder, 0.08), along(f.shoulder, b.shoulder, 0.92), 0.088, 0.088),
  );
  const sleeve = (s: typeof f) => join(0.05, cone(s.shoulder, s.elbow, 0.088, 0.07), cone(s.elbow, along(s.elbow, s.wrist, 0.93), 0.072, 0.056));
  const collar = cone(k.neck.clone().addScaledVector(face, -0.01), k.neck.clone().add(V(0.02, 0.075, -0.01)), 0.085, 0.082);
  const hood = join(0.06, ball(k.neck.clone().addScaledVector(face, -0.115).add(V(0, -0.005, 0)), 0.085, 0.075, 0.12), collar);
  const jf = folds(0.026, 13, 5);
  const sf = sleeve(f);
  const sb = sleeve(b);
  const jacket: Shape = (x, y, z) => {
    let d = smin(torso(x, y, z), hood(x, y, z), 0.05);
    d = smin(d, sf(x, y, z), 0.055);
    d = smin(d, sb(x, y, z), 0.055);
    if (d > 0.05) return d;
    d += jf(x, y, z);
    // 裾をすぱっと切る
    return smax(d, k.pelvis.y - 0.1 + (x - k.pelvis.x) * 0.3 - y, 0.02);
  };

  // ── パンツ
  const leg = (s: typeof f) =>
    join(0.06, cone(s.hip, s.knee, 0.108, 0.09), cone(s.knee, along(s.knee, s.ankle, 0.55), 0.09, 0.09), cone(along(s.knee, s.ankle, 0.5), s.ankle.clone().add(V(-0.005, 0.03, 0)), 0.09, 0.104));
  const lf = leg(f);
  const lb = leg(b);
  const seat = join(0.08, ball(k.pelvis.clone().add(V(-0.015, -0.03, 0)), 0.135, 0.14, 0.155), cone(f.hip, b.hip, 0.112, 0.112));
  const pf = folds(0.03, 11, 5);
  const pants: Shape = (x, y, z) => {
    let d = smin(seat(x, y, z), lf(x, y, z), 0.05);
    d = smin(d, lb(x, y, z), 0.04);
    if (d > 0.05) return d;
    d += pf(x, y, z);
    return smax(smax(d, y - k.pelvis.y - 0.1, 0.02), 0.155 - y, 0.012);
  };

  // ── 骨
  const bones = rest.frames.map((m) => {
    const bone = new THREE.Bone();
    bone.matrixAutoUpdate = bone.matrixWorldAutoUpdate = false;
    bone.matrixWorld.copy(m);
    return bone;
  });
  const skeleton = new THREE.Skeleton(bones, rest.frames.map((m) => m.clone().invert()));
  const segs: [V, V][] = [
    [k.pelvis, mid], [mid, k.neck], [f.shoulder, f.elbow], [f.elbow, f.wrist], [b.shoulder, b.elbow], [b.elbow, b.wrist],
    [f.hip, f.knee], [f.knee, f.ankle], [b.hip, b.knee], [b.knee, b.ankle],
  ];
  const skin = (shape: Shape, use: number[], fat: number[], mat: THREE.Material, min: V, max: V) => {
    const geo = sculpt(shape, min, max, cell);
    const p = geo.attributes.position!;
    const si = new Uint16Array(p.count * 4);
    const sw = new Float32Array(p.count * 4);
    const v = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const w = use
        .map((u, n) => ({ u, w: 1 / (Math.max(0.004, segDist(v, ...segs[u]!) - fat[n]!) ** 2 + 0.0002) ** 1.5 }))
        .sort((a, c) => c.w - a.w)
        .slice(0, 4);
      const sum = w.reduce((a, c) => a + c.w, 0);
      w.forEach((e, n) => {
        si[i * 4 + n] = e.u;
        sw[i * 4 + n] = e.w / sum;
      });
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    roll.add(mesh);
  };

  const at3 = (v: V) => `vec3(${v.toArray().map((n) => n.toFixed(3)).join(',')})`;
  const yoke = (k.neck.y - 0.12).toFixed(3);
  skin(
    jacket, [0, 1, 2, 3, 4, 5, 6, 8], [0.07, 0.07, 0, 0, 0, 0, 0.03, 0.03],
    cloth(
      `vec3 jc = uMain;
       float cy = smoothstep(.46,.54, abs(fract(rest.y*7.)*2.-1.)), cx = smoothstep(.46,.54, abs(fract((rest.z + rest.x*.6)*7.)*2.-1.));
       jc *= mix(1., (1. - .72*cy) * (1. - .72*cx), uPlaid);
       float yk = smoothstep(-.004, .004, rest.y - ${yoke} - rest.x*.35);
       jc = mix(jc, uYoke, yk);
       jc = mix(jc, uLine, smoothstep(.013,.010, abs(rest.y - ${yoke} - rest.x*.35 + .014)));
       float hem = rest.y - ${(k.pelvis.y - 0.1).toFixed(3)} - (rest.x - ${k.pelvis.x.toFixed(3)}) * .3;
       float cuff = min(distance(rest, ${at3(f.wrist)}), distance(rest, ${at3(b.wrist)}));
       float fur = max(smoothstep(.062, .052, hem), smoothstep(.088, .078, cuff)) * uFur;
       jc = mix(jc, vec3(.80,.79,.76) * (.8 + .3*vn(vec2(rest.y*160. + rest.x*90., rest.z*170.))), fur);
       diffuseColor.rgb = jc;`,
      0.62, 1, 0.25, { uMain: color.uMain, uYoke: color.uYoke, uLine: color.uLine, uPlaid: color.uPlaid, uFur: color.uFur },
    ),
    V(-0.45, 0.42, -0.72), V(0.5, 1.34, 0.72),
  );
  skin(
    pants, [0, 6, 7, 8, 9], [0.06, 0, 0, 0, 0],
    cloth(
      `diffuseColor.rgb = uPants;
       float cn = vn(vec2(rest.z*46. + rest.x*38., rest.y*40.))*.5 + vn(vec2(rest.z*120. - rest.x*90., rest.y*110.))*.5;
       float cling = smoothstep(.60, .95, cn + (.33 - rest.y)*1.3) * .75;
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85,.89,.95), cling);`,
      0.8, 1, 0.25, { uPants: color.uPants },
    ),
    V(-0.42, 0.12, -0.5), V(0.42, 0.84, 0.5),
  );

  const solid = (parent: THREE.Object3D, shape: Shape, min: V, max: V, c: number, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(sculpt(shape, min, max, c), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const holder = () => {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    roll.add(g);
    return g;
  };
  const fine = cell * 0.62;

  // ── リュック（胸の座標：+x が前、+y が上）
  const back = holder();
  const pack = join(0.02, box(V(-0.2, 0.09, 0), 0.062, 0.2, 0.12, 0.045), box(V(-0.262, 0.03, 0), 0.03, 0.11, 0.09, 0.028));
  solid(back, (x, y, z) => {
    const seam = 0.005 * Math.exp(-(((y - 0.19) / 0.006) ** 2));
    return pack(x, y, z) + seam + (noise3(x * 22, y * 30, z * 22, 93) - 0.5) * 0.008;
  }, V(-0.31, -0.13, -0.14), V(-0.12, 0.31, 0.14), fine, cloth('diffuseColor.rgb = mix(vec3(.045,.05,.058), vec3(.10,.11,.12), step(rest.x, -.265));', 0.7, 0.5));

  // ── 頭（+x が顔の向き）
  const head = holder();
  const shellMat = plain(0x16181c, 0.32, 0.05);
  const lensMat = plain(0xff7a2a, 0.06, 1);
  const shell = ball(V(-0.008, 0.018, 0), 0.148, 0.135, 0.122);
  const cuts = [-0.05, 0, 0.05].map((z) => cone(V(-0.09, 0.15, z), V(0.05, 0.165, z), 0.013, 0.01));
  solid(head, (x, y, z) => {
    let d = shell(x, y, z);
    d = smax(d, -box(V(0.13, -0.09, 0), 0.105, 0.115, 0.2, 0.03)(x, y, z), 0.012);
    d = smax(d, -0.088 - y - x * 0.25, 0.012);
    for (const c of cuts) d = smax(d, -c(x, y, z), 0.008);
    return d;
  }, V(-0.18, -0.13, -0.15), V(0.16, 0.18, 0.15), fine * 0.8, shellMat);
  solid(head, (x, y, z) => ball(V(0.012, -0.045, 0), 0.095, 0.115, 0.08)(x, y, z) + (noise3(x * 14, y * 60, z * 14, 94) - 0.5) * 0.01, V(-0.12, -0.18, -0.11), V(0.13, 0.09, 0.11), fine, cloth('diffuseColor.rgb = vec3(.05,.10,.15);', 0.9, 0.7));
  const gog = ball(V(0.0, 0, 0), 0.128, 0.14, 0.112);
  const band = (h: number, grow: number, x0: number): Shape => (x, y, z) =>
    smax(smax(gog(x, y, z) - grow, Math.abs(y - 0.004) - h + Math.max(0, 0.02 - Math.abs(z)) * 0.5 * Number(y < 0), 0.014), x0 - x, 0.012);
  solid(head, band(0.047, 0.004, 0.045), V(0.02, -0.07, -0.14), V(0.16, 0.08, 0.14), fine * 0.7, plain(0x0c0d0f, 0.5));
  solid(head, band(0.037, 0.012, 0.055), V(0.03, -0.06, -0.14), V(0.17, 0.07, 0.14), fine * 0.7, lensMat);
  solid(head, (x, y, z) => smax(Math.abs(shell(x, y, z) - 0.002) - 0.004, Math.abs(y - 0.012 + x * 0.05) - 0.019, 0.004), V(-0.18, -0.03, -0.15), V(0.08, 0.05, 0.15), fine * 0.6, cloth('diffuseColor.rgb = mix(uBand, uStripe, step(abs(rest.y-.012), .006));', 0.8, 0.1, 0.25, { uBand: color.uBand, uStripe: color.uStripe }));

  // ── 手袋（+y が指の向き、+x が手のひら側）
  const glove = (s: number): Shape =>
    join(
      0.018,
      cone(V(0, -0.05, 0), V(0, 0.01, 0), 0.05, 0.042),
      ball(V(0.004, 0.055, 0), 0.032, 0.055, 0.05),
      ...[-0.034, -0.012, 0.011, 0.032].flatMap((z, i) => {
        const l = [0.045, 0.055, 0.052, 0.04][i]!;
        return [cone(V(0.002, 0.085, z), V(0.014, 0.085 + l * 0.6, z * 1.1), 0.0165, 0.016), cone(V(0.014, 0.085 + l * 0.6, z * 1.1), V(0.042, 0.085 + l, z * 1.1), 0.016, 0.014)];
      }),
      cone(V(0.012, 0.03, s * 0.04), V(0.036, 0.085, s * 0.062), 0.018, 0.015),
    );
  const gm = cloth('diffuseColor.rgb = mix(vec3(.05,.045,.042), vec3(.33,.19,.09), step(.005, rest.x));', 0.6, 0.6);
  const hf = holder();
  const hb = holder();
  solid(hf, glove(1), V(-0.08, -0.12, -0.09), V(0.09, 0.17, 0.1), fine * 0.7, gm);
  solid(hb, glove(-1), V(-0.08, -0.12, -0.1), V(0.09, 0.17, 0.09), fine * 0.7, gm);

  // ── ブーツとビンディング（板に固定）
  const bootShape = join(0.035, cone(V(-0.085, 0.075, 0), V(0.1, 0.07, 0), 0.053, 0.05), cone(V(-0.05, 0.09, 0), V(-0.04, 0.21, 0), 0.062, 0.066), ball(V(0.13, 0.062, 0), 0.05, 0.04, 0.05));
  const bootMat = cloth('diffuseColor.rgb = mix(vec3(.16,.13,.10), vec3(.02), step(rest.y, .042));', 0.65, 0.4);
  const bindMat = plain(0x1b1d21, 0.42, 0.15);
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(0, 0.012, s * FOOT_Z);
    g.rotation.y = s < 0 ? 0.28 : -0.1;
    roll.add(g);
    const flat: Shape = (x, y, z) => smax(bootShape(x, y, z), 0.022 - y, 0.01);
    solid(g, flat, V(-0.17, 0, -0.1), V(0.21, 0.36, 0.1), fine, bootMat);
    solid(g, (x, y, z) => {
      const o = bootShape(x, y, z);
      const strap = (cx: number, cy: number, w: number) => smax(Math.abs(o - 0.006) - 0.005, Math.abs((x - cx) * 0.75 + (y - cy) * 0.66) - w, 0.004);
      const high = smax(Math.abs(o - 0.012) - 0.006, x + 0.055 - y * 0.05, 0.01);
      const base = box(V(0.01, 0.014, 0), 0.13, 0.014, 0.066, 0.01)(x, y, z);
      return Math.min(strap(0.02, 0.13, 0.02), strap(0.1, 0.1, 0.014), smax(high, y - 0.27, 0.01), base);
    }, V(-0.18, -0.01, -0.12), V(0.22, 0.3, 0.12), fine * 0.8, bindMat);
  }

  // ── 板
  const board = createBoard();
  roll.add(...board.meshes);

  const setLook = (look: Look) => {
    const jacket = pick('jacket', look.jacket);
    const helmet = pick('helmet', look.helmet);
    color.uMain.value.set(jacket.main);
    color.uYoke.value.set(jacket.yoke);
    color.uLine.value.set(jacket.line);
    color.uPlaid.value = Number(!!jacket.plaid);
    color.uFur.value = Number(!!jacket.fur);
    color.uPants.value.set(pick('pants', look.pants).main);
    color.uBand.value.set(helmet.band);
    color.uStripe.value.set(helmet.stripe);
    shellMat.color.set(helmet.main);
    lensMat.color.set(helmet.lens);
    board.paint(pick('board', look.board));
  };
  setLook({ jacket: '', pants: '', helmet: '', board: '' });

  // 腕の向き。胸→上腕→前腕の順に、余分なひねりを加えずに曲げる（ひねると袖がしぼられてつぶれる）
  const turnOf = (m: THREE.Matrix4) => new THREE.Quaternion().setFromRotationMatrix(m);
  const restTurn = rest.frames.map(turnOf);
  const restDir = (s: typeof f) => [s.elbow.clone().sub(s.shoulder).normalize(), s.wrist.clone().sub(s.elbow).normalize()] as const;
  const dirs = { f: restDir(f), b: restDir(b) };
  const swing = (parent: THREE.Quaternion, from: V, to: V) =>
    new THREE.Quaternion().setFromUnitVectors(from.clone().applyQuaternion(parent), to.clone().normalize()).multiply(parent);
  const ONE = V(1, 1, 1);
  const setArms = (p: typeof rest) => {
    const chest = turnOf(p.frames[1]!).multiply(restTurn[1]!.clone().invert());
    for (const [n, bone] of [['f', 2], ['b', 4]] as const) {
      const s = p[n];
      const upper = swing(chest, dirs[n][0], s.elbow.clone().sub(s.shoulder));
      const fore = swing(upper, dirs[n][1], s.wrist.clone().sub(s.elbow));
      bones[bone]!.matrixWorld.compose(s.shoulder, upper.multiply(restTurn[bone]!), ONE);
      bones[bone + 1]!.matrixWorld.compose(s.elbow, fore.multiply(restTurn[bone + 1]!), ONE);
    }
  };

  // 手と肩は、ばねのように少し遅れてついてくる
  const lag = { front: 210, back: 170, neck: 420 };
  const soft = Object.fromEntries(Object.keys(lag).map((n) => [n, { at: V(0, 0, 0), v: V(0, 0, 0) }])) as Record<keyof typeof lag, { at: V; v: V }>;
  let before = -1;
  let look = 0;
  const setPose = (pose: Pose) => {
    const key = blend(pose);
    const gap = pose.time - before;
    before = pose.time;
    const fresh = gap < 0 || gap > 0.25;
    for (const n of Object.keys(lag) as (keyof typeof lag)[]) {
      const { at, v } = soft[n];
      if (fresh) {
        at.copy(key[n]);
        v.set(0, 0, 0);
      }
      // コマ数が変わっても同じ動きになるように、細かく刻む
      const steps = Math.ceil(gap / 0.006);
      for (let i = 0; i < steps && !fresh; i++) {
        const h = gap / steps;
        v.addScaledVector(key[n].clone().sub(at), lag[n] * h).multiplyScalar(Math.exp(-1.25 * Math.sqrt(lag[n]) * h));
        at.addScaledVector(v, h);
      }
      key[n].lerp(at, n === 'back' ? 1 - pose.grab * 0.85 : 1);
    }
    look = fresh ? lookOf(pose) : look + (lookOf(pose) - look) * (1 - Math.exp(-9 * gap));
    const p = solve(key, look);
    p.frames.forEach((m, i) => bones[i]!.matrixWorld.copy(m));
    setArms(p);
    skeleton.update();
    back.matrix.copy(p.frames[1]!);
    head.matrix.copy(p.headFrame);
    hf.matrix.copy(p.handF);
    hb.matrix.copy(p.handB);
    roll.rotation.z = -pose.bank;
    roll.position.y = Math.abs(Math.sin(pose.bank)) * 0.115;
  };
  setPose({ steer: 0, bank: 0, tuck: 0, brake: 0, bob: 0, crouch: 0, air: 0, grab: 0, fall: 0, flail: 0, rise: 0, back: 0, spin: 0, time: 0 });
  return { object, setPose, setLook };
}

function createBoard(): { meshes: THREE.Mesh[]; paint(b: Board): void } {
  const L = 0.78;
  const N = 56;
  const M = 10;
  const half = (z: number) => {
    const t = Math.abs(z) / L;
    const body = 0.122 + 0.024 * Math.min(1, t / 0.76) ** 2;
    return t < 0.76 ? body : 0.146 * Math.sqrt(Math.max(0, 1 - ((t - 0.76) / 0.24) ** 2.3));
  };
  const lift = (z: number) => Math.max(0, Math.abs(z) - 0.56) ** 2 * 1.75;
  const surface = (y: number, flip: boolean) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const z = -L * Math.cos((i / N) * Math.PI);
      for (let j = 0; j <= M; j++) {
        const u = (j / M) * 2 - 1;
        pos.push(u * half(z), y + lift(z), z);
        uv.push(0.5 + (u * half(z)) / 0.3, 0.5 + z / (2 * L));
        if (i < N && j < M) {
          const q = i * (M + 1) + j;
          const t = [q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2];
          idx.push(...(flip ? t.reverse() : t));
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const art = (base: string, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 1024;
    const g = c.getContext('2d')!;
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 1024);
    draw(g);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  // 山の稜線を重ねた、このゲームだけの柄
  const ridges = (colors: string[]) => (g: CanvasRenderingContext2D) => {
    colors.forEach((c, i) => {
      g.fillStyle = c;
      for (const flip of [0, 1]) {
        g.beginPath();
        const y0 = 60 + i * 74;
        g.moveTo(0, flip ? 1024 - y0 : y0);
        for (let x = 0; x <= 256; x += 16) {
          const y = y0 + Math.abs(((x * (1 + i * 0.4) + i * 50) % 120) - 60) * 0.9;
          g.lineTo(x, flip ? 1024 - y : y);
        }
        const y1 = y0 + 34;
        g.lineTo(256, flip ? 1024 - y1 : y1);
        g.lineTo(0, flip ? 1024 - y1 : y1);
        g.fill();
      }
    });
  };
  const logo = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#f3e7d3';
    g.font = '900 170px system-ui';
    g.translate(128, 512);
    g.rotate(-Math.PI / 2);
    g.scale(1, -1);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('AWV', 0, 0);
  };
  // 最初の柄は、組み立てのあとの setLook で入る
  const topMat = plain(0xffffff, 0.22, 0, { map: art('#000', () => {}) });
  const baseMat = plain(0xffffff, 0.55, 0, { map: art('#000', () => {}) });
  let now = '';
  const paint = (b: Board) => {
    if (b.id === now) return;
    now = b.id;
    topMat.map?.dispose();
    baseMat.map?.dispose();
    topMat.map = art(b.deck, ridges(b.peaks));
    baseMat.map = art(b.base, logo);
  };
  const top = new THREE.Mesh(surface(0.012, false), topMat);
  const base = new THREE.Mesh(surface(0, true), baseMat);
  const pos: number[] = [];
  const idx: number[] = [];
  const S = N * 2;
  for (let i = 0; i <= S; i++) {
    const a = (i / S) * Math.PI * 2;
    const z = -L * Math.cos(a);
    const x = half(z) * (a < Math.PI ? 1 : -1);
    pos.push(x, lift(z), z, x, 0.012 + lift(z), z);
    if (i < S) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  eg.setIndex(idx);
  eg.computeVertexNormals();
  const edge = new THREE.Mesh(eg, plain(0x8c9097, 0.25, 0.9, { side: THREE.DoubleSide }));
  for (const m of [top, base, edge]) m.castShadow = true;
  return { meshes: [top, base, edge], paint };
}
