// Everything a quad sounds like besides its engine: tyres on grass, the dirt
// track, mud and puddles, the suspension knocking over bumps and thudding down
// after a jump, the racks rattling, and wind in the rider's ears.
//
// Continuous sounds are noise through native filters (cheap, no per-sample
// JavaScript): a low rolling rumble, a grass swish, gravel grit (a loop of
// random clicks played faster the faster the wheels turn) and a water wash.
// Mud is recorded squelches fired off at a rate that rises with speed. Knocks
// and rattles are synthesised once at load; splashes and thuds into dirt are
// CC0 recordings cut by tools/slice_ride_audio.py. Every quad's ride sounds go
// through the same path as its engine (propagation.ts), so they pass by with
// the same Doppler shift.

import { squealLevel, slipAngle, DEFAULT_SQUEAL_PARAMS } from '../vehicle/tyreSqueal.ts';
import { hornVoice } from '../npc/horns.ts';
import { RideEvents, createSurfaceSampler, type RideEvent, type SurfaceWorld } from './rideEvents.ts';
import { gridRumble } from '../world/cattleGrid.ts';
import { doorSamples, DOOR_PROFILES } from './doorSamples.ts';
import { SoundPath, type PathHub } from './propagation.ts';
import { bearingHum, humSource } from './bearingHum.ts';
import { built, liveContext, type Where } from './soundHub.ts';
import type { DEFAULT_SOUND_PARAMS } from './audioParams.ts';
import type { Random } from '../core/saveData.ts';
import type { Chances } from '../core/random.ts';

const TWO_PI = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** The five surfaces the tyre sounds know, as shares. */
type TyreSurface = { grass: number, dirt: number, mud: number, water: number, tarmac: number };

/** A slice of the recorded ride sounds: where it starts in the file and how long it runs. */
interface Clip { start: number; dur: number }

/** The buffers every quad shares, made once per AudioContext (`rideBuffers`). */
export interface RideBuffers {
  white: AudioBuffer;
  brown: AudioBuffer;
  grit: AudioBuffer;
  knocks: AudioBuffer[];
  rattles: AudioBuffer[];
  grinds: AudioBuffer[];
  recorded: { buffer: AudioBuffer, clips: Record<string, Clip[] | undefined> } | null;
  loading?: Promise<void>;
}

/** The door noises, `doors[profile][what]` a list of buffers. */
export type DoorBuffers = Record<string, Record<string, AudioBuffer[]>>;

/** The hub as the ride sounds read it: the sound tuning, and the shared buffers it keeps once made. */
export interface RideHub extends PathHub {
  params: typeof DEFAULT_SOUND_PARAMS;
  chance: Chances;
  rideBuffers?: RideBuffers;
  doorBuffers?: DoorBuffers;
}

// Shared buffers ---------------------------------------------------------------

function makeBuffer(ctx: BaseAudioContext, seconds: number, fill: (d: Float32Array, sr: number) => void): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  fill(buf.getChannelData(0), ctx.sampleRate);
  return buf;
}

function whiteNoise(d: Float32Array, random: Random): void {
  for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
}

function brownNoise(d: Float32Array, random: Random): void {
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
    d[i] = last * 3.5;
  }
}

/** Sparse random clicks, mostly tiny with the odd bigger stone: gravel under a tyre. */
function gritNoise(d: Float32Array, sr: number, random: Random): void {
  const add = (at: number, len: number, amp: number, tau: number): void => {
    for (let k = 0; k < len && at + k < d.length; k++) d[at + k] += amp * (random() * 2 - 1) * Math.exp(-k / tau);
  };
  let t = 0;
  while (t < d.length) {
    t += Math.floor((-Math.log(1 - random()) / 260) * sr);
    const r = random();
    add(t, Math.floor(0.003 * sr), 0.25 + r * r * r * 1.2, (0.0003 + random() * 0.0008) * sr);
  }
  // Bigger stones crunching, duller and less often.
  t = 0;
  while (t < d.length) {
    t += Math.floor((-Math.log(1 - random()) / 25) * sr);
    let lp = 0;
    const len = Math.floor(0.012 * sr);
    const amp = 0.4 + random() * 0.8;
    for (let k = 0; k < len && t + k < d.length; k++) {
      lp += 0.25 * ((random() * 2 - 1) - lp);
      d[t + k] += amp * lp * Math.exp(-k / (0.003 * sr));
    }
  }
  // Loop seam: fade the last few ms into the start.
  const xf = Math.floor(0.005 * sr);
  for (let k = 0; k < xf; k++) d[d.length - xf + k] *= 1 - k / xf;
}

/** A suspension knock: a low thump that drops in pitch, a dull clunk and a hint of metal. */
function knockSound(d: Float32Array, sr: number, random: Random): void {
  const f0 = 80 + random() * 40;
  const f1 = 45 + random() * 15;
  const clunkF = 350 + random() * 400;
  const metalF = 1600 + random() * 1400;
  let phase = 0;
  let lp = 0;
  let bp1 = 0;
  let bp2 = 0;
  const w = (TWO_PI * clunkF) / sr;
  const r = 0.985;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    const f = f1 + (f0 - f1) * Math.exp(-t / 0.03);
    phase += (TWO_PI * f) / sr;
    const attack = Math.min(1, t / 0.0015);
    const thump = Math.sin(phase) * attack * Math.exp(-t / 0.05);
    // Clunk: noise through a two-pole resonator.
    const n = random() * 2 - 1;
    const y = n * (1 - r) + 2 * r * Math.cos(w) * bp1 - r * r * bp2;
    bp2 = bp1;
    bp1 = y;
    const clunk = y * 6 * Math.exp(-t / 0.012);
    lp += 0.3 * (n - lp);
    const metal = Math.sin(TWO_PI * metalF * t) * Math.exp(-t / 0.02) * 0.06 + (n - lp) * Math.exp(-t / 0.002) * 0.15;
    d[i] = 0.8 * thump + 0.5 * clunk + metal;
  }
}

