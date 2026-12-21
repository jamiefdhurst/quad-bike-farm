import { describe, it, expect } from 'vitest';
import { LINEUP, lineupLayout } from '../src/debug/kitLineup.ts';

// The kit line-up's rows (#1895, `scene kits`): where each piece stands, worked out from the pieces' footprints alone.

const item = (w, d = 1) => ({ w, d, small: false });

describe('the kit line-up (#1895)', () => {
  it('starts each kit on a row of its own, behind the last, its pieces left to right after its board', () => {
    const { spots, rows } = lineupLayout([[item(1), item(2)], [item(1)]]);
    expect(spots[0].map((s) => s.x)).toEqual([LINEUP.board + 0.5, LINEUP.board + 1 + LINEUP.gap + 1]);
    expect(rows[1]).toEqual({ x: 0, z: 1 + LINEUP.rowGap });
    expect(spots[1][0].z).toBe(rows[1].z + 0.5);
  });

  it('carries a long kit on in a row behind rather than past the row\'s width, and leaves no two pieces overlapping', () => {
    const kit = Array.from({ length: 30 }, () => item(3, 2));
    const { spots } = lineupLayout([kit]);
    expect(Math.max(...spots[0].map((s) => s.x + 1.5))).toBeLessThanOrEqual(LINEUP.rowWidth);
    expect(new Set(spots[0].map((s) => s.z)).size).toBeGreaterThan(1);
    for (let i = 0; i < kit.length; i++) for (let j = i + 1; j < kit.length; j++) {
      const a = spots[0][i];
      const b = spots[0][j];
      expect(Math.abs(a.x - b.x) >= 3 || Math.abs(a.z - b.z) >= 2, `pieces ${i} and ${j} overlap`).toBe(true);
    }
  });

  it('puts a piece wider than a row on a row by itself', () => {
    const { spots } = lineupLayout([[item(1), item(LINEUP.rowWidth + 5), item(1)]]);
    expect(new Set(spots[0].map((s) => s.z)).size).toBe(3);
  });

  it('starts a column to the right once one is as deep as it may be, the next kit at its front', () => {
    const kits = Array.from({ length: 40 }, () => [item(2, 3)]);
    const { spots, rows } = lineupLayout(kits);
    expect(Math.max(...spots.flat().map((s) => s.z))).toBeLessThan(LINEUP.depth + 10);
    const second = rows.findIndex((r) => r.x > 0);
    expect(second).toBeGreaterThan(0);
    expect(rows[second]).toEqual({ x: LINEUP.rowWidth + LINEUP.columnGap, z: 0 });
    expect(spots[second][0].x).toBeGreaterThan(LINEUP.rowWidth);
  });
});
