import { describe, it, expect } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { clearOfChassis, raisedFloor } from '../src/vehicle/dismount.js';
import { TOR_LAYOUT } from '../src/vehicle/cabModel.js';
import { QUAD_LAYOUT } from '../src/vehicle/quadPhysics.js';
import { TOR_SPEC } from '../src/vehicle/quadSpecs.js';

describe('stepping off', () => {
  it('moves the side, front and back spots clear of the Tor or Crag at its size', () => {
    const c = TOR_LAYOUT.chassis;
    const k = TOR_SPEC.scale ?? 1;
    const [x, z] = clearOfChassis([1.0, -0.15], c, k, 0.3);
    expect(x - 0.3).toBeGreaterThan(c.hx * k);
    expect(z).toBe(-0.15);
    expect(clearOfChassis([-1.0, -0.15], c, k, 0.3)[0] + 0.3).toBeLessThan(-c.hx * k);
    expect(-clearOfChassis([0, -1.7], c, k, 0.3)[1] - 0.3).toBeGreaterThan(c.hz * k);
    expect(clearOfChassis([0, 1.8], c, k, 0.3)[1] - 0.3).toBeGreaterThan(c.hz * k);
  });

  it("leaves a quad's spots where they were: they already clear its box", () => {
    for (const s of [[1.0, -0.15], [-1.0, -0.15], [0, -1.7], [0, 1.8]]) expect(clearOfChassis(s, QUAD_LAYOUT.chassis, 1, 0.3)).toEqual(s);
  });
});

describe('a raised floor beside a vehicle (#1693)', () => {
  it('finds the deck it stands on, but never the top of a fence or wall beside it', async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const ground = world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.17, 2).setTranslation(0, 0.17, 0)); // a deck 0.34 m high
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.05, 0.3, 2).setTranslation(3, 0.3, 0)); // a fence rail 0.6 m high
    world.step();
    const env = { physics: world, RAPIER, body: undefined, terrainHandle: ground.handle };
    expect(raisedFloor(env, 0.9, 0, 0.34 + 0.35, 0)).toBeCloseTo(0.34, 3); // a quad's middle 0.35 m over the deck
    expect(raisedFloor(env, 3, 0, 0.35, 0)).toBeNull(); // a quad on the ground beside the fence: its rail is no floor
    expect(raisedFloor(env, 6, 0, 0.35, 0)).toBeNull(); // only the ground there
  });
});
