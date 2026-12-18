import * as THREE from 'three';
import { UTV_STAND } from './utvModel.ts';
import { DOOR_READY, DRIVER } from './doorSwing.ts';

/** A girl as the seats read her: what she is doing, where she is and what she is on. */
interface MountGirl {
  fsm?: { is(...states: string[]): boolean; data?: { leaving?: unknown; fromWorld?: unknown; goal?: string; front?: unknown } | null } | null;
  root: THREE.Object3D;
  quad?: unknown;
  dismountingFrom?: string | null;
}

/** What the seats read of the vehicle, and what they set on it: the girl who drives it herself, and which doors are busy. */
export interface UtvMountQuad {
  model: THREE.Object3D;
  yaw: number;
  speed: number;
  position: THREE.Vector3;
  driver?: unknown;
  rider?: unknown;
  doorSwing?: { open?: Partial<Record<string, number>> } | null;
  driverGirl?: MountGirl | null;
  doorBoarding?: { left: boolean; right: boolean } | null;
  mount?: unknown;
}

/** A seat: its name, the node she sits at, who is in it, how far she climbs, how she gets in, and the door it is reached by. */
export interface UtvSlot {
  name: string;
  side: number;
  anchor: THREE.Object3D;
  girl: MountGirl | null;
  lift: number;
  move?: string;
  rear?: boolean;
  door?: string;
}

/** A girl climbed out and not yet clear of her door: its side, where she got down, and how long since. */
interface Clearing { side: 'left' | 'right' | null; at: THREE.Vector3; t: number }

const CLIMB_LIFT = 0.55; // over the sill and onto the bench
const BED_LIFT = 0.45; // up onto the tailgate from behind
// A door stays open behind a girl who has just climbed out until she is this far (metres, along the ground) from where she got down,
// clear of its swing (#309); and no longer than CLEAR_SECONDS if she stays stood there.
export const CLEAR = 0.9;
const CLEAR_SECONDS = 20;

/**
 * The UTV's seats as somewhere to ride, with the same face as the bale trailer and the tractor's mudguards (`model`, `motion`, `slots`,
 * `standPoint`, `freeSlot`) so the girls' climb on, sit and climb down states (npc/companionHayRide.ts) work on all three. The slots
 * are named `left` and `mid` (the bench) and `bed` (the open tailgate); the driver's seat is yours. The Tor's or Crag's bench works the same,
 * with its own stand points (`stand`) and no bed (its model has no `bedSeat`).
 */
export class UtvMount {
  declare quad: UtvMountQuad;
  declare ground: (x: number, z: number) => number;
  declare model: THREE.Object3D;
  declare stand: Partial<Record<string, { x: number; z: number }>>;
  declare motion: { jolt: number; omega: number; speed: number };
  declare slots: Partial<Record<string, UtvSlot>>;
  declare lastYaw: number;
  declare gettingOut: Map<MountGirl, UtvSlot>;
  declare clearing: Map<MountGirl, Clearing>;
  declare sides: { left: boolean; right: boolean } | undefined;
  declare driverOut: boolean | undefined;

  /**
   * `rear`: the back bench's seats where there is one (the 200TDi's CRAG_REAR_SEATS, each with the `door` it's reached by), and `stand`
   * then has a stand point for each door (`rearLeft` for the passenger's, `rearRight` for the driver's). `driver`: the driver's seat is a slot
   * too (the cars'), for a girl sat at the wheel of her parked car of a morning (farm/arrival.ts); nothing picks it by itself.
   */
  constructor(
    quad: UtvMountQuad,
    ground: (x: number, z: number) => number,
    stand: Partial<Record<string, { x: number; z: number }>> = UTV_STAND,
    rear: Record<string, { door: string }> = {},
    { driver = false }: { driver?: boolean } = {},
  ) {
    this.quad = quad;
    this.ground = ground;
    this.model = quad.model;
    this.stand = stand;
    this.motion = { jolt: 0, omega: 0, speed: 0 }; // `speed` is how fast the girls wait for it to be going before they climb in
    this.slots = {};
    // Stepped into, under the roof (npc/poseMoves.ts); the bed is climbed up onto. A car has no middle seat (no seatMid), only the passenger's.
    for (const [name, part] of [['left', 'seatLeft'], ['mid', 'seatMid']] as const) {
      const anchor = this.model.getObjectByName(part);
      if (anchor) this.slots[name] = { name, side: 1, anchor, girl: null, lift: CLIMB_LIFT, move: 'stepIn' };
    }
    // The back bench, stepped into past the tipped front seat (npc/poseMoves.ts stepInBack).
    for (const [name, seat] of Object.entries(rear)) {
      const anchor = this.model.getObjectByName(`seat${name[0].toUpperCase()}${name.slice(1)}`);
      if (anchor) this.slots[name] = { name, side: 1, anchor, girl: null, lift: CLIMB_LIFT, move: 'stepInBack', rear: true, door: seat.door };
    }
    const wheel = driver && stand.driver ? this.model.getObjectByName('riderAnchor') : null;
    if (wheel) this.slots.driver = { name: 'driver', side: 1, anchor: wheel, girl: null, lift: CLIMB_LIFT, move: 'stepIn', door: 'driver' };
    const bedSeat = this.model.getObjectByName('bedSeat');
    if (bedSeat) this.slots.bed = { name: 'bed', side: 1, anchor: bedSeat, girl: null, lift: BED_LIFT };
    this.lastYaw = quad.yaw;
    quad.mount = this; // for a girl who drives it herself: she waits at the driver's door for it (companion.js mounting, dismounting)
    this.gettingOut = new Map(); // girl -> the slot she is climbing out of
    this.clearing = new Map(); // girl -> { side, at, t }: out, and not yet clear of the door
  }

