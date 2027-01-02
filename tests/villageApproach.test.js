import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { quickRays } from './helpers/rays.js';
import { LAYOUT } from '../src/world/layout.ts';
import { fromPlan, NEIGHBOUR_LAND_PLAN } from '../src/world/layout.ts';
import { villageShape, streetLimitSigns, approachSignSpecs, gardenHedges, hedgeCorners } from '../src/world/village.ts';
import { distantTreeSpots, laneFieldTreeSpots, CLUMP_CLEAR, HEDGE_TREES } from '../src/world/treeSpots.ts';
import { farmPlacements, placementBreaks, placementContext } from '../src/world/farmPlacement.ts';
import { FAR_ROADS } from '../src/world/farLand.ts';
import { patchAt } from '../src/world/patchwork.ts';
import { createFields } from '../src/world/fields.ts';
import { seeded, streamFor } from '../src/world/propStreams.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { carParkBays, BAY } from '../src/world/villageTextures.ts';
import { HOUSE_DESIGNS } from '../src/world/villageHouses.ts';
import { phoneBox } from '../src/world/phoneKioskProps.ts';
import { lampPost, streetBench, villageSignAt, limitPost } from '../src/world/villageFurniture.ts';
import { pillarBox } from '../src/world/villageBuildings.ts';
import { picnicTable } from '../src/world/pubGardenProps.ts';
import { Frame } from '../src/world/villageKit.ts';

// The village's approach on the new farm (#819): the lane's three houses, the small farm, the signs on the lane and the street, and the fixes folded in with them (#536, #537, #539,
// #542, #543): the pavements, the signs, the street furniture, the pub's car park and the houses' designs.

const two = LAYOUT;
const S = villageShape(two);
const V = two.village;
const A = V.approach;
const lane = two.publicLane;
const plan = (x, z) => fromPlan([x, z]);
const inPlanRect = (r, [x0, z0, x1, z1]) => {
  const [a, c] = [plan(x0, z0), plan(x1, z1)];
  return r.minX >= a[0] - 0.01 && r.maxX <= c[0] + 0.01 && r.minZ >= a[1] - 0.01 && r.maxZ <= c[1] + 0.01;
};
const overlap = (a, b, m = 0) => a.minX < b.maxX + m && a.maxX > b.minX - m && a.minZ < b.maxZ + m && a.maxZ > b.minZ - m;
const laneBuildings = S.laneBuildings;
const house = (id) => laneBuildings.find((b) => b.id === id);

