// The girls and the river. Two things they say, each by one of them who is near and free:
//   near   you have come down to the marked crossing (said once, then not again for a good while).
//   stall  the deep water has drowned your engine (you went in off the line).
// Pure logic: the game says where you are, what the engine did and who is near.

export const DEFAULT_RIVER_WATCH_PARAMS = {
  hearRange: 22, // metres: how near a girl has to be to remark on it
  nearReach: 16, // metres from the crossing's middle at which you count as having come to it
  nearCooldown: 400, // seconds before she says it again
  stallCooldown: 60,
  jessChance: 0.55, // chance it is Jess who speaks, when both are near
};

export const RIVER_WATCH_PARAM_RANGES = {
  hearRange: [4, 60, 1],
  nearReach: [4, 40, 1],
  nearCooldown: [0, 1200, 10],
  stallCooldown: [0, 600, 5],
  jessChance: [0, 1, 0.05],
};

/**
 * Whether a girl can warn you at the river. A girl stood about can (`canRemark`), and so can one riding with you or beside you, sat on a vehicle or
 * driving one: coming down to the crossing with a girl is when the warning matters, and a girl who has come with you is never stood about.
 */
export const RIVER_RIDING_STATES = ['seated', 'driving'];
export const canWarnAtRiver = (state: string, canRemark: boolean | undefined): boolean => canRemark || RIVER_RIDING_STATES.includes(state);

interface Flat { x: number, z: number }

/** A girl as the river's warnings go: who, where, what she is at, and whether she can warn you. */
export interface RiverGirl extends Flat { id: string, free: boolean, state: string }

/** What kept her from saying it (npc/companionVoice.ts `whyQuiet`), and the seconds left of it where it is a cooldown. */
export interface HeldBack { why: 'mid-line' | 'asleep' | 'off' | 'cooling', left: number }

/** The warning's last decision (#1684), as plain values filled in again each time and put into words only when `describe` is read. */
interface Warning {
  reached: number | null; // the watch's clock when you last came within reach of the crossing, or null
  at: Flat; // where you were as it was decided
  girls: RiverGirl[]; // and the girls as they were then
  hearRange: number;
  cooling: number; // seconds the cooldown had left, or 0
  picked: string | null;
  held: HeldBack | null; // why the girl picked did not say it, or null if she did
}
const NOT_YET = (): Warning => ({ reached: null, at: { x: 0, z: 0 }, girls: [], hearRange: 0, cooling: 0, picked: null, held: null });

const named = (id: string): string => id[0].toUpperCase() + id.slice(1);
const HELD_WORDS: Record<HeldBack['why'], (name: string, left: number) => string> = {
  'mid-line': (name) => `${name} mid-line`,
  asleep: (name) => `${name} asleep`,
  off: (name) => `${name}'s talk is turned off`,
  cooling: (name, left) => `${name}'s own line cooling down, ${Math.round(left)} s left`,
};

/** A companion as `riverListeners` reads her. */
interface Listener<V> {
  root: { getWorldPosition(into: V): Flat }, tmpV: V, character: { id: string }, state: string, availability(): { canRemark?: boolean },
}

/**
 * The girls as `update` takes them, from the companions: where each is in the world and whether she can warn you. Sat on a vehicle she hangs from
 * its seat, so her root's own position is the seat's and only its world position says where she is (`c.tmpV` is hers to use).
 */
export function riverListeners<V>(companions: Listener<V>[]): RiverGirl[] {
  return companions.map((c) => {
    const p = c.root.getWorldPosition(c.tmpV);
    return { id: c.character.id, free: canWarnAtRiver(c.state, c.availability().canRemark), state: c.state, x: p.x, z: p.z };
  });
}

const MID_LINE: HeldBack = { why: 'mid-line', left: 0 };

export class RiverWatch {
  declare p: typeof DEFAULT_RIVER_WATCH_PARAMS;
  declare random: () => number;
  declare clock: number;
  declare last: { near: number, stall: number };
  declare was: { near: boolean, stalled: boolean };
  declare warning: Warning;
  declare retry: boolean; // a warning she could not get said is to be tried again while you are still there

  constructor(params: typeof DEFAULT_RIVER_WATCH_PARAMS = { ...DEFAULT_RIVER_WATCH_PARAMS }, random: () => number) {
    this.p = params;
    this.random = random;
    this.clock = 0;
    this.last = { near: -Infinity, stall: -Infinity };
    this.was = { near: false, stalled: false };
    this.warning = NOT_YET();
    this.retry = false;
  }

