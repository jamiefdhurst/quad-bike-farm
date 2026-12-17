// The ground in her walk (#190, was TODO 299). How a girl on foot walks changes with what is under her and the air round her: arms out
// for balance and shorter, slower steps on rough or slippery ground, her head down watching her feet; picking her way round a puddle
// rather than through it; hunched into a strong wind, leaning into it when it comes across her and slowed walking into it; and now and
// then, on frost or wet grass, a step that slips, which she catches with her arms flung out or doesn't, and goes down. Pure: what is
// underfoot comes from the footsteps' surface sampler (audio/rideEvents.ts) and the weather, and companionGait.js poses it.

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const DEFAULT_GAIT_PARAMS = {
  roughStone: 1, // how rough stony ground and rubble feel underfoot, 0 to 1
  roughMud: 0.8, // mud, and the churned ground round a puddle
  roughDirt: 0.25, // a worn track
  roughGrade: 0.4, // a slope this steep (rise over run) feels as rough as rubble
  slipFrostHard: 1, // how slippery a full frost makes tarmac, concrete and stone
  slipFrostSoft: 0.45, // and grass, dirt and mud
  slipWetGrass: 0.3, // how slippery soaked grass is
  slipWetMud: 0.45, // and soaked mud
  armsOut: 0.5, // radians each arm is held out from her side on the roughest or slipperiest ground
  stepsShort: 0.35, // how much shorter her steps are there (her legs go that much quicker for the speed)
  slowest: 0.55, // her pace there, times her usual
  headDown: 0.22, // radians her head drops to watch her feet there, or picking round a puddle
  windFrom: 1.5, // the wind's strength (times an ordinary day's) where she starts to hunch into it
  windFull: 3, // and where she is hunched right over
  hunch: 0.3, // radians she bends forward in a full wind (most walking into it)
  windLean: 0.12, // radians she leans sideways into a full wind across her
  windSlow: 0.7, // her pace walking straight into a full wind, times her usual
  puddleLook: 4, // metres ahead she sees a puddle in her way
  puddleClear: 0.45, // metres she keeps from the water's edge going round one
  ease: 3, // how quickly her walk changes to the ground, per second
  stride: 0.7, // metres between her footfalls (a slip comes on a step)
  slipChance: 0.05, // the chance a step slips on the slipperiest ground, going as how slippery squared
  slipJog: 2, // times that when she's jogging
  slipCalm: 8, // steps after a slip before another can come: she's taking care
  catchSeconds: 0.9, // a slip she catches: arms flung out, her weight back, slowed nearly to a stop
  downSeconds: 0.45, // one she doesn't: going down onto her side
  lieSeconds: 1.6, // a moment on the ground
  upSeconds: 1, // and getting up
};

export const GAIT_PARAM_RANGES = {
  roughStone: [0, 1, 0.05],
  roughMud: [0, 1, 0.05],
  roughDirt: [0, 1, 0.05],
  roughGrade: [0.05, 1, 0.05],
  slipFrostHard: [0, 1, 0.05],
  slipFrostSoft: [0, 1, 0.05],
  slipWetGrass: [0, 1, 0.05],
  slipWetMud: [0, 1, 0.05],
  armsOut: [0, 1.2, 0.05],
  stepsShort: [0, 1, 0.05],
  slowest: [0.2, 1, 0.05],
  headDown: [0, 0.6, 0.02],
  windFrom: [0, 4, 0.1],
  windFull: [0.5, 6, 0.1],
  hunch: [0, 0.7, 0.02],
  windLean: [0, 0.4, 0.01],
  windSlow: [0.3, 1, 0.05],
  puddleLook: [0, 10, 0.5],
  puddleClear: [0, 1.5, 0.05],
  ease: [0.5, 10, 0.5],
  stride: [0.3, 1.5, 0.05],
  slipChance: [0, 0.5, 0.005],
  slipJog: [1, 5, 0.25],
  slipCalm: [0, 40, 1],
  catchSeconds: [0.3, 2, 0.05],
  downSeconds: [0.2, 1.5, 0.05],
  lieSeconds: [0, 6, 0.1],
  upSeconds: [0.3, 3, 0.05],
};

