// Hollow Wood's sound, made on the spot (nothing recorded, #980): beds of filtered noise for the wind in the canopy and the autumn leaves under you, and
// calls between them: a wren's loud trill, a chiffchaff's two notes, a wood pigeon's coo and a woodpecker's drum by day, a drip and frogs from the pond,
// and a tawny owl from dusk. `WoodsAudio` is settings for the sound kit's bed (soundKit.ts, #1896), which plays what `woodsHeard`
// (world/woodsBed.ts) says. The pond's drip and frogs and the owl's calls are the kit's, as other places make them too.

import { PlaceBed, owlHoot, owlKewick, pondDrip, frogCroak, type BedSettings, type At } from './soundKit.ts';
import type { SoundHub } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

/** One wren's song at `t`: a loud run of fast high notes with a trill in it, about two seconds. */
export function wrenSong(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  let at = t;
  const notes = 14 + Math.floor(random() * 8);
  for (let i = 0; i < notes; i++) {
    const trill = i > notes * 0.45 && i < notes * 0.75; // the rattle in the middle
    osc.frequency.setValueAtTime(trill ? 4200 + (i % 2) * 900 : 3800 + random() * 2600, at);
    at += trill ? 0.035 : 0.075 + random() * 0.04;
  }
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(volume, t + 0.05);
  env.gain.setValueAtTime(volume, at - 0.1);
  env.gain.linearRampToValueAtTime(0.0001, at);
  osc.connect(env).connect(dest);
  osc.start(t);
  osc.stop(at + 0.05);
  return at;
}

/** A chiffchaff at `t`: "chiff chaff chiff chaff", two notes a few tones apart, over and over. */
export function chiffchaffSong(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  let at = t;
  const notes = 6 + Math.floor(random() * 6);
  for (let i = 0; i < notes; i++) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const f = (i + (random() < 0.2 ? 1 : 0)) % 2 ? 4300 : 5300; // now and then two the same, as the bird does
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f + 300, at);
    osc.frequency.exponentialRampToValueAtTime(f - 400, at + 0.09);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    osc.connect(env).connect(dest);
    osc.start(at);
    osc.stop(at + 0.12);
    at += 0.38 + random() * 0.08;
  }
  return at;
}

/** A wood pigeon at `t`: the low, breathy "coo-COO-coo, coo-coo". */
export function pigeonCoo(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number): number {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const soft = ctx.createBiquadFilter();
  osc.type = 'triangle';
  soft.type = 'lowpass';
  soft.frequency.value = 900;
  osc.frequency.setValueAtTime(420, t);
  env.gain.setValueAtTime(0.0001, t);
  let at = t;
  for (const [len, loud] of [[0.35, 0.6], [0.55, 1], [0.3, 0.6], [0.3, 0.7], [0.3, 0.6]]) {
    osc.frequency.setValueAtTime(430, at);
    osc.frequency.linearRampToValueAtTime(390, at + len);
    env.gain.linearRampToValueAtTime(volume * loud, at + 0.07);
    env.gain.setValueAtTime(volume * loud, at + len - 0.1);
    env.gain.linearRampToValueAtTime(0.0001, at + len);
    at += len + 0.12;
  }
  osc.connect(soft).connect(env).connect(dest);
  osc.start(t);
  osc.stop(at + 0.05);
  return at;
}

/** A great spotted woodpecker's drum at `t`: a second of knocks on a dead branch, quickening and dying away. */
export function woodpeckerDrum(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number): number {
  let at = t;
  for (let i = 0; i < 16; i++) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(950, at);
    osc.frequency.exponentialRampToValueAtTime(500, at + 0.02);
    const loud = volume * (1 - i / 22);
    env.gain.setValueAtTime(loud, at);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.025);
    osc.connect(env).connect(dest);
    osc.start(at);
    osc.stop(at + 0.03);
    at += 0.055 - i * 0.0012;
  }
  return at;
}