  /** The door a slot is reached by just now, 'left' or 'right', or null for one with none (the bed). */
  doorSideOf(slot: { name: string; door?: string } | null | undefined): 'left' | 'right' | null {
    if (!slot || slot.name === 'bed') return null;
    return this.doorOf(slot) === 'driver' ? 'right' : 'left';
  }

  /** Whether the door to `slot` is open far enough to step in or climb out through it (#309): always, where it has none that moves. */
  doorReady(slot: { name: string; door?: string } | null | undefined): boolean {
    const side = slot === DRIVER ? 'right' : this.doorSideOf(slot);
    const open = side ? this.quad.doorSwing?.open?.[side] : undefined;
    return open === undefined || open >= DOOR_READY;
  }

  /**
   * Which side's door a girl is using just now, stepping in, climbing down, walking up to climb in or stood where she climbed out until
   * she is clear of it: { left, right } (the bench's seats and the Tor's or Crag's passenger-side back seats are the left's; a back seat
   * reached by the driver's door, the right's, unless somebody is at the wheel and she goes in past the passenger's seat instead).
   */
  get boardingSides(): { left: boolean; right: boolean } {
    // One object filled in each frame (#1781): the doors read it at once.
    const out = (this.sides ??= { left: false, right: false });
    out.left = out.right = false;
    for (const key in this.slots) {
      const slot = this.slots[key];
      const c = slot?.girl;
      if (!c?.fsm) continue;
      const d = c.fsm.data;
      const busy = c.fsm.is('boarding') || (c.fsm.is('onTrailer') && (d?.leaving || d?.fromWorld)) || (c.fsm.is('walking') && d?.goal === 'board' && c.root.position.distanceTo(this.quad.position) < 3.5);
      if (busy) out[this.doorSideOf(slot) ?? 'left'] = true; // the bed, climbed onto from behind, swings the passenger's net as it always has
    }
    if (this.driverBusy) out.right = true;
    for (const { side } of this.clearing.values()) if (side) out[side] = true; // (a side is only ever null for the bed, which is never followed)
    return out;
  }

  /**
   * Whether the girl who drives it herself (`quad.driverGirl`, noted when she sets off to drive it) is at its driver's door: walking up
   * within 3.5 m, stepping in to the wheel or climbing out from it (#309). The cars and the cabs are driven from the right.
   */
  get driverBusy(): boolean {
    const c = this.quad.driverGirl;
    if (!c?.fsm || c.quad !== this.quad) return false;
    const d = c.fsm.data;
    return (c.fsm.is('walking') && d?.goal === 'drive' && c.root.position.distanceTo(this.quad.position) < 3.5) ||
      (c.fsm.is('mounting') && !!d?.front) || (c.fsm.is('dismounting') && c.dismountingFrom === 'rider');
  }

