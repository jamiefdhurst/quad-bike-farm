import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { roadNetwork } from '../src/world/roads.ts';
import { villageShape, motBayRect, pavementBlocks, PAVEMENT_FROM, PAVEMENT_LIFT, STREET_LIFT } from '../src/world/village.ts';
import { carParkBays } from '../src/world/villagePlaces.ts';
import { buildRoadMesh } from '../src/world/roadMesh.ts';
import { buildVillage } from '../src/world/villageProps.ts';
import { frontPaving } from '../src/world/villageFronts.ts';
import { gardenPaving } from '../src/world/streetGardens.ts';
import { benchPadAt, pavementEdgeAt } from '../src/world/villageFronts.ts';
import { BENCH_FLAGS, greenSpots } from '../src/world/villageGreen.ts';
import { BENCH_PAD } from '../src/world/streetCastings.ts';
import { frontPath, houseToWorld } from '../src/world/houseGarden.ts';
import { busStops, inShelter, slabTop, SHELTER } from '../src/world/busStops.ts';
import { laneGarden } from '../src/world/laneGardens.ts';
import { KIOSK } from '../src/world/phoneKiosk.ts';
import { GroundGrid, groundBounds } from '../src/world/groundTiles.ts';
import { createHardLift, raiseUnderHard, addPavementColliders, blockStrips, HARD_REACH } from '../src/world/hardLift.ts';

// A parked car's tyres rest on the tarmac you see (#392): the lane, the A-road, the village street, its pavements, the car park and the garage's
// forecourt are drawn over the ground, and the heightfield the wheels stand on is raised under them to match (world/hardLift.js). Each place is
// checked the way it is seen and the way it is driven: a ray down onto the meshes the game builds, against a ray down onto the heightfield the game
// makes, under each of a car's four tyres.

const TRACK = 0.78; // m from a car's middle to a tyre's, across
const AXLE = 1.3; // m from its middle to an axle, along
const TOLERANCE = 0.015; // m: within this the tyre sits on the drawn surface

let c;
let drawn;
let world;
let lift;
let bounds;
let pavements;
let solids; // the boxes the village's builders make solid, each { x, y, z, hx, hy, hz, yaw }
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  c = headlessContext();
  const net = roadNetwork(c.layout);
  const tex = new THREE.Texture();
  for (const id of ['lane', 'aRoad', 'streetEnd', 'backLane']) {
    const road = net.road(id);
    if (road) buildRoadMesh({ scene: c.scene, road, points: net.pointsAlong(id, { step: 1 }), heights: c.heights, texture: tex });
  }
  solids = [];
  c.fixedBox = (x, y, z, hx, hy, hz, yaw = 0) => solids.push({ x, y, z, hx, hy, hz, yaw });
  buildVillage(c);
  c.scene.updateMatrixWorld(true);
  drawn = [];
  c.scene.traverse((o) => o.isMesh && drawn.push(o));
  world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  lift = createHardLift(c.layout, c.heights.heightAt);
  bounds = groundBounds(c.layout);
  pavements = addPavementColliders(world, RAPIER, c.layout, c.heights.heightAt);
});

/** The physics ground round (x, z), as terrain.ts builds it, over a window of the farm's grid (the same points, as both start on whole metres). */
function heightfieldAround(x, z, r = 8) {
  const b = { minX: Math.max(bounds.minX, Math.floor(x - r)), maxX: Math.min(bounds.maxX, Math.ceil(x + r)), minZ: Math.max(bounds.minZ, Math.floor(z - r)), maxZ: Math.min(bounds.maxZ, Math.ceil(z + r)) };
  const grid = new GroundGrid(b, c.heights.heightAt);
  const solid = raiseUnderHard(grid.heights, grid, lift);
  return world.createCollider(RAPIER.ColliderDesc.heightfield(grid.nz, grid.nx, solid, { x: grid.nx, y: 1, z: grid.nz }).setTranslation((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2));
}

/** Where a tyre meets the physics ground at (x, z): the heightfield, or a pavement's block on it. */
function physicsAt(collider, x, z) {
  const top = c.heights.heightAt(x, z) + 2;
  const ray = new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 });
  const hits = [collider, ...pavements].map((o) => o.castRay(ray, 5, true)).filter((t) => t !== null && t >= 0);
  expect(hits.length, `no ground under (${x.toFixed(1)}, ${z.toFixed(1)})`).toBeGreaterThan(0);
  return top - Math.min(...hits);
}

