import * as THREE from 'three';
import { stage } from '../game/stages.ts';

// ステージごとの光と空気の色。glsl と付くものは、そのまま描画の計算式に入る
export const NIGHT = stage.id === 'night';
const v3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`;

// 朝日（夜は月）の向き。進む先の左前
export const SUN = (NIGHT ? new THREE.Vector3(-0.34, 0.262, -0.84) : new THREE.Vector3(-0.44, 0.215, -0.87)).normalize();
export const SUN_GLSL = v3(SUN);

export const THEME = NIGHT
  ? {
      sunColor: 0x9fbcff,
      sunPower: 1.7,
      ambient: 1.5,
      exposure: '1.0',
      flare: '.25',
      rays: '.12',
      glow: 'vec3(.20, .28, .48)', // 雪を通った光
      leaf: 'vec3(.10, .14, .24)', // 枝を通った光
      glint: 'vec3(.80, .92, 1.15)', // 氷の粒のきらめき
      powder: 'vec3(.46, .52, .66)', // 粉雪にかける色
      dust: 'vec3(1.3, 1.5, 1.9)',
      dustBase: '.55',
      haze: `mix(vec3(.020,.034,.074), vec3(.060,.082,.140), pow(s, 3.) * .8) + vec3(.10,.13,.20) * pow(s, 24.) * .5`,
    }
  : {
      sunColor: 0xffc48a,
      sunPower: 6.2,
      ambient: 0.85,
      exposure: '.92',
      flare: '1.',
      rays: '.26',
      glow: 'vec3(1., .62, .34)',
      leaf: 'vec3(1.5, .95, .5)',
      glint: 'vec3(1., .86, .68)',
      powder: 'vec3(1.)',
      dust: 'vec3(2.2,1.7,1.2)',
      dustBase: '.15',
      haze: `mix(vec3(.36,.50,.76), vec3(1.02,.68,.44), pow(s, 3.) * .72) + vec3(1.5,.85,.4) * pow(s, 24.) * .55`,
    };
