// AudioWorklet engine synthesiser. Runs on the audio thread, so it must stay
// self-contained (no imports).
//
// Signal path, loosely modelled on a real single:
//
//   exhaust pulses ─┐
//   overrun pops ───┼─▶ exhaust pipe (delay-line resonator) ─▶ silencer resonances ─▶ tone ─▶ ┐
//   compression ────┘                                                                         ├─▶ soft clip ─▶ out
//   intake honk, valve tick, gear whine ─────────────────────────────────────────────────────┤
//   starter motor, solenoid, relay clicks ───────────────────────────────────────────────────┘
//
// The pipe and silencer resonate at fixed frequencies whatever the rpm. As
// revs rise the pulses arrive faster but excite the same resonances, which is
// what makes it sound like an engine rather than a sped-up recording.
//
// It imports nothing but a type, which stripping takes out, as the audio thread loads it as a script of its own (engineAudio.ts bundles it,
// its types stripped, to a URL of its own) and tests/engineWorkletNaN.test.js and the others run its text, stripped, in a sandbox.

import type { DEFAULT_AUDIO_PARAMS } from './audioParams.ts';

// The audio thread's own globals (the AudioWorkletGlobalScope), which the page's types don't have.
declare const sampleRate: number;
declare const currentFrame: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new (options?: EngineOptions) => AudioWorkletProcessor): void;

/** What the page hands the processor as its node is made: the seed of its own chances (#1893). */
interface EngineOptions { processorOptions?: { seed?: number } }

/**
 * The processor's chances: the game's generator (`createRandom`, core/random.ts), written again here as the audio thread imports
 * nothing. Seeded once as the node is made, from the vehicle's own stream, so the same seed deals the same grains, pops and pings.
 */