/** The drawn surface at (x, z): the lowest mesh over the ground there (anything standing on it, a car or a pump, is higher). */
function drawnAt(x, z, meshes = drawn) {
  const g = c.heights.heightAt(x, z);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, g + 3, z), new THREE.Vector3(0, -1, 0), 0, 3.5);
  const ys = ray.intersectObjects(meshes, false).map((h) => h.point.y).filter((y) => y > g - 0.02);
  expect(ys.length, `nothing drawn at (${x.toFixed(1)}, ${z.toFixed(1)})`).toBeGreaterThan(0);
  return Math.min(...ys);
}

/** A car parked at (x, z) heading (tx, tz): each tyre's drawn height against the height it stands on. */
function tyres(x, z, tx, tz) {
  const collider = heightfieldAround(x, z);
  const out = [];
  for (const along of [-AXLE, AXLE]) {
    for (const across of [-TRACK, TRACK]) {
      const px = x + tx * along - tz * across;
      const pz = z + tz * along + tx * across;
      out.push({ at: [px, pz], drawn: drawnAt(px, pz), stands: physicsAt(collider, px, pz), ground: c.heights.heightAt(px, pz) });
    }
  }
  world.removeCollider(collider, false);
  return out;
}

const expectOnTop = (place, wheels) => {
  for (const w of wheels) {
    expect(Math.abs(w.stands - w.drawn), `${place}: a tyre at (${w.at.map((v) => v.toFixed(1)).join(', ')}) stands ${((w.stands - w.drawn) * 100).toFixed(1)} cm off the drawn surface`).toBeLessThan(TOLERANCE);
  }
};

