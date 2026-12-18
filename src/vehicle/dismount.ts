// Where you step off a vehicle: the game tries a few spots round it in turn (game.ts findDismountSpot, which calls findStepOff). Those are
// written for a quad; on something bigger (the Tor or Crag, built at 1.15 scale) they land inside its physics box and every one is refused,
// so each is pushed out until a body of `radius` stands clear of the box, never pulled in. A quad standing on something raised (the
// rolling road's deck, #1693) has that floor beside it rather than the ground, so a spot whose ground is taken is tried again on the floor
// the quad stands on. Tested (tests/dismount.test.js), with Rapier for findStepOff.

import type * as R from '@dimforge/rapier3d';

/** A vehicle's chassis box, half its width and half its length, before its scale. */
export interface ChassisBox { hx: number; hz: number }

/** The vehicle stepped off: its box and scale, where a chassis-space spot is in the world, the height of its middle and its body. */
export interface StepOffVehicle {
  chassis?: ChassisBox | null;
  scale?: number;
  toWorld(lx: number, lz: number): { x: number; z: number };
  standY: number;
  body?: R.RigidBody;
}

/** The physics a step-off spot is tested with, and the ground. */
export interface StepOffWorld {
  physics: R.World;
  RAPIER: typeof R;
  terrainHandle: number;
  heightAt(x: number, z: number): number;
  capsule: { halfHeight: number; radius: number; feetToCentre: number };
}

/**
 * A step-off spot [x, z] in chassis space, moved out past the chassis box ({ hx, hz } before `scale`) by `radius` plus `gap`.
 * A spot to one side moves sideways; one straight in front or behind moves along.
 */
export function clearOfChassis([x, z]: readonly number[], chassis: ChassisBox | null | undefined, scale = 1, radius = 0.3, gap = 0.08): number[] {
  if (!chassis) return [x, z];
  const out = (v: number, half: number): number => Math.sign(v) * Math.max(Math.abs(v), half * scale + radius + gap);
  return x !== 0 ? [out(x, chassis.hx), z] : [x, out(z, chassis.hz)];
}

/** The spots in chassis space the game tries, in turn: either side, then behind, then in front. */
export const STEP_OFF_SPOTS = [
  [1.0, -0.15],
  [-1.0, -0.15],
  [0, -1.7],
  [0, 1.8],
];

const RAISED_LOOK = 0.5; // m above the vehicle's middle that the look down for a raised floor beside it starts
const RAISED_MIN = 0.02; // m: a floor this little above the ground is the ground

/**
 * The floor under (x, z) that a vehicle whose middle is at height `standY` could be standing on: the first thing a ray straight down from
 * just above its middle meets, leaving out the vehicle's own `body` and the ground (`terrainHandle`), if it is above the ground there and
 * no higher than the vehicle's middle (so the top of a fence or a wall beside it is never one). Null if there is none.
 */
export function raisedFloor(
  { physics, RAPIER, body, terrainHandle }: { physics: R.World; RAPIER: typeof R; body?: R.RigidBody; terrainHandle: number },
  x: number, z: number, standY: number, groundY: number,
): number | null {
  const top = standY + RAISED_LOOK;
  if (top <= groundY) return null;
  const hit = physics.castRay(new RAPIER.Ray({ x, y: top, z }, { x: 0, y: -1, z: 0 }), top - groundY, true, undefined, undefined, undefined, body, (c: R.Collider) => c.handle !== terrainHandle);
  if (!hit) return null;
  const y = top - hit.timeOfImpact;
  return y > groundY + RAISED_MIN && y <= standY ? y : null;
}

/**
 * The first of `candidates` (chassis-space [x, z]) where a body of `capsule` ({ halfHeight, radius, feetToCentre }) stands clear of
 * everything but the ground, as { x, y, z } with y the feet; null if none is. Every spot is tried on the ground, then, if none is clear,
 * each again on the raised floor the vehicle stands on there (raisedFloor). `vehicle`: { chassis, scale, toWorld(lx, lz) -> { x, z }, standY, body }; `lift` raises
 * the feet (stepping down from a tall seat). `heightAt(x, z)` is the ground's height.
 */
export function findStepOff(
  { physics, RAPIER, terrainHandle, heightAt, capsule }: StepOffWorld, vehicle: StepOffVehicle, candidates: readonly (readonly number[])[] = STEP_OFF_SPOTS, lift = 0,
): { x: number; y: number; z: number } | null {
  const shape = new RAPIER.Capsule(capsule.halfHeight, capsule.radius);
  const rot = { x: 0, y: 0, z: 0, w: 1 };
  const notGround = (c: R.Collider): boolean => c.handle !== terrainHandle;
  const clear = (x: number, feetY: number, z: number): boolean => !physics.intersectionWithShape({ x, y: feetY + capsule.feetToCentre + 0.05, z }, rot, shape, undefined, undefined, undefined, undefined, notGround);
  // Every spot on the ground first, so a pallet or a low wall beside a vehicle on flat ground never takes the place of free ground on its
  // other side; only when none is clear (as on the rolling road's deck, where every ground spot is inside the trailer) the raised floor.
  const spots = candidates.map((c) => {
    const [lx, lz] = clearOfChassis(c, vehicle.chassis, vehicle.scale, capsule.radius);
    const p = vehicle.toWorld(lx, lz);
    return { ...p, ground: heightAt(p.x, p.z) };
  });
  for (const p of spots) if (clear(p.x, p.ground + 0.05 + lift, p.z)) return { x: p.x, y: p.ground + 0.05 + lift, z: p.z };
  for (const p of spots) {
    const floor = raisedFloor({ physics, RAPIER, body: vehicle.body, terrainHandle }, p.x, p.z, vehicle.standY, p.ground);
    if (floor != null && clear(p.x, floor + 0.05 + lift, p.z)) return { x: p.x, y: floor + 0.05 + lift, z: p.z };
  }
  return null;
}