/**
 * A gear crunched: dog teeth skating over each other. A burst of hard metal clicks at a tooth rate that slows as the shafts drag each other
 * down, through a ringing resonance (the gearbox casing), over a gritty rasp, all gone in about a third of a second. Fills `d` in place.
 */
export function grindSound(d: Float32Array, sr: number, random: Random): void {
  const rate0 = 260 + random() * 120; // tooth clashes a second at the start
  const ringF = 1100 + random() * 900; // the casing's ring
  const w = (TWO_PI * ringF) / sr;
  const r = 0.992;
  let bp1 = 0;
  let bp2 = 0;
  let next = 0;
  let click = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.11);
    if (i >= next) {
      click = 0.6 + random() * 0.4;
      next = i + Math.floor(sr / (rate0 * Math.exp(-t / 0.25)));
    }
    const n = random() * 2 - 1;
    const hit = click * n;
    click *= 0.86; // each clash is a few samples of hard noise
    const y = hit * (1 - r) + 2 * r * Math.cos(w) * bp1 - r * r * bp2;
    bp2 = bp1;
    bp1 = y;
    d[i] = env * (0.7 * hit + 9 * y + 0.12 * n);
  }
}

/** Racks and bodywork rattling: a handful of quick, ringing ticks. */
function rattleSound(d: Float32Array, sr: number, random: Random): void {
  const ticks = 3 + Math.floor(random() * 4);
  let at = 0;
  for (let k = 0; k < ticks; k++) {
    const amp = (1 - k / (ticks + 1)) * (0.5 + random() * 0.5);
    const fa = 1800 + random() * 3200;
    const fb = fa * (1.3 + random() * 0.9);
    const tau = (0.004 + random() * 0.01) * sr;
    const start = Math.floor(at);
    for (let i = 0; start + i < d.length && i < tau * 6; i++) {
      const e = Math.exp(-i / tau);
      d[start + i] += amp * e * (0.6 * Math.sin((TWO_PI * fa * i) / sr) + 0.3 * Math.sin((TWO_PI * fb * i) / sr) + (i < 0.0006 * sr ? (random() * 2 - 1) * 0.6 : 0));
    }
    at += (0.012 + random() * 0.04) * sr;
  }
}

/** The door noises, three takes of each so a run of them is not the same one twice: `doors[profile][what]` is a list of buffers. Made behind the start card (loadSounds.ts). */
export function doorBuffers(hub: RideHub): DoorBuffers {
  if (hub.doorBuffers) return hub.doorBuffers;
  const ctx = liveContext(hub);
  const b: DoorBuffers = {};
  for (const [name, prof] of Object.entries(DOOR_PROFILES)) {
    const kinds: Record<string, AudioBuffer[]> = {};
    b[name] = kinds;
    for (const what of ['open', 'shut', 'slam', 'stop']) {
      kinds[what] = [1, 2, 3].map((seed) => {
        const samples = doorSamples(ctx.sampleRate, what, prof, seed);
        const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buf.copyToChannel(samples, 0);
        return buf;
      });
    }
  }
  hub.doorBuffers = b;
  return b;
}

/** The ride bank's index (public/audio/ride.json): the file and its clips by kind. */
function isRideBank(x: unknown): x is { file: string, clips: Record<string, Clip[] | undefined> } {
  return typeof x === 'object' && x !== null && 'file' in x && 'clips' in x && typeof x.file === 'string' && typeof x.clips === 'object' && x.clips !== null;
}

/** Buffers every quad shares, made once per AudioContext. */
export function rideBuffers(hub: RideHub): RideBuffers {
  if (hub.rideBuffers) return hub.rideBuffers;
  const ctx = liveContext(hub);
  const variants = (n: number, seconds: number, fill: (d: Float32Array, sr: number) => void): AudioBuffer[] =>
    Array.from({ length: n }, () => makeBuffer(ctx, seconds, fill));
  const random = hub.chance('rideBuffers');
  const b: RideBuffers = {
    white: makeBuffer(ctx, 2, (d) => whiteNoise(d, random)),
    brown: makeBuffer(ctx, 4, (d) => brownNoise(d, random)),
    grit: makeBuffer(ctx, 2, (d, sr) => gritNoise(d, sr, random)),
    knocks: variants(6, 0.3, (d, sr) => knockSound(d, sr, random)),
    rattles: variants(6, 0.3, (d, sr) => rattleSound(d, sr, random)),
    grinds: variants(4, 0.36, (d, sr) => grindSound(d, sr, random)),
    recorded: null, // { buffer, clips: { squelch, splash, slosh, thud, crunch } } once loaded
  };
  hub.rideBuffers = b;
  const base = import.meta.env?.BASE_URL ?? '/';
  b.loading = fetch(`${base}audio/ride.json`)
    .then((r) => r.json())
    .then(async (bank: unknown) => {
      // The bank is the game's own file: one that isn't one reads as it did, a missing file to fetch and nothing recorded.
      const file = isRideBank(bank) ? bank.file : undefined;
      const data = await (await fetch(base + file)).arrayBuffer();
      b.recorded = { buffer: await ctx.decodeAudioData(data), clips: isRideBank(bank) ? bank.clips : {} };
    })
    .catch((err: unknown) => console.warn('Recorded ride sounds unavailable', err));
  return b;
}

