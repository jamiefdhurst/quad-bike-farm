import { describe, it, expect, beforeAll } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { isTail } from '../src/vehicle/trailerObstacle.ts';
import { footprint } from '../src/farm/spawnVehicle.ts';
import { MOWER_TAIL } from '../src/vehicle/mowerBody.ts';
import { QuadPhysics, QUAD_LAYOUT } from '../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { MOWER_LAYOUT } from '../src/vehicle/mowerModel.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { STEP_OFF_SPOTS, findStepOff } from '../src/vehicle/dismount.ts';
import { drivingMethods } from '../src/npc/companionDriving.ts';

// The mower's collector stands 78 cm out behind the box it drives as (#2342). People walk round it and you step off clear of it, and the mower drives
// just as it did without it: it weighs nothing and pushes on nothing.

const SPEC = EXTRA_SPECS.find((s) => s.id === 'clipper');
const PARAMS = { ...DEFAULT_VEHICLE_PARAMS, ...SPEC.vehicle };
const BARE = { ...MOWER_LAYOUT, tail: undefined };

/** A mower on flat ground with a wall 1.1 m behind its middle, in through its collector, and a bank ahead of it. */
function farm(layout) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const ground = world.createCollider(RAPIER.ColliderDesc.cuboid(40, 0.5, 40).setTranslation(0, -0.5, 0).setFriction(1));
  const slope = { x: -Math.sin(0.14), y: 0, z: 0, w: Math.cos(0.14) };
  world.createCollider(RAPIER.ColliderDesc.cuboid(6, 0.5, 6).setTranslation(0, 0.6, 12).setRotation(slope).setFriction(1));
  world.createCollider(RAPIER.ColliderDesc.cuboid(1, 1, 0.05).setTranslation(0, 1, -1.2));
  const mower = new QuadPhysics(world, RAPIER, { ...PARAMS }, { x: 0, y: 0.32, z: 0, yaw: 0 }, 1, layout);
  mower.applyParams();
  world.step();
  return { world, ground, mower };
}

/** Drives it back at the wall, then on, turning, and up over the bank: where it is and how it is turned at each step. */
function drive(layout) {
  const { world, mower } = farm(layout);
  const track = [];
  for (let i = 0; i < 900; i++) {
    const back = i < 120;
    mower.applyControls({ driveForce: back ? -400 : 650, brake: 0, steer: i > 300 && i < 330 ? 0.1 : 0, dt: 1 / 60 });
    mower.update(1 / 60);
    world.step();
    const { x, y, z } = mower.body.translation();
    const r = mower.body.rotation();
    track.push([x, y, z, r.x, r.y, r.z, r.w]);
  }
  return track;
}

/** Where the collector's box is from the mower's middle, in the mower's own frame. */
const behind = (mower) => {
  const [p, t] = [mower.body.translation(), mower.tail.collider.translation()];
  return Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
};

