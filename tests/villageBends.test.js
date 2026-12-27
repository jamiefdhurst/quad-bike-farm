import { describe, it, expect } from 'vitest';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { villageShape, pavementBlocks, PAVEMENT_LIFT, TERRACE_LIFT } from '../src/world/village.ts';
import { frontPaving, pavementEdgeAt, streetTurnAt } from '../src/world/villageFronts.ts';
import { limitSignSpots, streetFurnitureThings, streetSolids } from '../src/world/villagePlaces.ts';
import { villageSpots } from '../src/world/villageBed.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';

// Nether Thornby's street bent as the old farm's was (#1537). Jamie: "The road through the village has become straight, and it wasn't before - I preferred it being a bit snaky and
// natural". Everything along it moved with it, so each stands as far from the pavement as it did, and what runs from a front to the pavement ends at its edge, cut to its angle.
const S = villageShape(LAYOUT);
const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
const [ox, oz] = fromPlan([0, 0]);
const at = (x, z) => ({ x: x + ox, z: z + oz });
const southOf = (b) => Math.cos(b.yaw) < 0;
const homes = S.buildings.filter((b) => b.kind !== 'garage');

/** The back edge of the pavements as their solid blocks have it (a second working of it than `pavementEdgeAt`'s): straight pieces from a metre to the next, by side. */
const backEdges = pavementBlocks(LAYOUT, h).map(({ corners: [, a, , b] }) => [a, b]).filter(([a]) => a[0] > at(960, 0).x);
/** m from (x, z) to the nearest of them. */
const offEdge = (x, z) => Math.min(...backEdges.map(([a, b]) => {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t);
}));

