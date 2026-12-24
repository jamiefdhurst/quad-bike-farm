// The workshop's own sounds (#2191): the work of a job by hand, heard where the part is. A screw ticks round and tightens to a short creak, a
// spanner goes on in quarter turns with a knock as it is put back on the hex, the socket set's ratchet clicks coming back, a pour runs into
// the filler with its note rising as it fills and glugs from the bottle and drips at the end, a cap pops, a rubber boot squeaks, a part laid
// on the bench knocks for what it is made of, and a stripped thread and a rounded hex each sound wrong in their own way.
//
// All procedural. Each sound is grains made once as samples (`grainSamples`, pure and deterministic), played at load-made buffers through a
// pool of voices made at load (`attach`), so nothing is made in play but the one-shot source each grain needs. A hold's sound is planned a
// frame at a time from the same reading the hold meter shows (workshop/holdMeter.ts HoldMeter: how far along, its window, which part of it),
// by `HoldPlan` (pure), so the sound and the bar can't disagree; `renderHold` and `renderBurst` play the same plans offline into samples, for
// tools/renderHandSounds.mjs and the tests. workshop/handSound.ts says which sound each step makes; workshop/handJobHost.ts plays them.
// Jamie, 24 December 2026: "Sounds for pouring, screwing things in, etc. could be better". Every other hold on E plays these too (#2230,
// audio/holdSounds.ts): a pour of petrol, diesel, oil, an additive, coolant or water, the feed bucket's pellets and a forkful of muck.

import type { Random } from '../core/saveData.ts';
import type { Where } from './soundHub.ts';

/** Every sound of the workshop's own, by the name a step's kind gives it (workshop/handSound.ts) and the console plays it by. */
export const HAND_SOUNDS = [
  'screw', 'spanner', 'ratchet', 'pourOil', 'pourCoolant', 'pourPetrol', 'air', 'wash', 'handWork', 'footPump', 'rasp', 'hammer', 'lever', 'snip',
  'capOff', 'capOn', 'rubberOff', 'rubberOn', 'partOff', 'partOn', 'press', 'adjuster', 'laidMetal', 'laidSoft', 'stripped', 'rounded',
  'pourWater', 'feed', 'muck',
] as const;
export type HandSoundKind = typeof HAND_SOUNDS[number];

/** Whether `name` is one of the workshop's sounds. */
export function isHandSound(name: string): name is HandSoundKind {
  return HAND_SOUNDS.some((k) => k === name);
}

/** Each sound's level (the Tune tab's "Workshop sounds"), against the grains' own peak of about 0.8, and where they are heard from. */
export const DEFAULT_WORKSHOP_SOUND_PARAMS = {
  volume: 1, // all of them together
  refDistance: 1.5, // m from the part each is heard at its full level, fading beyond
  screw: 0.36, // a screwdriver ticking a screw in or out, and its creak as it comes tight
  spanner: 0.32, // a spanner's quarter turns on a bolt or nut, and its knock as it is put back on the hex
  ratchet: 0.38, // the socket set driving a bolt, and its ratchet clicking coming back
  pourOil: 0.34, // oil poured into a filler: its stream, glugs from the bottle and the last drips
  pourCoolant: 0.34, // coolant poured in
  pourPetrol: 0.34, // petrol or diesel poured from a can, into a tank or the generator, or into the can at a pump (#2230)
  air: 0.24, // the compressor's air at a tyre valve, or the jets blown through
  wash: 0.3, // a part swilled in the parts washer
  handWork: 0.26, // any other work by hand: wrapping, easing, oiling, drilling
  footPump: 0.3, // the foot pump's strokes
  rasp: 0.26, // the feeler gauge, the points file, the wire brush
  hammer: 0.34, // the hammer
  lever: 0.32, // the tyre levers
  snip: 0.34, // the pliers
  capOff: 0.3, // a filler, tank or radiator cap pulled off: a pop
  capOn: 0.32, // and twisted back on: its thread and a clunk
  rubberOff: 0.32, // the plug cap off its plug, a filter or boot out: a rubbery squeak
  rubberOn: 0.32, // and pushed back on
  partOff: 0.3, // anything else pulled off or lifted out
  partOn: 0.28, // anything else pushed home or set down in its place
  press: 0.2, // any other press by hand
  adjuster: 0.18, // a turn of an adjuster: a click a detent
  laidMetal: 0.36, // a metal part laid on the bench
  laidSoft: 0.32, // a rubber, paper or cloth one
  stripped: 0.2, // a thread stripped: a gritty crunch as it gives
  rounded: 0.22, // a hex rounded off: the spanner skidding round its corners
  pourWater: 0.26, // water from the hose into the sprayer's tank (#2230)
  feed: 0.3, // feed pellets poured from the bucket, or scooped into it at the bin
  muck: 0.34, // a forkful of muck thrown into the tip trailer's tub
};
export type WorkshopSoundParams = typeof DEFAULT_WORKSHOP_SOUND_PARAMS;

export const WORKSHOP_SOUND_PARAM_RANGES: Record<string, [number, number, number]> = Object.fromEntries(
  Object.keys(DEFAULT_WORKSHOP_SOUND_PARAMS).map((k) => [k, k === 'volume' ? [0, 2, 0.01] : k === 'refDistance' ? [0.5, 6, 0.1] : [0, 1, 0.01]]),
);

// ---- The grains, made once as samples ----

/** The grains the sounds are made of. */
export const GRAINS = [
  'tick', 'creak', 'thread', 'knock', 'drive', 'clicks', 'strip', 'skid', 'glug', 'drip', 'pop', 'twist', 'squeakOff', 'squeakOn', 'scrape',
  'seat', 'handle', 'laidMetal', 'laidSoft', 'detent', 'blast', 'slosh', 'rub', 'stroke', 'hammer', 'stretch', 'snip', 'rattle', 'forkful',
] as const;
export type Grain = typeof GRAINS[number];

const TAU = 2 * Math.PI;

/** A deterministic noise stream in -1 to 1. */
function noiseFrom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}

