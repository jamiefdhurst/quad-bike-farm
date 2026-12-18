// The debug panel's and console's buttons for what a vehicle carries and tows (#1890, from game.ts): winching a quad onto the bale trailer and
// paying it off again, folding the trailer on its hook or straightening it, and standing the can or the toolbox loose in a Tor's or Crag's back.
// Each returns a note for the toast or the console. Tested on a stand-in game in tests/animalsLoadParts.test.js.

import * as THREE from 'three';
import type { Cargo, CargoHold } from '../vehicle/cargoHold.ts';
import type { TrailerQuad } from '../vehicle/hayTrailer.ts';
import type { TrailerPuller } from '../vehicle/tipTrailer.ts';

/** A quad, as the buttons move it. */
interface LoadQuad extends TrailerQuad, TrailerPuller {
  yaw: number;
  model: THREE.Object3D;
  currPos: THREE.Vector3;
  currQuat: THREE.Quaternion;
  placeAt(x: number, z: number, yaw: number): void;
}
interface LoadUnit { quad: LoadQuad }

/** The bale trailer, as the buttons work it (vehicle/baleTrailer.js). */
interface BaleTrailer {
  load: { strapped: boolean } | null;
  loaded: LoadQuad | null;
  wood: { count: number };
  rampWant: boolean;
  ramp: number;
  refreshRamps(): void;
  model: THREE.Object3D;
  geometry: { footZ: number };
  motion: { yaw: number };
  startLoad(quad: LoadQuad, o: { winch: boolean, facing: number }): void;
}

/** Whatever is hitched to a vehicle, as the jack-knife folds it. */
interface Hitched {
  motion: { p: { jackknifeAngle?: number }, setHitchAngle(angle: number, yaw: number, pin: unknown): void };
  pinOf(quad: LoadQuad): unknown;
  apply(): void;
}

/** Something you can carry that stands in a back. */
interface Carried extends Cargo { held: boolean }
/** A Tor's tub or a Crag's load space (vehicle/cargoHold.ts). */
type Back = CargoHold;

/** The game as these buttons read it. */
export interface LoadDebugGame {
  trailer: BaleTrailer;
  loadForced: string | null;
  loadBlock(unit: LoadUnit): string | null;
  trailerOf(quad: LoadQuad): Hitched | null;
  bigs: { cabs(): { unit: LoadUnit | null, cargo?: Back | null }[] };
  toolbox: Carried;
  petrolCan: Carried;
  rackLoads: { onRack(item: Carried): boolean };
  loadName(item: Cargo): string;
}

/** Ramps down at once, and the trailer's winch fetches this quad up (as holding X would). */
export function debugLoad(game: LoadDebugGame, unit: LoadUnit): string {
  const t = game.trailer;
  if (t.load) return 'The trailer already has a quad on it';
  if (t.wood.count) return 'Take the wood off the bed first';
  const why = game.loadBlock(unit);
  if (why) return why;
  t.rampWant = true;
  t.ramp = 1;
  t.refreshRamps();
  const at = t.model.localToWorld(new THREE.Vector3(0, 0, t.geometry.footZ - 3));
  unit.quad.placeAt(at.x, at.z, t.motion.yaw);
  unit.quad.model.position.copy(unit.quad.currPos); // the model catches up on the next frame; the load wants it now
  unit.quad.model.quaternion.copy(unit.quad.currQuat);
  t.startLoad(unit.quad, { winch: true, facing: 1 });
  game.loadForced = 'up';
  return 'winching it on';
}

/** The winch pays it back down the ramp. */
export function debugUnload(game: LoadDebugGame, unit: LoadUnit): string {
  const t = game.trailer;
  if (!t.load || t.loaded !== unit.quad) return 'it is not on the trailer';
  t.rampWant = true;
  t.ramp = 1;
  t.refreshRamps();
  t.load.strapped = false;
  game.loadForced = 'down';
  return 'paying it out';
}

/** The jack-knife (fold it right over) and unjam (straighten it up). */
export function debugJackknife(game: LoadDebugGame, unit: LoadUnit, fold = true): string {
  const t = game.trailerOf(unit.quad);
  if (!t) return 'Nothing hitched to it';
  const q = unit.quad;
  const limit = t.motion.p.jackknifeAngle ?? NaN; // only the bale trailer has one: the others fold to NaN, as they did before (#1891)
  t.motion.setHitchAngle(fold ? limit + 0.05 : 0, q.yaw, t.pinOf(q));
  t.apply();
  return fold ? 'Trailer folded against it' : 'Trailer straightened';
}

/** The back of a Tor or Crag, or null if this has none. */
function backOf(game: LoadDebugGame, unit: LoadUnit): Back | null {
  return game.bigs.cabs().find((x) => x.unit === unit && x.cargo)?.cargo ?? null;
}

/** Put the red jerry can or the toolbox in the Tor's or Crag's back (door or gate open, loose), or clear it. */
export function debugBack(game: LoadDebugGame, unit: LoadUnit, what: string): string {
  const cargo = backOf(game, unit);
  if (!cargo) return 'it has no tub or load space';
  if (what === 'clear') {
    const items = cargo.items;
    if (!items.length) return 'nothing in the back';
    for (const i of items) cargo.dropOut(i, new THREE.Vector3(0, 0, -1).transformDirection(unit.quad.model.matrixWorld).setY(0).normalize(), 1);
    return 'back emptied onto the ground';
  }
  const item = what === 'toolbox' ? game.toolbox : game.petrolCan;
  if (item.held) return `you are holding the ${what}: put it down first`;
  if (game.rackLoads.onRack(item)) return `the ${what} is strapped on a rack: clear that first`;
  if (!cargo.load(item)) return 'the back is full';
  return `the ${what} is in the back`;
}

/** What is in a Tor's or Crag's back, for the console. */
export function backSummary(game: LoadDebugGame, unit: LoadUnit): string {
  const cargo = backOf(game, unit);
  if (!cargo) return 'no tub or load space';
  const names = cargo.items.map((i) => game.loadName(i));
  return names.length ? names.join(', ') : 'empty';
}
