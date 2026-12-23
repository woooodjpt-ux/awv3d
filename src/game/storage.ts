import { readLook, type Look } from './wardrobe.ts';

// 自己ベストと名前、服、音の設定を、遊んだ機械の中だけに保存する。キーの名前は変えない
const BEST = 'awv3d_best';
const NAME = 'awv3d_name';
const LOOK = 'awv3d_look';
const SOUND = 'awv3d_sound';
export const DEFAULT_NAME = 'YUUDAI';
export const NAME_MAX = 10;

// 保存できない設定のブラウザでも、遊べるようにする
const get = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const set = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 保存できなくても続ける */
  }
};

export const cleanName = (raw: string) => [...raw.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim() || DEFAULT_NAME;

/** まだ決めていなければ null */
export const loadName = () => {
  const n = get(NAME);
  return n === null ? null : cleanName(n);
};
export const saveName = (name: string) => set(NAME, cleanName(name));

export const loadBest = () => {
  const n = Number(get(BEST));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
export const loadLook = () => readLook(get(LOOK));
export const saveLook = (look: Look) => set(LOOK, JSON.stringify(look));

export const loadSound = () => {
  const m = get(SOUND);
  return m === 'sfx' || m === 'off' ? m : 'all';
};
export const saveSound = (mode: string) => set(SOUND, mode);
export const saveBest = (points: number) => set(BEST, String(points));
