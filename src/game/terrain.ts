import { CONFIG } from './config.ts';
import { kickerAt, type Rail } from './course.ts';
import { valueNoise } from './noise.ts';
import { stage } from './stages.ts';

const ridge = (x: number, y: number, seed: number) => 1 - Math.abs(valueNoise(x, y, seed) * 2 - 1);

/** 滑る面の高さ（ジャンプ台を含む） */
export const heightAt = (x: number, d: number): number => baseAt(x, d) + kickerAt(x, d);

/** レールの上の高さ。雪面の細かいでこぼこはならす */
export const railTop = (r: Rail, d: number): number => (baseAt(r.x, d - 4) + baseAt(r.x, d) + baseAt(r.x, d + 4)) / 3 + CONFIG.railHeight;

/** ジャンプ台を除いた雪面の高さ。x は左右、d はスタートから下った距離。右は山の斜面、左は谷に落ちていく */
export function baseAt(x: number, d: number): number {
  const s = stage.land;
  let h = -d * Math.tan(CONFIG.slope);
  h += (valueNoise(x / 26, d / 34, s) - 0.5) * 2.6;
  h += (valueNoise(x / 7, d / 9, s + 1) - 0.5) * 0.4;
  const out = Math.abs(x) - CONFIG.pisteHalfWidth;
  if (out <= 0) return h;
  if (x > 0) {
    h += Math.min(out * out * 0.028, out * 0.6 - 2.2 + 2.2 * Math.exp(-out / 8));
    h += (ridge(x / 46, d / 60, s + 2) * 0.55 + ridge(x / 17, d / 21, s + 3) * 0.16) * Math.min(out, 60) * 0.5;
  } else {
    h += 1.9 * Math.exp(-(((out - 7) / 5) ** 2)) * (0.5 + valueNoise(d / 19, 3, s + 4));
    const over = Math.max(0, out - 9);
    h -= Math.min(over * over * 0.012, over * 0.42) * (0.7 + 0.6 * valueNoise(x / 40, d / 50, s + 5));
    h += ridge(x / 38, d / 47, s + 6) * Math.min(over, 40) * 0.13;
  }
  return h;
}
