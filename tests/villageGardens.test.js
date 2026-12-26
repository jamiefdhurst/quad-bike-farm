import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { fromPlan, VILLAGE_PLAN } from '../src/world/layout.ts';
import { villageShape, gardenHedges, hedgeCorners, houseToWorld } from '../src/world/village.ts';
import { frontGardenPosts, VILLAGE_SOLID } from '../src/world/villagePlaces.ts';
import { neighbourLandShape } from '../src/world/neighbourLand.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';

// The lane houses' and the small farm's garden hedges keep inside their plots (#1084): none crosses the farm yard's wall or the neighbour's z 560 hedge.

const v = villageShape(LAYOUT);
const houses = v.laneBuildings.filter((b) => b.kind !== 'barn');
const [, z560] = fromPlan([0, 560]);
const toPlanZ = (z) => z - fromPlan([0, 0])[1];
const bounds = (corners) => ({
  minX: Math.min(...corners.map((c) => c[0])), maxX: Math.max(...corners.map((c) => c[0])),
  minZ: Math.min(...corners.map((c) => c[1])), maxZ: Math.max(...corners.map((c) => c[1])),
});
const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const pieces = houses.flatMap((b) => gardenHedges(b, v.gardenDepth(b)).map((p) => ({ b, p, r: bounds(hedgeCorners(b, p)) })));

describe('the lane houses\' and farmhouse\'s garden hedges (#1084)', () => {
  it('finds the three lane houses and the farmhouse, each lane house with a front hedge either side of its gate', () => {
    expect(houses.map((b) => b.id).sort()).toEqual(['fh', 'l1', 'l2', 'l3']);
    for (const id of ['l1', 'l2', 'l3']) expect(pieces.filter((q) => q.b.id === id && q.p.part === 'front').length, id).toBe(2);
  });

  it('has no hedge piece crossing any of the small farm\'s yard walls', () => {
    const yard = LAYOUT.village.approach.farm.yard;
    const half = LAYOUT.village.approach.farm.wall / 2;
    const walls = [
      { minX: yard.minX - half, maxX: yard.maxX + half, minZ: yard.minZ - half, maxZ: yard.minZ + half },
      { minX: yard.minX - half, maxX: yard.maxX + half, minZ: yard.maxZ - half, maxZ: yard.maxZ + half },
      { minX: yard.minX - half, maxX: yard.minX + half, minZ: yard.minZ - half, maxZ: yard.maxZ + half },
      { minX: yard.maxX - half, maxX: yard.maxX + half, minZ: yard.minZ - half, maxZ: yard.maxZ + half },
    ];
    for (const { b, p, r } of pieces) for (const w of walls) expect(overlaps(r, w), `${b.id}'s ${p.part} hedge`).toBe(false);
    // The farmhouse's garden is the yard: it has no hedges of its own behind it.
    expect(pieces.filter((q) => q.b.id === 'fh')).toEqual([]);
  });

  it('has no hedge piece crossing the neighbour\'s z 560 hedge, nor running past it', () => {
    const line = { minX: fromPlan([912, 0])[0], maxX: fromPlan([1282, 0])[0] };
    for (const { b, p, r } of pieces) {
      if (r.maxX < line.minX || r.minX > line.maxX) continue;
      expect(r.maxZ <= z560 || r.minZ >= z560, `${b.id}'s ${p.part} hedge from plan z ${toPlanZ(r.minZ)} to ${toPlanZ(r.maxZ)}`).toBe(true);
    }
    // l3's front hedge ends at its plot's, short of the brook's lowered bank (#1520).
    const l3 = pieces.filter((q) => q.b.id === 'l3' && q.p.part === 'front').map((q) => toPlanZ(q.r.maxZ));
    expect(Math.max(...l3)).toBeCloseTo(VILLAGE_PLAN.approach.houses.find((h) => h.id === 'l3').plot[1], 3);
    expect(Math.max(...l3)).toBeLessThan(641);
  });

  it('keeps each lane house\'s front hedge inside its own plot, so no two overlap', () => {
    const fronts = pieces.filter((q) => q.p.part === 'front');
    for (const { b, r } of fronts) {
      expect(r.minZ, b.id).toBeGreaterThanOrEqual(b.plot.minZ - 1e-4);
      expect(r.maxZ, b.id).toBeLessThanOrEqual(b.plot.maxZ + 1e-4);
    }
    for (const a of fronts) for (const c of fronts) if (a.b !== c.b) expect(overlaps(a.r, c.r), `${a.b.id} and ${c.b.id}`).toBe(false);
  });

  it('has none of the neighbour\'s lane hedge running in front of a house\'s garden, and it whole again where they stood', () => {
    const land = neighbourLandShape(LAYOUT);
    const [x912] = fromPlan([912, 0]);
    const lane = land.stretches.filter((s) => s.axis === 'x' && Math.abs(s.x - x912) < 1);
    for (const b of houses) if (b.id !== 'fh') expect(lane.filter((s) => s.z + s.hz > b.plot.minZ && s.z - s.hz < b.plot.maxZ), b.id).toEqual([]);
    // From the small farm's wall to the z 560 hedge, but for its gateway (#1520).
    const own = lane.filter((s) => s.own).map((s) => [toPlanZ(s.z - s.hz), toPlanZ(s.z + s.hz)]).sort((a, b) => a[0] - b[0]);
    expect(own.flat().map((z) => Math.round(z * 100) / 100)).toEqual([479.7, 517.75, 522.25, 560]);
  });

  it('lists every garden hedge piece in the farm\'s placements', () => {
    const listed = farmPlacements(LAYOUT).filter((t) => t.kind === 'hedge' && t.house);
    expect(listed.filter((t) => houses.some((b) => b.id === t.house)).length).toBe(pieces.length);
  });
});

