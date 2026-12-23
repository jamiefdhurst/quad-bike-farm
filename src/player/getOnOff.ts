// Getting on and off (#1890, from game.ts): onto the seat (Space, #2119), onto the back behind a girl driving, onto a bench beside her or
// into the 200TDi's back, off again (E) where there is room to stand, jumping clear at speed, and thrown off a bike that goes down. Tested on
// stand-in games in tests/ridingLoadParts.test.js and tests/getOnWithSpace.test.js.

import * as THREE from 'three';
import type * as R from '@dimforge/rapier3d';
import { BENCH_SEATS, YOU_ABOARD, benchDismountSpots, pickBenchSeat } from '../vehicle/benchSeat.ts';
import { STEP_OFF_SPOTS, findStepOff } from '../vehicle/dismount.ts';
import { pickRearSeat, rearDoor } from '../vehicle/rearAccess.ts';
import { PLAYER_CAPSULE } from './player.ts';
import type { Quad, QuadInput, QuadRider } from '../vehicle/quad.ts';

/** A seat on a bench, with who is in it. */
interface BenchSlot { name: string; girl?: unknown }
/** The seats of a UTV, Tor, Crag or car (vehicle/utvMount.ts), as you take one. */
export interface BenchMount { slots: Record<string, BenchSlot | undefined>; rearSlots: BenchSlot[] }

/** A vehicle you get on or off: the real one the game hands in (#1891), as getting on hands it on to you. */
export type RideQuad = Quad;
/** One of the farm's vehicles: its quad and what to call it. */
export interface RideUnit { quad: RideQuad; label?: string }

/** You, as getting on and off moves you. */
interface You extends QuadRider {
  isRiding: boolean;
  flying?: boolean; // free-fly from the console, where Space is up
  position: THREE.Vector3;
  benchSeat?: string | null;
  params: { mountSpeed: number, dismountSpeed: number };
  mount(quad: RideQuad, seat?: string, benchSeat?: string): void;
  dismount(feet: THREE.Vector3, yaw: number): void;
  leapOff(feet: THREE.Vector3, o: object): void;
}
/** A girl, as getting on and off asks about her. */
interface Girl { name: string; quad?: unknown; seatKind?: string; root: { position: THREE.Vector3 }; fsm: { is(...s: string[]): boolean, transition(s: string, d?: object): void }; voice: { say(key: string, o?: object): unknown, onRequest(what: string): void } }

/** What getting on and off reads of the game. */
export interface GetOnOffGame {
  player: You;
  input: QuadInput & { takeWheelSteps(): void };
  hud: { toast(text: string, seconds?: number): void };
  camera: THREE.Camera;
  physics: R.World;
  RAPIER: typeof R;
  world: { heightAt(x: number, z: number): number, terrain: { collider: { handle: number } } };
  interaction: { focusPoint?: THREE.Vector3 | null, focused?: { unit?: { quad?: unknown } } | null };
  companions: Girl[];
  bigs: { of(q: unknown): { kind: string, mount?: object | null } | null | undefined, cabs(): { unit?: unknown, mount?: { slots: { driver?: { girl?: Girl | null } } } | null }[] };
  favour: { p: { favouriteQuad: number } };
  rearAccess: { holdSeconds: number, backHalfZ: number };
  achievements: { note(what: string): void };
  handsFull: boolean;
  riddenUnit?: RideUnit | null;
  boardUnit?: RideUnit | null;
  lastUnit?: unknown;
  handbrakeHinted?: boolean;
  favourQuad(unit: RideUnit, amount: number): void;
  tooFastToMount(quad: RideQuad): boolean;
  herAtTheFront(quad: unknown): Girl | null;
  herOn(quad: unknown): Girl | null;
}

/** A cab's backrest timers, which the kit gives every one with a back row (npc/ridingKit.ts): the JavaScript threw without them. */
function tipHoldOf(q: RideQuad): Record<string, number> {
  if (!q.tipHold) throw new TypeError('a back row with no backrests to tip (npc/ridingKit.ts)');
  return q.tipHold;
}

/** Space from the seat: the parking brake on or off. */
export function toggleParkBrake(game: GetOnOffGame, quad: RideQuad): void {
  quad.parkBrake = !quad.parkBrake;
  if (quad.parkBrake) game.achievements.note('parkBrake');
}