/** A damped ring at `f` Hz, `t` seconds after it was struck. */
const ring = (t: number, f: number, decay: number): number => (t < 0 ? 0 : Math.sin(TAU * f * t) * Math.exp(-t * decay));

/** A band-pass resonator (a biquad's constant-peak band-pass), run over `x` in place of it. */
export function resonate(x: Float32Array, f: number, q: number, rate: number): Float32Array<ArrayBuffer> {
  const w = (TAU * f) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const [b0, b2, a1, a2] = [alpha / a0, -alpha / a0, (-2 * Math.cos(w)) / a0, (1 - alpha) / a0];
  const out = new Float32Array(x.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const y = b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x[i], y1, y];
    out[i] = y;
  }
  return out;
}

/** Samples of `seconds` from `f(t, noise)`, scaled to `peak`, with a 3 ms fade at the end so it never ends on a click. */
function make(rate: number, seconds: number, seed: number, f: (t: number, noise: () => number, i: number) => number, peak = 0.8): Float32Array<ArrayBuffer> {
  const n = Math.max(1, Math.round(rate * seconds));
  const out = new Float32Array(n);
  const noise = noiseFrom(seed);
  for (let i = 0; i < n; i++) out[i] = f(i / rate, noise, i);
  return shaped(out, rate, peak);
}

function shaped(out: Float32Array<ArrayBuffer>, rate: number, peak: number): Float32Array<ArrayBuffer> {
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  const fade = Math.round(rate * 0.003);
  for (let i = 0; i < out.length; i++) out[i] *= (top > 0 ? peak / top : 0) * Math.min(1, (out.length - 1 - i) / fade);
  return out;
}

/** Excitation through resonators: the noise or clicks `x` rung through each [Hz, Q, level], summed. */
function rungThrough(x: Float32Array, rate: number, modes: number[][]): Float32Array<ArrayBuffer> {
  const out = new Float32Array(x.length);
  for (const [f, q, level] of modes) {
    const r = resonate(x, f, q, rate);
    for (let i = 0; i < out.length; i++) out[i] += r[i] * level;
  }
  return out;
}

/** A train of stick-slip clicks whose rate goes from `lo` to `hi` per second over `seconds`, each a short burst of noise. */
function stickSlip(rate: number, seconds: number, lo: number, hi: number, seed: number, jitter = 0.25): Float32Array<ArrayBuffer> {
  const n = Math.round(rate * seconds);
  const x = new Float32Array(n);
  const noise = noiseFrom(seed);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    phase += (lo + (hi - lo) * (t / seconds)) / rate;
    if (phase >= 1) {
      phase -= 1 + noise() * jitter;
      const strength = 0.6 + 0.4 * Math.abs(noise());
      for (let k = 0; k < 40 && i + k < n; k++) x[i + k] += noise() * Math.exp(-k / 6) * strength;
    }
  }
  return x;
}

/** A bubble: a damped sine whose pitch rises as it closes, as a glug from a bottle or a drip into the filler does. */
const bubble = (t: number, f0: number, rise: number, decay: number): number => (t < 0 ? 0 : Math.sin(TAU * f0 * (t + (rise * t * t) / 2)) * Math.exp(-t * decay) * Math.min(1, t / 0.002));

/** An envelope that comes in over `a` seconds and goes out over the last `r` of `len`. */
const env = (t: number, len: number, a: number, r: number): number => Math.max(0, Math.min(1, t / a, (len - t) / r));

/**
 * One grain as samples, deterministic. `variant` changes its noise only, so a run of ticks isn't the same tick over and over.
 */
