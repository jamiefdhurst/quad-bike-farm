import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { fromPlan, VILLAGE_PLAN } from '../src/world/layout.ts';
import { villageShape, gardenHedges, hedgeCorners, houseToWorld } from '../src/world/village.ts';
import { frontGardenPosts, gableOf, crossGableBox, giveWaySpot, streetSolids, villageThings, VILLAGE_SOLID } from '../src/world/villagePlaces.ts';
import { pavementEdgeAt, frontPaving } from '../src/world/villageFronts.ts';
import { homeHedges, gardenPaths, lawnTo, streetGarden, streetGround, terraceDoors, FRONTS } from '../src/world/streetGardens.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { GroundGrid } from '../src/world/groundTiles.ts';
import { Track } from '../src/world/track.ts';
import { boxCorners } from '../src/world/farmPlacement.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';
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
const cornersOf = (r) => [[r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ]];
/**
 * A flood over a `step` grid from `from`, past `blocks` (the corners of convex boxes, turned as they like, each `by` m bigger all round), over `all` and a metre round it: the
 * first place it gets to the edge (`out`), or null, and whether it reached a point (`reached`).
 */
function floodOut(all, blocks, from, step, by = 0) {
  const [x0, z0] = [all.minX - 1, all.minZ - 1];
  const [nx, nz] = [Math.ceil((all.maxX + 1 - x0) / step), Math.ceil((all.maxZ + 1 - z0) / step)];
  const seen = new Uint8Array(nx * nz);
  for (const c of blocks) {
    const r = bounds(c);
    const [mx, mz] = [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];
    const sides = c.map(([x, z], i) => {
      const [p, q] = c[(i + 1) % 4];
      const long = Math.hypot(p - x, q - z);
      const [a, b] = [(q - z) / long, -(p - x) / long];
      const s = Math.sign((x - mx) * a + (z - mz) * b); // out from the middle
      return [a * s, b * s, (x * a + z * b) * s + by];
    });
    for (let i = Math.max(0, Math.ceil((r.minX - by - x0) / step - 0.5)); (i + 0.5) * step + x0 < r.maxX + by && i < nx; i++) {
      for (let k = Math.max(0, Math.ceil((r.minZ - by - z0) / step - 0.5)); (k + 0.5) * step + z0 < r.maxZ + by && k < nz; k++) {
        const [x, z] = [(i + 0.5) * step + x0, (k + 0.5) * step + z0];
        if (sides.every(([a, b, d]) => x * a + z * b < d)) seen[i * nz + k] = 1;
      }
    }
  }
  const cell = (p) => Math.floor((p.x - x0) / step) * nz + Math.floor((p.z - z0) / step);
  const todo = [cell(from)];
  const got = new Uint8Array(nx * nz);
  let out = null;
  while (todo.length) {
    const c = todo.pop();
    if (seen[c]) continue;
    seen[c] = got[c] = 1;
    const [i, k] = [Math.floor(c / nz), c % nz];
    if (i === 0 || k === 0 || i === nx - 1 || k === nz - 1) { out ??= { x: i * step + x0, z: k * step + z0 }; continue; }
    todo.push(c - nz, c + nz, c - 1, c + 1);
  }
  return { out, reached: (p) => got[cell(p)] === 1 };
}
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
    return floodOut(all, blocks.map(cornersOf), houseToWorld(b, 0, -b.halfZ - 2), STEP).out;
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

// The twelve houses on the street (#1528). Jamie: "The hedges and most of the garden furniture is floating, it's also not going around the whole garden".
const street = v.buildings.filter((b) => b.kind === 'cottage').map((b) => ({ b, g: streetGarden(v, b) }));
const south = (b) => Math.cos(b.yaw) < 0;
/** A box of a garden's in the world, by its corners. */
const boxAt = (b, p) => { const w = houseToWorld(b, p.x, p.z); return boxCorners(w.x, w.z, p.hx, p.hz, p.turn ?? 0); };
const hedgesOf = (b, g) => g.hedges.map((p) => hedgeCorners(b, p));
const postsOf = (b, g) => g.gates.flatMap((q) => q.posts.map((p) => boxAt(b, { ...p, hx: FRONTS[g.kind].post / 2, hz: FRONTS[g.kind].post / 2, turn: q.turn })));
const leavesOf = (b, g) => g.gates.map((q) => boxAt(b, { x: q.x, z: q.z, hx: 0.9, hz: 0.04, turn: q.turn }));
const frontsOf = (b, g) => g.pieces.map((p) => boxAt(b, p));
const doorsOf = (b, g) => (b.design === 'terrace' ? terraceDoors(b.halfX) : g.gates.map((q) => q.x));