// Per quad -------------------------------------------------------------------

/** A wheel's contact with the ground, as Rapier's vehicle controller reports it. */
interface RideVehicle {
  wheelIsInContact(i: number): boolean;
  wheelContactPoint(i: number): { x: number, z: number } | null;
  wheelSuspensionLength(i: number): number | null;
}

/** A cattle grid: where its bars are, and their spacing (world/cattleGrid.js). */
interface RideGrid { onGrid(x: number, z: number): boolean; pitch: number }

/** The quad as its ride sounds read it (vehicle/quad.ts). */
export interface RideQuad {
  physics: { vehicle: RideVehicle, body: { linvel(): { x: number, y: number, z: number } }, traction?: { spin?: number } | null };
  speed: number;
  position: Where;
  yaw: number;
  rider?: unknown;
  brake?: number;
  brakes?: { takeClunk(): boolean } | null;
  faults: {
    started: { bearing?: boolean };
    wheelOf: Record<string, number>; // (the bearing's, among the other faults kept on a wheel)
    levels: Record<string, number>;
    takeSlap(): number;
    takeJump(): boolean;
  };
  layout: { wheels: readonly { x: number, z: number }[] };
  quirks: { squeal(brake: number | undefined, speed: number): number };
  takeDoorSounds(): { heavy?: boolean, what: string, strength: number }[];
  takeIceHits(): string[];
  takeGrinds?(): number;
}

/** What a quad unit gives its ride sounds: the quad, its engine's sound path and tuning, its shakes, and its spec (for the horn). */
export interface RideUnit {
  quad: RideQuad;
  audio: { path: SoundPath | null, params: { refDistance: number, rolloff: number }, onBoard?: boolean };
  vibration: { params: { groundGain: number, gridMaxRate: number, gridGain: number, gridFullSpeed: number }, jolts?: number[] | null };
  spec: object;
}

/** The world as the ride sounds read it: the ground under the wheels, and the cattle grids. */
export interface RideWorld extends SurfaceWorld {
  cattleGrid?: RideGrid | null;
  gridNear?(x: number, z: number): RideGrid | null;
  squealParams?: typeof DEFAULT_SQUEAL_PARAMS;
}

/** A quad's horn: two buzzy tones, how loud, how much buzz and how bright (npc/horns.ts). */
interface HornVoice { freqs: number[]; level: number; buzz: number; bright: number }

/** One quad's tyre, suspension and splash sounds, fed into its engine's sound path. */
export class RideAudio {
  declare hub: RideHub;
  declare random: Random;
  declare unit: RideUnit;
  declare surfaceAt: (x: number, z: number) => TyreSurface;
  declare world: RideWorld;
  declare grid: RideGrid | null;
  declare gridShare: number;
  declare gridTimer: number;
  declare events: RideEvents;
  declare surface: TyreSurface;
  declare contact: number;
  declare wheelSurface: TyreSurface[];
  declare squealParams: typeof DEFAULT_SQUEAL_PARAMS;
  declare humPhase: number;
  declare surfaceTimer: number;
  declare squelchTimer: number;
  declare sloshTimer: number;
  declare flutter: number;
  declare lastSplash: number;
  declare built: boolean;
  declare buffers?: RideBuffers;
  declare out?: GainNode;
  declare gritSource?: AudioBufferSourceNode;
  declare rollFilter?: BiquadFilterNode;
  declare rollGain?: GainNode;
  declare grassFilter?: BiquadFilterNode;
  declare grassGain?: GainNode;
  declare gritFilter?: BiquadFilterNode;
  declare gritGain?: GainNode;
  declare crunchFilter?: BiquadFilterNode;
  declare crunchGain?: GainNode;
  declare waterFilter?: BiquadFilterNode;
  declare waterGain?: GainNode;
  declare hornOn?: boolean;
  declare hornGain?: GainNode;
  declare hornLevel?: number;
  declare humPath?: SoundPath;
  declare humGain?: GainNode;
  declare humOscs?: { o: OscillatorNode, ratio: number }[];
  declare squealGain?: GainNode;
  declare squealTone?: BiquadFilterNode;
  declare squealOscs?: OscillatorNode[];
  declare tyreSquealGain?: GainNode;
  declare tyreSquealBands?: BiquadFilterNode[];
  declare tyreSquealOscs?: OscillatorNode[];

