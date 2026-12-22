import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { quickRays } from './helpers/rays.js';
import { measureModel, proportionErrors, REAL_SIZES, TRAILER_SIZES, PROPORTION_TOLERANCE } from '../src/vehicle/detail/realSizes.ts';
import { REAL_NAMES } from '../src/vehicle/detail/decals.ts';
import { SCENERY_NAMES } from '../src/vehicle/names.ts';

// The vehicle mover's pickup and tilt-bed trailer (#1345): every feature of the issue's Looks like list is there by name, both are the size of the real kinds, the
// trailer sits on the pickup's ball, every tyre is on the ground, a vehicle strapped on stands on the deck held by a strap over each tyre, and nothing is see-through.

let pickupMod;
let trailerMod;
let rigMod;
let pickup;
let trailer;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  pickupMod = await import('../src/vehicle/pickupModel.ts');
  trailerMod = await import('../src/vehicle/plantTrailerModel.ts');
  rigMod = await import('../src/vehicle/transporterModel.ts');
  pickup = pickupMod.buildPickupModel();
  trailer = trailerMod.buildPlantTrailerModel();
});

const named = (root, re) => {
  const found = [];
  root.traverse((o) => { if (re.test(o.name)) found.push(o); });
  return found;
};
const worldBox = (o) => {
  o.updateWorldMatrix(true, true); // its parents too: a wheel's place is in its group
  return new THREE.Box3().setFromObject(o, true);
};
/** The lowest point of each wheel's tyre, in the model's frame. */
const tyreBottoms = (model, layout) => layout.wheels.map((w) => worldBox(model.getObjectByName(w.name).getObjectByName('spin')).min.y);
const solidBox = (model) => {
  model.updateMatrixWorld(true);
  const b = new THREE.Box3();
  model.traverse((o) => { if (o.isMesh && o.material?.isMeshStandardMaterial && !o.material.transparent) b.union(new THREE.Box3().setFromObject(o, true)); });
  return b;
};

/** A strapped rig: the transporter with the neighbour's farm quad on its deck, as the scene builds it. */
async function strappedRig() {
  const { buildVehicleBody } = await import('../src/vehicle/vehicleBodies.ts');
  const rig = rigMod.buildTransporter();
  const quad = buildVehicleBody('quad', 0xa8241c);
  const got = rigMod.strapOn(rig.userData.trailer, quad.object, quad.spec.layout, quad.spec.offset);
  return { rig, quad, got };
}

describe('the pickup (#1345)', () => {
  it('is a double cab: glass and two doors a side, each with its handle and shut lines, mirrors, side steps', () => {
    expect(named(pickup, /^glass$/)).toHaveLength(1);
    expect(named(pickup, /^roof$/)).toHaveLength(1);
    expect(named(pickup, /^pillar$/)).toHaveLength(6); // A, B and C a side: a B pillar means two doors
    expect(named(pickup, /^handle_pull$/)).toHaveLength(5); // four doors and the tailgate
    expect(named(pickup, /^shutLine$/).length).toBeGreaterThanOrEqual(6);
    expect(named(pickup, /^mirror_door$/)).toHaveLength(2);
    expect(named(pickup, /^sideStep$/)).toHaveLength(2);
  });

  it('has a tow bar with its ball and socket, a load bed under a tonneau, and a beacon on the roof', () => {
    for (const n of ['towbar', 'towNeck', 'towBall', 'towSocket', 'bed', 'tonneau', 'tonneauCanister', 'beacon']) expect(named(pickup, new RegExp(`^${n}$`)), n).toHaveLength(1);
    expect(named(pickup.getObjectByName('beacon'), /^lens$/)).toHaveLength(3);
    expect(pickup.getObjectByName('beacon').position.y).toBeGreaterThan(pickup.getObjectByName('roof').geometry.boundingBox?.max.y ?? 1.8);
    expect(pickup.getObjectByName('tonneau').material.map, 'the tonneau has its slats').toBeTruthy();
    const ball = pickup.getObjectByName('towBall').position;
    expect(ball.z).toBeLessThan(solidBox(pickup).min.z + 0.05); // the ball is the furthest back thing on it
  });

  it('carries the made-up firm\'s name and phone number on both front doors, and no real make', () => {
    const signs = named(pickup, /^doorSign$/);
    expect(signs).toHaveLength(2);
    expect(signs.map((s) => Math.sign(s.position.x)).sort()).toEqual([-1, 1]);
    const { TRANSPORTER_SIGN } = pickupMod;
    expect(TRANSPORTER_SIGN.phone).toMatch(/^01632 960 \d{3}$/); // Ofcom's drama range: it rings nobody
    const words = JSON.parse(readFileSync(new URL('../tools/realMakes.json', import.meta.url), 'utf8')).words;
    const text = Object.values(TRANSPORTER_SIGN).join(' ').toLowerCase();
    for (const w of [...REAL_NAMES, ...words]) expect(text, w).not.toMatch(new RegExp(`\\b${w}\\b`));
    expect(SCENERY_NAMES.drover).toEqual({ maker: 'Thorne', model: 'Drover', say: 'pickup' });
  });

  it('is the size of a double-cab pickup, within 8% over its wheelbase', () => {
    const errors = proportionErrors(measureModel(pickup, pickupMod.PICKUP_LAYOUT), REAL_SIZES.drover);
    for (const [k, e] of Object.entries(errors)) expect(Math.abs(e), `${k} is ${(e * 100).toFixed(1)}% off`).toBeLessThan(PROPORTION_TOLERANCE);
  });

  it('stands every tyre on the ground', () => {
    for (const y of tyreBottoms(pickup, pickupMod.PICKUP_LAYOUT)) expect(Math.abs(y)).toBeLessThan(0.01);
  });
});

