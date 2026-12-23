import type { Input } from '../game/sim.ts';

const RADIUS = 55;
const ACTIONS = { jump: 'Space', spin: 'KeyD', grab: 'KeyF' } as const;
type Action = keyof typeof ACTIONS;

/** 左半分に浮かぶスティックと、右側の3つのボタン。パソコンでは矢印キーとスペース・D・F */
export function createControls(): { read(): Input; reset(): void } {
  const base = document.getElementById('stick')!;
  const knob = document.getElementById('knob')!;
  let id: number | null = null;
  let ox = 0;
  let oy = 0;
  let steer = 0;
  let lean = 0;
  const keys = new Set<string>();
  const held = new Map<number, Action>(); // どの指がどのボタンを押しているか
  const tapped = new Set<Action>(); // 1コマより短いタップも取りこぼさない

  const release = () => {
    id = null;
    steer = lean = 0;
    base.style.display = 'none';
  };
  const light = () => {
    for (const a of Object.keys(ACTIONS) as Action[])
      document.getElementById(a)!.classList.toggle('on', [...held.values()].includes(a));
  };
  const reset = () => {
    release();
    keys.clear();
    held.clear();
    tapped.clear();
    light();
  };

  window.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest?.('.panel, button')) return;
    const action = (e.target as Element).closest?.('.act')?.id as Action | undefined;
    if (action) {
      held.set(e.pointerId, action);
      tapped.add(action);
      return light();
    }
    if (id !== null || e.clientX > window.innerWidth / 2) return;
    id = e.pointerId;
    ox = e.clientX;
    oy = e.clientY;
    base.style.display = 'block';
    base.style.left = `${ox}px`;
    base.style.top = `${oy}px`;
    knob.style.transform = '';
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx *= RADIUS / len;
      dy *= RADIUS / len;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    steer = dx / RADIUS;
    lean = -dy / RADIUS;
  });
  const up = (e: PointerEvent) => {
    if (e.pointerId === id) release();
    if (held.delete(e.pointerId)) light();
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', reset);
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  // 文字ではなくキーの場所で見る（日本語入力のままでも動く）
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return; // 名前の入力中
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
    for (const a of Object.keys(ACTIONS) as Action[]) if (!e.repeat && ACTIONS[a] === e.code) tapped.add(a);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  return {
    reset,
    read() {
      const axis = (plus: string, minus: string) => Number(keys.has(plus)) - Number(keys.has(minus));
      const pressed = (a: Action) => keys.has(ACTIONS[a]) || tapped.has(a) || [...held.values()].includes(a);
      const input = {
        steer: id === null ? axis('ArrowRight', 'ArrowLeft') : steer,
        lean: id === null ? axis('ArrowUp', 'ArrowDown') : lean,
        jump: pressed('jump'),
        spin: pressed('spin'),
        grab: pressed('grab'),
      };
      tapped.clear();
      return input;
    },
  };
}
