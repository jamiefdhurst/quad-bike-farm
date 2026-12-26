import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { DRIVEN, driveThrough } from './helpers/driving.js';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { PAVEMENT_LIFT, pavementBlocks, villageShape } from '../src/world/village.ts';
import { BAY, carParkBays, carParkEdgeOf, carParkSolids, carParkSpots } from '../src/world/villagePlaces.ts';
import { bayLines, badgeSymbol, carParkGiveWay, carParkMouth, BADGE } from '../src/world/carPark.ts';
import { GIVE_WAY } from '../src/world/roadMouth.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';

// The pub's car park (#1536): a wall round it with a way in and a way down to the pub, the pavement up to its entrance, its bays and its paint.

const [ox, oz] = fromPlan([0, 0]).map((v) => -v); // (what a place in game metres is short of its place on the plan)
const S = villageShape(LAYOUT);
const c = S.carPark;
const { entry } = c;
const heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
const h = heights.heightAt;
const bays = carParkBays(c.maxX - c.minX, c.maxZ - c.minZ, [entry.minX - c.minX, entry.maxX - c.minX]);
const badge = bays.find((b) => b.disabled);
const inWorld = (b) => ({ minX: c.minX + b.x, maxX: c.minX + b.x + b.w, minZ: c.minZ + b.z, maxZ: c.minZ + b.z + b.d });
const door = { x: S.pub.x, z: S.pub.outer.maxZ };
const edge = carParkEdgeOf(S);
const solids = carParkSolids(S);
const overlap = (a, b, m = 0) => a.minX < b.maxX + m && a.maxX > b.minX - m && a.minZ < b.maxZ + m && a.maxZ > b.minZ - m;
const inside = (r, p, m = 0) => p.x > r.minX - m && p.x < r.maxX + m && p.z > r.minZ - m && p.z < r.maxZ + m;
const steps = (a, b, by) => Array.from({ length: Math.round((b - a) / by) + 1 }, (_, i) => a + i * by);

describe('the pavement by the car park\'s way in', () => {
  const blocks = pavementBlocks(LAYOUT, h).map(({ corners }) => ({
    corners, minX: Math.min(...corners.map((p) => p[0])), maxX: Math.max(...corners.map((p) => p[0])), z: corners.reduce((n, p) => n + p[2], 0) / 4,
  })).filter((b) => b.z < S.roadAt((b.minX + b.maxX) / 2, c.maxZ + 6).at.z); // the north side's

  it('runs without a break right up to each side of it, its kerb dropped to the road there, and stops', () => {
    for (const [from, to, edgeX] of [[entry.minX - 6, entry.minX, entry.minX], [entry.maxX, entry.maxX + 6, entry.maxX]]) {
      for (const x of steps(from + 0.02, to - 0.03, 0.05).filter((q) => q < to)) expect(blocks.some((b) => x >= b.minX - 1e-6 && x <= b.maxX + 1e-6), `${x + ox}`).toBe(true);
      const at = blocks.flatMap((b) => b.corners).filter((p) => Math.abs(p[0] - edgeX) < 1e-6);
      expect(at.length).toBeGreaterThanOrEqual(2);
      for (const [x, y, z] of at) {
        expect(y - h(x, z)).toBeLessThan(0.1);
        expect(y - h(x, z)).toBeGreaterThan(0.075); // over the road's edge, so it is the drawn paving you stand on
      }
      const full = blocks.flatMap((b) => b.corners).filter((p) => Math.abs(p[0] - edgeX) > 1 && Math.abs(p[0] - edgeX) < 5);
      for (const [x, y, z] of full) expect(y - h(x, z)).toBeCloseTo(PAVEMENT_LIFT, 2);
    }
    for (const x of steps(entry.minX + 0.05, entry.maxX - 0.05, 0.2)) expect(blocks.some((b) => x > b.minX && x < b.maxX), `${x + ox}`).toBe(false);
  });
});

