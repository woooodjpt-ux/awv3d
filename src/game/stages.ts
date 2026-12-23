import { loadStage } from './storage.ts';

// ステージごとの違い。長さ、操作、点のルールはどれも同じ
export interface Stage {
  id: string; // 保存に使うので、公開したら変えない
  name: string;
  best: string; // 自己ベストの保存先
  sent: string; // 最後に送った点と名前の保存先
  board: string; // ランキングの置き場
  seed: number; // コースの並び
  land: number; // 雪面の形
  slaloms: readonly number[]; // 旗門の区間が始まる所（コース全体に対する割合）
  features: readonly ('kicker' | 'rail')[]; // 台とレールを置く順番。終わったら最初に戻る
  turns: number; // 台やレールの間に曲がる回数の最大
  crowd: readonly [number, number]; // 木と岩の多さ：始まりと、ゴールまでに増える分
}

export const STAGES: readonly Stage[] = [
  { id: 'day', name: '朝の雪山', best: 'awv3d_best', sent: 'awv3d_sent', board: 'scores', seed: 1, land: 1, slaloms: [0.17, 0.47, 0.76], features: ['kicker', 'rail', 'kicker'], turns: 2, crowd: [0.45, 0.45] },
  // 技で稼ぐコース：台とレールが多く、木は少なめ
  { id: 'night', name: 'ナイター', best: 'awv3d_best_night', sent: 'awv3d_sent_night', board: 'scores_night', seed: 1, land: 21, slaloms: [0.5], features: ['rail', 'kicker'], turns: 1, crowd: [0.4, 0.3] },
];

export const findStage = (id: string | null) => STAGES.find((s) => s.id === id) ?? STAGES[0]!;
/** いま滑るステージ。画面では、選び直すとページを読み込み直して切り替える */
export let stage = findStage(loadStage());
export const setStage = (id: string) => {
  stage = findStage(id);
};
