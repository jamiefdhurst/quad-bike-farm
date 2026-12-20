import * as THREE from 'three';
import { YOU_ABOARD, seatLookedAt, seatMoveLabel, seatYouCanMoveTo } from './benchSeat.ts';
import { defineFeature } from '../core/feature.ts';
import { hasAll } from '../core/lateGame.ts';

// Moving to another seat without getting out (#917). In the Yak, a car, the Tor or the Crag, E from a seat moves you to the free seat
// you're looking at (the passenger's, the middle, the back, or the empty wheel), and anywhere else gets you out as before. On a quad with
// a girl on the back, "You drive" on her wheel swaps you over once you've stopped: the reverse of "Let me drive". It takes the game as
// `game`, so a test can stand in for it (tests/seatMoveHost.test.js); the seat rules are pure in benchSeat.ts.

const STOPPED = 0.5; // m/s: under this you can move seats, as for sitting on the back of a parked quad
const SWAP_BELOW = 0.3; // m/s: "You drive" waits until you're as good as still, as "Let me drive" does

const _eye = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _at = new THREE.Vector3();

/** The vehicle you're in, as moving seats reads and changes it. */
export interface SeatQuad {
  hasBench?: boolean;
  hasPillion?: boolean;
  isTipped?: boolean;
  riderAnchor?: THREE.Object3D | null;
  rider: unknown;
  driver: unknown;
  passenger: unknown;
  speed: number;
  throttle: number;
  parkBrake: boolean;
  lastLeft?: { who: string; braked: boolean } | null;
  unit?: unknown;
  setRider(rider: unknown, input: unknown): void;
  holdRev(throttle: number): void;
}

/** A unit, for its quad. */
interface SeatUnit { quad: SeatQuad }

/** You, in a seat. */
interface SeatPlayer {
  seat: string;
  benchSeat: string | null;
  isRiding: boolean;
  vehicle: SeatQuad | null;
  params: { seatLookAngle: number };
  changeSeat(seat: string, benchSeat?: string | null): void;
}

/** A bench's seats, by name, each with its cushion's anchor and who is in it. */
interface BenchMount { slots: Record<string, { name: string; anchor: THREE.Object3D; girl: unknown }> }

/** A girl on the back of your quad, as "You drive" reads her. */
interface SeatGirl {
  quad: unknown;
  fsm: { is(state: string): boolean };
  seatKind: string | null;
  wontRide?(quad: SeatQuad): unknown;
  refusesMoto?(quad: SeatQuad): unknown;
  refusesStorm?(): unknown;
  voice?: { onRequest(what: string): void } | null;
  requestDrive(quad: SeatQuad, o: { giveRide: boolean }): void;
}

/** What moving seats reads of the game. */
export interface SeatGame {
  player: SeatPlayer;
  camera: THREE.Object3D;
  input: { takeWheelSteps?(): void };
  audioHub: { useCue(name: string): void };
  benchMountOf(quad: SeatQuad): BenchMount | null | undefined;
  hintHandbrake(quad: SeatQuad): void;
  lastUnit: unknown;
  riddenUnit: SeatUnit | null;
  boardUnit?: SeatUnit | null;
}

const NEEDS = ['audioHub', 'benchMountOf', 'boardUnit', 'camera', 'hintHandbrake', 'input', 'lastUnit', 'player', 'riddenUnit'];
const isSeatGame = (g: object): g is SeatGame => hasAll(g, NEEDS);

export class SeatMoveHost {
  declare game: SeatGame;
  declare youDrive: { her: SeatGirl; unit: SeatUnit } | null;

  constructor(game: SeatGame) {
    this.game = game;
    this.youDrive = null; // { her, unit }: "You drive" asked, waiting for you to stop
  }

  /** The seats of a vehicle with a bench, the wheel among them, each with the point on its cushion you look at; [] for anything else. */
  seatsOf(quad: SeatQuad): { name: string; anchor: THREE.Object3D }[] {
    const mount = quad.hasBench ? this.game.benchMountOf(quad) : null;
    if (!mount) return [];
    const out = quad.riderAnchor ? [{ name: 'driver', anchor: quad.riderAnchor }] : [];
    for (const s of Object.values(mount.slots)) if (s.name !== 'driver' && s.name !== 'bed') out.push({ name: s.name, anchor: s.anchor });
    return out;
  }

  /** The seats with someone in them or on the way: the wheel if anyone drives or a girl sits at it, a bench seat if it has a girl or you. */
  takenOf(quad: SeatQuad): string[] {
    const mount = this.game.benchMountOf(quad);
    const taken = Object.values(mount?.slots ?? {}).filter((s) => s.girl).map((s) => s.name);
    if (quad.rider || quad.driver) taken.push('driver');
    return taken;
  }

  /** Your seat in the vehicle you're in: 'driver' at the wheel, else the bench seat's name. */
  yourSeat(): string | null {
    const pl = this.game.player;
    return pl.seat === 'pillion' ? pl.benchSeat : 'driver';
  }

  /**
   * Whether you're in this vehicle for the girls sat in it (npc/utvRide.ts `riding`): at the wheel, or in another seat with nobody driving,
   * as after moving over. Without it a girl beside you climbs out the moment you leave the wheel. With a girl driving it stays as it was.
   */
  youreIn(unit: SeatUnit | null | undefined): boolean {
    const g = this.game;
    return !!unit && (g.riddenUnit === unit || (g.boardUnit === unit && !unit.quad.driver));
  }

