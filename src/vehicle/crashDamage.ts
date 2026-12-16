// Crash damage: a hard hit on a gatepost or a bad landing off the ramp can bend a track rod or a rim, and a hard hit, a bad landing or a
// roll can crack a plastic (#144). CrashWatch spots the hit from the quad's velocity (a sudden loss of speed, not braking) or the landing
// (a fall brought up short); the quad says when it has rolled (rollImpact). damageFor says what it bent or cracked and where. The faults
// themselves live in faults.js ('rod', 'rim' and 'plastic'). Pure, no Three.js.

export const DEFAULT_CRASH_PARAMS = {
  hitMinDv: 3.5, // m/s of speed knocked off within a moment before it counts as a hit rather than braking
  hitFullDv: 9, // m/s knocked off at which a hit is as bad as it gets
  landMinDv: 5, // m/s of fall brought up short before a landing counts
  landFullDv: 11, // m/s at which a landing is as bad as it gets
  window: 0.08, // seconds over which the speed lost is added up (a suspension spreads a landing over a few steps)
  cooldown: 1.5, // seconds after one before another counts (one crash is several bounces)
  maxStep: 0.1, // a step longer than this (a hitch, a teleport) is ignored
  rodChance: 0.7, // chance a hit on a front wheel that is as bad as it gets bends the track rod (less for a lighter one)
  hitRimChance: 0.6, // and bends the rim, on whichever wheel took it
  landRimChance: 0.45, // chance a landing as bad as it gets bends a rim (the landing wheel is picked at random)
  levelLow: 0.35, // how bent it is after the lightest hit that does anything
  levelHigh: 1, // and the worst
  frontShare: 0.5, // a hit with at least this share of its push along the quad is head-on, and a front wheel takes it
  plasticMin: 0.3, // how bad a knock must be (0 to 1) before it can crack a plastic: a softer one never does
  plasticChance: 0.8, // chance a knock as bad as it gets cracks a plastic (less for a lighter one)
  rollBase: 0.35, // how bad a roll is at a standstill (a quad going over on a bank still lands on its mudguard)
  rollFullSpeed: 8, // m/s at which a roll is as bad as it gets
};

export const CRASH_PARAM_RANGES = {
  hitMinDv: [1, 10, 0.5],
  hitFullDv: [3, 20, 0.5],
  landMinDv: [1, 10, 0.5],
  landFullDv: [3, 20, 0.5],
  window: [0.02, 0.3, 0.01],
  cooldown: [0, 10, 0.5],
  maxStep: [0.02, 0.5, 0.01],
  rodChance: [0, 1, 0.05],
  hitRimChance: [0, 1, 0.05],
  landRimChance: [0, 1, 0.05],
  levelLow: [0, 1, 0.05],
  levelHigh: [0, 1, 0.05],
  frontShare: [0, 1, 0.05],
  plasticMin: [0, 1, 0.05],
  plasticChance: [0, 1, 0.05],
  rollBase: [0, 1, 0.05],
  rollFullSpeed: [1, 20, 0.5],
};

type CrashParams = typeof DEFAULT_CRASH_PARAMS;

/** A velocity, or a point, in the world. */
interface Vec3 { x: number; y: number; z: number }

/** A knock: a hit, a landing or a roll, how bad (0..1), which way it shoved the quad, and for a roll the side that went down. */
export interface Impact { type: 'hit' | 'landing' | 'roll'; strength: number; dir: { x: number; z: number }; side?: number }

/** A wheel that can be damaged, in the quad's own frame. */
export interface CrashWheel { x: number; z: number; front?: boolean; index: number }

/** What a knock did: a bent rod or rim on a wheel, or a cracked plastic (its piece as `wheel`). */
export interface Damage { kind: 'rod' | 'rim' | 'plastic'; wheel: number; level: number }

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * Watches one quad's velocity for crashes. `update` is given its velocity in the world and which way its nose points, and
 * returns an impact the step one happens: { type: 'hit' | 'landing', strength 0..1, dir: { x, z } } (dir is the way the
 * quad was shoved, in the world), or null.
 */
export class CrashWatch {
  declare params: CrashParams;
  declare prev: Vec3 | null;
  declare hx: number;
  declare hz: number;
  declare fall: number;
  declare cool: number;

  constructor(params: CrashParams = DEFAULT_CRASH_PARAMS) {
    this.params = params;
    this.reset();
  }

  /** Forgets the last velocity (parked, got off, put somewhere else), so the jump to a standstill isn't a crash. */
  reset(): void {
    this.prev = null;
    this.hx = 0; // speed knocked off in the last moment, as a vector
    this.hz = 0;
    this.fall = 0; // fall brought up short in the last moment
    this.cool = 0;
  }

  update(dt: number, vel: Vec3): Impact | null {
    const p = this.params;
    this.cool = Math.max(0, this.cool - dt);
    const prev = this.prev;
    this.prev = { x: vel.x, y: vel.y, z: vel.z };
    if (!prev || !(dt > 0) || dt > p.maxStep) {
      this.hx = this.hz = this.fall = 0;
      return null;
    }
    const decay = Math.exp(-dt / p.window);
    this.hx *= decay;
    this.hz *= decay;
    this.fall *= decay;
    const dx = vel.x - prev.x;
    const dz = vel.z - prev.z;
    // Only a push against the way it was going counts: speeding up isn't a crash.
    if (dx * prev.x + dz * prev.z < 0) {
      this.hx += dx;
      this.hz += dz;
    }
    if (vel.y > prev.y && prev.y < 0) this.fall += vel.y - prev.y;
    if (this.cool > 0) return null;
    const hit = Math.hypot(this.hx, this.hz);
    if (hit >= p.hitMinDv) {
      const out: Impact = { type: 'hit', strength: clamp((hit - p.hitMinDv) / Math.max(0.01, p.hitFullDv - p.hitMinDv), 0, 1), dir: { x: this.hx / hit, z: this.hz / hit } };
      this.settle();
      return out;
    }
    if (this.fall >= p.landMinDv) {
      const out: Impact = { type: 'landing', strength: clamp((this.fall - p.landMinDv) / Math.max(0.01, p.landFullDv - p.landMinDv), 0, 1), dir: { x: 0, z: 0 } };
      this.settle();
      return out;
    }
    return null;
  }

