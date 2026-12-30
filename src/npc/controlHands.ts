// Her hands and feet on the controls (#193, was TODO 302): you see her turn the key, push the choke, yank the cord or kick the kickstart, tap a manual's
// gear lever with her toe and glance at the dash. Pure: each frame `ControlHands.update` reads what she is doing (her starting attempt,
// the gear the quad is in, how fast it goes) and says which control each of her hand, foot and eyes is on and how far through working
// it she is; `controlPose` says where that puts the limb, in the vehicle's own frame (+x its left, +y up, +z forward). The companion
// finds the named part on the model and reaches it (companionControlHands.js).

/** A control on the vehicle: see CONTROLS. */
export interface Control { limb: 'hand' | 'foot' | 'eyes', parts: string[], at: [number, number, number], move: string }

/** Where a limb working a control goes: see controlPose. */
export interface ControlPose { limb: string, reach: number, offset: number[], twist?: number, toe?: number }

/** A limb on a control: which, how far through (0 to 1), and which way. */
export interface OnControl { control: string, t: number, dir: string | null }

/** A move running on its own clock. */
interface TimedMove { control: string, left: number, seconds: number, dir: string | null }

/** Her starting attempt, as her hands read it (startingAttempt.js or the like). */
interface AttemptView { done?: boolean, phase?: string, pulling?: boolean, timer?: number, starter?: unknown }

/** What she is doing this frame: see update. */
interface ControlState { attempt?: AttemptView | null, events?: string[], gear?: number | null, speed?: number, driving?: boolean, choke?: number | null, kick?: boolean, kickSeconds?: number }

/**
 * Each control: the limb that works it, the model's parts it may be called (the first found wins), where it is on a quad that has
 * none of them (vehicle-local metres), and how it is worked.
 */
export const CONTROLS: Record<string, Control | undefined> = {
  key: { limb: 'hand', parts: ['ignitionKey', 'ignitionSwitch', 'dash'], at: [-0.08, 1.0, 0.42], move: 'twist' },
  starter: { limb: 'hand', parts: ['startButton', 'ignitionKey', 'ignitionSwitch', 'dash'], at: [-0.22, 1.0, 0.3], move: 'press' },
  choke: { limb: 'hand', parts: ['chokeLever', 'chokeKnob'], at: [0.2, 0.55, 0.3], move: 'push' },
  cord: { limb: 'hand', parts: ['recoilHandle', 'pullHandle', 'recoilStarter', 'recoilCover'], at: [-0.3, 0.5, 0.05], move: 'pull' },
  kick: { limb: 'foot', parts: ['kickFoot', 'kickRubber', 'kickStart'], at: [-0.3, 0.5, -0.05], move: 'stamp' },
  gearLever: { limb: 'foot', parts: ['gearLever'], at: [0.3, 0.36, 0.12], move: 'toe' },
  dash: { limb: 'eyes', parts: ['dash'], at: [0, 1.05, 0.45], move: 'glance' },
};

export const CONTROL_NAMES = Object.keys(CONTROLS);

/** Which hand works a part: the left for one on the vehicle's left (+x), the right for the rest (the key and the starter are on the right). */
export const handFor = (x: number): 'Left' | 'Right' => (x > 0.02 ? 'Left' : 'Right');

export const DEFAULT_CONTROL_HANDS_PARAMS = {
  keySeconds: 0.8, // her hand is on the key while she reaches to turn it on (the starting attempt's own reach)
  chokeSeconds: 0.7, // seconds her hand stays on the choke after she puts it on or eases it off
  toeSeconds: 0.5, // seconds her toe is at the gear lever for a change
  yankSeconds: 0.6, // seconds a yank on the cord takes, out and back, whether it catches or not
  dashAfterKey: 0.9, // seconds she looks at the dash as the key goes on (the lights coming up)
  dashEveryMin: 8, // seconds between glances at the dash while she drives...
  dashEveryMax: 20, // ...to this
  dashSeconds: 0.7, // how long each glance lasts
  dashMinSpeed: 2, // m/s: slower than this she isn't driving along, and doesn't glance at it
  dashWeight: 3, // how strongly the glance holds her eyes against the road ahead (her driving look is 2)
};

export const CONTROL_HANDS_PARAM_RANGES = {
  keySeconds: [0.2, 2, 0.1],
  chokeSeconds: [0.2, 2, 0.1],
  toeSeconds: [0.2, 1.5, 0.05],
  yankSeconds: [0.2, 1.5, 0.05],
  dashAfterKey: [0, 3, 0.1],
  dashEveryMin: [2, 60, 1],
  dashEveryMax: [2, 120, 1],
  dashSeconds: [0.2, 3, 0.1],
  dashMinSpeed: [0, 10, 0.5],
  dashWeight: [0.5, 6, 0.5],
};

