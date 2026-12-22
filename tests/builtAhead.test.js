import { describe, it, expect, beforeAll, vi } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { countBuilt } from './helpers/countBuilt.js';
import { chances } from '../src/core/random.ts';

// What arrives in play is built before it (#1801): a vehicle the mover brings is made from a look built behind a card, the mover's trailer is
// refitted to each load, and every vehicle's parts that were made on first use (what is under the seat, the Yak's bed bay, the tyres' worn looks,
// a cracked plastic's marks) are made ahead and only shown. Each is held here to making nothing at the moment it happens in play, counted as the
// smoke test's play part counts it (tools/builtInPlay.mjs).

let m;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  await RAPIER.init();
  m = {
    ...(await import('../src/vehicle/quad.ts')),
    ...(await import('../src/vehicle/quadUnit.ts')),
    ...(await import('../src/vehicle/looksAhead.ts')),
    ...(await import('../src/vehicle/partsAhead.ts')),
    ...(await import('../src/vehicle/quadSpecs.ts')),
    YAK_SPEC: (await import('./helpers/vehicleModels.js')).ALL_SPECS.find((s) => s.utv),
    ...(await import('../src/engine/engineModel.ts')),
    ...(await import('../src/engine/engineParams.ts')),
    ...(await import('../src/effects/mudCoat.ts')),
    ...(await import('../src/vehicle/underSeat.ts')),
    ...(await import('../src/vehicle/utvModel.ts')),
    ...(await import('../src/vehicle/detail/tread.ts')),
    ...(await import('../src/visitors/moverRig.ts')),
    ...(await import('../src/vehicle/transporterModel.ts')),
    ...(await import('../src/vehicle/plantTrailerModel.ts')),
  };
}, 60000);

const world = { heightAt: () => 0, groundHeightAt: () => 0, mudAt: () => 0, puddleAt: () => 0, bogAt: () => 0 };
const farm300 = () => m.QUAD_SPECS.find((s) => s.id === 'farm300');

/** A Quad on flat ground as QuadUnit builds it, from `look` if given. */
function quadFrom(spec, look = null) {
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  return new m.Quad({
    scene: new THREE.Scene(), physics, RAPIER, world, spawn: { x: 0, y: 0.6, z: 0, yaw: 0 },
    engine: new m.EngineModel({ ...m.DEFAULT_ENGINE_PARAMS, ...spec.engine }, { random: () => 0.5 }),
    look, luck: chances(1, 'test'), ...m.quadOptions(spec),
  });
}

describe('a vehicle the mover brings, built from its look made ahead', () => {
  it('builds no geometry, material or texture of its own as it is made', () => {
    const spec = farm300();
    const look = m.buildLookAhead(spec, world, 1, 'test');
    let q;
    const made = countBuilt(() => (q = quadFrom(spec, look.quad)));
    expect(made).toEqual([]);
    expect(q.model).toBe(look.quad.model);
    expect(q.proxy.parent).toBe(q.model);
    expect(q.spotlamps).toBeTruthy();
    // and built without one, as at the load, it makes its model
    expect(countBuilt(() => quadFrom(spec)).length).toBeGreaterThan(100);
  });

  it('has the same fittings and parts as one built at the load', () => {
    const spec = farm300();
    const ahead = quadFrom(spec, m.buildLookAhead(spec, world, 1, 'test').quad);
    const now = quadFrom(spec);
    const names = (q) => { const out = []; q.model.traverse((o) => o.name && out.push(o.name)); return out.sort(); };
    expect(names(ahead)).toEqual(names(now));
    expect(ahead.canBodge).toBe(now.canBodge);
    expect([ahead.snorkel.fitted, ahead.snowBlade.fitted]).toEqual([now.snorkel.fitted, now.snowBlade.fitted]);
    // and every part where it stands on one built at the load: the spotlamps take their height from the headlamps as they stand when fitted
    const at = (q) => { q.model.updateMatrixWorld(true); const out = []; q.model.traverse((o) => o.isMesh && out.push(o.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(4)))); return out; };
    expect(at(ahead)).toEqual(at(now));
  });

  it('keeps its smoke out of the scene until it is used, and the steam off a hot engine hidden', () => {
    const scene = new THREE.Scene();
    const holder = new THREE.Group();
    const smokes = m.unitSmokes(farm300(), holder, world, 1, 'test');
    expect(scene.children.length).toBe(0);
    expect(smokes.heatSteam.points.visible).toBe(false);
    expect(countBuilt(() => Object.values(smokes).forEach((fx) => fx?.moveTo(scene)))).toEqual([]);
    expect(smokes.smoke.points.parent).toBe(scene);
  });
});

