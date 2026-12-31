import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildAllModels } from './helpers/vehicleModels.js';
import { looseParts } from './helpers/looseParts.js';
import { solids } from './helpers/sitSpots.js';
import { isSmallPart } from '../src/world/farDetail.ts';
import { HARTLEY_SPEC } from '../src/vehicle/quadSpecs.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { QuadPhysics } from '../src/vehicle/quadPhysics.ts';
import { TRACTOR_GROUND_OFFSET, TRACTOR_LAYOUT, poseBaleSpike, poseLogSplitter } from '../src/vehicle/tractorModel.ts';
import { HARTLEY_STOOD } from '../src/vehicle/hartleyBody.ts';

// The tractor's fittings and its wheels under it (#2343): nothing left in the air, nothing its wheels or what goes on its links run into, and drawn as it stands in play.

const LOCK = ((HARTLEY_SPEC.vehicle.maxSteerDeg ?? DEFAULT_VEHICLE_PARAMS.maxSteerDeg) * Math.PI) / 180;

it('is drawn as its springs hold it in play', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  world.createCollider(RAPIER.ColliderDesc.cuboid(300, 0.5, 300).setTranslation(0, -0.5, 0));
  const quad = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS, ...HARTLEY_SPEC.vehicle }, { x: 0, y: 0.8, z: 0, yaw: 0 }, 1, TRACTOR_LAYOUT);
  for (let i = 0; i < 400; i++) {
    quad.applyControls({ driveForce: 0, brake: 0, steer: 0, dt: 1 / 60 });
    quad.update(1 / 60);
    world.step();
  }
  expect(Math.abs(-TRACTOR_GROUND_OFFSET - quad.body.translation().y - HARTLEY_STOOD)).toBeLessThan(0.008);
});

