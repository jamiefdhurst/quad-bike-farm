import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { QuadPhysics, QUAD_LAYOUT, settledWheels } from '../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { PLOVER_SPEC, QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { PLOVER_LAYOUT, PLOVER_GROUND_OFFSET } from '../src/vehicle/ploverModel.js';
import { readSource } from '../tools/sourceFiles.mjs';

// Where the wheels stand settled on their springs, worked out without the physics (#1618), for the barn finds' tarps, which are draped before the
// physics has posed a wheel: checked against the physics itself, the vehicle stood a second and a half on flat ground with its brakes on.

const settle = (layout, params, offset) => {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setFriction(1));
  const phys = new QuadPhysics(world, RAPIER, params, { x: 0, y: -offset + 0.05, z: 0, yaw: 0 }, 1, layout);
  for (let i = 0; i < 90; i++) {
    phys.applyControls({ driveForce: 0, brake: 30, steer: 0, dt: 1 / 60 });
    phys.update(1 / 60);
    world.step();
  }
  return layout.wheels.map((_, i) => phys.wheelState(i).suspension);
};

describe('wheels settled on their springs', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it.each([
    ['the old bike', PLOVER_LAYOUT, PLOVER_SPEC, PLOVER_GROUND_OFFSET],
    ['a quad', QUAD_LAYOUT, QUAD_SPECS.find((s) => s.id === 'farm300'), -0.36],
  ])('puts %s’s wheels within 1.5 cm of where the physics settles them', (_, layout, spec, offset) => {
    const params = { ...DEFAULT_VEHICLE_PARAMS, ...spec.vehicle };
    const lengths = settle(layout, params, offset);
    settledWheels(layout, params).forEach((p, i) => {
      const w = layout.wheels[i];
      expect(p.name).toBe(w.name);
      expect([p.x, p.z]).toEqual([w.x, w.z]); // at its axle, not the model's origin
      expect(p.y).toBeCloseTo((w.y ?? layout.topY) - lengths[i], 1.5); // within 1.5 cm
      expect(p.y).toBeGreaterThan((w.y ?? layout.topY) - params.suspensionRestLength); // higher than the spring at full length
    });
  });
});

describe('the barn finds drape their tarps over their wheels where they stand', () => {
  it('poses each wheel where settledWheels says, not at the model’s origin', async () => {
    const { Quad } = await import('../src/vehicle/quad.js');
    const model = new THREE.Group();
    for (const w of PLOVER_LAYOUT.wheels) model.add(Object.assign(new THREE.Group(), { name: w.name }));
    const params = { ...DEFAULT_VEHICLE_PARAMS, ...PLOVER_SPEC.vehicle };
    expect(Quad.prototype.poseWheelsSettled.call({ layout: PLOVER_LAYOUT, params, scale: 1, model })).toBe(model);
    for (const p of settledWheels(PLOVER_LAYOUT, params)) expect(model.getObjectByName(p.name).position.toArray()).toEqual([p.x, p.y, p.z]);
  });

  it('poses them in game.js before each find’s tarp is built', () => {
    const src = readSource('src/game.js') + readSource('src/farm/vehicleDeal.ts'); // the rusty quad is dealt in the load's deal (#1890)
    expect(src.match(/unit\.tarp = buildTarp\(/g)).toHaveLength(2); // the rusty quad's and the old bike's
    expect(src.match(/unit\.tarp = buildTarp\(unit\.quad\.poseWheelsSettled\(\)\)/g)).toHaveLength(2);
  });
});