/**
 * Where a limb working a control goes at `t` (0 to 1 through the move), in the vehicle's frame, from the part's own place `at`:
 * `reach` is how far it is on the part (0 at rest, 1 on it), `offset` how far from the part the hand or foot is (metres), and for a hand
 * `twist` (radians about the forearm, the key turning) and for the foot `toe` (radians, up under the lever or down on it).
 * `dir` is the cord's 'hold' or 'yank', the toe's 'up' or 'down'. `side` is the part's side (+1 the vehicle's left).
 */
export function controlPose(control: string, t: number, dir: string | null = null, side = 1): ControlPose | null {
  const c = CONTROLS[control];
  if (!c) return null;
  const tt = Math.max(0, Math.min(1, t));
  const ease = Math.min(1, tt / 0.25) * Math.min(1, (1 - tt) / 0.2 + 0.0001);
  const reach = Math.min(1, Math.max(0, ease));
  switch (c.move) {
    case 'twist':
      // Fingers to the key, then turned clockwise to ON, and held there until the next thing takes her hand.
      return { limb: c.limb, reach: Math.min(1, tt / 0.25), offset: [0, 0, -0.02], twist: -1.2 * Math.min(1, Math.max(0, (tt - 0.3) / 0.4)) };
    case 'press':
      return { limb: c.limb, reach: 1, offset: [0, 0.01, -0.01], twist: 0 };
    case 'push': {
      // Onto the knob and on along it, as she slides or pushes it.
      const along = Math.min(1, Math.max(0, (tt - 0.25) / 0.45));
      return { limb: c.limb, reach, offset: [0, 0, 0.04 * along - 0.02], twist: 0 };
    }
    case 'pull': {
      // Holding the handle, the cord drawn a little; then the yank, out and up away from the quad, and back to it.
      if (dir !== 'yank') return { limb: c.limb, reach: 1, offset: [side * 0.06, 0.03, 0], twist: 0 };
      const out = Math.sin(Math.PI * tt);
      return { limb: c.limb, reach: 1, offset: [side * (0.06 + 0.42 * out), 0.03 + 0.22 * out, -0.05 * out], twist: 0 };
    }
    case 'toe': {
      // Toe under the peg and lifted for a higher gear, on top of it and pressed for a lower one or first.
      const tap = Math.sin(Math.PI * tt);
      return dir === 'up'
        ? { limb: c.limb, reach, offset: [0, 0.02 + 0.03 * tap, -0.13], toe: 0.35 + 0.25 * tap }
        : { limb: c.limb, reach, offset: [0, 0.11 - 0.03 * tap, -0.13], toe: -0.15 - 0.2 * tap };
    }
    case 'stamp':
      // The ball of her foot on the pedal, her ankle behind it the way she faces (so not the vehicle's frame, as the rest are): it takes her foot down with it and brings it up again (quad.ts swings it).
      return { limb: c.limb, reach: 1, offset: [0, 0.085, -0.11], toe: dir === 'yank' ? -0.15 : 0 };
    case 'glance':
      return { limb: c.limb, reach: Math.sin(Math.PI * tt), offset: [0, 0, 0] };
  }
  return null;
}

/** Up for a higher gear, down for a lower one, into first from neutral, or reverse (a quad's left-foot shift: 1-N-2-3-4). */
export function toeWay(from: number, to: number): 'up' | 'down' {
  if (to > from && !(from === 0 && to === 1) && to > 0) return 'up';
  return 'down';
}

export class ControlHands {
  declare p: typeof DEFAULT_CONTROL_HANDS_PARAMS;
  declare random: () => number;
  declare hand: OnControl | null;
  declare foot: OnControl | null;
  declare eyes: OnControl | null;
  declare held: unknown;
  declare attempt: AttemptView | null;
  declare gear: number | null;
  declare dashIn: number;
  declare timed: Record<string, TimedMove> | undefined;
  declare lastChoke: number | null | undefined;
  declare lastPhase: string | null | undefined;
  declare wasPulling: boolean | undefined;

  constructor(params = DEFAULT_CONTROL_HANDS_PARAMS, random: () => number) {
    this.p = params;
    this.random = random;
    this.hand = null; // { control, t, dir }
    this.foot = null;
    this.eyes = null;
    this.held = null; // a move that runs its own time: { limb, control, left, seconds, dir }
    this.attempt = null;
    this.gear = null;
    this.dashIn = this.nextDash();
  }

  nextDash(): number {
    const { dashEveryMin: a, dashEveryMax: b } = this.p;
    return a + this.random() * Math.max(0, b - a);
  }