describe('a parked car stands on the drawn tarmac', () => {
  it('on the street\'s end, at its mouth onto the A-road and down the pavements\' dropped kerbs beside it (#1531)', () => {
    const net = roadNetwork(c.layout);
    const end = net.road('streetEnd');
    const at = (s, offset) => net.pointsAlong('streetEnd', { from: s, to: s + 1, offset })[0];
    for (const [s, offset] of [[20, 1], [end.length - 7.5, -1], [end.length - 5.4, 0]]) {
      const p = at(s, offset);
      expectOnTop(`the street's end at ${s.toFixed(0)}`, tyres(p.x, p.z, p.tx, p.tz));
    }
    const ends = drawn.filter((o) => o.name === 'pavementEnd' && o.material.map);
    expect(ends.length).toBeGreaterThan(0);
    for (const offset of [-3.1, 3.1]) {
      const top = (s) => { const p = at(s, offset); const g = c.heights.heightAt(p.x, p.z); const hit = new THREE.Raycaster(new THREE.Vector3(p.x, g + 3, p.z), new THREE.Vector3(0, -1, 0)).intersectObjects(ends, false)[0]; return hit ? hit.point.y - g : null; };
      expect(top(0.05)).toBeCloseTo(PAVEMENT_LIFT, 2); // on from the street's own
      expect(top(1.7)).toBeLessThan(STREET_LIFT + 0.02); // down to the road
      expect(top(1.7)).toBeGreaterThan(STREET_LIFT);
      for (let s = 0.1; s < 3; s += 0.1) expect(Math.abs(top(s) - top(s - 0.05))).toBeLessThan(0.02); // with no step on the way
      for (const s of [0.5, 1.1]) {
        const p = at(s, offset);
        const collider = heightfieldAround(p.x, p.z);
        expect(Math.abs(physicsAt(collider, p.x, p.z) - c.heights.heightAt(p.x, p.z) - top(s)), `${s} m down it`).toBeLessThan(TOLERANCE);
        world.removeCollider(collider, false);
      }
    }
  });

  it('on the lane, kept to the left', () => {
    const net = roadNetwork(c.layout);
    const [p] = net.pointsAlong('lane', { from: 200, to: 201, offset: net.road('lane').halfWidth * 0.45 });
    const wheels = tyres(p.x, p.z, p.tx, p.tz);
    expectOnTop('the lane', wheels);
    // And the tyres were sinking before: the drawn road is over the plain ground by its lift.
    for (const w of wheels) expect(w.drawn - w.ground).toBeGreaterThan(0.05);
  });

  it('on the village street, kept to the left', () => {
    const net = roadNetwork(c.layout);
    const street = net.road('street');
    const [p] = net.pointsAlong('street', { from: 120, to: 121, offset: street.halfWidth * 0.45 });
    expectOnTop('the street', tyres(p.x, p.z, p.tx, p.tz));
  });

  it('with the street\'s edge line down both its sides, face up over the tarmac, and its kerbs lit from the road (#1531)', () => {
    const net = roadNetwork(c.layout);
    const seen = (hex) => drawn.filter((o) => o.material.color?.getHex() === hex && !o.material.map);
    for (const offset of [-2.05, 2.05]) {
      const [p] = net.pointsAlong('street', { from: 250, to: 251, offset });
      const down = new THREE.Raycaster(new THREE.Vector3(p.x, c.heights.heightAt(p.x, p.z) + 3, p.z), new THREE.Vector3(0, -1, 0)); // (a ray meets only the faces turned to it)
      expect(down.intersectObjects(seen(0xcfcfc4), false).length, `the line ${offset} across`).toBeGreaterThan(0);
    }
    const kerbs = seen(0x9b9a92).filter((o) => o.geometry.getAttribute('position').count > 200);
    expect(kerbs.length).toBeGreaterThan(1);
    for (const k of kerbs) {
      const n = k.geometry.getAttribute('normal');
      for (let i = 0; i < n.count; i++) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeGreaterThan(0.9);
    }
  });

  it('pulled up on a pavement', () => {
    const net = roadNetwork(c.layout);
    const street = net.road('street');
    const S = villageShape(c.layout);
    // Wholly on the pavement: the far tyres a hand in from the kerb, a car's track and a hand short of the outer edge.
    const [p] = net.pointsAlong('street', { from: 200, to: 201, offset: -(street.halfWidth + (S.curb - street.halfWidth) / 2) });
    const wheels = tyres(p.x, p.z, p.tx, p.tz);
    expectOnTop('the pavement', wheels);
    for (const w of wheels) expect(w.drawn - w.ground).toBeCloseTo(PAVEMENT_LIFT, 2);
  });

  it('on both of the street\'s pavements along their whole length, from just in from the kerb to just short of the back edge (#1567)', () => {
    const S = villageShape(c.layout);
    const on = S.road[200];
    const y0 = c.heights.heightAt(on.x - on.tz * 3.2, on.z + on.tx * 3.2);
    const flags = new THREE.Raycaster(new THREE.Vector3(on.x - on.tz * 3.2, y0 + 0.4, on.z + on.tx * 3.2), new THREE.Vector3(0, -1, 0), 0, 0.5).intersectObjects(drawn, false)[0].object.material;
    const paving = drawn.filter((o) => o.material === flags); // the paving alone, its dropped ends by the car park's way in too, not what stands on it
    const wide = S.curb - S.roadHalfWidth;
    for (const side of [-1, 1]) {
      let walked = 0;
      const off = [];
      for (let i = PAVEMENT_FROM; i < S.road.length - 1; i++) for (const t of [0, 0.25, 0.5, 0.75]) for (const f of [0.03, 0.15, 0.25, 0.4, 0.5, 0.6, 0.75, 0.85, 0.97]) {
        const [a, b] = [S.road[i], S.road[i + 1]];
        const o = side * (S.roadHalfWidth + wide * f);
        const x = a.x + (b.x - a.x) * t - (a.tz + (b.tz - a.tz) * t) * o;
        const z = a.z + (b.z - a.z) * t + (a.tx + (b.tx - a.tx) * t) * o;
        const y = c.heights.heightAt(x, z) + 0.4;
        const hit = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0), 0, 0.5).intersectObjects(paving, false)[0];
        if (!hit) continue; // across the car park's way in or the garage's
        const ray = new RAPIER.Ray({ x, y, z }, { x: 0, y: -1, z: 0 });
        const down = pavements.map((q) => q.castRay(ray, 2, true)).filter((q) => q !== null && q >= 0);
        const by = down.length ? y - Math.min(...down) - hit.point.y : NaN;
        walked += 1;
        if (!(Math.abs(by) < TOLERANCE)) off.push(`(${x.toFixed(1)}, ${z.toFixed(1)}) ${(by * 100).toFixed(1)} cm`);
      }
      expect(walked, `places looked at on side ${side}`).toBeGreaterThan(9000);
      expect(off, `side ${side}: ${off.length} of ${walked} off the paving`).toEqual([]);
    }
  });

  it('with a pavement cut into strips only where the ground dips or swells across it (#1567)', () => {
    const blocks = pavementBlocks(c.layout, c.heights.heightAt);
    const cut = blocks.map((b) => blockStrips(b, c.heights.heightAt).length);
    expect(cut.filter((n) => n > 1).length).toBeGreaterThan(20);
    expect(pavements.length).toBe(cut.reduce((a, b) => a + b, 0));
    expect(pavements.length - blocks.length).toBeLessThan(blocks.length * 0.2);
    const flat = { corners: [[0, 1, 0], [0, 1, 1.7], [1, 1, 0], [1, 1, 1.7]], cols: 4 };
    expect(blockStrips(flat, () => 0.84)).toEqual([flat]);
  });

  it('in the car park\'s empty disabled bay', () => {
    const cp = villageShape(c.layout).carPark;
    const bay = carParkBays(cp.maxX - cp.minX, cp.maxZ - cp.minZ, [cp.entry.minX - cp.minX, cp.entry.maxX - cp.minX]).find((b) => b.disabled);
    const [x, z] = [cp.minX + bay.x + bay.w / 2, cp.minZ + bay.z + bay.d / 2];
    expectOnTop('the car park', tyres(x, z, 0, 1));
  });

  it('on the garage\'s forecourt, in the MOT bay and at a pump', () => {
    const S = villageShape(c.layout);
    const bay = motBayRect(S.garage);
    expectOnTop('the MOT bay', tyres((bay.minX + bay.maxX) / 2, (bay.minZ + bay.maxZ) / 2, Math.cos(S.garage.yaw), -Math.sin(S.garage.yaw))); // parked along the wall
    const [first, second] = S.v.garage.pumps.spots; // the row runs down the forecourt (#1520)
    const t = Math.cos(S.garage.yaw) > 0 ? 1 : -1;
    const at = { x: first.x + t * 1.9, z: (first.z + second.z) / 2 };
    const fc = S.forecourt;
    expect(at.x > fc.minX && at.x < fc.maxX && at.z > fc.minZ && at.z < fc.maxZ).toBe(true);
    expectOnTop('the pumps', tyres(at.x, at.z, 0, 1));
  });
});