describe('the street houses\' gardens (#1528)', () => {
  it('are the twelve\'s, and no two next to each other have the same front', () => {
    expect(street.map(({ b }) => b.id)).toEqual(['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 's1', 's2', 's3', 's4', 's5']);
    for (const { b, g } of street) expect(g, b.id).toBeTruthy();
    for (const side of ['n', 's']) {
      const row = street.filter(({ b }) => b.id[0] === side).map(({ g }) => g.kind);
      for (let i = 1; i < row.length; i++) expect(row[i], `${side}${i + 1}`).not.toBe(row[i - 1]);
      expect(new Set(row).size).toBeGreaterThanOrEqual(4);
    }
    for (const b of v.laneBuildings) expect(streetGarden(v, b), b.id).toBeNull();
  });

  it('are shut in all round but for their gates, at 5 cm', () => {
    for (const { b, g } of street) {
      const shut = [...hedgesOf(b, g), ...frontsOf(b, g), ...postsOf(b, g)];
      const all = bounds(shut.flat());
      const from = houseToWorld(b, 0, -b.halfZ - 2);
      expect(floodOut(all, [...shut, ...leavesOf(b, g)], from, 0.05).out, `${b.id} with its gates shut`).toBe(null);
      for (const [i] of g.gates.entries()) expect(floodOut(all, [...shut, ...leavesOf(b, g).filter((_, k) => k !== i)], from, 0.05).out, `${b.id} with gate ${i} open`).not.toBe(null);
    }
  });

  it('run a hand\'s width behind the pavement, all along it, and never over it', () => {
    for (const { b, g } of street) {
      const face = south(b) ? -1 : 1;
      const off = [...frontsOf(b, g), ...postsOf(b, g), ...hedgesOf(b, g)].flat().map(([x, z]) => (pavementEdgeAt(v, x, south(b)) - z) * face);
      expect(Math.min(...off), b.id).toBeGreaterThan(0.02);
      const faces = frontsOf(b, g).map((c) => Math.min(...c.map(([x, z]) => (pavementEdgeAt(v, x, south(b)) - z) * face)));
      expect(Math.max(...faces), b.id).toBeLessThan(0.16);
    }
  });

  it('have a gate opposite every path to the pavement, lined up with it and wide enough for you', () => {
    const paths = [...frontPaving(v).filter((p) => p.part === 'path' && p.id !== 'pub'), ...gardenPaths(v)];
    expect(paths).toHaveLength(14);
    for (const { b, g } of street) {
      const own = paths.filter((p) => p.id === b.id);
      expect(g.gates).toHaveLength(own.length);
      for (const q of g.gates) {
        const [lo, hi] = q.posts.map((p) => houseToWorld(b, p.x, p.z).x).sort((m, n) => m - n);
        const half = FRONTS[g.kind].post / 2;
        const path = own.find((p) => Math.abs((p.minX + p.maxX) / 2 - (lo + hi) / 2) < 0.01);
        expect(path, `${b.id}'s gate at ${q.x}`).toBeTruthy();
        expect(lo + half, b.id).toBeLessThanOrEqual(path.minX); // the posts stand clear of the paving
        expect(hi - half, b.id).toBeGreaterThanOrEqual(path.maxX);
        expect(hi - lo - 2 * half).toBeGreaterThan(1.2);
      }
    }
  });

  it('leave you a way from the pavement to every door, and on round the side to the back', () => {
    for (const { b, g } of street) {
      const gable = b.design === 'gabled' ? [boxAt(b, crossGableBox(gableOf(b)))] : [];
      const blocks = [cornersOf(b.outer), ...gable, ...hedgesOf(b, g), ...frontsOf(b, g), ...postsOf(b, g), ...g.bins.map((t) => boxAt(b, t)), ...(g.shed ? [boxAt(b, g.shed)] : [])];
      const gate = g.gates[0];
      const walk = floodOut(bounds(blocks.flat()), blocks, houseToWorld(b, gate.x, g.edge(gate.x) + 0.6), 0.1, 0.35);
      for (const x of doorsOf(b, g)) expect(walk.reached(houseToWorld(b, x, b.halfZ + 0.6)), `${b.id}'s door at ${x}`).toBe(true);
      expect(walk.reached(houseToWorld(b, 0, -b.halfZ - 2)), `${b.id}'s back garden`).toBe(true);
    }
  });

  it('have two bins a door, clear of the door, its porch, the windows, the walls and each other, on paving', () => {
    for (const { b, g } of street) {
      const doors = doorsOf(b, g);
      expect(g.bins, b.id).toHaveLength(2 * (b.design === 'terrace' ? 3 : 1));
      const at = g.bins.map((t) => bounds(boxAt({ x: 0, z: 0, yaw: 0 }, t)));
      for (const [i, r] of at.entries()) {
        expect(overlaps(r, g.house), b.id).toBe(false);
        for (const q of at.slice(i + 1)) expect(overlaps(r, q), b.id).toBe(false);
        for (const x of doors) expect(overlaps(r, { minX: x - 1, maxX: x + 1, minZ: b.halfZ, maxZ: b.halfZ + 2 }), `${b.id}'s door at ${x}`).toBe(false); // (the tubs at 1.05 are cottages', whose bins are at the side)
        if (b.design === 'terrace') for (const x of doors) expect(Math.abs((r.minX + r.maxX) / 2 - (x - 3.1)), b.id).toBeGreaterThan(0.475 + 0.29); // its windows
        else expect(r.minZ, b.id).toBeGreaterThan(0.5); // the end wall's window is in its middle
        expect(streetGround(g, g.bins[i].x, g.bins[i].z), b.id).toBe('flags');
      }
      expect(new Set(g.style.lids).size).toBe(2);
    }
  });

  it('are lawn inside, with a bed along part of the front and part of the back', () => {
    for (const { b, g } of street) {
      const count = { lawn: 0, bed: 0, flags: 0 };
      for (let x = g.inner.minX + 0.1; x < g.inner.maxX; x += 0.25) for (let z = g.inner.minZ + 0.1; z < g.line(x); z += 0.25) { const k = streetGround(g, x, z); if (k) count[k]++; else expect((x > -b.halfX && x < b.halfX && z > -b.halfZ && z < b.halfZ) || g.bare.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ), b.id).toBe(true); }
      expect(count.lawn, b.id).toBeGreaterThan(count.bed * 3);
      expect(count.bed, b.id).toBeGreaterThan(40);
      expect(lawnTo(g, (g.frontBed[0] + g.frontBed[1]) / 2)).toBeLessThan(g.line((g.frontBed[0] + g.frontBed[1]) / 2) - 0.8);
    }
  });

  it('keep off the playing field, the green, the hall\'s side of the wall, the oaks and each other', () => {
    const parts = street.map(({ b, g }) => ({ id: b.id, r: bounds([...hedgesOf(b, g), ...frontsOf(b, g)].flat()) }));
    for (const [i, p] of parts.entries()) {
      for (const q of parts.slice(i + 1)) expect(overlaps(p.r, q.r), `${p.id} and ${q.id}`).toBe(false);
      expect(p.r.minZ, p.id).toBeGreaterThan(v.area.minZ);
      expect(p.r.maxZ, p.id).toBeLessThan(v.area.maxZ);
      const { x, z, r } = v.v.green;
      expect(Math.hypot(Math.max(p.r.minX - x, 0, x - p.r.maxX), Math.max(p.r.minZ - z, 0, z - p.r.maxZ)), p.id).toBeGreaterThan(r);
      for (const t of v.v.trees) expect(overlaps(p.r, { minX: t.x - 0.5, maxX: t.x + 0.5, minZ: t.z - 0.5, maxZ: t.z + 0.5 }), p.id).toBe(false);
    }
  });

  it('are in the farm\'s placements: every hedge, front, gatepost and bin', () => {
    const listed = farmPlacements(LAYOUT);
    for (const { b, g } of street) {
      expect(listed.filter((t) => t.kind === 'hedge' && t.house === b.id), b.id).toHaveLength(homeHedges(v, b).length);
      const mine = villageThings(v).filter((t) => t.name.startsWith(`the village's ${b.id}'s `));
      expect(mine.filter((t) => / front (?!gatepost)/.test(t.name)), b.id).toHaveLength(g.pieces.length);
      expect(mine.filter((t) => t.name.endsWith('front gatepost'))).toHaveLength(g.gates.length * 2);
      expect(mine.filter((t) => t.name.endsWith('wheelie bin'))).toHaveLength(g.bins.length);
    }
  });

  it('put what an old farm left where a front, a side hedge or a bin now stands clear of it, and leave what is on the lawns and the way round', () => {
    const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
    const { walls } = streetSolids(v);
    const inside = (p, m = 0) => walls.some((r) => p.x > r.minX - m && p.x < r.maxX + m && p.z > r.minZ - m && p.z < r.maxZ + m);
    for (const { b, g } of street) {
      for (const q of [...g.pieces, ...g.bins, ...g.hedges, ...g.gates.flatMap((gate) => gate.posts)]) {
        const p = houseToWorld(b, q.x, q.z);
        expect(inside(p), b.id).toBe(true);
        const save = { bales: [['b1', p.x, p.z, 0.4, -20]], lostThings: { lying: { cap: { ...p, yaw: 1 } } } };
        clearMoved(save, v, h);
        expect(inside(save.lostThings.lying.cap), b.id).toBe(false);
        expect(inside({ x: save.bales[0][1], z: save.bales[0][2] }, 0.7), b.id).toBe(false);
        const once = structuredClone(save);
        expect(clearMoved(save, v, h)).toEqual(once);
      }
      // The front lawn, the back one and the way round to it between the house and the hedge that is further off.
      const [l, r] = [-b.halfX - g.inner.minX, g.inner.maxX - b.halfX];
      const round = r > l ? b.halfX + r / 2 : -b.halfX - l / 2;
      for (const [x, z] of [[(g.runs[0][0] + g.runs[0][1]) / 2, g.terrace.maxZ + 0.25], [0, -b.halfZ - 2], [round, -b.halfZ + 1]]) {
        const save = { lostThings: { lying: { cap: { ...houseToWorld(b, x, z), yaw: 1 } } } };
        expect(clearMoved(structuredClone(save), v, h), `${b.id} at ${x}, ${z}`).toEqual(save);
      }
    }
  });
});

describe('the street gardens as they are drawn (#1528)', () => {
  let scene;
  let solids;
  const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
  const grid = new GroundGrid({ minX: Math.floor(v.area.minX), maxX: Math.ceil(v.area.maxX), minZ: Math.floor(v.area.minZ), maxZ: Math.ceil(v.area.maxZ) }, heights.heightAt);
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildVillage } = await import('../src/world/villageProps.ts');
    scene = new THREE.Scene();
    solids = [];
    buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: (x, y, z, hx, hy, hz, yaw = 0) => { solids.push({ x, y, z, hx, hy, hz, yaw }); } });
    scene.updateMatrixWorld(true);
    const sign = giveWaySpot(v);
    solids.splice(0, solids.findIndex((q) => q.x === sign.x && q.z === sign.z) + 1); // the gardens are made last
  });
  afterAll(() => vi.unstubAllGlobals());
  const named = (test) => { const out = []; scene.traverse((o) => { if (test(o.name)) out.push(o); }); return out; };
  const triangles = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };
  /** Every vertex of a mesh in the world, by the upright it is on: [x, z, its lowest, its highest]. */
  const uprights = (mesh) => {
    const at = new Map();
    const p = new THREE.Vector3();
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const key = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
      const o = at.get(key) ?? [p.x, p.z, Infinity, -Infinity];
      at.set(key, [o[0], o[1], Math.min(o[2], p.y), Math.max(o[3], p.y)]);
    }
    return [...at.values()];
  };

  it('stand every hedge\'s foot under the ground all along it, no two metres between one upright and the next', () => {
    const hedge = [];
    for (const g of named((n) => /^village-\w\d-garden$/.test(n))) g.traverse((m) => { if (m.isMesh && g.children.length) hedge.push([g.name, m]); });
    expect(new Set(hedge.map(([n]) => n)).size).toBe(12);
    let seen = 0;
    for (const { b, g } of street) {
      const mine = hedge.filter(([n]) => n === `village-${b.id}-garden`).map(([, m]) => uprights(m));
      for (const p of g.hedges) {
        const c = bounds(hedgeCorners(b, p));
        const own = mine.map((us) => us.filter(([x, z, lo]) => x > c.minX - 0.02 && x < c.maxX + 0.02 && z > c.minZ - 0.02 && z < c.maxZ + 0.02 && lo < grid.surfaceAt(x, z) - 0.2)).sort((q, r) => r.length - q.length)[0];
        const long = p.w > p.d;
        const at = [...new Set(own.map(([x, z]) => Math.round((long ? x : z) * 10) / 10))].sort((q, r) => q - r);
        const cut = long ? 0.1 : 0.35; // (a side hedge ends at the back of its front, cut to that's angle)
        expect(at[0], b.id).toBeLessThan((long ? c.minX : c.minZ) + cut);
        expect(at.at(-1), b.id).toBeGreaterThan((long ? c.maxX : c.maxZ) - cut);
        for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1], `${b.id}'s ${p.part} hedge`).toBeLessThan(4);
        seen += own.length;
      }
    }
    expect(seen).toBeGreaterThan(300);
  });

  it('have a solid for every front, post, bin and shed, each from under the ground beneath all of it', () => {
    for (const { b, g } of street) {
      const wanted = [...g.hedges.map((p) => ({ x: p.x, z: g.hedges[2] === p ? p.z : null })), ...g.pieces, ...g.gates.flatMap((q) => q.posts), ...g.bins, ...(g.shed ? [g.shed] : [])];
      for (const p of wanted.filter((q) => q.z !== null)) {
        const w = houseToWorld(b, p.x, p.z);
        expect(solids.some((q) => Math.hypot(q.x - w.x, q.z - w.z) < Math.max(q.hx, q.hz) + 0.2), `${b.id} at ${p.x}, ${p.z}`).toBe(true);
      }
    }
    for (const q of solids) {
      const under = [...boxCorners(q.x, q.z, q.hx, q.hz, q.yaw), [q.x, q.z]].map(([x, z]) => grid.surfaceAt(x, z));
      expect(q.y - q.hy, `at ${q.x}, ${q.z}`).toBeLessThan(Math.min(...under) + 0.01);
    }
  });

  it('lay every lawn over the drawn ground and never under it', () => {
    const grounds = named((n) => n === 'street-garden-ground');
    expect(grounds).toHaveLength(12);
    const p = new THREE.Vector3();
    for (const g of grounds) {
      g.traverse((m) => { if (m.isMesh) expect(m.castShadow).toBe(false); });
      const { position, normal } = g.children[0].geometry.attributes;
      for (let i = 0; i < position.count; i += 3) {
        if (normal.getY(i) < 0.5) continue; // (its cut edges)
        const mid = new THREE.Vector3();
        for (let k = 0; k < 3; k++) mid.add(p.fromBufferAttribute(position, i + k).applyMatrix4(g.children[0].matrixWorld));
        mid.multiplyScalar(1 / 3);
        const over = mid.y - grid.surfaceAt(mid.x, mid.z);
        expect(over).toBeGreaterThan(0.01);
        expect(over).toBeLessThan(0.1);
      }
    }
  });

  it('are 100,000 triangles at most for all twelve, and none over 12,000', () => {
    const all = street.map(({ b }) => named((n) => n === `village-${b.id}-garden`).reduce((n, o) => n + triangles(o), 0));
    const rest = named((n) => n === 'street-garden-ground').reduce((n, o) => n + triangles(o), 0);
    if (process.env.GARDEN_TRIANGLES) console.log(all, rest);
    expect(Math.max(...all)).toBeLessThan(12000);
    expect(all.reduce((n, o) => n + o, rest)).toBeLessThan(100000);
  });

  it('share no plane with each other', () => {
    const wrong = []; // (leaves cross each other, a hedge's underside is in the ground, and a gate turned a degree or two has its stiles 3 mm proud of its rails, a few cm2 at a time)
    for (const o of named((n) => n === 'street-garden-ground' || /^village-\w\d-garden$/.test(n))) wrong.push(...coplanarOverlaps(o, { textured: true, minArea: 0.005, skip: (m) => m.material?.isMeshLambertMaterial }).filter((q) => !(q.axis === 1 && q.dir === -1)).slice(0, 2).map((q) => [o.name, q]));
    expect(wrong).toEqual([]);
  });
});
