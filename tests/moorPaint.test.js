import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { paintMoor, MOOR_INKS } from '../src/world/moorPaint.ts';
import { STAND_TOLD } from '../src/world/moorCover.ts';
import { paintContext } from '../src/world/groundTexture.ts';
import { createMoor } from '../src/world/moor.ts';

// The Moor's ground paint (#2206): its stands of heather, grass and bracken were hard squares, 6 m on the coarse paint. Each colour still falls where it fell, and runs into the next.

/** A canvas that keeps its fills and the pictures laid on it as numbers, a pixel a metre or finer: enough to read back the ground the moor's painter lays first. */
function inkCanvas() {
  const cv = { width: 0, height: 0, px: null };
  const ready = () => (cv.px ??= new Float32Array(cv.width * cv.height * 4)); // straight colour 0 to 255 and how much shows 0 to 1
  const lay = (x, y, [r, g, b], a) => {
    if (x < 0 || y < 0 || x >= cv.width || y >= cv.height || a <= 0) return;
    const p = ready();
    const o = (y * cv.width + x) * 4;
    const under = p[o + 3];
    const over = a + under * (1 - a);
    [r, g, b].forEach((v, k) => { p[o + k] = (v * a + p[o + k] * under * (1 - a)) / over; });
    p[o + 3] = over;
  };
  const ctx = {
    fillStyle: '', imageSmoothingEnabled: true,
    fillRect(x, y, w, h) {
      const [r, g, b, a = 1] = ctx.fillStyle.match(/[\d.]+/g).map(Number);
      for (let j = Math.floor(y + 0.5); j < y + h - 0.5; j++) for (let i = Math.floor(x + 0.5); i < x + w - 0.5; i++) lay(i, j, [r, g, b], a);
    },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(img) { cv.px = Float32Array.from(img.data, (v, i) => (i % 4 === 3 ? v / 255 : v)); },
    // Smoothed, as a canvas does it: each pixel from the four texels round its middle, by how much each shows.
    drawImage(from, dx, dy, dw, dh) {
      for (let y = Math.max(0, Math.floor(dy)); y < Math.min(cv.height, dy + dh); y++) {
        for (let x = Math.max(0, Math.floor(dx)); x < Math.min(cv.width, dx + dw); x++) {
          const u = ((x + 0.5 - dx) / dw) * from.width - 0.5;
          const v = ((y + 0.5 - dy) / dh) * from.height - 0.5;
          const sum = [0, 0, 0, 0];
          for (const [i, wi] of [[Math.floor(u), 1 - (u - Math.floor(u))], [Math.floor(u) + 1, u - Math.floor(u)]]) {
            for (const [j, wj] of [[Math.floor(v), 1 - (v - Math.floor(v))], [Math.floor(v) + 1, v - Math.floor(v)]]) {
              const o = (Math.min(from.height - 1, Math.max(0, j)) * from.width + Math.min(from.width - 1, Math.max(0, i))) * 4;
              const a = from.px[o + 3] * wi * wj;
              for (let k = 0; k < 3; k++) sum[k] += from.px[o + k] * a;
              sum[3] += a;
            }
          }
          if (sum[3] > 0) lay(x, y, sum.slice(0, 3).map((q) => q / sum[3]), sum[3]);
        }
      }
    },
  };
  const other = new Proxy(ctx, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) });
  return Object.assign(cv, { getContext: () => other, at: (x, y) => [...ready().slice((y * cv.width + x) * 4, (y * cv.width + x) * 4 + 4)] });
}

/** The ground alone (the flushes, the tracks and the rest are shapes this canvas doesn't keep) over a window, `s` pixels to a metre. */
function painted(win, s) {
  const cv = inkCanvas();
  cv.width = (win.maxX - win.minX) * s;
  cv.height = (win.maxZ - win.minZ) * s;
  for (const _ of paintMoor(paintContext(cv.getContext('2d'), win, s), LAYOUT));
  return cv;
}

const moor = createMoor(LAYOUT.moor);
const B = LAYOUT.moor.bounds;