export function grainSamples(grain: Grain, rate: number, variant = 0): Float32Array<ArrayBuffer> {
  const seed = 2191 + GRAINS.indexOf(grain) * 97 + variant * 7919;
  let lp = 0;
  let lp2 = 0;
  const low = (x: number, k: number): number => (lp += (x - lp) * k);
  const low2 = (x: number, k: number): number => (lp2 += (x - lp2) * k);
  switch (grain) {
    case 'tick': // the screwdriver's blade turning in the slot: a dry click with the screw's head ringing faintly
      return make(rate, 0.05, seed, (t, n) => n() * Math.exp(-t * 900) * 0.8 + ring(t, 3100, 160) * 0.45 + ring(t, 1250, 90) * 0.35 + ring(t, 240, 60) * 0.2);
    case 'creak': { // a screw or bolt coming tight: stick-slip through the part, faster as it binds, cut short as it stops
      const len = 0.2;
      const x = rungThrough(stickSlip(rate, len, 90, 240, seed), rate, [[820, 9, 1], [1900, 12, 0.7], [3300, 14, 0.35]]);
      for (let i = 0; i < x.length; i++) x[i] *= env(i / rate, len, 0.03, 0.02);
      return shaped(x, rate, 0.8);
    }
    case 'thread': { // a spanner's quarter turn: the thread grinding round under load, gritty, with the bolt ringing under it
      const len = 0.24;
      const x = make(rate, len, seed, (t, n) => (low(n(), 0.35) + (Math.abs(n()) > 0.94 ? n() * 2 : 0)) * env(t, len, 0.03, 0.06), 1);
      return shaped(rungThrough(x, rate, [[650, 3, 1], [1700, 6, 0.6], [2900, 9, 0.25]]), rate, 0.8);
    }
    case 'knock': // the spanner taken off and put back on the hex: a bright clink of steel on steel
      return make(rate, 0.18, seed, (t, n) => ring(t, 2350, 55) * 0.6 + ring(t, 3900, 80) * 0.35 + ring(t, 6100, 120) * 0.2 + n() * Math.exp(-t * 700) * 0.5);
    case 'drive': { // the socket set's drive stroke: a duller grind than the spanner's, the bolt turning on
      const len = 0.22;
      const x = make(rate, len, seed, (t, n) => low(n(), 0.25) * env(t, len, 0.04, 0.06), 1);
      return shaped(rungThrough(x, rate, [[420, 3, 1], [1100, 6, 0.5]]), rate, 0.8);
    }
    case 'clicks': // its ratchet coming back: seven quick bright clicks of the pawl over the teeth
      return make(rate, 0.24, seed, (t, n) => {
        const dt = t % 0.03;
        return t < 0.21 ? n() * Math.exp(-dt * 1500) * 0.6 + ring(dt, 4300, 300) * 0.4 + ring(dt, 1650, 200) * 0.3 : 0;
      });
    case 'strip': { // a thread stripping: a gritty crunch as the turns tear out, and the tool lurching as it gives
      const len = 0.45;
      const x = rungThrough(stickSlip(rate, len, 260, 60, seed, 0.6), rate, [[900, 4, 1], [2600, 6, 0.6]]);
      for (let i = 0; i < x.length; i++) x[i] = x[i] * env(i / rate, len, 0.005, 0.15) + Math.sin(TAU * (380 - 200 * (i / rate)) * (i / rate)) * Math.exp(-(i / rate) * 9) * 0.15;
      return shaped(x, rate, 0.8);
    }
    case 'skid': // a spanner skidding round a rounded hex: a scraping squeal, its note falling as it goes
      return make(rate, 0.35, seed, (t, n) => {
        const f = 1400 - 900 * t + 40 * Math.sin(TAU * 35 * t);
        return Math.sin(TAU * f * t) * env(t, 0.35, 0.01, 0.12) * 0.5 + (n() - low(n(), 0.2)) * Math.exp(-t * 6) * 0.5;
      });
    case 'glug': // a glug from the bottle as air goes back in: a bubble whose pitch rises
      return make(rate, 0.07, seed, (t, n) => bubble(t, 260, 9, 45) + low(n(), 0.1) * Math.exp(-t * 60) * 0.3);
    case 'drip': // a last drip into the filler
      return make(rate, 0.06, seed, (t) => bubble(t, 1250, 15, 80) * 0.9 + ring(t, 3400, 400) * 0.2);
    case 'pop': // a cap pulled off: the air in the neck popping, a little thump of the cap
      return make(rate, 0.16, seed, (t, n) => n() * Math.exp(-t * 400) * 0.7 + ring(t, 520, 60) * 0.6 + ring(t, 160, 30) * 0.4);
    case 'twist': // a cap twisted on: its thread ticking round, then it seats with a clunk
      return make(rate, 0.34, seed, (t, n) => {
        const k = t < 0.18 ? t % 0.06 : -1;
        const tick = k >= 0 ? n() * Math.exp(-k * 1100) * 0.5 + ring(k, 1800, 140) * 0.3 : 0;
        const c = t - 0.2;
        return tick + (c >= 0 ? ring(c, 210, 30) * 0.7 + ring(c, 900, 80) * 0.4 + n() * Math.exp(-c * 500) * 0.4 : 0);
      });
    case 'squeakOff': // rubber pulled off: a squeak climbing as it stretches, a soft pop as it lets go
      return make(rate, 0.24, seed, (t, n) => {
        const f = 650 + 3300 * Math.min(t, 0.15);
        const rough = 0.6 + 0.4 * Math.sin(TAU * 90 * t);
        const p = t - 0.17;
        return Math.sin(TAU * f * t) * rough * env(t, 0.17, 0.02, 0.02) * 0.5 + (p >= 0 ? ring(p, 300, 45) * 0.5 + n() * Math.exp(-p * 500) * 0.3 : 0);
      });
    case 'squeakOn': // rubber pushed on: a squeak falling as it slides home, a soft thud as it seats
      return make(rate, 0.24, seed, (t, n) => {
        const f = 1000 - 2400 * Math.min(t, 0.15);
        const p = t - 0.16;
        return Math.sin(TAU * f * t) * (0.6 + 0.4 * Math.sin(TAU * 70 * t)) * env(t, 0.16, 0.02, 0.03) * 0.45 + (p >= 0 ? ring(p, 140, 30) * 0.6 + low(n(), 0.2) * Math.exp(-p * 60) * 0.4 : 0);
      });
    case 'scrape': // a part pulled off: a short scrape as it comes, and a light knock as it clears
      return make(rate, 0.24, seed, (t, n) => low(n(), 0.3) * env(t, 0.14, 0.02, 0.04) * 0.6 + ring(t - 0.15, 420, 40) * 0.5);
    case 'seat': // a part pushed home: a solid clunk as it seats
      return make(rate, 0.2, seed, (t, n) => ring(t, 170, 30) * 0.7 + ring(t, 650, 70) * 0.4 + n() * Math.exp(-t * 600) * 0.5);
    case 'handle': // a plain press by hand: a soft knock and the scuff of a hand on it
      return make(rate, 0.16, seed, (t, n) => ring(t, 260, 40) * 0.5 + low(n(), 0.15) * Math.exp(-t * 35) * 0.6);
    case 'laidMetal': // a metal part laid on the bench: the bench's thud and the part's own ring
      return make(rate, 0.3, seed, (t, n) => ring(t, 110, 25) * 0.5 + ring(t, 1450, 35) * 0.4 + ring(t, 2900, 50) * 0.25 + ring(t, 4700, 80) * 0.15 + n() * Math.exp(-t * 800) * 0.4);
    case 'laidSoft': // a rubber, paper or cloth part laid there: a dull soft thud
      return make(rate, 0.22, seed, (t, n) => ring(t, 95, 30) * 0.6 + low(n(), 0.1) * Math.exp(-t * 40) * 0.5);
    case 'detent': // an adjuster turned a click: a small crisp click
      return make(rate, 0.07, seed, (t, n) => ring(t, 3600, 250) * 0.5 + ring(t, 1300, 150) * 0.4 + n() * Math.exp(-t * 1200) * 0.4);
    case 'blast': // the compressor's air: a hiss with no rumble in it, a little flutter as it goes in
      return make(rate, 0.3, seed, (t, n) => {
        const x = n();
        return (x - low(x, 0.3)) * env(t, 0.3, 0.02, 0.08) * (0.85 + 0.15 * Math.sin(TAU * 23 * t));
      });
    case 'slosh': // a part swilled in the washer's solvent: a wash of low noise rolling, and a few bubbles
      return make(rate, 0.5, seed, (t, n) => low(n(), 0.05) * 6 * (0.5 + 0.5 * Math.sin(TAU * 5 * t)) * env(t, 0.5, 0.06, 0.15) + bubble(t - 0.2, 420, 6, 50) * 0.3 + bubble(t - 0.33, 520, 6, 60) * 0.2);
    case 'rub': // work by hand, or a file or brush: a stroke of rasping noise
      return make(rate, 0.3, seed, (t, n) => {
        const x = low(n(), 0.45);
        return (x - low2(x, 0.06)) * Math.sin((Math.PI * t) / 0.3);
      });
    case 'stroke': // the foot pump: a chuff of air pushed through, the barrel's thud under it
      return make(rate, 0.42, seed, (t, n) => low(n(), 0.3) * Math.min(1, t * 30) * Math.exp(-t * 8) * 0.6 + ring(t, 140, 22) * 0.35);
    case 'hammer': // the hammer: a hard knock with the struck part ringing
      return make(rate, 0.25, seed, (t, n) => ring(t, 1800, 40) * 0.4 + ring(t, 3300, 70) * 0.25 + ring(t, 120, 25) * 0.6 + n() * Math.exp(-t * 900) * 0.7);
    case 'stretch': // the tyre levers: the rubber groaning as the bead is levered over, then the lever's clink on the rim
      return make(rate, 0.4, seed, (t, n) => {
        const f = 230 + 250 * t;
        const c = t - 0.3;
        return Math.sin(TAU * f * t) * (0.5 + 0.5 * Math.sin(TAU * 60 * t)) * env(t, 0.28, 0.05, 0.05) * 0.5 + (c >= 0 ? ring(c, 2600, 60) * 0.5 + n() * Math.exp(-c * 700) * 0.3 : 0);
      });
    case 'snip': // the pliers: a snip and their jaws ringing
      return make(rate, 0.12, seed, (t, n) => n() * Math.exp(-t * 1000) * 0.7 + ring(t, 2900, 90) * 0.4 + ring(t, 5200, 150) * 0.2);
    case 'rattle': { // feed pellets poured: a dense patter of little hard clicks on the trough or the bucket, thinning as the scoop empties
      const len = 0.3;
      const x = new Float32Array(Math.round(rate * len));
      const noise = noiseFrom(seed);
      for (let i = 0; i < x.length; i++) {
        if (Math.abs(noise()) >= (450 * env(i / rate, len, 0.03, 0.16)) / rate) continue; // about 450 pellets a second at the full
        const hard = 0.5 + 0.5 * Math.abs(noise());
        for (let k = 0; k < 24 && i + k < x.length; k++) x[i + k] += noise() * Math.exp(-k / 4) * hard;
      }
      return shaped(rungThrough(x, rate, [[2600, 3, 1], [4800, 4, 0.6], [1100, 2.5, 0.45]]), rate, 0.8);
    }
    case 'forkful': // muck forked: the tines scraped into the heap with a wet squelch, then the forkful's soft heavy thud in the tub
      return make(rate, 0.62, seed, (t, n) => {
        const scoop = low(n(), 0.12) * env(t, 0.2, 0.03, 0.07) * 3 * (0.6 + 0.4 * Math.sin(TAU * 31 * t));
        const l = t - 0.38;
        return scoop + (l >= 0 ? ring(l, 85, 22) * 0.7 + low2(n(), 0.08) * Math.exp(-l * 18) * 2.5 + ring(l, 520, 45) * 0.15 : 0);
      });
  }
  return new Float32Array(1);
}

