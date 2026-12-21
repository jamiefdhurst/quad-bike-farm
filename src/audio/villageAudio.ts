// Nether Thornby's sound, made on the spot (nothing recorded, #1027): loops for the brook under the lane's bridge, the pub's murmur, the garage's
// compressor, the A-road's hum and the wind over the slates, each panned from where it is, and between them calls and knocks: glasses at the pub and
// its door letting the room out, the shop door's bell, a pump's nozzle clicking off, a car going through, a dog in a cottage garden and rooks in the
// oaks. `VillageAudio` is settings for the sound kit's bed (soundKit.ts, #1896), which plays what `villageHeard` (world/villageBed.ts) says; the
// rooks and the passing car are the kit's, as the pit has them too.

import { PlaceBed, rookCaw, carPassing, type BedSettings, type At } from './soundKit.ts';
import type { SoundHub } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

/** Glasses at the pub at `t`: one to three small chinks, a bright partial or two ringing a moment. */
export function glassClink(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  let at = t;
  const chinks = 1 + Math.floor(random() * 3);
  for (let i = 0; i < chinks; i++) {
    for (const f of [2900, 4300]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f * (0.9 + random() * 0.2);
      env.gain.setValueAtTime(volume * (f > 3000 ? 0.5 : 1), at);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      osc.connect(env).connect(dest);
      osc.start(at);
      osc.stop(at + 0.3);
    }
    at += 0.12 + random() * 0.3;
  }
  return at;
}

/** The shop door's bell at `t`: the door opening rings its spring bell twice, a bright ting with a beat in it, dying over a second. */
export function shopBell(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  for (const [dt, loud] of [[0, 1], [0.18 + random() * 0.08, 0.7]]) {
    for (const [f, share] of [[2350, 1], [3650, 0.5], [5900, 0.25]]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f * (0.99 + random() * 0.02);
      env.gain.setValueAtTime(0.0001, t + dt);
      env.gain.linearRampToValueAtTime(volume * loud * share, t + dt + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dt + 1.1);
      osc.connect(env).connect(dest);
      osc.start(t + dt);
      osc.stop(t + dt + 1.2);
    }
  }
  return t + 1.3;
}

/** A pump at `t`: the nozzle's trigger clicking off with a clack and a short hiss of the hose settling. */
export function pumpClick(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, noise: AudioBuffer, random: Random): number {
  const hit = ctx.createBufferSource();
  hit.buffer = noise;
  const band = ctx.createBiquadFilter();
  const env = ctx.createGain();
  band.type = 'bandpass';
  band.frequency.value = 2600;
  band.Q.value = 2;
  env.gain.setValueAtTime(volume, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  hit.connect(band).connect(env).connect(dest);
  hit.start(t, random());
  hit.stop(t + 0.06);
  const hiss = ctx.createBufferSource();
  hiss.buffer = noise;
  const high = ctx.createBiquadFilter();
  const hEnv = ctx.createGain();
  high.type = 'highpass';
  high.frequency.value = 4000;
  hEnv.gain.setValueAtTime(volume * 0.25, t + 0.05);
  hEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  hiss.connect(high).connect(hEnv).connect(dest);
  hiss.start(t + 0.05, random());
  hiss.stop(t + 0.55);
  return t + 0.55;
}

/** A dog at `t`: two or three barks from a garden, a buzzy note falling through two vowel-ish bands. */
export function gardenBark(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  let at = t;
  const barks = 2 + Math.floor(random() * 2);
  const pitch = 380 + random() * 120;
  for (let i = 0; i < barks; i++) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch * 1.25, at);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, at + 0.17);
    for (const [f, q, v] of [[750, 4, 1], [1500, 5, 0.6]]) {
      const band = ctx.createBiquadFilter();
      const g = ctx.createGain();
      band.type = 'bandpass';
      band.frequency.value = f;
      band.Q.value = q;
      g.gain.value = v;
      osc.connect(band).connect(g).connect(env);
    }
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(volume, at + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.17);
    env.connect(dest);
    osc.start(at);
    osc.stop(at + 0.22);
    at += 0.3 + random() * 0.25;
  }
  return at;
}