describe('the lane\'s approach to Nether Thornby', () => {
  it('stands three houses on the lane\'s east side at plan x 922 to 932 and z 581, 607 and 633, facing the lane', () => {
    for (const [id, z] of [['l1', 581], ['l2', 607], ['l3', 633]]) {
      const b = house(id);
      expect(inPlanRect(b.outer, [921, z - 7, 933, z + 7]), id).toBe(true);
      expect(b.z, id).toBeCloseTo(plan(0, z)[1], 6);
      expect(Math.sin(b.yaw), id).toBeCloseTo(-1, 6); // its front looks west, to the lane
      expect(b.outer.minX, id).toBeGreaterThan(lane.x + lane.halfWidth + 10); // a front garden between it and the lane's tarmac
    }
  });

  it('gives the three a different design each, and the street its own mix of the others', () => {
    expect(A.houses.map((h) => h.design)).toEqual(['gabled', 'thatched', 'bungalow']);
    const designs = new Set(V.cottages.map((c) => c.design ?? 'cottage'));
    for (const d of ['cottage', 'thatched', 'gabled', 'bungalow', 'terrace']) expect(designs.has(d), d).toBe(true);
    for (const c of [...V.cottages, ...A.houses]) if (c.design) expect(HOUSE_DESIGNS).toContain(c.design);
    expect(V.cottages.find((c) => c.design === 'terrace').doors).toHaveLength(3);
  });

  it('puts a small farm at plan x 930 to 984 and z 440 to 480: a stone farmhouse and a barn round a walled yard with its gateway on the lane side', () => {
    expect(inPlanRect(A.farm.yard, [930, 440, 984, 480])).toBe(true);
    const fh = S.laneBuildings.find((b) => b.kind === 'farmhouse');
    const barn = S.laneBuildings.find((b) => b.kind === 'barn');
    expect(fh.wall).toBe('stone');
    expect(barn.wall).toBe('stone');
    for (const b of [fh, barn]) {
      expect(b.outer.minX).toBeGreaterThan(A.farm.yard.minX);
      expect(b.outer.maxX).toBeLessThan(A.farm.yard.maxX);
      expect(b.outer.minZ).toBeGreaterThan(A.farm.yard.minZ);
      expect(b.outer.maxZ).toBeLessThan(A.farm.yard.maxZ);
    }
    expect(overlap(fh.outer, barn.outer, 3)).toBe(false);
    expect(A.farm.gateway.x).toBeCloseTo(A.farm.yard.minX, 6); // in the west wall, on the lane's side
    expect(fh.z).toBeLessThan(barn.z);
    expect(fh.yaw).toBe(0); // the house faces south into the yard
    expect(Math.abs(barn.yaw - Math.PI)).toBeLessThan(1e-6); // the barn's door faces north into it
  });

  it('keeps every building of the approach off the lane, the street, the other buildings, and the neighbour\'s yard and houses', () => {
    for (const b of laneBuildings) {
      expect(b.outer.minX, b.id).toBeGreaterThan(lane.x + lane.halfWidth + 2);
      for (const o of [...S.buildings, ...laneBuildings]) if (o !== b) expect(overlap(b.outer, o.outer, 1.5), `${b.id} ${o.id}`).toBe(false);
      expect(S.roadAt(b.x, b.z).d, b.id).toBeGreaterThan(40); // well north of the street
    }
  });

  it('opens the farm\'s gateway onto a track from the lane, which meets it square in the west wall', () => {
    const track = two.roads.find((r) => r.id === 'farmTrack');
    expect(track.junction).toEqual({ end: 'start', onto: 'lane' });
    const [x0, z0] = track.points[0];
    const [x1, z1] = track.points[track.points.length - 1];
    expect(x0).toBeCloseTo(plan(905, 0)[0], 6);
    expect(x1).toBeCloseTo(A.farm.yard.minX + 1.5, 6); // through the gateway onto the yard's concrete (found testing #1204)
    expect(z1).toBeCloseTo(A.farm.gateway.z, 6);
    expect(z0).toBeCloseTo(z1, 6);
    const net = roadNetwork(two);
    expect(net.road('farmTrack')).toBeTruthy();
    expect(net.onCarriageway((x0 + x1) / 2, z0)?.id ?? 'farmTrack').toBe('farmTrack');
    const lanes = NEIGHBOUR_LAND_PLAN.lines.find((l) => l.x === 912);
    const open = A.farm.gateway.z > plan(0, lanes.to)[1] || lanes.gaps.some(([a, b]) => A.farm.gateway.z > plan(0, a)[1] && A.farm.gateway.z < plan(0, b)[1]);
    expect(open).toBe(true); // the lane's hedge is open here (it stops at z 405, short of the track: #1084)
  });
});

