import { describe, it, expect, beforeAll } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { QuadPhysics, QUAD_LAYOUT } from '../src/vehicle/quadPhysics.js';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.js';

// A snow chain is on one wheel, not the whole vehicle (#142): the physics asks for the ground's feel under each wheel with that wheel's index,
// so the quad can hand surfaceFeel the chain share for that wheel alone.

describe('the ground\'s feel under each wheel', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it('is asked for with each wheel\'s own index, and that wheel takes the grip it gets', () => {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.createCollider(RAPIER.ColliderDesc.cuboid(50, 0.5, 50).setTranslation(0, -0.5, 0).setFriction(1));
    const phys = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x: 0, y: 0.5, z: 0, yaw: 0 }, 1, QUAD_LAYOUT);
    const asked = new Set();
    for (let k = 0; k < 90; k++) {
      phys.applyControls({ driveForce: 0, brake: 1, steer: 0, feelAt: (x, z, i) => (asked.add(i), { grip: i === 2 ? 0.5 : 1 }), dt: 1 / 60 });
      phys.update(1 / 60);
      world.step();
    }
    expect([...asked].sort()).toEqual([0, 1, 2, 3]);
    const grips = phys.wheelInfo.map((w) => w.grip);
    expect(grips[2]).toBeLessThan(grips[3] * 0.6); // only the wheel whose index was given less
  });
});
