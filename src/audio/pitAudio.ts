// The gravel pit's sound, made on the spot (nothing recorded, #1005): a bed of filtered noise for the wind moaning over the lip, and calls and knocks
// between it: jackdaws and rooks off the walls by day, sand martins twittering in summer, the screening plant's loose tin and the site cabin's door
// in the wind, a drip and frogs from the pond, and now and then a car on the lane, faint. `PitAudio` is settings for the sound kit's bed
// (soundKit.ts, #1896), which plays what `pitHeard` (world/pitBed.ts) says.

import { PlaceBed, pondDrip, frogCroak, rookCaw, carPassing, type BedSettings, type At } from './soundKit.ts';
import type { SoundHub } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

/** A jackdaw at `t`: one to three sharp "tchak"s, a quick fall in pitch through a raw, nasal tone. */
export function jackdawCall(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  let at = t;
  const calls = 1 + Math.floor(random() * 3);
  for (let i = 0; i < calls; i++) {
    const osc = ctx.createOscillator();
    const band = ctx.createBiquadFilter();
    const env = ctx.createGain();
    const f = 1150 + random() * 250;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f * 1.25, at);
    osc.frequency.exponentialRampToValueAtTime(f * 0.8, at + 0.12);
    band.type = 'bandpass';
    band.frequency.value = 1700;
    band.Q.value = 1.4;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
    osc.connect(band).connect(env).connect(dest);
    osc.start(at);
    osc.stop(at + 0.16);
    at += 0.22 + random() * 0.18;
  }
  return at;
}

/** Sand martins at `t`: a dry, buzzy twitter of quick chirps from a few birds over the water. */
export function martinTwitter(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  let at = t;
  const chirps = 6 + Math.floor(random() * 8);
  for (let i = 0; i < chirps; i++) {
    const osc = ctx.createOscillator();
    const buzz = ctx.createOscillator();
    const buzzDepth = ctx.createGain();
    const env = ctx.createGain();
    const f = 3200 + random() * 1200;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, at);
    osc.frequency.linearRampToValueAtTime(f * 0.85, at + 0.05);
    buzz.frequency.value = 160; // the martin's rasp, drier than a swallow's
    buzzDepth.gain.value = 400;
    buzz.connect(buzzDepth).connect(osc.frequency);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(volume * (0.6 + random() * 0.4), at + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
    osc.connect(env).connect(dest);
    for (const o of [osc, buzz]) { o.start(at); o.stop(at + 0.08); }
    at += 0.07 + random() * 0.09;
  }
  return at;
}