describe('the looks made ahead (looksAhead.js)', () => {
  // A stand-in look: built at once, its bake and parts a step each.
  const fake = () => {
    let bake = 2;
    return { coat: { wearBaked: false, bakeStep() { this.wearBaked = --bake <= 0; return !this.wearBaked; } }, parts: [1, 2][Symbol.iterator]() };
  };

  it('builds one a call, bakes it and makes its parts, then hands it over once', () => {
    const store = new m.LooksAhead(fake);
    store.want([{ key: 'a', spec: {} }, { key: 'b', spec: {} }]);
    expect(store.done).toBe(false);
    let t = 0;
    const now = () => t++; // each look of the clock a millisecond
    for (let i = 0; i < 20 && store.step(4, now); i++);
    expect(store.done).toBe(true);
    expect(store.ready('a')).toBe(true);
    const a = store.take('a');
    expect(a).toBeTruthy();
    expect(store.take('a')).toBe(null);
  });

  it('lets go of an ad no longer on the board, and keeps the one bought for the vehicle it became', () => {
    const specs = { farm300: farm300() };
    const ad = (id, colour) => ({ id, specId: 'farm300', colour, hours: 10, miles: 20, wear: 0.3, bodyWear: 0.2, price: 500 });
    const a = ad(1, 0x111111);
    const b = ad(2, 0x222222);
    const store = new m.LooksAhead(fake);
    store.want(m.arrivalsWanted([a, b], [], specs));
    while (store.step(1000));
    // `a` bought (classifieds.ts copies the ad into its record) and `b` gone from the board
    const record = { specId: a.specId, unitId: 'farm300-2', colour: a.colour, hours: a.hours, miles: a.miles, wear: a.wear, bodyWear: a.bodyWear, price: a.price, boughtDay: 1 };
    store.want(m.arrivalsWanted([], [record], specs));
    expect(store.looks.size).toBe(1);
    expect(store.ready(m.boughtLookKey(record))).toBe(true);
    expect(m.boughtLookKey(record)).toBe(m.adLookKey(a));
  });

  it('wants a look for each ad and each vehicle bought and not brought, under the keys the delivery takes', () => {
    const specs = { farm300: farm300() };
    const ad = { id: 3, specId: 'farm300', colour: 0x112233, hours: 10, miles: 20, wear: 0.3, bodyWear: 0.2 };
    const bought = [{ specId: 'farm300', unitId: 'farm300-2', colour: 0x445566, hours: 1, miles: 1, wear: 0, bodyWear: 0 }, { specId: 'farm300', unitId: 'farm300-3', deliveredDay: 2 }];
    const jobs = m.arrivalsWanted([ad, { id: 4, specId: 'gone' }], bought, specs);
    expect(jobs.map((j) => j.key)).toEqual([m.adLookKey(ad), m.boughtLookKey(bought[0])]);
    expect(jobs[0].key).not.toBe(jobs[1].key);
    expect(jobs[0].spec.bodyColor).toBe(0x112233);
  });

  it('bakes a real look and makes all its tyres\' worn looks, as its tread is dealt only when it comes', () => {
    const store = new m.LooksAhead((spec) => m.buildLookAhead(spec, world, 1, 'test'));
    store.want([{ key: 'k', spec: farm300() }]);
    for (let i = 0; i < 5000 && store.step(50); i++);
    expect(store.ready('k')).toBe(true);
    const look = store.take('k');
    for (const geo of m.tyresOf(look.quad.model)) expect(geo.userData.tyre.variants.filter(Boolean).length).toBe(3);
  });
});