describe('the 30 mph signs and the village sign on the approach, and the 20 inside (#537)', () => {
  const specs = approachSignSpecs(V);
  const limit = specs.filter((s) => !s.village);
  const names = specs.filter((s) => s.village);

  // #1530 stood the 30s before the village sign on each way in, took the ones at the street's A-road end out and paired the street's 20s, facing the traffic
  // coming in: tests/villageSigns.test.js drives each way past them.
  it('stands a 30 on each side of the lane at z 562 and z 805, with a village sign 4 m on from each pair', () => {
    expect(V.approach.limit).toBe(30);
    expect(limit).toHaveLength(4);
    expect(names).toHaveLength(2);
    const at = (z) => specs.filter((s) => Math.abs(s.z - plan(0, z)[1]) < 6 && Math.abs(s.x - plan(905, 0)[0]) < 12);
    expect(at(562)).toHaveLength(3);
    expect(at(805)).toHaveLength(3);
    for (const s of limit) {
      expect(s.front).toBe(30);
      expect(s.back).toBe('national'); // the traffic leaving the village is told the national limit, not 30 or 20
    }
  });

  it('faces each sign at the traffic coming in: north on the north approach, south on the south', () => {
    for (const s of specs.filter((q) => Math.abs(q.z - plan(0, 562)[1]) < 6)) expect(Math.cos(s.yaw)).toBeCloseTo(-1, 6);
    for (const s of specs.filter((q) => Math.abs(q.z - plan(0, 805)[1]) < 6)) expect(Math.cos(s.yaw)).toBeCloseTo(1, 6);
  });

  it('keeps the lane\'s signs on its verges, clear of the tarmac, and the street\'s off the street\'s pavements', () => {
    for (const s of specs) expect(Math.abs(s.x - lane.x), `${s.x}`).toBeGreaterThan(lane.halfWidth + 0.5);
    for (const s of streetLimitSigns(S).filter((q) => !q.repeater)) expect(S.roadAt(s.x, s.z).d).toBeGreaterThan(S.curb);
  });

  it('puts a pair of 20 signs at each end of the street facing the traffic coming in, 30 on the lane end\'s backs and the national limit on the other\'s, and a repeater halfway with 20 both ways, and no others', () => {
    const posts = streetLimitSigns(S);
    expect(posts).toHaveLength(5);
    const west = posts.slice(0, 2);
    const east = posts.slice(2, 4);
    const mid = posts[4];
    for (const p of west) {
      expect(p.front).toBe(20);
      expect(p.back).toBe(30); // onto the lane, which is 30 there
      expect(p.x).toBeLessThan(mid.x);
      expect(Math.sin(p.yaw)).toBeLessThan(-0.99); // its front looks west, at the traffic coming in from the lane
    }
    for (const p of east) {
      expect(p.front).toBe(20);
      expect(p.back).toBe('national');
      expect(p.x).toBeGreaterThan(mid.x);
      expect(Math.sin(p.yaw)).toBeGreaterThan(0.99); // its front looks east, at the traffic coming in from the A-road
    }
    expect(mid.front).toBe(20);
    expect(mid.back).toBe(20);
    for (const p of posts) expect(p.front === 'national', 'nothing facing in shows the national limit').toBe(false);
    expect(V.limit).toBe(20);
  });
});

describe('the village pavements (#536)', () => {
  it('runs along both sides of the street from just past the lane to the street\'s end, clear of every building and garden', () => {
    const road = S.road;
    const hw = S.roadHalfWidth;
    const first = road[16];
    const last = road[road.length - 1];
    expect(first.x - road[0].x).toBeGreaterThan(10);
    expect(last.x).toBeGreaterThan(plan(1230, 0)[0]);
    for (const b of S.buildings) {
      if (b.kind === 'garage') continue;
      for (let i = 16; i < road.length; i++) for (const side of [-1, 1]) {
        const x = road[i].x + -road[i].tz * side * (hw + S.v.road.pavement * 0.5);
        const z = road[i].z + road[i].tx * side * (hw + S.v.road.pavement * 0.5);
        expect(x > b.outer.minX && x < b.outer.maxX && z > b.outer.minZ && z < b.outer.maxZ, `${b.id} at ${i}`).toBe(false);
      }
    }
  });
});

