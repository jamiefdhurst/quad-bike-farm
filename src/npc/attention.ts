// What she looks at. Each frame she is handed what is around her (people and moving vehicles), what she is busy with (her focus),
// where she is about to go (her intent) and anything that has just happened near her (notices: an engine catching, a backfire, a
// horn). This scores each by how much it would catch a real person's eye and picks one to look at: she holds it a moment rather than
// flicking about, tires of a thing she has looked at for a while and comes back to it later (which is what makes her glance at you
// now and then), and something startling turns her head at once. Pure: no Three.js. companion.js turns the pick into a head turn.
//
// The pattern for anything new the girls do (.claude/rules/girls-minds.md): something that happens in the world calls
// game.notice(kind, ...) with a kind from NOTICE_KINDS; a state says what she looks at while in it (its `look`); a sub-activity
// inside a state calls companion.attend(...); walking to somewhere looks there first on its own.

/**
 * What can happen near her. seconds: how long it stays worth looking at; range: metres within which she notices it at all; heard:
 * noticed by ear from any direction (otherwise she has to be more or less facing it); interest: the girl's param that scales it
 * (how much she cares about that sort of thing), if any. How much each catches the eye is DEFAULT_NOTICE_PARAMS[kind].
 */
import type { CompanionParams } from './companionParams.ts';

/** A kind of thing that happens near her: see NOTICE_KINDS. */
export interface NoticeKind { seconds: number, range: number, heard: boolean, interest?: 'attentionEngines' | 'attentionVehicles' }

export const NOTICE_KINDS: Record<string, NoticeKind | undefined> = {
  engineStart: { seconds: 2.5, range: 45, heard: true, interest: 'attentionEngines' }, // an engine catching
  stall: { seconds: 2, range: 40, heard: true, interest: 'attentionEngines' }, // an engine dying (or seizing)
  backfire: { seconds: 2.5, range: 80, heard: true, interest: 'attentionEngines' },
  pop: { seconds: 1.2, range: 30, heard: true, interest: 'attentionEngines' }, // a pop on the overrun
  spitBack: { seconds: 2, range: 35, heard: true, interest: 'attentionEngines' }, // a cold engine spitting back through the carb
  boilOver: { seconds: 4, range: 40, heard: false, interest: 'attentionEngines' }, // steam off a radiator
  rev: { seconds: 1.2, range: 40, heard: true, interest: 'attentionEngines' }, // a stood engine blipped
  horn: { seconds: 2, range: 90, heard: true },
  tipped: { seconds: 4, range: 60, heard: true, interest: 'attentionVehicles' }, // a vehicle going over
  lurch: { seconds: 1.5, range: 15, heard: false, interest: 'attentionVehicles' }, // a vehicle leaping forward from a standstill (a clutch dropped, a kangaroo hop)
  jump: { seconds: 3, range: 50, heard: false, interest: 'attentionVehicles' }, // a vehicle landing after real air
  traffic: { seconds: 4, range: 70, heard: true }, // something going by on the lane, or a visitor coming in at the gate
  kids: { seconds: 4, range: 70, heard: true }, // the neighbours' kids riding by on the lane, or stopped at the gate to watch
  pheasant: { seconds: 2.5, range: 40, heard: true }, // one bursting out of the hedge in a clatter of wings
  fox: { seconds: 3, range: 120, heard: true }, // a vixen screaming from a hedge in the night (#1248)
  zap: { seconds: 2.5, range: 50, heard: true }, // someone catching the electric fence
  photo: { seconds: 3, range: 20, heard: false }, // you raising the camera: she looks at you
  creep: { seconds: 2.5, range: 20, heard: true }, // you caught creeping up on them (npc/gossip.js): she turns round to look at you
  thunder: { seconds: 3, range: 400, heard: true }, // a clap of thunder (placed where you are, since it comes from the whole sky; strength is how near the strike was)
  spray: { seconds: 3, range: 25, heard: false }, // the sprayer's mist drifting (she turns her face away if close)
  bang: { seconds: 2.5, range: 80, heard: true }, // anything else loud and sudden (and the debug panel's test noise)
  part: { seconds: 4, range: 6, heard: false }, // a part you have taken off held up to look at (workshop/heldPart.ts, whose PART_SEEN is this range): she leans in to see it
};