/** The paving before the street's buildings (#1562): a car pulled up along the middle of a piece, `t` of the way out to its end. */
const alongPaving = (p, t = 0.5) => {
  const x = (p.minX + p.maxX) / 2;
  return tyres(x, p.from + (p.to(x) - p.from) * t, 1, 0);
};
const terraceOf = (id) => frontPaving(villageShape(c.layout)).find((p) => p.id === id && p.part === 'terrace');

describe('a car driven up off the street stands on the paving before a building (#1562)', () => {
  it('on the pub\'s terrace', () => {
    const wheels = alongPaving(terraceOf('pub'));
    expectOnTop('the pub\'s terrace', wheels);
    for (const w of wheels) expect(w.drawn - w.ground).toBeGreaterThan(0.08); // what they sank by before
  });

  it('on the shop\'s frontage', () => expectOnTop('the shop\'s frontage', alongPaving(terraceOf('shop'))));

  it('before every cottage, on its terrace', () => {
    const S = villageShape(c.layout);
    const homes = S.buildings.filter((b) => b.kind === 'cottage');
    expect(homes.length).toBeGreaterThan(8);
    for (const b of homes) expectOnTop(`${b.id}'s terrace`, alongPaving(terraceOf(b.id)));
  });

  it('on every piece of it, the paths and the flags round to the bins too, as near as the farm\'s 1 m grid can follow where a path comes up to the pavement or the land dips by a corner', () => {
    const S = villageShape(c.layout);
    const pieces = [...frontPaving(S), ...gardenPaving(S)];
    const flags = drawn.filter((o) => o.userData.keep); // the paving alone, not the garden's ground running in under its edges
    for (const p of pieces) {
      const middle = (p.minX + p.maxX) / 2;
      const collider = heightfieldAround(middle, (p.from + p.to(middle)) / 2, 12);
      for (const across of [0.2, 0.5, 0.8]) for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const x = p.minX + (p.maxX - p.minX) * across;
        const z = p.from + (p.to(x) - p.from) * t;
        const off = physicsAt(collider, x, z) - drawnAt(x, z, flags);
        expect(Math.abs(off), `${p.id}'s ${p.part} at (${x.toFixed(1)}, ${z.toFixed(1)}): ${(off * 100).toFixed(1)} cm`).toBeLessThan(0.025);
      }
      world.removeCollider(collider, false);
    }
  });

  it('with no lip at the pavement\'s back edge for a wheel to catch on, the pavement\'s own top and the street by its kerb where they were', () => {
    const S = villageShape(c.layout);
    const net = roadNetwork(c.layout);
    const street = net.road('street');
    const ends = [...frontPaving(S), ...gardenPaving(S)].filter((p) => p.meets);
    expect(ends.length).toBeGreaterThan(12);
    for (const p of ends) {
      const x = (p.minX + p.maxX) / 2;
      const edge = p.to(x);
      const way = Math.sign(edge - p.from);
      const collider = heightfieldAround(x, edge);
      const over = (z) => physicsAt(collider, x, z) - c.heights.heightAt(x, z);
      expect(over(edge + way * 0.05) - over(edge - way * 0.05), `${p.id}'s lip`).toBeLessThan(0.05);
      for (const t of [0.1, 0.5, 0.9, 1.3]) expect(over(edge + way * t), `the pavement ${t} m in from ${p.id}'s paving`).toBeCloseTo(PAVEMENT_LIFT, 2);
      const kerb = net.placeOn('street', x, edge, 10);
      const [q] = net.pointsAlong('street', { from: kerb.s, to: kerb.s + 1, offset: Math.sign(kerb.across) * (street.halfWidth - 0.15) });
      expect(physicsAt(collider, q.x, q.z) - c.heights.heightAt(q.x, q.z), `the street before ${p.id}`).toBeCloseTo(street.lift, 2);
      world.removeCollider(collider, false);
    }
  });

  it('asked for only within the raise\'s boxes, which hold every piece of it', () => {
    const S = villageShape(c.layout);
    const boxes = lift.boxes();
    const held = (x, z) => boxes.some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
    for (const p of [...frontPaving(S), ...gardenPaving(S)]) for (const x of [p.minX, p.maxX]) for (const z of [p.from, p.to(x)]) expect(held(x, z), `${p.id} at (${x.toFixed(1)}, ${z.toFixed(1)})`).toBe(true);
    const pub = terraceOf('pub');
    const back = Math.sign(pub.from - pub.to(pub.minX));
    expect(lift.liftAt(pub.minX - HARD_REACH - 0.2, pub.from + back * (HARD_REACH + 0.2))).toBe(0);
  });
});

