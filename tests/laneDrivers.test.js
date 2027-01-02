import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { loadCompanionGltf } from './helpers/girlModels.js';
import { LANE_KINDS, A_ROAD_KINDS, DEFAULT_TRAFFIC_PARAMS, TRAFFIC_PARAM_RANGES } from '../src/world/traffic.ts';
import { RolesToday } from '../src/npc/roles.ts';

// Whoever drives what goes by on the lane, Back Lane and the A-road (#1740): a woman sat in that vehicle's own seat with her hands on its wheel, near and far.

const KINDS = [...new Map([...Object.values(LANE_KINDS), ...Object.values(A_ROAD_KINDS)].map((k) => [k.model, k])).values()];
const MODELS = KINDS.map((k) => k.model);
let gltf;
let TrafficView;
let wantedBodies;
let drivers;
const bodies = new Map();
let view;

beforeAll(async () => {
  gltf = await loadCompanionGltf({ paint: true });
  ({ TrafficView, wantedBodies } = await import('../src/visitors/trafficView.ts'));
  view = new TrafficView(new THREE.Scene(), () => 0, gltf, null, () => 0, new RolesToday(1, 1, () => ({ temperature: 18 })));
  drivers = view.drivers;
  for (const k of KINDS) {
    const body = view.make(k.model, k.colours[0], true, k.regs[0]);
    view.place(body, { x: 0, z: 0, yaw: 0, speed: 0 }, 0, 0);
    body.object.updateMatrixWorld(true);
    bodies.set(k.model, body);
  }
  while (drivers.buildNext(new Map(MODELS.map((m) => [m, m])), (key) => bodies.get(key)));
}, 120000);

/** The eye `away` metres in front of a body, looking back at it. */
const eyeAt = (body, away) => {
  const eye = new THREE.Object3D();
  eye.position.copy(body.object.position).add(new THREE.Vector3(0, 1, away));
  return eye; // looking down -z
};
const inBody = (model, fn) => {
  const body = bodies.get(model);
  drivers.sit(body);
  drivers.update(0.02, eyeAt(body, 5), 18);
  body.object.updateMatrixWorld(true);
  const { who, figure } = drivers.sat.get(body);
  try {
    return fn({ body, rig: drivers.drivers[who].rig, d: drivers.drivers[who], figure });
  } finally {
    drivers.leave(body);
  }
};
const at = (o) => o.getWorldPosition(new THREE.Vector3());
/** The world points of her still figure. */
const points = (figure) => {
  figure.updateWorldMatrix(true, false);
  const { position } = figure.geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(figure.matrixWorld));
};
const solid = (body, figure, rig) => {
  const out = [];
  const hers = new Set();
  rig.root.traverse((o) => hers.add(o));
  body.object.traverse((o) => { if (o.isMesh && o !== figure && !hers.has(o) && !/beam/i.test(o.name)) out.push(o); });
  return out;
};
const firstHit = (from, way, meshes) => new THREE.Raycaster(from, way).intersectObjects(meshes, false)[0];
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

