import { describe, it, expect, beforeAll, vi } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { farmPlacements, toPlan } from '../src/world/farmPlacement.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { hedgeReach } from './helpers/hedgeModels.js';
import { BUILDERS, builtColliders } from './helpers/laneVillageMoor.js';

// The placement list holds what the lanes', the village's and the Moor's builders stand (#1228): every collider each makes, a fixed box or a trunk in
// the physics world, lies inside something the list has of that builder's, so a thing of theirs in a gateway, in water or across a track is found by the
// placement test and not by eye. A trunk counts only inside a tree, a landmark or a prop, and a hedge's box holds only a hedge's collider, so a sign
// post or a tree standing in a hedge's line is not taken as listed by the hedge.

const things = farmPlacements(LAYOUT, { reach: hedgeReach() });

/** Which builder a listed thing is, by its name. */
const OWNS = {
  buildBackLaneProps: (n) => n.startsWith("Back Lane's"),
  buildARoadProps: (n) => n.startsWith("the A-road's") || / junction's /.test(n),
  buildMoorProps: (n) => n.startsWith("the Moor's") || n === 'the ridge wall',
  buildLaneFittings: (n) => n.startsWith("the lane's") || n === 'a grit bin by the lane' || n === 'the postbox' || n === 'the bin stand',
  buildVillage: (n) => n.startsWith('a village') || n.startsWith('the village') || n.includes("'s garden hedge") || n.startsWith('the small farm'),
};
const HEDGES = ['hedge', 'hedgeLeaves'];

/** Whether (x, z) is inside the convex polygon `poly`, or within `tol` m of it. */
export function inside(poly, [x, z], tol = 0.02) {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % poly.length];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const d = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / len; // signed distance from the edge's line
    if (Math.abs(d) <= tol) continue;
    const s = Math.sign(d);
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

/** Whether listed thing `t` may hold collider `k`: a trunk only in a tree, a landmark or a prop; a hedge only a hedge's own long box. */
const mayHold = (t, k) => (k.shape === 'trunk' ? ['tree', 'landmark', 'prop'].includes(t.kind) : !HEDGES.includes(t.kind) || Math.max(k.hx, k.hz) >= 1);

/** The colliders `name` makes that lie inside nothing the list has of that builder's. */
export function unlisted(name, colliders = builtColliders(name)) {
  const own = things.filter((t) => OWNS[name](t.name));
  return colliders.filter((k) => !own.some((t) => mayHold(t, k) && k.corners.every((p) => inside(t.corners, p))));
}

describe("the placement list holds the lanes', the village's and the Moor's fittings (#1228)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each(Object.keys(BUILDERS))('%s: every collider it makes is inside something listed of its', (name) => {
    const left = unlisted(name).map((k) => `${k.shape} (${(k.r ?? k.hx).toFixed(2)} by ${(k.r ?? k.hz).toFixed(2)}) at plan (${toPlan(k.x, k.z)})`);
    expect(left, left.join('\n')).toEqual([]);
  });

  it('finds a collider moved 10 m out of what is listed, and one moved 10 m into the hedge beside it', () => {
    const [sign] = builtColliders('buildBackLaneProps').filter((k) => k.shape === 'box' && k.hx === 0.07);
    const moved = (k, dx, dz) => ({ ...k, x: k.x + dx, z: k.z + dz, corners: k.corners.map(([x, z]) => [x + dx, z + dz]) });
    expect(unlisted('buildBackLaneProps', [sign])).toEqual([]);
    expect(unlisted('buildBackLaneProps', [moved(sign, 10, 0)])).toHaveLength(1);
    expect(unlisted('buildBackLaneProps', [moved(sign, 0, 10)])).toHaveLength(1);
  });
});