/** Each place on a local rectangle, `by` parts across and `along` parts out from its middle, in the world by `to`. */
const over = (r, to, across = [0.1, 0.3, 0.5, 0.7, 0.9], along = across) => across.flatMap((i) => along.map((k) => to(r.minX + (r.maxX - r.minX) * i, r.minZ + (r.maxZ - r.minZ) * k)));

describe('a wheel on the village\'s small paving stands on it (#1566)', () => {
  /** How far off the drawn surface a wheel stands at each place, and how far that surface is over the plain ground. */
  const standOff = (name, places, within, meshes, solid = []) => {
    const middle = places[Math.floor(places.length / 2)];
    const collider = heightfieldAround(middle.x, middle.z, 14);
    const boxes = solid.map((b) => world.createCollider(RAPIER.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setTranslation(b.x, b.y, b.z).setRotation({ x: 0, y: Math.sin(b.yaw / 2), z: 0, w: Math.cos(b.yaw / 2) })));
    const ray = (p, o) => o.castRay(new RAPIER.Ray({ x: p.x, y: c.heights.heightAt(p.x, p.z) + 2, z: p.z }, { x: 0, y: -1, z: 0 }), 5, true);
    for (const p of places) {
      const ground = c.heights.heightAt(p.x, p.z);
      const hits = boxes.map((o) => ray(p, o)).filter((t) => t !== null && t >= 0).map((t) => ground + 2 - t);
      const stands = Math.max(physicsAt(collider, p.x, p.z), ...hits);
      const seen = p.y ?? drawnAt(p.x, p.z, meshes);
      expect(Math.abs(stands - seen), `${name} at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}): ${((stands - seen) * 100).toFixed(1)} cm off`).toBeLessThan(within);
    }
    for (const o of [collider, ...boxes]) world.removeCollider(o, false);
  };
  const paving = () => drawn.filter((o) => o.geometry.getAttribute('position') && o.material.map && o.material === pavingOf());
  const pavingOf = () => drawn.find((o) => o.parent?.name === 'green-flags').material;

  it('on the flags under the green\'s bench', () => {
    const { bench } = greenSpots(villageShape(c.layout));
    const places = over({ ...BENCH_FLAGS, minZ: 0.35 }, (x, z) => houseToWorld(bench, x, z)); // before the bench, which is solid itself
    const flags = places.filter((p) => Math.min(...drawnGap(p)) < 0.09); // not in a joint
    expect(flags.length).toBeGreaterThan(15);
    standOff('the green\'s flags', flags, 0.025, paving());
  });
  /** How far over the ground the paving is drawn at `p`, or nothing in a joint between two flags. */
  const drawnGap = (p) => new THREE.Raycaster(new THREE.Vector3(p.x, c.heights.heightAt(p.x, p.z) + 0.3, p.z), new THREE.Vector3(0, -1, 0), 0, 0.4).intersectObjects(paving(), false).map((h) => h.point.y - c.heights.heightAt(p.x, p.z)).filter((y) => y > 0.02);

  it('on the pad the far bench stands on, up to the pavement', () => {
    const S = villageShape(c.layout);
    const x0 = S.v.farBench.x;
    const places = over({ minX: x0 - BENCH_PAD.half, maxX: x0 + BENCH_PAD.half, minZ: 0.05, maxZ: BENCH_PAD.deep }, (x, out) => ({ x, z: pavementEdgeAt(S, x, false) - out }));
    for (const p of places) p.y = c.heights.heightAt(p.x, p.z) + benchPadAt(S, p.x, p.z, 0.09, PAVEMENT_LIFT - 0.006).lift;
    for (const p of places) expect(Math.abs(drawnAt(p.x, p.z, drawn.filter((o) => o.name === 'pavementEnd' && o.material === pavingOf())) - p.y)).toBeLessThan(0.02); // drawn where the numbers say
    standOff('the far bench\'s pad', places, 0.035);
  });

  it('on the front path of each of the lane\'s houses, from its door out to the footway', () => {
    const S = villageShape(c.layout);
    const homes = S.laneBuildings.filter((b) => b.kind === 'cottage');
    expect(homes).toHaveLength(3);
    for (const b of homes) {
      const path = frontPath(b, S.laneWay);
      const places = over({ minX: path.x - path.half, maxX: path.x + path.half, minZ: path.from, maxZ: path.to }, (x, z) => houseToWorld(b, x, z), [0.15, 0.5, 0.85], [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.98]);
      standOff(`${b.id ?? b.design}'s path`, places.filter((p) => drawnGap(p).length), 0.03, paving());
      expect(places.filter((p) => drawnGap(p).length).length, 'most of it is flags and not joints').toBeGreaterThan(18);
    }
  });

  it('on the flags round each of the lane\'s houses, which a quad can turn on to from the path (#1567)', () => {
    const S = villageShape(c.layout);
    const homes = S.laneBuildings.filter((b) => b.kind === 'cottage');
    for (const b of homes) {
      const laid = laneGarden(b, S.gardenDepth(b)).flags.filter((q) => !q.level && Math.min(q.r.maxX - q.r.minX, q.r.maxZ - q.r.minZ) > 0.3);
      expect(laid.length).toBeGreaterThan(2);
      for (const { r } of laid) {
        const places = over(r, (x, z) => houseToWorld(b, x, z), [0.11, 0.37, 0.59, 0.88]).filter((p) => drawnGap(p).length);
        expect(places.length, 'most of it is flags and not joints').toBeGreaterThan(5);
        standOff(`${b.id ?? b.design}'s flags`, places, 0.025, paving());
      }
    }
  });

  it('on a bus shelter\'s slab, which is a solid step as it is drawn, with no ramp up to it and none of the ground through it', () => {
    const S = villageShape(c.layout);
    const { half, back, front } = SHELTER.slab;
    for (const stop of busStops(S)) {
      const y = slabTop(stop, c.heights.heightAt);
      const mid = inShelter(stop, 0, (back + front) / 2);
      const slab = solids.filter((b) => Math.hypot(b.x - mid.x, b.z - mid.z) < 0.01 && Math.abs(b.hx - half) < 1e-6);
      expect(slab, `the ${stop.side} slab's own box`).toHaveLength(1);
      standOff(`the ${stop.side} shelter's slab`, over({ minX: -half, maxX: half, minZ: back, maxZ: front }, (x, z) => ({ ...inShelter(stop, x, z), y }), [0.02, 0.25, 0.5, 0.75, 0.98]), 0.005, null, slab);
      // Just off its two ends and its back the wheels' ground is the ground you see, or the pavement beside it, and not a ramp.
      const collider = heightfieldAround(stop.x, stop.z);
      for (const [x, z] of [[-half - 0.1, back + 0.3], [half + 0.1, back + 0.3], [0, back - 0.1]]) {
        const p = inShelter(stop, x, z);
        const paved = [0.02, 0.06].some(() => drawnGap(p).length);
        if (!paved) expect(physicsAt(collider, p.x, p.z) - c.heights.heightAt(p.x, p.z), `the ground beside the ${stop.side} slab`).toBeLessThan(0.1);
      }
      world.removeCollider(collider, false);
    }
  });

  it('nowhere on the telephone kiosk\'s slab, as the kiosk is solid out past every edge of it', () => {
    const S = villageShape(c.layout);
    const box = solids.filter((b) => Math.hypot(b.x - S.v.phone.x, b.z - S.v.phone.z) < 0.01);
    expect(box).toHaveLength(1);
    expect(Math.min(box[0].hx, box[0].hz)).toBeGreaterThanOrEqual(KIOSK.slab.half);
    expect(box[0].y - box[0].hy).toBeLessThan(c.heights.heightAt(S.v.phone.x, S.v.phone.z) + PAVEMENT_LIFT); // from down in the pavement
  });

  it('asked for only within the raise\'s boxes, and nothing past its reach', () => {
    const S = villageShape(c.layout);
    const boxes = lift.boxes();
    const held = (p) => boxes.some((b) => p.x >= b.minX && p.x <= b.maxX && p.z >= b.minZ && p.z <= b.maxZ);
    const { bench } = greenSpots(S);
    const homes = S.laneBuildings.filter((b) => b.kind === 'cottage').map((b) => [b, frontPath(b, S.laneWay)]);
    for (const [b, r] of [[bench, BENCH_FLAGS], ...homes.map(([h, p]) => [h, { minX: p.x - p.half, maxX: p.x + p.half, minZ: p.from, maxZ: p.to }])]) {
      for (const x of [r.minX - 0.9, r.maxX + 0.9]) for (const z of [r.minZ, r.maxZ]) expect(held(houseToWorld(b, x, z))).toBe(true);
    }
    const behind = houseToWorld(bench, 0, BENCH_FLAGS.minZ - HARD_REACH - 0.2);
    expect(lift.liftAt(behind.x, behind.z)).toBe(0);
  });
});