/**
 * How rough and how slippery the ground under her is, each 0 to 1. `shares` is the surface sampler's (grass, dirt, mud, water, tarmac,
 * concrete, stone, straw, adding to 1); `grade` the slope she's walking (rise over run); `wet` and `frost` the weather's, 0 to 1;
 * `covered` true under a roof, where neither reaches the floor.
 */
type GaitParams = typeof DEFAULT_GAIT_PARAMS;

/** How rough and how slippery the ground under her is, each 0 to 1. */
export interface GroundFeel { rough: number, slippery: number }

/** The wind on her: how strong past an ordinary day's, and how much in her face and from her left. */
export interface WindOn { strong: number, into: number, from: number }

/** Her walk: arms out, hunch, lean, head down, pace and steps (see gaitTargets). */
export interface Walk { arms: number, hunch: number, lean: number, head: number, pace: number, steps: number }

/** Her walk's parts, in the order `now` has them (the constructor's). */
const WALK_KEYS = ['arms', 'hunch', 'lean', 'head', 'pace', 'steps'] as const;

/** A slip under way: caught or not, how long into it, and which side. */
export interface Slip { caught: boolean, t: number, side: number }

export function groundFeel(
  shares: Record<string, number | undefined> = {},
  { grade = 0, wet = 0, frost = 0, covered = false }: { grade?: number, wet?: number, frost?: number, covered?: boolean } = {},
  p: GaitParams = DEFAULT_GAIT_PARAMS,
): GroundFeel {
  const s = (k: string) => shares[k] ?? 0;
  const muddy = s('mud') + s('water');
  const rough = clamp01(s('stone') * p.roughStone + muddy * p.roughMud + s('dirt') * p.roughDirt + Math.abs(grade) / p.roughGrade);
  if (covered) return { rough, slippery: 0 };
  const hard = s('tarmac') + s('concrete') + s('stone');
  const soft = s('grass') + s('dirt') + muddy;
  const iced = frost * (hard * p.slipFrostHard + soft * p.slipFrostSoft);
  const soaked = wet * (s('grass') * p.slipWetGrass + muddy * p.slipWetMud);
  return { rough, slippery: clamp01(Math.max(iced, soaked)) };
}

/**
 * The wind on her as she walks along `heading` (radians from +z towards +x). `wind` is { x, z, strength }: its velocity on the ground
 * and its strength times an ordinary day's (world/wind.ts). Returns `strong` 0 to 1 (how far past an ordinary wind it is), `into` -1 to 1
 * (1 straight in her face, -1 at her back) and `from` -1 to 1 (1 from her left, -1 from her right).
 */
export function windOn(heading: number, wind: { x: number, z: number, strength: number } | null | undefined, p: GaitParams = DEFAULT_GAIT_PARAMS): WindOn {
  const strong = smoothstep(p.windFrom, p.windFull, wind?.strength ?? 0);
  const speed = Math.hypot(wind?.x ?? 0, wind?.z ?? 0);
  if (!wind || strong <= 0 || speed < 1e-6) return { strong, into: 0, from: 0 }; // no wind is no strength: the same return
  const wx = wind.x / speed;
  const wz = wind.z / speed;
  // Her front is (sin h, cos h) and her left (cos h, -sin h): air blowing towards her back is in her face, towards her right is from her left.
  const into = -(Math.sin(heading) * wx + Math.cos(heading) * wz);
  const from = -(Math.cos(heading) * wx - Math.sin(heading) * wz);
  return { strong, into, from };
}

/**
 * What her walk wants to be: `arms` out from her sides, `hunch` forward, `lean` to her left (negative to her right), `head` down, her
 * `pace` (times her usual speed) and `steps` (how much quicker her legs go for that speed, shorter steps). `feel` from groundFeel,
 * `wind` from windOn, `picking` 0 to 1 how close a puddle is that she's going round.
 */
export function gaitTargets(feel: GroundFeel | null | undefined, wind: WindOn | null | undefined, picking = 0, p: GaitParams = DEFAULT_GAIT_PARAMS): Walk {
  const care = Math.max(feel?.rough ?? 0, feel?.slippery ?? 0);
  const strong = wind?.strong ?? 0;
  const into = Math.max(0, wind?.into ?? 0);
  return {
    arms: p.armsOut * care,
    hunch: p.hunch * strong * (0.4 + 0.6 * into),
    lean: p.windLean * strong * (wind?.from ?? 0),
    head: p.headDown * Math.max(care, picking),
    pace: (1 - care * (1 - p.slowest)) * (1 - strong * into * (1 - p.windSlow)) * (1 - 0.15 * picking),
    steps: 1 + care * p.stepsShort + 0.15 * picking,
  };
}