// ---- What plays when ----

/** One grain to play: which, how fast (its pitch), how loud against the sound's level, and how many seconds from now. */
export interface GrainPlay { grain: Grain; rate: number; level: number; at: number }

/** The meter's reading a hold's sound follows: how far along the bar, its window (null with none) and which part of it the hold is in. */
export interface HoldReading { fill: number; band: [number, number] | null; zone: 'short' | 'good' | 'over' | null }

/** A pour's own: the band its stream sounds through as the level rises (Hz), how often a glug (or a bubble) comes and its pitch, and which. */
interface Liquid { lo: number; hi: number; q: number; glugEvery: number; glugRate: number; drips: number; grain: Grain }
export const LIQUIDS: Record<'pourOil' | 'pourCoolant' | 'pourPetrol' | 'pourWater', Liquid> = {
  pourOil: { lo: 330, hi: 820, q: 2.2, glugEvery: 0.34, glugRate: 0.72, drips: 2, grain: 'glug' }, // slow and low: thick oil
  pourCoolant: { lo: 480, hi: 1250, q: 2.6, glugEvery: 0.22, glugRate: 1, drips: 3, grain: 'glug' },
  pourPetrol: { lo: 620, hi: 1600, q: 2.8, glugEvery: 0.16, glugRate: 1.25, drips: 3, grain: 'glug' }, // quick and bright
  // A hose into a tank (#2230): a broad rush whose note rises as the tank fills, with a quick patter of small bubbles where it lands, as no air
  // goes back up a hose to glug.
  pourWater: { lo: 280, hi: 1050, q: 1.3, glugEvery: 0.06, glugRate: 1.5, drips: 4, grain: 'drip' },
};
export type PourKind = keyof typeof LIQUIDS;
export const isPour = (k: string): k is PourKind => k in LIQUIDS;

/** Where a hold is up to, from its reading: 0 at the start to 1 at the window's start (or the bar's end with no window), and how far into the window. */
export function holdProgress(r: HoldReading): { up: number, into: number } {
  if (!r.band) return { up: Math.min(1, Math.max(0, r.fill)), into: 0 };
  const [a, b] = r.band;
  return { up: Math.min(1, Math.max(0, a > 0 ? r.fill / a : 1)), into: Math.min(1, Math.max(0, b > a ? (r.fill - a) / (b - a) : 0)) };
}

