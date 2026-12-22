import { CONFIG } from './config.ts';
import { valueNoise } from './noise.ts';

/** 雪面の高さ。x は左右、d はスタートから下った距離 */
export function heightAt(x: number, d: number): number {
  const base = -d * Math.tan(CONFIG.slope);
  const rolls = (valueNoise(x / 23, d / 31, CONFIG.seed) - 0.5) * 2.4;
  const small = (valueNoise(x / 6, d / 7, CONFIG.seed + 1) - 0.5) * 0.35;
  const out = Math.max(0, Math.abs(x) - CONFIG.pisteHalfWidth);
  // コースの外は土手になって盛り上がる
  const bank = Math.min(out * out * 0.06, 7) + out * 0.08 * valueNoise(x / 9, d / 9, CONFIG.seed + 2) * 3;
  return base + rolls + small + Math.min(bank, 10);
}
