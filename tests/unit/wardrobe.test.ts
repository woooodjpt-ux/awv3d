import { describe, expect, it } from 'vitest';
import { readLook, SLOTS, WARDROBE } from '../../src/game/wardrobe.ts';

describe('着せ替え', () => {
  it('保存がない、壊れている、知らない服のときは、最初の服になる', () => {
    const first = { jacket: 'orange', pants: 'olive', helmet: 'black', board: 'sunset' };
    for (const raw of [null, '', '{', 'null', '3', '{"jacket":"nothing"}']) expect(readLook(raw)).toEqual(first);
    expect(readLook('{"jacket":"santa","board":"ice"}')).toEqual({ ...first, jacket: 'santa', board: 'ice' });
  });
  it('番号の重なりがない', () => {
    for (const { slot } of SLOTS) {
      const ids = WARDROBE[slot].map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
