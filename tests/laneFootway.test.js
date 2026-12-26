import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT, fromPlan } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { frontDoorX, gardenHedges, houseToWorld, noFootwaySigns, pavementBlocks, villageShape, FRONT_GARDEN } from '../src/world/village.ts';
import { frontGardenPosts, laneHouseSolids } from '../src/world/villagePlaces.ts';
import { laneGarden } from '../src/world/laneGardens.ts';
import { neighbourLandShape } from '../src/world/neighbourLand.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createBrook } from '../src/world/brook.ts';
import { LANE_BRIDGE_WALL } from '../src/world/laneBridge.ts';
import { FOOTWAY } from '../src/world/laneFootway.ts';
import { NO_FOOTWAY_SIGN, plateLetters, plateYards, walkerOutlines, whiteTriangle } from '../src/world/footwaySignFace.ts';
import { clearMoved } from '../src/farm/garageMoved.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The lane's three houses brought down to the bridge (#1520), with the footway past them, the signs for the stretch over the bridge that has none, and the
// neighbour's hedge back where they were.
const [ox, oz] = fromPlan([0, 0]).map((v) => -v);
const S = villageShape(LAYOUT);
const net = roadNetwork(LAYOUT);
const h = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).heightAt;
const lane = LAYOUT.publicLane;
const way = S.laneWay;
/** The bridge's own ends: its brook's middle at the lane, and the piers its walls end on. */
const bridge = { z: createBrook(LAYOUT).zAt(lane.x), half: LANE_BRIDGE_WALL.reach + LANE_BRIDGE_WALL.pier / 2 };
const houses = S.laneBuildings.filter((b) => ['l1', 'l2', 'l3'].includes(b.id));
const signs = noFootwaySigns(S);
const at = (x, z) => ({ x: x - ox, z: z - oz });
const steps = (a, b, by) => Array.from({ length: Math.round((b - a) / by) + 1 }, (_, i) => a + i * by);
const inside = (r, p, m = 0) => p.x > r.minX - m && p.x < r.maxX + m && p.z > r.minZ - m && p.z < r.maxZ + m;

/** Every collider and piece the village stands, built on the farm's ground. */
async function built() {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildVillage } = await import('../src/world/villageProps.ts');
  const boxes = [];
  const scene = new THREE.Scene();
  buildVillage({ scene, layout: LAYOUT, heights: { heightAt: h }, fixedBox: (...b) => void boxes.push(b), random: () => 0.5, laneTexture: () => fakeCanvas() });
  vi.unstubAllGlobals();
  scene.updateMatrixWorld(true);
  return { scene, boxes };
}