/** The repeated work of each hold that isn't a fixing or a pour: its grain, how often, and how much it rises in pitch as the hold goes on. */
const WORK: Partial<Record<HandSoundKind, { grain: Grain, every: number, rise: number }>> = {
  air: { grain: 'blast', every: 0.2, rise: 0.3 }, // a tyre filling rises
  wash: { grain: 'slosh', every: 0.4, rise: 0 },
  handWork: { grain: 'rub', every: 0.34, rise: 0 },
  footPump: { grain: 'stroke', every: 0.6, rise: 0.25 }, // harder to push as it fills
  rasp: { grain: 'rub', every: 0.2, rise: 0 },
  hammer: { grain: 'hammer', every: 0.5, rise: 0 },
  lever: { grain: 'stretch', every: 0.7, rise: 0.2 },
  feed: { grain: 'rattle', every: 0.24, rise: 0.15 }, // the bucket at the bin rings higher as it fills
  muck: { grain: 'forkful', every: 0.95, rise: 0 },
};

/**
 * A hold's sound, planned a frame at a time from the meter's reading (pure). A fixing done up (a window) works towards tight: a screw's ticks
 * slow and ring higher, a spanner's turns grind harder, and coming into the window it creaks tight, so "good" is heard; past it the step's
 * own stripped sound plays (handJobHost.ts). Undone (no window) it cracks free first, then runs freer. Other work repeats its own grain.
 */
export class HoldPlan {
  declare kind: HandSoundKind;
  declare random: Random;
  declare t: number;
  declare next: number;
  declare started: boolean;
  declare creaked: boolean;

  constructor(kind: HandSoundKind, random: Random) {
    this.kind = kind;
    this.random = random;
    this.t = 0;
    this.next = 0;
    this.started = false;
    this.creaked = false;
  }

  /** The grains to start this frame, `dt` seconds on, with the meter's reading as it is now. */
  step(r: HoldReading, dt: number): GrainPlay[] {
    const out: GrainPlay[] = [];
    const { up, into } = holdProgress(r);
    const tight = !!r.band; // done up against a window; without one it is being undone (or the work has no window)
    const first = !this.started;
    this.started = true;
    this.t += dt;
    const k = this.kind;
    const fixing = k === 'screw' || k === 'spanner' || k === 'ratchet';
    if (fixing && tight && r.zone !== 'short' && r.zone !== null && !this.creaked) {
      this.creaked = true; // come up to tight: the creak that says let go now
      out.push({ grain: 'creak', rate: k === 'screw' ? 1 : k === 'spanner' ? 0.7 : 0.78, level: 1, at: 0 });
    }
    if (fixing && !tight && first) out.push({ grain: 'creak', rate: 0.6, level: 0.9, at: 0 }); // cracking free
    if (this.t < this.next) return out;
    const jig = 0.94 + this.random() * 0.12;
    if (k === 'screw') {
      const every = tight ? (r.zone === 'short' ? 0.13 + 0.05 * up : 0.3) : 0.11;
      this.next = this.t + every * jig;
      out.push({ grain: 'tick', rate: (tight ? 1 + 0.25 * up + 0.1 * into : 1.05 - 0.1 * up) * jig, level: tight ? (r.zone === 'short' ? 0.55 + 0.45 * up : 0.45) : 0.65, at: 0 });
    } else if (k === 'spanner') {
      const every = 0.55 + 0.12 * up;
      this.next = this.t + every * jig;
      out.push({ grain: 'thread', rate: (tight ? 1 - 0.18 * up : 1.05) * jig, level: tight ? 0.6 + 0.4 * up : 0.7, at: 0 });
      out.push({ grain: 'knock', rate: (1 + 0.08 * up) * jig, level: 0.8, at: 0.3 });
    } else if (k === 'ratchet') {
      const every = 0.46 + 0.1 * up;
      this.next = this.t + every * jig;
      const good = tight && r.zone !== 'short'; // tight: the drive strains and the pawl's clicks come quicker
      out.push({ grain: 'drive', rate: (tight ? 1 - 0.15 * up : 1.05) * jig, level: good ? 1.2 : tight ? 0.55 + 0.45 * up : 0.6, at: 0 });
      out.push({ grain: 'clicks', rate: (good ? 1.25 : 1) * jig, level: 0.75, at: 0.24 });
    } else {
      const w = WORK[k];
      if (!w) return out;
      this.next = this.t + w.every * jig;
      out.push({ grain: w.grain, rate: (1 + w.rise * Math.max(up, r.fill)) * jig, level: 0.8 + 0.2 * up, at: 0 });
    }
    return out;
  }
}

/** A pour's stream as it is this frame: the band's middle (Hz) and its level, against the pour's own. */
export interface PourNow { centre: number; level: number; q: number }

/**
 * A pour, planned a frame at a time from the meter's reading (pure): the stream's note rising from the liquid's low to its high as the level
 * comes up to the window's end, with a glug from the bottle every so often (more often as it empties) and, when it ends, `drips` last drips.
 */
export class PourPlan {
  declare kind: PourKind;
  declare random: Random;
  declare t: number;
  declare next: number;

  constructor(kind: PourKind, random: Random) {
    this.kind = kind;
    this.random = random;
    this.t = 0;
    this.next = 0.12;
  }

  step(r: HoldReading, dt: number): { stream: PourNow, grains: GrainPlay[] } {
    const L = LIQUIDS[this.kind];
    const full = Math.min(1, Math.max(0, r.band ? r.fill / r.band[1] : r.fill)); // the filler full at the window's end
    this.t += dt;
    const grains: GrainPlay[] = [];
    if (this.t >= this.next) {
      this.next = this.t + L.glugEvery * (1 - 0.35 * full) * (0.7 + this.random() * 0.6);
      grains.push({ grain: L.grain, rate: L.glugRate * (0.85 + this.random() * 0.3) * (1 + 0.3 * full), level: 0.45 + this.random() * 0.25, at: 0 });
    }
    const swell = 0.85 + 0.15 * Math.sin(this.t * 11) * Math.sin(this.t * 3.7);
    return { stream: { centre: L.lo + (L.hi - L.lo) * full, level: Math.min(1, this.t / 0.08) * swell, q: L.q }, grains };
  }

  /** The last drips as the pour stops. */
  end(): GrainPlay[] {
    const L = LIQUIDS[this.kind];
    return Array.from({ length: L.drips }, (_, i) => ({ grain: 'drip' as const, rate: L.glugRate * (1.1 + this.random() * 0.25), level: 0.7 - i * 0.15, at: 0.12 + i * (0.22 + i * 0.12) }));
  }
}

