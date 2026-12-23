// クリスマス風のオリジナル曲。楽譜をここに書き、最初に一度だけ音にして、くり返し流す
export const BPM = 128;
export const BARS = 16;
export const BEAT = 60 / BPM;
export const LENGTH = BARS * 4 * BEAT; // ちょうど30秒
export const RATE = 32000;
const LEAD = LENGTH / 4; // 助走の4小節の長さ
const FIRST = BARS - 4;

/** 和音：低音と、上に重ねる4つの音（MIDIの番号） */
export const CHORDS: { bass: number; notes: number[] }[] = [
  { bass: 38, notes: [62, 66, 69, 74] }, // D
  { bass: 35, notes: [62, 66, 69, 71] }, // Bm7
  { bass: 40, notes: [62, 64, 67, 71] }, // Em7
  { bass: 33, notes: [61, 64, 67, 69] }, // A7
  { bass: 42, notes: [61, 64, 66, 69] }, // F#m7
  { bass: 35, notes: [63, 66, 69, 71] }, // B7
  { bass: 40, notes: [62, 64, 67, 71] }, // Em7
  { bass: 33, notes: [61, 64, 67, 69] }, // A7
  { bass: 43, notes: [62, 67, 71, 74] }, // G
  { bass: 43, notes: [62, 64, 67, 70] }, // Gm6
  { bass: 42, notes: [62, 66, 69, 74] }, // D/F#
  { bass: 35, notes: [63, 66, 69, 71] }, // B7
  { bass: 40, notes: [62, 64, 67, 71] }, // Em7
  { bass: 33, notes: [61, 64, 67, 69] }, // A7
  { bass: 38, notes: [62, 66, 69, 74] }, // D
  { bass: 33, notes: [61, 64, 67, 69] }, // A7
];

/** 鐘のメロディー。小節ごとに [拍, 音, 長さ] */
export const MELODY: [number, number, number][][] = [
  [[0, 78, 1], [1, 81, 0.5], [1.5, 83, 0.5], [2, 81, 1], [3, 78, 1]],
  [[0, 74, 1.5], [1.5, 76, 0.5], [2, 78, 2]],
  [[0, 79, 1], [1, 83, 0.5], [1.5, 86, 0.5], [2, 83, 1], [3, 79, 1]],
  [[0, 76, 1.5], [1.5, 78, 0.5], [2, 79, 1], [3, 73, 1]],
  [[0, 81, 1], [1, 85, 0.5], [1.5, 88, 0.5], [2, 85, 1], [3, 81, 1]],
  [[0, 83, 1.5], [1.5, 81, 0.5], [2, 75, 1], [3, 78, 1]],
  [[0, 79, 1], [1, 78, 0.5], [1.5, 79, 0.5], [2, 83, 1], [3, 86, 1]],
  [[0, 85, 1.5], [1.5, 83, 0.5], [2, 81, 2]],
  [[0, 86, 1.5], [1.5, 83, 0.5], [2, 79, 1], [3, 83, 1]],
  [[0, 86, 1], [1, 82, 1], [2, 79, 1], [3, 76, 1]],
  [[0, 78, 1], [1, 81, 0.5], [1.5, 86, 0.5], [2, 90, 1.5], [3.5, 88, 0.5]],
  [[0, 87, 1.5], [1.5, 83, 0.5], [2, 81, 1], [3, 83, 1]],
  [[0, 88, 1], [1, 86, 0.5], [1.5, 83, 0.5], [2, 79, 1], [3, 83, 1]],
  [[0, 85, 1], [1, 83, 0.5], [1.5, 81, 0.5], [2, 79, 1], [3, 76, 1]],
  [[0, 74, 1], [1, 78, 0.5], [1.5, 81, 0.5], [2, 86, 2]],
  [[0, 81, 1], [1, 79, 0.5], [1.5, 76, 0.5], [2, 73, 1], [3, 76, 1]],
];

