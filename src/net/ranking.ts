import { STAGES, type Stage } from '../game/stages.ts';
import { cleanName, loadBest, loadId, loadName, loadSent, saveSent } from '../game/storage.ts';

// みんなの点を1か所に集める「共有ノート」（Firebase の Realtime Database）。
// 住所が空のあいだは、送りも読みもしない
const URL_BASE = (import.meta.env.VITE_RANKING_URL ?? '').replace(/\/+$/, '');
export const ready = URL_BASE !== '';
export const SHOWN = 50;
export interface Entry { id: string; name: string; score: number }

async function call(path: string, init?: RequestInit): Promise<unknown> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    const res = await fetch(`${URL_BASE}/${path}`, { ...init, signal: stop.signal });
    if (!res.ok) throw new Error(`ranking ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** 読んだ中身を確かめて、点の高い順に並べる */
export function sortEntries(raw: unknown): Entry[] {
  if (!raw || typeof raw !== 'object') return [];
  return Object.entries(raw)
    .flatMap(([id, v]) => {
      const { name, score } = (v ?? {}) as { name?: unknown; score?: unknown };
      return typeof name === 'string' && typeof score === 'number' && Number.isFinite(score) && score > 0 ? [{ id, name: cleanName(name) || '名無し', score: Math.floor(score) }] : [];
    })
    .sort((a, b) => b.score - a.score);
}

/** 同じ点は同じ順位 */
export const rankOf = (list: Entry[], score: number) => 1 + list.filter((e) => e.score > score).length;

let sending: Promise<void> | null = null;
/** どのステージでも、自己ベストか名前が変わっていたら送る。つながらなければ、次の機会にまた送る */
export function sendBest(): Promise<void> {
  return (sending ??= (async () => {
    try {
      for (;;) {
        const name = loadName();
        const markOf = (s: Stage) => `${loadBest(s)}|${name}`;
        const to = STAGES.find((s) => loadBest(s) && loadSent(s) !== markOf(s));
        if (!ready || name === null || !to) return;
        const mark = markOf(to);
        await call(`${to.board}/${loadId()}.json`, { method: 'PUT', body: JSON.stringify({ name, score: loadBest(to) }) });
        saveSent(to, mark);
      }
    } catch {
      /* つながらなくても、ゲームは続けられる */
    }
  })().finally(() => {
    sending = null; // 送るものがなくてすぐ終わったときも、必ず消えるように外側で消す
  }));
}

export async function loadRanking(of: Stage): Promise<Entry[]> {
  await sendBest();
  return sortEntries(await call(`${of.board}.json?orderBy=${encodeURIComponent('"score"')}&limitToLast=${SHOWN}`));
}
