// Mud on the lens. Pure logic, no Three or DOM: what is stuck on your view, how it gets there, how it dries and what a wipe does.
//
// Riding an open vehicle (a quad, the mini moto, the tractor) close behind another one on the mud, through a puddle or the ford at speed,
// or in hard rain splatters your view. Splats are blobs placed over the screen (x and y 0..1). They dry slowly on their own. The first wipe
// only smears them wide and thin; a second wipe takes the smear off. Goggles (TODO 48) will set `guard` to keep most of it off.
// effects/lensMudView.ts draws it.

import { modelOf } from '../vehicle/unitIds.ts';
import type { Random } from '../core/saveData.ts';

export const DEFAULT_LENS_PARAMS = {
  guard: 0, // how much is kept off the lens, 0 bare-faced to 1 none gets through (goggles will set this)
  puddleRate: 0.22, // splats a second per metre a second through standing water, at full depth
  puddleMinSpeed: 3, // slower than this (m/s) a puddle only wets the tyres
  followRate: 0.05, // splats a second per metre a second of the quad ahead, per unit of mud under it, close up
  followRange: 10, // metres behind another vehicle that it can throw mud at you
  followCone: 0.88, // cosine of how far off dead ahead it can be and still throw at you (0.88 is about 28 degrees)
  followMinSpeed: 3, // the one ahead is too slow to fling anything under this (m/s)
  followMinMud: 0.2, // and it needs this much mud under its tyres
  rainRate: 0.03, // raindrops a second per metre a second per unit of rain
  rainMinSpeed: 4, // drops only reach the lens faster than this (m/s)
  dryTime: 200, // seconds for a fresh splat to dry out and drop off
  dropDryTime: 12, // seconds for a raindrop
  wipeSmear: 0.55, // how much of a fresh splat's thickness the first wipe leaves, as a smear
  wipeClear: 0.04, // and how much a second wipe leaves of that (enough to take a smear off)
  smearGrow: 1.7, // how much wider the first wipe makes a splat
  maxSplats: 30, // the most on the lens at once
  splatSize: 0.09, // a mud splat's width, as a share of the screen's height
};

export const LENS_PARAM_RANGES = {
  guard: [0, 1, 0.05],
  puddleRate: [0, 1, 0.01],
  puddleMinSpeed: [0, 10, 0.5],
  followRate: [0, 0.3, 0.005],
  followRange: [2, 25, 0.5],
  followCone: [0.5, 1, 0.01],
  followMinSpeed: [0, 10, 0.5],
  followMinMud: [0, 1, 0.05],
  rainRate: [0, 0.2, 0.005],
  rainMinSpeed: [0, 15, 0.5],
  dryTime: [20, 600, 10],
  dropDryTime: [2, 60, 1],
  wipeSmear: [0, 1, 0.05],
  wipeClear: [0, 1, 0.02],
  smearGrow: [1, 3, 0.1],
  maxSplats: [4, 60, 1],
  splatSize: [0.03, 0.25, 0.005],
};

export type LensParams = typeof DEFAULT_LENS_PARAMS;

/** One thing stuck on the lens: mud or a raindrop, where on the screen (0..1), how big and thick, and whether a wipe has smeared it. */
export interface Splat { id: number; kind: string; x: number; y: number; size: number; thick: number; smeared: boolean; seed: number }

/** What is on the lens, and the next splat's id. */
export interface Lens { splats: Splat[]; seq: number }

/** The vehicle ahead that could be throwing mud at you: how far, the mud under it and its speed. */
export interface Leader { dist: number; mud: number; speed: number }

/** What is happening now: speed (m/s), the deepest wheel's puddle 0..1, the leader ahead, rain 0..1, and whether you are under a roof. */
export interface LensWeather { speed: number; puddle: number; leader?: Leader | null; rain: number; covered?: unknown }

/** The vehicles with a windscreen or a cab, which keep your view clean. Everything else is open. */
const CLOSED = new Set<unknown>(['yak', 'tor', 'crag', 'finch', 'griffin', 'vauclair']); // asked of whatever id it is given

/** Whether a vehicle (by its model, or a unit's id) leaves you open to what is thrown up. Anything but a closed one's name is open. */
export function isOpenVehicle(id: unknown): boolean {
  return !CLOSED.has(modelOf(id));
}

export function createLens(): Lens {
  return { splats: [], seq: 0 };
}

/**
 * The nearest vehicle ahead that could be throwing mud at you. `others` is everything else on the move: where, its speed and the mud
 * under its tyres.
 */