/** What Space acts on, on foot: a vehicle's interactable, whose `board` gets you on or in it (interaction/unitPrompt.ts unitGetOn). */
export interface Boardable { board?: () => void }

/**
 * Space (#2119): from the seat (`riding`, the vehicle at your controls) the parking brake on or off; on foot, getting on or in the vehicle
 * you are looking at (`looked`), or nothing while you fly. A press is only the frame its key or the pad's button went down (core/input.ts),
 * and the frame you get on is an on-foot frame, so the press that got you on is never seen from the seat as well.
 */
export function pressSpace(game: GetOnOffGame, riding: RideQuad | null, looked: Boardable | null | undefined): void {
  if (!game.input.wasPressed('Space')) return;
  if (riding) toggleParkBrake(game, riding);
  else if (!game.player.flying) looked?.board?.();
}

/** Space on a vehicle: onto its seat and at its controls. */
export function mount(game: GetOnOffGame, unit: RideUnit): void {
  if (game.player.isRiding || game.tooFastToMount(unit.quad) || unit.quad.liftSeat?.seated === false) return; // (its seat off, #922)
  const atWheel = game.bigs.cabs().find((l) => l.unit === unit)?.mount?.slots.driver?.girl; // a girl sat in her parked car of a morning
  if (atWheel) return void game.hud.toast(`${atWheel.name} is in the driver's seat`, 2);
  game.player.mount(unit.quad);
  game.favourQuad(unit, game.favour.p.favouriteQuad);
  unit.quad.setRider(game.player, game.input);
  game.lastUnit = unit;
  game.input.takeWheelSteps();
}

/**
 * Free spot beside the bike for the player's feet, trying each [x, z] offset in chassis space in turn (default: left, right, behind, then in
 * front). `lift` raises the feet off the ground, for jumping off.
 */
export function findDismountSpot(game: GetOnOffGame, quad: RideQuad, candidates: number[][] = STEP_OFF_SPOTS, lift = 0): THREE.Vector3 | null {
  const vehicle = {
    chassis: quad.physics.layout?.chassis,
    scale: quad.scale,
    toWorld: (lx: number, lz: number) => quad.localToWorld(lx, 0, lz),
    standY: quad.physics.body.translation().y,
    body: quad.physics.body,
  };
  const env = {
    physics: game.physics, RAPIER: game.RAPIER, terrainHandle: game.world.terrain.collider.handle, heightAt: (x: number, z: number) => game.world.heightAt(x, z),
    capsule: PLAYER_CAPSULE,
  };
  const spot = findStepOff(env, vehicle, candidates, lift);
  return spot ? new THREE.Vector3(spot.x, spot.y, spot.z) : null;
}

/** Leaving the controls without the parking brake on, getting out or moving to another seat: the first time, how to set it. */
export function hintHandbrake(game: GetOnOffGame, quad: RideQuad): void {
  if (quad.parkBrake || game.handbrakeHinted) return;
  game.handbrakeHinted = true;
  game.hud.toast('[Space] sets the parking brake, or it will roll off a slope', 3);
}

/** Off at speed or into the air, taken before you leave the seat: clear of the vehicle towards `spot`, still looking where you were. */
function leapAim(game: GetOnOffGame, quad: RideQuad, spot: THREE.Vector3): { yaw: number, pitch: number, push: THREE.Vector3, collider: unknown } {
  const push = new THREE.Vector3(spot.x - quad.position.x, 0, spot.z - quad.position.z).normalize();
  const look = game.camera.getWorldDirection(new THREE.Vector3()); // keep looking wherever you were looking
  return { yaw: Math.atan2(-look.x, -look.z), pitch: Math.asin(THREE.MathUtils.clamp(look.y, -1, 1)), push, collider: quad.physics.collider };
}

/**
 * Getting off at speed: jump clear to the outside of the turn (or whichever side is free) and let the quad carry on without you, throttle and
 * bars left where they were.
 */
