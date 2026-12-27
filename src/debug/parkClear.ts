// Standing a vehicle somewhere for a scene or `tp`, with nothing left under it (#2207): whatever stands there already goes to its own place on the farm,
// or the nearest open ground in the yard to it, first. Two put down in one place can lie still for seconds and then push each other
// apart at well over walking pace, as `tp ursa to bench` followed by a scene with the Farm 300 in the bay did. Only the scenes and the console come here, never play.
import type * as RAPIER from '@dimforge/rapier3d';
import { girlAboard, type AboardGame } from '../farm/collectionJoin.ts';
import { footprint, freeFor, nearestFreeSpot, type SpawnGame, type XZ } from '../farm/spawnVehicle.ts';
import { inBay, type Bay } from '../workshop/benchJobs.ts';

/** Where something stands and the way it faces. */
export interface Pose extends XZ { yaw?: number }

/** A vehicle, as parking it reads and moves it. */
export interface ParkUnit {
  model: string;
  label: string;
  quad: {
    yaw: number;
    spawn: XZ & { yaw: number };
    groundOffset: number;
    scale: number;
    physics: { body: { translation(): XZ }, reset(x: number, y: number, z: number, yaw: number): void };
    placeAt(x: number, z: number, yaw: number): void;
    rider?: unknown;
    driver?: unknown;
    passenger?: unknown;
  };
}

/** Why a vehicle can't be parked just now, though nothing is broken: a scene says it and stops there, as it does for a girl who is busy (debug/scenes.ts). */
export class NotNow extends Error {}

/** The game, as parking a vehicle reads it. */
export interface ParkGame extends Pick<SpawnGame, 'physics' | 'RAPIER'>, AboardGame {
  units: ParkUnit[];
  world: Pick<SpawnGame['world'], 'heightAt' | 'terrain'> & {
    floorTopAt(x: number, z: number): number;
    inBarn(x: number, z: number): boolean;
    layout: { yard: XZ & { radius?: number } };
  };
}

/** Whether two vehicles' footprints, a hand's breadth round each, meet on the ground. */
function meet(R: typeof RAPIER, a: string, at: Pose, b: string, there: Pose): boolean {
  const box = (model: string): RAPIER.Cuboid => new R.Cuboid(footprint(model).hx, 1, footprint(model).hz);
  const turn = (yaw = 0): RAPIER.Rotation => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
  return box(a).intersectsShape({ x: at.x, y: 0, z: at.z }, turn(at.yaw), box(b), { x: there.x, y: 0, z: there.z }, turn(there.yaw));
}

/** Stands `u` at `at`, level and still at its resting height on the floor there, whatever height it was at before (placeAt alone keeps that). */
function stand(g: ParkGame, u: ParkUnit, at: Pose): void {
  const yaw = at.yaw ?? 0;
  u.quad.physics.reset(at.x, g.world.floorTopAt(at.x, at.z) - u.quad.groundOffset * u.quad.scale, at.z, yaw);
  u.quad.placeAt(at.x, at.z, yaw); // from where it now is, so the same height, with the model brought to it
}

/**
 * Parks `u` at `at`, a bay or any pose, with whatever its footprint would meet moved out of the way first. Returns the vehicles moved. One with
 * someone on it is left, as `tp` leaves it, and nothing is moved; one with no free ground to go to is a failure, naming it, rather than two in one place.
 */
export function parkClear(g: ParkGame, u: ParkUnit, at: Pose): ParkUnit[] {
  const { RAPIER: R } = g;
  const moved: ParkUnit[] = [];
  if (R) {
    // Read from the bodies, as a vehicle placed since the last step has moved there and nowhere else.
    const poseOf = (o: ParkUnit): Pose => ({ ...pick(o.quad.physics.body.translation()), yaw: o.quad.yaw });
    const there = g.units.filter((x) => x !== u && meet(R, u.model, at, x.model, poseOf(x)));
    const taken = there.find((o) => o.quad.rider || o.quad.driver || o.quad.passenger || girlAboard(g, o));
    if (taken) throw new NotNow(`the ${taken.label} is where the ${u.label} goes, with someone on it: get them off first`);
    for (const o of there) {
      const home = o.quad.spawn;
      const clear = freeFor(g, o.model, home.yaw);
      const free = (x: number, z: number): boolean => {
        const to = { x, z, yaw: home.yaw };
        return clear(x, z) && !meet(R, o.model, to, u.model, at) && !g.units.some((v) => v !== o && v !== u && meet(R, o.model, to, v.model, poseOf(v)));
      };
      const { x, z, radius = 20 } = g.world.layout.yard;
      const spot = free(home.x, home.z) ? home : nearestFreeSpot(home, { x, z, radius }, (px, pz) => !g.world.inBarn(px, pz) && free(px, pz));
      if (!spot) throw new Error(`the ${o.label} is where the ${u.label} goes, and there is no free ground in the yard to move it to`);
      stand(g, o, { x: spot.x, z: spot.z, yaw: home.yaw });
      moved.push(o);
    }
  }
  stand(g, u, at);
  return moved;
}

const pick = ({ x, z }: XZ): XZ => ({ x, z });

/** Whether (x, z) is in one of the barn's painted bays, where a vehicle is put to be worked on. */
export const inABay = (layout: { bay?: Bay | null, bay2?: Bay | null }, x: number, z: number): boolean => [layout.bay, layout.bay2].some((b) => !!b && inBay(b, x, z));
