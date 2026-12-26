import { describe, it, expect } from 'vitest';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { villageShape, approachSignSpecs } from '../src/world/village.ts';
import { limitSignSpots, streetFurnitureThings } from '../src/world/villagePlaces.ts';
import { junctionSites, junctionFittings } from '../src/world/aRoadFittings.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { roadNetwork } from '../src/world/roads.ts';

// The speed limit and village signs where British roads have them (#1530). Jamie, riding the street: "The 30 signs ... should be before the village sign", "it
// should be 20 on both sides of the road facing east, with 30 facing west", "it should be on both sides, however this should go back to national speed limit",
// "There's a national speed limit sign on the other side of the A-road, for no reason". Each way in and out is driven here past the signs as they are placed.

const S = villageShape(LAYOUT);
const net = roadNetwork(LAYOUT);
const [ox, oz] = fromPlan([0, 0]);
const plan = (p) => ({ x: p.x - ox, z: p.z - oz });
const fittings = junctionFittings(junctionSites(net, LAYOUT.junctions));

/** Every sign a driver reads in and about the village, plan metres: where it is, where its front looks, what each face says and half its width. */
const signs = [
  ...limitSignSpots(S).map((s) => ({ ...plan(s.lamp ?? s), yaw: s.yaw, front: s.front, back: s.back, half: 0.375, name: 'limit', repeater: !!s.repeater })),
  ...approachSignSpecs(S.v).map((s) => ({ ...plan(s), yaw: s.yaw, front: s.village ? 'village' : s.front, back: s.village ? null : s.back, half: s.village ? 1.25 : 0.375, name: s.village ? 'village' : 'limit' })),
  ...fittings.filter((f) => f.site === 'village' && f.kind === 'nationalLimit').map((f) => ({ ...plan(f), yaw: f.yaw, front: 'national', back: null, half: 0.375, name: 'limit' })),
];

/** The street's middle at plan `x`: its own line, then the last of it on to the A-road. */
const streetZ = (x) => [...net.road('street').samples, ...net.road('streetEnd').samples].map(plan).reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).z;

/** Each way through, as a driver keeping left: `at(d)` is where they are `d` m along it, `way` the way they are heading. */
const WAYS = {
  'down the lane from the north': { way: [0, 1], length: 330, at: (d) => ({ x: 906.3, z: 370 + d }) },
  'up the lane from the south': { way: [0, -1], length: 180, at: (d) => ({ x: 903.7, z: 910 - d }) },
  'out of the village up the lane': { way: [0, -1], length: 330, at: (d) => ({ x: 903.7, z: 700 - d }) },
  'out of the village down the lane': { way: [0, 1], length: 180, at: (d) => ({ x: 906.3, z: 730 + d }) },
  'along the street from the lane to the A-road and over it': { way: [1, 0], length: 400, at: (d) => ({ x: 905 + d, z: streetZ(905 + d) - 1.15 }) },
  'along the street from the A-road to the lane': { way: [-1, 0], length: 386, at: (d) => ({ x: 1291 - d, z: streetZ(1291 - d) + 1.15 }) },
};