describe('the footway from the village sign to the street', () => {
  it('runs from the village sign to the bridge and from the bridge to the street without a break, against the lane, with the one gap the bridge\'s, from a stride short of one pier to a stride past the other', () => {
    const rows = [way.run, ...S.corner.footway];
    for (const run of rows) for (const [i, b] of run.entries()) {
      if (!i) continue;
      const a = run[i - 1];
      expect(Math.hypot(b.kerb[0] - a.kerb[0], b.kerb[1] - a.kerb[1])).toBeLessThan(1.6);
      expect(Math.abs(b.lift - a.lift)).toBeLessThan(0.05); // no step along it
    }
    expect(way.box.minX - (lane.x + lane.halfWidth)).toBeLessThan(0.05);
    const village = LAYOUT.village.approach.signs.find((s) => s.kind === 'village' && s.z < bridge.z);
    expect(way.run[0].kerb[1] - village.z).toBeGreaterThan(0);
    expect(way.run[0].kerb[1] - village.z).toBeLessThan(3);
    const gap = S.corner.footwayBox.minZ - way.box.maxZ;
    expect(gap).toBeGreaterThan(0);
    for (const short of [bridge.z - bridge.half - way.box.maxZ, S.corner.footwayBox.minZ - bridge.z - bridge.half]) {
      expect(short).toBeGreaterThan(0.5);
      expect(short).toBeLessThan(1.5);
    }
    expect(gap).toBeLessThan(2 * bridge.half + 3);
    // The same kerb line and the same width each side of the bridge.
    const south = S.corner.footway[0].find((s) => s.share === undefined);
    expect(south.kerb[0]).toBeCloseTo(way.box.minX, 6);
    expect(south.back[0]).toBeCloseTo(way.box.maxX, 6);
  });

  it('narrows to nearly nothing over its last 2 m at each of its three loose ends, its back edge coming in to the road\'s as the kerb drops, and nowhere else', () => {
    const wide = way.box.maxX - way.box.minX;
    const across = (s) => Math.hypot(s.back[0] - s.kerb[0], s.back[1] - s.kerb[1]);
    const north = S.corner.footway[0];
    for (const [name, run] of [['the village sign', way.run], ['north of the bridge', [...way.run].reverse()], ['south of it', north]]) {
      expect(across(run[0]), name).toBeLessThan(0.15);
      expect(across(run[0]), name).toBeGreaterThan(0.05); // a kerb's width, so there is no needle of paving
      const [end] = run[0].kerb.slice(1);
      for (const [i, s] of run.entries()) {
        const d = Math.abs(s.kerb[1] - end);
        expect(s.kerb[0], name).toBeCloseTo(way.box.minX, 6); // the kerb runs on straight
        if (i) expect(across(s), name).toBeGreaterThanOrEqual(across(run[i - 1]) - 1e-9);
        if (d > 5) break;
        expect(across(s), `${name}, ${d.toFixed(1)} m in`).toBeCloseTo(d >= FOOTWAY.taper ? wide : across(run[0]) + ((wide - across(run[0])) * d) / FOOTWAY.taper, 6);
      }
    }
    for (const s of [...S.corner.footway[1], ...S.corner.footway[2]]) expect(s.share).toBeUndefined();
  });

  it('is only as wide there underfoot as it is drawn: the verge closes in behind it, and what it is solid with has the same edge', () => {
    const blocks = pavementBlocks(LAYOUT, h);
    const tip = way.run.at(-1);
    const [half, mid] = [way.box.minX + 0.4, tip.kerb[1] - 0.5]; // half a metre from its end it is about 0.5 m wide
    expect(way.away(half, mid)).toBe(0);
    expect(way.away(way.box.maxX - 0.2, mid)).toBeGreaterThan(0.6);
    expect(S.tarmacAt(way.box.maxX - 0.2, mid)).toBe(0);
    expect(S.corner.footwayAway(way.box.maxX - 0.2, S.corner.footwayBox.minZ + 0.5)).toBeGreaterThan(0.6);
    expect(way.away(way.box.maxX - 0.2, way.box.minZ + 0.5)).toBeGreaterThan(0.6);
    expect(way.away(way.box.maxX - 0.05, way.box.maxZ - FOOTWAY.taper - 0.1)).toBe(0);
    const ends = blocks.filter(({ corners }) => corners.every(([, , z]) => z > tip.kerb[1] - 0.41 && z <= tip.kerb[1] + 1e-6 && z < bridge.z) && corners.every(([x]) => x < way.box.maxX + 0.01 && x > way.box.minX - 0.01));
    expect(ends).toHaveLength(1);
    expect(Math.max(...ends[0].corners.map(([x]) => x))).toBeLessThan(way.box.minX + 0.5);
  });

  it('has no flag, edging or kerb drawn past its edge at a loose end, and each flag cut there, not squeezed', async () => {
    const { scene } = await built();
    const meshes = [];
    scene.getObjectByName('village-approach')?.traverse((o) => { if (o.isMesh) meshes.push(o); });
    if (!meshes.length) scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const ray = new THREE.Raycaster();
    const top = (x, z) => {
      ray.set(new THREE.Vector3(x, h(x, z) + 0.5, z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObjects(meshes, false).find((q) => q.point.y > h(x, z) + 0.02);
    };
    for (const d of [0.3, 0.7, 1.1, 1.5]) for (const z of [way.box.minZ + d, way.box.maxZ - d]) {
      const width = (way.box.maxX - way.box.minX) * (FOOTWAY.tip + (1 - FOOTWAY.tip) * (d / FOOTWAY.taper));
      expect(top(way.box.minX + width - 0.04, z), `inside, ${d} m from the end`).toBeDefined();
      expect(top(way.box.minX + width + 0.06, z), `past it, ${d} m from the end`).toBeUndefined();
    }
  });

  it('drops its kerb at the sign and at both ends by the bridge, stands at one height between, and is a solid pavement as the street\'s is', () => {
    for (const s of [way.run[0], way.run.at(-1), S.corner.footway[0][0]]) expect(s.lift).toBe(FOOTWAY.dropped);
    for (const s of way.run) if (s.kerb[1] > way.box.minZ + FOOTWAY.drop && s.kerb[1] < way.box.maxZ - FOOTWAY.drop) expect(s.lift).toBeCloseTo(FOOTWAY.lift, 9);
    const blocks = pavementBlocks(LAYOUT, h);
    for (const z of steps(way.box.minZ + 0.213, way.box.maxZ - 0.2, 0.5)) {
      const over = blocks.filter(({ corners }) => inside({ minX: Math.min(...corners.map((c) => c[0])), maxX: Math.max(...corners.map((c) => c[0])), minZ: Math.min(...corners.map((c) => c[2])), maxZ: Math.max(...corners.map((c) => c[2])) }, { x: way.box.minX + Math.min(0.8, 0.1 + 0.5 * Math.min(z - way.box.minZ, way.box.maxZ - z)), z }));
      expect(over.length, `plan z ${z + oz}`).toBeGreaterThan(0);
    }
  });

  it('meets each house\'s path, which runs from its door through its gate to the footway\'s back edge with no gap', async () => {
    const { scene } = await built();
    const paving = [];
    scene.traverse((o) => { if (o.isMesh && inside({ minX: 909 - ox, maxX: 923 - ox, minZ: 568 - oz, maxZ: 645 - oz }, { x: o.getWorldPosition(new THREE.Vector3()).x, z: o.getWorldPosition(new THREE.Vector3()).z }, 60)) paving.push(o); });
    const ray = new THREE.Raycaster();
    for (const b of houses) {
      const doorX = frontDoorX(b);
      const reach = b.x - way.box.maxX;
      let missed = 0;
      for (const d of steps(b.halfZ + 1, reach - 0.1, 0.33)) {
        const p = houseToWorld(b, doorX + 0.3, d);
        ray.set(new THREE.Vector3(p.x, h(p.x, p.z) + 0.6, p.z), new THREE.Vector3(0, -1, 0));
        const [hit] = ray.intersectObjects(paving, false).filter((q) => q.point.y > h(p.x, p.z) - 0.01);
        missed = hit ? 0 : missed + 1;
        expect(missed, `${b.id} ${d.toFixed(1)} m out`).toBeLessThan(2); // (one may fall in the joint between two flags)
        if (hit) expect(hit.point.y - h(p.x, p.z), `${b.id} ${d.toFixed(1)} m out`).toBeLessThan(0.2);
      }
      // The last flag ends at the footway, at its height.
      const last = houseToWorld(b, doorX + 0.3, reach - 0.25);
      ray.set(new THREE.Vector3(last.x, h(last.x, last.z) + 0.6, last.z), new THREE.Vector3(0, -1, 0));
      const [hit] = ray.intersectObjects(paving, false);
      expect(hit.point.y - h(last.x, last.z), b.id).toBeGreaterThan(FOOTWAY.lift - 0.05);
      expect(hit.point.y - h(last.x, last.z), b.id).toBeLessThan(FOOTWAY.lift + 0.02);
    }
  });
});

describe('the signs for the stretch with no footway', () => {
  it('stand one on each way up to the bridge, on the driver\'s left, facing them, 45 to 60 m before the gap, and give it to the nearest 5 yards', () => {
    expect(signs).toHaveLength(2);
    const [north, south] = signs;
    const gap = S.corner.footwayBox.minZ - way.box.maxZ;
    for (const s of signs) {
      expect(s.yards).toBe(plateYards(gap));
      expect(Math.abs(s.yards * 0.9144 - gap)).toBeLessThan(2.3); // half of 5 yards
      expect(Math.abs(s.x - lane.x)).toBeGreaterThan(lane.halfWidth + 0.5);
      expect(net.onCarriageway(s.x, s.z)).toBeNull();
    }
    expect(north.x).toBeGreaterThan(way.box.maxX); // behind the footway: driving south, the left is east
    expect(Math.cos(north.yaw)).toBeCloseTo(-1, 6);
    expect(way.box.maxZ - north.z).toBeGreaterThanOrEqual(45);
    expect(way.box.maxZ - north.z).toBeLessThan(60);
    expect(south.x).toBeLessThan(lane.x - lane.halfWidth);
    expect(Math.cos(south.yaw)).toBeCloseTo(1, 6);
    expect(south.z - S.corner.footwayBox.minZ).toBeGreaterThanOrEqual(45);
    expect(south.z - S.corner.footwayBox.minZ).toBeLessThan(60);
  });

  it('is seen by its driver from 40 m with nothing between, not a sign, a hedge, a wall or a tree', () => {
    const things = farmPlacements(LAYOUT).filter((t) => t.solid !== false && Math.abs(t.x - lane.x) < 60 && !signs.some((s) => Math.hypot(s.x - t.x, s.z - t.z) < 0.01));
    for (const s of signs) {
      const down = Math.cos(s.yaw) < 0; // the driver goes south, on the lane's east half
      for (const back of [40, 30, 20]) {
        const eye = { x: lane.x + (down ? 1.2 : -1.2), z: s.z + (down ? -back : back) };
        for (const e of [-0.35, 0, 0.35]) for (const t of steps(0.01, 0.97, 0.01)) {
          const p = { x: eye.x + (s.x + e - eye.x) * t, z: eye.z + (s.z - eye.z) * t };
          for (const o of things) {
            const xs = o.corners.map((c) => c[0]);
            const zs = o.corners.map((c) => c[1]);
            expect(inside({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }, p), `${o.name} from ${back} m`).toBe(false);
          }
        }
      }
    }
  });

  it('shows the adult and child of diagram 544.1 inside its triangle and "No footway / for 15 yds" on its plate, and gives a gap to the nearest 5 yards', () => {
    expect([13.5, 11, 16.5, 22].map(plateYards)).toEqual([15, 10, 20, 25]);
    const letters = plateLetters(15);
    expect([0, 1].map((line) => letters.filter((l) => l.line === line).map((l) => l.letter).join(''))).toEqual(['Nofootway', 'for15yds']);
    const { wide, high, edge } = NO_FOOTWAY_SIGN.plate;
    for (const [x, y] of letters.flatMap((l) => l.outlines.flat())) {
      expect(Math.abs(x)).toBeLessThan(wide / 2 - edge);
      expect(y > edge && y < high - edge, `${y}`).toBe(true);
    }
    expect(() => plateLetters(23)).toThrow(); // it has the figures for what it is asked, and says so
    const people = walkerOutlines();
    expect(people.length).toBeGreaterThanOrEqual(2);
    const white = whiteTriangle();
    const within = ([x, y]) => white.every(([ax, ay], i) => { const [bx, by] = white[(i + 1) % 3]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0; });
    for (const p of people.flat()) expect(within(p), `${p}`).toBe(true);
  });
});

describe('the lane\'s houses stand on the ground by the bridge', () => {
  it('have each floor, step, hedge and gatepost down to the ground there, and none of their gardens floats', async () => {
    const { boxes } = await built();
    for (const b of houses) {
      const base = Math.min(...[[b.outer.minX, b.outer.minZ], [b.outer.maxX, b.outer.minZ], [b.outer.minX, b.outer.maxZ], [b.outer.maxX, b.outer.maxZ]].map(([x, z]) => h(x, z)));
      const walls = boxes.filter(([x, , z]) => inside(b.outer, { x, z }));
      expect(walls.length, b.id).toBeGreaterThan(0);
      expect(Math.min(...walls.map(([, y, , , hy]) => y - hy)), b.id).toBeLessThan(base + 0.05);
      // Each piece of its hedges, solid from the ground at its middle (or under it) up.
      const plot = { minX: b.x - 14.5, maxX: b.outer.maxX + 7, minZ: b.plot.minZ, maxZ: b.plot.maxZ };
      const pieces = boxes.filter(([x, , z, hx, , hz]) => inside(plot, { x, z }) && !inside(b.outer, { x, z }, 0.1) && Math.min(hx, hz) === 0.4);
      expect(pieces.length, b.id).toBeGreaterThan(gardenHedges(b, S.gardenDepth(b)).length);
      for (const [x, y, z, , hy] of pieces) {
        expect(y - hy - h(x, z), `${b.id} at ${x + ox}, ${z + oz}`).toBeLessThan(0.02);
        expect(y + hy - h(x, z)).toBeGreaterThan(1);
      }
    }
  });

  it('overlap nothing: not each other, a garden, a tree, a hedge, a sign, the footway or the brook\'s bank', () => {
    const plots = houses.map((b) => ({ id: b.id, minX: b.x - 13.2, maxX: b.outer.maxX + 6.5, minZ: b.plot.minZ, maxZ: b.plot.maxZ }));
    for (const [i, a] of plots.entries()) {
      for (const b of plots.slice(i + 1)) expect(a.maxZ <= b.minZ + 1e-6 || a.minZ >= b.maxZ - 1e-6, `${a.id} ${b.id}`).toBe(true);
      expect(a.minX).toBeGreaterThan(way.box.maxX);
      for (const s of [...signs, ...LAYOUT.village.approach.signs]) expect(inside(a, s, 0.3), a.id).toBe(false);
    }
    const trees = farmPlacements(LAYOUT).filter((t) => t.kind === 'tree' && !t.house); // (a house's own garden trees are in its garden: #1516)
    for (const t of trees) for (const p of plots) expect(inside(p, t, 0.5), `${t.name} in ${p.id}`).toBe(false);
    for (const [x, z] of [[923, 606], [953, 585], [959, 633], [985, 612]]) { // the four hedgerow trees that were by the old garage: any still there is clear of them
      for (const t of trees.filter((q) => Math.hypot(q.x + ox - x, q.z + oz - z) < 3)) for (const p of plots) expect(inside(p, t, 3)).toBe(false);
    }
    // Her new hedge, and the bridge's bank, which starts at plan z 642.
    for (const s of neighbourLandShape(LAYOUT).stretches.filter((q) => q.own)) for (const p of plots) expect(s.x - s.hx < p.maxX && s.x + s.hx > p.minX && s.z - s.hz < p.maxZ && s.z + s.hz > p.minZ).toBe(false);
    for (const p of plots) expect(p.maxZ + oz).toBeLessThan(642);
  });

  it('has a gate opposite each door, wide enough to walk through, onto its path', () => {
    for (const b of houses) {
      const { gate } = frontGardenPosts(b);
      const door = frontDoorX(b);
      expect(gate[0].x).toBeLessThan(door);
      expect(gate[1].x).toBeGreaterThan(door);
      expect(Math.abs(gate[1].x - gate[0].x)).toBeCloseTo(2 * FRONT_GARDEN.gap, 6);
    }
  });
});

describe('a farm saved while the lane\'s houses stood up by the small farm', () => {
  it('has what was left where they stand now, and in the neighbour\'s new hedge, put beside it on the ground, and everything else where it was', () => {
    const hedges = neighbourLandShape(LAYOUT).stretches.filter((s) => s.own).map((s) => ({ minX: s.x - s.hx, maxX: s.x + s.hx, minZ: s.z - s.hz, maxZ: s.z + s.hz }));
    const solid = [...laneHouseSolids(S), ...hedges];
    const [indoors, hedge, hers, clear, away] = [at(927, 606), at(914.3, 580), at(912.8, 500), at(918, 590), at(960, 540)];
    const save = {
      bales: [['b1', indoors.x, indoors.z, 0.4, -24], ['b2', away.x, away.z, 0.4, -24]],
      lostThings: { lying: { cap: { ...hedge, yaw: 1 }, glove: { ...hers, yaw: 0 } } },
      keys: { keys: { bruin: { at: 'grass', ...indoors }, pip: { at: 'board' } } },
      tools: { tools: { spanner: { place: 'ground', ...clear, y: h(clear.x, clear.z) + 1.2, yaw: 0 }, hammer: { place: 'ground', ...away, y: h(away.x, away.z) + 0.02, yaw: 0 } } },
    };
    const kept = structuredClone(save);
    clearMoved(save, S, h, hedges);
    const { cap, glove } = save.lostThings.lying;
    for (const p of [{ x: save.bales[0][1], z: save.bales[0][2] }, cap, glove, save.keys.keys.bruin]) expect(solid.some((r) => inside(r, p)), JSON.stringify(p)).toBe(false);
    expect(save.bales[0].slice(3)).toEqual(kept.bales[0].slice(3));
    expect(save.bales[1]).toEqual(kept.bales[1]);
    expect(save.tools.tools.spanner).toMatchObject({ ...clear, y: null }); // laid on the ground as it is now
    expect(save.tools.tools.hammer).toEqual(kept.tools.tools.hammer);
    expect(save.keys.keys.pip).toEqual({ at: 'board' });
    const once = structuredClone(save);
    expect(clearMoved(save, S, h, hedges)).toEqual(once); // and a second morning moves nothing more
  });

  it('leaves what was put down on a lane house\'s back lawn and on the path round to it where it is, and puts what lies in a hedge or under its shed clear (#2323)', () => {
    expect(houses.map((b) => b.id)).toEqual(['l1', 'l2', 'l3']);
    const solid = laneHouseSolids(S);
    const kinds = [];
    const swept = (p) => {
      const save = { bales: [], lostThings: { lying: { cap: { ...p, yaw: 0 } } } };
      clearMoved(save, S, h);
      return save.lostThings.lying.cap;
    };
    for (const b of houses) {
      const { inner, house, flags, things } = laneGarden(b, S.gardenDepth(b));
      const lawn = houseToWorld(b, (house.minX + house.maxX) / 2, (house.minZ + inner.minZ) / 2 + 0.6);
      const walk = flags.find((f) => !f.level && (f.r.minX >= house.maxX || f.r.maxX <= house.minX)).r; // from the front path round to the bins and the back
      const round = houseToWorld(b, (walk.minX + walk.maxX) / 2, (walk.minZ + walk.maxZ) / 2);
      for (const p of [lawn, round]) expect(swept(p), `${b.id} at ${p.x + ox}, ${p.z + oz}`).toEqual({ ...p, yaw: 0 });
      kinds.push(...things.map((t) => t.kind));
      for (const q of [...gardenHedges(b, S.gardenDepth(b)), ...things]) {
        const p = houseToWorld(b, q.x, q.z);
        expect(solid.some((r) => inside(r, p)), b.id).toBe(true);
        expect(solid.some((r) => inside(r, swept(p))), `${b.id} from ${p.x}, ${p.z}`).toBe(false);
      }
    }
    expect(kinds).toContain('shed');
  });
});