  /**
   * @param hub   the AudioHub
   * @param unit  supplies quad (physics, position), audio (its SoundPath) and vibration
   * @param world for what the wheels are rolling on
   */
  constructor(hub: RideHub, unit: RideUnit, world: RideWorld, random: Random) {
    this.hub = hub;
    this.random = random;
    this.unit = unit;
    const sample = createSurfaceSampler(world);
    // The tyre sounds know five surfaces; the hard floors the sampler now names (the yard's concrete, stone tracks, straw) sound as the worn yard did.
    this.surfaceAt = (x, z) => {
      const s = sample(x, z);
      return { grass: s.grass, dirt: s.dirt + s.concrete + s.stone + s.straw, mud: s.mud, water: s.water, tarmac: s.tarmac };
    };
    this.world = world;
    this.grid = world.cattleGrid ?? null; // the grid last near: the drive's, or one of the Moor's (#821)
    this.gridShare = 0; // share of wheels on the cattle grid
    this.gridTimer = 0;
    this.events = new RideEvents(hub.params, { random });
    this.surface = { grass: 1, dirt: 0, mud: 0, water: 0, tarmac: 0 };
    this.contact = 0; // share of wheels on the ground
    this.wheelSurface = [0, 1, 2, 3].map(() => ({ grass: 1, dirt: 0, mud: 0, water: 0, tarmac: 0 }));
    this.squealParams = world.squealParams ?? DEFAULT_SQUEAL_PARAMS;
    this.humPhase = 0; // where the hum's wheel is in its turn, so the hum swells once a turn
    this.surfaceTimer = 0;
    this.squelchTimer = 0;
    this.sloshTimer = 0;
    this.flutter = 1;
    this.lastSplash = -1;
    this.built = false;
  }

  /** Physics side, every fixed step after the quad's physics: watch the suspension. */
  step(dt: number): void {
    const quad = this.unit.quad;
    const ph = quad.physics;
    const speed = quad.speed;
    const wheels = [];
    let contacts = 0;
    // Surfaces under each wheel, refreshed a few times a second while moving.
    this.surfaceTimer -= dt;
    const refresh = speed > 0.3 && this.surfaceTimer <= 0;
    if (refresh) this.surfaceTimer = clamp(0.5 / speed, 1 / 60, 0.1);
    const avg: TyreSurface = { grass: 0, dirt: 0, mud: 0, water: 0, tarmac: 0 };
    for (let i = 0; i < 4; i++) {
      const contact = ph.vehicle.wheelIsInContact(i);
      if (refresh && contact) {
        const c = ph.vehicle.wheelContactPoint(i);
        if (c) this.wheelSurface[i] = this.surfaceAt(c.x, c.z);
      }
      const s = this.wheelSurface[i];
      if (contact) {
        contacts++;
        avg.grass += s.grass;
        avg.dirt += s.dirt;
        avg.mud += s.mud;
        avg.water += s.water;
        avg.tarmac += s.tarmac ?? 0;
      }
      wheels.push({ suspension: ph.vehicle.wheelSuspensionLength(i) ?? 0, contact, water: s.water });
    }
    // The cattle grid: which wheels are over the bars (only looked at near it, where the wheel positions cost a call each).
    const near = this.world.gridNear?.(quad.position.x, quad.position.z) ?? null;
    if (near) this.grid = near;
    const g = this.grid;
    let onGrid = 0;
    if (near) {
      for (let i = 0; i < 4; i++) {
        const c = ph.vehicle.wheelIsInContact(i) ? ph.vehicle.wheelContactPoint(i) : null;
        if (c && near.onGrid(c.x, c.z)) onGrid++;
      }
    }
    this.gridShare = onGrid / 4;
    if (this.gridShare > 0 && speed > 0.3) {
      // A knock for the bars, the rate the vibration model uses. (Only with wheels on a grid, so there is one: the one just near.)
      this.gridTimer -= dt;
      if (this.gridTimer <= 0) {
        const { rate, size } = gridRumble(speed, this.gridShare, built(g, 'the cattle grid').pitch, this.unit.vibration.params);
        this.gridTimer = 1 / Math.max(1, rate);
        this.events.push('grid', Math.min(1.2, size / 4));
      }
    } else {
      this.gridTimer = 0;
    }
    if (contacts) {
      for (const k of ['grass', 'dirt', 'mud', 'water', 'tarmac'] as const) this.surface[k] = avg[k] / contacts;
    }
    this.contact = contacts / 4;
    const useJolts = !quad.rider && this.unit.vibration.params.groundGain > 0;
    this.events.step(dt, { wheels, vy: ph.body.linvel().y, speed, surface: this.surface, jolts: useJolts ? [] : null });
  }