  /** One of the free girls within hearing of `at`, the nearer first; the Jess chance picks between two. */
  pick(girls: RiverGirl[], at: Flat): RiverGirl | null {
    const close = girls
      .filter((g) => g.free && Math.hypot(g.x - at.x, g.z - at.z) <= this.p.hearRange)
      .sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
    const prefer = this.random() < this.p.jessChance ? 'jess' : 'amy';
    return close.find((g) => g.id === prefer) ?? close[0] ?? null;
  }

  /**
   * One step. `ctx`:
   *   you: { x, z, riding }  where you are, and whether you are on a vehicle
   *   crossing: { x, z }  the crossing's middle
   *   drowned: your engine has water in it past stalling, and you are in the river's deep water
   *   girls: [{ id, free, state, x, z }]
   * Returns events: { type: 'near' | 'stall', girl }.
   */
  update(dt: number, ctx: { you: Flat, crossing: Flat, drowned?: unknown, girls: RiverGirl[] }): { type: 'near' | 'stall', girl: string }[] {
    const p = this.p;
    const events: { type: 'near' | 'stall', girl: string }[] = [];
    this.clock += dt;
    const at = ctx.you;

    const near = Math.hypot(at.x - ctx.crossing.x, at.z - ctx.crossing.z) <= p.nearReach;
    if (near && !this.was.near) {
      const since = this.clock - this.last.near;
      const cooled = since >= p.nearCooldown;
      const girl = cooled ? this.pick(ctx.girls, at) : null;
      if (girl) {
        this.last.near = this.clock;
        events.push({ type: 'near', girl: girl.id });
      }
      this.keep(at, ctx.girls, cooled ? 0 : p.nearCooldown - since, girl);
    }
    this.was.near = near;
    this.retry = false; // `missed` sets it again if she could not

    if (ctx.drowned && !this.was.stalled && this.clock - this.last.stall >= p.stallCooldown) {
      const girl = this.pick(ctx.girls, at);
      if (girl) {
        this.last.stall = this.clock;
        events.push({ type: 'stall', girl: girl.id });
      }
    }
    this.was.stalled = !!ctx.drowned;
    return events;
  }

  /**
   * The girl didn't get it said (she was mid-line, or still in the quiet after her last one): it is tried again on the next step while it still
   * holds, rather than spending the cooldown on a line nobody heard. She would otherwise talk her way past every warning on the way down.
   */
  missed(type: 'near' | 'stall'): void {
    this.last[type] = -Infinity;
    if (type === 'near') {
      this.was.near = false;
      this.retry = true;
      this.warning.held = MID_LINE;
    } else this.was.stalled = false;
  }

  /** What kept the girl picked from warning you, where her voice can say more than that she was mid-line. */
  heldBack(held: HeldBack): void {
    this.warning.held = held;
  }

  /** Keeps what was just decided as you came within reach. A warning tried again is still from when you came. */
  keep(at: Flat, girls: RiverGirl[], cooling: number, girl: RiverGirl | null): void {
    const w = this.warning;
    if (!this.retry) w.reached = this.clock;
    w.at.x = at.x;
    w.at.z = at.z;
    w.girls = girls;
    w.hearRange = this.p.hearRange;
    w.cooling = cooling;
    w.picked = girl?.id ?? null;
    w.held = null;
  }

  /** The warning is ready to be given again, as if it never had been (scene riverWarn). */
  clearWarning(): void {
    this.last.near = -Infinity;
    this.warning = NOT_YET();
    this.retry = false;
  }

  /** The warning's last decision in words, for the console's `river.warn` and the panel (#1684). */
  describe(): string {
    const w = this.warning;
    if (w.reached === null) return 'you have not come within reach of the crossing yet';
    return `${Math.round(this.clock - w.reached)} s ago you came within reach: ${this.outcome()}. ${w.girls.map((g) => this.girlWords(g)).join('; ')}`.trimEnd();
  }

  /** Whether she said it, or why nobody did. */
  outcome(): string {
    const { cooling, picked, held } = this.warning;
    if (cooling > 0) return `cooling down, ${Math.round(cooling)} s left`;
    if (!picked) return 'nobody could warn you';
    if (!held) return `${named(picked)} said it`;
    return `${HELD_WORDS[held.why](named(picked), held.left)}${this.retry ? ', to be tried again' : ''}`;
  }

  /** How far off a girl was, what she was at and whether she could warn you: "Amy 310 m, seated, out of hearing". */
  girlWords(g: RiverGirl): string {
    const { at, hearRange } = this.warning;
    const metres = Math.hypot(g.x - at.x, g.z - at.z);
    const why = [...(g.free ? [] : ['not free']), ...(metres <= hearRange ? [] : ['out of hearing'])];
    return `${named(g.id)} ${Math.round(metres)} m, ${g.state}, ${why.length ? why.join(', ') : 'could warn'}`;
  }
}