describe('the street\'s line', () => {
  it('swings 10.6 m south of straight by the green and 7 m north by the far houses', () => {
    const [a, b] = [S.road[0], S.road.at(-1)];
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const off = S.road.map((p) => ({ x: p.x - ox, d: ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / long }));
    const south = off.reduce((m, p) => (p.d > m.d ? p : m));
    const north = off.reduce((m, p) => (p.d < m.d ? p : m));
    expect(south.d).toBeCloseTo(10.6, 0);
    expect(Math.abs(south.x - 1042)).toBeLessThan(4);
    expect(north.d).toBeCloseTo(-7, 0);
    expect(Math.abs(north.x - 1156)).toBeLessThan(6);
  });

  it('is gentle: nowhere tighter than 125 m over 20 m of it, nor 100 m over any 10', () => {
    for (const [n, least] of [[10, 125], [5, 100]]) { // samples either way, about metres
      for (let i = n; i < S.road.length - n; i++) {
        const [a, b, c] = [S.road[i - n], S.road[i], S.road[i + n]];
        const [ab, bc, ca] = [[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(p.x - q.x, p.z - q.z));
        const area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
        expect(area < 1e-6 ? Infinity : (ab * bc * ca) / (4 * area), `x ${(b.x - ox).toFixed(0)}`).toBeGreaterThan(least);
      }
    }
  });
});

describe('what stands along it', () => {
  // m from the middle of each front to the pavement's edge on the straight street, and from each thing's middle.
  const BEFORE = { shop: 3.42, n1: 12.25, n2: 11.36, n3: 10.71, n4: 10.72, n5: 9.77, n6: 10.79, n7: 11.14, s1: 4.91, s2: 4.83, s3: 5.94, s4: 6.38, s5: 7.02 };
  // (The far bench is on a pad of its own behind the pavement since #1546, so its distance is that one's and not the straight street's.)
  const THINGS = { phone: -0.48, busStop: 1.11, farBench: 0.8, green: 16.0 };
  const gapOf = (b) => Math.abs(pavementEdgeAt(S, b.x, southOf(b)) - (southOf(b) ? b.outer.minZ : b.outer.maxZ));

  it('keeps each front as far from the pavement as it was, but the pub\'s, which stayed where it is with its car park', () => {
    expect(Object.keys(BEFORE)).toHaveLength(homes.length - 1);
    for (const b of homes) if (b.id !== 'pub') expect(Math.abs(gapOf(b) - BEFORE[b.id]), b.id).toBeLessThan(0.15);
    expect(gapOf(S.pub)).toBeCloseTo(14.1, 1); // 12.7 before
  });

  it('keeps the bus shelter, the far bench and the green as far from it, and has the phone box on it, against its back edge (#1545)', () => {
    for (const [k, d] of Object.entries(THINGS)) expect(Math.abs(S.roadAt(S.v[k].x, S.v[k].z).d - S.curb - d), k).toBeLessThan(0.2);
  });

  it('stands the phone box, the bus shelter and the far bench along the kerb, each collider with what is drawn', () => {
    const things = streetFurnitureThings(S);
    for (const [k, name, degrees] of [['phone', 'phone box', -10], ['busStop', 'bus shelter', -2], ['farBench', 'bench up the street', -1]]) {
      const { x, z } = S.v[k];
      const turn = streetTurnAt(S, x);
      expect((turn * 180) / Math.PI, k).toBeCloseTo(degrees, 0);
      const { at: p } = S.roadAt(x, z);
      expect(Math.cos(turn) * p.tx - Math.sin(turn) * p.tz, k).toBeGreaterThan(0.9995); // its own x runs along the street there
      expect(things.find((t) => t.name === `the village's ${name}`).turn, k).toBe(turn);
    }
  });

  it('faces the halfway 20 along the street to who comes each way, not square to the map', () => {
    const s = limitSignSpots(S).find((q) => q.repeater);
    const { at: p } = S.roadAt(s.lamp.x, s.lamp.z);
    expect(Math.abs(p.tz)).toBeGreaterThan(0.1);
    expect(Math.sin(s.yaw) * p.tx + Math.cos(s.yaw) * p.tz).toBeGreaterThan(Math.cos((4 * Math.PI) / 180));
  });

  it('is heard along the street\'s own line: a car going by, the dog behind its cottage, the rooks in the oaks', () => {
    const spots = villageSpots(LAYOUT);
    expect(spots.street).toEqual(S.road.map(({ x, z }) => ({ x, z })));
    const n4 = S.buildings.find((b) => b.id === 'n4');
    expect(spots.dog).toEqual({ x: n4.x, z: n4.outer.minZ - 5 });
  });
});

describe('the paving from each front to the pavement', () => {
  const paving = frontPaving(S);

  it('ends on the pavement\'s back edge right across it, with no grass between them and none of it over the pavement', () => {
    const ends = paving.filter((p) => p.meets);
    expect(ends.map((p) => p.id).sort()).toEqual(homes.map((b) => b.id).sort()); // one for every front: the shop's whole frontage, and a path from the rest
    expect(ends.find((p) => p.id === 'shop').part).toBe('terrace');
    for (const p of ends) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const x = p.minX + (p.maxX - p.minX) * t;
      expect(offEdge(x, p.to(x)), `${p.id} at ${t}`).toBeLessThan(0.005);
    }
  });

  it('is cut to the pavement\'s angle, over 10 degrees at n2, n3 and s3', () => {
    for (const id of ['n2', 'n3', 's3']) {
      const p = paving.find((q) => q.id === id && q.part === 'path');
      expect(Math.abs((p.to(p.maxX) - p.to(p.minX)) / (p.maxX - p.minX)), id).toBeGreaterThan(Math.tan((10 * Math.PI) / 180));
    }
  });

  it('leaves a path from each cottage\'s terrace, joined to it', () => {
    for (const p of paving.filter((q) => q.part === 'path')) {
      const terrace = paving.find((q) => q.id === p.id && q.part === 'terrace');
      expect(p.minX).toBeGreaterThan(terrace.minX);
      expect(p.maxX).toBeLessThan(terrace.maxX);
      const face = Math.sign(p.to(p.minX) - p.from);
      expect((terrace.to(p.minX) - p.from) * face, p.id).toBeCloseTo(0.1, 6);
    }
  });

  it('is a gentle walk from every door: nowhere steeper than one in five, and no step at the pavement but its kerb\'s height', () => {
    for (const p of paving.filter((q) => q.meets)) {
      const x = (p.minX + p.maxX) / 2;
      const b = homes.find((q) => q.id === p.id);
      const front = southOf(b) ? b.outer.minZ : b.outer.maxZ;
      const n = Math.ceil(Math.abs(p.to(x) - front) / 0.5);
      const ys = Array.from({ length: n + 1 }, (_, i) => h(x, front + ((p.to(x) - front) * i) / n));
      const step = Math.abs(p.to(x) - front) / n;
      for (let i = 1; i <= n; i++) expect(Math.abs(ys[i] - ys[i - 1]) / step, `${p.id} at ${i}`).toBeLessThan(0.2);
      expect(Math.abs(ys[0] - h(b.x, b.z)), `${p.id}'s doorstep`).toBeLessThan(0.02); // level with its floor, so its threshold is neither buried nor a ledge
    }
    expect(PAVEMENT_LIFT - TERRACE_LIFT).toBeLessThan(0.1);
  });
});