  build(): boolean {
    const hub = this.hub;
    const path = this.unit.audio.path;
    if (!hub.ready || !path) return false;
    const ctx = liveContext(hub);
    this.buffers = rideBuffers(hub);
    const b = this.buffers;
    const out = ctx.createGain();
    this.out = out;
    out.connect(path.input);

    const loop = (buffer: AudioBuffer): AudioBufferSourceNode => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.start(0, this.random() * buffer.duration);
      return s;
    };
    const filter = (type: BiquadFilterType, freq: number, q: number): BiquadFilterNode => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };
    const silent = (): GainNode => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(out);
      return g;
    };
    const white = loop(b.white);
    const brown = loop(b.brown);
    const grit = loop(b.grit);
    this.gritSource = grit;

    // Tyres rolling: a low rumble on every surface.
    this.rollFilter = filter('lowpass', 120, 0.7);
    this.rollGain = silent();
    brown.connect(this.rollFilter).connect(this.rollGain);
    // Grass brushing the tyres and the underside.
    this.grassFilter = filter('bandpass', 2500, 0.6);
    this.grassGain = silent();
    white.connect(this.grassFilter).connect(this.grassGain);
    // Grit on the track, plus some dull crunch under it.
    this.gritFilter = filter('highpass', 700, 0.6);
    this.gritGain = silent();
    grit.connect(this.gritFilter).connect(this.gritGain);
    this.crunchFilter = filter('bandpass', 450, 0.9);
    this.crunchGain = silent();
    grit.connect(this.crunchFilter).connect(this.crunchGain);
    // Water churning round the wheels.
    this.waterFilter = filter('bandpass', 1400, 0.8);
    this.waterGain = silent();
    white.connect(this.waterFilter).connect(this.waterGain);
    this.built = true;
    return true;
  }

  /** The mix the ride sounds go into, made by `build`. */
  mix(): GainNode {
    return built(this.out, 'the ride sound');
  }

  /** Hold the horn down (or let go). It's built the first time it's sounded: two buzzy tones through a low-pass, switched by a gain. */
  setHorn(on: boolean): void {
    if (on === !!this.hornOn && (this.hornGain || !on)) return;
    this.hornOn = on;
    if (!this.hornGain) {
      if (!on || !this.built) return;
      const ctx = liveContext(this.hub);
      const v: HornVoice = hornVoice(this.unit.spec);
      this.hornLevel = v.level;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = v.bright;
      // A buzz: a slow-ish wobble on the level, which is most of what makes a cheap horn sound cheap.
      const buzz = ctx.createOscillator();
      buzz.frequency.value = 95;
      const depth = ctx.createGain();
      depth.gain.value = v.buzz * 0.5;
      const swing = ctx.createGain();
      swing.gain.value = 1 - v.buzz * 0.5;
      buzz.connect(depth).connect(swing.gain);
      for (const f of v.freqs) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.connect(swing);
        o.start();
      }
      buzz.start();
      swing.connect(tone).connect(gain).connect(this.mix());
      this.hornGain = gain;
    }
    const g = this.hornGain.gain;
    const t = liveContext(this.hub).currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(on ? built(this.hornLevel, 'the horn') * this.hub.params.hornVolume * 0.5 : 0, t, on ? 0.008 : 0.02);
  }

  /**
   * A worn wheel bearing (faults.js): a low hum that rises with road speed and swells once a turn, from the wheel it is in (bearingHum.ts).
   * It has a sound path of its own, put at that wheel, so you hear which side and which end. Built when first needed.
   */
  updateBearingHum(dt: number, quad: RideQuad, speed: number): void {
    const f = quad.faults;
    const wheel = f.started.bearing ? quad.layout.wheels[f.wheelOf.bearing] : null;
    const hum = wheel ? bearingHum({ speed, level: f.levels.bearing, started: true }, this.hub.params.bearingVolume) : { freq: 0, gain: 0 };
    if (!this.humGain) {
      if (hum.gain <= 0) return;
      const ctx = liveContext(this.hub);
      const ap = this.unit.audio.params;
      this.humPath = new SoundPath(this.hub, { refDistance: ap.refDistance, rolloff: ap.rolloff });
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 700;
      this.humGain = ctx.createGain();
      this.humGain.gain.value = 0;
      tone.connect(this.humGain).connect(this.humPath.input);
      const waves: [OscillatorType, number][] = [['triangle', 1], ['sine', 2.01]];
      this.humOscs = waves.map(([type, ratio]) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = 70 * ratio;
        const g = ctx.createGain();
        g.gain.value = ratio === 1 ? 1 : 0.35;
        o.connect(g).connect(tone);
        o.start();
        return { o, ratio };
      });
    }
    const now = liveContext(this.hub).currentTime;
    if (wheel) {
      built(this.humPath, 'the bearing hum').update(dt, humSource(wheel, quad.position, quad.yaw), !!this.unit.audio.onBoard);
      this.humPhase = (this.humPhase + dt * Math.abs(speed) * 0.6 * Math.PI * 2) % (Math.PI * 2); // a turn is about 1.6 m of road
    }
    for (const { o, ratio } of this.humOscs ?? []) o.frequency.setTargetAtTime((hum.freq || 70) * ratio, now, 0.08);
    this.humGain.gain.setTargetAtTime(hum.gain * (0.8 + 0.2 * Math.sin(this.humPhase)), now, hum.gain > 0 ? 0.08 : 0.15);
  }

  /** A squealing brake (quirks.js): a thin, high, slightly wobbling whistle while it's braked hard enough, lower as it slows. Built when first needed. */
  updateSqueal(level: number, speed: number): void {
    if (!this.squealGain) {
      if (level <= 0) return;
      const ctx = liveContext(this.hub);
      const tone = ctx.createBiquadFilter();
      tone.type = 'bandpass';
      tone.frequency.value = 2600;
      tone.Q.value = 6;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      tone.connect(gain).connect(this.mix());
      const oscs = [1, 1.51].map((ratio) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 1800 * ratio;
        o.connect(tone);
        o.start();
        return o;
      });
      this.squealGain = gain;
      this.squealTone = tone;
      this.squealOscs = oscs;
    }
    const now = liveContext(this.hub).currentTime;
    const wobble = 1 + 0.03 * Math.sin(now * 37) + 0.02 * Math.sin(now * 91);
    this.squealOscs?.forEach((o, i) => o.frequency.setTargetAtTime((1500 + 150 * speed) * (i ? 1.51 : 1) * wobble, now, 0.03));
    this.squealTone?.frequency.setTargetAtTime(2000 + 150 * speed, now, 0.05);
    this.squealGain.gain.setTargetAtTime(this.hub.params.rideVolume * 0.12 * level, now, level > 0 ? 0.03 : 0.08);
  }

  /** 0..1 how hard the tyres are squealing on the tarmac (vehicle/tyreSqueal.ts): sliding, braking hard or spinning up. */
  tyreSquealLevel(quad: RideQuad, speed: number, contact: number): number {
    const tarmac = (this.surface.tarmac ?? 0) * contact;
    if (tarmac <= 0) return 0;
    const v = quad.physics.body.linvel();
    const yaw = quad.yaw;
    const forward = v.x * Math.sin(yaw) + v.z * Math.cos(yaw);
    const sideways = v.x * Math.cos(yaw) - v.z * Math.sin(yaw);
    return squealLevel(this.squealParams, { tarmac, slip: slipAngle(forward, sideways), speed, brake: quad.brake ?? 0, spin: quad.physics.traction?.spin ?? 0 });
  }

  /**
   * Tyres squealing on tarmac: a rubbery, wavering cry, noise through two resonances plus a pair of slightly detuned tones, the pitch
   * wandering as the tyre grips and lets go. Built when first needed.
   */
  updateTyreSqueal(level: number, speed: number): void {
    if (!this.tyreSquealGain) {
      if (level <= 0) return;
      const ctx = liveContext(this.hub);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.mix());
      const noise = ctx.createBufferSource();
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = this.random() * 2 - 1;
      noise.buffer = buf;
      noise.loop = true;
      const bands = [950, 1900].map((f) => {
        const b = ctx.createBiquadFilter();
        b.type = 'bandpass';
        b.frequency.value = f;
        b.Q.value = 9;
        noise.connect(b).connect(gain);
        return b;
      });
      const tones = ctx.createGain();
      tones.gain.value = 0.05;
      tones.connect(gain);
      const oscs = [1, 1.012].map((ratio) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = 900 * ratio;
        o.connect(tones);
        o.start();
        return o;
      });
      noise.start();
      this.tyreSquealGain = gain;
      this.tyreSquealBands = bands;
      this.tyreSquealOscs = oscs;
    }
    const now = liveContext(this.hub).currentTime;
    const wander = 1 + 0.06 * Math.sin(now * 23) + 0.04 * Math.sin(now * 61) + 0.03 * (this.random() - 0.5);
    const pitch = (850 + 25 * speed) * wander;
    this.tyreSquealBands?.forEach((b, i) => b.frequency.setTargetAtTime(pitch * (i ? 2.05 : 1), now, 0.02));
    this.tyreSquealOscs?.forEach((o, i) => o.frequency.setTargetAtTime(pitch * (i ? 1.012 : 1), now, 0.02));
    this.tyreSquealGain.gain.setTargetAtTime(this.hub.params.rideVolume * this.hub.params.tyreSquealVolume * level, now, level > 0 ? 0.04 : 0.1);
  }

  /** Every frame, after the engine sound has updated (it owns the sound path). */
  update(dt: number): void {
    if (!this.built && !this.build()) {
      this.events.take();
      this.unit.quad.takeDoorSounds();
      return;
    }
    const ctx = liveContext(this.hub);
    const p = this.hub.params;
    const now = ctx.currentTime;
    const quad = this.unit.quad;
    const speed = quad.speed;
    const s = this.surface;
    const on = this.contact;
    const v = clamp(speed / p.rideFullSpeed, 0, 1.6);
    const level = p.rideVolume;
    const set = (param: AudioParam | undefined, value: number, tau = 0.06): void => {
      built(param, 'a ride sound').setTargetAtTime(value, now, tau);
    };

    this.updateBearingHum(dt, quad, speed);
    this.updateSqueal(quad.quirks.squeal(quad.brake, Math.abs(speed)), Math.abs(speed));
    this.updateTyreSqueal(this.tyreSquealLevel(quad, speed, on), Math.abs(speed));

    // Grass catches the tyres unevenly.
    this.flutter += (0.55 + this.random() * 0.9 - this.flutter) * Math.min(1, dt * 12);

    const surfaceRumble = s.grass * 0.55 + s.dirt + s.mud * 0.8 + s.water * 0.5 + (s.tarmac ?? 0) * 0.4 + this.gridShare * p.gridVolume;
    set(this.rollGain?.gain, level * p.rollVolume * on * surfaceRumble * Math.pow(v, 1.3));
    set(this.rollFilter?.frequency, 70 + 22 * speed + this.gridShare * 260); // the bars ring higher than the road
    set(this.grassGain?.gain, level * p.grassVolume * on * s.grass * Math.pow(v, 1.5) * this.flutter, 0.03);
    set(this.grassFilter?.frequency, 1500 + 160 * speed);
    // The grit loop plays faster with speed: more stones a second, and brighter.
    set(this.gritSource?.playbackRate, clamp(0.3 + speed / 7, 0.3, 3.5), 0.08);
    set(this.gritGain?.gain, level * p.dirtVolume * on * (s.dirt + 0.3 * s.mud) * Math.pow(v, 0.9));
    set(this.gritFilter?.frequency, 600 + 90 * speed);
    set(this.crunchGain?.gain, level * p.dirtVolume * 0.6 * on * s.dirt * Math.pow(v, 1.1));
    const churn = 0.5 + this.random();
    set(this.waterGain?.gain, level * p.waterVolume * on * s.water * Math.min(1, v * 1.5) * churn, 0.03);
    set(this.waterFilter?.frequency, 1000 + 80 * speed + this.random() * 600, 0.03);

    // Squelches through mud and sloshes through water, more of them the faster it goes.
    if (on > 0 && speed > 0.4) {
      this.squelchTimer -= dt * s.mud * (1 + speed * 0.8);
      if (this.squelchTimer <= 0) {
        this.squelchTimer = 0.3 + this.random() * 0.7;
        this.playClip('squelch', level * p.mudVolume * on * Math.min(1, 0.35 + v) * (0.6 + this.random() * 0.5), 0.85 + this.random() * 0.3);
      }
      this.sloshTimer -= dt * s.water * (2 + speed * 1.5);
      if (this.sloshTimer <= 0) {
        this.sloshTimer = 0.3 + this.random() * 0.7;
        this.playClip('slosh', level * p.splashVolume * 0.6 * Math.min(1, 0.3 + v) * (0.6 + this.random() * 0.5), 0.8 + this.random() * 0.3);
      }
    }

    if (quad.brakes?.takeClunk()) this.events.push('knock', 0.9); // a binding brake frees
    const slap = quad.faults.takeSlap();
    if (slap > 0) this.events.push('knock', 0.25 + 0.4 * slap); // a slack chain slaps the chainguard
    for (const d of quad.takeDoorSounds()) {
      const list = doorBuffers(this.hub)[d.heavy ? 'landRover' : 'car'][d.what];
      this.oneShot(list[Math.floor(this.random() * list.length)], level * p.doorVolume * d.strength, 0.95 + this.random() * 0.1, 0);
    }
    for (const hit of quad.takeIceHits()) this.events.push(hit === 'break' ? 'iceBreak' : 'iceCrack', hit === 'break' ? 1 : 0.6); // puddle ice under a wheel
    if (quad.faults.takeJump()) this.events.push('knock', 1); // and the chain comes off
    for (let n = quad.takeGrinds?.() ?? 0; n > 0; n--) this.events.push('grind', 1); // a gear or the range crunched

    // Ground jolts that shake a riderless quad are the bumps you hear from it.
    const vib = this.unit.vibration;
    if (!quad.rider && vib.params.groundGain > 0 && vib.jolts) {
      // It takes a jolt every metre or so; only the bigger ones are worth a knock.
      for (const k of vib.jolts) if (k * 0.6 > 0.45) this.events.push('bump', Math.min(1.2, k * 0.6));
    }

    for (const e of this.events.take()) this.play(e, p, level);
  }

  play(e: RideEvent, p: typeof DEFAULT_SOUND_PARAMS, level: number): void {
    const k = e.strength;
    const jitter = this.random() * 0.012;
    switch (e.type) {
      case 'knock':
        this.playKnock(level * p.knockVolume * k, 0.9 + this.random() * 0.25, jitter);
        if (k > p.rattleThreshold) this.playRattle(level * p.rattleVolume * k, jitter + 0.008 + this.random() * 0.02);
        break;
      case 'bump':
        // Small ones whisper, big ones knock.
        this.playKnock(level * p.bumpVolume * Math.pow(k, 1.5), 1 + this.random() * 0.4, jitter);
        if (this.random() < k * p.rattleChance) this.playRattle(level * p.rattleVolume * k * 0.6, jitter + 0.01);
        if (this.surface.dirt > 0.5 && this.random() < 0.5) this.playClip('thud', level * p.bumpVolume * 0.5 * k * this.surface.dirt, 1.2 + this.random() * 0.4, jitter);
        break;
      case 'grid':
        // A bar under a tyre: a hard, short knock, higher than a bump, and the odd clang of the steel.
        this.playKnock(level * p.gridVolume * 0.3 * k, 1.5 + this.random() * 0.5, jitter);
        if (this.random() < 0.35) this.playRattle(level * p.rattleVolume * 1.5 * k, jitter);
        break;
      case 'land': {
        // The suspension bottoming, the tyres hitting the dirt, everything on the racks jumping.
        this.playKnock(level * p.landVolume * k, 0.7 + this.random() * 0.15, 0);
        this.playClip('thud', level * p.landVolume * 1.2 * k, 0.8 + this.random() * 0.2, 0.005);
        if (k > 0.5) this.playClip('crunch', level * p.landVolume * 0.7 * (k - 0.3), 0.9 + this.random() * 0.2, 0.01);
        this.playRattle(level * p.rattleVolume * Math.min(1.5, k * 1.3), 0.02 + this.random() * 0.02);
        if (this.surface.water > 0.3) this.playClip('splash', level * p.splashVolume * k, 0.8, 0);
        break;
      }
      case 'grind': {
        const list = built(this.buffers, 'the ride sounds').grinds;
        this.oneShot(list[Math.floor(this.random() * list.length)], level * p.grindVolume * k, 0.9 + this.random() * 0.2, jitter);
        break;
      }
      case 'iceCrack':
        // A sharp crack: a high, hard knock and a bright crunch, no thud.
        this.playKnock(level * p.knockVolume * 0.6 * k, 1.7 + this.random() * 0.4, jitter);
        this.playClip('crunch', level * p.landVolume * 0.9 * k, 1.5 + this.random() * 0.4, jitter);
        break;
      case 'iceBreak':
        // It gives way: the crack, then the shards and the water under.
        this.playKnock(level * p.knockVolume * 0.7, 1.4 + this.random() * 0.3, jitter);
        this.playClip('crunch', level * p.landVolume * 1.2, 1.2 + this.random() * 0.3, jitter);
        this.playClip('splash', level * p.splashVolume * 0.8, 1 + this.random() * 0.2, 0.05);
        break;
      case 'splash': {
        // Front and back wheels hit the water a moment apart; one splash per axle.
        const now = liveContext(this.hub).currentTime;
        if (now - this.lastSplash < 0.08) break;
        this.lastSplash = now;
        this.playClip('splash', level * p.splashVolume * k, 0.85 + this.random() * 0.25, jitter);
        break;
      }
      default:
    }
  }

  playKnock(gain: number, rate: number, delay: number): void {
    const list = built(this.buffers, 'the ride sounds').knocks;
    this.oneShot(list[Math.floor(this.random() * list.length)], gain, rate, delay);
  }

  playRattle(gain: number, delay: number): void {
    const list = built(this.buffers, 'the ride sounds').rattles;
    this.oneShot(list[Math.floor(this.random() * list.length)], gain, 0.9 + this.random() * 0.2, delay);
  }

  playClip(kind: string, gain: number, rate: number, delay = 0): void {
    const rec = built(this.buffers, 'the ride sounds').recorded;
    const list = rec?.clips[kind];
    if (!rec || !list?.length) return;
    const clip = list[Math.floor(this.random() * list.length)];
    this.oneShot(rec.buffer, gain, rate, delay, clip);
  }

  oneShot(buffer: AudioBuffer | undefined, gain: number, rate: number, delay: number, clip: Clip | null = null): void {
    if (gain < 0.002) return;
    const ctx = liveContext(this.hub);
    const src = ctx.createBufferSource();
    src.buffer = buffer ?? null;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.mix());
    const when = ctx.currentTime + this.hub.params.latency + delay;
    if (clip) src.start(when, clip.start, clip.dur);
    else src.start(when);
    src.onended = () => g.disconnect();
  }
}