describe('the pub\'s car park (#542)', () => {
  const c = S.carPark;
  const w = c.maxX - c.minX;
  const d = c.maxZ - c.minZ;
  const entry = [c.entry.minX - c.minX, c.entry.maxX - c.minX];
  const bays = carParkBays(w, d, entry);

  it('has standard bays 2.4 m by 4.8 m and a disabled bay 3.6 m wide', () => {
    expect(BAY).toMatchObject({ w: 2.4, d: 4.8, disabledW: 3.6 });
    const disabled = bays.filter((b) => b.disabled);
    expect(disabled).toHaveLength(1);
    expect(disabled[0].w).toBe(3.6);
    for (const b of bays.filter((q) => !q.disabled)) {
      expect(b.w).toBe(2.4);
      expect(b.d).toBe(4.8);
    }
    expect(bays.filter((b) => !b.disabled).length).toBeGreaterThanOrEqual(12);
  });

  it('keeps every bay inside the car park and off the way in, and no two bays overlap', () => {
    for (const b of bays) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(w);
      expect(b.z).toBeGreaterThanOrEqual(0);
      expect(b.z + b.d).toBeLessThanOrEqual(d);
      if (b.row === 'south') expect(b.x + b.w <= entry[0] || b.x >= entry[1], 'the way in').toBe(true);
      for (const o of bays) if (o !== b) expect(b.x < o.x + o.w && b.x + b.w > o.x && b.z < o.z + o.d && b.z + b.d > o.z).toBe(false);
    }
  });
});

/** True if a ray down onto the pair `f` (coplanarOverlaps) meets two faces of `group` within 3 mm of each other. */
function meets(group, f) {
  const out = new THREE.Vector3().setComponent(f.axis, f.dir);
  const ray = new THREE.Raycaster(new THREE.Vector3(...f.at).addScaledVector(out, 0.1), out.clone().negate(), 0, 0.3);
  const hits = ray.intersectObject(group, true).filter((h) => h.object.visible && h.face.normal.clone().transformDirection(h.object.matrixWorld).dot(out) > 0.99);
  return hits.length > 1 && hits[1].distance - hits[0].distance <= 0.003;
}

