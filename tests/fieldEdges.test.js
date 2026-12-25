import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { Track } from '../src/world/track.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { pointInPolygon } from '../src/world/polygons.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { hedgeOakSpots } from '../src/world/treeSpots.ts';
import { farmMapFeatures } from '../src/hud/farmMap.ts';
import { hedgeReach } from './helpers/hedgeModels.js';

// The map's field edges against the ground (#1448): what the map draws stands on the ground, the hedges have oaks along them, and a gateway where
// stock graze has a gate in it.
const fields = createFields(LAYOUT);
const features = farmMapFeatures(LAYOUT, fields, new Track(LAYOUT.trackPoints));
const things = farmPlacements(LAYOUT, { reach: hedgeReach() });
const BOUNDARY = ['hedge', 'hedgeLeaves', 'wall', 'fence', 'rail'];
const oaks = hedgeOakSpots(LAYOUT, fields, streamFor('buildTrees'));
const onLine = (h, x, z) => {
  const s = (x - h.x1) * h.dx + (z - h.z1) * h.dz;
  const across = Math.abs((x - h.x1) * -h.dz + (z - h.z1) * h.dx);
  return s >= 0 && s <= h.length && across < 0.5;
};
/** The fields where stock graze, as the issue names them: the grazing (pasture), the hill and Home Ground. */
const stock = (name) => fields.kinds[name] === 'pasture' || name === 'hill' || name === 'home';

describe("the map's field edges match the ground (#1448)", () => {
  it('builds a boundary under every edge the map draws', () => {
    const missing = [];
    for (const h of features.hedges) {
      const x = (h.x1 + h.x2) / 2;
      const z = (h.z1 + h.z2) / 2;
      const built = things.some((t) => BOUNDARY.includes(t.kind) && pointInPolygon(t.corners, x, z, -2.5));
      if (!built) missing.push(`(${x.toFixed(0)}, ${z.toFixed(0)})`);
    }
    expect(missing).toEqual([]);
  });

  it('stands at least two oaks in every hedge over 120 m that takes them, and three or more in each of Top Field\'s and Long Piece\'s', () => {
    // A hedge takes none along the wood, the pit or the drive (their own trees, or its gates) or the farmstead (its own clear ground), nor the two
    // the bridleway runs along inside, on its reserved ground (`RESERVED_PLAN`) its whole length.
    const bridleway = ['wet|home', 'wet|far'];
    const takes = (h) => !['wood', 'pit', 'drive', 'farmstead'].some((b) => h.between?.includes(b)) && !bridleway.includes(h.between?.join('|'));
    const runs = new Map();
    for (const h of fields.hedges.filter(takes)) {
      const key = h.between.join('|');
      const r = runs.get(key) ?? { length: 0, oaks: 0, between: h.between };
      r.length += h.length;
      r.oaks += oaks.filter((o) => onLine(h, o.x, o.z)).length;
      runs.set(key, r);
    }
    const short = [];
    for (const [key, r] of runs) {
      if (r.length <= 120) continue;
      const rode = r.between.includes('top') || r.between.includes('longpiece');
      if (r.oaks < (rode ? 3 : 2)) short.push(`${key}: ${r.oaks} in ${r.length.toFixed(0)} m`);
    }
    expect(short).toEqual([]);
  });

  it('hangs a gate in every gateway with stock on a side, in a boundary that stands', () => {
    const yardGates = LAYOUT.farmstead?.yard?.gates ?? [];
    const open = [];
    for (const w of fields.gateways) {
      if (!w.gap || !(stock(w.a) || stock(w.b))) continue;
      const line = fields.boundaries.find((b) => b.gaps.includes(w.gap));
      if (!line || !['hedge', 'rail', 'fence'].includes(line.kind)) continue; // a line with nothing on it (the ford) has no gate
      if (w.gap.shut && !w.gap.gate) continue; // the river's water gates
      const x = (w.pa.x + w.pb.x) / 2;
      const z = (w.pa.z + w.pb.z) / 2;
      if (yardGates.some((g) => Math.hypot(g.x - x, g.z - z) < 4)) continue; // the yard's own three, hung on its posts (#1419)
      if (!w.gap.gate) open.push(`${w.a}|${w.b} at (${x.toFixed(0)}, ${z.toFixed(0)})`);
    }
    expect(open).toEqual([]);
  });
});