describe('the raised ground', () => {
  it('stays the ground away from anything drawn on it', () => {
    const { x, z } = c.layout.barn;
    expect(lift.liftAt(x, z)).toBe(0);
    const net = roadNetwork(c.layout);
    const [p] = net.pointsAlong('lane', { from: 200, to: 201, offset: net.road('lane').halfWidth + HARD_REACH + 0.5 });
    expect(lift.liftAt(p.x, p.z)).toBe(0);
  });

  it('raises the street by the lift the village draws it at', () => {
    // The village draws the street with STREET_LIFT and the raise reads the road's own `lift` in the layout: if one changes alone the tyres sink again.
    expect(roadNetwork(c.layout).road('street').lift).toBe(STREET_LIFT);
  });

  it('keeps the road\'s height on the road beside a pavement, the kerb crossed in the square between', () => {
    const net = roadNetwork(c.layout);
    const street = net.road('street');
    const [p] = net.pointsAlong('street', { from: 200, to: 201, offset: street.halfWidth - 0.3 });
    expect(lift.liftAt(p.x, p.z)).toBeCloseTo(street.lift, 3);
  });

  it('makes the kerb a step: a tyre on the street beside it stands on the street, one over it on the pavement', () => {
    const net = roadNetwork(c.layout);
    const street = net.road('street');
    const collider = heightfieldAround(...(({ x, z }) => [x, z])(net.pointsAlong('street', { from: 200, to: 201 })[0]));
    for (const off of [-0.15, 0.15]) {
      const [p] = net.pointsAlong('street', { from: 200, to: 201, offset: -(street.halfWidth + off) });
      expect(physicsAt(collider, p.x, p.z) - c.heights.heightAt(p.x, p.z)).toBeCloseTo(off < 0 ? street.lift : PAVEMENT_LIFT, 2);
    }
    world.removeCollider(collider, false);
  });
});