describe('the new buildings, built', () => {
  let village;
  let scene;
  let villageScene;
  let boxes;
  let villageBoxes;
  let laneBoxes;
  let carsFor;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildVillage } = await import('../src/world/villageProps.ts');
    const make = (seed) => {
      boxes = [];
      scene = new THREE.Scene();
      let s = seed;
      const random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
      const c = { ...headlessContext(), scene, random, layout: two, heights: createTerrainHeight(two, new Track(two.trackPoints)), fixedBox: (x, y, z, hx, hy, hz) => boxes.push({ x, y, z, hx, hy, hz }) };
      return buildVillage(c);
    };
    village = make(1234);
    villageBoxes = boxes;
    villageScene = scene;
    // The lane's fittings too (#1082): their gateways' shut leaves are colliders, and one stood across the small farm's track.
    laneBoxes = [];
    const { buildLaneFittings } = await import('../src/world/laneFittingsProps.ts');
    let s = 99;
    const random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    buildLaneFittings({ ...headlessContext(), scene: new THREE.Scene(), random, layout: two, heights: createTerrainHeight(two, new Track(two.trackPoints)),
      fixedBox: (x, y, z, hx, hy, hz) => void laneBoxes.push({ x, y, z, hx, hy, hz }) });
    carsFor = (seed) => make(seed).cars.map((q) => `${q.kind}${q.colour}${q.bay}`).join();
  });

  it('leaves the farm\'s gateway and its track open, from the lane to the yard: no collider of the village or the lane stands across them (#1082)', () => {
    const gz = A.farm.gateway.z;
    const gx = A.farm.yard.minX;
    const all = [...villageBoxes, ...laneBoxes];
    expect(laneBoxes.length).toBeGreaterThan(0);
    for (const dz of [-1.5, 0, 1.5]) for (let x = plan(905, 0)[0]; x <= gx + 6; x += 0.25) {
      const hit = all.find((b) => Math.abs(x - b.x) < b.hx && Math.abs(gz + dz - b.z) < b.hz);
      expect(hit, `${x} ${gz + dz}`).toBeUndefined();
    }
  });

  it('closes the yard with a wall on its other three sides and both sides of the gateway', () => {
    const y = A.farm.yard;
    const at = (x, z) => boxes.some((b) => Math.abs(x - b.x) < b.hx + 0.05 && Math.abs(z - b.z) < b.hz + 0.05);
    for (let x = y.minX + 1; x < y.maxX; x += 3) {
      expect(at(x, y.minZ), `north ${x}`).toBe(true);
      expect(at(x, y.maxZ), `south ${x}`).toBe(true);
    }
    for (let z = y.minZ + 1; z < y.maxZ; z += 3) {
      expect(at(y.maxX, z), `east ${z}`).toBe(true);
      if (Math.abs(z - A.farm.gateway.z) > 4) expect(at(y.minX, z), `west ${z}`).toBe(true);
    }
  });

  it('parks a different few cars in the pub\'s car park each game, none in the disabled bay', () => {
    expect(carsFor(1)).not.toBe(carsFor(7));
    expect(village.cars).toHaveLength(3);
    const c = S.carPark;
    const disabled = carParkBays(c.maxX - c.minX, c.maxZ - c.minZ, [c.entry.minX - c.minX, c.entry.maxX - c.minX]).find((b) => b.disabled);
    for (const car of village.cars) expect(car.x > c.minX + disabled.x && car.x < c.minX + disabled.x + disabled.w && car.z > c.minZ + disabled.z && car.z < c.minZ + disabled.z + disabled.d).toBe(false);
  });

  // Counted on main before #1077, by building: l1 192, l2 112, l3 55, fh 107, fb 34, the street's cottages 46 to 289 each (1,602), the pub 541 and the shop 166.
  it.each([...S.laneBuildings, ...S.buildings].filter((b) => b.id !== 'garage').map((b) => b.id))('builds village-%s with no two faces in one plane, which flicker (#1077)', (id) => {
    const group = villageScene.getObjectByName(`village-${id}`);
    expect(group).toBeDefined();
    villageScene.updateMatrixWorld(true);
    const fights = coplanarOverlaps(quickRays(group), { gap: 0.003, textured: true });
    const where = (f) => group.worldToLocal(new THREE.Vector3(...f.at)).toArray().map((v) => v.toFixed(3)).join(', '); // in the building's own frame
    expect(fights.slice(0, 5).map((f) => `${f.area.toFixed(5)} m2 at ${where(f)}`), `${fights.length} pairs`).toEqual([]);
  });

  // Counted on main before #2249's build: the garage 155 (217 without the boxes below), the small farm's yard wall 437 and its gate 63, the street's gardens 12 to 45 each (299), its furniture 42, and the
  // village signs 10 and 14. What isn't drawn (the boxes you press a key at) is left out. Some gates, benches and signs stand a degree or two off square, and the count takes a face's
  // place at one corner, so a pair in a garden or the furniture counts if a ray at it meets both faces within 3 mm of each other, which is when they flicker.
  const homes = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 's1', 's2', 's3', 's4', 's5'].map((id) => `village-${id}-garden`);
  it.each(['village-garage', 'village-farm-walls', 'village-farm-gate', 'village-furniture', 'village-sign', ...homes])('builds %s with no two faces in one plane either (#1077)', (name) => {
    const groups = [];
    villageScene.traverse((o) => { if (o.name === name && !o.isMesh) groups.push(o); });
    expect(groups.length).toBe(name === 'village-sign' ? 2 : 1);
    villageScene.updateMatrixWorld(true);
    for (const group of groups) {
      const hidden = [];
      group.traverse((o) => { if (o.isMesh && o.visible && o.material.visible === false) hidden.push(o); });
      for (const o of hidden) o.visible = false;
      const fights = coplanarOverlaps(quickRays(group), { gap: 0.003, textured: true }).filter((f) => (name !== 'village-furniture' && !homes.includes(name)) || meets(group, f));
      for (const o of hidden) o.visible = true;
      const where = (f) => group.worldToLocal(new THREE.Vector3(...f.at)).toArray().map((v) => v.toFixed(3)).join(', ');
      expect(fights.slice(0, 5).map((f) => `${f.area.toFixed(5)} m2 at ${where(f)}`), `${fights.length} pairs`).toEqual([]);
    }
  });

  // Its lengths meet end to end (#2249), and the coping's joint is the wider, so without its ends let out the wall's stone stood in front of the coping's end at each corner.
  it('carries the coping of the small farm\'s yard wall out past its stone at the corners', () => {
    villageScene.updateMatrixWorld(true);
    const walls = villageScene.getObjectByName('village-farm-walls');
    const all = [];
    walls.traverse((o) => { if (o.isMesh) for (let i = 0, p = o.geometry.attributes.position; i < p.count; i++) all.push([p.getX(i), p.getY(i), p.getZ(i)]); });
    const foot = Math.min(...all.map((v) => v[1])) + 0.1;
    const reach = (points, axis, way) => Math.max(...points.map((v) => v[axis] * way));
    const stone = all.filter((v) => v[1] < foot);
    for (const way of [1, -1]) expect(reach(all, 0, way) - reach(stone, 0, way)).toBeGreaterThan(0.02);
  });
});