export function leaderAhead(
  me: { x: number, z: number, yaw: number },
  others: Iterable<{ x: number, z: number, speed: number, mud: number }>,
  p: Pick<LensParams, 'followMinSpeed' | 'followMinMud' | 'followRange' | 'followCone'>,
): Leader | null {
  const fx = Math.sin(me.yaw);
  const fz = Math.cos(me.yaw);
  let best: Leader | null = null;
  for (const o of others) {
    if (o.speed < p.followMinSpeed || o.mud < p.followMinMud) continue;
    const dx = o.x - me.x;
    const dz = o.z - me.z;
    const dist = Math.hypot(dx, dz);
    if (dist > p.followRange || dist < 0.5) continue;
    if ((dx * fx + dz * fz) / dist < p.followCone) continue;
    if (!best || dist < best.dist) best = { dist, mud: o.mud, speed: o.speed };
  }
  return best;
}

/** Splats a second, of mud and of raindrops, from what is happening now (`s`, with the leader from leaderAhead or null). */
export function splatRates(s: LensWeather, p: LensParams): { mud: number, drops: number } {
  const open = 1 - Math.min(1, Math.max(0, p.guard));
  const speed = Math.abs(s.speed);
  let mud = 0;
  if (s.puddle > 0 && speed > p.puddleMinSpeed) mud += s.puddle * speed * p.puddleRate;
  if (s.leader) mud += s.leader.mud * Math.min(s.leader.speed, 14) * p.followRate * (1 - s.leader.dist / p.followRange);
  const drops = s.rain > 0 && !s.covered && speed > p.rainMinSpeed ? s.rain * speed * p.rainRate : 0;
  return { mud: mud * open, drops: drops * open };
}

/** Puts one splat on the lens: `kind` is 'mud' or 'drop', `scale` multiplies its size. */
export function addSplat(lens: Lens, random: Random, p: Pick<LensParams, 'splatSize' | 'maxSplats'>, kind = 'mud', scale = 1): Splat {
  const drop = kind === 'drop';
  const splat = {
    id: lens.seq++,
    kind,
    x: 0.08 + random() * 0.84,
    y: 0.1 + random() * 0.8,
    size: (drop ? 0.012 + random() * 0.014 : p.splatSize * (0.4 + random() * 0.9)) * scale,
    thick: drop ? 0.4 + random() * 0.2 : 0.75 + random() * 0.25,
    smeared: false,
    seed: random(),
  };
  lens.splats.push(splat);
  // The lens only holds so much: the oldest, driest one goes.
  while (lens.splats.length > p.maxSplats) {
    let at = 0;
    for (let i = 1; i < lens.splats.length; i++) if (lens.splats[i].thick < lens.splats[at].thick) at = i;
    lens.splats.splice(at, 1);
  }
  return splat;
}

/** Time passing: new splats from what is happening (`s` as in splatRates, or null for none) and the old ones drying. Returns whether anything changed. */
export function updateLens(lens: Lens, dt: number, s: LensWeather | null, random: Random, p: LensParams): boolean {
  let changed = false;
  if (s) {
    const rates = splatRates(s, p);
    for (const [kind, rate] of [['mud', rates.mud], ['drop', rates.drops]] as const) {
      // A chance per frame, and the odd double splat at a big rate; a puddle at speed throws a big one.
      let expect = rate * dt;
      while (expect > 0) {
        if (random() < Math.min(1, expect)) {
          addSplat(lens, random, p, kind, kind === 'mud' && s.puddle > 0.5 ? 1.4 : 1);
          changed = true;
        }
        expect -= 1;
      }
    }
  }
  for (let i = lens.splats.length - 1; i >= 0; i--) {
    const sp = lens.splats[i];
    sp.thick -= dt / (sp.kind === 'drop' ? p.dropDryTime : p.dryTime);
    if (sp.thick <= 0.03) lens.splats.splice(i, 1);
  }
  return changed || lens.splats.length > 0; // drying fades what is there, so it is redrawn while anything is stuck
}

/** A wipe with a hand: the first leaves a wide thin smear, the second takes that off. Returns how many splats it touched. */
export function wipeLens(lens: Lens, p: Pick<LensParams, 'smearGrow' | 'wipeSmear' | 'wipeClear'>): number {
  let touched = 0;
  for (let i = lens.splats.length - 1; i >= 0; i--) {
    const sp = lens.splats[i];
    touched++;
    if (!sp.smeared && sp.kind === 'mud') {
      sp.smeared = true;
      sp.size *= p.smearGrow;
      sp.thick *= p.wipeSmear;
    } else {
      sp.thick *= sp.kind === 'drop' ? 0 : p.wipeClear;
    }
    if (sp.thick <= 0.03) lens.splats.splice(i, 1);
  }
  return touched;
}

/** How much of the view is covered, 0..1: for the debug panel and to say whether a wipe is worth it. */
export function lensCoverage(lens: { splats: readonly Splat[] }): number {
  let c = 0;
  for (const sp of lens.splats) c += sp.size * sp.size * Math.PI * sp.thick * (sp.smeared ? 0.5 : 1) * 1.8; // a splat is wider than tall on a wide screen
  return Math.min(1, c);
}
