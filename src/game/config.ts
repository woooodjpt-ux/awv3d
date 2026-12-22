// 調整する数字はすべてここ（長さは m、時間は秒）
export const CONFIG = {
  slope: 0.3, // 斜面の傾き（ラジアン、約17度）
  gravity: 9.8,
  friction: 0.035, // 雪の抵抗
  drag: 0.0042, // 空気の抵抗
  tuckDrag: 0.0026, // 前かがみのときの空気の抵抗
  brake: 7, // ブレーキの強さ
  minSpeed: 4,
  startSpeed: 8,
  turnRate: 1.9, // 曲がる速さ（ラジアン/秒）
  maxHeading: 1.2, // 真下から向けられる角度の限界
  turnScrub: 0.09, // 曲がると少し減速する割合
  // ジャンプと技
  jumpMin: 2.8, // 軽く押したときの跳ぶ速さ（m/秒）
  jumpMax: 5.8, // いっぱいまでためたときの跳ぶ速さ
  chargeTime: 0.7, // いっぱいまでためる時間
  airGravity: 7.4, // 空中の重力。技を出す時間のため、本物より少し弱い
  spinRate: 8.6, // 回る速さ（ラジアン/秒。1回転に約0.73秒）
  spinEase: 9, // 回り始めと止まるときの機敏さ
  spinAssist: 0.9, // 回転を離したとき、板がまっすぐに戻ろうとする速さ（ラジアン/秒）
  landTolerance: 0.75, // 着地で許す板のずれ（ラジアン、約43度）
  crashTime: 2.2, // 転んでから滑り直すまで（転がる→滑る→起き上がる）
  tumbleTime: 0.95, // そのうち、転がっている時間
  riseTime: 0.6, // そのうち、起き上がる時間
  tumbleSpeed: 9, // これより速いと、1回転するほど派手に転がる（m/秒）
  crashSlow: 1.5, // 転んだときの減速の強さ
  // コース
  goal: 3400, // ゴールまでの距離
  goalClear: 110, // ゴールの手前で、何も置かない長さ
  firstObstacle: 90, // 最初の木や岩が出る距離
  obstacleGap: 7, // 木や岩を置く間隔の目安
  laneMax: 13, // 通れる道が左右に振れる幅
  laneHalf: 2.6, // 通れる道の幅の半分（一番狭い所）
  kickerLength: 9, // ジャンプ台の坂の長さ
  kickerHeight: 1.5,
  kickerHalf: 2.8, // ジャンプ台の幅の半分
  kickerSide: 1, // 台の横の斜面の幅
  kickerPop: 0.45, // 台の上で自分から跳んだときに加わる割合
  kickerMax: 6.6, // 台から飛び出す勢いの上限。飛びすぎて着地場所を越えないようにする（m/秒）
  landing: 90, // 台の先で、着地のために空ける長さ
  bumpSlow: 0.4, // 木や岩にぶつかったあとに残る速さの割合
  pisteHalfWidth: 22, // コースの幅の半分
  maxX: 27, // これより外へは出られない
  seed: 1,
} as const;