// Wind for the rider --------------------------------------------------------

/**
 * Wind roaring past your ears while you ride, rising with speed. Not
 * positional, and only for the quad you're on; the AudioHub's ambient breeze
 * carries on underneath.
 */
export class RideWind {
  declare hub: RideHub;
  declare random: Random;
  declare built: boolean;
  declare buffet: number;
  declare low?: BiquadFilterNode;
  declare lowGain?: GainNode;
  declare high?: BiquadFilterNode;
  declare highGain?: GainNode;

  constructor(hub: RideHub, random: Random) {
    this.hub = hub;
    this.random = random;
    this.built = false;
    this.buffet = 1;
  }

  build(): boolean {
    const hub = this.hub;
    if (!hub.ready) return false;
    const ctx = liveContext(hub);
    const b = rideBuffers(hub);
    const src = ctx.createBufferSource();
    src.buffer = b.brown;
    src.loop = true;
    src.start(0, this.random() * 3);
    const hiss = ctx.createBufferSource();
    hiss.buffer = b.white;
    hiss.loop = true;
    hiss.start(0, this.random());
    // Low buffeting roar and a higher rush past the helmet.
    this.low = ctx.createBiquadFilter();
    this.low.type = 'lowpass';
    this.low.frequency.value = 300;
    this.lowGain = ctx.createGain();
    this.lowGain.gain.value = 0;
    this.high = ctx.createBiquadFilter();
    this.high.type = 'bandpass';
    this.high.frequency.value = 1200;
    this.high.Q.value = 0.5;
    this.highGain = ctx.createGain();
    this.highGain.gain.value = 0;
    src.connect(this.low).connect(this.lowGain).connect(hub.master);
    hiss.connect(this.high).connect(this.highGain).connect(hub.master);
    this.built = true;
    return true;
  }

  /** `speed` is the ridden quad's speed in m/s, 0 when walking. */
  update(dt: number, speed: number): void {
    if (!this.built && !this.build()) return;
    const p = this.hub.params;
    const now = liveContext(this.hub).currentTime;
    const v = clamp(speed / p.rideWindFullSpeed, 0, 1.5);
    this.buffet += (0.6 + this.random() * 0.8 - this.buffet) * Math.min(1, dt * 6);
    const level = p.rideWindVolume * v * v;
    built(this.lowGain, 'the ride wind').gain.setTargetAtTime(level * this.buffet, now, 0.08);
    built(this.low, 'the ride wind').frequency.setTargetAtTime(150 + 45 * speed, now, 0.1);
    built(this.highGain, 'the ride wind').gain.setTargetAtTime(level * 0.35 * Math.pow(v, 0.5) * (0.8 + 0.4 * this.buffet), now, 0.1);
    built(this.high, 'the ride wind').frequency.setTargetAtTime(700 + 90 * speed, now, 0.1);
  }
}