// Nothing floats (#539, #537): each piece of street furniture is one connected thing, every part touching another.
describe('the street furniture is joined together', () => {
  const ctx = () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const mat = (name) => ({ name });
    const M = new Proxy({}, { get: (t, k) => (k === 'blooms' ? [mat('a'), mat('b'), mat('c'), mat('d')] : mat(String(k))) });
    return { M, S: { name: 'Nether Thornby', v: {} }, heights: { heightAt: () => 0 }, random: () => 0.5, furniture: new THREE.Group(), root: new THREE.Group(), groups: [], night: [], fixedBox: () => {} };
  };
  /** How many parts of `group` (its meshes, in the group's frame) are not joined to the ground by a chain of contact within `tol`. */
  const floating = (group, tol = 0.012) => {
    group.updateMatrixWorld(true);
    const boxes = [];
    group.traverse((o) => {
      if (o.isMesh) boxes.push(new THREE.Box3().setFromObject(o).expandByScalar(tol));
    });
    // What stands on the ground (its lowest point within `tol` of y = 0) is held up by it, and what touches that is held by it.
    const grounded = boxes.map((b, i) => (b.min.y <= tol ? i : -1)).filter((i) => i >= 0);
    const seen = new Set(grounded);
    const queue = [...grounded];
    while (queue.length) {
      const i = queue.pop();
      boxes.forEach((b, j) => {
        if (!seen.has(j) && boxes[i].intersectsBox(b)) {
          seen.add(j);
          queue.push(j);
        }
      });
    }
    return boxes.map((_, i) => i).filter((i) => !seen.has(i)).length;
  };

  it('hangs a lamp post\'s lantern from its arm, and the arm from the post', () => {
    const c = ctx();
    lampPost(c, 0, 0, { x: 0, z: 10 });
    expect(floating(c.furniture.children[0])).toBe(0);
  });

  it('builds the telephone kiosk, the village sign, the street bench and the picnic table each in one piece', () => {
    for (const [name, make] of [
      ['kiosk', (c) => phoneBox(c, { x: 0, z: 0 })],
      ['village sign', (c) => villageSignAt(c, 0, 0, 0)],
      ['bench', (c) => streetBench(c, { x: 0, z: 0 })],
      ['picnic table', (c) => picnicTable(c, 0, 0)],
    ]) {
      const c = ctx();
      make(c);
      const g = c.root.children[0];
      expect(floating(g), name).toBe(0);
    }
  });

  it('clamps a sign\'s plate to its post, and the pillar box stands in one piece', () => {
    const c = ctx();
    limitPost(c, { x: 0, z: 0, yaw: 0, front: 30, back: 'national' });
    expect(floating(c.furniture.children[0])).toBe(0);
    const f = new Frame({ group: new THREE.Group(), x: 0, z: 0, yaw: 0, y0: 0, fixedBox: () => {} });
    pillarBox(c, f, 0, 0);
    expect(floating(f.group)).toBe(0);
  });
});