/** A one-off of each sound: a press's, and a hold's sound in brief for a press done with that tool. */
export const BURSTS: Record<HandSoundKind, GrainPlay[]> = {
  screw: [0, 0.13, 0.26].map((at, i) => ({ grain: 'tick' as const, rate: 1 + i * 0.08, level: 0.8, at })),
  spanner: [{ grain: 'thread', rate: 1, level: 0.8, at: 0 }, { grain: 'knock', rate: 1, level: 0.8, at: 0.3 }],
  ratchet: [{ grain: 'drive', rate: 1, level: 0.8, at: 0 }, { grain: 'clicks', rate: 1, level: 0.8, at: 0.24 }],
  pourOil: [{ grain: 'glug', rate: 0.72, level: 0.8, at: 0 }, { grain: 'drip', rate: 0.8, level: 0.6, at: 0.2 }],
  pourCoolant: [{ grain: 'glug', rate: 1, level: 0.8, at: 0 }, { grain: 'drip', rate: 1.1, level: 0.6, at: 0.18 }],
  pourPetrol: [{ grain: 'glug', rate: 1.25, level: 0.8, at: 0 }, { grain: 'drip', rate: 1.3, level: 0.6, at: 0.15 }],
  air: [{ grain: 'blast', rate: 1, level: 0.9, at: 0 }],
  wash: [{ grain: 'slosh', rate: 1, level: 0.9, at: 0 }],
  handWork: [{ grain: 'rub', rate: 1, level: 0.9, at: 0 }],
  footPump: [{ grain: 'stroke', rate: 1, level: 0.9, at: 0 }],
  rasp: [{ grain: 'rub', rate: 1.6, level: 0.9, at: 0 }],
  hammer: [{ grain: 'hammer', rate: 1, level: 0.9, at: 0 }],
  lever: [{ grain: 'stretch', rate: 1, level: 0.9, at: 0 }],
  snip: [{ grain: 'snip', rate: 1, level: 0.9, at: 0 }],
  capOff: [{ grain: 'pop', rate: 1, level: 0.9, at: 0 }],
  capOn: [{ grain: 'twist', rate: 1, level: 0.9, at: 0 }],
  rubberOff: [{ grain: 'squeakOff', rate: 1, level: 0.9, at: 0 }],
  rubberOn: [{ grain: 'squeakOn', rate: 1, level: 0.9, at: 0 }],
  partOff: [{ grain: 'scrape', rate: 1, level: 0.9, at: 0 }],
  partOn: [{ grain: 'seat', rate: 1, level: 0.9, at: 0 }],
  press: [{ grain: 'handle', rate: 1, level: 0.9, at: 0 }],
  adjuster: [{ grain: 'detent', rate: 1, level: 0.9, at: 0 }],
  laidMetal: [{ grain: 'laidMetal', rate: 1, level: 0.9, at: 0 }],
  laidSoft: [{ grain: 'laidSoft', rate: 1, level: 0.9, at: 0 }],
  stripped: [{ grain: 'strip', rate: 1, level: 1, at: 0 }],
  rounded: [{ grain: 'skid', rate: 1, level: 1, at: 0 }],
  pourWater: [0, 0.06, 0.13, 0.2].map((at, i) => ({ grain: 'drip' as const, rate: 1.5 + ((i * 0.37) % 0.4), level: 0.75 - i * 0.1, at })),
  feed: [{ grain: 'rattle', rate: 1, level: 0.9, at: 0 }],
  muck: [{ grain: 'forkful', rate: 1, level: 0.9, at: 0 }],
};

/** The sounds whose hold follows its window (a fixing or work by hand) or runs as a stream (a pour); the rest are one-offs. */
export const HOLD_SOUNDS: HandSoundKind[] = HAND_SOUNDS.filter((k) => isPour(k) || k === 'screw' || k === 'spanner' || k === 'ratchet' || !!WORK[k]);

// ---- Offline, for the renders and the tests ----

/** The pour's stream as samples: white noise through two band-passes at the plan's middle and an octave and a bit up, as `attach` builds it. */
function pourStreamInto(out: Float32Array, rate: number, from: number, to: number, now: PourNow, noise: () => number, state: number[]): void {
  // Two biquad band-passes run sample by sample with their middle set for this stretch, as the live chain's filters follow setTargetAtTime.
  const bp = (f: number, q: number, s: number): number[] => {
    const w = (TAU * f) / rate;
    const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    return [alpha / a0, -alpha / a0, (-2 * Math.cos(w)) / a0, (1 - alpha) / a0, s];
  };
  const filters = [bp(now.centre, now.q, 0), bp(now.centre * 2.1, now.q * 1.5, 4)];
  for (let i = from; i < to && i < out.length; i++) {
    const x = noise();
    let sum = 0;
    for (const [b0, b2, a1, a2, s] of filters) {
      const y = b0 * x + b2 * state[s + 1] - a1 * state[s + 2] - a2 * state[s + 3];
      state[s + 1] = state[s];
      state[s] = x;
      state[s + 3] = state[s + 2];
      state[s + 2] = y;
      sum += s ? y * 0.45 : y;
    }
    out[i] += sum * now.level * POUR_STREAM;
  }
}

/** The stream's level against a grain's, so a pour's run of noise sits with its glugs. */
const POUR_STREAM = 1.6;

/** `grains` mixed into `out` from sample `from`, at `level`, each read at its own rate (its pitch). */
function mixGrains(out: Float32Array, rate: number, from: number, grains: GrainPlay[], level: number, cache: Map<string, Float32Array>, variant: number): void {
  for (const g of grains) {
    const key = `${g.grain}${variant % 3}`;
    let s = cache.get(key);
    if (!s) cache.set(key, (s = grainSamples(g.grain, rate, variant % 3)));
    const start = from + Math.round(g.at * rate);
    for (let j = 0; ; j++) {
      const p = j * g.rate;
      const i0 = Math.floor(p);
      if (i0 + 1 >= s.length || start + j >= out.length) break;
      out[start + j] += (s[i0] + (s[i0 + 1] - s[i0]) * (p - i0)) * g.level * level;
    }
  }
}