export function jumpOff(game: GetOnOffGame, quad: RideQuad): void {
  // Positive steer turns left, so the outside of the turn is the right (-x).
  const side = quad.steer > 0.02 ? -1 : 1;
  const spot = findDismountSpot(game, quad, [[side * 1.05, -0.15], [-side * 1.05, -0.15], [0, -1.8]], 0.3);
  if (!spot) {
    game.hud.toast('No room to jump off here');
    return;
  }
  const throttle = quad.throttle;
  const speed = quad.speed;
  const carry = quad.velocity;
  const aim = leapAim(game, quad, spot);
  quad.setRider(null, null);
  quad.lastLeft = { who: 'you', braked: false }; // jumped off at speed: no time for the brake
  quad.carryOn(throttle);
  game.player.leapOff(spot, { ...aim, carry, speed });
}

/** E from the seat: off where there is room to stand, or jumped off if it is still going. */
export function tryDismount(game: GetOnOffGame): void {
  const ridden = game.riddenUnit;
  if (!ridden) return;
  const quad = ridden.quad;
  if (Math.abs(quad.forwardSpeed) > game.player.params.dismountSpeed) {
    jumpOff(game, quad);
    return;
  }
  const spot = findDismountSpot(game, quad);
  if (!spot) {
    game.hud.toast('No room to get off here');
    return;
  }
  const throttle = quad.throttle;
  quad.setRider(null, null);
  quad.lastLeft = { who: 'you', braked: quad.parkBrake };
  hintHandbrake(game, quad);
  quad.holdRev(throttle); // still revving when you got off: it stays revving
  game.player.dismount(spot, quad.yaw + Math.PI);
}

/** A two-wheeler has gone down under you (bikeLean.js): thrown clear to the side it fell, the engine dead, and whoever's near has a word. */
export function throwOff(game: GetOnOffGame, unit: RideUnit): void {
  const quad = unit.quad;
  const side = quad.bike?.fallSide ?? 1;
  const spot = findDismountSpot(game, quad, [[side * 1.1, -0.15], [-side * 1.1, -0.15], [0, -1.8]], 0.3);
  game.hud.toast(`You came off the ${unit.label}`, 2.5);
  // Whoever is on the back (the farm bike has room) goes over with it, to the same side.
  for (const c of game.companions) if (c.quad === quad && c.fsm.is('seated') && c.seatKind === 'pillion') c.fsm.transition('thrown', { side });
  if (!spot) return; // nowhere clear to land: you stay put, and T rights it
  const aim = leapAim(game, quad, spot);
  const carry = quad.velocity;
  quad.setRider(null, null);
  quad.lastLeft = { who: 'you', braked: false };
  game.player.leapOff(spot, { ...aim, carry, speed: Math.max(quad.speed, 6) });
  const dist = (c: Girl) => c.root.position.distanceTo(quad.position);
  const near = game.companions.filter((c) => dist(c) < 40).sort((a, b) => dist(a) - dist(b))[0];
  near?.voice.say('youCameOff', { urgent: true });
}

const isBench = (m: object): m is BenchMount => 'rearSlots' in m && 'slots' in m;

/** The UTV's, Tor's or Crag's seats as somewhere to ride (vehicle/utvMount.ts), or null for anything else. */
export function benchMountOf(game: GetOnOffGame, quad: unknown): BenchMount | null {
  const b = game.bigs.of(quad);
  if (!b || b.kind === 'tractor' || !b.mount) return null;
  if (!isBench(b.mount)) throw new TypeError(`a ${b.kind}'s seats with no bench (vehicle/utvMount.ts)`); // every one but the tractor's has its rows
  return b.mount;
}

/** Looking at the back half of a car with a back bench (the 200TDi), so E is for the back seats rather than the front. */
export function lookingAtBack(game: GetOnOffGame, quad: RideQuad): boolean {
  const at = game.interaction.focusPoint;
  if (!quad.rearSeats?.length || !at || game.interaction.focused?.unit?.quad !== quad) return false;
  return quad.model.worldToLocal(at.clone()).z < game.rearAccess.backHalfZ;
}

/**
 * The bench seat you would take, or null if it's full. Girls aboard or on their way count as taking one. `back`: one on the 200TDi's
 * back bench instead, nearest the door on your side (the driver's door only with nobody at the wheel).
 */