describe('the distant tree clumps on the lane\'s approach (#1085)', () => {
  // Each lane house's ground as the drawing has it: the house and every garden hedge round it (gardenHedges), and the small farm's yard to the outside
  // of its wall, which the farmhouse and barn stand in. Worked out from the gardens, not from `nearApproach`, as the pair's test works its gardens.
  const grounds = [
    ...laneBuildings.filter((b) => b.kind === 'cottage').map((b) => {
      const pts = [[b.outer.minX, b.outer.minZ], [b.outer.maxX, b.outer.maxZ], ...gardenHedges(b, S.gardenDepth(b)).flatMap((p) => hedgeCorners(b, p))];
      return { id: b.id, minX: Math.min(...pts.map((q) => q[0])), maxX: Math.max(...pts.map((q) => q[0])), minZ: Math.min(...pts.map((q) => q[1])), maxZ: Math.max(...pts.map((q) => q[1])) };
    }),
    { id: 'the yard', minX: A.farm.yard.minX - A.farm.wall, maxX: A.farm.yard.maxX + A.farm.wall, minZ: A.farm.yard.minZ - A.farm.wall, maxZ: A.farm.yard.maxZ + A.farm.wall },
  ];
  const fields = createFields(two);
  const roads = roadNetwork(two);

  it('stands none in a lane house\'s gardens or the small farm\'s yard, nor within 8 m of one, over the game\'s own stream and 59 others', () => {
    const streams = [streamFor('buildDistantTrees'), ...Array.from({ length: 59 }, (_, i) => seeded(1 + i * 7919))];
    const near = [];
    for (const random of streams) {
      for (const t of distantTreeSpots(two, fields, roads, random)) {
        const g = grounds.find((r) => overlap(r, { minX: t.x, maxX: t.x, minZ: t.z, maxZ: t.z }, 8));
        if (g) near.push(`${g.id}: (${t.x.toFixed(1)}, ${t.z.toFixed(1)})`);
      }
    }
    expect(near, near.slice(0, 10).join('\n')).toEqual([]);
  });
});

