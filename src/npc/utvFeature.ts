// Each UTV (#1890, from game.ts): its tip lever and tailgate, what stands in its bed, the seat belts, the girls in its seats and bed and what
// they say, and petrol in its diesel (utvRide.js, vehicle/utvBed.ts, vehicle/seatBelts.ts). Tested on a stand-in game in
// tests/bigVehicleFeatures.test.js.

import * as THREE from 'three';
import { defineFeature } from '../core/feature.ts';
import { poseUtvBed } from '../vehicle/utvModel.ts';
import { dashClock } from '../vehicle/dashState.ts';
import { girlOf, getOff, isKeys, nearestGirl, sayNow, type Keys, type LaterLine, type Point, type RideGirl, type Slot } from './rideGame.ts';

/** A UTV's bigs entry: the unit, its seats, its bed, the girls' ride in it and what stands in the bed. */
export interface UtvEntry {
  unit: {
    quad: {
      position: Point;
      speed: number;
      isTipped: boolean;
      model: THREE.Object3D; // (its bed is posed on it: vehicle/utvModel.ts)
      rider?: unknown;
      driver?: unknown;
      passenger?: unknown;
      engine: { isRunning: boolean, ignitionOn: boolean, dieselSoak: number };
      belts: { toggle(seat: string): void, update(dt: number, sitting: object, ignitionOn: boolean, clock: number): boolean };
    };
  };
  mount: { bedBusy: boolean, slots: Record<string, Slot | undefined>, update(dt: number): void };
  bed: { sliding: boolean, tip: number, gate: number, toggle(speed: number): string | null, update(dt: number, o: object): void };
  ride: { update(dt: number, ctx: object): { type: string, girl: string, seat?: string, bored?: boolean, squabble?: { winner: string, loser: string } }[], clear(id: string): void, dismiss(id: string): void };
  cargo: { items: unknown[], tipOut(back: THREE.Vector3): void, update(dt: number): void };
  petrolSaid?: boolean;
}
interface UtvGame {
  bigs: { all(kind: string): UtvEntry[] };
  companions: RideGirl[];
  player: { isRiding: boolean, position: Point, benchSeat: string | null };
  handsFull: boolean;
  achievements: { note(what: string): void };
  hud: { toast(text: string, seconds?: number): void };
  audioHub: { beltBing(at: Point): void };
  seatMoveHost: { youreIn(unit: object): unknown };
  hayLater: LaterLine[];
  updateLooseBed(hold: object, quad: object, dt: number): void;
}
// The seat move's host is set up on the list after this one (it is read only in update), so it isn't asked for here.
const isUtvGame = (g: object): g is UtvGame => ['bigs', 'companions', 'player', 'handsFull', 'achievements', 'hud', 'audioHub', 'hayLater', 'updateLooseBed'].every((n) => n in g);

const BACK = new THREE.Vector3(0, 0, -1);

export class UtvWatch {
  game: UtvGame;

  constructor(game: UtvGame) {
    this.game = game;
  }

  update(dt: number, ridden: object | null, input: Keys): void {
    for (const b of this.game.bigs.all('utv')) this.updateOne(dt, ridden, input, b);
  }