  /** The free seat you're looking at from yours, or null. */
  target(): string | null {
    const pl = this.game.player;
    const quad = pl.vehicle;
    if (!pl.isRiding || !quad?.hasBench) return null;
    const seats = this.seatsOf(quad);
    if (!seats.length) return null;
    const cam = this.game.camera;
    cam.getWorldPosition(_eye);
    cam.getWorldDirection(_dir);
    const points = seats.map((s) => ({ name: s.name, at: s.anchor.getWorldPosition(_at.clone()) }));
    const yours = this.yourSeat();
    const lookingAt = seatLookedAt(_eye, _dir, points, { yours, maxDeg: pl.params.seatLookAngle });
    return seatYouCanMoveTo({ seats: seats.map((s) => s.name), taken: this.takenOf(quad), lookingAt, yours });
  }

  /** What E says looking at a free seat: the move, or, on the move, to stop first. Null when you aren't looking at one. */
  prompt(): string | { info: string; keys: string[] } | null {
    const seat = this.target();
    const quad = this.game.player.vehicle;
    if (!seat || !quad) return null; // a seat to move to is only found in a vehicle
    if (quad.speed < STOPPED) return seatMoveLabel(seat);
    return { info: quad.driver ? 'Ask her to stop first' : 'Stop first to change seats', keys: [] };
  }

  /** E from a seat: moves you if you're looking at a free one (or, on the move, does nothing, as the prompt says). False to get out instead. */
  tryMove(): boolean {
    const seat = this.target();
    const quad = this.game.player.vehicle;
    if (!seat || !quad) return false; // a seat to move to is only found in a vehicle
    if (quad.speed >= STOPPED) return true;
    this.move(quad, seat);
    return true;
  }

  /** Out of your seat and into `to`, the engine and the handbrake left as they were. */
  move(quad: SeatQuad, to: string): void {
    const g = this.game;
    const pl = g.player;
    const from = this.yourSeat();
    const mount = g.benchMountOf(quad);
    if (from === 'driver') {
      const throttle = quad.throttle;
      quad.setRider(null, null);
      quad.lastLeft = { who: 'you', braked: quad.parkBrake };
      g.hintHandbrake(quad);
      quad.holdRev(throttle); // revving as you slid across: it stays revving, as getting out does
    } else {
      const slot = from === null ? undefined : mount?.slots[from];
      if (slot?.girl === YOU_ABOARD) slot.girl = null;
      quad.passenger = null;
    }
    if (to === 'driver') {
      pl.changeSeat('rider');
      quad.setRider(pl, g.input);
      g.input.takeWheelSteps?.();
    } else {
      // `to` came from the bench's own seats (`target`), so the mount is there; the JavaScript threw here without one, as this does.
      if (!mount) throw new TypeError('moving to a bench seat with no bench');
      mount.slots[to].girl = YOU_ABOARD;
      quad.passenger = pl;
      pl.changeSeat('pillion', to);
    }
    g.lastUnit = quad.unit ?? g.lastUnit;
    g.audioHub.useCue('putDown'); // the dull knock of sitting down
  }

  /** "You drive" on her wheel: you're driving a quad (not a bench) with her on the back, and she could drive it. */
  wheelOptions(c: SeatGirl): { label: string; run: () => void }[] {
    const g = this.game;
    const unit = g.riddenUnit;
    const q = unit?.quad;
    if (!q || q.hasBench || !q.hasPillion || c.quad !== q || !c.fsm.is('seated') || c.seatKind !== 'pillion') return [];
    if (q.isTipped || c.wontRide?.(q) || c.refusesMoto?.(q) || c.refusesStorm?.()) return [];
    return [{ label: 'You drive', run: () => this.askYouDrive(c, unit) }];
  }

  /** She's said yes: the swap happens once you've stopped (update). */
  askYouDrive(c: SeatGirl, unit: SeatUnit): void {
    this.youDrive = { her: c, unit };
    c.voice?.onRequest('drive');
    this.update();
  }

  /** Each frame: a "You drive" waiting for you to stop, dropped if you've got off or she has. */
  update(): void {
    const plan = this.youDrive;
    if (!plan) return;
    const { her, unit } = plan;
    const q = unit.quad;
    if (this.game.riddenUnit !== unit || her.quad !== q || !her.fsm.is('seated') || her.seatKind !== 'pillion') return void (this.youDrive = null);
    if (q.speed > SWAP_BELOW) return;
    this.youDrive = null;
    this.swap(her, unit);
  }

  /** You slide back onto the back and she moves up to the controls, the engine left running and the brake as it was. */
  swap(her: SeatGirl, unit: SeatUnit): void {
    const g = this.game;
    const q = unit.quad;
    const throttle = q.throttle;
    q.setRider(null, null);
    q.lastLeft = { who: 'you', braked: q.parkBrake };
    q.holdRev(throttle);
    g.player.changeSeat('pillion');
    q.passenger = g.player;
    her.requestDrive(q, { giveRide: true }); // seated on the same quad, she shuffles forward to the controls
    g.audioHub.useCue('putDown');
  }
}

// On the feature list (src/features.ts, #1885): E at a free seat from yours, and "You drive" on her wheel.
export const seatMoveFeature = defineFeature({
  name: 'updateSeatMove',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'event',
  needs: ['audioHub', 'benchMountOf', 'boardUnit', 'camera', 'hintHandbrake', 'input', 'lastUnit', 'player', 'riddenUnit'],
  field: 'seatMoveHost',
  setup: (game) => {
    // Everything it reads is on the game by the time the features are set up (Game.load), so this never throws in play.
    if (!isSeatGame(game)) throw new Error('updateSeatMove needs you, the camera, the keys, the sound and the bench seats');
    return new SeatMoveHost(game);
  },
  update: (host) => host.update(),
});
