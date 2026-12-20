// Each Tor, Crag and car (#1890, from game.ts): its tailgate or back door, the Tor's starting handle and its kick-back, the seat belts and the
// girls' worn belts, the back seats tipping for whoever climbs past, and the girls on its benches (utvRide.js, beltSurface.js,
// vehicle/rearAccess.ts). Tested on a stand-in game in tests/bigVehicleFeatures.test.js.

import * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';
import { dashClock } from '../vehicle/dashState.ts';
import { easeSeatTips, seatTipTargets } from '../vehicle/rearAccess.ts';
import { fitGirlsBelts, girlsSeated } from './beltSurface.ts';
import type { BeltQuad, SeatedGirl } from './beltSurface.ts';
import { girlOf, getOff, isKeys, nearestGirl, sayNow, type Keys, type LaterLine, type Point, type RideGirl, type Slot } from './rideGame.ts';

interface CabQuad {
  position: Point;
  speed: number;
  isTipped: boolean;
  rider?: unknown;
  driver?: unknown;
  passenger?: unknown;
  kicked?: boolean;
  atCrank?: boolean;
  crank?: { p: { reach: number } } | null;
  crankHole?: { getWorldPosition(v: THREE.Vector3): THREE.Vector3 } | null;
  tailgate: { toggle(speed: number): string | null };
  engine: { isRunning: boolean, ignitionOn: boolean };
  belts: BeltQuad['belts'] & { seats: Record<string, unknown>, toggle(seat: string): void, update(dt: number, sitting: object, ignitionOn: boolean, clock: number): boolean };
  model: BeltQuad['model'];
  tipHold: Record<string, number>;
  seatTips: Record<string, number>;
}
interface CabMount {
  slots: Record<string, Slot | undefined>;
  rearSlots: Slot[];
  update(dt: number): void;
  standPoint(side: number, slot: Slot): { position: Point };
  doorOf(slot: Slot): string;
}
/** A cab's bigs entry (bigs.cabs()): the unit, its seats, the girls' ride in it and, the Tor's, what stands in its tub. */
export interface CabEntry {
  unit: { quad: CabQuad, spec: { crag?: boolean, car?: boolean } } | null;
  mount: CabMount;
  ride: { update(dt: number, ctx: object): { type: string, girl: string, seat?: string, bored?: boolean, squabble?: { winner: string, loser: string } }[], dismiss(id: string): void };
  cargo?: { update(dt: number): void } | null;
}
interface CabGame {
  bigs: { cabs(): CabEntry[] };
  companions: (RideGirl & SeatedGirl)[];
  player: { isRiding: boolean, position: Point, benchSeat: string | null };
  handsFull: boolean;
  hud: { toast(text: string, seconds?: number): void };
  audioHub: { beltBing(at: Point): void };
  seatMoveHost: { youreIn(unit: object): unknown };
  hayLater: LaterLine[];
  rearAccess: { tipSpeed: number };
  firstFrameDone?: boolean;
  updateLooseBed(hold: object, quad: object, dt: number): void;
}
// The seat move's host is set up on the list after this one (it is read only in update), and the first frame isn't done until the first frame, so neither is asked for.
const isCabGame = (g: object): g is CabGame => ['bigs', 'companions', 'player', 'handsFull', 'hud', 'audioHub', 'hayLater', 'rearAccess', 'updateLooseBed'].every((n) => n in g);

export class CabWatch {
  game: CabGame;
  hole = new THREE.Vector3();

  constructor(game: CabGame) {
    this.game = game;
  }

  update(dt: number, ridden: object | null, input: Keys): void {
    for (const l of this.game.bigs.cabs()) if (l.unit) this.updateOne(dt, ridden, input, l, l.unit);
  }

