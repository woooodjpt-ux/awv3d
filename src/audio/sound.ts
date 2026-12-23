import { bell, LENGTH, noise, render, sleighBell, type Layer } from './music.ts';

export type Mode = 'all' | 'sfx' | 'off';
export interface Ride {
  speed: number;
  cut: number; // 曲がっている強さ 0〜1
  brake: number;
  air: boolean; rail: boolean;
  down: boolean;
  mult: number;
}

export type Scene = 'home' | 'ride';
const SCENES: Record<Scene, Layer[]> = { home: ['home'], ride: ['tune', 'drums', 'sparkle'] };
const LAYERS: Layer[] = [...SCENES.home, ...SCENES.ride]; // ホームの曲を先に作る
const NOTES = [74, 76, 78, 81, 83, 86, 88, 90]; // 旗門を通るたびに上がる音

/** 音は、最初に触ったときから鳴り始める（ブラウザの決まり） */
export function createSound(first: Mode) {
  let mode = first;
  let ctx: AudioContext | null = null;
  let kit: ReturnType<typeof build> | null = null;
  let paused = false;
  // 曲作りは、描画を止めないように裏で進める
  const songs: Partial<Record<Layer, AudioBuffer>> = {};
  void (async () => {
    for (const l of LAYERS) {
      songs[l] = await render(l);
      play();
    }
  })().catch(() => {});
  let scene: Scene = 'home';
  let playing: { scene: Scene; fade: GainNode; at: number; sources: Map<Layer, AudioBufferSourceNode> } | null = null;

  /** 画面に合った曲を頭から流す。主旋律ができたら始め、残りの層はできしだい拍を合わせて加える */
  function play() {
    if (!ctx || !kit) return;
    const layers = SCENES[scene];
    const t = ctx.currentTime;
    if (playing?.scene !== scene) {
      if (!songs[layers[0]!]) return; // できあがるまでは前の曲を続け、できたらもう一度呼ばれる
      if (playing) {
        playing.fade.gain.setTargetAtTime(0, t, 0.18);
        for (const s of playing.sources.values()) s.stop(t + 1.2);
      }
      const fade = ctx.createGain();
      fade.connect(kit.air);
      playing = { scene, fade, at: t + 0.12, sources: new Map() };
    }
    for (const l of layers) {
      if (!songs[l] || playing.sources.has(l)) continue;
      const s = ctx.createBufferSource();
      s.buffer = songs[l]!;
      s.loop = true;
      kit.parts[l].disconnect();
      kit.parts[l].connect(playing.fade);
      s.connect(kit.parts[l]);
      const when = Math.max(playing.at, t + 0.05);
      s.start(when, (when - playing.at) % LENGTH);
      playing.sources.set(l, s);
    }
  }

  function build(ctx: AudioContext) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    const bus = (v: number, to: AudioNode = limiter) => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const master = bus(0, ctx.destination);
    limiter.connect(master);
    const sfx = bus(0.9);
    const music = bus(0);
    const air = ctx.createBiquadFilter(); // 空中では、曲がこもって聞こえる
    air.frequency.value = 15000;
    air.connect(music);
    const parts = Object.fromEntries(LAYERS.map((l) => [l, bus(l === 'tune' || l === 'home' ? 0.95 : 0, air)])) as Record<Layer, GainNode>;
    const hiss = noise(ctx, 3);
    const stream = (type: BiquadFilterType, f: number, q: number) => {
      const s = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      s.buffer = hiss;
      s.loop = true;
      filter.type = type;
      filter.frequency.value = f;
      filter.Q.value = q;
      const g = bus(0, sfx);
      s.connect(filter).connect(g);
      s.start(0, Math.random() * 3);
      return { f: filter.frequency, g: g.gain };
    };
    return {
      master, sfx, music, air, parts, hiss, jingle: sleighBell(ctx),
      wind: stream('bandpass', 420, 0.7), snow: stream('bandpass', 2600, 0.6), carve: stream('bandpass', 850, 0.8), metal: stream('bandpass', 1900, 7),
    };
  }

  const levels = () => {
    if (!ctx || !kit) return;
    kit.master.gain.setTargetAtTime(mode === 'off' || paused ? 0 : 0.85, ctx.currentTime, 0.04);
    kit.music.gain.setTargetAtTime(mode === 'all' ? 0.62 : 0, ctx.currentTime, 0.15);
  };

  const wake = () => {
    if (!ctx) {
      if (mode === 'off' || !('AudioContext' in window)) return;
      ctx = new AudioContext();
      kit = build(ctx);
      levels();
      play();
    }
    if (ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {});
  };
  for (const e of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend().catch(() => {});
    else void ctx.resume().catch(() => {});
  });

  /** ざっという短い音 */
  const burst = (type: BiquadFilterType, from: number, to: number, gain: number, len: number, delay = 0) => {
    if (!ctx || !kit) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = kit.hiss;
    f.type = type;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.02, len * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    s.connect(f).connect(g).connect(kit.sfx);
    s.start(t, Math.random() * 2, len);
  };
  /** どすんという低い音 */
  const thump = (gain: number, delay = 0) => {
    if (!ctx || !kit) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.26);
    o.connect(g).connect(kit.sfx);
    o.start(t);
    o.stop(t + 0.28);
  };
  const ring = (notes: number[], gap: number, gain: number, len = 1) => {
    if (ctx && kit) notes.forEach((m, i) => bell(ctx!, kit!.sfx, m, ctx!.currentTime + 0.005 + i * gap, gain, len));
  };
  const jingle = (gain: number, delay = 0) => {
    if (!ctx || !kit) return;
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = kit.jingle;
    g.gain.value = gain;
    s.connect(g).connect(kit.sfx);
    s.start(ctx.currentTime + delay);
  };

  return {
    get mode() {
      return mode;
    },
    setMode(next: Mode) {
      mode = next;
      wake();
      levels();
    },
    /** ホーム画面と滑っている間で、曲を切り替える */
    setScene(next: Scene) {
      scene = next;
      play();
    },
    /** 縦向きの間など、静かにしておく */
    pause(v: boolean) {
      if (v === paused) return;
      paused = v;
      levels();
    },
    /** 毎コマ呼んで、風と雪の音、曲の重なりを滑りに合わせる */
    update({ speed, cut, brake, air, rail, down, mult }: Ride) {
      if (!ctx || !kit) return;
      const t = ctx.currentTime;
      const v = Math.min(1.2, speed / 24);
      const on = air || rail ? 0 : 1;
      kit.metal.g.setTargetAtTime(rail ? 0.3 + v * 0.3 : 0, t, 0.03);
      kit.metal.f.setTargetAtTime(1500 + v * 900, t, 0.08);
      kit.wind.g.setTargetAtTime(v * v * (air ? 0.36 : 0.24), t, 0.12);
      kit.wind.f.setTargetAtTime(280 + v * 520 + (air ? 220 : 0), t, 0.15);
      kit.snow.g.setTargetAtTime(on * v * (0.02 + cut * 0.06 + brake * 0.11 + (down ? 0.1 : 0)), t, 0.04);
      kit.snow.f.setTargetAtTime(1500 + v * 900 - brake * 450, t, 0.08);
      kit.carve.g.setTargetAtTime(on * v * (cut * 0.1 + brake * 0.15), t, 0.05);
      kit.air.frequency.setTargetAtTime(air ? 1500 : down ? 700 : 15000, t, air || down ? 0.09 : 0.05);
      kit.parts.drums.gain.setTargetAtTime(down ? 0 : Math.min(0.85, Math.max(0, (speed - 9) / 6)), t, 0.5);
      kit.parts.sparkle.gain.setTargetAtTime(Math.min(1, (mult - 1) / 1.5) * 1.8, t, 0.4);
    },
    /** 選んでいる間は、風と雪の音だけ止める */
    hush(v: boolean) {
      if (!v || !ctx || !kit) return;
      kit.air.frequency.setTargetAtTime(15000, ctx.currentTime, 0.1);
      for (const s of [kit.wind, kit.snow, kit.carve, kit.metal]) s.g.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    jump: () => burst('bandpass', 500, 2400, 0.4, 0.22),
    land(impact: number) {
      const p = Math.min(1, 0.35 + impact * 0.06);
      thump(0.6 * p);
      burst('lowpass', 3200, 500, 0.5 * p, 0.3);
    },
    /** レールに乗った、金属の音 */
    clank() {
      thump(0.3);
      ring([83, 90.4, 97.7], 0, 0.09, 0.35);
    },
    hit(power: number) {
      thump(0.85 * power);
      burst('lowpass', 2600, 300, 0.7 * power, 0.4);
    },
    gate(ok: boolean, n: number) {
      if (ok) ring([NOTES[Math.min(n, 8) - 1]!], 0, 0.2, 0.7);
      else ring([62, 61], 0.09, 0.12, 0.3);
    },
    perfect() {
      ring([74, 78, 81, 86, 90], 0.075, 0.2, 1.3);
      jingle(0.4, 0.1);
      jingle(0.4, 0.34);
    },
    /** 倍率が高いほど、高く長く鳴る */
    trick(mult: number) {
      const up = [0, 2, 4, 7, 12][Math.min(4, Math.floor((mult - 1) * 1.2))]!;
      ring([74, 78, 81, ...(mult >= 2 ? [86] : [])].map((m) => m + up), 0.055, 0.2, 1.1);
      jingle(0.35);
    },
    goal(best: boolean) {
      ring([74, 74, 78, 81, 86, 90, ...(best ? [93, 98] : [])], 0.12, 0.24, 1.8);
      for (let i = 0; i < 6; i++) jingle(0.35, i * 0.16);
    },
    /** 確認用：いま流れている曲 */
    get song() {
      return playing?.scene ?? 'none';
    },
    /** 確認用：いま重なっている層の数 */
    get layers() {
      return playing?.sources.size ?? 0;
    },
    /** 確認用 */
    get state() {
      return ctx?.state ?? 'none';
    },
  };
}