/** The signs within 9 m of a way whose face looks at its driver within 4 degrees, in the order they are come to: { d, side (1 their left), says, sign }. */
function met({ way: [wx, wz], length, at }) {
  const out = [];
  for (const sign of signs) {
    for (const [says, yaw] of [[sign.front, sign.yaw], [sign.back, sign.yaw + Math.PI]]) {
      if (says === null || says === undefined) continue;
      const start = at(0);
      const d = (sign.x - start.x) * wx + (sign.z - start.z) * wz;
      if (d < 0 || d > length) continue;
      const p = at(d);
      // The driver's heading there, over 10 m of the way: the street bends (#1537), and every other way is straight.
      const [a, b] = [at(d - 5), at(d + 5)];
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      if (-(Math.sin(yaw) * (b.x - a.x) + Math.cos(yaw) * (b.z - a.z)) / long < Math.cos((4 * Math.PI) / 180)) continue;
      const left = (sign.x - p.x) * wz - (sign.z - p.z) * wx;
      if (Math.abs(left) < 9) out.push({ d, side: Math.sign(left), says, sign, off: Math.abs(left) });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

/** What a driver meets as text, a pair (one each side, level with each other) as one: ['30 | 30', 'village on the left']. */
function told(way) {
  const list = met(way);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const [a, b] = [list[i], list[i + 1]];
    if (b && Math.abs(a.d - b.d) < 0.6 && a.side !== b.side) {
      out.push(`${a.says} | ${b.says}`);
      i++;
    } else out.push(`${a.says}${a.sign.repeater ? ' repeater' : ''} on the ${a.side > 0 ? 'left' : 'right'}`);
  }
  return out;
}

describe('the signs met on each way through Nether Thornby', () => {
  it.each([
    ['down the lane from the north', ['30 | 30', 'village on the left']],
    ['up the lane from the south', ['30 | 30', 'village on the left']],
    ['out of the village up the lane', ['national | national']],
    ['out of the village down the lane', ['national | national']],
    ['along the street from the lane to the A-road and over it', ['20 | 20', '20 repeater on the left', 'national | national']],
    ['along the street from the A-road to the lane', ['20 | 20', '20 repeater on the right', '30 | 30']],
  ])('%s: %j', (name, signsMet) => {
    expect(told(WAYS[name])).toEqual(signsMet);
  });

  it('has a village sign on the lane only, a few metres after each pair of 30s', () => {
    const names = signs.filter((s) => s.name === 'village');
    expect(names).toHaveLength(2);
    expect(streetFurnitureThings(S).filter((t) => /^the village's sign/.test(t.name))).toHaveLength(2); // and nothing else is stood as one
    for (const name of ['down the lane from the north', 'up the lane from the south']) {
      const [left, , sign] = met(WAYS[name]);
      expect(sign.d - left.d).toBeGreaterThan(3);
      expect(sign.d - left.d).toBeLessThan(10);
    }
  });

  it('starts the 20 just inside the street at the lane, and at the village boundary by the A-road', () => {
    const [atLane] = met(WAYS['along the street from the lane to the A-road and over it']);
    expect(atLane.d).toBeGreaterThan(8);
    expect(atLane.d).toBeLessThan(24); // just past the garage's way out, at x 928 (#1520)
    const [atARoad] = met(WAYS['along the street from the A-road to the lane']);
    expect(atARoad.sign.x).toBeCloseTo(1262, 0);
  });
});

/** Whether the line from `a` to `b` touches the convex `corners` ([x, z] each). */
function crosses(a, b, corners) {
  let [t0, t1] = [0, 1];
  const area = corners.reduce((sum, [x, z], i) => { const [nx, nz] = corners[(i + 1) % corners.length]; return sum + x * nz - nx * z; }, 0);
  for (let i = 0; i < corners.length; i++) {
    const [x0, z0] = corners[i];
    const [x1, z1] = corners[(i + 1) % corners.length];
    const inside = (p) => ((x1 - x0) * (p.z - z0) - (z1 - z0) * (p.x - x0)) * Math.sign(area);
    const [da, db] = [inside(a), inside(b)];
    if (da < 0 && db < 0) return false;
    if (da < 0) t0 = Math.max(t0, da / (da - db));
    else if (db < 0) t1 = Math.min(t1, da / (da - db));
  }
  return t0 <= t1;
}

describe('where the signs stand', () => {
  const placed = farmPlacements(LAYOUT).map((t) => ({ ...t, corners: t.corners.map(([x, z]) => [x - ox, z - oz]) }));
  const isSign = (t) => signs.some((s) => Math.hypot(s.x - (t.x - ox), s.z - (t.z - oz)) < 0.01);

  it('is on the verge: off every road, pavement, gateway, drive and the forecourt, and within a few metres of the tarmac', () => {
    const track = net.road('farmTrack');
    for (const s of signs.filter((q) => !q.repeater)) {
      const [x, z] = [s.x + ox, s.z + oz];
      const label = `${s.name} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`;
      for (const e of s.name === 'village' ? [-1.3, 0, 1.3] : [-0.1, 0.1]) expect(net.onCarriageway(x + e, z), label).toBeNull();
      if (s.x > 915) expect(S.roadAt(x, z).d, label).toBeGreaterThan(S.curb + 0.08); // clear of the pavement
      for (const r of [S.forecourt, S.carPark, ...S.footprints]) {
        expect(x > r.minX - 0.6 && x < r.maxX + 0.6 && z > r.minZ - 0.6 && z < r.maxZ + 0.6, label).toBe(false);
      }
      for (const p of track.samples) expect(Math.hypot(p.x - x, p.z - z), label).toBeGreaterThan(track.halfWidth + 2);
      const road = s.x > 915 ? { d: Math.abs(s.z - streetZ(s.x)), half: 2.3 } : { d: Math.abs(s.x - 905), half: 2.6 };
      expect(road.d - road.half, label).toBeGreaterThan(0.5);
      expect(road.d - road.half, label).toBeLessThan(4);
    }
  });

  it('shows each face to its driver from 40 m back, or from where they turn in, with nothing in the way: a hedge, a wall, a building, a post or another sign', () => {
    const others = placed.filter((t) => t.solid !== false && !isSign(t) && Math.abs(t.x - ox - 1090) < 230);
    const across = (s) => ({ x: Math.cos(s.yaw), z: -Math.sin(s.yaw) });
    for (const [name, way] of Object.entries(WAYS)) {
      for (const m of met(way).filter((q) => !q.sign.repeater)) {
        const u = across(m.sign);
        for (let back = Math.min(40, m.d); back >= 20 || (back === m.d && back > 0); back -= 5) {
          const eye = way.at(m.d - back);
          for (const e of [-0.85, 0, 0.85]) { // the face's middle and nearly out to each edge
            const half = m.sign.half === 1.25 ? 1 : m.sign.half; // (the board's own width, inside its posts)
            const to = { x: m.sign.x + u.x * e * half, z: m.sign.z + u.z * e * half };
            const what = `${name}: ${m.says} from ${back.toFixed(0)} m`;
            for (const t of others) if (crosses(eye, to, t.corners)) expect.fail(`${what} is behind ${t.name}`);
            for (const s of signs) {
              if (s === m.sign) continue;
              const v = across(s);
              const [w, d] = [s.half, 0.05];
              const corners = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [s.x + v.x * a - v.z * b, s.z + v.z * a + v.x * b]);
              if (crosses(eye, to, corners)) expect.fail(`${what} is behind the ${s.name} sign at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
            }
          }
        }
      }
    }
  });
});