/** A tick from the roofs at `t`: a loose slate lifting and dropping back, a small dry knock. */
export function slateTick(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, noise: AudioBuffer, random: Random): number {
  const hit = ctx.createBufferSource();
  hit.buffer = noise;
  const band = ctx.createBiquadFilter();
  const env = ctx.createGain();
  band.type = 'bandpass';
  band.frequency.value = 1800 + random() * 1400;
  band.Q.value = 5;
  env.gain.setValueAtTime(volume, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  hit.connect(band).connect(env).connect(dest);
  hit.start(t, random());
  hit.stop(t + 0.05);
  return t + 0.05;
}

export const DOOR_OPEN = 2.5; // seconds the pub's door stands open, the room's noise out through it
export const COMPRESSOR_RUN = [20, 60]; // seconds the garage's compressor runs once it cuts in, at least and at most

/** What `villageHeard` says of the village from where you are (world/villageBed.ts); each call's share comes with its clock and its place. */
export interface VillageHeard {
  level: number;
  brook?: number;
  pub?: number;
  compressor?: number;
  road?: number;
  slates?: number;
  bridgeAt?: At | null;
  pubAt?: At | null;
  garageAt?: At | null;
  roadAt?: At | null;
  doorEvery?: number;
  bellEvery?: number;
  bell?: number;
  shopAt?: At | null;
  pumpEvery?: number;
  pumps?: number;
  pumpAt?: At | null;
  carsEvery?: number;
  cars?: number;
  streetAt?: At | null;
  dogEvery?: number;
  dog?: number;
  dogAt?: At | null;
  rooksEvery?: number;
  rooks?: number;
  oakAt?: At | null;
}

/** The garage's compressor: a motor's hum at 50 Hz and its harmonics, chugging with the pump's strokes, into `out`; returns its gain. */
function compressorHum(ctx: BaseAudioContext, out: AudioNode): GainNode {
  const hum = ctx.createOscillator();
  hum.type = 'sawtooth';
  hum.frequency.value = 49;
  const humLow = ctx.createBiquadFilter();
  humLow.type = 'lowpass';
  humLow.frequency.value = 420;
  const chug = ctx.createOscillator();
  const chugDepth = ctx.createGain();
  chug.frequency.value = 11; // the pump's strokes a second
  chugDepth.gain.value = 0.4;
  const chugging = ctx.createGain();
  chugging.gain.value = 0.7;
  chug.connect(chugDepth).connect(chugging.gain);
  const compressor = ctx.createGain();
  compressor.gain.value = 0;
  hum.connect(humLow).connect(chugging).connect(compressor).connect(out);
  hum.start();
  chug.start();
  return compressor;
}

/** The village's own sound from a bed of it (its door's and its compressor's clocks). */
function village(bed: PlaceBed<VillageHeard>): VillageAudio {
  if (!(bed instanceof VillageAudio)) throw new TypeError('the village sound\'s settings are played by a VillageAudio');
  return bed;
}

/** Whether the pub's door is open at `t`, letting the room out. */
const doorOpen = (bed: PlaceBed<VillageHeard>, t: number): boolean => t < village(bed).doorUntil;

// (Each share comes with its clock, so a call due has its share; `Number` reads a missing one as JavaScript's arithmetic did.)
const VILLAGE_BED: BedSettings<VillageHeard> = {
  name: 'the village sound',
  quiet: { level: 0 },
  panners: { bridge: (h) => h.bridgeAt, pub: (h) => h.pubAt, garage: (h) => h.garageAt, road: (h) => h.roadAt },
  before: (h, t, bed) => {
    const v = village(bed);
    v.running = (h.compressor ?? 0) > 0 && v.compressorRunning(t, v.compressorOn);
  },
  layers: [
    { name: 'babble', from: 'bridge', filter: { type: 'bandpass', freq: 2400, q: 0.7 }, sway: [0.4, 0.3], level: (h, v) => v * 1.4 * (h.brook ?? 0), smooth: 0.5 }, // water over the stones under the arch
    { name: 'gurgle', from: 'bridge', filter: { type: 'bandpass', freq: 600, q: 1.2 }, sway: [0.23, 0.5], level: (h, v) => v * 1.0 * (h.brook ?? 0), smooth: 0.5 },
    { // a room of voices through the walls, rising and falling talk, swelling while the door lets it out
      name: 'murmurLow', from: 'pub', filter: { type: 'bandpass', freq: 420, q: 1.5 }, sway: [3.1, 0.5],
      level: (h, v, t, bed) => v * (doorOpen(bed, t) ? 3 : 1.3) * (h.pub ?? 0), smooth: (t, bed) => (doorOpen(bed, t) ? 0.1 : 0.4),
    },
    { name: 'murmurHigh', from: 'pub', filter: { type: 'bandpass', freq: 1150, q: 2 }, sway: [4.3, 0.6], level: (h, v) => v * 0.6 * (h.pub ?? 0), smooth: 1 },
    { name: 'compressor', from: 'garage', make: compressorHum, level: (h, v, t, bed) => (village(bed).running ? v * 0.5 * Number(h.compressor) : 0), smooth: 0.3 },
    { name: 'roadHum', from: 'road', filter: { type: 'lowpass', freq: 260, q: 0.5 }, sway: [0.05, 0.3], level: (h, v) => v * 1.2 * (h.road ?? 0), smooth: 1 }, // the A-road's tyres, a steady low wash
    { name: 'whistle', filter: { type: 'bandpass', freq: 2300, q: 10 }, sway: [0.17, 0.8], level: (h, v) => v * 0.3 * (h.slates ?? 0), smooth: 0.8 }, // the wind over the ridges and chimneys
  ],
  calls: [
    {
      name: 'door', every: (h) => h.doorEvery ?? Infinity,
      play: (ctx, t, h, v, bed) => {
        // The door lets the room out: the murmur swells for a couple of seconds (its level above reads `doorUntil`), with a chink or two.
        village(bed).doorUntil = t + DOOR_OPEN;
        glassClink(ctx, bed.pan('pub'), t + 0.3, v * 0.6 * Number(h.pub), bed.random);
      },
    },
    { name: 'clink', every: (h) => ((h.pub ?? 0) > 0.05 ? 6 / (h.pub ?? 0) : Infinity), play: (ctx, t, h, v, bed) => glassClink(ctx, bed.pan('pub'), t, v * 0.25 * (h.pub ?? 0), bed.random) },
    { name: 'bell', every: (h) => h.bellEvery ?? Infinity, play: (ctx, t, h, v, bed) => shopBell(ctx, bed.from('shop', h.shopAt, t), t, v * 0.5 * Number(h.bell), bed.random) },
    { name: 'pump', every: (h) => h.pumpEvery ?? Infinity, play: (ctx, t, h, v, bed) => pumpClick(ctx, bed.from('pump', h.pumpAt, t), t, v * 0.8 * Number(h.pumps), bed.noise(), bed.random) },
    {
      name: 'car', every: (h) => h.carsEvery ?? Infinity,
      play: (ctx, t, h, v, bed) => { if (h.streetAt) carPassing(ctx, bed.from('street', h.streetAt, t), t, v * 0.7 * Number(h.cars), bed.noise(), bed.random); },
    },
    { name: 'dog', every: (h) => h.dogEvery ?? Infinity, play: (ctx, t, h, v, bed) => gardenBark(ctx, bed.from('dog', h.dogAt, t), t, v * 0.6 * Number(h.dog), bed.random) },
    {
      name: 'rook', every: (h) => h.rooksEvery ?? Infinity,
      play: (ctx, t, h, v, bed) => { if (h.oakAt) rookCaw(ctx, bed.from('oak', h.oakAt, t), t, v * 0.45 * Number(h.rooks), bed.random); },
    },
    { name: 'slate', every: (h) => ((h.slates ?? 0) > 0.05 ? 3 / (h.slates ?? 0) : Infinity), play: (ctx, t, h, v, bed) => slateTick(ctx, bed.hub.master, t, v * 0.5 * (h.slates ?? 0), bed.noise(), bed.random) },
  ],
};

/** The village's sound: `update(heard, volume, compressorOn)` each frame with `villageHeard`'s answer and the `villageVolume` param. */
export class VillageAudio extends PlaceBed<VillageHeard> {
  declare doorUntil: number;
  declare compressorUntil: number;
  declare compressorRests: number;
  declare compressorOn: number;
  declare running: boolean;

  constructor(hub: SoundHub, random: Random) {
    super(hub, random, VILLAGE_BED);
    this.doorUntil = 0; // the pub's door is open, letting the room out, until this time
    this.compressorUntil = 0; // the compressor runs until this time, then rests until `compressorRests`
    this.compressorRests = 0;
    this.compressorOn = 0.3; // the share of the time it runs
    this.running = false;
  }

  /** Whether the compressor is running at `t`, on its own clock: it runs 20 to 60 s, then rests long enough that it runs `share` of the time. */
  compressorRunning(t: number, share: number): boolean {
    if (share <= 0) return false;
    if (t < this.compressorUntil) return true;
    if (t < this.compressorRests) return false;
    const run = COMPRESSOR_RUN[0] + this.random() * (COMPRESSOR_RUN[1] - COMPRESSOR_RUN[0]);
    this.compressorUntil = t + run;
    this.compressorRests = this.compressorUntil + run * (1 / Math.min(1, share) - 1);
    return true;
  }

  /** Plays `heard` at `volume`, `compressorOn` the share of the time the garage's compressor runs. Called every frame. */
  override update(heard: VillageHeard | null | undefined, volume: number, compressorOn = 0.3): void {
    this.compressorOn = compressorOn;
    super.update(heard, volume);
  }
}