describe('a passing driver in every vehicle on the lanes (#1740)', () => {
  it('has them all to try: every kind the lane and the A-road deal', () => {
    expect([...MODELS].sort()).toEqual(['finch', 'griffin', 'lorry', 'passingCrag', 'tor', 'tractor', 'utv']);
  });

  for (const model of MODELS) {
    it(`sits in the ${model}'s own seat, her head under its roof, her feet on its floor and her hands on its wheel`, () => {
      inBody(model, ({ body, rig, figure }) => {
        const seat = body.object.getObjectByName('riderAnchor') ?? body.seat; // the model's own seat, where the girls sit to drive the farm's (the lorry has no other)
        const hips = at(rig.bones.Hips);
        const s = at(seat);
        expect(Math.abs(hips.x - s.x), 'across').toBeLessThan(0.03);
        expect(hips.y - s.y, 'over the seat').toBeGreaterThan(-0.02);
        expect(hips.y - s.y, 'over the seat').toBeLessThan(0.08);
        expect(Math.abs(hips.z - s.z), 'along').toBeLessThan(0.21); // as far forward as the girls slide to reach a wheel
        const meshes = solid(body, figure, rig);
        // Her head is under the roof: nothing of it comes up through, and there is a roof over it, but on the tractor, which has none.
        const head = at(rig.bones.Head);
        const mine = points(figure);
        const top = mine.reduce((a, p) => (p.y > a.y ? p : a));
        expect(top.y).toBeGreaterThan(head.y);
        const roof = firstHit(new THREE.Vector3(head.x, head.y, head.z), UP, meshes);
        if (model === 'tractor') expect(roof).toBeUndefined();
        else expect(roof?.point.y - top.y, 'clear of the roof').toBeGreaterThan(0.01);
        // Her feet are on the floor: not through it, nor hung over it. Her heel is on it even where the ball of her foot is up on a pedal.
        for (const side of ['Left', 'Right']) {
          const ankle = at(rig.bones[`${side}Foot`]);
          const floor = firstHit(ankle.clone().addScaledVector(UP, 0.02), DOWN, meshes);
          const sole = Math.min(...mine.filter((p) => Math.hypot(p.x - ankle.x, p.z - ankle.z) < 0.07).map((p) => p.y));
          expect(sole - floor?.point.y, `${side} heel over the floor`).toBeGreaterThan(-0.03);
          expect(sole - floor?.point.y, `${side} heel over the floor`).toBeLessThan(0.06);
        }
        const marks = ['L', 'R'].map((f) => at(body.object.getObjectByName(`foot${f}_riderAnchor`)));
        for (const m of marks) {
          const floor = firstHit(m.clone().addScaledVector(UP, 0.12), DOWN, meshes);
          expect(Math.abs(floor?.point.y - m.y), 'a floor or a pedal under each foot').toBeLessThan(0.08); // a pedal's pad stands up to 7 cm off it
        }
        for (const [hand, grip] of [['LeftHand', 'gripLeft'], ['RightHand', 'gripRight']]) {
          const g = body.object.getObjectByName(grip).localToWorld(new THREE.Vector3(0, 0.055, 0));
          expect(at(rig.bones[hand]).distanceTo(g), hand).toBeLessThan(0.03);
        }
      });
    });

    it(`is the same figure in the ${model} from further off: still, one mesh, in the same place`, () => {
      inBody(model, ({ body, rig, d, figure }) => {
        expect(rig.root.visible).toBe(true);
        expect(figure.visible).toBe(false);
        const near = ['Head', 'LeftHand', 'RightHand', 'LeftFoot'].map((b) => at(rig.bones[b]));
        drivers.update(0.02, eyeAt(body, 40), 18);
        expect(d.at).toBeNull();
        expect(rig.root.visible).toBe(false);
        expect(figure.visible).toBe(true);
        expect(figure.geometry.index ? figure.geometry.index.count / 3 : figure.geometry.attributes.position.count / 3).toBeLessThan(850);
        const mine = points(figure);
        for (const p of near) expect(Math.min(...mine.map((q) => q.distanceTo(p)))).toBeLessThan(0.12);
      });
    });
  }

  it('sits nobody anywhere but the model\'s own seat', async () => {
    const { MODELS: specs } = await import('../src/vehicle/vehicleBodies.ts');
    for (const model of MODELS) {
      const body = bodies.get(model);
      const anchor = body.object.getObjectByName('riderAnchor');
      if (!anchor) expect(model).toBe('lorry');
      else expect(at(anchor).distanceTo(at(body.seat).add(new THREE.Vector3(0, 0.02, 0))), model).toBeLessThan(0.002);
    }
    const { buildLoaderTractorModel, LOADER_TRACTOR_SEAT } = await import('../src/vehicle/loaderTractorModel.ts');
    expect(buildLoaderTractorModel()).toBeTruthy();
    expect(specs.loaderTractor.seat).toBe(LOADER_TRACTOR_SEAT);
  });
});

