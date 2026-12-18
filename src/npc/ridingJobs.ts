// The girls' jobs around what you ride (#1890, from game.ts): climbing into a cab out of the weather (npc/cabShelter.ts), putting a can or the
// toolbox into a Tor's or Crag's back or taking it out (npc/tidyLoad.ts), and walking round behind a trailer to guide you back
// (npc/trailerGuide.ts). What each needs to know, and what she does when it decides. Tested on stand-in games in tests/ridingLoadParts.test.js.

import * as THREE from 'three';
import type { Quad } from '../vehicle/quad.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';
import { CAB_LOADS, type Carried } from '../vehicle/bedCargo.ts';
import { trailerOf, type HitchGame } from '../vehicle/trailerLoads.ts';
import { BALE_TRAILER_FOOTPRINT, TIP_TRAILER_FOOTPRINT } from '../vehicle/trailerObstacle.ts';
import { CAR_KINDS } from './carGo.ts';
import type { LoadContext } from './tidyLoad.ts';
import { needsStartingHandle } from './crankAttempt.ts';
import { type DEFAULT_TRAILER_GUIDE_PARAMS, guideSpot } from './trailerGuide.ts';
import { needs } from '../core/needs.ts';

/** The cab kinds, as game.ts lists them: the Tor, the Crag and the cars with an owner, yours too, each a cab with seats behind the wheel. */
const CAB_KINDS = ['tor', 'crag', ...CAR_KINDS, 'vauclair'];

interface Slot { girl?: unknown }
/** A vehicle, as the girls' jobs read it. */
/** A vehicle and a farm vehicle, as these jobs read them: the real ones the game hands in (#1891), as the jobs hand them on to her. */
type JobQuad = Quad;
type JobUnit = QuadUnit;
interface JobMount { slots: Record<string, Slot | undefined>; bedBusy?: boolean; freeSlot(from: THREE.Vector3): Slot | null }
interface JobRide { ask(id: string): void; dismiss(id: string): void }
/** A tub or load space (vehicle/cargoHold.ts), as loading it reads it. */
interface JobHold { items: Carried[]; anchors: unknown[]; room?: { z0: number }; freeSpot(): number | null; load(item: Carried): boolean; dropOut(item: Carried, back: THREE.Vector3, distance?: number): void }
/** One of the big vehicles' entries. */
interface JobEntry { kind: string; unit?: JobUnit | null; mount?: JobMount | null; bed?: { tip: number } | null; cargo?: JobHold | null }

/** A girl, as these jobs ask her. */
export interface JobGirl {
  character: { id: string };
  root: { position: THREE.Vector3 };
  quad?: unknown;
  trailer?: unknown;
  onHayRide?: boolean;
  params: { trailerGuideWeight?: number, tidyLoadWeight?: number };
  fsm: { is(...s: string[]): boolean, data?: { goal?: string } | null };
  voice: { say(key: string, o?: object): unknown };
  availability(): { free: boolean };
  boardTrailer(mount: unknown, slot: unknown): boolean;
  leaveTrailer(): void;
  requestStart(quad: JobQuad, o?: object): void;
  startFromSeat(quad: JobQuad, o?: object): void;
  hold(why: string, what: string): void;
  release(why: string): void;
  walkTo(point: THREE.Vector3, facing: number): void;
  sneakTo(point: THREE.Vector3, then: () => void, timeout: number): boolean;
}

/** The big vehicles (game.bigs), as these jobs ask them. */
interface JobBigs {
  allOf(kinds: string[]): JobEntry[];
  cabs(): JobEntry[];
  of(x: unknown): JobEntry | null | undefined;
  mountOf(x: string): JobMount | null | undefined;
  rideOf(x: string): JobRide | null | undefined;
  unitOf(x: string): JobUnit | null | undefined;
}

const girlOf = (game: { companions: JobGirl[] }, id: string) => game.companions.find((o) => o.character.id === id);

/** What sheltering in a cab reads of the game. */
export interface CabGame {
  companions: JobGirl[];
  bigs: JobBigs;
  cabShelter: { isSulkCab(id: string): boolean, drop(id: string, why: unknown[]): void };
}