describe('the tilt-bed trailer (#1345)', () => {
  it('runs on two axles of small wheels under the deck, each with a mudguard, and flaps behind', () => {
    const { PLANT_TRAILER_LAYOUT, PLANT_TRAILER: P } = trailerMod;
    expect(PLANT_TRAILER_LAYOUT.wheels).toHaveLength(4);
    expect(new Set(PLANT_TRAILER_LAYOUT.wheels.map((w) => w.z)).size).toBe(2);
    expect(named(trailer, /^mudguard$/)).toHaveLength(4);
    expect(named(trailer, /^mudFlap$/)).toHaveLength(2);
    for (const w of PLANT_TRAILER_LAYOUT.wheels) expect(Math.abs(w.x) + P.wheelW / 2, 'under the deck').toBeLessThan(P.deckW / 2);
    for (const y of tyreBottoms(trailer, PLANT_TRAILER_LAYOUT)) expect(Math.abs(y)).toBeLessThan(0.01);
  });

  it('has a chequer-plate deck in galvanised rails on a bed that tilts, with tie-down rings along both edges', () => {
    const bed = trailer.getObjectByName('bed');
    expect(bed.userData.keep).toBe(true);
    const plate = trailer.getObjectByName('deckPlate');
    expect(plate.material.map, 'chequer plate').toBeTruthy();
    expect(named(trailer, /^sideRail$/)[0]?.material.map ?? null, 'galvanised').toBeTruthy();
    expect(worldBox(plate).max.y).toBeCloseTo(trailerMod.PLANT_TRAILER.deckY, 3);
    expect(named(trailer, /^tieDown$/)).toHaveLength(14);
    expect(trailerMod.tieDownPoints()).toHaveLength(14);
  });

  it('has a winch on a post at the deck\'s front paying out over the deck, the lights and plate at the back, and the coupling and jockey wheel at the front', () => {
    const winch = trailer.getObjectByName('winchUnit');
    expect(winch).toBeTruthy();
    expect(winch.parent.parent).toBe(trailer.getObjectByName('bed')); // on the bed, so it tips with it
    expect(winch.getWorldDirection(new THREE.Vector3()).z).toBeLessThan(-0.99); // its +Z, the way the rope pays out, is backwards
    expect(named(trailer, /^winchPost$/)).toHaveLength(1);
    expect(named(trailer, /^lens/).length).toBeGreaterThanOrEqual(2); // a cluster each side
    expect(named(trailer, /^plateHolder$/)).toHaveLength(1);
    for (const n of ['coupling', 'ballCup', 'couplingHandle', 'jockeyWheel', 'tiltPump']) expect(trailer.getObjectByName(n), n).toBeTruthy();
    expect(SCENERY_NAMES.tb3.maker).toBe('Fenwick');
  });

  it('is the size of a 14 ft twin-axle tilt bed, within 8% on length, width, height and tyre', () => {
    const b = solidBox(trailer);
    const s = b.getSize(new THREE.Vector3());
    const tyre = worldBox(trailer.getObjectByName('wheel_fl').getObjectByName('spin')).getSize(new THREE.Vector3()).y;
    const real = TRAILER_SIZES.tb3;
    const got = { length: s.z, width: s.x, height: b.max.y, tyre };
    for (const k of ['length', 'width', 'height', 'tyre']) expect(Math.abs((got[k] * 1000) / real[k] - 1), `${k} ${got[k].toFixed(2)} m`).toBeLessThan(0.08);
  });
});

