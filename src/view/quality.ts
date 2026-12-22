// パソコンは高画質、スマホは軽い版。URL の最後に ?q=high / ?q=low を付けると切り替えて試せる
const asked = new URLSearchParams(location.search).get('q');
const touch = window.matchMedia('(pointer: coarse)').matches;
export const HIGH = asked ? asked === 'high' : !touch;

export const Q = HIGH
  ? { pixelRatio: 1.25, shadow: 4096, blurSamples: 14, raySamples: 40, trees: 420, farTrees: 2600, rocks: 150, powder: 3200, dust: 700, bodyCell: 0.0105, bloom: 0.5, sky: 2048 }
  : { pixelRatio: 1.6, shadow: 2048, blurSamples: 6, raySamples: 16, trees: 220, farTrees: 1100, rocks: 80, powder: 1100, dust: 200, bodyCell: 0.015, bloom: 0.25, sky: 1024 };
