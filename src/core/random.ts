// Seeded randomness. Every chance in the game comes from a named stream off one of two seeds, the day's and the farm's (#1893), so the same seed
// deals the same game. ?seed=123 in the URL sets the day's; otherwise a new one is made here, the one place `Math.random` is used.

import type { Random } from './saveData.ts';

export function createRandom(seed: number): Random {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stirs a 32-bit number so that one bit changed in it changes about half of what comes out, and no two numbers come out the same. */
function stir(n: number): number {
  let h = Math.imul(n ^ (n >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The number a named stream starts from: the name's letters hashed (FNV-1a) on the seed once it is stirred, so near names and near seeds part. */
export function streamSeed(seed: number, name: string): number {
  let h = stir((seed ^ 0x811c9dc5) >>> 0);
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  return stir(h);
}

/**
 * A stream of its own for `name`. It hangs on the seed and the name alone, so adding one moves no other. What is dealt apart for each day,
 * vehicle or girl gives them after the name: `stream(farmSeed, 'outfit', day)`.
 */
export function stream(seed: number, name: string, ...each: (string | number)[]): Random {
  return createRandom(streamSeed(seed, [name, ...each].join('/')));
}

/** Hands out one girl's (or one thing's) own streams by name, each made the first time it is asked for and kept. */
export type Chances = (name: string) => Random;

/** A dealer of the named streams of `of`: `chances(seed, 'girl', 'amy')('fidget')` is the stream `girl/amy/fidget`, however often it is asked for. */
export function chances(seed: number, ...of: (string | number)[]): Chances {
  const made = new Map<string, Random>();
  return (name) => {
    let random = made.get(name);
    if (!random) made.set(name, (random = createRandom(streamSeed(seed, [...of, name].join('/')))));
    return random;
  };
}

/** One vehicle's own chances in the day (`quad.luck`): its faults, brakes, gearbox, starter, engine and shake, apart from every other vehicle's. */
export function vehicleLuck(seed: number, id: string): Chances {
  return chances(seed, 'vehicleDay', id);
}

export function startSeed(): number {
  const fromUrl = Number(new URLSearchParams(globalThis.location?.search ?? '').get('seed'));
  return Number.isFinite(fromUrl) && fromUrl > 0 ? fromUrl : Math.floor(Math.random() * 1e9);
}