  /** Starts a move that runs for `seconds` on its own (the choke, the toe, a glance). */
  hold(limb: string, control: string, seconds: number, dir: string | null = null): void {
    (this.timed ??= {})[limb] = { control, left: seconds, seconds, dir };
  }

  /**
   * One frame. `s`: `attempt` (her StartingAttempt or the like, or null), `events` (what it did this frame), `gear` (the manual's gear, or
   * null for none she works with her foot), `speed` (m/s), `driving` (she has the bars and it is going), `kick` (its pull is a
   * kickstart, so it is her foot that works it, not her hand), `kickSeconds` (how long the pedal's swing takes). Returns this.
   */
  update(dt: number, s: ControlState = {}): this {
    const p = this.p;
    const a = s.attempt && !s.attempt.done ? s.attempt : null;
    if (a !== this.attempt) this.attempt = a;
    for (const e of s.events ?? []) {
      if (e === 'chokeOn') this.hold('hand', 'choke', p.chokeSeconds);
    }
    // Easing the choke off as it warms: a hand to it each time it moves.
    if (a && a.phase === 'tending' && this.lastChoke != null && s.choke != null && s.choke < this.lastChoke) this.hold('hand', 'choke', p.chokeSeconds);
    this.lastChoke = s.choke ?? null;
    // The key going on: the lights come up, and she looks.
    if (a && this.lastPhase === 'reach' && a.phase !== 'reach') this.hold('eyes', 'dash', p.dashAfterKey);
    this.lastPhase = a?.phase ?? null;

    // A change of gear on a manual she sits astride: her toe to the lever.
    if (s.gear == null) this.gear = null;
    else {
      if (this.gear != null && s.gear !== this.gear) this.hold('foot', 'gearLever', p.toeSeconds, toeWay(this.gear, s.gear));
      this.gear = s.gear;
    }

    // Glancing at the dash now and then as she drives along.
    if (s.driving && (s.speed ?? 0) >= p.dashMinSpeed) {
      if ((this.dashIn -= dt) <= 0) {
        this.hold('eyes', 'dash', p.dashSeconds);
        this.dashIn = this.nextDash();
      }
    }

    // The timed moves run down.
    const timed: Record<string, OnControl | undefined> = {};
    const running = this.timed ?? {};
    for (const [limb, m] of Object.entries(running)) {
      m.left -= dt;
      if (m.left > 0) timed[limb] = { control: m.control, t: 1 - m.left / m.seconds, dir: m.dir };
      else delete running[limb];
    }

    // Her hand: what the starting attempt has it on now. A yank is let go of at once, so it runs on its own clock, caught or not.
    const pulling = !!(a && a.phase === 'pull' && a.pulling);
    const [limb, pull] = s.kick ? ['foot', 'kick'] : ['hand', 'cord'];
    if (this.wasPulling && !pulling) {
      this.hold(limb, pull, (s.kick && s.kickSeconds) || p.yankSeconds, 'yank'); // her foot stays on a pedal down and back up
      timed[limb] = { control: pull, t: 0, dir: 'yank' };
    }
    this.wasPulling = pulling;
    const pullPhase = !!(a && a.phase === 'pull');
    const holding: OnControl = { control: pull, t: 0, dir: 'hold' }; // on the handle or the pedal, and still on it between goes
    let hand: OnControl | null | undefined = null;
    if (pulling && !s.kick) hand = holding;
    else if (timed.hand?.dir === 'yank') hand = timed.hand;
    else if (a?.phase === 'reach') hand = { control: 'key', t: Math.max(0, Math.min(1, 1 - (a.timer ?? 0) / p.keySeconds)), dir: null };
    else if (pullPhase && !s.kick) hand = holding;
    else if (a?.starter) hand = { control: 'starter', t: 0.5, dir: null };
    this.hand = timed.hand && (!hand || hand.control === 'starter') ? timed.hand : hand ?? timed.hand ?? null;
    this.foot = timed.foot ?? (pullPhase && s.kick ? holding : null);
    this.eyes = timed.eyes ?? null;
    return this;
  }

  /** In words, for the panel and the console. */
  describe(): string {
    const say: Record<string, string | undefined> = { key: 'turning the key', starter: 'on the starter', choke: 'on the choke', cord: 'pulling the cord', kick: 'her foot on the kickstart', gearLever: 'her toe on the gear lever', dash: 'glancing at the dash' };
    const parts = [this.hand, this.foot, this.eyes].filter((m): m is OnControl => Boolean(m)).map((m) => say[m.control] + (m.dir === 'yank' ? (m.control === 'kick' ? ' (the kick)' : ' (the yank)') : m.dir === 'up' ? ' (up a gear)' : m.dir === 'down' && m.control === 'gearLever' ? ' (down a gear)' : ''));
    return parts.length ? parts.join(', ') : 'nothing';
  }
}