// The three lane houses' gardens (#1516), shut in on every side but for the gate, with no tree in them but their own.
describe('the lane houses\' gardens, closed all round (#1516)', () => {
  const lane = houses.filter((b) => b.id !== 'fh');
  const STEP = 0.05; // m: the narrowest gap it finds
  /** The gateposts, and the gate shut between them, as world boxes. */
  const gateOf = (b) => {
    const [p, q] = frontGardenPosts(b).gate;
    const half = VILLAGE_SOLID.gatepost / 2;
    const at = (x0, x1, z) => bounds([[x0, z - half], [x1, z + half]].map(([x, y]) => { const w = houseToWorld(b, x, y); return [w.x, w.z]; }));
    return { posts: [p, q].map((s) => at(s.x - half, s.x + half, s.z)), leaf: at(p.x, q.x, p.z) };
  };
  /** Whether you can get from the back garden to the field outside past `blocks`, however you go: a flood over a 5 cm grid. */
  const escapes = (b, blocks) => {
    const all = bounds(pieces.filter((q) => q.b.id === b.id).flatMap((q) => [[q.r.minX, q.r.minZ], [q.r.maxX, q.r.maxZ]]));
    const [x0, z0] = [all.minX - 1, all.minZ - 1];
    const [nx, nz] = [Math.ceil((all.maxX + 1 - x0) / STEP), Math.ceil((all.maxZ + 1 - z0) / STEP)];
    const seen = new Uint8Array(nx * nz);
    for (const r of blocks) {
      for (let i = Math.max(0, Math.ceil((r.minX - x0) / STEP - 0.5)); (i + 0.5) * STEP + x0 < r.maxX && i < nx; i++) {
        for (let k = Math.max(0, Math.ceil((r.minZ - z0) / STEP - 0.5)); (k + 0.5) * STEP + z0 < r.maxZ && k < nz; k++) seen[i * nz + k] = 1;
      }
    }
    const from = houseToWorld(b, 0, -b.halfZ - 2);
    const todo = [Math.floor((from.x - x0) / STEP) * nz + Math.floor((from.z - z0) / STEP)];
    while (todo.length) {
      const c = todo.pop();
      if (seen[c]) continue;
      seen[c] = 1;
      const [i, k] = [Math.floor(c / nz), c % nz];
      if (i === 0 || k === 0 || i === nx - 1 || k === nz - 1) return { x: i * STEP + x0, z: k * STEP + z0 };
      todo.push(c - nz, c + nz, c - 1, c + 1);
    }
    return null;
  };

  it('have a hedge round each with no gap in it but the gate, which is one', () => {
    for (const b of lane) {
      const hedges = pieces.filter((q) => q.b.id === b.id).map((q) => q.r);
      const { posts, leaf } = gateOf(b);
      expect(escapes(b, [...hedges, ...posts, leaf]), `${b.id} with its gate shut`).toBe(null);
      expect(escapes(b, [...hedges, ...posts]), `${b.id} with its gate open`).not.toBe(null);
    }
  });

  it('meet at every corner at one height, and run up to the gateposts', () => {
    for (const b of lane) {
      const own = gardenHedges(b, v.gardenDepth(b));
      const back = own.find((p) => p.part === 'back');
      for (const p of own.filter((q) => q.part === 'side')) {
        expect(p.h).toBe(back.h);
        for (const f of own.filter((q) => q.part === 'front')) expect(p.front).toBe(f.h);
      }
    }
  });

  it('have no tree in them but their own, nor any crown over them', () => {
    for (const t of farmPlacements(LAYOUT).filter((q) => q.kind === 'tree' && !q.house)) {
      for (const b of lane) {
        const g = bounds(pieces.filter((q) => q.b.id === b.id).flatMap((q) => [[q.r.minX, q.r.minZ], [q.r.maxX, q.r.maxZ]]));
        expect(t.x > g.minX - 3 && t.x < g.maxX + 3 && t.z > g.minZ - 3 && t.z < g.maxZ + 3, `${t.name} in ${b.id}'s garden`).toBe(false);
      }
    }
  });
});