/** The UTV, the Tor and the Crag and the girls' cars as somewhere to get in out of the weather: where each is, whether it is free to climb into, and how many seats. */
export function cabContext(game: CabGame): { id: string, x: number, z: number, open: boolean, seats: number, running: boolean, warm: boolean }[] {
  const out = [];
  for (const { kind, unit, mount, bed } of game.bigs.allOf(['utv', ...CAB_KINDS])) { // each one by its unit id, so of two she picks one (#1342)
    if (!unit || !mount) continue;
    const q = unit.quad;
    const busy = (c: JobGirl) => c.quad === q && (c.fsm.is('driving', 'mounting', 'dismounting', 'shuffling', 'cranking') || (c.fsm.is('walking') && ['drive', 'crank', 'start'].includes(c.fsm.data?.goal ?? '')));
    const open = !q.rider && !q.driver && !q.passenger && !q.isTipped && q.speed < 0.5 && !game.companions.some(busy) && !game.cabShelter.isSulkCab(unit.id)
      && !(kind === 'utv' && ((bed?.tip ?? 0) > 0.02 || mount.bedBusy));
    const seats = [mount.slots.left, mount.slots.mid].filter((s) => s && !s.girl).length;
    out.push({ id: unit.id, x: q.position.x, z: q.position.z, open, seats, running: q.engine.isRunning, warm: kind !== 'utv' });
  }
  return out;
}

/** She climbs into this cab (when she's stood about). Returns whether she set off. */
export function boardCab(game: CabGame, c: JobGirl, kind: string, { passenger = false }: { passenger?: boolean } = {}): boolean {
  const mount = needs(game.bigs.mountOf(kind), `the ${kind}'s seats`); // every cab has them (npc/ridingKit.ts)
  const slot = passenger ? mount.slots.left : mount.freeSlot(c.root.position); // sulking, she takes the passenger's seat
  if (!slot || slot.girl || !c.boardTrailer(mount, slot)) return false;
  needs(game.bigs.rideOf(kind), `the ${kind}'s riders`).ask(c.character.id); // she stays until the weather turns or she's bored
  return true;
}

/** Acts on what the cab shelter decided (also the debug panel's button, through `sendToCab`). */
export function handleCabEvent(game: CabGame, e: { type: string, girl: string, cab: string, reason?: string, start?: boolean }): void {
  const c = girlOf(game, e.girl);
  if (!c) return;
  if (e.type === 'go') {
    const quad = () => needs(game.bigs.unitOf(e.cab), `the ${e.cab}`).quad; // asked only when she starts it
    const passenger = e.reason === 'sulk';
    const drop = () => game.cabShelter.drop(e.girl, []);
    const go = () => {
      if (!boardCab(game, c, e.cab, { passenger })) drop();
    };
    if (e.reason !== 'sulk') c.voice.say(e.reason === 'cold' ? 'cabColdGo' : 'cabRainGo', { urgent: true, chance: 0.9 });
    const settleAt = e.reason === 'sulk' ? 0.3 : 0.5;
    if (e.start && needsStartingHandle(quad())) {
      c.requestStart(quad(), { settleAt, then: (ran: boolean) => (ran || quad().engine.isRunning ? go() : drop()) });
    } else if (e.start) {
      // Climbs in first and starts it from the seat, choke and all, rather than standing out in the cold.
      if (boardCab(game, c, e.cab, { passenger })) {
        c.startFromSeat(quad(), {
          settleAt,
          then: (ran: boolean) => {
            if (ran) return;
            drop();
            needs(game.bigs.rideOf(e.cab), `the ${e.cab}'s riders`).dismiss(e.girl);
            c.leaveTrailer();
          },
        });
      } else drop();
    } else go();
  } else if (e.type === 'in') {
    if (e.reason !== 'sulk') c.voice.say('cabIn', { chance: 0.8 });
  } else if (e.type === 'out') {
    needs(game.bigs.rideOf(e.cab), `the ${e.cab}'s riders`).dismiss(e.girl);
    c.leaveTrailer();
    if (e.reason !== 'sulk') c.voice.say('cabOut', { chance: 0.6 });
  } else if (e.type === 'switchOff') {
    const q = needs(game.bigs.unitOf(e.cab), `the ${e.cab}`).quad;
    if (q.engine.isRunning && !q.rider && !q.driver && !q.passenger && !game.companions.some((o) => o.onHayRide && o.trailer === game.bigs.mountOf(e.cab))) q.engine.setIgnition(false);
  }
}