// ホーム画面の曲：ゆったりした3拍子のオルゴール。こちらもオリジナルで、ちょうど30秒
export const HOME_BEAT = 60 / 96;
export const HOME_CHORDS: { bass: number; notes: number[] }[] = [
  { bass: 43, notes: [62, 67, 71] }, // G
  { bass: 40, notes: [64, 67, 71] }, // Em
  { bass: 36, notes: [64, 67, 72] }, // C
  { bass: 38, notes: [62, 66, 69] }, // D
  { bass: 35, notes: [62, 66, 71] }, // Bm
  { bass: 40, notes: [64, 67, 71] }, // Em
  { bass: 45, notes: [64, 69, 72] }, // Am
  { bass: 38, notes: [66, 69, 72] }, // D7
  { bass: 36, notes: [64, 67, 72] }, // C
  { bass: 36, notes: [63, 67, 72] }, // Cm
  { bass: 35, notes: [62, 67, 71] }, // G/B
  { bass: 40, notes: [64, 68, 71] }, // E
  { bass: 45, notes: [64, 69, 72] }, // Am
  { bass: 38, notes: [66, 69, 72] }, // D7
  { bass: 43, notes: [62, 67, 71] }, // G
  { bass: 38, notes: [66, 69, 72] }, // D7
];
export const HOME_MELODY: [number, number, number][][] = [
  [[0, 83, 1], [1, 86, 1], [2, 81, 1]],
  [[0, 79, 2], [2, 76, 1]],
  [[0, 84, 1], [1, 88, 1], [2, 83, 1]],
  [[0, 81, 3]],
  [[0, 86, 1], [1, 90, 1], [2, 83, 1]],
  [[0, 88, 2], [2, 83, 1]],
  [[0, 84, 1], [1, 81, 0.5], [1.5, 83, 0.5], [2, 84, 1]],
  [[0, 86, 3]],
  [[0, 88, 1.5], [1.5, 86, 0.5], [2, 84, 1]],
  [[0, 87, 2], [2, 84, 1]],
  [[0, 86, 1], [1, 83, 1], [2, 79, 1]],
  [[0, 80, 2], [2, 83, 1]],
  [[0, 81, 1], [1, 84, 1], [2, 88, 1]],
  [[0, 86, 1], [1, 84, 1], [2, 78, 1]],
  [[0, 79, 3]],
  [[0, 81, 1], [1, 78, 1], [2, 74, 1]],
];

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** 裏の拍を遅らせて、跳ねるリズムにする */
export const swing = (beat: number) => (beat % 1 === 0.5 ? beat + 1 / 6 : beat);

export function noise(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** そりの鈴。小さな鈴がばらばらに鳴る音 */
export function sleighBell(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const buf = ctx.createBuffer(1, Math.ceil(sr * 0.3), sr);
  const d = buf.getChannelData(0);
  for (let g = 0; g < 26; g++) {
    const at = Math.floor(sr * (g < 14 ? Math.random() * 0.018 : 0.03 + Math.random() * 0.06));
    const f = 4300 + Math.random() * 6200;
    const amp = (0.4 + Math.random() * 0.6) * (g < 14 ? 1 : 0.45);
    const fade = 22 + Math.random() * 26;
    for (let i = at; i < d.length; i++) {
      const t = (i - at) / sr;
      d[i]! += Math.sin(2 * Math.PI * f * t) * amp * Math.exp(-t * fade);
    }
  }
  const top = d.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
  for (let i = 0; i < d.length; i++) d[i]! *= Math.min(1, (d.length - i) / (sr * 0.03)) / top;
  return buf;
}

/** 鐘の音（グロッケンのような、金属の倍音） */
export function bell(ctx: BaseAudioContext, out: AudioNode, midi: number, at: number, gain: number, ring = 1.1) {
  for (const [mult, amp, decay] of [[1, 1, 1], [2, 0.22, 0.6], [2.76, 0.28, 0.32], [5.4, 0.12, 0.12]] as const) {
    const f = hz(midi) * mult;
    if (f > ctx.sampleRate * 0.45) continue;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain * amp, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0002, at + ring * decay + 0.05);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + ring * decay + 0.08);
  }
}