describe('the far clumps kept away from every road (#1515)', () => {
  const fields = createFields(two);
  const roads = roadNetwork(two);
  const lines = roads.roads.map((r) => ({ id: r.id, samples: r.samples }));
  const off = (samples, t) => samples.reduce((best, p) => Math.min(best, Math.hypot(p.x - t.x, p.z - t.z)), Infinity);
  const at = (t) => `(${t.x.toFixed(0)}, ${t.z.toFixed(0)})`;
  const streams = () => [streamFor('buildDistantTrees'), ...Array.from({ length: 19 }, (_, i) => seeded(1 + i * 7919))];

  it(`deals 520 with none within ${CLUMP_CLEAR} m of any road, over the game's own stream and 19 others`, () => {
    expect(CLUMP_CLEAR).toBe(250);
    expect(lines.length).toBeGreaterThan(8);
    for (const random of streams()) {
      const clumps = distantTreeSpots(two, fields, roads, random);
      expect(clumps).toHaveLength(520);
      const near = clumps.flatMap((t) => lines.filter((r) => off(r.samples, t) < 249.5).map((r) => `${r.id}: ${at(t)}`)); // half a metre for the samples being a metre apart
      expect(near, near.slice(0, 10).join('\n')).toEqual([]);
    }
  });

  it('spreads them round the farm, never piled in a few fields, on the open moor or on the roads running on past the map', () => {
    for (const random of streams()) {
      const clumps = distantTreeSpots(two, fields, roads, random);
      const cells = new Map();
      for (const t of clumps) {
        const key = `${Math.floor(t.x / 85)},${Math.floor(t.z / 85)}`;
        cells.set(key, (cells.get(key) ?? 0) + 1);
      }
      expect(Math.max(...cells.values())).toBeLessThanOrEqual(25);
      expect(cells.size, 'fields with one').toBeGreaterThan(70); // they stood in 27 before, up to 33 to a field
      expect(clumps.filter((t) => t.z < two.ground.minZ).length, 'north of the ground').toBeGreaterThan(80);
      expect(clumps.filter((t) => t.z > two.ground.maxZ).length, 'south of it').toBeGreaterThan(80);
      expect(clumps.filter((t) => t.x > two.ground.maxX).length, 'east of it').toBeGreaterThan(40);
      const M = two.moor.bounds;
      expect(clumps.filter((t) => t.x < M.minX || (t.x < M.maxX + 250 && t.z > M.minZ - 250 && t.z < M.maxZ + 250)).map(at), 'on the Moor or close by it').toEqual([]);
      expect(clumps.filter((t) => FAR_ROADS.some((r) => off(r.points.map(([x, z]) => ({ x, z })), t) < r.halfWidth + 5)).map(at)).toEqual([]);
    }
  });

  describe('the trees along the hedge lines beside the lane, where they stood', () => {
    const ctx = placementContext(two, { fields, roads });
    const trees = laneFieldTreeSpots(two, fields, roads, streamFor('laneFieldTrees'), ctx);
    const lane = lines.find((r) => r.id === 'lane').samples;
    const listed = farmPlacements(two);
    const NAME = 'a tree on a hedge line beside the lane';

    it('stand on a hedge line of the patchwork, by the lane north and south of the village, off its verge, of several sorts', () => {
      expect(trees.length).toBeGreaterThanOrEqual(18);
      expect(trees.length).toBeLessThanOrEqual(40);
      for (const t of trees) {
        expect(patchAt(t.x, t.z).border, at(t)).toBeLessThan(1e-6);
        expect(off(lane, t), at(t)).toBeGreaterThan(7.5);
        expect(off(lane, t), at(t)).toBeLessThan(91);
        for (const r of lines) expect(off(r.samples, t), `${r.id} ${at(t)}`).toBeGreaterThan(7.5);
      }
      expect(trees.filter((t) => t.z < -395).length, 'north of the lane by the A-road').toBeGreaterThan(5);
      expect(trees.filter((t) => t.x > 385 && t.z > 380).length, 'south of the village').toBeGreaterThan(5);
      expect(new Set(trees.map((t) => HEDGE_TREES[t.sort].name)).size).toBeGreaterThanOrEqual(5);
      expect(trees.filter((t) => t.z > 200 && !HEDGE_TREES[t.sort].model.startsWith('oak')).map(at), 'an ash by the village').toEqual([]);
    });

    it('stand clear of everything else on the farm, and none by another tree', () => {
      const others = listed.filter((p) => p.name !== NAME && p.name !== 'a distant tree clump');
      for (const t of trees) {
        const by = others.filter((p) => Math.hypot(p.x - t.x, p.z - t.z) < (p.kind === 'tree' ? 10 : 4)).map((p) => `${p.name} ${at(p)}`);
        expect(by, at(t)).toEqual([]);
        expect(grounds(t), at(t)).toEqual([]);
      }
      trees.forEach((t, i) => trees.slice(i + 1).forEach((u) => expect(Math.hypot(t.x - u.x, t.z - u.z), `${at(t)} ${at(u)}`).toBeGreaterThan(12)));
    });

    it('are on the farm\'s list as solid trunks, break no placement rule, and are the same on every load', () => {
      const mine = listed.filter((p) => p.name === NAME);
      expect(mine.map((p) => [p.x, p.z])).toEqual(trees.map((t) => [t.x, t.z]));
      for (const p of mine) {
        expect(p.solid).toBe(true);
        expect(placementBreaks(p, two, ctx)).toEqual([]);
      }
      expect(laneFieldTreeSpots(two, fields, roads, streamFor('laneFieldTrees'), ctx)).toEqual(trees);
    });
  });

  /** The village's and the lane houses' ground within 8 m of `t`, by the shape's own asking. */
  function grounds(t) {
    const S = villageShape(two);
    return [S.nearVillage(t.x, t.z, 8) && 'the village', S.nearApproach(t.x, t.z, 8) && 'the approach'].filter(Boolean);
  }
});