/** How much each kind catches the eye (the "What catches the eye" tuning, shared by both girls), and how revs are noticed. */
export const DEFAULT_NOTICE_PARAMS = {
  engineStart: 0.9,
  stall: 0.8,
  backfire: 1.8,
  pop: 0.45,
  spitBack: 1.2,
  boilOver: 1.3,
  rev: 0.7,
  horn: 1.4,
  tipped: 1.8,
  lurch: 1.3,
  jump: 1.2,
  traffic: 0.9,
  kids: 1.1,
  photo: 1.5,
  creep: 1.7,
  pheasant: 1.6,
  fox: 1.7,
  zap: 1.7,
  thunder: 0.9,
  spray: 0.8,
  bang: 1.8,
  part: 1.5,
  revThrottle: 0.2, // how far the throttle has to be opened for climbing revs to count as a vehicle being revved (an idle never does)
  revAbove: 0.2, // and how far up the rev range above its idle (0 idle, 1 flat out) the revs have to get
  revBaseSeconds: 1.5, // seconds the idle it's measured from takes to follow the revs with the throttle shut (a choke's fast idle)
  revEvery: 1.2, // seconds between rev notices from one vehicle
  revMaxSpeed: 0.5, // m/s: moving faster than this during it, it was pulling away, not being revved
  lurchAccel: 3.5, // m/s per second of sudden speeding up, from slow, that counts as a lurch
  lurchMaxSpeed: 4, // m/s: only from slower than this
  lurchEvery: 1, // seconds between lurch notices from one vehicle
  jumpMinAir: 0.35, // seconds in the air for a landing to count as a jump
  hearRain: 0.5, // how much of what she can hear a full downpour takes away (0 none, 1 all)
  hearBarn: 0.35, // and being inside the barn, for sounds from outside it
  hearEngine: 0.6, // and a running engine right beside her, fading to nothing at hearEngineRange
  hearEngineRange: 12, // metres within which a running engine drowns things out
  hearFloor: 0.25, // the least of her hearing left, however loud it is: a bang still carries a little
};

export const NOTICE_PARAM_RANGES = {
  ...Object.fromEntries(Object.keys(NOTICE_KINDS).map((k) => [k, [0, 4, 0.05]])),
  revThrottle: [0.02, 1, 0.01],
  revAbove: [0.02, 1, 0.01],
  revBaseSeconds: [0.1, 10, 0.1],
  revEvery: [0.1, 5, 0.1],
  revMaxSpeed: [0, 5, 0.1],
  lurchAccel: [0.5, 15, 0.5],
  lurchMaxSpeed: [0.5, 10, 0.5],
  lurchEvery: [0.1, 5, 0.1],
  jumpMinAir: [0.05, 2, 0.05],
  hearRain: [0, 1, 0.05],
  hearBarn: [0, 1, 0.05],
  hearEngine: [0, 1, 0.05],
  hearEngineRange: [2, 40, 1],
  hearFloor: [0.05, 1, 0.05],
};

const TAU = Math.PI * 2;

/** A kind she holds a notice of: only known kinds are ever held (`notice` drops the rest). */
function kindOf(kind: string): NoticeKind {
  const k = NOTICE_KINDS[kind];
  if (!k) throw new TypeError(`attention: no notice kind ${kind}`);
  return k;
}

/** Her params attention reads (companionParams.ts). */
export type AttentionParams = Pick<CompanionParams, 'attentionFov' | 'attentionBehind' | 'attentionStartle' | 'attentionTalking' | 'attentionYou'
  | 'attentionFavour' | 'attentionFriend' | 'attentionSpeaker' | 'attentionRange' | 'attentionVehicleSpeed' | 'attentionVehicles' | 'attentionFocus'
  | 'attentionIntent' | 'attentionIdle' | 'attentionEngines' | 'attentionGazeSpread' | 'attentionHabit' | 'attentionMin' | 'attentionDwell'
  | 'attentionSwitch' | 'attentionRecover' | 'attentionBodyAfter' | 'attentionBodyYaw'>;

/** A point in the world. */
export interface At { x: number, y: number, z: number }

