import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { QuadPhysics } from '../src/vehicle/quadPhysics.js';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.js';
import { CARS, CAR_GROUND_OFFSET, CAR_REST_SAG } from '../src/vehicle/carModel.js';
import { BARN_NEW } from '../src/world/barnPlan.js';
import { buildAllModels } from './helpers/vehicleModels.js';

// The cars stand clear of the road (#612): each settled on its springs on flat ground, as the game's physics has it, with every wheel on the
// road, and the lowest point of its body (mudflaps, exhaust, seat frames, sills: anything drawn but the wheels and the headlamps' beams) at
// least its body file's `clearance` above it. On its springs a car sits about 9.6 cm below where its model is drawn, so this is measured
// in the physics rather than read off the model.

const KINDS = Object.keys(CARS);
let models;

/** The chassis origin's height once the car has stood two seconds on flat ground with its brakes on, and whether each wheel touches. */
function settle(spec, layout) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setFriction(1));
  const k = spec.scale ?? 1;
  const phys = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle }, { x: 0, y: -CAR_GROUND_OFFSET * k + 0.05, z: 0, yaw: 0 }, k, layout);
  for (let i = 0; i < 120; i++) {
    phys.applyControls({ driveForce: 0, brake: 30, steer: 0, dt: 1 / 60 });
    phys.update(1 / 60);
    world.step();
  }
  return { y: phys.body.translation().y, contacts: layout.wheels.map((_, i) => phys.vehicle.wheelIsInContact(i)) };
}

/** The lowest and highest points of the body as drawn (ground at y 0 in the model), leaving out the wheels and the lamps' beams. */
function bodyExtent(model) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  model.traverse((o) => {
    if (!o.isMesh || !o.visible || /beam/i.test(o.name)) return;
    for (let p = o; p; p = p.parent) if (/^wheel_/.test(p.name)) return;
    box.union(new THREE.Box3().setFromObject(o));
  });
  return box;
}

describe('the cars stand clear of the road', () => {
  beforeAll(async () => {
    await RAPIER.init();
    models = (await buildAllModels()).filter((m) => KINDS.includes(m.spec.id));
  });

  it('builds every car', () => {
    expect(models.map((m) => m.spec.id).sort()).toEqual([...KINDS].sort());
  });

  it.each(KINDS)('settles the %s with all four wheels on the road and its body at least its set height above it', (kind) => {
    const { spec, model, layout } = models.find((m) => m.spec.id === kind);
    const k = spec.scale ?? 1;
    const rest = settle(spec, layout);
    expect(rest.contacts).toEqual([true, true, true, true]);
    expect(rest.y).toBeCloseTo(k * (-CAR_GROUND_OFFSET - CAR_REST_SAG), 2); // the sag the layout gives is the one the physics has
    const low = rest.y + k * (CAR_GROUND_OFFSET + bodyExtent(model).min.y);
    expect(CARS[kind].clearance).toBeGreaterThanOrEqual(0.12);
    expect(low).toBeGreaterThanOrEqual(CARS[kind].clearance);
    // And the physics' own box, which is what meets a rut or the ford's edge, is no lower than the sills.
    const c = layout.chassis;
    expect(rest.y + k * (c.y - c.hy)).toBeGreaterThanOrEqual(CARS[kind].clearance);
  });

  it.each(KINDS)('keeps the %s low and narrow enough for the barn doors', (kind) => {
    const { spec, model } = models.find((m) => m.spec.id === kind);
    const k = spec.scale ?? 1;
    const box = bodyExtent(model);
    const rest = settle(spec, models.find((m) => m.spec.id === kind).layout);
    expect(rest.y + k * (CAR_GROUND_OFFSET + box.max.y)).toBeLessThan(BARN_NEW.door.height - 1);
    expect(k * (box.max.x - box.min.x)).toBeLessThan(2 * BARN_NEW.door.halfWidth - 2);
  });
});