/** The plant's loose tin at `t`: a sheet lifting and banging down once or twice, a dull metal clatter that rings a moment. */
export function tinBang(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, noise: AudioBuffer, random: Random): number {
  let at = t;
  const bangs = 1 + Math.floor(random() * 2);
  for (let i = 0; i < bangs; i++) {
    const hit = ctx.createBufferSource();
    hit.buffer = noise;
    const band = ctx.createBiquadFilter();
    const env = ctx.createGain();
    band.type = 'bandpass';
    band.frequency.value = 900 + random() * 500;
    band.Q.value = 3;
    const loud = volume * (i ? 0.6 : 1);
    env.gain.setValueAtTime(loud, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    hit.connect(band).connect(env).connect(dest);
    hit.start(at, random());
    hit.stop(at + 0.4);
    for (const f of [430, 1170, 2050]) { // the sheet's own ring
      const ring = ctx.createOscillator();
      const rEnv = ctx.createGain();
      ring.frequency.value = f * (0.95 + random() * 0.1);
      rEnv.gain.setValueAtTime(loud * 0.25, at);
      rEnv.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      ring.connect(rEnv).connect(dest);
      ring.start(at);
      ring.stop(at + 0.55);
    }
    at += 0.18 + random() * 0.25;
  }
  return at + 0.5;
}

/** The cabin's door at `t`: a slow creak on its dry hinge as the wind takes it, and sometimes a knock as it swings back to the frame. */
export function doorCreak(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, noise: AudioBuffer, random: Random): number {
  const osc = ctx.createOscillator();
  const stick = ctx.createOscillator();
  const stickDepth = ctx.createGain();
  const band = ctx.createBiquadFilter();
  const env = ctx.createGain();
  const len = 0.8 + random() * 0.7;
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(210 + random() * 60, t);
  osc.frequency.linearRampToValueAtTime(320 + random() * 120, t + len);
  stick.frequency.value = 17; // the hinge sticking and slipping
  stickDepth.gain.value = 35;
  stick.connect(stickDepth).connect(osc.frequency);
  band.type = 'bandpass';
  band.frequency.value = 1400;
  band.Q.value = 4;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(volume, t + 0.15);
  env.gain.setValueAtTime(volume, t + len - 0.2);
  env.gain.linearRampToValueAtTime(0.0001, t + len);
  osc.connect(band).connect(env).connect(dest);
  for (const o of [osc, stick]) { o.start(t); o.stop(t + len + 0.05); }
  let end = t + len;
  if (random() < 0.5) { // back against the frame
    const knock = ctx.createBufferSource();
    knock.buffer = noise;
    const low = ctx.createBiquadFilter();
    const kEnv = ctx.createGain();
    low.type = 'lowpass';
    low.frequency.value = 500;
    const at = end + 0.3 + random() * 0.4;
    kEnv.gain.setValueAtTime(volume * 1.5, at);
    kEnv.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
    knock.connect(low).connect(kEnv).connect(dest);
    knock.start(at, random());
    knock.stop(at + 0.15);
    end = at + 0.12;
  }
  return end;
}

/** What `pitHeard` says of the pit from where you are (world/pitBed.ts); the calls' shares come with their clocks. */
export interface PitHeard {
  level: number;
  wind: number;
  plantAt?: At | null;
  pondAt?: At | null;
  laneAt?: At | null;
  crowsEvery?: number;
  crows?: number;
  martinsEvery?: number;
  martins?: number;
  tinEvery?: number;
  tin?: number;
  doorEvery?: number;
  door?: number;
  dripEvery?: number;
  frogsEvery?: number;
  pond?: number;
  carsEvery?: number;
  cars?: number;
}

/** A bird off the walls: `far` 0..1, a far call duller and bouncing off the faces. */
const offTheWalls = (bed: PlaceBed<PitHeard>, far: number): BiquadFilterNode => bed.scattered(far, 7500, 4000, 0.9);

// (Each share comes with its clock, so a call due has its share; `Number` reads a missing one as JavaScript's arithmetic did.)
const PIT_BED: BedSettings<PitHeard> = {
  name: 'the pit sound',
  quiet: { level: 0, wind: 0 },
  panners: { plant: (h) => h.plantAt, pond: (h) => h.pondAt, lane: (h) => h.laneAt },
  layers: [
    { name: 'moan', filter: { type: 'bandpass', freq: 320, q: 2.5 }, sway: [0.09, 0.6], level: (h, v) => v * 1.6 * h.wind, smooth: 0.8 }, // the hollow moan of the wind over the lip
    { name: 'whistle', filter: { type: 'bandpass', freq: 1900, q: 9 }, sway: [0.13, 0.8], level: (h, v) => v * 0.25 * h.wind * h.wind, smooth: 0.8 }, // and a thin whistle above it
  ],
  calls: [
    {
      name: 'crow', every: (h) => h.crowsEvery ?? Infinity,
      play: (ctx, t, h, volume, bed) => {
        const far = bed.random() * 0.8;
        const v = volume * Number(h.crows) * (1 - far * 0.5);
        if (bed.random() < 0.6) jackdawCall(ctx, offTheWalls(bed, far), t, v * 0.5, bed.random);
        else rookCaw(ctx, offTheWalls(bed, far), t, v * 0.45, bed.random);
      },
    },
    { name: 'martin', every: (h) => h.martinsEvery ?? Infinity, play: (ctx, t, h, v, bed) => martinTwitter(ctx, offTheWalls(bed, bed.random() * 0.5), t, v * 0.35 * Number(h.martins), bed.random) },
    { name: 'tin', every: (h) => h.tinEvery ?? Infinity, play: (ctx, t, h, v, bed) => tinBang(ctx, bed.pan('plant'), t, v * 0.9 * Number(h.tin), bed.noise(), bed.random) },
    { name: 'door', every: (h) => h.doorEvery ?? Infinity, play: (ctx, t, h, v, bed) => doorCreak(ctx, bed.pan('plant'), t, v * 0.5 * Number(h.door), bed.noise(), bed.random) },
    { name: 'drip', every: (h) => h.dripEvery ?? Infinity, play: (ctx, t, h, v, bed) => pondDrip(ctx, bed.pan('pond'), t, v * 0.5 * Number(h.pond), bed.random) },
    { name: 'frog', every: (h) => h.frogsEvery ?? Infinity, play: (ctx, t, h, v, bed) => frogCroak(ctx, bed.pan('pond'), t, v * 0.9 * Number(h.pond), bed.random) },
    { name: 'car', every: (h) => h.carsEvery ?? Infinity, play: (ctx, t, h, v, bed) => carPassing(ctx, bed.pan('lane'), t, v * 0.35 * Number(h.cars), bed.noise(), bed.random) },
  ],
};

/** The pit's sound: `update(heard, volume)` each frame with `pitHeard`'s answer and the `pitVolume` param. */
export class PitAudio extends PlaceBed<PitHeard> {
  constructor(hub: SoundHub, random: Random) {
    super(hub, random, PIT_BED);
  }
}
