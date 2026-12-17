// A girl who likes you a lot asks you round the back of the barn. Do it twice and she asks for the second kind of
// moment on her favourite quad, her sat on the back and you stood beside her; after that she is yours for the rest
// of the game, until you do something really bad (throw her off a quad). Only one girl can be locked in.
// Pure logic: the game feeds it who is near and how much she likes you, and acts on the events it returns.
// Nothing is shown beyond a fade to black and what she says.

export const DEFAULT_ROMANCE_PARAMS = {
  startAfter: 300, // seconds into the game before anyone asks
  minScore: 12, // her favour score must be at least this, and she must be the favoured one
  weight: 2, // how keen she is to ask, once she would (chooser.js weighs it)
  nearRange: 9, // metres: she only asks when you're stood about this close, on foot
  cooldown: 420, // seconds between her invitations
  declineCooldown: 600, // seconds before she asks again after you say not now
  lapseAfter: 75, // seconds an invitation stays open (the quad one gets lapseQuadExtra more)
  settleAt: 0.75, // engine warmth (0..1) at which she leaves a quad she has started to idle and gets on, rather than minding it until fully warm
  lapseQuadExtra: 200, // she walks to the quad, starts it if it isn't running, then gets on
  visitsForQuad: 2, // trips round the back before she asks for the quad
  lockScore: 15, // once locked in her favour never drops below this
  betrayScore: -8, // her favour when you throw her off a quad
  betrayedCooldown: 1500, // seconds before she can ask again after that
  quadRange: 3.5, // metres: you have to be this close to the quad she's sat on
  fadeOut: 1.0, // seconds to go to black at the start
  fadeIn: 1.2, // seconds to come back to the scene
  hold: 4, // seconds of the scene itself
  darkOut: 1.5, // seconds to fade to black at the end
  black: 3, // seconds of black, behind the barn
  quadDarkOut: 2.5, // the quad is longer all round
  quadBlack: 6,
  quadFadeIn: 2.5,
};

export const ROMANCE_PARAM_RANGES = {
  startAfter: [0, 1800, 10],
  minScore: [0, 20, 0.5],
  nearRange: [3, 20, 0.5],
  cooldown: [30, 1800, 10],
  declineCooldown: [30, 3600, 10],
  lapseAfter: [10, 300, 5],
  settleAt: [0.3, 0.95, 0.05],
  lapseQuadExtra: [0, 300, 5],
  visitsForQuad: [1, 6, 1],
  lockScore: [0, 20, 0.5],
  betrayScore: [-20, 0, 0.5],
  betrayedCooldown: [60, 3600, 30],
  quadRange: [1.5, 8, 0.1],
  fadeOut: [0.2, 4, 0.1],
  fadeIn: [0.2, 4, 0.1],
  hold: [1, 15, 0.5],
  darkOut: [0.2, 6, 0.1],
  black: [0.5, 15, 0.5],
  quadDarkOut: [0.2, 8, 0.1],
  quadBlack: [0.5, 20, 0.5],
  quadFadeIn: [0.2, 8, 0.1],
};

type RomanceParams = typeof DEFAULT_ROMANCE_PARAMS;

/** Where each girl is with you: visits so far, locked in or betrayed, an invitation open, and when she might ask again. */
interface Courting { visits: number, locked: boolean, betrayed: boolean, pending: { kind: string, until: number } | null, nextInvite: number }

/** A girl, as her asking reads her (see Romance.update). */
export interface RomanceGirl {
  id: string, score: number, favoured?: unknown, free?: unknown, distance: number, fallenOut?: unknown, quadOk?: unknown,
}

export class Romance {
  declare p: RomanceParams;
  declare ids: string[];
  declare clock: number;
  declare girls: Record<string, Courting>;

  /** @param ids  The girls, by character id. */
  constructor(ids: string[], params: RomanceParams = { ...DEFAULT_ROMANCE_PARAMS }) {
    this.p = params;
    this.ids = ids;
    this.clock = 0;
    this.girls = Object.fromEntries(ids.map((id) => [id, { visits: 0, locked: false, betrayed: false, pending: null, nextInvite: 0 }]));
  }

  /** The girl you're locked in with, if any. */
  get lockedGirl(): string | null {
    return this.ids.find((id) => this.girls[id].locked) ?? null;
  }

  /** Her open invitation, { kind: 'barn' | 'quad', until }, or null. */
  pendingFor(id: string): { kind: string, until: number } | null {
    return this.girls[id]?.pending ?? null;
  }

  /** The kind of invitation she would make next. */
  nextKind(id: string): 'quad' | 'barn' {
    return this.girls[id].visits >= this.p.visitsForQuad ? 'quad' : 'barn';
  }

  /**
   * ctx.girls: [{ id, score, favoured, free, distance, fallenOut, quadOk }]; ctx.youFree: on foot with nothing else going on.
   * Returns events: { type: 'lapsed', girl, kind }. Asking is an offer (offers, take).
   */
  update(dt: number, _ctx?: unknown): { type: 'lapsed', girl: string, kind: string }[] {
    this.clock += dt;
    const events: { type: 'lapsed', girl: string, kind: string }[] = [];
    for (const id of this.ids) {
      const g = this.girls[id];
      if (g.pending && this.clock >= g.pending.until) {
        events.push({ type: 'lapsed', girl: id, kind: g.pending.kind });
        g.nextInvite = this.clock + this.p.cooldown;
        g.pending = null;
      }
    }
    return events;
  }

