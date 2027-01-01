import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { paintConcrete, paintSlabWear } from '../src/world/kits/concretePaint.ts';
import { slabTileAt } from '../src/world/neighbourFarmProps.ts';
import { createRandom } from '../src/core/random.ts';
import { concreteTexture } from '../src/world/kits/concrete.ts';
import { gatePostPieces } from '../src/world/kits/gates.ts';
import { addConcreteBlock } from '../src/world/entranceKit.ts';
import { readSource } from '../tools/sourceFiles.mjs';

// No canvas in node, so a recording context stands in: the drawing is the list of calls with their arguments (and the fill and stroke styles set), which two
// draws agree on only if they would paint the same pixels.
function recorder() {
  const log = [];
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (...a) => (log.push(`${String(k)}(${a.map((v) => (typeof v === 'number' ? v.toFixed(4) : v)).join(',')})`), undefined)),
    set: (t, k, v) => ((t[k] = v), log.push(`${String(k)}=${v}`), true),
  });
  return { ctx, log };
}
const draw = (seed, metres = 16) => {
  const { ctx, log } = recorder();
  paintConcrete(ctx, 1024, metres, createRandom(seed));
  return log.join('|');
};

describe('the concrete texture (#912)', () => {
  it('draws the same with the same seed and differently with another', () => {
    expect(draw(5)).toBe(draw(5));
    expect(draw(5)).not.toBe(draw(6));
  });
  it('leaves a 4 m tile (it repeats every few metres) without the one-off marks, and a 16 m one with them', () => {
    const calls = (m) => { const { ctx, log } = recorder(); paintConcrete(ctx, 1024, m, createRandom(5)); return log.filter((l) => l.startsWith('rotate(')).length; };
    expect(calls(4)).toBe(0); // the tread blocks are the only rotated draws
    expect(calls(16)).toBeGreaterThan(0);
    expect(draw(5, 4)).not.toMatch(/rgba\(34,48,30|rgba\(20,30,18/); // no slime on a tile: it is the slab's low corner's, painted once
    expect(draw(5, 16)).not.toMatch(/rgba\(34,48,30|rgba\(20,30,18/);
  });
  it('paints the slime and damp once, at the corner it is told', () => {
    const { ctx, log } = recorder();
    paintSlabWear(ctx, 14, 40, 30, [[2, 10], [20, 12], [35, 9]], createRandom(1), [7.5, 27.8]);
    expect(log.join('|')).toMatch(/rgba\(34,48,30/);
  });
  it('is drawn for a 4 m tile as well as a 16 m one', () => {
    expect(draw(5, 4).length).toBeGreaterThan(1000);
    expect(draw(5, 4)).not.toBe(draw(5, 16));
  });
  it('calls no ellipse or arc: its stains are ragged paths', () => {
    expect(draw(5)).not.toMatch(/ellipse|arc\(/);
    for (const f of ['src/world/kits/concretePaint.ts']) expect(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')).not.toMatch(/\.(ellipse|arc)\(|createRadialGradient/);
    const props = readSource('src/world/kits/concrete.ts');
    const fn = props.slice(props.indexOf('function slab('), props.indexOf('function poured('));
    expect(fn).not.toMatch(/ellipse|arc\(/);
  });
  it('paints the polished path and the rough rim deterministically', () => {
    const wear = (seed) => {
      const { ctx, log } = recorder();
      paintSlabWear(ctx, 14, 40, 30, [[2, 10], [20, 12], [35, 9]], createRandom(seed));
      return log.join('|');
    };
    expect(wear(1)).toBe(wear(1));
    expect(wear(1)).not.toBe(wear(2));
    expect(wear(1)).not.toMatch(/ellipse|arc\(/);
  });
  it('deals the slab\'s 16 m cells so that no neighbour, across or down, shares a tile', () => {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      expect(slabTileAt(i, j)).not.toBe(slabTileAt(i + 1, j));
      expect(slabTileAt(i, j)).not.toBe(slabTileAt(i, j + 1));
    }
  });
});

describe('the damp on a precast post (#1570)', () => {
  /** The algae as painted: each patch's place and strength, and how many random numbers the whole texture took. */
  const algae = () => {
    const spots = [];
    let style = '';
    const ctx = new Proxy({}, {
      get: (_, k) => (k === 'fillRect' ? (x, y) => { const m = /^rgba\(70,92,56,([\d.]+)\)$/.exec(style); if (m) spots.push({ x, y, a: Number(m[1]) }); }
        : k === 'createLinearGradient' ? () => ({ addColorStop: () => {} }) : () => {}),
      set: (_, k, v) => (k === 'fillStyle' && (style = v), true),
    });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    let drawn = 0;
    const random = createRandom(5);
    concreteTexture(() => (drawn++, random()), 'precast');
    vi.unstubAllGlobals();
    return { spots, drawn };
  };

  it('is strongest at the foot and fades out up the post, in patches and not at a line', () => {
    const { spots } = algae();
    const mean = (lo, hi) => { const l = spots.filter((s) => s.y >= lo && s.y < hi); return l.reduce((t, s) => t + s.a, 0) / Math.max(1, l.length); };
    const rows = [[120, 128], [112, 120], [104, 112], [96, 104]].map(([lo, hi]) => mean(lo, hi));
    for (let i = 1; i < rows.length; i++) expect(rows[i]).toBeLessThan(rows[i - 1]);
    expect(Math.min(...spots.map((s) => s.y))).toBeGreaterThan(64);
    for (const x of [0, 40, 90]) expect(spots.filter((s) => s.x === x).at(-1).a, `the top of the damp at ${x}`).toBeLessThan(0.06); // gone before it stops
    expect(new Set(spots.filter((s) => s.y === 126).map((s) => s.a)).size).toBeGreaterThan(10);
  });

  it('takes as many random numbers as it did, so what is dealt after it is where it was', () => {
    expect(algae().drawn).toBe(700 * 6 + 9 * 3 + 6 * 2);
  });

  it('sits at the ground on the post, not at knee height', () => {
    const shaft = gatePostPieces('precast', { w: 0.3, h: 1.8, sink: 0.45 })[0].geo;
    const [p, uv] = [shaft.getAttribute('position'), shaft.getAttribute('uv')];
    for (let i = 0; i < p.count; i++) expect(uv.getY(i)).toBeCloseTo(p.getY(i) / 1.8, 5);
  });

  it('runs along the bottom edge of a concrete block, not up one end of it', () => {
    const added = [];
    addConcreteBlock({ add: (_, geo) => added.push(geo) }, { concrete: 'concrete', chain: 'chain' }, 0, 0, 0, 0);
    const [p, n, uv] = ['position', 'normal', 'uv'].map((k) => added[0].getAttribute(k));
    let sides = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) < 0.1) { sides++; expect(uv.getY(i)).toBeCloseTo((p.getY(i) + 0.04) / 1.6, 5); }
    expect(sides).toBeGreaterThan(0);
  });
});
