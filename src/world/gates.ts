// The farm's gates (the south gate onto the green lane, the field gate beside the drive's cattle grid, the moor gate, the Old Pit's farm gate
// and the neighbour's, at her yard and on the lane) as things that open and shut. Pure: how far open each is, how fast it swings and whether something is in the way of shutting it. The meshes and colliders are in props.ts; the hedge gap
// each one fills (world/fields.js) is told when it is shut, so the girls' routes and the runaway tractor read it.

export const DEFAULT_GATE_PARAMS = {
  swingSeconds: 1.8, // how long a gate takes to swing from shut to open or back
  blockBelow: 0.5, // it counts as shut (solid, and a hedge for the runaway tractor) until it is this far open
  clearRadius: 3, // m: nothing may be within this of a gate's middle for it to be shut
  youRadius: 1, // m: you, shutting it yourself, stop it only stood this near its middle (you stand at its end to reach the latch, #1200)
};

export const GATE_PARAM_RANGES = {
  swingSeconds: [0.5, 5, 0.1],
  blockBelow: [0.1, 0.9, 0.05],
  clearRadius: [1, 6, 0.5],
  youRadius: [0.25, 3, 0.25],
};

/** m: how far a shut leaf's end stops short of its shutting post's face, its bolt across the gap into the post's catch (kits/gates.ts, #1492): enough to swing by it. */
export const LATCH_GAP = 0.015;
/** m a latched leaf's hinge line stands off its hinge post's face, so its stile and straps turn clear of the post (#1492). */
export const HINGE_OFF = 0.055;

export type GateParams = typeof DEFAULT_GATE_PARAMS;

/** A point in the world, something that can stand in a gateway. */
interface Near { x: number; z: number }

/** A collider a gate turns on and off. */
interface Solid { setEnabled(on: boolean): void }

/** The hedge gap a gate fills (fields.js): kept shut while the gate is. */
interface GateGap { shut?: boolean; climb?: boolean }

export class GateState {
  declare p: GateParams;
  declare amount: number;
  declare target: number;

  constructor(open = false, params: GateParams = DEFAULT_GATE_PARAMS) {
    this.p = params;
    this.amount = open ? 1 : 0; // 0 shut, 1 swung right open
    this.target = this.amount;
  }

  /** Swung open or on its way, as opposed to shut or closing. */
  get opening(): boolean {
    return this.target > 0.5;
  }

  /** Whether it is solid now (a shut gate, or one not yet swung far enough). */
  get blocking(): boolean {
    return this.amount < this.p.blockBelow;
  }

  get moving(): boolean {
    return this.amount !== this.target;
  }

  setOpen(open: boolean): void {
    this.target = open ? 1 : 0;
  }

  toggle(): void {
    this.setOpen(!this.opening);
  }

  update(dt: number): void {
    if (!this.moving) return;
    const step = dt / Math.max(0.05, this.p.swingSeconds);
    this.amount = this.amount < this.target ? Math.min(this.target, this.amount + step) : Math.max(this.target, this.amount - step);
  }
}

/** The first of `things` ({ x, z }) within `radius` of (x, z), or null: what is stopping a gate being shut. */
export function inTheWay<T extends Near>(x: number, z: number, things: Iterable<T>, radius: number): T | null {
  for (const t of things) if (Math.hypot(t.x - x, t.z - z) < radius) return t;
  return null;
}

/**
 * One gate in the world. `pose(amount)` swings its mesh, `solid` and `swungSolid` are the colliders for shut and for swung open (either may
 * be null) and `gap` is the hedge gap in fields.js, whose `shut` is kept in step.
 */
export class Gate<H = unknown> {
  declare id: string;
  declare x: number;
  declare z: number;
  declare hang: H | null;
  declare state: GateState;
  declare pose: (amount: number) => void;
  declare solid: Solid | null;
  declare swungSolid: Solid | null;
  declare gap: GateGap | null;
  declare restsOpen: boolean;
  declare reach: { x: number, z: number } | null;

  constructor({ id, x, z, open = false, params = DEFAULT_GATE_PARAMS, pose = () => {}, solid = null, swungSolid = null, gap = null, hang = null, restsOpen = false, reach = null }: {
    id: string, x: number, z: number, open?: boolean, params?: GateParams, pose?: (amount: number) => void, solid?: Solid | null,
    swungSolid?: Solid | null, gap?: GateGap | null, hang?: H | null, restsOpen?: boolean, reach?: { x: number, z: number } | null,
  }) {
    this.id = id;
    this.x = x;
    this.z = z;
    this.hang = hang; // where a girl can sling her wax jacket over its top bar (#186): an empty on the leaf, or null for a gate without one
    this.state = new GateState(open, params);
    this.pose = pose;
    this.solid = solid;
    this.swungSolid = swungSolid;
    this.gap = gap;
    this.restsOpen = restsOpen; // tied back open where it belongs (the yard's, #1419), so the girls never go and shut it as one left open
    this.reach = reach; // the size of its E prompt's box across x and z, where the gate's own id doesn't give one (trafficHost.ts)
    if (gap) gap.climb = true; // a gate: shut, a girl on foot climbs it (npc/gateClimb.ts), where a river's hurdles are no way through
    this.apply();
  }

  get isOpen(): boolean {
    return this.state.opening;
  }

  apply(): void {
    const { state } = this;
    this.pose(state.amount);
    const shut = state.blocking;
    this.solid?.setEnabled(shut);
    this.swungSolid?.setEnabled(!shut);
    if (this.gap) this.gap.shut = shut;
  }

  /**
   * Swing it open or shut. Shutting is refused (with the thing in the way) when something is near; opening always works. `you`, when you
   * shut it yourself, counts only stood in its very gateway: a narrow gate's latch is within `clearRadius` of its middle (#1200).
   */
  set<T extends Near>(open: boolean, things: Iterable<T> = [], you: T | null = null): { ok: false, blockedBy: T } | { ok: true } {
    if (!open) {
      const t = inTheWay(this.x, this.z, things, this.state.p.clearRadius) ?? (you && inTheWay(this.x, this.z, [you], this.state.p.youRadius ?? 0));
      if (t) return { ok: false, blockedBy: t };
    }
    this.state.setOpen(open);
    return { ok: true };
  }

  update(dt: number): void {
    if (!this.state.moving) return;
    this.state.update(dt);
    this.apply();
  }
}