  /**
   * Asking you round the back of the barn, or onto her favourite quad (the same `ctx` as update): [{ key: 'invite', girl, kind, weight }]
   * for the favoured girl who likes you enough, is free and near, with you on foot and free, nobody's invitation open, and her cooldown up.
   */
  offers(ctx: { youFree?: unknown, girls: RomanceGirl[] }): { key: 'invite', girl: string, kind: 'quad' | 'barn', weight: number }[] {
    if (this.clock < this.p.startAfter || !ctx.youFree || this.ids.some((id) => this.girls[id].pending) || this.lockedGirl) return [];
    const out: { key: 'invite', girl: string, kind: 'quad' | 'barn', weight: number }[] = [];
    for (const c of ctx.girls) {
      const g = this.girls[c.id];
      if (!g || g.locked || this.clock < g.nextInvite) continue;
      if (!c.free || c.fallenOut || !c.favoured || c.score < this.p.minScore || c.distance > this.p.nearRange) continue;
      const kind = this.nextKind(c.id);
      if (kind === 'quad' && !c.quadOk) continue;
      out.push({ key: 'invite', girl: c.id, kind, weight: this.p.weight });
    }
    return out;
  }

  /** She chose to ask: the invitation the game acts on, { type: 'invite', girl, kind } (null if one is open). */
  take(o: { girl: string, kind?: string }): { type: 'invite', girl: string, kind: string } | null {
    return this.invite(o.girl, o.kind);
  }

  /** She asks you now, whatever her score or the cooldown (the debug panel). Returns the invite event, or null if one is already open or she is locked in. */
  invite(id: string, kind: string = this.nextKind(id)): { type: 'invite', girl: string, kind: string } | null {
    const g = this.girls[id];
    if (!g || g.pending) return null;
    const extra = kind === 'quad' ? this.p.lapseQuadExtra : 0;
    g.pending = { kind, until: this.clock + this.p.lapseAfter + extra };
    return { type: 'invite', girl: id, kind };
  }

  /** You said yes: the invitation can't lapse in the middle of it. */
  accept(id: string): void {
    const g = this.girls[id];
    if (g?.pending) g.pending.until = Infinity;
  }

  /** You said not now. */
  decline(id: string): void {
    const g = this.girls[id];
    if (!g?.pending) return;
    g.pending = null;
    g.nextInvite = this.clock + this.p.declineCooldown;
  }

  /** The invitation couldn't happen (her quad was taken, say): try again fairly soon. */
  cancel(id: string): void {
    const g = this.girls[id];
    if (!g?.pending) return;
    g.pending = null;
    g.nextInvite = this.clock + 60;
  }

  /** The scene has played out. Returns { type: 'visit', visits } or { type: 'lockedIn' }. */
  complete(id: string): { type: 'lockedIn' } | { type: 'visit', visits: number } {
    const g = this.girls[id];
    const kind = g.pending?.kind;
    g.pending = null;
    g.nextInvite = this.clock + this.p.cooldown;
    if (kind === 'quad') {
      g.locked = true;
      return { type: 'lockedIn' };
    }
    g.visits += 1;
    return { type: 'visit', visits: g.visits };
  }

  /** You did something really bad to the girl you're locked in with. She's off you for a long time and it starts again from nothing. */
  betray(id: string): boolean {
    const g = this.girls[id];
    if (!g?.locked) return false;
    g.locked = false;
    g.visits = 0;
    g.pending = null;
    g.nextInvite = this.clock + this.p.betrayedCooldown;
    g.betrayed = true; // the farm remembers it into the next morning (farm/farmState.ts)
    return true;
  }
}

/**
 * The scene itself, as a timeline of fades. Fade to black, 'place' (the game puts you where it happens), fade in, a few
 * seconds of the scene ('moment': she says her line), fade out again, black, 'back' (she says hers as it fades in), done.
 * The quad's is longer. `fade` is the black overlay's opacity.
 */
export class Tryst {
  declare girl: string;
  declare kind: string;
  declare fade: number;
  declare done: boolean;
  declare segments: [string, number, number, number, string | null][];
  declare index: number;
  declare t: number;
  declare started: boolean;

  constructor(girl: string, kind: string, params: RomanceParams = { ...DEFAULT_ROMANCE_PARAMS }) {
    const p = params;
    const quad = kind === 'quad';
    this.girl = girl;
    this.kind = kind;
    this.fade = 0;
    this.done = false;
    // [name, seconds, fade from, fade to, event at the start]
    this.segments = [
      ['out', p.fadeOut, 0, 1, null],
      ['black0', 0.3, 1, 1, 'place'],
      ['in', p.fadeIn, 1, 0, null],
      ['hold', p.hold, 0, 0, 'moment'],
      ['dark', quad ? p.quadDarkOut : p.darkOut, 0, 1, null],
      ['black', quad ? p.quadBlack : p.black, 1, 1, null],
      ['back', quad ? p.quadFadeIn : p.fadeIn, 1, 0, 'back'],
    ];
    this.index = 0;
    this.t = 0;
    this.started = false;
  }

  /** Advances and returns the events that fired ('place', 'moment', 'back', 'done'). */
  update(dt: number): string[] {
    const events: string[] = [];
    if (this.done) return events;
    let left = dt;
    while (!this.done) {
      const [, length, from, to, event] = this.segments[this.index];
      if (!this.started) {
        this.started = true;
        if (event) events.push(event);
      }
      const step = Math.min(left, length - this.t);
      this.t += step;
      left -= step;
      this.fade = length > 0 ? from + (to - from) * (this.t / length) : to;
      if (this.t < length) break;
      this.index += 1;
      this.t = 0;
      this.started = false;
      if (this.index >= this.segments.length) {
        this.done = true;
        this.fade = 0;
        events.push('done');
      }
    }
    return events;
  }
}
