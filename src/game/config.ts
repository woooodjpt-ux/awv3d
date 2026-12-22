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
  spinRate: 7, // 回る速さ（ラジアン/秒。1回転に約0.9秒）
  spinEase: 9, // 回り始めと止まるときの機敏さ
  spinAssist: 0.9, // 回転を離したとき、板がまっすぐに戻ろうとする速さ（ラジアン/秒）
  landTolerance: 0.75, // 着地で許す板のずれ（ラジアン、約43度）
  crashTime: 1.6, // 転んでから滑り直すまで
  crashSlow: 2.6, // 転んだときの減速の強さ
  pisteHalfWidth: 22, // コースの幅の半分
  maxX: 27, // これより外へは出られない
  seed: 1,
} as const;