/** What loading a Tor's or Crag's back reads of the game, and the things a back keeps by their keys. */
export type TidyLoadGame = CabGame & {
  scene: THREE.Object3D;
  units: JobUnit[];
  riddenUnit?: JobUnit | null;
  rackLoads: { onRack(item: Carried): boolean };
  tidyLoad: { p: { itemRange: number, gateWait: number, carrySeconds: number, closeWait: number, jobTimeout: number }, finished(): void };
  later: { add(seconds: number, then: () => void): void };
} & { [K in typeof CAB_LOADS[number]]: Carried | null | undefined };

/** What is lying on the ground near this Tor or Crag that would go in its back, nearest first. */
function looseLoadsNear(game: TidyLoadGame, l: JobEntry, range = game.tidyLoad.p.itemRange): Carried[] {
  const at = l.unit?.quad.position;
  if (!at) return [];
  const near: { i: Carried, d: number }[] = [];
  for (const k of CAB_LOADS) {
    const i = game[k];
    if (!i || i.held || i.model.parent !== game.scene || game.rackLoads.onRack(i)) continue;
    const d = Math.hypot(i.model.position.x - at.x, i.model.position.z - at.z);
    if (d <= range) near.push({ i, d });
  }
  return near.sort((a, b) => a.d - b.d).map((x) => x.i);
}

/** What a girl loading a Tor's or Crag's back needs to know (npc/tidyLoad.ts): the ones with a back to load, parked with nobody in them, and the girls. */
export function tidyLoadContext(game: TidyLoadGame): LoadContext {
  const vehicles: LoadContext['vehicles'] = [];
  for (const l of game.bigs.cabs()) {
    if (!l.unit || !l.cargo) continue;
    const q = l.unit.quad;
    const parked = game.riddenUnit !== l.unit && !q.rider && !q.driver && !q.passenger && !game.companions.some((c) => c.trailer === l.mount) && Math.abs(q.speed) < 0.3;
    const loaded = l.cargo.items.length;
    vehicles.push({ id: l.unit.id, x: q.position.x, z: q.position.z, free: parked && !q.isTipped, loose: looseLoadsNear(game, l).length, loaded, room: l.cargo.anchors.length - loaded });
  }
  return {
    vehicles,
    girls: game.companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().free, weight: c.params.tidyLoadWeight ?? 0 })),
  };
}

/** She walks round to the back, opens it, puts one thing in or takes one out, and shuts it again (a choice she made, or the debug panel's). */
export function handleTidyLoad(game: TidyLoadGame, e: { girl: string, vehicle: string, mode: string } | null | undefined): void {
  if (!e) return;
  const c = girlOf(game, e.girl);
  const l = game.bigs.of(game.units.find((u) => u.id === e.vehicle)); // by its unit id, so she goes to the one of two she chose
  const m = game.tidyLoad;
  const q = l?.unit?.quad;
  const hold = l?.cargo;
  const gate = q?.tailgate;
  if (!c || !l || !q || !hold || !gate) return m.finished();
  const back = () => new THREE.Vector3(0, 0, -1).transformDirection(q.model.matrixWorld).setY(0).normalize();
  if (!hold.room) throw new TypeError('a load space with no room (vehicle/bedCargo.ts)'); // every cab's hold is given one
  const stand = q.model.localToWorld(new THREE.Vector3(0, 0, hold.room.z0 - 1.4));
  const wasOpen = gate.want;
  const finish = () => {
    if (!wasOpen) gate.want = false;
    m.finished();
  };
  const act = () => {
    const near = Math.hypot(c.root.position.x - stand.x, c.root.position.z - stand.z) < 3;
    if (!near || Math.abs(q.speed) > 0.3) return m.finished();
    gate.want = true;
    game.later.add(m.p.gateWait + m.p.carrySeconds, () => {
      const item = e.mode === 'load' ? looseLoadsNear(game, l)[0] : hold.items[hold.items.length - 1];
      if (!item || gate.open < 0.6 || (e.mode === 'load' && hold.freeSpot() === null)) return finish();
      if (e.mode === 'load') hold.load(item);
      else hold.dropOut(item, back(), 0.7);
      game.later.add(m.p.closeWait, finish);
    });
  };
  if (!c.sneakTo(stand, act, m.p.jobTimeout - 5)) m.finished();
}