/** Something that happened near her, as she holds it. */
export interface Notice extends At { kind: string, key: string, strength: number, age: number }

/** Something happening, as the game hands it to her. */
export interface NoticeIn extends At { kind: string, key?: string, strength?: number }

/** What she could look at this frame: see `candidates`. */
export interface AttentionView {
  self: At,
  facing: number,
  people?: (At & { key: string, speaking?: boolean, talkingToMe?: boolean, warmth?: number })[],
  vehicles?: (At & { key: string, speed: number })[],
  focus?: (At & { weight?: number, steady?: boolean }) | null,
  intent?: At | null,
  noGaze?: boolean,
  hearing?: number,
}

/** One thing she could look at, scored. */
export interface Candidate extends At { key: string, kind: string, score: number, startling: boolean, habituates: boolean }

/** What she's looking at. */
export interface Looking extends At { key: string, kind: string, score: number, held: number, turnTo: number | null }

/** The turn (radians, -pi..pi) from heading `from` to heading `to`. */
export function turnBetween(from: number, to: number): number {
  return ((((to - from + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
}

/** The heading (as her root's rotation.y: 0 faces +z) from (x, z) to (tx, tz). */
export function headingTo(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tx - x, tz - z);
}

/** 1 close by, falling to 0.3 at `range`, 0 beyond. */
function reach(d: number, range: number) {
  return d > range ? 0 : 1 - 0.7 * (d / range);
}

/** How well she sees something `off` radians from where she faces: fully within the fov, down to `behind` straight behind her. */
function sight(off: number, p: Pick<AttentionParams, 'attentionFov' | 'attentionBehind'>) {
  const a = Math.abs(off);
  if (a <= p.attentionFov) return 1;
  return 1 - (1 - p.attentionBehind) * Math.min(1, (a - p.attentionFov) / (Math.PI - p.attentionFov));
}

/**
 * How much of her hearing is left, `hearFloor`..1, for the range of things she only hears. `env`: rain (0..1), indoors (she is in the
 * barn), engines: distances in metres to running engines. Each dulls it on its own; together they multiply.
 */
export function hearingFactor(
  env: { rain?: number, indoors?: boolean, engines?: number[] },
  noticeParams: typeof DEFAULT_NOTICE_PARAMS = DEFAULT_NOTICE_PARAMS,
): number {
  const n = noticeParams;
  let k = 1 - n.hearRain * Math.max(0, Math.min(1, env.rain ?? 0));
  if (env.indoors) k *= 1 - n.hearBarn;
  const nearest = Math.min(Infinity, ...(env.engines ?? []));
  if (nearest < n.hearEngineRange) k *= 1 - n.hearEngine * (1 - nearest / n.hearEngineRange);
  return Math.max(n.hearFloor, k);
}

/**
 * Everything she could look at this frame, scored. `view` (all positions as { x, y, z }):
 *   self: where her eyes are; facing: her heading
 *   people: [{ key, x, y, z, speaking, talkingToMe, warmth }] (you are key 'you'; warmth 0..1, how she feels about you)
 *   vehicles: [{ key, x, y, z, speed }] moving ones, not counting the one she's on
 *   focus: { x, y, z, weight, steady } what she's busy with, or null; steady: a look of its own she doesn't tire of (looking back
 *     over her shoulder in reverse, #194), not the habit she has built up watching where she drives
 *   intent: { x, y, z } where she's about to go, or null; noGaze: true to leave out looking about (her head is busy)
 *   hearing: 0..1 (hearingFactor), how much of the range of heard sounds she has; 1 if left out
 * `notices` are the live ones, with their ages; `about` a point out in front of her to gaze at when nothing else is worth it (null for
 * none). Returns [{ key, kind, x, y, z, score, startling, habituates }].
 */
export function candidates(
  view: AttentionView,
  notices: Notice[],
  p: AttentionParams,
  noticeParams: typeof DEFAULT_NOTICE_PARAMS = DEFAULT_NOTICE_PARAMS,
  about: At | null = null,
): Candidate[] {
  const out: Candidate[] = [];
  const salienceOf: Record<string, number | undefined> = noticeParams;
  const { self } = view;
  const offOf = (c: At) => turnBetween(view.facing, headingTo(self.x, self.z, c.x, c.z));
  const dist = (c: At) => Math.hypot(c.x - self.x, c.z - self.z);
  for (const n of notices) {
    const kind = NOTICE_KINDS[n.kind];
    if (!kind) continue;
    const d = dist(n);
    const fresh = Math.max(0, 1 - (n.age / kind.seconds) ** 2);
    const seen = kind.heard ? 1 : sight(offOf(n), p);
    const interest = kind.interest ? p[kind.interest] : 1;
    const salience = salienceOf[n.kind] ?? 1;
    const score = salience * (n.strength ?? 1) * fresh * reach(d, kind.heard ? kind.range * (view.hearing ?? 1) : kind.range) * seen * interest;
    if (score > 0) out.push({ key: n.key, kind: n.kind, x: n.x, y: n.y, z: n.z, score, startling: salience * (n.strength ?? 1) >= p.attentionStartle && n.age < 0.5, habituates: false });
  }
  for (const who of view.people ?? []) {
    const you = who.key === 'you';
    const d = dist(who);
    if (who.talkingToMe) {
      out.push({ key: who.key, kind: 'talking', x: who.x, y: who.y, z: who.z, score: p.attentionTalking, startling: false, habituates: false });
      continue;
    }
    let base = you ? p.attentionYou * (1 + p.attentionFavour * (who.warmth ?? 0)) : p.attentionFriend;
    // Someone talking is heard from any direction; otherwise she has to see them.
    const seen = who.speaking ? Math.max(0.7, sight(offOf(who), p)) : sight(offOf(who), p);
    if (who.speaking) base += p.attentionSpeaker;
    const score = base * reach(d, p.attentionRange) * seen;
    if (score > 0) out.push({ key: who.key, kind: who.speaking ? 'speaking' : you ? 'you' : 'friend', x: who.x, y: who.y, z: who.z, score, startling: false, habituates: !who.speaking });
  }
  for (const v of view.vehicles ?? []) {
    const moving = Math.min(1, v.speed / p.attentionVehicleSpeed);
    if (moving <= 0.05) continue;
    const score = p.attentionVehicles * moving * reach(dist(v), p.attentionRange) * sight(offOf(v), p);
    if (score > 0) out.push({ key: `vehicle:${v.key}`, kind: 'vehicle', x: v.x, y: v.y, z: v.z, score, startling: false, habituates: true });
  }
  if (view.focus) {
    const f = view.focus;
    out.push({ key: f.steady ? 'focus:steady' : 'focus', kind: 'focus', x: f.x, y: f.y, z: f.z, score: p.attentionFocus * (f.weight ?? 1), startling: false, habituates: !f.steady });
  }
  if (view.intent) {
    const t = view.intent;
    out.push({ key: 'intent', kind: 'intent', x: t.x, y: t.y, z: t.z, score: p.attentionIntent, startling: false, habituates: false });
  }
  if (about) out.push({ key: 'about', kind: 'about', x: about.x, y: about.y, z: about.z, score: p.attentionIdle, startling: false, habituates: true });
  // Nothing without a place to look at: one picked with a missing height turned her head by NaN, and her look eased toward it stayed NaN.
  return out.filter((c) => Number.isFinite(c.x + c.y + c.z));
}

export class Attention {
  declare p: AttentionParams;
  declare noticeParams: typeof DEFAULT_NOTICE_PARAMS;
  declare random: () => number;
  declare about: At | null;
  declare notices: Notice[];
  declare habit: Map<string, number>;
  declare current: Looking | null;

  /** `p` is her params (the attention* keys, companionParams.ts); `noticeParams` how much each kind catches the eye. */
  constructor(p: AttentionParams, noticeParams: typeof DEFAULT_NOTICE_PARAMS = DEFAULT_NOTICE_PARAMS, random: () => number = Math.random) {
    this.p = p;
    this.noticeParams = noticeParams;
    this.random = random;
    this.about = null; // the point she gazes at when nothing else is worth it, picked afresh each time she goes back to gazing
    this.notices = []; // [{ kind, key, x, y, z, strength, age }]
    this.habit = new Map(); // key -> seconds she has looked at it lately (fading while she looks elsewhere)
    this.current = null; // what she's looking at: { key, kind, x, y, z, score, held, turnTo }
  }

  /**
   * Something happened: { kind (a NOTICE_KINDS key), key (what made it, so a second one from the same thing refreshes the first),
   * x, y, z, strength (1 usual) }. Unknown kinds are ignored (a test checks every kind the game uses is known).
   */
  notice(n: NoticeIn): void {
    if (!NOTICE_KINDS[n.kind]) return;
    const key = `${n.kind}:${n.key ?? ''}`;
    const old = this.notices.find((o) => o.key === key);
    if (old) Object.assign(old, { x: n.x, y: n.y, z: n.z, strength: Math.max(n.strength ?? 1, old.age < 0.5 ? old.strength : 0), age: 0 });
    else this.notices.push({ kind: n.kind, key, x: n.x, y: n.y, z: n.z, strength: n.strength ?? 1, age: 0 });
  }

  /** One frame: picks what she looks at (see `candidates` for `view`). Returns `current` (null: nothing in particular). */
  update(dt: number, view: AttentionView): Looking | null {
    const p = this.p;
    for (const n of this.notices) n.age += dt;
    this.notices = this.notices.filter((n) => n.age < kindOf(n.kind).seconds);
    // Somewhere out in front to gaze at, new each time she comes back to it.
    if (this.current?.key !== 'about') {
      const h = view.facing + (this.random() * 2 - 1) * p.attentionGazeSpread;
      this.about = { x: view.self.x + Math.sin(h) * 15, y: view.self.y - 0.4, z: view.self.z + Math.cos(h) * 15 };
    }
    const all = candidates(view, this.notices, p, this.noticeParams, view.noGaze ? null : this.about);
    for (const c of all) if (c.habituates) c.score /= 1 + (this.habit.get(c.key) ?? 0) / p.attentionHabit;

    let best: Candidate | null = null;
    for (const c of all) if (c.score >= p.attentionMin && (!best || c.score > best.score)) best = c;
    const current = this.current;
    const cur = current && all.find((c) => c.key === current.key && c.score >= p.attentionMin);
    let next = best;
    if (current && cur && best && best.key !== cur.key) {
      // Hold what she's looking at for a moment, and only switch for something clearly better, unless it made her jump.
      const settled = current.held >= p.attentionDwell;
      if (!best.startling && (!settled || best.score < cur.score * (1 + p.attentionSwitch))) next = cur;
    }
    const held = next && current && next.key === current.key ? current.held + dt : 0;

    // Tiring of what she's looking at; getting her interest back in everything else.
    const fade = Math.exp(-dt / p.attentionRecover);
    for (const [k, v] of this.habit) {
      const nv = k === next?.key ? v : v * fade;
      if (nv < 0.01) this.habit.delete(k);
      else this.habit.set(k, nv);
    }
    if (next) this.habit.set(next.key, (this.habit.get(next.key) ?? 0) + dt);

    if (!next) return (this.current = null);
    const heading = headingTo(view.self.x, view.self.z, next.x, next.z);
    const off = turnBetween(view.facing, heading);
    // Held a while and too far round to look at over her shoulder: she turns to face it (where she's free to).
    const turnTo = held >= p.attentionBodyAfter && Math.abs(off) > p.attentionBodyYaw && !['focus', 'intent', 'about'].includes(next.kind) ? heading : null;
    this.current = { key: next.key, kind: next.kind, x: next.x, y: next.y, z: next.z, score: next.score, held, turnTo };
    return this.current;
  }

  /** What she's looking at, for the debug panel and the console. */
  describe(): string {
    const c = this.current;
    if (!c) return 'nothing in particular';
    const what = c.kind === 'vehicle' ? `a moving ${c.key.slice(8)}` : c.kind === 'talking' ? 'you, talking to her' : c.kind === 'speaking' ? `${c.key}, talking` : c.kind === 'you' ? 'you' : c.kind === 'friend' ? c.key : c.kind === 'focus' ? 'what she is doing' : c.kind === 'intent' ? 'where she is going' : c.kind === 'about' ? 'looking about' : `a ${c.kind} (${c.key.split(':')[1] || 'somewhere'})`;
    return `${what}, ${c.held.toFixed(1)} s${c.turnTo !== null ? ', turning to it' : ''}`;
  }
}