describe('the tractor’s fittings', () => {
  let model;
  let layout;
  const part = (name) => model.getObjectByName(name);
  const stand = (lift, turn = 0) => {
    for (const w of layout.wheels) {
      part(w.name).position.set(w.x, w.radius + lift, w.z);
      if (w.front) part(w.name).rotation.y = turn;
    }
    model.updateMatrixWorld(true);
  };
  beforeAll(async () => {
    [{ model, layout }] = await buildAllModels(['hartley']);
    stand(HARTLEY_STOOD);
  }, 60000);

  it('has nothing in the air: every piece of it touches what holds it', () => {
    const solid = new Set();
    model.traverseVisible((o) => { if (o.isMesh && !/Beam|Halo/.test(o.name)) solid.add(o); });
    expect(looseParts(model, 0.0015, (o) => o.material.transparent || !solid.has(o))).toEqual([]);
  }, 60000);

  it('keeps its tyres off the body, the guards, the links and the bale spike, on its springs and at either lock', () => {
    const into = new Map();
    let tried = 0;
    for (const [how, lift] of [['hanging', 0], ['stood', HARTLEY_STOOD], ['down hard', HARTLEY_STOOD + 0.05]]) for (const side of [-1, 0, 1]) {
      stand(lift, side * LOCK);
      for (const w of layout.wheels) {
        if (!w.front && side) continue;
        const mine = new Set();
        part(w.name).traverse((o) => mine.add(o));
        const rest = solids(model, mine);
        const tyre = part(w.name).getObjectByName('tyre');
        const pos = tyre.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 1) {
          tried++;
          const { depth, what } = rest.depth(tyre.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i)));
          const key = `${w.name} in ${what}, ${how} at ${side}`;
          if (depth > 0.003) { into.set(key, Math.max(depth, into.get(key) ?? 0)); }
        }
      }
    }
    stand(HARTLEY_STOOD);
    expect(tried).toBeGreaterThan(500);
    expect([...into]).toEqual([]);
  }, 60000);

  it('takes the bale spike and the log splitter on its links, off its guards, its seat and its lamps', () => {
    const fits = (name, pose) => {
      pose();
      model.updateMatrixWorld(true);
      const mine = new Set();
      part(name).traverse((o) => mine.add(o));
      const rest = solids(model, mine);
      const into = new Map();
      part(name).traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 3) {
          const p = o.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i));
          if (p.y < 0.62 && p.z > -1.52) continue; // its feet are on the links' ends
          const { depth, what } = rest.depth(p);
          if (depth > 0.004) into.set(what, Math.max(depth, into.get(what) ?? 0));
        }
      });
      return [...into];
    };
    for (const y of [0.45, 1.1, 2.0]) expect(fits('baleSpike', () => poseBaleSpike(model, y)), `the spike at ${y}`).toEqual([]);
    expect(fits('logSplitter', () => { poseBaleSpike(model, 1.1, false); poseLogSplitter(model, 0.5); }), 'the splitter').toEqual([]);
    poseLogSplitter(model, 0, false);
    poseBaleSpike(model, 1.1);
  }, 60000);

  it('keeps its footplates 2 cm clear of the back tyres, which bounce past them', () => {
    const [plate, tyre] = ['footplate', 'wheel_rl'].map(part);
    const pos = plate.geometry.attributes.position;
    let near = Infinity;
    const wheel = tyre.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < pos.count; i++) {
      const p = plate.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i));
      if (Math.abs(p.x) > 0.46) near = Math.min(near, Math.hypot(p.y - wheel.y, p.z - wheel.z) - 0.585);
    }
    expect(near).toBeGreaterThan(0.02);
  });

  it('keeps its radiator inside the nose, which is narrower lower down', () => {
    const [nose, radiator] = ['nose', 'radiator'].map(part);
    const widest = (o, s, y) => {
      let far = 0;
      for (let z = 0.94; z < 1.03; z += 0.004) {
        const hit = new THREE.Raycaster(new THREE.Vector3(s, y + HARTLEY_STOOD, z), new THREE.Vector3(-s, 0, 0)).intersectObject(o)[0];
        far = Math.max(far, hit ? hit.point.x * s : 0);
      }
      return far;
    };
    for (const s of [1, -1]) for (const y of [0.535, 0.560, 0.600, 0.660]) expect(widest(nose, s, y) - widest(radiator, s, y), `at ${y}, side ${s}`).toBeGreaterThan(0);
  });

  it('rocks its front axle on its pin with its wheels, each rod still held at the gearbox', () => {
    const { follow } = model.userData.suspension;
    const rest = part('stubAxleLeft').position.y;
    const at = (name, x, y, z) => { model.updateMatrixWorld(true); return part('bodyRoot').worldToLocal(part(name).localToWorld(new THREE.Vector3(x, y, z))); };
    follow([rest + 0.05, rest - 0.05]);
    for (const [s, name] of [[1, 'axleRodsLeft'], [-1, 'axleRodsRight']]) {
      expect(at('axleBeam', s * 0.456, 0, 0.915).y - (0.470 + HARTLEY_STOOD), 'the kingpin’s housing').toBeCloseTo(s * 0.039, 2);
      const front = 0.878 - part(name).position.z;
      expect(at(name, s * 0.292, 0, front).y - at(name, s * 0.292, 0, 0).y, 'the drag link’s front end').toBeCloseTo(s * 0.031, 2);
      expect(part(name).position.y - HARTLEY_STOOD, 'its back end').toBeCloseTo(0.625, 2);
    }
    follow([rest, rest]);
    expect(part('axleBeam').rotation.z).toBe(0);
  });

  it('closes the ball of each lever over its end, and stands the pod’s post on the cowl', () => {
    for (const name of ['gearLever', 'rangeLever', 'spikeLever', 'handThrottle']) {
      const [knob, metal] = [new THREE.Box3(), new THREE.Box3()];
      part(name).traverse((o) => { if (o.isMesh) (/^(151515|b02a20)$/.test(o.material.color.getHexString()) ? knob : metal).expandByObject(o, true); });
      expect(knob.max.y, name).toBeGreaterThan(metal.max.y);
    }
    const mount = part('podMount').getWorldPosition(new THREE.Vector3());
    const [hit] = new THREE.Raycaster(mount.clone(), new THREE.Vector3(0, -1, 0)).intersectObject(part('cowl'), true);
    expect(hit.distance).toBeGreaterThan(0.10);
    expect(hit.distance).toBeLessThan(0.125);
  });

  it('leaves its bolts, hoses and dials out from across the farm, so it is drawn there in no more than 42,000 triangles', () => {
    let left = 0; // the old one was 47,088
    model.traverseVisible((o) => { if (o.isMesh && !isSmallPart(o) && !o.userData.farOff) left += (o.geometry.index ?? o.geometry.attributes.position).count / 3; });
    expect(left).toBeLessThanOrEqual(42000);
  });
});