  /** One UTV, `b` its bigs entry. */
  updateOne(dt: number, ridden: object | null, input: Keys, b: UtvEntry): void {
    const g = this.game;
    const { unit, mount, bed, ride, cargo } = b;
    const q = unit.quad;
    mount.update(dt);
    const riding = ridden === unit;
    const seatOf = (c: RideGirl) => (c.onHayRide && c.trailer === mount ? c.traSlot?.name ?? null : null);

    // T pulls the tip lever, from the seat or standing by the bed.
    const near = riding || (!g.player.isRiding && g.player.position.distanceTo(q.position) < 3.2);
    if (near && input.wasPressed('KeyT') && !q.isTipped && !g.handsFull) {
      const note = bed.toggle(q.speed);
      if (note) g.achievements.note('tipped');
      if (note) g.hud.toast(note, 2);
    }
    bed.update(dt, { speed: q.speed, gateDown: mount.bedBusy });
    poseUtvBed(q.model, bed);
    // Whatever is stood in the bed slides out behind once it is high enough, and goes with the UTV otherwise.
    q.model.updateMatrixWorld(true);
    if (bed.sliding && cargo.items.length) cargo.tipOut(BACK.clone().transformDirection(q.model.matrixWorld).setY(0).normalize());
    cargo.update(dt);
    g.updateLooseBed(cargo, q, dt);

    // The seat belts: who is in which seat, `;` for yours, and the girls do their own (vehicle/seatBelts.ts).
    const youSeat = riding ? 'driver' : g.player.isRiding && q.passenger ? g.player.benchSeat : null;
    const sitting: Record<string, string | null> = { driver: null, mid: null, left: null };
    if (youSeat) sitting[youSeat] = 'you';
    for (const c of g.companions) {
      // Only once she is actually in the seat (not while she walks over or climbs in) does she count as sitting there.
      const seat = c.fsm.is('driving') && c.quad === q ? 'driver' : c.fsm.is('onTrailer') ? seatOf(c) : null;
      if (seat && seat in sitting) sitting[seat] = 'girl';
    }
    if (youSeat && input.wasPressed('Semicolon')) q.belts.toggle(youSeat); // no message: you look at the belt and the lamp
    if (q.belts.update(dt, sitting, q.engine.ignitionOn, dashClock().seconds())) g.audioHub.beltBing(q.position); // fading with distance, like its engine

    const girls = g.companions.map((c) => ({ id: c.character.id, free: c.availability().free, seat: seatOf(c), dist: c.root.position.distanceTo(q.position) }));
    const parked = !riding && !q.rider && !q.driver && !q.passenger;
    const ctx = {
      active: riding && q.engine.isRunning, riding: g.seatMoveHost.youreIn(unit), parked, playerSeat: g.player.isRiding && q.passenger ? g.player.benchSeat : null,
      speed: q.speed, slide: bed.sliding, girls,
    };
    for (const ev of ride.update(dt, ctx)) {
      const c = girlOf(g.companions, ev.girl);
      if (!c) continue;
      if (ev.type === 'board') {
        const slot = ev.seat ? mount.slots[ev.seat] : undefined;
        if (!slot || slot.girl || (ev.seat === 'bed' && bed.tip > 0.02) || !c.boardTrailer(mount, slot)) continue;
        if (ev.seat === 'bed') sayNow(c, 'utvBedGo');
        else if (ev.squabble?.winner === ev.girl) {
          sayNow(c, 'utvMiddleWin');
          g.hayLater.push({ left: 2.6, girl: girlOf(g.companions, ev.squabble.loser), key: 'utvMiddleLose' });
        } else if (!ev.squabble) sayNow(c, 'utvBoard');
      } else if (ev.type === 'bedTell') sayNow(c, 'utvBedTell');
      else if (ev.type === 'bedShout') sayNow(c, 'utvBedShout');
      else if (ev.type === 'slide') {
        if (c.slideOffTrailer(1, BACK.clone())) ride.clear(ev.girl);
      } else if (ev.type === 'leave') {
        if (ev.bored) ride.dismiss(ev.girl);
        getOff(c);
      }
    }
    // Petrol in the diesel: it runs badly, and whoever is near says so, once until it's been put right.
    const soaked = q.engine.dieselSoak > 0.2 && q.engine.isRunning;
    if (!soaked && q.engine.dieselSoak < 0.05) b.petrolSaid = false;
    else if (soaked && !b.petrolSaid) {
      const speaker = nearestGirl(g.companions, q.position, 20);
      if (speaker) {
        b.petrolSaid = true;
        sayNow(speaker, 'utvPetrol');
      }
    }
  }
}

// On the feature list (src/features.ts): every UTV on the farm, each frame.
export const utvFeature = defineFeature({
  name: 'updateUtv',
  stage: 'farm features: remarks and rides',
  tier: 'every',
  why: 'key',
  needs: ['achievements', 'audioHub', 'bigs', 'companions', 'handsFull', 'hayLater', 'hud', 'player', 'seatMoveHost', 'updateLooseBed'],
  setup: (game) => {
    if (!isUtvGame(game)) throw new Error('updateUtv needs the UTVs, the girls, you and the HUD');
    return new UtvWatch(game);
  },
  update: (host, frame) => {
    if (isKeys(frame.input)) host.update(frame.dt, frame.ridden, frame.input);
  },
});
