import { describe, expect, it } from 'vitest';
import { rankOf, sortEntries } from '../../src/net/ranking.ts';

describe('ランキング', () => {
  it('点の高い順に並べ、こわれた記録は捨てる', () => {
    const list = sortEntries({
      a: { name: 'A', score: 100 },
      b: { name: '  とても長い名前の人が来た ', score: 900.7 },
      c: { name: 5, score: 10 },
      d: { name: 'D', score: 'x' },
      e: null,
      f: { name: 'F', score: -3 },
    });
    expect(list.map((e) => [e.id, e.score])).toEqual([['b', 900], ['a', 100]]);
    expect([...list[0]!.name].length).toBeLessThanOrEqual(10);
    expect(sortEntries(null)).toEqual([]);
    expect(sortEntries({ error: 'x' })).toEqual([]);
  });
  it('同じ点は同じ順位になる', () => {
    const list = sortEntries({ a: { name: 'A', score: 300 }, b: { name: 'B', score: 200 }, c: { name: 'C', score: 200 }, d: { name: 'D', score: 100 } });
    expect(list.map((e) => rankOf(list, e.score))).toEqual([1, 2, 2, 4]);
  });
});
