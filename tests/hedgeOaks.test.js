import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { fromPlan } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { pointInPolygon } from '../src/world/polygons.ts';
import { hedgeOakSpots, HEDGE_OAKS, OAK_LEAN } from '../src/world/treeSpots.ts';
import { matrixAt } from '../src/world/tiledInstances.ts';
import * as THREE from 'three';

// The farm's hedgerow oaks (#1217), stood along the new farm's hedges in place of the old farm's tree line, which stood across the farmstead.
const fields = createFields(LAYOUT);
const oaks = hedgeOakSpots(LAYOUT, fields, streamFor('buildTrees'));
const onLine = (h, x, z) => {
  const s = (x - h.x1) * h.dx + (z - h.z1) * h.dz;
  const across = Math.abs((x - h.x1) * -h.dz + (z - h.z1) * h.dx);
  return s >= 0 && s <= h.length && across < 0.5 ? s : null;
};

describe("the farm's hedgerow oaks (#1217)", () => {
  // About 80 since #1448 stood one every 25 to 55 m (Jamie, 25 December 2026: "Yes, but new issues in milestone 1", agreeing 60 to 110).
  it('stands about 80 of them, each in one of the farm\'s hedges, on the same draws every time', () => {
    expect(oaks.length).toBeGreaterThan(60);
    expect(oaks.length).toBeLessThan(110);
    for (const o of oaks) expect(fields.hedges.some((h) => onLine(h, o.x, o.z) !== null), `(${o.x}, ${o.z})`).toBe(true);
    expect(hedgeOakSpots(LAYOUT, fields, streamFor('buildTrees'))).toEqual(oaks);
  });

  // An oak's trunk stood out in front of Top Field's hedge (#1448): it was drawn up to 0.3 m off the line, and the model's trunk leans off its origin.
  it("stands each oak's trunk, where the model draws it, within 0.3 m of its hedge's line", () => {
    for (const o of oaks) {
      const [lx, lz] = OAK_LEAN[o.v];
      const t = new THREE.Vector3(lx, 0, lz).applyMatrix4(matrixAt(o.ox, 0, o.oz, o.yaw, o.s));
      const off = Math.min(...fields.hedges.map((h) => {
        const s = (t.x - h.x1) * h.dx + (t.z - h.z1) * h.dz;
        return s < 0 || s > h.length ? Infinity : Math.abs((t.x - h.x1) * -h.dz + (t.z - h.z1) * h.dx);
      }));
      expect(off, `(${o.x}, ${o.z})`).toBeLessThan(0.3);
    }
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