describe('the mower with its collector on (#2342)', () => {
  beforeAll(() => RAPIER.init());

  it('drives exactly as it does without it: back against a wall, round a turn and up a bank', () => {
    const track = drive(MOWER_LAYOUT);
    expect(track.at(-1)[2]).toBeGreaterThan(8); // it got to the bank
    expect(Math.max(...track.map((t) => t[1]))).toBeGreaterThan(0.5); // and up it
    expect(track).toEqual(drive(BARE));
  });

  it('weighs what it did, balanced where it was', () => {
    const [a, b] = [MOWER_LAYOUT, BARE].map((l) => farm(l).mower.body);
    expect(a.mass()).toBe(b.mass());
    expect(a.localCom()).toEqual(b.localCom());
    expect(a.principalInertia()).toEqual(b.principalInertia());
  });

  it('is in the way of whoever walks behind it, but not of a girl driving it', () => {
    const { world, mower, ground } = farm(MOWER_LAYOUT);
    const at = [2, 0.5, -1.4]; // beside the collector, past the end of the box
    const hit = world.castRay(new RAPIER.Ray({ x: at[0], y: at[1], z: at[2] }, { x: -1, y: 0, z: 0 }), 3, true);
    expect(hit?.collider.handle).toBe(mower.tail.collider.handle);
    expect(2 - hit.timeOfImpact).toBeCloseTo(0.36, 2);
    const girl = { RAPIER, physics: world, world: { terrain: { collider: ground } }, collider: { handle: -1 }, castFrom: drivingMethods.castFrom };
    expect(girl.castFrom(...at, -1, 0, 3, { physics: mower })).toBe(Infinity);
    // On another quad it is in her way, unless the mower is the one she is following.
    const other = { physics: { collider: { handle: -2 } } };
    expect(girl.castFrom(...at, -1, 0, 3, other)).toBeLessThan(3);
    expect(girl.castFrom.call({ ...girl, probeIgnore: mower.collider.handle }, ...at, -1, 0, 3, other)).toBe(Infinity);
    expect(isTail(mower.tail.collider)).toBe(true);
    expect(isTail(mower.collider)).toBe(false);
  });

  it('neither lifts nor holds up a quad driven into it', () => {
    const run = (layout) => {
      const { world, mower } = farm(layout);
      const quad = new QuadPhysics(world, RAPIER, { ...DEFAULT_VEHICLE_PARAMS }, { x: 3, y: 0.45, z: -1.95, yaw: -Math.PI / 2 }, 1, QUAD_LAYOUT);
      quad.applyParams();
      const track = [];
      for (let i = 0; i < 300; i++) {
        for (const [q, driveForce, brake] of [[mower, 0, 1], [quad, 900, 0]]) {
          q.applyControls({ driveForce, brake, steer: 0, dt: 1 / 60 });
          q.update(1 / 60);
        }
        world.step();
        const { x, y, z } = quad.body.translation();
        track.push([x, y, z]);
      }
      return track;
    };
    const track = run(MOWER_LAYOUT);
    expect(track.at(-1)[0]).toBeLessThan(0); // it went through where the collector is
    expect(track).toEqual(run(BARE));
  });

  it('goes with it wherever it goes', () => {
    const { world, mower } = farm(MOWER_LAYOUT);
    const at = behind(mower);
    mower.reset(5, 0.32, 5, 2);
    for (let i = 0; i < 90; i++) {
      mower.applyControls({ driveForce: 650, brake: 0, steer: 0.2, dt: 1 / 60 });
      mower.update(1 / 60);
      world.step();
    }
    expect(Math.hypot(mower.body.translation().x - 5, mower.body.translation().z - 5)).toBeGreaterThan(0.5);
    expect(Math.abs(behind(mower) - at)).toBeLessThan(0.1); // a step behind it
  });

  it('goes with it while a trailer holds it', () => {
    const { world, mower } = farm(MOWER_LAYOUT);
    const at = behind(mower);
    for (let i = 0; i < 5; i++) {
      mower.pin({ x: 20, y: 1, z: 4 }, { x: 0, y: 1, z: 0, w: 0 });
      world.step();
    }
    expect(behind(mower)).toBeCloseTo(at, 3);
  });

  it('is spawned and parked with room for all of it', () => {
    expect(footprint('clipper').hz).toBeGreaterThan(MOWER_TAIL + 0.1);
    expect(footprint('farm300')).toEqual({ hx: 0.9, hz: 1.5 });
  });

  it('is stepped off in front of, not into its collector, with something either side', () => {
    const { world, mower, ground } = farm(MOWER_LAYOUT);
    for (const s of [1, -1]) world.createCollider(RAPIER.ColliderDesc.cuboid(0.1, 1, 0.9).setTranslation(s, 1, 0));
    world.step();
    const env = { physics: world, RAPIER, terrainHandle: ground.handle, heightAt: () => 0, capsule: { halfHeight: 0.55, radius: 0.3, feetToCentre: 0.85 } };
    const spot = findStepOff(env, { chassis: MOWER_LAYOUT.chassis, scale: 1, toWorld: (x, z) => ({ x, z }), standY: 0.3, body: mower.body }, STEP_OFF_SPOTS);
    expect(spot.z).toBeGreaterThan(1);
  });
});