/**
 * Going round a puddle in her way: from `pos` heading along `heading` towards `target`, the turn (radians, added to her heading) that
 * takes her `puddleClear` past the water's edge of the nearest puddle ahead within `puddleLook`, and `picking` 0 to 1 how close it is.
 * `puddles` are { x, z, r? }, `r` the water's radius where it has its own, `water` otherwise. A puddle she's walking to, or one off her line, makes no turn. `side` (+1 her
 * left, -1 her right) breaks a tie when it's dead ahead.
 */
export function puddleDodge(
  pos: { x: number, z: number },
  heading: number,
  target: { x: number, z: number },
  puddles: { x: number, z: number, r?: number }[] | null | undefined,
  water: number,
  p: GaitParams = DEFAULT_GAIT_PARAMS,
  side = 1,
): { turn: number, picking: number } {
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  const toTarget = Math.hypot(target.x - pos.x, target.z - pos.z);
  let best: { along: number, left: number, need: number } | null = null;
  for (const q of puddles ?? []) {
    const need = (q.r ?? water) + p.puddleClear;
    const dx = q.x - pos.x;
    const dz = q.z - pos.z;
    const along = dx * fx + dz * fz;
    if (along <= 0 || along > p.puddleLook || along > toTarget) continue;
    if (Math.hypot(target.x - q.x, target.z - q.z) < need) continue; // she's going to it (or right by it)
    const left = dx * fz - dz * fx; // how far the puddle is to her left
    if (Math.abs(left) >= need) continue;
    if (best && along >= best.along) continue;
    best = { along, left, need };
  }
  if (!best) return { turn: 0, picking: 0 };
  // Away from the side it's on: a puddle to her left sends her right (a negative turn is to her right).
  const away = Math.abs(best.left) < 0.05 ? side : best.left > 0 ? -1 : 1;
  const turn = away * Math.atan2(best.need - Math.abs(best.left), Math.max(0.5, best.along));
  return { turn, picking: clamp01(1 - best.along / p.puddleLook) };
}

/** The look of a slip under way: 'catch' (caught it), or 'down', 'lie' and 'up' (didn't), with `k` 0 to 1 through it. */
export function slipPhase(slip: Pick<Slip, 'caught' | 't'> | null | undefined, p: GaitParams = DEFAULT_GAIT_PARAMS): { phase: string, k: number } | null {
  if (!slip) return null;
  if (slip.caught) return { phase: 'catch', k: clamp01(slip.t / p.catchSeconds) };
  if (slip.t < p.downSeconds) return { phase: 'down', k: slip.t / p.downSeconds };
  const lie = slip.t - p.downSeconds;
  if (lie < p.lieSeconds) return { phase: 'lie', k: lie / Math.max(1e-6, p.lieSeconds) };
  return { phase: 'up', k: clamp01((lie - p.lieSeconds) / p.upSeconds) };
}

/** How long a slip lasts, start to finish. */
export const slipSeconds = (caught: boolean, p: GaitParams = DEFAULT_GAIT_PARAMS): number => (caught ? p.catchSeconds : p.downSeconds + p.lieSeconds + p.upSeconds);

/**
 * One girl's walk on the ground: the walk eased towards what the ground wants, and her steps counted for a slip. One per girl.
 */
/** What her walk reads each frame (see GroundGait.update). */
export interface GaitNow { feel?: GroundFeel | null, wind?: WindOn | null, picking?: number, moved?: number, jogging?: boolean, catches?: number }

