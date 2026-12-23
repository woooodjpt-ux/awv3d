// 着せ替え。最初から全部選べる
export interface Jacket { id: string; name: string; main: string; yoke: string; line: string; plaid?: boolean; fur?: boolean } // fur は、すそと袖の白い縁
export interface Pants { id: string; name: string; main: string }
export interface Helmet { id: string; name: string; main: string; band: string; stripe: string; lens: string }
export interface Board { id: string; name: string; deck: string; peaks: [string, string, string, string]; base: string }

export const WARDROBE = {
  jacket: [
    { id: 'orange', name: 'オレンジ', main: '#ce5f35', yoke: '#31353c', line: '#e6ddce' },
    { id: 'santa', name: 'サンタ', main: '#9a2529', yoke: '#9a2529', line: '#f1efea', fur: true },
    { id: 'plaid', name: '赤黒チェック', main: '#a3282c', yoke: '#24262b', line: '#24262b', plaid: true },
    { id: 'forest', name: 'もみの木', main: '#2c6b46', yoke: '#1d3a2c', line: '#e8c860' },
    { id: 'navy', name: 'ネイビー', main: '#2b4a86', yoke: '#1b2540', line: '#e9eef5' },
    { id: 'aqua', name: 'ミント', main: '#4fb3a5', yoke: '#e9eceb', line: '#f08a5d' },
    { id: 'white', name: 'ホワイト', main: '#dfe3e8', yoke: '#8d98a6', line: '#d2453a' },
  ] as Jacket[],
  pants: [
    { id: 'olive', name: 'オリーブ', main: '#525751' },
    { id: 'red', name: 'サンタ', main: '#94242a' },
    { id: 'black', name: 'ブラック', main: '#26282d' },
    { id: 'beige', name: 'ベージュ', main: '#a48e6d' },
    { id: 'navy', name: 'ネイビー', main: '#2a3b63' },
    { id: 'white', name: 'ホワイト', main: '#d5d9de' },
  ] as Pants[],
  helmet: [
    { id: 'black', name: 'ブラック', main: '#16181c', band: '#e1d9cb', stripe: '#c45930', lens: '#ff7a2a' },
    { id: 'santa', name: 'サンタ', main: '#98222a', band: '#ffffff', stripe: '#ffffff', lens: '#ffcf5c' },
    { id: 'white', name: 'ホワイト', main: '#e4e7ea', band: '#2a2d33', stripe: '#5aa6d8', lens: '#4fa8ff' },
    { id: 'forest', name: 'もみの木', main: '#24553a', band: '#e8c860', stripe: '#b8262b', lens: '#ff9a3c' },
    { id: 'blue', name: 'ブルー', main: '#2d56a5', band: '#eef2f7', stripe: '#f08a5d', lens: '#b58cff' },
  ] as Helmet[],
  board: [
    { id: 'sunset', name: '夕焼け', deck: '#14171c', peaks: ['#c9502a', '#e08a3c', '#efe3cf', '#1d5a68'], base: '#d8622c' },
    { id: 'xmas', name: 'クリスマス', deck: '#7d1218', peaks: ['#ffffff', '#1f6b43', '#e8c860', '#ffffff'], base: '#1f6b43' },
    { id: 'ice', name: '氷', deck: '#dfeaf2', peaks: ['#2d6fb0', '#64b2dc', '#1c3f6e', '#9fd6e8'], base: '#2d6fb0' },
    { id: 'night', name: '夜', deck: '#1a1840', peaks: ['#6f4bd8', '#e05fa8', '#ffd06b', '#3a7bd5'], base: '#5a3bb5' },
  ] as Board[],
};
export type Slot = keyof typeof WARDROBE;
export type Look = Record<Slot, string>;
export const SLOTS: { slot: Slot; label: string }[] = [
  { slot: 'jacket', label: 'ジャケット' },
  { slot: 'pants', label: 'パンツ' },
  { slot: 'helmet', label: 'ヘルメット' },
  { slot: 'board', label: '板' },
];

export const pick = <S extends Slot>(slot: S, id: string): (typeof WARDROBE)[S][number] => {
  const list = WARDROBE[slot] as (typeof WARDROBE)[S][number][];
  return list.find((o) => o.id === id) ?? list[0]!;
};

/** 保存した文字から元に戻す。知らないものは最初の服にする */
export function readLook(raw: string | null): Look {
  let saved: Partial<Look> = {};
  try {
    saved = (JSON.parse(raw ?? '{}') as Partial<Look> | null) ?? {};
  } catch {
    /* 壊れていたら最初の服にする */
  }
  return Object.fromEntries(SLOTS.map(({ slot }) => [slot, pick(slot, String(saved[slot])).id])) as Look;
}