  /** Follows each girl out of her seat and away from the door, so it shuts only once she is clear of it (#309). */
  watchClearing(dt: number): void {
    // The girl who drove it, once she is down from the wheel: the driver's door stays open until she is clear of it, as for a seat.
    const c = this.quad.driverGirl;
    if (c?.fsm) {
      const out = c.fsm.is('dismounting') && c.dismountingFrom === 'rider';
      if (this.driverOut && !out && !c.fsm.is('driving', 'mounting')) {
        this.clearing.set(c, { side: 'right', at: c.root.position.clone(), t: 0 });
        this.quad.driverGirl = null;
      }
      this.driverOut = out;
      if (c.quad !== this.quad) this.quad.driverGirl = null;
    }
    for (const key in this.slots) {
      const slot = this.slots[key];
      const c = slot?.girl;
      if (slot && c?.fsm?.is('onTrailer') && c.fsm.data?.fromWorld && this.doorSideOf(slot)) this.gettingOut.set(c, slot);
    }
    if (!this.gettingOut.size && !this.clearing.size) return; // nobody getting out: nothing to follow, and nothing made every frame (#1781)
    const seated = (c: MountGirl) => {
      for (const key in this.slots) if (this.slots[key]?.girl === c) return true;
      return false;
    };
    for (const [c, slot] of this.gettingOut) {
      if (seated(c) && slot.girl === c) continue;
      this.gettingOut.delete(c);
      if (!seated(c)) this.clearing.set(c, { side: this.doorSideOf(slot), at: this.standPoint(slot.side, slot).position, t: 0 });
    }
    for (const [c, w] of this.clearing) {
      w.t += dt;
      const far = Math.hypot(c.root.position.x - w.at.x, c.root.position.z - w.at.z) > CLEAR;
      if (far || w.t > CLEAR_SECONDS || seated(c) || c.fsm?.is('driving', 'mounting')) this.clearing.delete(c);
    }
  }

  /** Turn rate, left positive, and how bumpy it is, as the sway in the girl's seat wants them. */
  update(dt: number): void {
    const yaw = this.quad.yaw;
    const d = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw));
    this.lastYaw = yaw;
    if (dt > 0) this.motion.omega += (d / dt - this.motion.omega) * Math.min(1, dt * 6);
    const speed = Math.abs(this.quad.speed);
    this.motion.speed = speed;
    // The body's own springs already move the seats; this is the extra the bed gets over the rough, which grows with speed.
    this.motion.jolt = Math.min(1, speed / 11);
    this.watchClearing(dt);
    this.quad.doorBoarding = this.boardingSides; // the doors swing out on the side a girl is getting in or out (quad.ts poses them)
  }

  /** The back bench's seats, if it has one. */
  get rearSlots(): UtvSlot[] {
    return Object.values(this.slots).filter((s): s is UtvSlot => !!s?.rear);
  }

  /** The door a back seat is reached by just now: its own, unless that's the driver's and somebody is at the wheel. */
  doorOf(slot: { door?: string }): string | undefined {
    return slot.door === 'driver' && (this.quad.driver || this.quad.rider) ? 'left' : slot.door;
  }

  /** Where she stands on the ground to climb in or out, and the way she faces (toward the UTV). `side` is unused: the seat decides. */
  standPoint(_side: unknown, slot?: Pick<UtvSlot, 'rear' | 'door'> & { name?: string } | null): { position: THREE.Vector3; facing: number } {
    const key = slot?.rear ? (this.doorOf(slot) === 'driver' ? 'rearRight' : 'rearLeft') : slot?.name ?? 'left';
    const l = this.stand[key];
    // Every seat has its stand point (the stands are written for the seats); the JavaScript threw at the next line without one, as this does.
    if (!l) throw new TypeError(`no stand point for the ${key} seat`);
    const p = this.model.localToWorld(new THREE.Vector3(l.x, 0, l.z));
    p.y = this.ground(p.x, p.z);
    const c = this.model.position;
    return { position: p, facing: Math.atan2(c.x - p.x, c.z - p.z) };
  }

  /** Whether somebody is on the tailgate or climbing onto it. */
  get bedBusy(): boolean {
    return !!this.slots.bed?.girl;
  }

  /** The nearest free bench seat to `from`, or null. The bed is never picked this way: a girl has to want it. */
  freeSlot(from: THREE.Vector3): UtvSlot | null {
    const free = [this.slots.left, this.slots.mid].filter((s): s is UtvSlot => !!s && !s.girl);
    free.sort((a, b) => this.standPoint(a.side, a).position.distanceTo(from) - this.standPoint(b.side, b).position.distanceTo(from));
    return free[0] ?? null;
  }

  /** The nearest free seat on the back bench to `from`, or null (or if there isn't one). */
  freeRearSlot(from: THREE.Vector3): UtvSlot | null {
    const free = this.rearSlots.filter((s) => !s.girl);
    free.sort((a, b) => this.standPoint(a.side, a).position.distanceTo(from) - this.standPoint(b.side, b).position.distanceTo(from));
    return free[0] ?? null;
  }

  /** Who is in which seat. */
  seatOf(girl: unknown): string | null {
    return Object.values(this.slots).find((s) => s?.girl === girl)?.name ?? null;
  }
}