describe('the pickup and trailer together (#1345)', () => {
  it('sits the coupling\'s cup on the tow ball, and is about 11 to 12 m long', () => {
    const rig = rigMod.buildTransporter();
    rig.updateMatrixWorld(true);
    const ball = rig.userData.pickup.getObjectByName('towBall').getWorldPosition(new THREE.Vector3());
    const cup = rig.userData.trailer.getObjectByName('coupling').getWorldPosition(new THREE.Vector3());
    expect(ball.distanceTo(cup)).toBeLessThan(0.01);
    const len = solidBox(rig).getSize(new THREE.Vector3()).z;
    expect(len).toBeGreaterThan(10.8);
    expect(len).toBeLessThan(12.5); // it turns on the yard's 25 m circle
  });

  it('stands a strapped quad on the deck at the deck\'s height, a strap over each tyre from a ring ahead to a ring behind', async () => {
    const { rig, quad, got } = await strappedRig();
    const { PLANT_TRAILER: P } = trailerMod;
    const deck = rig.userData.trailer.getObjectByName('bed').userData.deck;
    expect(quad.object.parent).toBe(deck);
    expect(got.straps).toHaveLength(quad.spec.layout.wheels.length);
    for (const y of tyreBottoms(quad.object, quad.spec.layout)) expect(Math.abs(y - P.deckY), 'tyre on the deck').toBeLessThan(0.01);
    const rings = named(deck, /^tieDown$/).map((r) => r.position);
    for (const s of got.straps) {
      const w = quad.spec.layout.wheels.find((x) => x.name === s.wheel);
      const [first, last] = [s.points[0], s.points[s.points.length - 1]];
      for (const end of [first, last]) expect(Math.min(...rings.map((r) => r.distanceTo(new THREE.Vector3(...end)))), `${s.wheel}'s strap ends on a ring`).toBeLessThan(0.01);
      expect(first[2]).toBeGreaterThan(quad.object.position.z + w.z); // one ring ahead of the tyre, one behind
      expect(last[2]).toBeLessThan(quad.object.position.z + w.z);
      const top = Math.max(...s.points.map((p) => p[1]));
      expect(top, 'over the top of the tyre').toBeGreaterThan(P.deckY + 2 * w.radius);
      expect(top).toBeLessThan(P.deckY + 2 * w.radius + 0.03); // on it, not floating over it
    }
    expect(named(deck, /^strap$/)).toHaveLength(4);
    expect(named(deck, /^ratchet$/)).toHaveLength(4);
    // The winch's hook is on the quad's front.
    const hook = got.hook.position;
    expect(Math.abs(hook.z - got.front)).toBeLessThan(0.1);
    // Inside the deck's rails, and clear of the winch post.
    const qb = solidBox(quad.object);
    expect(qb.max.x).toBeLessThan(P.deckW / 2 - 0.08);
    expect(qb.max.z).toBeLessThan(P.winchZ - 0.1);
  });

  it('keeps the quad and its straps with the bed when it tips', async () => {
    const { rig, quad } = await strappedRig();
    const bed = rig.userData.trailer.getObjectByName('bed');
    const before = quad.object.getWorldPosition(new THREE.Vector3());
    bed.rotation.x = 0.2;
    rig.updateMatrixWorld(true);
    const after = quad.object.getWorldPosition(new THREE.Vector3());
    expect(after.distanceTo(before)).toBeGreaterThan(0.05);
    for (const s of named(bed, /^strap$/)) expect(s.parent.name).toBe('straps'); // in the deck's strap group, which tips with the bed (and comes off in one, #1347)
  });

  it('has no see-through gap: rays across the pickup\'s body and the trailer\'s rails all hit something', () => {
    for (const [model, zs, ys] of [
      [pickup, [-2.6, -2.1, -1.2, 0.7, 2.2], [0.62, 0.8, 1.0]], // the bed and the bonnet
      [pickup, [-0.6, -0.2, 0.2], [0.62, 0.8, 1.0, 1.4, 1.65]], // the cab, up to its roof
      [trailer, [-2.1, -1.5, -0.6, 0.5, 1.2, 1.8], [0.62, 0.7]],
    ]) {
      quickRays(model);
      model.updateMatrixWorld(true);
      const ray = new THREE.Raycaster();
      for (const z of zs) {
        for (const y of ys) {
          ray.set(new THREE.Vector3(5, y, z), new THREE.Vector3(-1, 0, 0));
          expect(ray.intersectObject(model, true).length, `${model.name} at y ${y}, z ${z}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('has no two faces fighting on one plane', () => {
    for (const model of [pickup, trailer]) {
      const found = coplanarOverlaps(model, { textured: true, skip: (o) => o.name === 'mirrorGlass' }).filter((f) => f.area > 3e-4);
      expect(found.map((f) => `${model.name} ${f.axis}${f.dir > 0 ? '+' : '-'} ${f.at.map((v) => v.toFixed(2)).join(',')} ${f.area?.toFixed?.(4)}`)).toEqual([]);
    }
  });

  it('stays under 90,000 triangles and 160 meshes once merged as a parked vehicle is', async () => {
    const { mergeParkedVehicle } = await import('../src/world/neighbourFarmProps.ts');
    const rig = rigMod.buildTransporter();
    let tris = 0;
    rig.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    expect(tris).toBeLessThan(90000);
    mergeParkedVehicle(rig);
    let meshes = 0;
    rig.traverse((o) => { if (o.isMesh) meshes++; });
    expect(meshes).toBeLessThan(160);
  });
});
