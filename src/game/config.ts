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
  pisteHalfWidth: 22, // コースの幅の半分
  maxX: 27, // これより外へは出られない
  seed: 1,
} as const;
