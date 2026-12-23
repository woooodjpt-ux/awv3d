import { readLook, type Look } from './wardrobe.ts';

// 自己ベストと名前、服、音の設定を、遊んだ機械の中だけに保存する。キーの名前は変えない
const BEST = 'awv3d_best';
const NAME = 'awv3d_name';
const LOOK = 'awv3d_look';
const SOUND = 'awv3d_sound';
const ID = 'awv3d_id'; // ランキングで自分の行を見分ける、でたらめな文字
const SENT = 'awv3d_sent'; // 最後に送った点と名前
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

/** 前後の空白を取り、長さをそろえる。目に見える文字がなければ '' */
export const cleanName = (raw: string) => {
  const n = [...raw.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
  return /[^\s\p{C}]/u.test(n) ? n : '';
};

/** まだ決めていなければ null */
export const loadName = () => {
  return cleanName(get(NAME) ?? '') || null;
};
export const saveName = (name: string) => {
  const n = cleanName(name);
  if (n) set(NAME, n);
};

export const loadBest = () => {
  const n = Number(get(BEST));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
let id = '';
/** 初めてのときに作る。個人を表すものは入れない */
export const loadId = () => {
  id ||= get(ID) ?? '';
  if (!/^[0-9a-f]{24}$/.test(id)) {
    id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
    set(ID, id);
  }
  return id;
};
export const loadSent = () => get(SENT) ?? '';
export const saveSent = (mark: string) => set(SENT, mark);
export const loadLook = () => readLook(get(LOOK));
export const saveLook = (look: Look) => set(LOOK, JSON.stringify(look));

export const loadSound = () => {
  const m = get(SOUND);
  return m === 'sfx' || m === 'off' ? m : 'all';
};
export const saveSound = (mode: string) => set(SOUND, mode);
export const saveBest = (points: number) => set(BEST, String(points));