/** One sound's one-off as samples, at its level (before the master). */
export function renderBurst(kind: HandSoundKind, rate: number, P: WorkshopSoundParams = DEFAULT_WORKSHOP_SOUND_PARAMS): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(rate * 1.2));
  mixGrains(out, rate, Math.round(rate * 0.02), BURSTS[kind], P[kind] * P.volume, new Map(), 0);
  return out;
}

/**
 * A hold of `kind` played through offline: E held for `seconds`, the meter's reading each frame as holdMeter makes it for a step that wants
 * `need` seconds and is good let go before `limit` (0: no window, undone), its window `pastShare` short of the bar's end, then let go.
 */
export function renderHold(kind: HandSoundKind, rate: number, random: Random, { need, limit, seconds, pastShare = 0.22 }: { need: number, limit: number, seconds: number, pastShare?: number }, P: WorkshopSoundParams = DEFAULT_WORKSHOP_SOUND_PARAMS): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(rate * (seconds + 1.6)));
  const level = P[kind] * P.volume;
  const cache = new Map<string, Float32Array>();
  const dt = 1 / 60;
  const pour = isPour(kind) ? new PourPlan(kind, random) : null;
  const plan = pour ? null : new HoldPlan(kind, random);
  const noise = noiseFrom(77);
  const state = [0, 0, 0, 0, 0, 0, 0, 0];
  let n = 0;
  for (let t = 0; t < seconds; t += dt, n++) {
    const reading = readingAt(t, need, limit, pastShare);
    const from = Math.round(t * rate);
    if (pour) {
      const { stream, grains } = pour.step(reading, dt);
      pourStreamInto(out, rate, from, Math.round((t + dt) * rate), { ...stream, level: stream.level * level }, noise, state);
      mixGrains(out, rate, from, grains, level, cache, n);
    } else if (plan) mixGrains(out, rate, from, plan.step(reading, dt), level, cache, n);
  }
  const end = Math.round(seconds * rate);
  if (pour) {
    for (let i = end; i < Math.min(out.length, end + Math.round(rate * 0.06)); i++) pourStreamInto(out, rate, i, i + 1, { centre: LIQUIDS[pour.kind].hi, level: level * (1 - (i - end) / (rate * 0.06)), q: LIQUIDS[pour.kind].q }, noise, state);
    mixGrains(out, rate, end, pour.end(), level, cache, n);
  }
  return out;
}

/** The meter's reading `t` seconds into a hold, as holdMeter.ts gives it (its zone by the job's rule: short of `need`, good to `limit`, over). */
export function readingAt(t: number, need: number, limit: number, pastShare = 0.22): HoldReading {
  if (!limit) return { fill: need > 0 ? Math.min(1, t / need) : 0, band: null, zone: null };
  const end = limit / (1 - pastShare);
  return { fill: Math.min(1, t / end), band: [need / end, limit / end], zone: t < need ? 'short' : t < limit ? 'good' : 'over' };
}

// ---- Live ----

/** The hub as the workshop's sounds play through it (engineAudio.ts's AudioHub): a stand-in in a test has none of it, and plays nothing. */
export interface WorkshopHub {
  ready?: boolean;
  paused?: boolean;
  ctx?: AudioContext | null;
  master?: AudioNode;
  params?: { muted?: boolean };
  listenerPosition?: Where | null;
}

/** How many grains can sound at once: each gets the next voice round, so one ringing on is cut only by the ninth after it. */
const VOICES = 8;

interface Voice { gain: GainNode; panner: PannerNode }

/** The workshop's sounds in the running game: built once the hub is (`attach`), then played by name, held, and let go. */
export class WorkshopAudio {
  declare hub: WorkshopHub | null;
  declare random: Random;
  declare params: WorkshopSoundParams;
  declare buffers: Map<string, AudioBuffer> | null;
  declare voices: Voice[];
  declare turn: number;
  declare stream: { gain: GainNode, low: BiquadFilterNode, high: BiquadFilterNode, panner: PannerNode } | null;
  declare plan: HoldPlan | null;
  declare pour: PourPlan | null;
  declare held: HandSoundKind | null;

  constructor(hub: WorkshopHub | null, random: Random, params: WorkshopSoundParams = { ...DEFAULT_WORKSHOP_SOUND_PARAMS }) {
    this.hub = hub;
    this.random = random;
    this.params = params;
    this.buffers = null; // every grain's buffers, made in attach
    this.voices = [];
    this.turn = 0;
    this.stream = null; // the pour's stream: noise looping through two band-passes, silent until a pour
    this.plan = null; // the hold under way's plan, or the pour's
    this.pour = null;
    this.held = null;
  }

  /** The hub's context once it is running and the sound isn't muted, or null. */
  live(): AudioContext | null {
    const h = this.hub;
    return h?.ready && h.ctx && h.master && !h.params?.muted && !h.paused ? h.ctx : null;
  }

  /** Makes every buffer and node the sounds need, once, as soon as the hub is built (each frame until then: it costs a check). */
  attach(): boolean {
    if (this.buffers) return true;
    const h = this.hub;
    if (!h?.ready || !h.ctx || !h.master) return false;
    const ctx = h.ctx;
    const master = h.master;
    const buffers = new Map<string, AudioBuffer>();
    for (const g of GRAINS) {
      for (let v = 0; v < 3; v++) {
        const s = grainSamples(g, ctx.sampleRate, v);
        const b = ctx.createBuffer(1, s.length, ctx.sampleRate);
        b.copyToChannel(s, 0);
        buffers.set(`${g}${v}`, b);
      }
    }
    const panner = (): PannerNode => {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = this.params.refDistance;
      p.maxDistance = 60;
      p.connect(master);
      return p;
    };
    this.voices = Array.from({ length: VOICES }, () => {
      const pan = panner();
      const gain = ctx.createGain();
      gain.connect(pan);
      return { gain, panner: pan };
    });
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    const n = noiseFrom(5);
    for (let i = 0; i < d.length; i++) d[i] = n();
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'bandpass';
    const high = ctx.createBiquadFilter();
    high.type = 'bandpass';
    const highLevel = ctx.createGain();
    highLevel.gain.value = 0.45;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = panner();
    src.connect(low).connect(gain);
    src.connect(high).connect(highLevel).connect(gain);
    gain.connect(pan);
    src.start();
    this.stream = { gain, low, high, panner: pan };
    this.buffers = buffers;
    return true;
  }

