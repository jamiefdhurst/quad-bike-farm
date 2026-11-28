import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.js';
import { fromPlan } from '../src/world/layoutNew.js';
import { createFields } from '../src/world/fields.js';
import { streamFor } from '../src/world/propStreams.js';
import { pointInPolygon } from '../src/world/polygons.js';
import { hedgeOakSpots, HEDGE_OAKS } from '../src/world/treeSpots.js';

// The farm's hedgerow oaks (#1217), stood along the new farm's hedges in place of the old farm's tree line, which stood across the farmstead.
const fields = createFields(LAYOUT);
const oaks = hedgeOakSpots(LAYOUT, fields, streamFor('buildTrees'));
const onLine = (h, x, z) => {
  const s = (x - h.x1) * h.dx + (z - h.z1) * h.dz;
  const across = Math.abs((x - h.x1) * -h.dz + (z - h.z1) * h.dx);
  return s >= 0 && s <= h.length && across < 0.5 ? s : null;
};

describe("the farm's hedgerow oaks (#1217)", () => {
  it('stands about 50 of them, each in one of the farm\'s hedges, on the same draws every time', () => {
    expect(oaks.length).toBeGreaterThan(35);
    expect(oaks.length).toBeLessThan(70);
    for (const o of oaks) expect(fields.hedges.some((h) => onLine(h, o.x, o.z) !== null), `(${o.x}, ${o.z})`).toBe(true);
    expect(hedgeOakSpots(LAYOUT, fields, streamFor('buildTrees'))).toEqual(oaks);
  });

  it('stands none in or by the farmstead: the yard, the stackyard and its Dutch barn, the orchard, the garden and the places held there', () => {
    const yard = fields.polygons.farmstead;
    for (const o of oaks) expect(pointInPolygon(yard, o.x, o.z, -HEDGE_OAKS.farmsteadClear), `(${o.x}, ${o.z})`).toBe(false);
    // Where the old farm's oaks stood: the Dutch barn, the stone track north, the drive's mouth, the sheep pens' and the machinery shed's places.
    for (const p of [[446, 270], [545, 267], [601, 348], [444, 437], [436, 417], [434, 385], [430, 351]]) {
      const [x, z] = fromPlan(p);
      expect(oaks.some((o) => Math.hypot(o.x - x, o.z - z) < 15), `plan (${p})`).toBe(false);
    }
  });

  it('keeps them out of the gateways and off the wood\'s, the pit\'s and the drive\'s hedges', () => {
    for (const o of oaks) {
      for (const h of fields.hedges) {
        const s = onLine(h, o.x, o.z);
        if (s === null) continue;
        expect(['wood', 'pit', 'drive'].some((b) => h.between?.includes(b)), `${h.between}`).toBe(false);
        for (const g of h.gaps) expect(Math.abs(s - g.at), `${h.between} gateway at ${g.at}`).toBeGreaterThanOrEqual(g.half + HEDGE_OAKS.gatewayClear);
      }
    }
  });
});
