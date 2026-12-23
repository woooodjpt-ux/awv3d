import { describe, expect, it } from 'vitest';
import { BARS, CHORDS, HOME_BEAT, HOME_CHORDS, HOME_MELODY, LENGTH, MELODY, RATE, swing } from '../../src/audio/music.ts';

describe('曲の楽譜', () => {
  it('16小節がそろい、1周がちょうど割り切れる', () => {
    expect(CHORDS.length).toBe(BARS);
    expect(MELODY.length).toBe(BARS);
    expect(Number.isInteger(LENGTH * RATE)).toBe(true);
  });
  it('メロディーは小節をはみ出さず、重ならない', () => {
    for (const bar of MELODY) {
      let end = 0;
      for (const [beat, , len] of bar) {
        expect(beat).toBeGreaterThanOrEqual(end);
        end = beat + len;
      }
      expect(end).toBeLessThanOrEqual(4);
    }
  });
  it('小節の頭のメロディーは、和音の音か、その9度・6度の音', () => {
    MELODY.forEach((bar, i) => {
      const { bass, notes } = CHORDS[i]!;
      const inside = [...notes, bass, bass + 2, bass + 9].map((n) => n % 12);
      expect(inside, `${i + 1}小節目`).toContain(bar[0]![1] % 12);
    });
  });
  it('裏の拍だけが遅れる', () => {
    expect([0, 0.5, 1, 1.5].map(swing)).toEqual([0, 0.5 + 1 / 6, 1, 1.5 + 1 / 6]);
  });
  it('ホームの曲も30秒で割り切れ、3拍子におさまり、小節の頭が和音に合う', () => {
    expect(HOME_CHORDS.length * 3 * HOME_BEAT).toBe(LENGTH);
    expect(HOME_MELODY.length).toBe(HOME_CHORDS.length);
    HOME_MELODY.forEach((bar, i) => {
      let end = 0;
      for (const [beat, , len] of bar) {
        expect(beat).toBeGreaterThanOrEqual(end);
        end = beat + len;
      }
      expect(end).toBeLessThanOrEqual(3);
      const { bass, notes } = HOME_CHORDS[i]!;
      expect([...notes, bass, bass + 2].map((n) => n % 12), `${i + 1}小節目`).toContain(bar[0]![1] % 12);
    });
  });
});