/** What guiding a trailer back reads of the game. */
export interface GuideGame extends HitchGame {
  companions: JobGirl[];
  camera: THREE.Camera;
  riddenUnit?: { quad: unknown } | null;
  world: { heightAt(x: number, z: number): number };
  trailerGuide: { p: typeof DEFAULT_TRAILER_GUIDE_PARAMS };
}
/** A trailer, as the guide reads where it lies. */
interface GuidedTrailer { motion: { yaw: number, x: number, z: number, hitchAngle?: number, jammed?: boolean, p: { jackknifeAngle?: number } } }
const isGuided = (t: object | null): t is GuidedTrailer => !!t && 'motion' in t;

/** What guiding needs to know (npc/trailerGuide.ts): the trailer on what you're riding and how it lies against it, and the girls. */
export function trailerGuideContext(game: GuideGame, ridden: { quad: { forwardSpeed: number, steer: number, params: { maxSteerDeg: number } } } | null | undefined): object {
  const q = ridden?.quad;
  const t = q ? trailerOf(game, q) : null;
  const m = isGuided(t) ? t.motion : null;
  const cam = game.camera.position;
  return {
    hitched: !!t,
    speed: q ? q.forwardSpeed : 0,
    angle: m?.hitchAngle ?? 0,
    jammed: !!m?.jammed,
    limit: m?.p.jackknifeAngle ?? 1,
    steer: q ? q.steer / ((q.params.maxSteerDeg * Math.PI) / 180) : 0,
    you: { x: cam.x, z: cam.z },
    girls: game.companions.map((g) => ({ id: g.character.id, x: g.root.position.x, z: g.root.position.z, free: g.availability().free, weight: g.params.trailerGuideWeight ?? 0 })),
  };
}

/** Where the guide stands now, behind the trailer you are reversing. */
function trailerGuideSpot(game: GuideGame, c: JobGirl, t: GuidedTrailer): { point: THREE.Vector3, facing: number } {
  const rear = Object.is(t, game.tipTrailer) ? -TIP_TRAILER_FOOTPRINT.rearZ : -BALE_TRAILER_FOOTPRINT.rearZ;
  const s = guideSpot(t.motion, rear, { x: c.root.position.x, z: c.root.position.z }, game.trailerGuide.p);
  return { point: new THREE.Vector3(s.x, game.world.heightAt(s.x, s.z), s.z), facing: s.facing };
}

/** The trailer on what you are riding, as the guide reads it, or null. */
const guided = (game: GuideGame): GuidedTrailer | null => {
  const t = trailerOf(game, game.riddenUnit?.quad);
  return isGuided(t) ? t : null;
};

/** Back behind the trailer if it has moved off from her. */
function regroupGuide(game: GuideGame, c: JobGirl): void {
  const t = guided(game);
  if (!t || !c.fsm.is('idle', 'walking')) return;
  const s = trailerGuideSpot(game, c, t);
  if (Math.hypot(c.root.position.x - s.point.x, c.root.position.z - s.point.z) > 3.5) c.walkTo(s.point, s.facing);
}

/** She walks round behind the trailer and stands; she stays there, calling. */
export function handleTrailerGuide(game: GuideGame, e: { type: string, girl: string, call?: string, hard?: boolean, why?: string }): void {
  const c = girlOf(game, e.girl);
  if (!c) return;
  if (e.type === 'go') {
    c.hold('trailerGuide', 'guiding you back with the trailer');
    c.voice.say('guideOffer', { urgent: true, force: true });
    const t0 = guided(game);
    if (t0) {
      const s = trailerGuideSpot(game, c, t0);
      c.walkTo(s.point, s.facing);
    }
  } else if (e.type === 'call' && e.call) {
    c.voice.say(`guide${e.call[0].toUpperCase()}${e.call.slice(1)}`, { urgent: true, force: true });
    regroupGuide(game, c);
  } else if (e.type === 'cross') {
    c.voice.say(e.hard ? 'guideCrossHard' : 'guideCross', { urgent: true, force: true });
  } else if (e.type === 'done') {
    c.release('trailerGuide');
    c.voice.say(e.why === 'quit' ? 'guideQuit' : e.why === 'finished' ? 'guideDone' : 'guideWalked', { chance: e.why === 'left' ? 0.4 : 1 });
  }
}