  /** Puts `panner` at `at`, or at the listener with no `at`. */
  place(panner: PannerNode, at: Where | null): void {
    panner.refDistance = this.params.refDistance;
    if (!at) {
      const l = this.hub?.listenerPosition;
      if (!l) return;
      at = l;
    }
    if (panner.positionX) {
      panner.positionX.value = at.x;
      panner.positionY.value = at.y;
      panner.positionZ.value = at.z;
    } else panner.setPosition(at.x, at.y, at.z);
  }

  /** `grains` of sound `kind`, started now and on, at `at`. */
  grains(kind: HandSoundKind, grains: GrainPlay[], at: Where | null, delay = 0): void {
    const ctx = this.live();
    const buffers = this.buffers;
    if (!ctx || !buffers || !grains.length) return;
    const level = this.params[kind] * this.params.volume;
    for (const g of grains) {
      const buffer = buffers.get(`${g.grain}${Math.floor(this.random() * 3)}`);
      if (!buffer) continue;
      const voice = this.voices[this.turn++ % this.voices.length];
      const when = ctx.currentTime + 0.01 + delay + g.at;
      voice.gain.gain.setValueAtTime(g.level * level, when);
      this.place(voice.panner, at);
      const src = ctx.createBufferSource(); // the one thing made to play a grain: a source plays only once
      src.buffer = buffer;
      src.playbackRate.value = g.rate;
      src.connect(voice.gain);
      src.start(when);
    }
  }

  /** Sound `kind` once: a press's, or in brief a hold's. */
  play(kind: HandSoundKind, at: Where | null = null): void {
    this.grains(kind, BURSTS[kind], at);
  }

  /** A frame of E held on a step whose sound is `kind`, with the meter's reading as the HUD has it this frame. */
  hold(kind: HandSoundKind, reading: HoldReading, dt: number, at: Where | null = null): void {
    if (this.held !== kind) {
      this.release(at);
      this.held = kind;
      this.pour = isPour(kind) ? new PourPlan(kind, this.random) : null;
      this.plan = this.pour ? null : new HoldPlan(kind, this.random);
    }
    if (this.pour) {
      const { stream, grains } = this.pour.step(reading, dt);
      this.streamTo(stream, at);
      this.grains(kind, grains, at);
    } else if (this.plan) this.grains(kind, this.plan.step(reading, dt), at);
  }

  /** The stream's band and level this frame, followed smoothly so it never steps. */
  streamTo(now: PourNow | null, at: Where | null): void {
    const s = this.stream;
    const any = this.hub?.ctx;
    // Stopping is done muted or paused too, or a pour let go while the sound is off would run on once it is back on.
    if ((!now || !this.held) && s && any) {
      s.gain.gain.setTargetAtTime(0, any.currentTime, 0.03);
      return;
    }
    const ctx = this.live();
    const held = this.held;
    if (!ctx || !s || !now || !held) return;
    const t = ctx.currentTime;
    s.low.frequency.setTargetAtTime(now.centre, t, 0.05);
    s.high.frequency.setTargetAtTime(now.centre * 2.1, t, 0.05);
    s.low.Q.value = now.q;
    s.high.Q.value = now.q * 1.5;
    s.gain.gain.setTargetAtTime(now.level * this.params[held] * this.params.volume * POUR_STREAM, t, 0.03);
    this.place(s.panner, at);
  }

  /** E let go, or the step ended under it: a pour stops and drips; the rest just stop. */
  release(at: Where | null = null): void {
    if (this.pour && this.held) {
      this.streamTo(null, at);
      this.grains(this.held, this.pour.end(), at);
    }
    this.held = null;
    this.plan = null;
    this.pour = null;
  }

  /**
   * Sound `kind` played through, for the console and the smoke test: a hold's as a fixing done up (wanting 0.6 s, good to 1.3 s) held to
   * just past good and let go, every grain scheduled ahead; a pour (pourThrough) to its line and let go.
   */
  playThrough(kind: HandSoundKind, at: Where | null = null): number {
    if (isPour(kind)) return this.pourThrough(kind, at);
    if (!HOLD_SOUNDS.includes(kind)) {
      this.play(kind, at);
      return BURSTS[kind].length;
    }
    const plan = new HoldPlan(kind, this.random);
    let played = 0;
    for (let t = 0; t < 1.1; t += 1 / 30) {
      const g = plan.step(readingAt(t, 0.6, 1.3), 1 / 30);
      this.grains(kind, g, at, t);
      played += g.length;
    }
    return played;
  }

  /** A pour played through ahead, as a sump's (wanting 0.9 s, good to 1.7 s) held to its line and let go: the stream's band and level set step by step. */
  pourThrough(kind: PourKind, at: Where | null): number {
    const ctx = this.live();
    const s = this.stream;
    if (!ctx || !s) return 0;
    const plan = new PourPlan(kind, this.random);
    const t0 = ctx.currentTime + 0.01;
    const level = this.params[kind] * this.params.volume * POUR_STREAM;
    s.low.Q.value = LIQUIDS[kind].q;
    s.high.Q.value = LIQUIDS[kind].q * 1.5;
    this.place(s.panner, at);
    let played = 0;
    for (let t = 0; t < 1.6; t += 1 / 30) {
      const { stream, grains } = plan.step(readingAt(t, 0.9, 1.7), 1 / 30);
      s.low.frequency.setValueAtTime(stream.centre, t0 + t);
      s.high.frequency.setValueAtTime(stream.centre * 2.1, t0 + t);
      s.gain.gain.setValueAtTime(stream.level * level, t0 + t);
      this.grains(kind, grains, at, t);
      played += grains.length;
    }
    s.gain.gain.setTargetAtTime(0, t0 + 1.6, 0.03);
    this.grains(kind, plan.end(), at, 1.6);
    return played;
  }
}
