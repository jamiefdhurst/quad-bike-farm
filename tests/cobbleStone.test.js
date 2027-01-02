import { describe, it, expect } from 'vitest';
import { COBBLE_SHAPES, cobbleGeometry } from '../src/world/kits/nature.ts';
import { seeded } from '../src/world/propStreams.ts';

// How the stone is laid on the river's cobbles (#1686): in one piece, so no triangle of it takes its corners from two places on the texture. Laid by the way each
// corner faced, the corners of one triangle came from different sides, whole tiles apart, and the texture showed as pleats with the same dot on each.

const LOW = -0.25; // how far down a cobble is bedded, of its own radius (riverProps.ts)

/** Each triangle of `geo` as how long its sides are on the stone and on the texture. */
function sides(geo) {
  const [p, uv, index] = [geo.getAttribute('position'), geo.getAttribute('uv'), geo.getIndex()];
  const out = [];
  for (let i = 0; i < index.count; i += 3) {
    const at = [0, 1, 2].map((k) => index.getX(i + k));
    for (const [a, b] of [[at[0], at[1]], [at[1], at[2]], [at[2], at[0]]]) {
      out.push({
        low: Math.min(p.getY(a), p.getY(b)),
        stone: Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b)),
        tile: Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b)),
      });
    }
  }
  return out;
}

describe.each(COBBLE_SHAPES.map((shape) => [shape[0], shape]))('the stone on a %s cobble', (_, shape) => {
  const geo = cobbleGeometry(seeded(7), shape);
  const seen = sides(geo).filter((s) => s.low > LOW);

  it('is never pleated: no triangle you see packs in more of the texture than twice another\'s share', () => {
    expect(seen.length).toBeGreaterThan(200);
    const most = Math.max(...seen.map((s) => s.tile / s.stone));
    expect(most).toBeLessThan(0.34 * 2.2);
  });

  it('shows no part of the texture twice on the side of it you see', () => {
    const [p, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')];
    const u = [];
    const v = [];
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { u.push(uv.getX(i)); v.push(uv.getY(i)); }
    expect(Math.max(...u) - Math.min(...u)).toBeLessThan(1.25); // from one flank over to the other, which are never both in sight
    expect(Math.max(...v) - Math.min(...v)).toBeLessThan(1);
  });
});
