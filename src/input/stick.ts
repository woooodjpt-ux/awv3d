import type { Input } from '../game/sim.ts';

const RADIUS = 55;

/** 画面の左半分を押した場所にスティックを出す。矢印キーでも動く（パソコン用） */
export function createStick(): { read(): Input; reset(): void } {
  const base = document.getElementById('stick')!;
  const knob = document.getElementById('knob')!;
  const hint = document.getElementById('hint')!;
  let id: number | null = null;
  let ox = 0;
  let oy = 0;
  let value: Input = { steer: 0, lean: 0 };
  const keys = new Set<string>();

  const reset = () => {
    id = null;
    keys.clear();
    value = { steer: 0, lean: 0 };
    base.style.display = 'none';
  };

  window.addEventListener('pointerdown', (e) => {
    if (id !== null || e.clientX > window.innerWidth / 2) return;
    id = e.pointerId;
    ox = e.clientX;
    oy = e.clientY;
    base.style.display = 'block';
    base.style.left = `${ox}px`;
    base.style.top = `${oy}px`;
    knob.style.transform = '';
    hint.style.opacity = '0';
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
    value = { steer: dx / RADIUS, lean: -dy / RADIUS };
  });
  const up = (e: PointerEvent) => {
    if (e.pointerId === id) reset();
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', reset);
  window.addEventListener('keydown', (e) => keys.add(e.key));
  window.addEventListener('keyup', (e) => keys.delete(e.key));

  return {
    reset,
    read() {
      if (id !== null || keys.size === 0) return value;
      const axis = (plus: string, minus: string) => Number(keys.has(plus)) - Number(keys.has(minus));
      return { steer: axis('ArrowRight', 'ArrowLeft'), lean: axis('ArrowUp', 'ArrowDown') };
    },
  };
}