/** A tawny owl at `t`: the male's long "hoo", a pause, a short "hu", then the wavering "hoo-oo-oo-oo"; now and then the female's sharp "ke-wick" instead. */
export function owlCall(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  return random() < 0.3 ? owlKewick(ctx, dest, t, volume) : owlHoot(ctx, dest, t, volume);
}

/** What `woodsHeard` says of the wood from where you are (world/woodsBed.ts); the calls' shares come with their clocks. */
export interface WoodsHeard {
  level: number;
  canopy: number;
  leaves: number;
  pondAt?: At | null;
  birdsEvery?: number;
  birds?: number;
  owlEvery?: number;
  owl?: number;
  dripEvery?: number;
  frogsEvery?: number;
  pond?: number;
}

/** A call from somewhere in the trees: `far` 0..1, a far one duller. */
const inTheTrees = (bed: PlaceBed<WoodsHeard>, far: number): BiquadFilterNode => bed.scattered(far, 8000, 4500, 0.85);

/** One wood bird's song now: the wren and the chiffchaff most, then the pigeon, then the woodpecker's drum. */
function woodBird(ctx: BaseAudioContext, t: number, volume: number, bed: PlaceBed<WoodsHeard>): void {
  const far = bed.random() * 0.8;
  const dest = inTheTrees(bed, far);
  const v = volume * (1 - far * 0.5);
  const r = bed.random();
  if (r < 0.35) wrenSong(ctx, dest, t, v * 0.5, bed.random);
  else if (r < 0.65) chiffchaffSong(ctx, dest, t, v * 0.45, bed.random);
  else if (r < 0.88) pigeonCoo(ctx, dest, t, v * 0.9);
  else woodpeckerDrum(ctx, dest, t, v * 0.8);
}

// (Each share comes with its clock, so a call due has its share; `Number` reads a missing one as JavaScript's arithmetic did.)
const WOODS_BED: BedSettings<WoodsHeard> = {
  name: 'the wood sound',
  quiet: { level: 0, canopy: 0, leaves: 0 },
  panners: { pond: (h) => h.pondAt }, // the pond's drips and frogs come from its side
  layers: [
    { name: 'roar', filter: { type: 'lowpass', freq: 650, q: 0.5 }, sway: [0.11, 0.55], level: (h, v) => v * 1.4 * h.canopy, smooth: 0.8 }, // the canopy's low roar
    { name: 'rustle', filter: { type: 'bandpass', freq: 2600, q: 0.6 }, sway: [0.19, 0.6], level: (h, v) => v * 0.6 * h.canopy, smooth: 0.8 }, // its leaves' hiss
    { name: 'leaves', filter: { type: 'bandpass', freq: 3800, q: 0.9 }, sway: [7.5, 0.7], level: (h, v) => v * 1.2 * h.leaves, smooth: 0.15 }, // the litter's crackle under you
  ],
  calls: [
    { name: 'bird', every: (h) => h.birdsEvery ?? Infinity, play: (ctx, t, h, v, bed) => woodBird(ctx, t, v * Number(h.birds), bed) },
    { name: 'owl', every: (h) => h.owlEvery ?? Infinity, play: (ctx, t, h, v, bed) => owlCall(ctx, inTheTrees(bed, 0.4 + bed.random() * 0.5), t, v * 0.9 * Number(h.owl), bed.random) },
    { name: 'drip', every: (h) => h.dripEvery ?? Infinity, play: (ctx, t, h, v, bed) => pondDrip(ctx, bed.pan('pond'), t, v * 0.5 * Number(h.pond), bed.random) },
    { name: 'frog', every: (h) => h.frogsEvery ?? Infinity, play: (ctx, t, h, v, bed) => frogCroak(ctx, bed.pan('pond'), t, v * 0.9 * Number(h.pond), bed.random) },
  ],
};

/** The wood's sound: `update(heard, volume)` each frame with `woodsHeard`'s answer and the `woodsVolume` param. */
export class WoodsAudio extends PlaceBed<WoodsHeard> {
  constructor(hub: SoundHub, random: Random) {
    super(hub, random, WOODS_BED);
  }
}