describe('the bays', () => {
  it('have the disabled one nearest the pub\'s door, 3.6 m wide with its hatched zone', () => {
    const far = (b) => { const r = inWorld(b); return Math.hypot((r.minX + r.maxX) / 2 - door.x, (r.minZ + r.maxZ) / 2 - door.z); };
    expect(bays.filter((b) => b.disabled)).toEqual([badge]);
    expect(badge.w).toBe(BAY.disabledW);
    for (const b of bays) if (b !== badge) expect(far(b), `${b.row} at ${b.x}`).toBeGreaterThan(far(badge));
  });

  it('are where main had them for every car it can park, but for the one the disabled bay took', () => {
    const at = carParkSpots(c).map(({ x, z }) => [Math.round((x - c.minX) * 10) / 10, z < (c.minZ + c.maxZ) / 2 ? 'north' : 'south']);
    const main = [...Array.from({ length: 11 }, (_, i) => [4.6 + 2.4 * i, 'north']), ...[1, 3.4, 5.8, 19.5, 21.9, 24.3].map((x) => [x, 'south'])].map(([x, row]) => [Math.round((x + 1.2) * 10) / 10, row]);
    expect(at).toHaveLength(18);
    expect(at.slice(0, 17)).toEqual(main);
    expect(at[17]).toEqual([3.4, 'north']); // the disabled bay's corner until now: it was the one at 26.7 in the south row
  });

  it('are whole and square, and clear of the wall, the planting and the way in', () => {
    const mouth = { minX: entry.minX, maxX: entry.maxX, minZ: c.maxZ - 6, maxZ: c.maxZ + 5 };
    for (const b of bays) {
      const r = inWorld(b);
      expect([r.maxX - r.minX, r.maxZ - r.minZ].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([b.disabled ? BAY.disabledW : BAY.w, BAY.d]);
      expect(r.minX >= c.minX && r.maxX <= c.maxX && r.minZ >= c.minZ && r.maxZ <= c.maxZ).toBe(true);
      for (const s of [...solids, ...edge.beds, ...edge.kerbs, mouth]) expect(overlap(r, s), `${b.row} at ${b.x}`).toBe(false);
      for (const o of bays) if (o !== b) expect(overlap(inWorld(o), r, -1e-6)).toBe(false);
    }
  });
});

describe('the paint', () => {
  const slabs = bayLines(c, bays);
  const points = (s) => [...s.left, ...s.right];
  const boxOf = (s) => { const p = points(s); return { minX: Math.min(...p.map((q) => q.x)), maxX: Math.max(...p.map((q) => q.x)), minZ: Math.min(...p.map((q) => q.z)), maxZ: Math.max(...p.map((q) => q.z)) }; };
  const isBox = (s) => { const b = boxOf(s); return points(s).every((p) => [b.minX, b.maxX].some((x) => Math.abs(x - p.x) < 1e-9) && [b.minZ, b.maxZ].some((z) => Math.abs(z - p.z) < 1e-9)); };

  it('has a line down both sides of every bay with a bar across its end, all square, and stays on the tarmac', () => {
    const lines = slabs.filter(isBox).map(boxOf);
    for (const b of bays) {
      const r = inWorld(b);
      for (const x of [r.minX, r.maxX]) expect(lines.some((l) => Math.abs((l.minX + l.maxX) / 2 - x) < 1e-6 && l.maxZ - l.minZ > BAY.d - 0.6 && l.minZ < r.minZ + 0.2 && l.maxZ > r.maxZ - 0.2), `${b.row} at ${b.x}`).toBe(true);
      const end = b.row === 'north' ? r.maxZ : r.minZ;
      for (const x of [r.minX, r.maxX]) expect(lines.some((l) => Math.abs((l.minZ + l.maxZ) / 2 - end) < 1e-6 && l.minX <= x && l.maxX >= x && l.maxX - l.minX > 0.3), `${b.row} at ${b.x}`).toBe(true);
    }
    for (const s of slabs) { const b = boxOf(s); expect(b.minX >= c.minX && b.maxX <= c.maxX && b.minZ >= c.minZ && b.maxZ <= c.maxZ).toBe(true); }
  });

  it('hatches the disabled bay beside it on the pub\'s side and behind it, and stands its symbol in the bay', () => {
    const r = inWorld(badge);
    const hatch = slabs.filter((s) => !isBox(s)).map(boxOf);
    const beside = hatch.filter((q) => q.minX > r.minX + BADGE.wide && q.minZ > r.minZ);
    const behind = hatch.filter((q) => q.maxZ < r.minZ);
    expect(beside.length).toBeGreaterThan(5);
    expect(behind.length).toBeGreaterThan(5);
    expect(beside.length + behind.length).toBe(hatch.length);
    const symbol = badgeSymbol(r.minX + BADGE.wide / 2, (r.minZ + r.maxZ) / 2);
    for (const s of symbol) expect(inside({ minX: r.minX + 0.1, maxX: r.minX + BADGE.wide - 0.1, minZ: r.minZ + 0.1, maxZ: r.maxZ - 0.1 }, { x: points(s)[0].x, z: points(s)[0].z })).toBe(true);
    // Its head is at the far end of the bay, as you face it driving in, and its foot to the right of its back as you see it.
    const [head, ...rest] = symbol.map((s) => boxOf(s));
    for (const q of rest) expect(head.maxZ).toBeGreaterThan(q.maxZ);
  });

  it('gives way in the street\'s double line across the way out, at the back of the pavement, and has no arrows', () => {
    const street = S.roadAt((entry.minX + entry.maxX) / 2, c.maxZ + 6).at;
    const line = carParkGiveWay(carParkMouth(c, street, S.roadHalfWidth), S.curb - S.roadHalfWidth).map(boxOf);
    expect(line.length).toBeGreaterThan(8);
    const back = street.z - S.curb;
    for (const q of line) {
      expect(q.maxZ).toBeLessThan(back + 0.02);
      expect(q.minZ).toBeGreaterThan(back - 1.2);
      expect(q.minX).toBeGreaterThan(entry.minX - 0.01);
      expect(q.maxX).toBeLessThan(entry.maxX + 0.01);
    }
    expect(new Set(line.map((q) => q.minZ.toFixed(2))).size).toBe(2); // two rows
    expect(GIVE_WAY).toBeDefined();
    // Nothing painted in the aisle but the bays' ends and the clear space behind the disabled one.
    const aisle = { minX: c.minX, maxX: c.maxX, minZ: c.minZ + BAY.d + 0.4, maxZ: c.maxZ - BAY.d - 0.4 - BADGE.behind };
    for (const s of slabs) expect(overlap(boxOf(s), aisle)).toBe(false);
  });
});

describe('the wall round it', () => {
  it('is closed but for the way in and the way down to the pub', () => {
    const hedge = { minX: c.minX - 0.5, maxX: c.maxX + 0.5, minZ: c.minZ - 1.3, maxZ: c.minZ - 0.5 };
    const shut = [...solids, hedge];
    // Round it a hand at a time on the wall's own line, for the gaps in it.
    const [w, e, n, s] = [edge.piers[0].x, edge.piers[3].x, c.minZ - 0.9, edge.piers[0].z];
    const round = [...steps(w, e, 0.05).map((x) => ({ x, z: s })), ...steps(n, s, 0.05).flatMap((z) => [{ x: w, z }, { x: e, z }]), ...steps(w, e, 0.05).map((x) => ({ x, z: n }))];
    const open = round.filter((p) => !shut.some((r) => inside(r, p, 0.02)));
    expect(open.length).toBeGreaterThan(50);
    for (const p of open) {
      const wayIn = p.z === s && p.x > entry.minX - 0.2 && p.x < entry.maxX + 0.2;
      const toPub = p.x === e && p.z > edge.way.minZ - 0.1 && p.z < edge.way.maxZ + 0.1;
      expect(wayIn || toPub, `${p.x + ox}, ${p.z + oz}`).toBe(true);
    }
  });

  it('and its shrubs are low by the way in, so who waits at the line sees along the street', () => {
    for (const s of edge.shrubs) {
      const off = Math.max(entry.minX - s.x, s.x - entry.maxX);
      expect(s.h).toBeLessThan(off < 4 ? 0.51 : 0.85);
    }
    // From a car's driver's seat, 2 m behind the line, to the middle of each half of the street 30 m either way: past the wall's ends and the board.
    const street = S.roadAt((entry.minX + entry.maxX) / 2, c.maxZ + 6).at;
    const eye = { x: (entry.minX + entry.maxX) / 2 + 2.2, z: street.z - S.curb - 2.1 };
    for (const [dx, dz] of [[-30, -1.1], [30, 1.1]]) {
      for (const t of steps(0, 1, 0.005)) {
        const p = { x: eye.x + dx * t, z: eye.z + (S.roadAt(eye.x + dx, street.z).at.z + dz - eye.z) * t };
        const hit = solids.find((r) => inside(r, p));
        if (hit) expect(h(p.x, p.z) + 0.95, `${p.x + ox}, ${p.z + oz}`).toBeLessThan(h(eye.x, eye.z) + 1.2 + (h(eye.x + dx, street.z) + 1 - h(eye.x, eye.z) - 1.2) * t);
      }
    }
  });
});

describe('getting about it', () => {
  // Every bay but the disabled one full, the kerbs, the wall, and the pavement where it stands at its full height.
  const low = S.crossing.map((q) => q.run.filter((s) => s.lift === PAVEMENT_LIFT).map((s) => s.kerb[0]));
  const walks = [{ minX: -Infinity, maxX: Math.max(...low[0]), sign: -1 }, { minX: Math.min(...low[1]), maxX: Infinity, sign: 1 }];
  const kerbs = [...edge.kerbs, ...bays.filter((b) => !b.disabled).map(inWorld).map((r) => ({ minX: r.minX + 0.2, maxX: r.maxX - 0.2, minZ: r.minZ + 0.2, maxZ: r.maxZ - 0.2 }))];
  const hitBy = (x, z) => {
    const p = { x: x - ox, z: z - oz };
    const hit = [...solids, ...kerbs].find((r) => inside(r, p));
    if (hit) return `a solid at ${hit.minX + ox}, ${hit.minZ + oz}`;
    const street = S.roadAt(p.x, p.z).at;
    const off = street.z - p.z;
    return off > S.roadHalfWidth + 0.15 && off < S.curb - 0.15 && walks.some((w) => p.x > w.minX && p.x < w.maxX) ? 'the pavement' : null;
  };
  const WAY = [[944.5, 720.4], [945.6, 717], [944.6, 712], [942.4, 706.5], [941.6, 702.5], [942.6, 698.8], [946, 697.2], [949.4, 698.4], [950, 701.8], [947.8, 705.5], [946.8, 710], [946.2, 714], [946.2, 718.4], [948.4, 721.6], [954, 722], [960, 721]];
  for (const what of ['car', 'the Hartley and the bale trailer']) {
    it(`${what} drives in, round and out again with every other bay full`, () => {
      expect(driveThrough(DRIVEN[what], [928, 720, 0], WAY, hitBy).i).toBe(WAY.length - 1);
    });
  }
  it('a car drives into the disabled bay and nothing is in its hatched zone', () => {
    const r = inWorld(badge);
    const [x, z] = [r.minX + BADGE.wide / 2 + ox, r.maxZ + oz];
    const way = [[x - 4, 698], [x - 1, 699], [x + 0.2, 702], [x, 706], [x, z - 1]];
    expect(driveThrough(DRIVEN.car, [x - 13, 698, 0], way, hitBy).i).toBe(way.length - 1);
  });
});

describe('as it is built', () => {
  let scene;
  const boxes = [];
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildVillage } = await import('../src/world/villageProps.ts');
    scene = new THREE.Scene();
    buildVillage({ ...headlessContext(), scene, layout: LAYOUT, heights, fixedBox: (x, y, z, hx, hy, hz, yaw = 0) => void boxes.push({ x, y, z, hx, hy, hz, yaw }) });
    scene.updateMatrixWorld(true);
  });
  afterAll(() => vi.unstubAllGlobals());

  /** How near the pub's door a walker gets from beside the disabled bay, over a 10 cm grid of `all`, past every collider that stands from the knee up there and `shut`, on ground no steeper than `slope`. */
  const walk = (all, slope, shut = []) => {
    const step = 0.1;
    const key = (i, k) => `${i},${k}`;
    const free = (x, z) => {
      const y = h(x, z);
      return !shut.some((r) => inside(r, { x, z }, 0.32)) && !boxes.some((b) => {
        if (b.y + b.hy < y + 0.35 || b.y - b.hy > y + 1.7) return false;
        const [dx, dz] = [x - b.x, z - b.z];
        const [u, w] = [dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw), dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)];
        return Math.abs(u) < b.hx + 0.32 && Math.abs(w) < b.hz + 0.32;
      });
    };
    const start = [c.minX + badge.x + badge.w - 0.6, c.minZ + badge.z - 0.6];
    const todo = [[0, 0]];
    const seen = new Set([key(0, 0)]);
    let near = Infinity;
    for (const [i, k] of todo) {
      const [x, z] = [start[0] + i * step, start[1] + k * step];
      near = Math.min(near, Math.hypot(x - door.x, z - door.z));
      if (near < 0.9) break;
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [p, q] = [i + di, k + dk];
        const [a, b] = [start[0] + p * step, start[1] + q * step];
        if (seen.has(key(p, q)) || a < all.minX || a > all.maxX || b < all.minZ || b > all.maxZ) continue;
        if (Math.abs(h(a, b) - h(x, z)) > step * slope || !free(a, b)) continue;
        seen.add(key(p, q));
        todo.push([p, q]);
      }
    }
    return near;
  };

  it('you can walk from the disabled bay to the pub\'s door, down the way through the wall', () => {
    expect(walk({ minX: c.minX + badge.x, maxX: door.x + 2, minZ: c.minZ + badge.z - 3, maxZ: c.maxZ + 0.4 }, Math.tan(40 * (Math.PI / 180)))).toBeLessThan(0.9);
  });

  it('and without the steps, out by the way in and along the pavement, on nothing steeper than 1 in 5', () => {
    const all = { minX: entry.minX, maxX: door.x + 3, minZ: c.minZ + badge.z - 5, maxZ: c.maxZ + 6.6 };
    expect(walk(all, 0.2, [{ ...edge.way, maxX: edge.way.minX + 1 }])).toBeLessThan(0.9);
  });

  it('draws no two faces of its own in one plane', () => {
    const wrong = [];
    let seen = 0;
    for (const name of ['car-park-edge', 'car-park-ground']) scene.traverse((o) => {
      if (o.name !== name) return;
      seen++;
      wrong.push(...coplanarOverlaps(o, { textured: true, minArea: 0.005, skip: (m) => m.material?.isMeshLambertMaterial }).filter((q) => !(q.axis === 1 && q.dir === -1)).slice(0, 3).map((q) => [name, q]));
    });
    expect(seen).toBe(2);
    expect(wrong).toEqual([]);
  });

  it('stands nothing up through the flags where the pavement\'s ends meet the rest of it', () => {
    const ground = scene.getObjectByName('car-park-ground');
    for (const { run, meets } of S.crossing) {
      const s = meets === 'first' ? run[0] : run[run.length - 1];
      const by = meets === 'first' ? 1 : -1; // towards the way in
      for (const t of steps(0.1, 0.9, 0.1)) {
        const [x, z] = [s.kerb[0] + (s.back[0] - s.kerb[0]) * t, s.kerb[1] + (s.back[1] - s.kerb[1]) * t];
        // From under the ground there, along the pavement and out past its end: an upright face across it would stop the ray, whichever way it looks.
        for (const from of [[x + by * 0.2, by * -1], [x - by * 0.2, by]]) {
          const hits = new THREE.Raycaster(new THREE.Vector3(from[0], h(x, z) + 0.12, z), new THREE.Vector3(from[1], 0, 0), 0, 0.4).intersectObject(ground, true);
          expect(hits.filter((q) => Math.abs(q.face.normal.x) > 0.7), `${x + ox}, ${z + oz}`).toEqual([]);
        }
      }
    }
  });

  it('lays every step of the way to the pub over the ground, each lower than the last', () => {
    const ground = scene.getObjectByName('car-park-ground');
    const z = (edge.way.minZ + edge.way.maxZ) / 2;
    let last = Infinity;
    for (let i = 0; i + 1 < edge.treads.length; i++) {
      const x = (edge.treads[i] + edge.treads[i + 1]) / 2;
      const [hit] = new THREE.Raycaster(new THREE.Vector3(x, h(x, z) + 1, z), new THREE.Vector3(0, -1, 0), 0, 2).intersectObject(ground, true);
      expect(hit, `${x + ox}`).toBeDefined();
      expect(hit.point.y - h(x, z), `${x + ox}`).toBeGreaterThan(0.02);
      expect(hit.point.y - h(x, z), `${x + ox}`).toBeLessThan(0.16);
      expect(hit.point.y).toBeLessThan(last + 0.01);
      last = hit.point.y;
    }
  });
});

describe('a farm saved before the wall', () => {
  it('has what lay where the wall, a shrub or the board stands now put clear of it, once, and what lay in a bay or on the way to the pub where it was', () => {
    for (const r of solids) {
      const p = { x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 };
      const save = { bales: [['b1', p.x, p.z, 0.4, -24]], lostThings: { lying: { cap: { ...p, yaw: 1 } } } };
      clearMoved(save, S, h);
      const [, x, z] = save.bales[0];
      for (const q of [{ x, z }, save.lostThings.lying.cap]) expect(solids.some((s) => inside(s, q)), `${p.x + ox}, ${p.z + oz}`).toBe(false);
      const once = structuredClone(save);
      expect(clearMoved(save, S, h)).toEqual(once);
    }
    const way = { x: (edge.way.minX + edge.way.maxX) / 2, z: (edge.way.minZ + edge.way.maxZ) / 2 };
    for (const p of [way, { x: c.minX + badge.x + 1, z: c.minZ + badge.z + 2 }]) {
      const save = { lostThings: { lying: { cap: { ...p, yaw: 1 } } } };
      expect(clearMoved(structuredClone(save), S, h)).toEqual(save);
    }
  });
});
