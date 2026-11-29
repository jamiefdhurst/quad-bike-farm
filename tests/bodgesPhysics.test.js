import { describe, it, expect, beforeAll } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { QuadPhysics, QUAD_LAYOUT } from '../src/vehicle/quadPhysics.js';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.js';
import { Bodges } from '../src/vehicle/bodges.js';

// A bodged quad's wrong-size tyre (#165) pulls it to that tyre's side with the bars held straight: the quad's physics with the odd
// tyre's smaller radius and its pull, as quad.js gives them, driven straight ahead on flat ground.

// Drives for three seconds with the bars straight; returns how far it ended up to its own left (metres, negative is right).
function drift(tyre) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0).setFriction(1));
  const phys = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x: 0, y: 0.5, z: 0, yaw: 0 }, 1, QUAD_LAYOUT);
  const bodges = new Bodges();
  bodges.set(tyre === null ? [] : ['oddTyre'], tyre ?? undefined);
  phys.tyreScale = (i) => bodges.tyreScale(i);
  phys.applyParams();
  const start = phys.body.translation();
  const rot = phys.body.rotation();
  // The quad's own left at the start, from its rotation (+z is forward in the model, +x its left).
  const left = { x: 1 - 2 * (rot.y * rot.y + rot.z * rot.z), z: 2 * (rot.x * rot.z - rot.w * rot.y) };
  for (let k = 0; k < 180; k++) {
    phys.applyControls({ driveForce: 1500, brake: 0, steer: bodges.tyrePull(phys.forwardSpeed), dt: 1 / 60 });
    phys.update(1 / 60);
    world.step();
  }
  const end = phys.body.translation();
  return { side: (end.x - start.x) * left.x + (end.z - start.z) * left.z, radius: phys.wheelRadius(2) / phys.wheelRadius(0) };
}

describe('the odd tyre', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  it('pulls the quad to its side with the bars straight, and a matching set runs straight', () => {
    const none = drift(null);
    const rl = drift(2);
    const rr = drift(3);
    expect(Math.abs(none.side)).toBeLessThan(0.15);
    expect(rl.side).toBeGreaterThan(0.5); // to the left, the rear left tyre's side
    expect(rr.side).toBeLessThan(-0.5);
    expect(rl.radius).toBeLessThan(1); // and in the physics it is smaller too
  });
});