export class GroundGait {
  declare random: () => number;
  declare now: Walk;
  declare feel: GroundFeel;
  declare wind: WindOn;
  declare picking: number;
  declare slip: Slip | null;
  declare walked: number;
  declare calm: number;
  declare forced: boolean | null;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.now = { arms: 0, hunch: 0, lean: 0, head: 0, pace: 1, steps: 1 };
    this.feel = { rough: 0, slippery: 0 };
    this.wind = { strong: 0, into: 0, from: 0 };
    this.picking = 0;
    this.slip = null; // { caught, t, side }: a slip under way
    this.walked = 0; // metres since her last footfall
    this.calm = 0; // steps before another slip can come
    this.forced = null; // the debug panel: the next step slips, caught (true) or not (false)
  }

  /**
   * Each frame she walks. `ctx`: feel, wind, picking (as gaitTargets takes), moved (metres she covered this frame), jogging, and
   * `catches` (0 to 1, her chance of catching a slip). Returns { slip: { caught, side } } on the frame a step slips, otherwise null.
   */
  update(dt: number, ctx: GaitNow, p: GaitParams = DEFAULT_GAIT_PARAMS): { slip: { caught: boolean, side: number } } | null {
    this.feel = ctx.feel ?? this.feel;
    this.wind = ctx.wind ?? this.wind;
    this.picking = ctx.picking ?? 0;
    this.ease(dt, gaitTargets(this.feel, this.wind, this.picking, p), p);
    if (this.slip) {
      this.slip.t += dt;
      if (this.slip.t >= slipSeconds(this.slip.caught, p)) this.slip = null;
      return null;
    }
    this.walked += ctx.moved ?? 0;
    if (this.walked < p.stride) return null;
    this.walked -= p.stride * Math.floor(this.walked / p.stride);
    return this.step(ctx, p);
  }

  /** A footfall: does it slip? */
  step(ctx: GaitNow, p: GaitParams): { slip: { caught: boolean, side: number } } | null {
    let caught: boolean;
    if (this.forced !== null) {
      caught = this.forced;
      this.forced = null;
    } else {
      if (this.calm > 0) {
        this.calm--;
        return null;
      }
      const s = this.feel.slippery;
      if (this.random() >= p.slipChance * s * s * (ctx.jogging ? p.slipJog : 1)) return null;
      caught = this.random() < (ctx.catches ?? 0.7);
    }
    this.calm = p.slipCalm;
    this.slip = { caught, t: 0, side: this.random() < 0.5 ? 1 : -1 };
    return { slip: { caught, side: this.slip.side } };
  }

  /** Not walking: her walk eases back to an ordinary stance, and any slip still plays out. */
  relax(dt: number, p: GaitParams = DEFAULT_GAIT_PARAMS): void {
    this.picking = 0;
    this.ease(dt, { arms: 0, hunch: 0, lean: 0, head: 0, pace: 1, steps: 1 }, p);
    if (this.slip && (this.slip.t += dt) >= slipSeconds(this.slip.caught, p)) this.slip = null;
  }

  ease(dt: number, target: Walk, p: Pick<GaitParams, 'ease'>): void {
    const k = 1 - Math.exp(-p.ease * dt);
    const now = this.now;
    for (const key of WALK_KEYS) now[key] += (target[key] - now[key]) * k;
  }

  /** Whether she's down (or going down, or getting up) from a slip she didn't catch, so not walking on. */
  get down(): boolean {
    return !!this.slip && !this.slip.caught;
  }

  /** Times her pace for a slip under way: a caught one stops her nearly dead and lets her go on. */
  slipPace(p: GaitParams = DEFAULT_GAIT_PARAMS): number {
    const ph = slipPhase(this.slip, p);
    if (!ph) return 1;
    if (ph.phase !== 'catch') return 0;
    return 0.15 + 0.85 * ph.k * ph.k;
  }
}

/** For the console and the Girls tab: how the ground is taking her walk. */
export function describeGait(g: Pick<GroundGait, 'feel' | 'wind' | 'picking' | 'slip' | 'forced'> | null | undefined): string {
  if (!g) return 'n/a';
  const bits = [`rough ${g.feel.rough.toFixed(2)}`, `slippery ${g.feel.slippery.toFixed(2)}`];
  if (g.wind.strong > 0.05) bits.push(`wind ${g.wind.strong.toFixed(2)} ${g.wind.into > 0.5 ? 'in her face' : g.wind.into < -0.5 ? 'at her back' : g.wind.from > 0 ? 'from her left' : 'from her right'}`);
  if (g.picking > 0.05) bits.push('picking round a puddle');
  const ph = slipPhase(g.slip);
  if (ph) bits.push(ph.phase === 'catch' ? 'slipped and caught it' : `slipped: ${ph.phase === 'lie' ? 'on the ground' : ph.phase === 'up' ? 'getting up' : 'going down'}`);
  else if (g.forced !== null) bits.push(`slips on her next step${g.forced ? '' : ' and goes down'}`);
  return bits.join(', ');
}
