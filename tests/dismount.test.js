import { describe, it, expect } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { clearOfChassis, raisedFloor, findStepOff } from '../src/vehicle/dismount.ts';
import { TOR_LAYOUT } from '../src/vehicle/cabModel.ts';
import { QUAD_LAYOUT } from '../src/vehicle/quadPhysics.ts';
import { TOR_SPEC } from '../src/vehicle/quadSpecs.ts';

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

describe('stepping off beside something low (#1693)', () => {
  it('puts you on the free ground on the other side before the top of a pallet beside you', async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const ground = world.createCollider(RAPIER.ColliderDesc.cuboid(20, 0.5, 20).setTranslation(0, -0.5, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.6, 0.075, 0.6).setTranslation(1.1, 0.075, 0)); // a pallet on the left, 0.15 m high
    world.step();
    const env = { physics: world, RAPIER, terrainHandle: ground.handle, heightAt: () => 0, capsule: { halfHeight: 0.55, radius: 0.3, feetToCentre: 0.85 } };
    const vehicle = { chassis: QUAD_LAYOUT.chassis, scale: 1, toWorld: (lx, lz) => ({ x: lx, z: lz }), standY: 0.36, body: undefined };
    const spot = findStepOff(env, vehicle);
    expect(spot.x).toBeLessThan(0); // the right side, on the ground
    expect(spot.y).toBeCloseTo(0.05, 3);
  });
});

describe('hemmed in on every side (#1912)', () => {
  // The smoke test's `load` and `unload` verbs once left the fleet piled at the foot of the bale trailer's ramp: the t185 with a quad either side, one
  // behind and one in front. There is nowhere to step off, so findStepOff says so rather than putting you inside one; the smoke test now puts each
  // vehicle back where it stood after its verbs (tools/smokeActions.mjs doVehicleVerbs). Take one away and its side is the way off.
  const T185_CHASSIS = { hx: 0.3, hz: 0.9 };
  const QUAD_BOX = [0.58, 0.4, 1]; // a farm quad's chassis box, half sizes
  const hemmed = async (gone) => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const ground = world.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.5, 30).setTranslation(0, -0.5, 0));
    const round = { left: [1.3, 0], right: [-1.3, 0], behind: [0, -2.3], front: [0, 2.4] };
    for (const [side, [x, z]] of Object.entries(round)) {
      if (side !== gone) world.createCollider(RAPIER.ColliderDesc.cuboid(...(z ? [QUAD_BOX[2], QUAD_BOX[1], QUAD_BOX[0]] : QUAD_BOX)).setTranslation(x, 0.4, z));
    }
    world.step();
    const env = { physics: world, RAPIER, terrainHandle: ground.handle, heightAt: () => 0, capsule: { halfHeight: 0.55, radius: 0.3, feetToCentre: 0.85 } };
    const vehicle = { chassis: T185_CHASSIS, scale: 1, toWorld: (lx, lz) => ({ x: lx, z: lz }), standY: 0.3, body: undefined };
    return findStepOff(env, vehicle);
  };

  it('finds no spot with a quad on every side', async () => {
    expect(await hemmed(null)).toBeNull();
  });

  it('steps off on the one side left free', async () => {
    expect((await hemmed('right')).x).toBeLessThan(0);
    expect((await hemmed('behind')).z).toBeLessThan(-1);
  });
});