describe('parts made ahead, shown in play (partsAhead.js)', () => {
  it('lifts a quad\'s seat, tips the Yak\'s bed, wears a tyre and cracks a plastic with nothing built', () => {
    const quad = quadFrom(farm300());
    for (const _ of quad.partsAheadSteps()); // eslint-disable-line no-unused-vars
    expect(quad.model.userData.seatLift?.built?.visible).toBe(false);
    const tyre = m.tyresOf(quad.model)[0];
    const made = countBuilt(() => {
      m.poseSeat(quad.model, 0.6);
      for (const look of [1, 2, 3]) m.wornTyre(tyre, look);
      quad.plasticMarks.sync({ cracked: 1, tied: 0 });
      quad.plasticMarks.sync({ cracked: -1, tied: 1 << 1 });
    });
    expect(made).toEqual([]);
    expect(quad.plasticMarks.group.children.filter((c) => c.visible).map((c) => c.name)).toEqual(['plastic_frontRight']);

    const utv = quadFrom(m.YAK_SPEC);
    for (const _ of utv.partsAheadSteps()); // eslint-disable-line no-unused-vars
    expect(countBuilt(() => m.poseUtvBed(utv.model, { tip: 0.5, gate: 0 }))).toEqual([]);
    expect(utv.model.getObjectByName('bedBay').visible).toBe(true);
  });

  it('makes a tyre only its next worn look once its tread is known', () => {
    expect(m.nextLook(0.9)).toEqual([0, 1]);
    expect(m.nextLook(0.1)).toEqual([3]);
  });
});

describe('the mover\'s one trailer (visitors/moverRig.ts)', () => {
  const wheelsA = [{ name: 'fl', x: 0.45, z: 0.6, radius: 0.28 }, { name: 'fr', x: -0.45, z: 0.6, radius: 0.28 }, { name: 'rl', x: 0.45, z: -0.6, radius: 0.28 }, { name: 'rr', x: -0.45, z: -0.6, radius: 0.28 }];
  const wheelsB = wheelsA.map((w) => ({ ...w, z: w.z * 1.4 + 0.3, radius: 0.5, x: w.x * 1.3 }));

  it('straps each load as a new trailer would, with nothing built', () => {
    const rig = new m.MoverRig();
    rig.fit(wheelsA, 1.2, 0.3);
    let got;
    const made = countBuilt(() => (got = rig.fit(wheelsB, 1.8, 0.4)));
    expect(made).toEqual([]);
    const fresh = m.strapWheels(m.buildPlantTrailerModel(), wheelsB).straps;
    expect(got.map((s) => s.points)).toEqual(fresh.map((s) => s.points));
    const shown = rig.sets.filter((s) => s.strap.visible).length;
    expect(shown).toBe(fresh.length);
    // the strap's webbing lies on the path given
    const pos = rig.sets[0].strap.geometry.attributes.position;
    const mid = new THREE.Vector3().fromBufferAttribute(pos, 12).add(new THREE.Vector3().fromBufferAttribute(pos, 13)).multiplyScalar(0.5);
    expect(mid.distanceTo(new THREE.Vector3(...got[0].points[6]))).toBeLessThan(1e-5);
  });

  it('runs the winch\'s rope from under its drum to the load\'s front', () => {
    const rig = new m.MoverRig();
    rig.fit(wheelsA, 1.5, 0.35);
    rig.straps.updateMatrixWorld(true);
    const end = rig.hook.getWorldPosition(new THREE.Vector3());
    const toDeck = rig.straps.worldToLocal(end.clone());
    expect(toDeck.z).toBeCloseTo(1.5 + 0.02 + 0.025, 2);
  });
});

describe('the card\'s share of building ahead (start/buildAhead.ts)', () => {
  it('is not done until the wear is baked and every vehicle\'s parts are made, and builds only what is not built yet', async () => {
    const { buildAhead } = await import('../src/start/buildAhead.ts');
    const made = [];
    const unit = (id) => ({ quad: { *partsAheadSteps() { if (!made.includes(id)) { made.push(id); yield; } } } });
    const rig = {};
    const g = { moverRig: rig, trafficHost: { road: { buildAhead: vi.fn() } }, market: { ads: [], bought: [] }, specsById: {}, world, units: [unit('a'), unit('b')] };
    expect(buildAhead(g, 50, false)).toBe(true); // the wear not baked: no parts yet
    expect(made).toEqual([]);
    expect(buildAhead(g, 50, true)).toBe(false);
    expect(made).toEqual(['a', 'b']);
    expect(g.moverRig).toBe(rig);
    expect(g.trafficHost.road.buildAhead).toHaveBeenCalledTimes(2);
  });
});
