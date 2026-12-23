import { describe, it, expect, beforeAll, vi } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { farmPlacements, toPlan, PLACEMENT_SOURCES } from '../src/world/farmPlacement.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { hedgeReach } from './helpers/hedgeModels.js';
import { BUILDERS, builtColliders, inside } from './helpers/pitHillWood.js';

// The placement list holds what the pit's, the hill's, the wood's and the landmarks' builders stand (#1229): every collider each makes, a fixed box, a
// trunk or a cuboid in the physics world or the hut steps' hull, lies inside something the list has of that builder's, so a thing of theirs in a gateway,
// in water or across a track is found by the placement test and not by eye. A trunk counts only inside a tree, a landmark, a plant or a prop, and a
// hedge's box holds only a hedge's collider.

const things = farmPlacements(LAYOUT, { reach: hedgeReach() });

/** Which builder a listed thing is, by its name. */
const OWNS = {
  buildQuarry: (n) => /Old Pit|pit's (pond|plant|cabin|container|site cabin|excavator|lip|rim)|pit plant|in the pit\b|on a heap in the pit|fence (top|pit)\|/.test(n),
  buildHill: (n) => /on the hill$|shepherd's hut|flask rock|Brook Meadow|river|brook|paddock wall|Wet Meadow's pond|sheep field|hill climb/.test(n),
  buildWoods: (n) => /in the wood$|^the wood's |Fern Trail|woodpile/.test(n),
  buildFieldLandmarks: (n) => /^the (loneOak|oldGateposts|deadElm|far pond|castRoller|loneAsh|pollardOak)$|^a tree of the |old gateposts|^the cast roller$|^the (loneOak|pollardOak|loneAsh|deadElm)'s trunk$|^a (big oak|brook alder)'s trunk$|^an alder's trunk by the far pond$/.test(n),
};
const HEDGES = ['hedge', 'hedgeLeaves'];

/** Whether listed thing `t` may hold collider `k`: a trunk only in a tree, a landmark, a plant or a prop; a hedge only a hedge's own long box. */
const mayHold = (t, k) => (k.shape === 'trunk' ? ['tree', 'landmark', 'plant', 'prop', 'post'].includes(t.kind) : !HEDGES.includes(t.kind) || Math.max(k.hx, k.hz) >= 1);

/** The colliders `name` makes that lie inside nothing the list has of that builder's. */
export function unlisted(name, colliders = builtColliders(name)) {
  const own = things.filter((t) => OWNS[name](t.name));
  return colliders.filter((k) => !own.some((t) => mayHold(t, k) && k.corners.every((p) => inside(t.corners, p))));
}

describe("the placement list holds the pit's, the hill's, the wood's and the landmarks' fittings (#1229)", () => {
  beforeAll(() => vi.stubGlobal('document', { createElement: () => fakeCanvas() }));

  it.each(Object.keys(BUILDERS))('%s: every collider it makes is inside something listed of its', (name) => {
    const left = unlisted(name).map((k) => `${k.by}: ${k.shape} (${(k.r ?? k.hx ?? 0).toFixed(2)} by ${(k.r ?? k.hz ?? 0).toFixed(2)}) at plan (${toPlan(k.x, k.z)})`);
    expect(left, left.join('\n')).toEqual([]);
  });

  it.each(Object.keys(BUILDERS))('%s: is read whole, under `read` and under neither `partly` nor `notYet`', (name) => {
    expect(PLACEMENT_SOURCES.read, name).toContain(name);
    expect(Object.keys(PLACEMENT_SOURCES.partly), name).not.toContain(name);
    expect(Object.keys(PLACEMENT_SOURCES.notYet), name).not.toContain(name);
  });

  // One collider of each builder's moved 10 m either way: the excavator's bucket, the flask rock's seat, the woodpile's chopping block and the roller.
  const ONE = {
    buildQuarry: (k) => k.by === 'placeBoxes' && Math.abs(k.hx - 0.75) < 1e-9 && Math.abs(k.hz - 0.55) < 1e-9,
    buildHill: (k) => k.by === 'buildViewpoint' && k.shape === 'box',
    buildWoods: (k) => k.shape === 'box' && Math.abs(k.hx - 0.27) < 1e-9,
    buildFieldLandmarks: (k) => k.shape === 'box' && Math.abs(k.hx - 0.65) < 1e-9,
  };
  it.each(Object.keys(BUILDERS))('%s: finds one of its colliders moved 10 m out of what is listed', (name) => {
    const [k] = builtColliders(name).filter(ONE[name]);
    const moved = (dx, dz) => ({ ...k, x: k.x + dx, z: k.z + dz, corners: k.corners.map(([x, z]) => [x + dx, z + dz]) });
    expect(k, `${name}'s collider to move`).toBeDefined();
    expect(unlisted(name, [k])).toEqual([]);
    expect(unlisted(name, [moved(10, 0)])).toHaveLength(1);
    expect(unlisted(name, [moved(0, 10)])).toHaveLength(1);
  });
});
