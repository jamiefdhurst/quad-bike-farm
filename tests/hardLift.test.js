import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { roadNetwork } from '../src/world/roads.ts';
import { villageShape, motBayRect, PAVEMENT_LIFT, STREET_LIFT } from '../src/world/village.ts';
import { carParkBays } from '../src/world/villagePlaces.ts';
import { buildRoadMesh } from '../src/world/roadMesh.ts';
import { buildVillage } from '../src/world/villageProps.ts';
import { frontPaving } from '../src/world/villageFronts.ts';
import { gardenPaving } from '../src/world/streetGardens.ts';
import { GroundGrid, groundBounds } from '../src/world/groundTiles.ts';
import { createHardLift, raiseUnderHard, addPavementColliders, HARD_REACH } from '../src/world/hardLift.ts';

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