function seeded(start: number): () => number {
  let s = start >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TWO_PI = Math.PI * 2;

/** The filter shapes a Biquad can take. */
type BiquadType = 'lowpass' | 'highpass' | 'bandpass' | 'peaking' | 'lowshelf';

class Biquad {
  declare b0: number;
  declare b1: number;
  declare b2: number;
  declare a1: number;
  declare a2: number;
  declare x1: number;
  declare x2: number;
  declare y1: number;
  declare y2: number;

  constructor() {
    this.b0 = 1;
    this.b1 = 0;
    this.b2 = 0;
    this.a1 = 0;
    this.a2 = 0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }

  /** `gainDb` is for 'peaking' and 'lowshelf' (RBJ cookbook). */
  set(type: BiquadType, freq: number, q: number, sr: number, gainDb = 0): void {
    const w = (TWO_PI * Math.min(freq, sr * 0.45)) / sr;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    if (type === 'peaking' || type === 'lowshelf') {
      const A = Math.pow(10, gainDb / 40);
      let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
      if (type === 'peaking') {
        b0 = 1 + alpha * A;
        b1 = -2 * cos;
        b2 = 1 - alpha * A;
        a0 = 1 + alpha / A;
        a1 = -2 * cos;
        a2 = 1 - alpha / A;
      } else {
        const r = 2 * Math.sqrt(A) * alpha;
        b0 = A * (A + 1 - (A - 1) * cos + r);
        b1 = 2 * A * (A - 1 - (A + 1) * cos);
        b2 = A * (A + 1 - (A - 1) * cos - r);
        a0 = A + 1 + (A - 1) * cos + r;
        a1 = -2 * (A - 1 + (A + 1) * cos);
        a2 = A + 1 + (A - 1) * cos - r;
      }
      this.b0 = b0 / a0;
      this.b1 = b1 / a0;
      this.b2 = b2 / a0;
      this.a1 = a1 / a0;
      this.a2 = a2 / a0;
      return;
    }
    let b0: number, b1: number, b2: number;
    const a0 = 1 + alpha;
    if (type === 'lowpass') {
      b0 = (1 - cos) / 2;
      b1 = 1 - cos;
      b2 = (1 - cos) / 2;
    } else if (type === 'highpass') {
      b0 = (1 + cos) / 2;
      b1 = -(1 + cos);
      b2 = (1 + cos) / 2;
    } else {
      // Band-pass with 0 dB peak.
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  reset(): void {
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }

  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

// Each cylinder's fixed strength and lateness, as a share of pulseCylGain and pulseCylTime (#854): fixed so a cylinder keeps its own.
const CYL_PATTERN = [0.0, 0.8, -0.6, 0.35, -0.9, 0.55];

/**
 * A voice's anti-aliasing low-pass for reading its source `rate` times faster (#855): sixth-order Butterworth, three biquads, at 0.8 of
 * the Nyquist it plays at (0.4 of the sample rate over the rate, in the source's samples).
 */
function antiAlias(rate: number): Float64Array {
  return filterChain([0.5176, 0.7071, 1.9319].map((q) => {
    const b = new Biquad();
    b.set('lowpass', (0.4 * sampleRate) / rate, q, sampleRate);
    return b;
  }));
}

/** Biquads as one flat array (b0 b1 b2 a1 a2 and the state x1 x2 y1 y2, nine each), run by runChain: much faster per sample. */
function filterChain(biquads: Biquad[]): Float64Array {
  const c = new Float64Array(biquads.length * 9);
  biquads.forEach((b, k) => c.set([b.b0, b.b1, b.b2, b.a1, b.a2, 0, 0, 0, 0], k * 9));
  return c;
}

function runChain(c: Float64Array, x: number): number {
  for (let k = 0; k < c.length; k += 9) {
    const y = c[k] * x + c[k + 1] * c[k + 5] + c[k + 2] * c[k + 6] - c[k + 3] * c[k + 7] - c[k + 4] * c[k + 8];
    c[k + 6] = c[k + 5];
    c[k + 5] = x;
    c[k + 8] = c[k + 7];
    c[k + 7] = y;
    x = y;
  }
  return x;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A bank of recorded pulses as tools/slice_engine_audio.py writes it, with its samples decoded (engineAudio.ts sends it). */
interface Bank {
  data: Float32Array;
  sourceGain: Record<string, number>;
  crankRpm: number;
  readThrough?: boolean;
  grains: { start: number, dur: number, tail?: number, rpm: number, rms?: number, kind: string, src: string, ok?: boolean, slice?: number }[];
  oneshots: Record<string, { start: number, dur: number, gain?: number, crankRpm?: number }>;
  model?: Record<string, BankModel> | null;
}

/** The pulse model of one idle and cut: its resonances as peaking filters, and its firing's burst in seconds. */
interface BankModel { peaks: { f: number, q: number, g: number }[]; burst: number }

/** One recorded pulse in the bank, and the ones around it. */
interface Grain {
  start: number;
  len: number;
  tail: number;
  rpm: number;
  rms: number;
  kind: string;
  gain: number;
  next: Grain | null;
  ok: boolean;
  slice: number | null;
  /** The whole cycle a firing was cut from (splitKind). */
  whole?: Grain;
  /** The cycle's first firing (splitKind). */
  first?: Grain;
}

/** A firing cut from a whole cycle, which knows the cycle it came from. */
interface SliceGrain extends Grain { whole: Grain }

/** An idle's bare pulses, the resonances divided out, made a block at a time (`work`). */
interface Bare { key: string; peaks: BankModel['peaks']; burst: number; from: number; data: Float32Array; done: number; undo: Float64Array }

/** A recording being played: a grain, a firing or a one-shot. */
interface Voice {
  layer?: Layer;
  pos: number;
  start: number;
  len: number;
  maxLen?: number;
  rate: number;
  gain: number;
  fadeIn: number;
  fadeOut: number;
  attackGain?: number;
  attackLen?: number;
  data?: Float32Array | null;
  base?: number;
  bare?: boolean;
  lp?: Float64Array | null;
  fed?: number;
  y0?: number;
  y1?: number;
  releaseLeft?: number;
  releaseLen?: number;
  releaseIn?: number;
  release?: boolean;
  releaseGain?: number;
}

/** The two layers grains play on: idle firings below, revs above. */
type Layer = 'low' | 'high';

/** A one-shot in the bank (the starter, the crank loop, the shutdown), where it is and how loud. */
interface Oneshot { start: number; len: number; gain: number; crankRpm: number }

/** The starter's crank loop while it turns. */
interface CrankVoice { pos: number; gain: number; target: number; loop?: Oneshot; engage?: Oneshot; off?: number }

/** The engine's state, sent from the page each frame. */
interface EngineState { rpm: number; throttle: number; roughness: number; running: boolean; cranking: boolean; fan?: boolean; loud?: number; revsPerCycle?: number }

/** One scheduled event, from the page: when, what and how hard. */
interface EngineEvent { type: string; time: number; sample: number; strength: number; period: number; state?: EngineState }

/** The engine's tuning, as engineAudio.ts sends it. */
type Params = typeof DEFAULT_AUDIO_PARAMS;

/** A sound the synthesiser is making: an exhaust pulse, a pop, a tick, a click and the rest, by kind. */
type Active =
  | { kind: 'exhaust', age: number, amp: number, open: number, blow: number, turbulence: number, life: number }
  | { kind: 'spit', age: number, amp: number, lp: number }
  | { kind: 'ping', age: number, amp: number, freq: number, ring?: number }
  | { kind: 'slap' | 'chuff', age: number, amp: number, freq: number }
  | { kind: 'pop' | 'intake' | 'tick' | 'clunk' | 'click' | 'pump', age: number, amp: number };

/**
 * Recorded engine: every firing pulse plays one real recorded pulse ("grain")
 * cut from CC0 recordings by tools/slice_engine_audio.py. The grain recorded
 * nearest the current rpm is chosen and resampled so it lasts exactly one
 * engine cycle. Idle grains come from one quad, higher revs from a rev sweep
 * of another, blended across a band of rpm. Cranking is a looped recording.
 */
class RecordedEngine {
  declare random: () => number;
  declare data: Float32Array;
  declare sourceGain: Record<string, number>;
  declare crankRpm: number;
  declare byKind: Record<string, Grain[]>;
  declare leads: Record<string, Grain[]>;
  declare model: Record<string, BankModel> | null;
  declare bare: Record<string, Bare>;
  declare building: Bare[];
  declare stretch: Record<string, [number, number]>;
  declare modelNow: Bare | null;
  declare bareOut: number;
  declare readThrough: boolean;
  declare skip: Record<Layer, number>;
  declare cursor: Record<Layer, Grain | null>;
  declare medianRms: Record<string, number>;
  declare medianRpm: Record<string, number>;
  declare levelling: number;
  declare oneshots: Record<string, Oneshot>;
  declare voices: Voice[];
  declare overlap: number;
  declare minGrain: number;
  declare follow: number;
  declare last: Grain | null;
  declare crankVoice: CrankVoice | null;
  declare crankSpeed: number;
  declare pulseCount?: number;
  declare cylIndex?: number;

  constructor(bank: Bank, random: () => number) {
    this.random = random;
    this.data = bank.data;
    const sr = sampleRate;
    this.sourceGain = bank.sourceGain;
    this.crankRpm = bank.crankRpm;
    this.byKind = {};
    this.leads = {}; // the bang slices of idles cut whole and split, by kind
    // The pulse model (#855, tools/engine-bank-model.mjs): by "<idle kind>/<cut>", the idle's resonances as peaking filters and its
    // firing's burst. The idle's stretch of the bank with the resonances divided out (its bare pulses) is made once, a block at a
    // time (work), and the firings are played from that; the processor puts the resonances back on the mix.
    this.model = bank.model ?? null;
    this.bare = {};
    this.building = [];
    this.stretch = {};
    this.modelNow = null; // the model the last firing played from, whose resonances go on the output
    this.bareOut = 0; // this sample's firings played from bare pulses, apart from the rest
    // Idle grains cut as whole, matching cycles (the tractor's) are played in recording order in the pulse sound, so its own
    // even rhythm comes through instead of a random grain from somewhere else each cycle.
    this.readThrough = !!bank.readThrough;
    // Decoded at another sample rate (48 kHz is usual on a Mac), the bank can come out a sample shorter than the
    // times in its index say. Keep every read inside the data: one read past the end is undefined, the NaN it
    // makes sticks in the filters, and the whole mix goes silent for good without an error.
    const end = this.data.length - 2;
    let prev: Grain | null = null;
    for (const g of bank.grains) {
      const start = Math.min(Math.round(g.start * sr), end);
      const len = Math.min(Math.round(g.dur * sr), end - start);
      const grain: Grain = {
        start,
        len,
        tail: Math.min(Math.max(Math.round((g.tail ?? 0) * sr), Math.round(0.001 * sr)), end - start - len),
        rpm: g.rpm,
        rms: g.rms ?? 0,
        kind: g.kind,
        gain: bank.sourceGain[g.src] ?? 1,
        next: null, // the grain straight after this one in the recording, if it survived the cut
        ok: g.ok !== false,
        slice: g.slice ?? null, // which slice of its cycle, for idles cut whole and split (0 has the bang in it)
      };
      // Grains are stored in recording order; link ones that follow on without a gap.
      if (prev && Math.abs(prev.start + prev.len - grain.start) <= 2) prev.next = grain;
      prev = grain;
      // Pulses that failed the slicer's checks can be read through but never start a grain.
      if (g.ok !== false) (this.byKind[g.kind] ??= []).push(grain);
      if (g.ok !== false && g.slice === 0) (this.leads[g.kind] ??= []).push(grain);
      // Where each kind's grains lie in the bank, as one stretch, for the pulse model's bare copy of it.
      const st = (this.stretch[g.kind] ??= [start, start]);
      st[0] = Math.min(st[0], start);
      st[1] = Math.min(end + 2, Math.max(st[1], start + len + grain.tail + 2));
    }
    this.skip = { low: 0, high: 0 }; // pulses still covered by the last multi-cycle grain on each layer
    this.cursor = { low: null, high: null }; // last recorded grain played on each layer
    for (const k in this.byKind) this.byKind[k].sort((a, b) => a.rpm - b.rpm);
    // Typical loudness of each kind, for evening out unusually loud or quiet grains.
    this.medianRms = {};
    this.medianRpm = {};
    for (const [k, list] of Object.entries(this.byKind)) {
      const sorted = list.map((g) => g.rms).sort((a, b) => a - b);
      this.medianRms[k] = sorted[Math.floor(sorted.length / 2)] || 1;
      this.medianRpm[k] = list[Math.floor(list.length / 2)].rpm; // the list is sorted by rpm
    }
    this.levelling = 0.5;
    this.oneshots = {};
    for (const [name, o] of Object.entries(bank.oneshots)) {
      const start = Math.min(Math.round(o.start * sr), end);
      // gain: how loud it plays against the bank's idle (1 if the bank doesn't say); crankRpm: on a crank loop, the cranking speed
      // it plays at its recorded pace (the bank's crankRpm if it doesn't say).
      this.oneshots[name] = { start, len: Math.min(Math.round(o.dur * sr), end - start), gain: o.gain ?? 1, crankRpm: o.crankRpm ?? bank.crankRpm };
    }
    this.voices = [];
    this.overlap = 0.05;
    this.minGrain = 0.032 * sampleRate;
    this.follow = 0.08;
    this.last = null;
    this.crankVoice = null;
    this.crankSpeed = 0;
  }

  /**
   * Picks the next grain for a layer. If the grain that followed the last one in
   * the recording is close enough in rpm, carry on with it, so steady revs read
   * straight through the recording instead of jumping between unrelated moments.
   */
  pickFor(layer: Layer, kinds: string[], rpm: number): Grain | null {
    const next = this.cursor[layer]?.next;
    if (next && kinds.includes(next.kind) && Math.abs(Math.log(next.rpm / rpm)) < this.follow) return next;
    return this.pick(kinds, rpm);
  }

  /** One of the grains recorded closest to `rpm`, avoiding an immediate repeat. */
  pick(kinds: string[], rpm: number): Grain | null {
    const pool: Grain[] = [];
    for (const k of kinds) if (this.byKind[k]) pool.push(...this.byKind[k]);
    return this.pickFrom(pool, rpm);
  }

  /** As pick, from a given list of grains (sorted here, so pass a copy if the order matters). */
  pickFrom(pool: Grain[], rpm: number): Grain | null {
    if (!pool.length) return null;
    // Each grain's distance worked out once, not on every comparison (the same numbers, and the sort is stable, so the same order): this
    // sort was a quarter of the engine sound's time.
    const keyed = pool.map((g) => ({ g, d: Math.abs(Math.log(g.rpm / rpm)) }));
    keyed.sort((a, b) => a.d - b.d);
    for (let i = 0; i < pool.length; i++) pool[i] = keyed[i].g;
    const near = pool.slice(0, 8).filter((g) => g !== this.last);
    const g = near[Math.floor(this.random() * near.length)] ?? pool[0];
    this.last = g;
    return g;
  }

  /**
   * Plays a grain on a layer. Any grain still sounding on that layer fades out
   * over a few milliseconds, so consecutive pulses crossfade in the quiet gap
   * before each thump instead of stacking or cutting off.
   */
  playGrain(g: Grain | null, rpm: number, gain: number, layer: Layer, period: number, attackGain = 1): void {
    if (!g || gain <= 0.0005) return;
    const cycle = period > 0 ? period * sampleRate : (120 / rpm) * sampleRate;
    // At higher revs, play several consecutive recorded firings as one grain:
    // fewer joins, and the stretch between them is real continuous engine.
    let cycles = Math.max(1, Math.min(6, Math.round(this.minGrain / cycle)));
    let len = g.len;
    let last = g;
    let used = 1;
    while (used < cycles && last.next) {
      last = last.next;
      len += last.len;
      used++;
    }
    cycles = used;
    this.skip[layer] = cycles - 1;
    this.cursor[layer] = last;
    // Stretch it to last until the pulse after these is due, plus a little extra
    // so a late pulse crossfades over it instead of finding silence.
    const target = cycle * cycles * (1 + this.overlap);
    // Very low idles need grains stretched further than high revs need them squeezed.
    const rate = Math.min(1.5, Math.max(0.45, len / target));
    // Crossfade a little longer at higher revs, where the material is denser.
    const xfade = Math.max(0.003 * sampleRate, Math.min(0.007 * sampleRate, cycle * 0.3));
    for (const v of this.voices) {
      if (v.layer === layer && !v.releaseLeft) {
        v.releaseLeft = v.releaseLen = xfade;
        v.releaseIn = 0; // one left waiting by the pulse sound fades once, not again when its wait runs out
      }
    }
    this.voices.push({
      layer,
      pos: 0,
      start: g.start,
      len: len + last.tail,
      rate,
      gain: gain * g.gain * this.levelFor(g),
      fadeIn: 0.0005 * sampleRate,
      fadeOut: last.tail,
      // Below 1, the opening thump is held down while the rest of the cycle plays on.
      attackGain,
      attackLen: g.len * 0.3,
    });
  }

  /**
   * The pulse model for an idle kind (as trigger names it: "idle", or "idle/4" once cut into firings), once its bare copy is made;
   * null until then, or where the bank has none. Asking starts the copy.
   */
  modelFor(kind: string): Bare | null {
    const key = kind.includes('/') ? kind : `${kind}/1`;
    const m = this.model?.[key];
    if (!m) return null;
    let b = this.bare[key];
    if (!b) {
      const [from, to] = this.stretch[key.split('/')[0]] ?? [0, 0];
      const undo = filterChain(m.peaks.map((pk) => {
        const f = new Biquad();
        f.set('peaking', pk.f, pk.q, sampleRate, -pk.g);
        return f;
      }));
      b = this.bare[key] = { key, peaks: m.peaks, burst: m.burst, from, data: new Float32Array(Math.max(0, to - from)), done: 0, undo };
      this.building.push(b);
    }
    return b.done >= b.data.length ? b : null;
  }

  /** Makes up to `n` more samples of a bare copy being built, so a long idle (49 s, the Plover's) never stalls one block. */
  work(n: number): void {
    const b = this.building[0];
    if (!b) return;
    const d = this.data;
    const end = Math.min(b.data.length, b.done + n);
    for (let i = b.done; i < end; i++) b.data[i] = runChain(b.undo, d[b.from + i]);
    b.done = end;
    if (end >= b.data.length) this.building.shift();
  }

  /**
   * Plays one recorded idle firing for one engine cycle. Up to idle speed it's
   * stretched to fill the cycle, as in playGrain. Above that it plays at nearly
   * its own speed (pulsePitchFollow bends it up a little) and is cut off with a
   * short crossfade when the next firing starts. The exhaust's resonances stay
   * where they are in the recording and only the firing rate climbs, which is
   * how a real engine behaves; resampling whole grains up shifts the
   * resonances too. pulseStretch below 1 stretches a firing recorded faster
   * than the engine turns only part of the way, leaving a gap before the next.
   */
  playPulse(g: Grain | null | undefined, cycleRpm: number, gain: number, period: number, attackGain: number, p: Params, layer: Layer = 'low', lateBy = 0, model: Bare | null = null): void {
    if (!g || gain <= 0.0005) return;
    const cycle = period > 0 ? period * sampleRate : (120 / cycleRpm) * sampleRate;
    const target = cycle * (1 + this.overlap);
    const natural = g.len / target;
    // The burst fits the gap (the pulse model): once the gap to the next firing is shorter than a firing's main burst, the firing
    // plays just fast enough for its burst to fit, as a real exhaust pulse shortens with the revs. Below that it plays as recorded.
    const bare = !!model && g.start >= model.from && g.start + g.len + g.tail + 2 <= model.from + model.data.length;
    // pulseBurstFollow takes part of that shortening (1 all of it); pulseRateJitter varies each firing's speed a little at random once
    // it is shortened, as a real engine never fires two alike. The random draw only where it is set, so 0 plays exactly as before.
    let fit = bare ? Math.pow(Math.max(1, (model.burst * sampleRate) / cycle), p.pulseBurstFollow ?? 1) : 1;
    if (fit > 1 && p.pulseRateJitter > 0) fit *= 1 + (this.random() * 2 - 1) * p.pulseRateJitter * Math.min(1, (fit - 1) * 4);
    const rate = (natural <= 1 ? Math.max(p.pulseSlowest ?? 0.45, Math.pow(natural, p.pulseStretch)) : Math.pow(natural, p.pulsePitchFollow)) * fit;
    const xfade = Math.max(0.0015 * sampleRate, Math.min(0.008 * sampleRate, cycle * p.pulseCrossfade));
    // Length in recorded samples: the whole grain, or as much as fits before the next firing.
    const len = natural <= 1 ? g.len + g.tail : Math.min(g.len + g.tail, (target + xfade) * rate);
    // A firing that starts late (lateBy, in samples) lets the one before it play on until it starts, or each late one leaves a gap.
    const late = Math.round(lateBy);
    for (const v of this.voices) {
      if (v.layer !== layer || v.releaseLeft) continue;
      v.releaseLen = xfade;
      if (late > 0) {
        // Cut short to fit its cycle, it reads on into its recording by as much, as far as the grain goes.
        v.releaseIn = late;
        if (v.maxLen) v.len = Math.min(v.maxLen, v.len + late * v.rate);
      } else {
        v.releaseIn = 0;
        v.releaseLeft = xfade;
      }
    }
    this.cursor[layer] = g;
    if (bare) this.modelNow = model;
    const voice: Voice = {
      layer,
      pos: -late * rate,
      start: g.start,
      len,
      maxLen: g.len + g.tail,
      rate,
      gain: gain * g.gain * this.levelFor(g),
      fadeIn: 0.0005 * sampleRate,
      fadeOut: natural <= 1 ? g.tail : xfade * rate,
      attackGain,
      attackLen: g.len * 0.3,
      // Every pulse voice has the same fields, set or not, so the read in sample() stays fast.
      data: bare ? model.data : null,
      base: bare ? -model.from : 0,
      bare,
      // Read faster than recorded, a voice low-passes its source for its own speed (every source sample through the filter), so
      // nothing above its Nyquist folds back down as a whistle or grit. With the model on only, so off plays exactly as before.
      lp: p.pulseModel && rate > 1.001 ? antiAlias(rate) : null,
      fed: -1,
      y0: 0,
      y1: 0,
    };
    this.voices.push(voice);
  }

  /**
   * Whole-cycle idle grains (a four's or a three's) cut into their `n` firings, once per bank and cut, so every engine firing plays
   * one recorded firing instead of a whole cycle cut short to fit (which dropped its later firings as the revs rose). Each slice is
   * labelled with the firing rate as a cycle rpm (so it is picked against one firing's period) and linked in recording order.
   * Returns the kind the slices are kept under.
   */
  splitKind(kind: string, n: number): string {
    const key = `${kind}/${n}`;
    if (this.byKind[key]) return key;
    if (!this.byKind[kind]) return kind;
    const src = [...this.byKind[kind]].sort((a, b) => a.start - b.start);
    const d = this.data;
    const end = d.length - 2;
    // Each cut goes at the quietest millisecond within a quarter of a firing of the even split, so no firing starts in the middle
    // of a bang (cut evenly, the Griffin's Carlton recording ticked every firing) and the recording's own spacing is kept.
    const frame = Math.round(0.001 * sampleRate);
    const hop = frame >> 1;
    // It runs on the audio thread as the engine catches, so each window's energy comes from a running sum, not a sum of its own.
    const quietNear = (at: number, reach: number): number => {
      const lo = Math.max(0, at - reach);
      const hi = Math.min(d.length - frame - 1, at + reach);
      let best = at;
      let bestE = Infinity;
      let e = 0;
      for (let i = 0; i < frame; i++) e += d[lo + i] * d[lo + i];
      for (let c = lo; c <= hi; c++) {
        if ((c - lo) % hop === 0 && e < bestE) [bestE, best] = [e, c];
        e += d[c + frame] * d[c + frame] - d[c] * d[c];
      }
      return best;
    };
    const out: SliceGrain[] = [];
    let prevLast: SliceGrain | null = null;
    for (const g of src) {
      const each = Math.floor(g.len / n);
      const cuts: number[] = [];
      for (let i = 0; i < n; i++) cuts.push(quietNear(g.start + i * each, Math.floor(each / 4)));
      cuts.push(g.start + g.len);
      let prev: SliceGrain | null = null;
      for (let i = 0; i < n; i++) {
        const start = cuts[i];
        const len = Math.max(frame, cuts[i + 1] - start);
        const s: SliceGrain = { start, len, tail: Math.max(1, Math.min(Math.round(0.003 * sampleRate), end - start - len)), rpm: g.rpm * n, rms: g.rms, kind: key, gain: g.gain, next: null, ok: true, slice: i, whole: g };
        if (prev) prev.next = s;
        // A cycle's last firing leads on to the next cycle's first where the two followed on in the recording, and ends where it
        // starts, so the few milliseconds the quiet cut moved are neither played twice nor skipped.
        else if (prevLast && prevLast.whole.next === g) {
          prevLast.next = s;
          prevLast.len = Math.max(frame, s.start - prevLast.start);
          prevLast.tail = Math.max(1, Math.min(Math.round(0.003 * sampleRate), end - prevLast.start - prevLast.len));
        }
        s.first = prev ? prev.first : s; // the cycle's first firing, where a steady engine starts the same cycle again
        prev = s;
        out.push(s);
      }
      prevLast = prev;
    }
    out.sort((a, b) => a.rpm - b.rpm);
    this.byKind[key] = out;
    const rms = out.map((s) => s.rms).sort((a, b) => a - b);
    this.medianRms[key] = rms[rms.length >> 1] || 1;
    this.medianRpm[key] = out[out.length >> 1].rpm;
    return key;
  }

  /** How far the pulse sound has blended into real rev firings at this rpm: 0 without any, or where the quad sets no range. */
  pulseRevBlend(p: Params, rpm: number): number {
    return p.pulseRevHi > p.pulseRevLo && this.byKind.accel ? smoothstep(p.pulseRevLo, p.pulseRevHi, rpm) : 0;
  }

  /** Pulls a grain's loudness part of the way toward its kind's typical level. */
  levelFor(g: Grain): number {
    if (!g.rms || !this.levelling) return 1;
    const f = Math.pow(this.medianRms[g.kind] / g.rms, this.levelling);
    return Math.min(2, Math.max(0.5, f));
  }

  playOneshot(name: string, gain: number, delaySamples = 0): void {
    const o = this.oneshots[name];
    if (!o) return;
    this.voices.push({ pos: -delaySamples, start: o.start, len: o.len, rate: 1, gain: gain * o.gain, fadeIn: 0.002 * sampleRate, fadeOut: 0.01 * sampleRate });
  }

  trigger(ev: EngineEvent, p: Params, rpmNow: number, throttle: number): boolean {
    this.overlap = p.recOverlap;
    this.minGrain = (p.recMinGrainMs / 1000) * sampleRate;
    this.levelling = p.recLevelling;
    this.follow = p.recFollow;
    const rpm = Math.max(rpmNow, 400);
    const loud = p.recVolume * (1 + p.recThrottleLoudness * throttle);
    switch (ev.type) {
      case 'fire':
      case 'sputter':
      case 'misfire': {
        // A misfire loses its bang, but the engine keeps turning: the rest of the cycle still sounds.
        const misfire = ev.type === 'misfire';
        const typeGain = misfire ? p.recMisfireBody : ev.type === 'sputter' ? 0.5 : 1;
        const attack = misfire ? p.recMisfireAttack / Math.max(0.01, p.recMisfireBody) : 1;
        const gain = (misfire ? 1 : ev.strength) * typeGain * loud;
        // Pick grains by the rpm this cycle actually runs at.
        const cycleRpm = ev.period > 0 ? 120 / ev.period : rpm;
        // Which recorded machine it idles on: the main quad, the ATV rev recording, or a third.
        const idleKinds = [{ rev: 'idle2', third: 'idle3' }[p.recIdleSource] ?? 'idle'];
        if (p.engineSound === 'pulse') {
          // An idle of whole cycles cut into its firings (pulseSplit), so each of the engine's firings plays one of them.
          const split = Math.round(p.pulseSplit ?? 1);
          if (split > 1) idleKinds[0] = this.splitKind(idleKinds[0], split);
          // Revs built from idle: every firing is a recorded idle firing, cut off when the next one fires.
          // pulseDivide N sounds only every Nth firing, given N firings' time: the recording slowed to 1 / N.
          const every = Math.max(1, Math.round(p.pulseDivide ?? 1));
          this.pulseCount = ((this.pulseCount ?? 0) + 1) % every;
          if (this.pulseCount !== 0) return true;
          const period = ev.period * every;
          const cycleRpm = period > 0 ? 120 / period : rpm / every;
          const louder = Math.min(p.pulseLoudnessCap, Math.pow(Math.max(1, rpm / p.pulseRefRpm), p.pulseRevLoudness));
          // An idle cut in slices (the moto's and T185's two-strokes) bangs every other turn or so, as the recording does. Well
          // above the recorded idle a two-stroke cleans up and fires every turn, so from there only the bang slices play.
          const leads = this.leads[idleKinds[0]];
          // Where the bank has real rev firings and the quad says where to use them (pulseRevLo to pulseRevHi), blend from
          // idle firings into them as the revs rise, each still at its own speed: up the range it's that engine revving.
          const revW = this.pulseRevBlend(p, rpm);
          const idleRpm = this.medianRpm[idleKinds[0]] ?? p.pulseRefRpm;
          if (revW < 0.999) {
            let g: Grain | null | undefined;
            const cur = this.cursor.low;
            // Steady at speed (pulseSteady): well above idle, that share of firings replays the last one rather than a fresh one,
            // as a real engine's revs repeat firing to firing, so they ring as one note that climbs. None of it at idle.
            const steady = (p.pulseSteady ?? 0) * smoothstep(1.4 * idleRpm, 2.5 * idleRpm, cycleRpm);
            // The random draw only where there is steadiness, so an engine without it plays exactly the firings it did before.
            const stay = steady > 0 && this.random() < steady;
            if (cur?.whole && cur.kind === idleKinds[0]) {
              // Cut into firings: carry on through the recording in order, a cycle's firings one after another and on into the next
              // cycle where it followed on; a fresh one, picked by the revs, only where the recording breaks. Steady, a cycle's end
              // starts the same cycle again, so it repeats by the cycle with each cylinder its own.
              const atEnd = !cur.next || cur.next.first !== cur.first;
              g = atEnd && stay ? cur.first : cur.next ?? this.pick(idleKinds, cycleRpm);
            } else if (cur && stay && idleKinds.includes(cur.kind)) {
              g = cur;
            } else if (leads && cycleRpm > p.pulseCleanUp * this.medianRpm[idleKinds[0]]) {
              g = this.pickFrom([...leads], cycleRpm);
            } else {
              const next = this.readThrough ? this.cursor.low?.next : null;
              g = next?.ok && idleKinds.includes(next.kind) ? next : this.pick(idleKinds, cycleRpm);
            }
            // Each cylinder its own: a fixed strength (pulseCylGain dB spread) and lateness (pulseCylTime of a firing's period) from a
            // fixed pattern, so a several-cylinder engine's cylinders differ as a real one's do; and each firing a little different from
            // the last in time and strength (pulseFireJitter, pulseStrengthJitter), as the mixture burns unevenly. None of it at idle,
            // where the recording has its own engine's unevenness; all of it by twice that.
            const cyls = Math.max(1, Math.round(p.pulseCylinders || p.pulseSplit || 1));
            this.cylIndex = ((this.cylIndex ?? -1) + 1) % cyls;
            const uneven = smoothstep(1.2 * idleRpm, 2 * idleRpm, cycleRpm);
            let cg = 1;
            let lateBy = 0;
            if (uneven > 0) {
              const periodS = (period > 0 ? period : 120 / cycleRpm) * sampleRate;
              if (cyls > 1) {
                cg = Math.pow(10, ((p.pulseCylGain ?? 0) * uneven * CYL_PATTERN[this.cylIndex % 6]) / 20);
                lateBy = uneven * (p.pulseCylTime ?? 0) * (0.5 + 0.5 * CYL_PATTERN[(this.cylIndex + 2) % 6]) * periodS;
              }
              if (p.pulseFireJitter > 0) lateBy += uneven * this.random() * p.pulseFireJitter * periodS;
              if (p.pulseStrengthJitter > 0) cg *= 1 + uneven * (this.random() * 2 - 1) * p.pulseStrengthJitter;
            }
            this.playPulse(g, cycleRpm, gain * louder * (1 - revW) * cg, period, attack, p, 'low', lateBy, p.pulseModel ? this.modelFor(idleKinds[0]) : null);
          }
          if (revW > 0.001) {
            // Open throttle mostly plays revs rising, a shut one revs falling, where the bank has both.
            const rising = !this.byKind.decel || this.random() < smoothstep(0.08, 0.45, throttle);
            const kind = rising ? 'accel' : 'decel';
            // With pulseRevFollow, carry on to the firing after the last one while it's near enough the revs, so the
            // recording plays as one engine revving; a firing picked afresh each time, from anywhere, sounds gritty.
            const next = this.cursor.high?.next;
            const follow = next?.kind === kind && Math.abs(Math.log(next.rpm / cycleRpm)) < (p.pulseRevFollow ?? 0);
            // Steady here too, once the revs are past the firing last played, so a blend into real revs (the Hornet's) rings as well.
            const last = this.cursor.high;
            const steadyHigh = last ? (p.pulseSteady ?? 0) * smoothstep(1, 1.3, cycleRpm / (last.rpm || cycleRpm)) : 0;
            const stay = steadyHigh > 0 && this.random() < steadyHigh;
            this.playPulse(stay ? last : follow ? next : this.pick([kind], cycleRpm), cycleRpm, gain * louder * revW * p.pulseRevGain, period, attack, p, 'high');
          }
          return true;
        }
        const w = smoothstep(p.recBlendLo, p.recBlendHi, rpm);
        if (w < 0.999) {
          if (this.skip.low > 0) this.skip.low--;
          else this.playGrain(this.pickFor('low', idleKinds, cycleRpm), rpm, gain * (1 - w), 'low', ev.period, attack);
        }
        if (w > 0.001) {
          if (this.skip.high > 0) {
            this.skip.high--;
          } else {
            // The more throttle, the more likely a grain comes from revs rising rather than falling back.
            const rising = this.random() < smoothstep(0.08, 0.45, throttle);
            const kinds = rising ? ['accel', 'idle3', 'idle2'] : ['decel', 'idle3', 'idle2'];
            this.playGrain(this.pickFor('high', kinds, cycleRpm), rpm, gain * w * p.recRevGain, 'high', ev.period, attack);
          }
        } else {
          this.skip.high = 0;
        }
        return true;
      }
      case 'compression':
      case 'cough':
        return true; // covered by the crank loop and the shutdown recording
      case 'starterOn': {
        this.playOneshot('starterEngage', p.recStarterVolume);
        const engage = this.oneshots.starterEngage;
        const loop = this.oneshots.crankLoop;
        this.crankVoice = { pos: -(engage ? engage.len - 0.01 * sampleRate : 0), gain: 0, target: p.recStarterVolume, loop, engage };
        return true;
      }
      case 'handCrankOn':
        // The Tor's or Crag's starting handle: one clunk per swing, from its own recording.
        this.playOneshot('handCrank', p.recStarterVolume);
        return true;
      case 'starterOff':
      case 'caught':
        if (this.crankVoice) this.crankVoice.target = 0;
        const engaged = this.crankVoice?.engage ?? this.oneshots.starterEngage;
        for (const v of this.voices) if (v.start === engaged?.start) v.release = true;
        return ev.type === 'caught';
      case 'stalled':
        // A bank with a stall of its own (the Griffin's cold Carlton dying) plays it; the rest run down as for the key.
        this.playOneshot(this.oneshots.stall ? 'stall' : 'shutdown', p.recShutdownVolume);
        return true;
      case 'shutdown':
        this.playOneshot('shutdown', p.recShutdownVolume);
        return true;
      default:
        return false;
    }
  }

  /** Next output sample. */
  sample(state: EngineState): number {
    const d = this.data;
    let s = 0;
    let bare = 0;
    for (let k = this.voices.length - 1; k >= 0; k--) {
      const v = this.voices[k];
      const pos = v.pos;
      v.pos += v.rate;
      if (pos < 0) continue;
      if (pos >= v.len - 1) {
        this.voices.splice(k, 1);
        continue;
      }
      const i = Math.floor(pos);
      const f = pos - i;
      const src = v.data || d;
      const at = v.start + (v.base || 0);
      let x: number;
      // (A firing with a low-pass always has its fed count and last two outputs: playPulse sets them together.)
      if (v.lp && v.fed !== undefined && v.y0 !== undefined && v.y1 !== undefined) {
        // Every source sample up to the one after this read goes through the voice's low-pass, then the read is between two of them.
        const lp = v.lp;
        while (v.fed < i + 1) {
          v.fed++;
          v.y0 = v.y1;
          v.y1 = runChain(lp, src[at + v.fed] || 0);
        }
        x = v.y0 * (1 - f) + v.y1 * f;
      } else {
        x = src[at + i] * (1 - f) + src[at + i + 1] * f;
      }
      let w = Math.min(1, pos / v.fadeIn, (v.len - pos) / v.fadeOut);
      // (A one-shot has neither, so it is never held down.)
      if (v.attackGain !== undefined && v.attackLen !== undefined && v.attackGain !== 1 && pos < v.attackLen) {
        const k = pos / v.attackLen;
        w *= v.attackGain + (1 - v.attackGain) * k * k * (3 - 2 * k);
      }
      if (v.release) {
        v.releaseGain = (v.releaseGain ?? 1) * 0.9993;
        w *= v.releaseGain;
      }
      if (v.releaseIn !== undefined && v.releaseIn > 0 && --v.releaseIn === 0) v.releaseLeft = v.releaseLen;
      // (A voice crossfading out always has its fade's length: each that sets one sets the other.)
      if (v.releaseLeft && v.releaseLen) {
        // Crossfading out under the next grain (equal-power curve).
        w *= Math.sin((Math.PI / 2) * (v.releaseLeft / v.releaseLen));
        if (--v.releaseLeft <= 0) {
          this.voices.splice(k, 1);
          continue;
        }
      }
      if (v.bare) bare += x * v.gain * w;
      else s += x * v.gain * w;
    }
    this.bareOut = bare;

    // Starter loop, crossfaded at its seam, playing faster or slower with the cranking speed.
    const cv = this.crankVoice;
    const loop = cv?.loop;
    if (cv && loop) {
      this.crankSpeed += ((state.cranking ? state.rpm : 0) - this.crankSpeed) * 0.0001;
      // The starter loop follows the engine, not just the 'starterOff' event: if that never arrives the loop would otherwise
      // wind down to a slow crank and play on for ever.
      cv.off = state.cranking ? 0 : (cv.off ?? 0) + 1;
      if (cv.off > 0.25 * sampleRate) cv.target = 0;
      cv.gain += (cv.target - cv.gain) * (cv.target > cv.gain ? 0.004 : 0.0015);
      if (cv.pos < 0) {
        cv.pos += 1;
        cv.gain = 0;
      } else if (cv.gain > 0.0005 || cv.target > 0) {
        const rate = Math.min(1.3, Math.max(0.6, this.crankSpeed / loop.crankRpm || 1));
        const xf = Math.floor(0.03 * sampleRate);
        const len = loop.len;
        const i = Math.floor(cv.pos);
        let x = d[loop.start + i];
        if (i > len - xf) {
          const k = (i - (len - xf)) / xf;
          x = x * (1 - k) + d[loop.start + (i - (len - xf))] * k;
        }
        s += x * cv.gain * loop.gain;
        cv.pos += rate;
        if (cv.pos >= len) cv.pos -= len - xf;
      } else {
        this.crankVoice = null;
      }
    }
    return s;
  }
}

class EngineProcessor extends AudioWorkletProcessor {
  declare random: () => number;
  declare p: Params | null;
  declare queue: EngineEvent[];
  declare active: Active[];
  declare state: EngineState;
  declare rpm: number;
  declare throttle: number;
  declare pipe: Float32Array;
  declare pipeIdx: number;
  declare pipeLp: number;
  declare muffA: Biquad;
  declare muffB: Biquad;
  declare tone: Biquad;
  declare dcBlock: Biquad;
  declare intakeBp: Biquad;
  declare tickHp: Biquad;
  declare brushBp: Biquad;
  declare gearBp: Biquad;
  declare clatterBp: Biquad;
  declare gearPhase: number;
  declare starterPhase: number;
  declare crankPhase: number;
  declare starterGain: number;
  declare starterSpeed: number;
  declare starterDip: number;
  declare fanGain: number;
  declare fanLp: number;
  declare fanPhase: number;
  declare turboBoost: number;
  declare turboSurge: number;
  declare turboPhase: number;
  declare turboFlutterPhase: number;
  declare turboTick: number;
  declare turboAir: Biquad;
  declare blockCount: number;
  declare intakeIn?: number;
  declare tickIn?: number;
  declare recorded?: RecordedEngine;
  declare modelOut?: { key: string, filters: Float64Array } | null;
  declare warned?: boolean;
  declare pulseLow?: Biquad;
  declare pulseMid?: Biquad;
  declare pulseBoom?: Biquad;
  declare pulseDrone?: Biquad;
  declare modelLow?: Biquad;
  declare modelMid?: Biquad;

  constructor(options?: EngineOptions) {
    super();
    this.random = seeded(options?.processorOptions?.seed ?? 1); // a fixed one where nothing is handed it: the tests and the renders
    this.p = null;
    this.queue = []; // scheduled events, sorted by sample time
    this.active = []; // sounding exhaust events
    this.state = { rpm: 0, throttle: 0, roughness: 0, running: false, cranking: false };
    this.rpm = 0;
    this.throttle = 0;

    // Exhaust pipe: feedback delay line.
    this.pipe = new Float32Array(8192);
    this.pipeIdx = 0;
    this.pipeLp = 0;

    this.muffA = new Biquad();
    this.muffB = new Biquad();
    this.tone = new Biquad();
    this.dcBlock = new Biquad();
    this.intakeBp = new Biquad();
    this.tickHp = new Biquad();
    this.brushBp = new Biquad();
    this.gearBp = new Biquad();
    this.dcBlock.set('highpass', 28, 0.7, sampleRate);
    this.tickHp.set('highpass', 3500, 0.7, sampleRate);
    this.brushBp.set('bandpass', 3200, 2.5, sampleRate);
    this.gearBp.set('bandpass', 1300, 2.5, sampleRate);
    this.clatterBp = new Biquad();
    this.clatterBp.set('bandpass', 2200, 0.8, sampleRate);

    this.gearPhase = 0;
    this.starterPhase = 0;
    this.crankPhase = 0;
    this.starterGain = 0;
    this.starterSpeed = 0; // crank rpm as the starter sees it
    this.starterDip = 0;
    this.fanGain = 0; // the radiator fan's level, easing in and out
    this.fanLp = 0;
    this.fanPhase = 0;
    // The turbo (turboSample): its boost 0..1, what's left to flutter back with the throttle shut, and its whistle's phases.
    this.turboBoost = 0;
    this.turboSurge = 0;
    this.turboPhase = 0;
    this.turboFlutterPhase = 0;
    this.turboTick = 0;
    this.turboAir = new Biquad();
    this.blockCount = 0;

    this.port.onmessage = (e) => this.onMessage(e.data);
  }

  /**
   * A NaN anywhere in this engine sticks in its filters and pipe for good, and once it reaches the mix every other
   * sound goes silent too. Clear it out, say so once, and carry on. Returns the sample to output instead.
   */
  recover(where: string): number {
    for (const v of Object.values(this)) if (v instanceof Biquad) v.reset();
    this.pipe.fill(0);
    this.pipeLp = this.intakeIn = this.tickIn = this.fanLp = 0;
    this.turboBoost = this.turboSurge = 0;
    this.turboAir = new Biquad();
    this.active = [];
    this.modelOut = null;
    if (this.recorded) {
      this.recorded.voices = [];
      this.recorded.crankVoice = null;
    }
    if (!this.warned) {
      this.warned = true;
      this.port.postMessage({ warn: `Engine sound went NaN (${where}) and was reset` });
    }
    return 0;
  }

  onMessage(msg: { params?: Params, state?: EngineState, bank?: Bank, events?: EngineEvent[] }): void {
    if (msg.params) {
      this.p = msg.params;
      this.updateFilters();
    }
    if (msg.state) this.state = msg.state;
    if (msg.bank) this.recorded = new RecordedEngine(msg.bank, this.random);
    if (msg.events) {
      for (const ev of msg.events) {
        ev.sample = Math.max(currentFrame, Math.round(ev.time * sampleRate));
        this.queue.push(ev);
      }
      this.queue.sort((a, b) => a.sample - b.sample);
    }
  }

  updateFilters(): void {
    const p = this.params();
    this.muffA.set('bandpass', p.mufflerFreqA, p.mufflerQA, sampleRate);
    this.muffB.set('bandpass', p.mufflerFreqB, p.mufflerQB, sampleRate);
    this.intakeBp.set('bandpass', p.intakeFreq, 1.6, sampleRate);
  }

  // Event handling -----------------------------------------------------------

  /**
   * The tuning, which the page sends before anything plays: `process` waits for it, and everything else runs from there. JavaScript
   * read `this.p.x` and threw without it; this throws the same, naming it.
   */
  params(): Params {
    if (!this.p) throw new TypeError('the engine sound has no tuning yet');
    return this.p;
  }

  get useRecorded(): boolean {
    return !!this.recorded && (this.params().engineSound === 'recorded' || this.params().engineSound === 'pulse');
  }

  /** Plays the first event in the queue (the loops ask only while one is due). */
  next(): void {
    const ev = this.queue.shift();
    if (ev) this.trigger(ev);
  }

  trigger(ev: EngineEvent): void {
    const p = this.params();
    if (ev.type === 'state') {
      // Timed control changes, used for offline rendering.
      if (ev.state) this.state = ev.state;
      return;
    }
    if (this.useRecorded && this.recorded?.trigger(ev, p, this.rpm, this.throttle)) return;
    const sr = sampleRate;
    const rpm = Math.max(this.rpm, 150);
    const cycle = ((60 * (this.state.revsPerCycle ?? 2)) / rpm) * sr; // samples per firing cycle
    const throttle = this.throttle;
    // Pulses overlap more as revs rise; scale each one down so loudness grows
    // with revs and throttle without the sum running away.
    const density = Math.min(1, Math.pow(p.densityRefRpm / rpm, p.densityComp));
    const pressure = (p.pulseBase + p.throttlePressure * throttle) * density;
    switch (ev.type) {
      case 'fire':
      case 'sputter': {
        // No two combustion events are quite the same, even in a healthy engine.
        const vary = 1 + (this.random() - 0.5) * p.combustionJitter;
        const amp = ev.strength * pressure * vary * (ev.type === 'sputter' ? 0.6 : 1);
        // Harder pulses under load rasp more.
        this.addExhaust(amp, cycle, 1, p.turbulence * (1 + p.turbulenceThrottle * throttle));
        // Intake honk half a cycle later, and valve ticks.
        this.addIntake(amp, cycle * 0.5);
        this.addTick(cycle * 0.27);
        this.addTick(cycle * 0.73);
        break;
      }
      case 'overrunPop':
        // Unburnt fuel going off in the pipe on a closed throttle at speed (the engine model decides when).
        this.active.push({ kind: 'pop', age: -Math.round((0.004 + this.random() * 0.012) * sr), amp: p.popVolume * (0.5 + (ev.strength ?? 0.5)) });
        break;
      case 'spitBack':
        // A lean, cold engine's flame going back up the intake: a soft, wide 'whuff' from the airbox, not the pipe's sharp crack.
        this.active.push({ kind: 'spit', age: -Math.round(0.003 * sr), amp: p.spitVolume * (0.5 + (ev.strength ?? 0.5)), lp: 0 });
        break;
      case 'misfire':
        this.addExhaust(0.12 * pressure, cycle, 0.3, p.turbulence * 2);
        if (this.random() < p.popChance * 2) this.active.push({ kind: 'pop', age: -Math.round(0.01 * sr), amp: p.popVolume * 0.6 });
        break;
      case 'compression':
        // Air pushed through with no combustion: a breathy whoosh.
        this.addExhaust(ev.strength * 0.35, cycle, 0.15, 3);
        if (this.state.cranking) this.starterDip = 1;
        break;
      case 'cough':
        this.addExhaust(ev.strength, (120 / 500) * sr, 1, p.turbulence * 1.6);
        break;
      case 'starterOn':
        this.active.push({ kind: 'clunk', age: 0, amp: p.solenoidVolume });
        break;
      case 'starterClick':
        // A flat battery: the solenoid chatters and nothing turns.
        this.active.push({ kind: 'click', age: 0, amp: p.solenoidVolume * 0.9 });
        this.active.push({ kind: 'click', age: -Math.round(0.07 * sr), amp: p.solenoidVolume * 0.6 });
        break;
      case 'pink':
        // Pinking: a quick metallic rattle of pings, a little different each time.
        for (let k = 0; k < 2 + Math.floor(this.random() * 3); k++) {
          this.active.push({ kind: 'ping', age: -Math.round((k * 0.011 + this.random() * 0.006) * sr), amp: p.pingVolume * (0.5 + this.random() * 0.5), freq: 2600 + this.random() * 1400 });
        }
        break;
      case 'slap':
        // Piston slap: a hollow clack as the piston rocks across the bore, low and dull beside a tappet's tick.
        this.active.push({ kind: 'slap', age: 0, amp: p.slapVolume * (0.4 + 0.6 * (ev.strength ?? 0.5)) * (0.7 + this.random() * 0.6), freq: 340 + this.random() * 120 });
        break;
      case 'blow': {
        // An exhaust joint leaking: a sharp tick when it is a little, a soft chuff of gas as it gets worse (the event carries how bad it is just now).
        const bad = ev.strength ?? 0.5;
        const amp = p.blowVolume * (0.5 + 0.5 * bad) * (0.7 + this.random() * 0.6);
        if (this.random() < 0.3 + 0.6 * bad) this.active.push({ kind: 'chuff', age: 0, amp, freq: 150 + this.random() * 60 });
        else this.active.push({ kind: 'ping', age: 0, amp: amp * 1.6, freq: 1800 + this.random() * 900, ring: 0.7 });
        break;
      }
      case 'coolTick':
        // The metal contracting as it cools: one small, higher, ringing tick.
        this.active.push({ kind: 'ping', age: 0, amp: p.pingVolume * (0.35 + this.random() * 0.4), freq: 3600 + this.random() * 1800, ring: 2.2 });
        break;
      case 'starterOff':
      case 'ignitionOn':
      case 'ignitionOff':
        this.active.push({ kind: 'click', age: 0, amp: p.solenoidVolume * 0.45 });
        if (ev.type === 'ignitionOn') this.active.push({ kind: 'pump', age: 0, amp: 0.012 });
        break;
      default:
    }
  }

  /** The radiator fan: a soft rush of air with a faint motor hum, easing in and out as it cuts in and out. */
  fanSample(): number {
    const target = this.state.fan ? 1 : 0;
    this.fanGain += (target - this.fanGain) * (1 / (0.6 * sampleRate));
    if (this.fanGain < 0.0005 && !target) return 0;
    this.fanLp += 0.12 * (this.random() * 2 - 1 - this.fanLp);
    this.fanPhase += (TWO_PI * (170 + 40 * this.fanGain)) / sampleRate;
    if (this.fanPhase > TWO_PI * 1000) this.fanPhase -= TWO_PI * 1000;
    return this.fanGain * this.params().fanVolume * (this.fanLp * 1.6 + 0.25 * Math.sin(this.fanPhase));
  }

  /**
   * A turbocharger, for the engines that have one (turboVolume above 0). The boost it heads for rises with the revs (from
   * turboFromRpm to turboFullRpm) and more with the throttle open, and it gets there a moment behind (turboSpoolUp seconds) and
   * runs down slower than it spools (turboSpoolDown). It whistles, the pitch rising with the boost, over a rush of air; shut the
   * throttle with boost up and, with no blow-off valve on an old diesel, the air chatters back through the compressor (turboFlutter).
   */
  turboSample(): number {
    const p = this.params();
    if (!(p.turboVolume > 0)) return 0;
    const sr = sampleRate;
    const st = this.state;
    const demand = st.running ? smoothstep(p.turboFromRpm, p.turboFullRpm, this.rpm) * (0.2 + 0.8 * this.throttle) : 0;
    const rising = demand > this.turboBoost;
    this.turboBoost += (demand - this.turboBoost) / (Math.max(0.05, rising ? p.turboSpoolUp : p.turboSpoolDown) * sr);
    const b = this.turboBoost;
    // Boost left over with the throttle shut is what flutters back.
    this.turboSurge += ((!rising && this.throttle < 0.2 ? Math.max(0, b - demand) : 0) - this.turboSurge) * (1 / (0.05 * sr));
    if (b < 0.0005 && this.turboSurge < 0.0005) return 0;
    const f = p.turboMinHz + (p.turboMaxHz - p.turboMinHz) * b;
    this.turboPhase += (TWO_PI * f * (1 + 0.004 * Math.sin(this.turboPhase * 0.0009))) / sr;
    if (this.turboPhase > TWO_PI * 1000) this.turboPhase -= TWO_PI * 1000;
    const whistle = Math.sin(this.turboPhase) + 0.3 * Math.sin(2.003 * this.turboPhase);
    if ((this.turboTick++ & 63) === 0) this.turboAir.set('bandpass', 0.6 * f, 0.9, sr);
    const air = this.turboAir.run(this.random() * 2 - 1);
    // The flutter: the air in bursts at about 14 a second, fading as the boost goes.
    this.turboFlutterPhase += (TWO_PI * 14) / sr;
    const flutter = this.turboSurge * Math.max(0, Math.sin(this.turboFlutterPhase)) ** 3 * air * 3;
    return p.turboVolume * (b * b * (0.5 * whistle + p.turboHiss * air) + p.turboFlutter * flutter);
  }

  addExhaust(amp: number, cycleSamples: number, blow: number, turbulence: number): void {
    const sr = sampleRate;
    // The exhaust valve is open for roughly a third of the cycle.
    const open = Math.min(cycleSamples * 0.33, 0.06 * sr);
    this.active.push({ kind: 'exhaust', age: 0, amp, open, blow, turbulence, life: Math.max(open, 0.012 * sr) });
  }

  addIntake(amp: number, delay: number): void {
    this.active.push({ kind: 'intake', age: -Math.round(delay), amp: amp * this.params().intakeVolume * (0.25 + this.throttle) });
  }

  addTick(delay: number): void {
    this.active.push({ kind: 'tick', age: -Math.round(delay), amp: this.params().valveTickVolume });
  }

  // Synthesis ----------------------------------------------------------------

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0][0];
    if (!out) return true;
    const p = this.p;
    if (!p) {
      out.fill(0);
      return true;
    }
    const sr = sampleRate;
    const n = out.length;
    const st = this.state;
    if (this.useRecorded) return this.processRecorded(out, n, st);

    // Smooth control values once per block.
    this.rpm += (st.rpm - this.rpm) * 0.25;
    this.throttle += (st.throttle - this.throttle) * 0.2;
    const rpmNorm = Math.min(1, this.rpm / 8500);
    const loud = st.loud || 0;
    if ((this.blockCount++ & 7) === 0) {
      this.tone.set('lowpass', (p.toneBase + p.toneRpm * this.rpm + p.toneThrottle * this.throttle) * (1 + p.silencerBright * (st.loud || 0)), 0.75, sr);
    }

    const pipeDelay = Math.min(8000, Math.max(8, Math.round(((2 * p.pipeLength) / 343) * sr)));
    const reflection = -p.pipeReflection;
    const damp = p.pipeDamping;
    const blowRise = 0.0004 * sr;
    const blowTau = p.blowdownMs * 0.001 * sr;
    const gearHz = (this.rpm / 60) * p.gearTeeth;
    const gearAmp = st.running ? p.gearWhineVolume * rpmNorm : 0;

    // Starter target: follows the engine's crank speed, sagging after each compression stroke.
    const starterTarget = st.cranking ? 1 : 0;
    const crankRpm = st.cranking ? st.rpm : 0;

    for (let i = 0; i < n; i++) {
      const frame = currentFrame + i;
      while (this.queue.length && this.queue[0].sample <= frame) this.next();

      // Exhaust excitation and the extras.
      let exc = 0;
      let dry = 0;
      for (let k = this.active.length - 1; k >= 0; k--) {
        const e = this.active[k];
        const a = e.age++;
        if (a < 0) continue;
        let v = 0;
        let done = false;
        switch (e.kind) {
          case 'exhaust': {
            // Sharp blowdown as the valve cracks open, then a falling flow.
            const blow = (1 - Math.exp(-a / blowRise)) * Math.exp(-a / blowTau);
            const t = a / e.open;
            const flow = t < 1 ? (1 - t) * (1 - t) * 0.35 : 0;
            const noise = this.random() * 2 - 1;
            v = e.amp * (e.blow * blow + flow + noise * e.turbulence * (0.5 * blow + flow) * 0.5);
            exc += v;
            done = a > e.life && a > 8 * blowTau;
            break;
          }
          case 'pop': {
            const env = Math.exp(-a / (0.003 * sr));
            exc += e.amp * (this.random() * 2 - 1) * env * 2 + e.amp * env;
            done = a > 0.03 * sr;
            break;
          }
          case 'spit': {
            const env = Math.min(1, a / (0.004 * sr)) * Math.exp(-a / (0.035 * sr));
            e.lp += ((this.random() * 2 - 1) - e.lp) * 0.18;
            dry += e.amp * env * (e.lp * 2.2 + Math.sin((TWO_PI * 130 * a) / sr) * 0.5);
            done = a > 0.2 * sr;
            break;
          }
          case 'intake': {
            const env = Math.exp(-a / (0.006 * sr));
            this.intakeIn = (this.intakeIn || 0) + (this.random() * 2 - 1) * e.amp * env;
            done = a > 0.04 * sr;
            break;
          }
          case 'tick': {
            const env = Math.exp(-a / (0.00025 * sr));
            this.tickIn = (this.tickIn || 0) + (this.random() * 2 - 1) * e.amp * env;
            done = a > 0.004 * sr;
            break;
          }
          case 'slap': {
            const env = Math.exp(-a / (0.009 * sr));
            dry += e.amp * env * (Math.sin((TWO_PI * e.freq * a) / sr) + (a < 0.0012 * sr ? (this.random() * 2 - 1) * 0.7 : 0));
            done = a > 0.06 * sr;
            break;
          }
          case 'chuff': {
            // A puff of gas past the joint: a burst of noise with a soft low thud under it, gone in about 30 ms.
            const env = Math.exp(-a / (0.008 * sr));
            dry += e.amp * env * ((this.random() * 2 - 1) * 0.8 + Math.sin((TWO_PI * e.freq * a) / sr));
            done = a > 0.04 * sr;
            break;
          }
          case 'clunk': {
            const env = Math.exp(-a / (0.035 * sr));
            dry += e.amp * (Math.sin((TWO_PI * 85 * a) / sr) * env + (a < 0.003 * sr ? (this.random() * 2 - 1) * 0.6 : 0));
            done = a > 0.25 * sr;
            break;
          }
          case 'click': {
            const env = Math.exp(-a / (0.0015 * sr));
            dry += e.amp * (this.random() * 2 - 1) * env;
            done = a > 0.02 * sr;
            break;
          }
          case 'ping': {
            const env = Math.exp(-a / ((0.004 * (e.ring ?? 1)) * sr));
            dry += e.amp * env * (Math.sin((TWO_PI * e.freq * a) / sr) + 0.3 * (this.random() * 2 - 1) * (a < 0.0015 * sr ? 1 : 0));
            done = a > 0.05 * sr;
            break;
          }
          case 'pump': {
            const env = Math.min(1, a / (0.04 * sr)) * (a < 0.7 * sr ? 1 : Math.max(0, 1 - (a - 0.7 * sr) / (0.2 * sr)));
            dry += e.amp * env * (Math.sin((TWO_PI * 1450 * a) / sr) + 0.3 * (this.random() * 2 - 1));
            done = a > 0.9 * sr;
            break;
          }
          default:
            done = true;
        }
        if (done) this.active.splice(k, 1);
      }

      // Exhaust pipe: what comes back from the open end, inverted and dulled.
      const idx = this.pipeIdx;
      const back = this.pipe[(idx - pipeDelay + 8192) & 8191];
      this.pipeLp += damp * (back - this.pipeLp);
      const pipeOut = exc + reflection * this.pipeLp;
      this.pipe[idx] = pipeOut;
      this.pipeIdx = (idx + 1) & 8191;

      // Silencer: two fixed resonances blended with the pipe sound, then a load-dependent tone filter.
      const silenced =
        pipeOut * p.mufflerDirect + this.muffA.run(pipeOut) * p.mufflerGainA + this.muffB.run(pipeOut) * p.mufflerGainB;
      let s = this.tone.run(silenced) * p.exhaustVolume * (1 + p.silencerLoud * loud);

      // Intake honk and valve ticks.
      s += this.intakeBp.run(this.intakeIn || 0);
      s += this.tickHp.run(this.tickIn || 0);
      this.intakeIn = 0;
      this.tickIn = 0;

      // Mechanical clatter bed: valvetrain and piston noise, louder with revs.
      if (st.running) s += this.clatterBp.run(this.random() * 2 - 1) * p.mechVolume * (0.3 + rpmNorm);

      // Primary gear whine, faint.
      this.gearPhase += (TWO_PI * gearHz) / sr;
      if (this.gearPhase > TWO_PI) this.gearPhase -= TWO_PI;
      s += Math.sin(this.gearPhase) * gearAmp;

      // Starter motor.
      this.starterGain += (starterTarget - this.starterGain) * (starterTarget ? 0.0015 : 0.0004);
      this.starterDip *= 1 - 1 / (0.09 * sr);
      const targetSpeed = crankRpm > 0 ? crankRpm * (1 - p.starterDip * this.starterDip) : 0;
      this.starterSpeed += (targetSpeed - this.starterSpeed) * (targetSpeed > this.starterSpeed ? 0.0008 : 0.0002);
      if (this.starterGain > 0.0005) {
        const motorHz = (this.starterSpeed / 60) * p.starterRatio;
        this.starterPhase += (TWO_PI * motorHz) / sr;
        if (this.starterPhase > TWO_PI * 1000) this.starterPhase -= TWO_PI * 1000;
        this.crankPhase += (TWO_PI * (this.starterSpeed / 60) * p.starterGearTeeth) / sr;
        if (this.crankPhase > TWO_PI * 1000) this.crankPhase -= TWO_PI * 1000;
        const ph = this.starterPhase;
        // Armature whine with commutator ripple, brush hiss and gear mesh rattle.
        const whine =
          (Math.sin(ph) * 0.5 + Math.sin(2 * ph) * 0.3 + Math.sin(3 * ph) * 0.18 + Math.sin(7 * ph) * 0.1) *
          (1 + 0.4 * Math.sin(p.commutatorSegments * ph));
        const brush = this.brushBp.run(this.random() * 2 - 1) * p.starterBrush;
        const mesh = this.gearBp.run((this.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(this.crankPhase))) * p.starterMesh;
        const speedNorm = Math.min(1.2, this.starterSpeed / 300);
        s += this.starterGain * p.starterVolume * (whine * 0.35 * speedNorm + brush * speedNorm + mesh);
      }

      s += dry + this.fanSample() + this.turboSample();
      s = this.dcBlock.run(s);
      out[i] = Math.tanh(s * p.drive) / Math.max(1, Math.tanh(p.drive));
      if (out[i] !== out[i]) out[i] = this.recover('synth');
    }
    return true;
  }

  /** Recorded-engine path: grains and loops, plus the synthesised relay clicks. */
  processRecorded(out: Float32Array, n: number, st: EngineState): boolean {
    const p = this.params();
    // Only called with a bank (useRecorded); JavaScript threw without one, and this throws the same, naming it.
    const recorded = this.recorded;
    if (!recorded) throw new TypeError('the engine sound has no recorded bank yet');
    const sr = sampleRate;
    this.rpm += (st.rpm - this.rpm) * 0.25;
    this.throttle += (st.throttle - this.throttle) * 0.2;
    const pulse = p.engineSound === 'pulse';
    if ((this.blockCount++ & 7) === 0) {
      const tone = pulse ? p.pulseTone : p.recToneClosed + (p.recToneOpen - p.recToneClosed) * this.throttle;
      this.tone.set('lowpass', tone * (1 + p.silencerBright * (st.loud || 0)), 0.7, sr);
    }
    const drive = 1 + p.pulseDrive * this.throttle;
    // The pulse model's bare copy of the idle, made a little each block, and its resonances to put back on the firings played from it.
    recorded.work(8192);
    const model = pulse && p.pulseModel ? recorded.modelNow : null;
    if (model && this.modelOut?.key !== model.key) {
      this.modelOut = {
        key: model.key,
        filters: filterChain(model.peaks.map((pk) => {
          const b = new Biquad();
          b.set('peaking', pk.f, pk.q, sr, pk.g);
          return b;
        })),
      };
    }
    const resonances = model ? (this.modelOut?.filters ?? null) : null;
    // The pulse sound's EQ, made the first time it plays (all four, or none for the recorded and synth sounds).
    const pulseLow = pulse ? (this.pulseLow ??= new Biquad()) : null;
    const pulseMid = pulse ? (this.pulseMid ??= new Biquad()) : null;
    const pulseBoom = pulse ? (this.pulseBoom ??= new Biquad()) : null;
    const pulseDrone = pulse ? (this.pulseDrone ??= new Biquad()) : null;
    if (pulseLow && pulseMid && pulseBoom && pulseDrone) {
      if ((this.blockCount & 7) === 1) {
        // The EQ makes idle firings sound like revs; real rev firings blended in already do.
        const rev = smoothstep(p.pulseRefRpm, p.pulseRefRpm + p.pulseEqRange, this.rpm) * (1 - (recorded.pulseRevBlend(p, this.rpm) ?? 0));
        pulseLow.set('lowshelf', 160, 0.7, sr, -p.pulseLowCut * rev);
        pulseMid.set('peaking', p.pulseMidFreq, p.pulseMidQ, sr, p.pulseMidBoost * rev);
        // pulseModelEq: that share of the same EQ on the model's firings too (0 leaves them with only their own resonances).
        if (p.pulseModelEq > 0) {
          this.modelLow ??= new Biquad();
          this.modelMid ??= new Biquad();
          this.modelLow.set('lowshelf', 160, 0.7, sr, -p.pulseLowCut * rev * p.pulseModelEq);
          this.modelMid.set('peaking', p.pulseMidFreq, p.pulseMidQ, sr, p.pulseMidBoost * rev * p.pulseModelEq);
        }
        // A recording made on the machine can carry its body's boom; take it out at every rpm.
        if (p.pulseBoomCut > 0) pulseBoom.set('peaking', p.pulseBoomFreq, 1.4, sr, -p.pulseBoomCut);
        // A big-bore exhaust's drone: a boost low down, fullest at idle and easing to half of it as the revs rise.
        if (p.pulseDrone > 0) pulseDrone.set('peaking', p.pulseDroneFreq, 1.1, sr, p.pulseDrone * (1 - 0.5 * smoothstep(p.pulseRefRpm, p.pulseRefRpm * 3, this.rpm)));
      }
    }
    // The model's share of the EQ, made together the first time pulseModelEq is set.
    const modelLow = this.modelLow;
    const modelMid = this.modelMid;
    for (let i = 0; i < n; i++) {
      const frame = currentFrame + i;
      while (this.queue.length && this.queue[0].sample <= frame) this.next();
      let dry = 0;
      for (let k = this.active.length - 1; k >= 0; k--) {
        const e = this.active[k];
        const a = e.age++;
        if (a < 0) continue;
        let done = true;
        if (e.kind === 'click') {
          dry += e.amp * (this.random() * 2 - 1) * Math.exp(-a / (0.0015 * sr));
          done = a > 0.02 * sr;
        } else if (e.kind === 'pop') {
          // The recorded engine has no pipe to ring in, so a pop is a sharp crack with a short thump under it.
          const env = Math.exp(-a / (0.003 * sr));
          dry += e.amp * 0.5 * ((this.random() * 2 - 1) * env * 1.4 + Math.sin((TWO_PI * 90 * a) / sr) * Math.exp(-a / (0.012 * sr)));
          done = a > 0.06 * sr;
        } else if (e.kind === 'spit') {
          const env = Math.min(1, a / (0.004 * sr)) * Math.exp(-a / (0.035 * sr));
          e.lp += ((this.random() * 2 - 1) - e.lp) * 0.18;
          dry += e.amp * env * (e.lp * 2.2 + Math.sin((TWO_PI * 130 * a) / sr) * 0.5);
          done = a > 0.2 * sr;
        } else if (e.kind === 'ping') {
          const env = Math.exp(-a / (0.004 * (e.ring ?? 1) * sr));
          dry += e.amp * env * (Math.sin((TWO_PI * e.freq * a) / sr) + 0.3 * (this.random() * 2 - 1) * (a < 0.0015 * sr ? 1 : 0));
          done = a > 0.05 * sr;
        } else if (e.kind === 'pump') {
          const env = Math.min(1, a / (0.04 * sr)) * (a < 0.7 * sr ? 1 : Math.max(0, 1 - (a - 0.7 * sr) / (0.2 * sr)));
          dry += e.amp * env * (Math.sin((TWO_PI * 1450 * a) / sr) + 0.3 * (this.random() * 2 - 1));
          done = a > 0.9 * sr;
        }
        if (done) this.active.splice(k, 1);
      }
      let x = recorded.sample(st);
      if (pulseLow && pulseMid && pulseBoom && pulseDrone) {
        // As revs rise the firings merge: less of the deep thump, more mid-range rasp. Not on firings from the model's bare pulses,
        // which get the recording's own resonances back instead, fixed whatever the revs, and shorten their bursts to rise in pitch.
        x = pulseMid.run(pulseLow.run(x));
        let bare = resonances ? runChain(resonances, recorded.bareOut) : recorded.bareOut;
        if (p.pulseModelEq > 0 && modelLow && modelMid) bare = modelMid.run(modelLow.run(bare));
        x = (x + bare) * drive;
        if (p.pulseBoomCut > 0) x = pulseBoom.run(x);
        if (p.pulseDrone > 0) x = pulseDrone.run(x);
      }
      const s = this.tone.run(x) * (1 + p.silencerLoud * (st.loud || 0)) + dry + this.fanSample() + this.turboSample();
      out[i] = Math.tanh(s);
      if (out[i] !== out[i]) out[i] = this.recover('recorded');
    }
    return true;
  }
}

registerProcessor('engine-processor', EngineProcessor);