/** Two cells of `cell` m side by side well out on the common, one all heather and the other none, with no bracken by either: [the first's west edge, its z]. */
function standEdge(cell) {
  for (let z = Math.ceil((B.minZ + 60) / cell) * cell; z < B.maxZ - 60; z += cell) {
    for (let x = Math.ceil((B.minX + 60) / cell) * cell; x < B.minX + 320; x += cell) {
      const at = (i) => [x + (i + 0.5) * cell, z + cell / 2];
      const [a, b] = [moor.heatherAt(...at(0)), moor.heatherAt(...at(1))];
      if (Math.abs(a - b) > 0.5 && [-1, 0, 1, 2].every((i) => moor.brackenAt(...at(i)) < 0.05)) return [x, z];
    }
  }
  throw new Error('no edge of a stand');
}

const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

describe('the Moor\'s ground paint (#2206)', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: () => inkCanvas() }));

  it('runs a stand into the grass beside it on the coarse paint, with no step from one pixel to the next', () => {
    const [x, z] = standEdge(6);
    const s = 1;
    const cv = painted({ minX: x - 12, maxX: x + 24, minZ: z - 12, maxZ: z + 18 }, s);
    const row = Array.from({ length: 12 }, (_, i) => cv.at(12 + i, 15)); // from the first cell's near edge to the second's far one
    const whole = apart(row[2], row[9]);
    expect(whole).toBeGreaterThan(12);
    const steps = row.slice(1).map((p, i) => apart(p, row[i]));
    expect(Math.max(...steps)).toBeLessThan(whole * 0.4);
    const between = row.filter((p) => apart(p, row[2]) > whole * 0.15 && apart(p, row[9]) > whole * 0.15);
    expect(between.length).toBeGreaterThanOrEqual(3);
  });

  it('keeps each colour where it fell: heather brown on the stands and grass between, by the same heatherAt the plants read', () => {
    const win = { minX: B.minX + 20, maxX: B.minX + 320, minZ: B.minZ + 100, maxZ: B.minZ + 760 };
    const cv = painted(win, 1);
    const green = { stand: [], grass: [] };
    for (let z = win.minZ + 3; z < win.maxZ; z += 6) {
      for (let x = win.minX + 3; x < win.maxX; x += 6) {
        const near = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].map(([i, j]) => moor.heatherAt(x + i, z + j));
        if (moor.brackenAt(x, z) > 0.05) continue;
        const [r, g] = cv.at(Math.floor(x - win.minX), Math.floor(z - win.minZ));
        if (Math.min(...near) > 0.7) green.stand.push(g / r);
        if (Math.max(...near) < 0.25) green.grass.push(g / r);
      }
    }
    expect(green.stand.length).toBeGreaterThan(5);
    expect(green.grass.length).toBeGreaterThan(5);
    expect(Math.max(...green.stand)).toBeLessThan(Math.min(...green.grass));
  });

  it.each([['coarse', 1, 48], ['fine', 4, 16]])('meets itself from tile to tile with no seam (%s)', (_name, s, size) => {
    const [x0, z0] = [B.minX + 130, B.minZ + 200];
    const one = painted({ minX: x0, maxX: x0 + size * 2, minZ: z0, maxZ: z0 + size }, s);
    const right = painted({ minX: x0 + size, maxX: x0 + size * 2, minZ: z0, maxZ: z0 + size }, s);
    for (let j = 0; j < size * s; j += 3) {
      for (const i of [0, 1, 2, 9]) {
        const [a, b] = [one.at(size * s + i, j), right.at(i, j)];
        a.forEach((v, k) => expect(Math.abs(v - b[k])).toBeLessThan(1.5));
      }
    }
  });
});

describe('the heather\'s paint is told from the rest (#2210)', () => {
  const light = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4;
  const step = ([a, b], x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const told = (ink) => { const [r, g, b] = ink.map(light); return step(STAND_TOLD.red, r / g) * step(STAND_TOLD.blue, b / g); };
  it('takes both the stands\' colours for heather, and hardly any of the grass, the litter or the moss', () => {
    for (const ink of MOOR_INKS.heather) expect(told(ink)).toBeGreaterThan(0.95);
    for (const ink of MOOR_INKS.others) expect(told(ink)).toBeLessThan(0.1);
  });
});