describe('a farm saved while the street was straight', () => {
  const { walls, whole } = streetSolids(S);
  const inside = (list, p) => list.some((r) => p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ);

  it('has what was left where a house, the shop\'s wall, counter or freezer, a hedge, an oak, a lamp post or the phone box now stands put beside it, and once only', () => {
    const n2 = S.buildings.find((b) => b.id === 'n2');
    const oak = S.v.trees[0];
    const lamp = streetFurnitureThings(S).find((t) => t.name === "the village's lamp post");
    const spots = [at(1083, 704.9), at(1057, 712), at(1041, 741), at(1127, 737.4), at(987, 738.4), at(984.7, 735.1), at(991.2, 732.3), { x: n2.outer.maxX + 0.9, z: n2.outer.minZ - 3 }, { x: oak.x, z: oak.z }, { x: S.v.phone.x, z: S.v.phone.z }, { x: lamp.x, z: lamp.z }];
    for (const p of spots) {
      expect(inside(walls, p)).toBe(true);
      const save = {
        bales: [['b1', p.x, p.z, 0.4, -20]], lostThings: { lying: { cap: { ...p, yaw: 1 } } }, keys: { keys: { bruin: { at: 'grass', ...p }, pip: { at: 'board' } } },
        tools: { tools: { spanner: { place: 'ground', ...p, y: h(p.x, p.z) + 0.02, yaw: 0 } } },
      };
      clearMoved(save, S, h);
      const [, x, z, ...rest] = save.bales[0];
      expect(rest).toEqual([0.4, -20]);
      expect(inside(whole.map((r) => ({ minX: r.minX - 0.7, maxX: r.maxX + 0.7, minZ: r.minZ - 0.7, maxZ: r.maxZ + 0.7 })), { x, z })).toBe(false);
      for (const q of [save.lostThings.lying.cap, save.keys.keys.bruin, save.tools.tools.spanner]) {
        expect(inside(walls, q), JSON.stringify(p)).toBe(false);
        expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(12);
      }
      expect(save.keys.keys.pip).toEqual({ at: 'board' });
      const once = structuredClone(save);
      expect(clearMoved(save, S, h)).toEqual(once);
    }
  });

  it('puts a tool at the height the ground was down on the ground as it is, and leaves the rest where it was, on the shop\'s floor too', () => {
    const [beside, field, shopFloor] = [at(1090, 706), at(1100, 770), at(985, 733)];
    const save = {
      bales: [['b1', field.x, field.z, 0.4, -20]], lostThings: { lying: { cap: { ...shopFloor, yaw: 0 } } },
      tools: { tools: { spanner: { place: 'ground', ...beside, y: h(beside.x, beside.z) + 0.6, yaw: 0 }, hammer: { place: 'ground', ...field, y: h(field.x, field.z) + 0.02, yaw: 0 } } },
    };
    const kept = structuredClone(save);
    clearMoved(save, S, h);
    expect(save.tools.tools.spanner).toMatchObject({ ...beside, y: null });
    expect({ ...save, tools: { tools: { ...save.tools.tools, spanner: 0 } } }).toEqual({ ...kept, tools: { tools: { ...kept.tools.tools, spanner: 0 } } });
  });
});
