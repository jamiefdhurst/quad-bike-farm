import { describe, it, expect } from 'vitest';
import { bounds, insideOf } from '../src/npc/facing.ts';

// A closed, crumpled ball of triangles about 10 cm across, flat xyz as facing.ts takes them.
function crumpledBall(rows = 24, cols = 32) {
  let seed = 7;
  const next = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const r = Array.from({ length: (rows + 1) * cols }, () => 0.1 * (0.8 + 0.4 * next()));
  const at = (i, j) => {
    const a = (Math.PI * i) / rows, b = (2 * Math.PI * (j % cols)) / cols;
    const k = i === 0 || i === rows ? 0.1 : r[i * cols + (j % cols)];
    return [k * Math.sin(a) * Math.cos(b), k * Math.cos(a), k * Math.sin(a) * Math.sin(b)];
  };
  const tris = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const [p, q, s, t] = [at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1)];
    tris.push(...p, ...s, ...q, ...q, ...s, ...t);
  }
  return { tris, next };
}

describe('which way a ray first meets a surface', () => {
  it('gives the same answer tried only on the triangles near the ray as on all of them, from inside and out (#2022)', () => {
    const { tris, next } = crumpledBall();
    const box = bounds(tris);
    let inside = 0, outside = 0;
    for (let n = 0; n < 4000; n++) {
      const o = [0, 1, 2].map(() => (next() - 0.5) * (n % 3 ? 0.2 : 0.4));
      const d = [0, 1, 2].map(() => next() - 0.5);
      if (n % 4 === 0) d[n % 3] = 0; // along an axis's plane
      const len = Math.hypot(...d);
      const dir = d.map((v) => v / len);
      const reach = [0.02, 0.12, 0.3][n % 3];
      const skip = n % 5 ? -1 : n % (tris.length / 9);
      const all = insideOf(o, dir, tris, skip, reach);
      expect(insideOf(o, dir, tris, skip, reach, box), `ray ${n}`).toBe(all);
      if (all) inside++;
      else outside++;
    }
    expect(inside).toBeGreaterThan(500);
    expect(outside).toBeGreaterThan(500);
  });
});