  settle(): void {
    this.hx = this.hz = this.fall = 0;
    this.cool = this.params.cooldown;
  }
}

/**
 * A roll as an impact: { type: 'roll', strength, side }, `side` being the side of the quad that went down (the sign of x in its own frame,
 * as the wheels' x is). `speed` is how fast it was going as it went over, m/s.
 */
export function rollImpact(speed: number, side: number, P: CrashParams = DEFAULT_CRASH_PARAMS): Impact & { type: 'roll'; side: number } {
  return { type: 'roll', strength: clamp(P.rollBase + Math.abs(speed) / Math.max(0.1, P.rollFullSpeed), 0, 1), side: side < 0 ? -1 : 1, dir: { x: 0, z: 0 } };
}

/**
 * Which plastic a knock cracks, if any (PLASTIC_PIECES in faults.js: 0 to 3 the mudguards over those wheels, 4 the front plastics), from
 * the pieces the vehicle has. A hit cracks the mudguard nearest what it hit, or the front plastics if it went in nose first; a landing, the
 * front plastics or a front mudguard; a roll, a mudguard on the side it went over. A knock softer than `plasticMin` never cracks one.
 */
export function plasticFor(
  impact: Impact,
  wheels: readonly CrashWheel[],
  best: CrashWheel | null,
  headOn: boolean,
  pieces: readonly number[] | null | undefined,
  P: Pick<CrashParams, 'plasticMin' | 'plasticChance'>,
  random: () => number,
): number {
  if (!pieces?.length || impact.strength < P.plasticMin) return -1;
  if (random() >= P.plasticChance * (0.4 + 0.6 * impact.strength)) return -1;
  const has = (i: number): boolean => pieces.includes(i);
  const pick = (list: readonly number[]): number => (list.length ? list[Math.floor(random() * list.length)] : -1);
  if (impact.type === 'roll') return pick(wheels.filter((w) => Math.sign(w.x) === impact.side).map((w) => w.index).filter(has));
  if (impact.type === 'landing') return pick([0, 1, 4].filter(has));
  // A hit always names the wheel nearest what it hit (damageFor), so `best` is only null for a roll or a landing.
  if (best === null) throw new TypeError('a hit needs the wheel that took it');
  if (headOn && best.front && has(4)) return 4;
  return has(best.index) ? best.index : pick(pieces);
}

/**
 * What an impact bends. `wheels` is [{ x, z, front, index }] in the quad's own frame (the ones that can be damaged), and
 * `push` the way the quad was shoved, also in its own frame (so the obstacle was the other way). A hit damages the wheel
 * nearest the obstacle; a landing, a random one; a roll bends nothing. `pieces` are the plastics it has to crack. Returns
 * [{ kind: 'rod' | 'rim' | 'plastic', wheel, level }] (for a plastic, `wheel` is the piece).
 */
export function damageFor(
  impact: Impact | null | undefined,
  wheels: readonly CrashWheel[],
  push: { x: number; z: number },
  P: CrashParams = DEFAULT_CRASH_PARAMS,
  random: () => number = Math.random,
  pieces: readonly number[] | null = [],
): Damage[] {
  if (!impact || !wheels.length) return [];
  const s = impact.strength;
  const level = P.levelLow + (P.levelHigh - P.levelLow) * s;
  const scale = 0.4 + 0.6 * s; // the lightest hit that counts has less than half the chance of the worst
  const out: Damage[] = [];
  const cracked = (best: CrashWheel | null, headOn: boolean): void => {
    const piece = plasticFor(impact, wheels, best, headOn, pieces, P, random);
    if (piece >= 0) out.push({ kind: 'plastic', wheel: piece, level });
  };
  if (impact.type === 'roll') {
    cracked(null, false);
    return out;
  }
  if (impact.type === 'landing') {
    if (random() < P.landRimChance * scale) out.push({ kind: 'rim', wheel: wheels[Math.floor(random() * wheels.length)].index, level });
    cracked(null, false);
    return out;
  }
  const len = Math.hypot(push.x, push.z) || 1;
  const toward = { x: -push.x / len, z: -push.z / len }; // where the obstacle was
  let best = wheels[0];
  let bestDot = -Infinity;
  for (const w of wheels) {
    const d = w.x * toward.x + w.z * toward.z;
    if (d > bestDot) {
      bestDot = d;
      best = w;
    }
  }
  const headOn = Math.abs(push.z) / len >= P.frontShare; // the quad's length runs along z
  // A rod is only bent by a front wheel taking it, and a head-on hit puts that on a front wheel.
  if (best.front && random() < P.rodChance * scale * (headOn ? 1 : 0.5)) out.push({ kind: 'rod', wheel: best.index, level });
  if (random() < P.hitRimChance * scale) out.push({ kind: 'rim', wheel: best.index, level });
  cracked(best, headOn);
  return out;
}