  /** One Tor, Crag or car, `l` its bigs entry. */
  updateOne(dt: number, ridden: object | null, input: Keys, l: CabEntry, unit: NonNullable<CabEntry['unit']>): void {
    const g = this.game;
    const q = unit.quad;
    const mount = l.mount;
    mount.update(dt);
    const riding = ridden === unit;
    if (l.cargo || unit.spec.crag || unit.spec.car) {
      // T drops or raises the Tor's tailgate (or swings the 200TDi's back door), from the seat or standing by it; what stands in the tub goes with it.
      const near = riding || (!g.player.isRiding && g.player.position.distanceTo(q.position) < 3.2);
      if (near && input.wasPressed('KeyT') && !q.isTipped && !g.handsFull) {
        const note = q.tailgate.toggle(q.speed);
        if (note) g.hud.toast(note, 2);
      }
      l.cargo?.update(dt);
      if (l.cargo) g.updateLooseBed(l.cargo, q, dt);
    }
    // At the front, on foot, with the starting handle's hole in reach (ground distance: you stand, it's down at the bumper).
    const hole = q.crankHole?.getWorldPosition(this.hole);
    const me = g.player.position;
    q.atCrank = !!q.crank && !g.player.isRiding && !!hole && Math.hypot(me.x - hole.x, me.z - hole.z) < q.crank.p.reach;
    if (q.kicked) {
      q.kicked = false;
      sayNow(nearestGirl(g.companions, q.position, 15), 'torKick');
    }

    // The seat belts, as the UTV's: `;` for yours, and the girls do their own (vehicle/seatBelts.ts). The 200TDi has the lamp and the bong; the old Series has neither.
    const youSeat = riding ? 'driver' : g.player.isRiding && q.passenger ? g.player.benchSeat : null;
    const sitting: Record<string, string | null> = Object.fromEntries(Object.keys(q.belts.seats).map((s) => [s, null])); // every seat with a belt, the back bench's too
    if (youSeat) sitting[youSeat] = 'you';
    const girlIn = girlsSeated(q, mount, g.companions, sitting);
    for (const seat of Object.keys(girlIn)) sitting[seat] = 'girl';
    if (youSeat && input.wasPressed('Semicolon')) q.belts.toggle(youSeat);
    if (q.belts.update(dt, sitting, q.engine.ignitionOn, dashClock().seconds()) && unit.spec.crag) {
      g.audioHub.beltBing(q.position);
      // The bong is for whoever has no belt on: if that is you, the nearest girl remarks on it.
      if (youSeat) sayNow(nearestGirl(g.companions, q.position, 15), 'cragBong');
    }
    // Each girl's worn belt laid over her as she sits and is dressed (#305). Not on the very first frame: it runs before the girls are posed
    // sat (their update comes later in the frame), and a lay takes her pose when it starts, so the morning's waits for the card (#1818).
    if (g.firstFrameDone) fitGirlsBelts(q, girlIn);
    if (mount.rearSlots.length) this.updateSeatTips(dt, q, mount, sitting);

    const girls = g.companions.map((c) => ({
      id: c.character.id,
      free: c.availability().free,
      seat: c.onHayRide && c.trailer === mount ? c.traSlot?.name ?? null : null,
      dist: c.root.position.distanceTo(q.position),
    }));
    const parked = !riding && !q.rider && !q.driver && !q.passenger;
    const ctx = { active: riding && q.engine.isRunning, riding: g.seatMoveHost.youreIn(unit), parked, playerSeat: q.passenger ? g.player.benchSeat : null, speed: q.speed, slide: false, girls };
    for (const ev of l.ride.update(dt, ctx)) {
      const c = girlOf(g.companions, ev.girl);
      if (!c) continue;
      if (ev.type === 'board') {
        const slot = ev.seat ? mount.slots[ev.seat] : undefined;
        if (!slot || slot.girl || !c.boardTrailer(mount, slot)) continue;
        if (ev.squabble?.winner === ev.girl) {
          sayNow(c, 'utvMiddleWin');
          g.hayLater.push({ left: 2.6, girl: girlOf(g.companions, ev.squabble.loser), key: 'utvMiddleLose' });
        } else if (!ev.squabble) sayNow(c, 'utvBoard');
      } else if (ev.type === 'leave') {
        if (ev.bored) l.ride.dismiss(ev.girl);
        getOff(c);
      }
    }
  }

  /** The back seats tip forward for whoever is climbing past to the back, and while a door is held for it (vehicle/rearAccess.ts). */
  updateSeatTips(dt: number, q: CabQuad, mount: CabMount, sitting: Record<string, string | null>): void {
    const moving = [];
    for (const c of this.game.companions) {
      const slot = c.trailer === mount ? c.traSlot : null;
      if (!slot?.rear) continue;
      const near = c.fsm.is('walking') && c.fsm.data?.goal === 'board' && c.root.position.distanceTo(mount.standPoint(slot.side, slot).position) < 1.5;
      const climbing = c.fsm.is('boarding') || (c.fsm.is('onTrailer') && (c.fsm.data?.leaving || c.fsm.data?.fromWorld));
      if (near || climbing) moving.push(mount.doorOf(slot));
    }
    for (const k of Object.keys(q.tipHold)) {
      q.tipHold[k] = Math.max(0, q.tipHold[k] - dt);
      if (q.tipHold[k] > 0) moving.push(k);
    }
    const occupied = Object.keys(q.seatTips).filter((s) => sitting[s]);
    easeSeatTips(q.seatTips, seatTipTargets(moving, occupied), dt, this.game.rearAccess.tipSpeed);
  }
}

// On the feature list (src/features.ts): every Tor, Crag and car on the farm, each frame.
export const cabFeature = defineFeature({
  name: 'updateCab',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  needs: ['audioHub', 'bigs', 'companions', 'firstFrameDone', 'handsFull', 'hayLater', 'hud', 'player', 'rearAccess', 'seatMoveHost', 'updateLooseBed'],
  setup: (game) => {
    if (!isCabGame(game)) throw new Error('updateCab needs the cabs, the girls, you and the HUD');
    return new CabWatch(game);
  },
  update: (host, frame) => {
    if (isKeys(frame.input)) host.update(frame.dt, frame.ridden, frame.input);
  },
});