describe('which of them is her whole self', () => {
  const van = () => bodies.get('passingCrag');
  const tor = () => bodies.get('tor');

  it('is the nearest she drives, in view and within `driverNear`', () => {
    drivers.sit(van());
    drivers.sit(tor());
    const [a, b] = [drivers.sat.get(van()).who, drivers.sat.get(tor()).who];
    expect(a).not.toBe(b); // two out are driven by two women
    const d = drivers.drivers[a];
    drivers.update(0.02, eyeAt(van(), 17), 18);
    expect(d.at).toBe(van());
    drivers.update(0.02, eyeAt(van(), 20), 18); // a little further on she keeps it
    expect(d.at).toBe(van());
    drivers.update(0.02, eyeAt(van(), 22), 18);
    expect(d.at).toBeNull();
    const behind = eyeAt(van(), 12);
    behind.rotation.y = Math.PI; // it is behind you
    const moved = d.rig.mixer.time;
    drivers.update(0.02, behind, 18);
    expect(d.at).toBeNull();
    expect(d.rig.mixer.time).toBe(moved); // and no rig is moved out of sight
    drivers.update(0.02, eyeAt(van(), 5), 0); // the tuning can have none
    expect(d.at).toBeNull();
    drivers.leave(van());
    drivers.leave(tor());
    expect(drivers.sat.size).toBe(0);
  });

  it('moves her on ten times a second and not every frame, and casts her shadow only where there is no roof', () => {
    const shadowOf = (d) => { let on = 0; d.rig.model.traverse((o) => { if (o.castShadow) on++; }); return on; };
    const tractor = bodies.get('tractor');
    for (const [body, shadows] of [[van(), 0], [tractor, 1]]) {
      drivers.sit(body);
      const d = drivers.drivers[drivers.sat.get(body).who];
      const eye = eyeAt(body, 5);
      drivers.update(0.016, eye, 18);
      const from = d.rig.mixer.time;
      let moves = 0;
      for (let i = 0, was = from; i < 60; i++) {
        drivers.update(1 / 60, eye, 18);
        if (d.rig.mixer.time !== was) moves++;
        was = d.rig.mixer.time;
      }
      expect(moves).toBeGreaterThanOrEqual(8);
      expect(moves).toBeLessThanOrEqual(10);
      expect(d.rig.mixer.time - from).toBeGreaterThan(0.85); // and by all the time that has gone
      expect(shadowOf(d)).toBe(shadows);
      drivers.leave(body);
    }
  });

  it('makes nothing as they come, go and change over', () => {
    const eyes = [40, 10, 3, 30].map((away) => eyeAt(van(), away));
    const made = () => [new THREE.BufferGeometry().id, new THREE.MeshBasicMaterial().id, new THREE.Texture().id, new THREE.Object3D().id];
    const from = made();
    for (let round = 0; round < 3; round++) {
      for (const body of bodies.values()) drivers.sit(body);
      for (const eye of eyes) drivers.update(0.02, eye, 18);
      for (const body of bodies.values()) drivers.leave(body);
    }
    expect(made().map((id, i) => id - from[i])).toEqual([1, 1, 1, 1]); // the four this asks with
  });

  it('is a distance in the traffic\'s tuning', () => {
    const [min, max] = TRAFFIC_PARAM_RANGES.driverNear;
    expect(DEFAULT_TRAFFIC_PARAMS.driverNear).toBeGreaterThan(min);
    expect(DEFAULT_TRAFFIC_PARAMS.driverNear).toBeLessThan(max);
  });
});

describe('the view with its drivers', () => {
  it('sends nothing by until they are built, and then each with one', () => {
    const scene = new THREE.Scene();
    const v = new TrafficView(scene, () => 0, gltf, null, () => 0, new RolesToday(1, 1, () => ({ temperature: 3 })));
    for (const w of wantedBodies()) v.masters.set(`${w.model}:${w.colour}:${w.reg ?? ''}`, bodies.get(w.model) ?? bodies.get('tor'));
    const ask = { model: 'tor', colour: LANE_KINDS.tor.colours[0], reg: LANE_KINDS.tor.regs[0] };
    expect(v.ready(ask)).toBe(false);
    while (v.buildNext());
    expect(v.ready(ask)).toBe(true);
    expect(v.drivers.drivers.every((d) => d.sleeves && d.wears.some((x) => x.includes('jumper')))).toBe(true); // a cold day
    const vehicle = { ...ask, drive: { x: 0, z: 0, yaw: 0, speed: 5 } };
    v.update(0.02, { vehicles: [vehicle], visit: null }, 0);
    const body = v.shown.get(vehicle);
    expect(v.drivers.sat.has(body)).toBe(true);
    expect(body.seat.children.some((o) => o.name === 'laneDriver' && o.visible)).toBe(true);
    // You are beside it as it goes, with her whole self in it: she is out of it, and whoever has it next is seen in it from far off.
    v.eye = eyeAt(body, 5);
    v.update(0.02, { vehicles: [vehicle], visit: null }, 0);
    const d = v.drivers.drivers[v.drivers.sat.get(body).who];
    expect(d.at).toBe(body);
    v.update(0.02, { vehicles: [], visit: null }, 0);
    expect(v.drivers.sat.size).toBe(0);
    expect(body.seat.children).toEqual([]);
    expect(d.at).toBeNull();
    expect(d.rig.root.parent).toBe(scene);
    v.eye = eyeAt(body, 200);
    for (let i = 0; i < v.drivers.figures.length; i++) { // whichever figure she is given
      const next = { ...ask, drive: { x: 0, z: 0, yaw: 0, speed: 5 } };
      v.update(0.02, { vehicles: [next], visit: null }, 0);
      expect(v.shown.get(next).seat.children.filter((o) => o.name === 'laneDriver' && o.visible)).toHaveLength(1);
      v.update(0.02, { vehicles: [], visit: null }, 0);
    }
  }, 60000);
});