export function benchSeatFor(game: GetOnOffGame, quad: RideQuad, back = false): string | null {
  const mount = benchMountOf(game, quad);
  if (!mount) return null;
  if (back) {
    const driverSide = quad.model.worldToLocal(game.player.position.clone()).x < 0 && !quad.driver && !quad.rider;
    return pickRearSeat(mount.rearSlots.filter((s) => s.girl).map((s) => s.name), driverSide, mount.rearSlots.map((s) => s.name));
  }
  return pickBenchSeat(BENCH_SEATS.filter((s) => !mount.slots[s] || mount.slots[s].girl)); // a seat a car hasn't got (the middle) counts as taken
}

/** You could get in beside the girl driving the UTV, Tor or Crag: she's at the wheel, the seat is free and you're not in the middle of something. */
export function canRideBench(game: GetOnOffGame, quad: RideQuad): boolean {
  return !!quad.hasBench && !!game.herAtTheFront(quad) && !quad.passenger && !quad.rider && !quad.isTipped && !game.handsFull
    && !!benchSeatFor(game, quad, lookingAtBack(game, quad));
}

/** You could sit on the back of this quad: it's parked, upright and nobody's on it. */
export function canSitOnBack(game: GetOnOffGame, quad: RideQuad): boolean {
  return (!!quad.hasPillion || (!!quad.hasBench && !!benchSeatFor(game, quad, lookingAtBack(game, quad)))) && !quad.driver && !quad.isTipped
    && !quad.passenger && !quad.rider && !game.herOn(quad) && quad.speed < 0.5 && !game.handsFull;
}

/** On the back while she drives. */
export function mountPillion(game: GetOnOffGame, unit: RideUnit): void {
  if (game.player.isRiding) return;
  game.player.mount(unit.quad, 'pillion');
  game.favourQuad(unit, game.favour.p.favouriteQuad);
  unit.quad.passenger = game.player;
  game.lastUnit = unit;
  game.input.takeWheelSteps();
  game.herAtTheFront(unit.quad)?.voice.onRequest('passengerOn');
}

/** In the UTV's, Tor's or Crag's other seat while she drives (the quads' pillion, on a bench). */
export function mountBench(game: GetOnOffGame, unit: RideUnit): void {
  if (game.player.isRiding) return;
  const q = unit.quad;
  const back = lookingAtBack(game, q);
  const seat = benchSeatFor(game, q, back);
  const slot = seat ? benchMountOf(game, q)?.slots[seat] : null;
  if (!seat || !slot) return;
  game.player.mount(q, 'pillion', seat);
  slot.girl = YOU_ABOARD;
  if (back) tipHoldOf(q)[rearDoor(seat, !!(q.driver || q.rider))] = game.rearAccess.holdSeconds; // the front seat tips as you climb past
  q.passenger = game.player;
  game.lastUnit = unit;
  game.input.takeWheelSteps();
  game.herAtTheFront(q)?.voice.onRequest('passengerOn');
}

/** On the back of a parked quad with nobody driving; sooner or later a girl comes and takes you for a ride. */
export function sitOnBack(game: GetOnOffGame, unit: RideUnit): void {
  if (unit.quad.hasBench) mountBench(game, unit);
  else mountPillion(game, unit);
}

/** Off the back: only once she's stopped (or nearly). */
export function getOffBack(game: GetOnOffGame): boolean {
  const quad = game.boardUnit?.quad;
  if (!quad) return false;
  if (quad.speed > game.player.params.dismountSpeed) {
    game.hud.toast('Ask her to stop first');
    return false;
  }
  // Out of the 200TDi's back by the door you'd have come in by, its front seat tipping as you go.
  const seat = game.player.benchSeat;
  const backDoor = seat && quad.rearSeats?.includes(seat) ? rearDoor(seat, !!(quad.driver || quad.rider)) : null;
  if (backDoor) tipHoldOf(quad)[backDoor] = game.rearAccess.holdSeconds;
  const stand = backDoor === 'driver' && quad.driverStand ? quad.driverStand : quad.benchStand;
  const spot = findDismountSpot(game, quad, quad.hasBench && stand ? benchDismountSpots(stand) : [[1.05, -0.6], [-1.05, -0.6], [0, -1.9]]);
  if (!spot) {
    game.hud.toast('No room to get off here');
    return false;
  }
  const slot = seat ? benchMountOf(game, quad)?.slots[seat] : null;
  if (slot?.girl === YOU_ABOARD) slot.girl = null;
  quad.passenger = null;
  game.player.dismount(spot, quad.yaw + Math.PI);
  return true;
}