export type Layer = 'home' | 'tune' | 'drums' | 'sparkle';

/** 1つの層を、くり返しの継ぎ目が分からない1周分の音にする */
export async function render(layer: Layer): Promise<AudioBuffer> {
  // 終わりの4小節を助走として先に鳴らし、その余韻が重なった1周だけを使う
  const ctx = new OfflineAudioContext(2, (LENGTH + LEAD) * RATE, RATE);
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const pan = (v: number, to: AudioNode = out) => {
    const p = ctx.createStereoPanner();
    p.pan.value = v;
    p.connect(to);
    return p;
  };
  // やわらかい響き
  const echo = ctx.createGain();
  echo.gain.value = 0.3;
  for (const [t, side] of [[BEAT * 0.667, -0.6], [BEAT, 0.6]] as const) {
    const delay = ctx.createDelay(1);
    delay.delayTime.value = t;
    const back = ctx.createGain();
    back.gain.value = 0.32;
    const soft = ctx.createBiquadFilter();
    soft.frequency.value = 3200;
    echo.connect(delay).connect(soft).connect(pan(side));
    soft.connect(back).connect(delay);
  }
  const hit = (buf: AudioBuffer, at: number, gain: number, to: AudioNode = out, rate = 1) => {
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = buf;
    s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g).connect(to);
    s.start(at);
  };

  if (layer === 'home') {
    const box = ctx.createGain();
    box.connect(pan(0.12));
    box.connect(echo);
    const arp = pan(-0.3);
    arp.connect(echo);
    const pad = ctx.createBiquadFilter();
    pad.frequency.value = 900;
    pad.connect(out);
    const jingle = sleighBell(ctx);
    const bar3 = HOME_BEAT * 3;
    for (let bar = FIRST; bar < BARS * 2; bar++) {
      const start = (bar - FIRST) * bar3;
      const { bass, notes } = HOME_CHORDS[bar % BARS]!;
      for (const [b, m, len] of HOME_MELODY[bar % BARS]!) bell(ctx, box, m, start + b * HOME_BEAT, 0.2, 1.1 + len * 0.5);
      // オルゴールの伴奏
      for (let i = 0; i < 6; i++) bell(ctx, arp, notes[[0, 1, 2, 1, 2, 1][i]!]!, start + (i / 2) * HOME_BEAT, i ? 0.045 : 0.065, 0.9);
      // 静かな弦と、やわらかい低音
      for (const m of [bass + 12, ...notes])
        for (const cents of [-6, 6]) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.value = hz(m);
          o.detune.value = cents;
          g.gain.setValueAtTime(0, start);
          g.gain.linearRampToValueAtTime(0.017, start + 0.5);
          g.gain.setValueAtTime(0.017, start + bar3 - 0.25);
          g.gain.linearRampToValueAtTime(0, start + bar3 + 0.35);
          o.connect(g).connect(pad);
          o.start(start);
          o.stop(start + bar3 + 0.4);
        }
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = hz(bass);
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, start + bar3 * 0.95);
      o.connect(g).connect(out);
      o.start(start);
      o.stop(start + bar3);
      // 遠くのそりの鈴
      hit(jingle, start + HOME_BEAT, 0.03, arp, 0.94);
      hit(jingle, start + HOME_BEAT * 2, 0.045, arp, 0.94);
    }
  } else if (layer === 'tune') {
    const mel = ctx.createGain();
    mel.connect(pan(0.1));
    mel.connect(echo);
    const strings = ctx.createBiquadFilter();
    strings.frequency.value = 1300;
    strings.connect(out);
    const low = ctx.createBiquadFilter();
    low.frequency.value = 520;
    low.connect(out);
    const jingle = sleighBell(ctx);
    const jingles = pan(-0.25);
    for (let bar = FIRST; bar < BARS * 2; bar++) {
      const start = (bar - FIRST) * 4 * BEAT;
      const { bass, notes } = CHORDS[bar % BARS]!;
      for (const [b, m, len] of MELODY[bar % BARS]!) {
        bell(ctx, mel, m, start + swing(b) * BEAT, 0.17, 0.7 + len * 0.4);
        bell(ctx, mel, m - 12, start + swing(b) * BEAT, 0.05, 0.5);
      }
      // 弦の和音
      notes.forEach((m, i) => {
        for (const cents of [-7, 6]) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.value = hz(m);
          o.detune.value = cents + i;
          g.gain.setValueAtTime(0, start);
          g.gain.linearRampToValueAtTime(0.021, start + 0.22);
          g.gain.setValueAtTime(0.021, start + 4 * BEAT - 0.12);
          g.gain.linearRampToValueAtTime(0, start + 4 * BEAT + 0.12);
          o.connect(g).connect(strings);
          o.start(start);
          o.stop(start + 4 * BEAT + 0.15);
        }
      });
      // 低音は、1拍目と3拍目、そのあいだに軽い合いの手
      for (const [b, up, amp] of [[0, 0, 1], [1.5, 12, 0.55], [2, 7, 0.9], [3.5, 12, 0.5]] as const) {
        const at = start + swing(b) * BEAT;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = hz(bass + up);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.24 * amp, at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, at + BEAT * 0.95);
        o.connect(g).connect(low);
        o.start(at);
        o.stop(at + BEAT);
      }
      // そりの鈴：1拍ごとに「シャン」、裏に小さく
      for (let b = 0; b < 4; b++) {
        hit(jingle, start + b * BEAT, b % 2 ? 0.15 : 0.1, jingles, 1 + (b % 2) * 0.04);
        hit(jingle, start + swing(b + 0.5) * BEAT, 0.045, jingles, 0.94);
      }
    }
  } else if (layer === 'drums') {
    const hiss = noise(ctx, 0.3);
    const tap = (at: number, type: BiquadFilterType, f: number, gain: number, len: number) => {
      const s = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      s.buffer = hiss;
      filter.type = type;
      filter.frequency.value = f;
      g.gain.setValueAtTime(gain, at);
      g.gain.exponentialRampToValueAtTime(0.0005, at + len);
      s.connect(filter).connect(g).connect(out);
      s.start(at, 0, len);
    };
    for (let bar = FIRST; bar < BARS * 2; bar++)
      for (let b = 0; b < 4; b++) {
        const at = ((bar - FIRST) * 4 + b) * BEAT;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.setValueAtTime(135, at);
        o.frequency.exponentialRampToValueAtTime(46, at + 0.11);
        g.gain.setValueAtTime(b % 2 ? 0.26 : 0.42, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.24);
        o.connect(g).connect(out);
        o.start(at);
        o.stop(at + 0.26);
        if (b % 2) tap(at, 'bandpass', 1900, 0.3, 0.17);
        tap(at, 'highpass', 8000, 0.05, 0.05);
        tap(at + (2 / 3) * BEAT, 'highpass', 7000, 0.085, 0.09);
        // 8小節ごとの終わりに、軽い盛り上げ
        if (bar % 8 === 7 && b === 3) for (const t of [1 / 3, 2 / 3]) tap(at + t * BEAT, 'bandpass', 1500 + t * 900, 0.24, 0.12);
      }
  } else {
    // 倍率が上がると重なる、きらきらした鐘の分散和音
    const left = pan(-0.45);
    const right = pan(0.45);
    left.connect(echo);
    right.connect(echo);
    for (let bar = FIRST; bar < BARS * 2; bar++) {
      const { notes } = CHORDS[bar % BARS]!;
      for (let i = 0; i < 8; i++) {
        const m = notes[[0, 2, 1, 3, 2, 3, 1, 2][i]!]! + 24;
        bell(ctx, i % 2 ? right : left, m, ((bar - FIRST) * 4 + swing(i / 2)) * BEAT, 0.055, 0.45);
      }
    }
  }

  const all = await ctx.startRendering();
  const n = LENGTH * RATE;
  const loop = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE });
  for (const c of [0, 1]) loop.copyToChannel(all.getChannelData(c).subarray(LEAD * RATE), c);
  return loop;
}
