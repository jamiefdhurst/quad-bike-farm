// The sound kit (#1896): what a place's sound is made of, so the next place's sound is a few lines of settings and not a copy of the last.
// A place's bed (`PlaceBed`) is looped layers of filtered noise (or a source of its own), each from a panner placed in the world or all round,
// and one-off calls on their own clocks. How loud each is, and when a call is due, come from the place's heard function in src/world
// (`pitHeard`, `woodsHeard`, `villageHeard`): pure, it takes the hour, the season, the wind and the rain and mixes by how far in you are, and
// the bed plays what it says, everything through the hub's master so the master volume and `muted` hold for it. A creature's call from a point
// (a sheep's bleat, a pheasant's burst) goes out through `WorldCaller`. The calls more than one place makes are here too.

import { built, liveContext, type SoundHub } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

/** A place on the ground a sound comes from. */
export interface At { x: number; z: number }

/** `seconds` of white noise, looped by a bed's layers and cut from for knocks and washes. */
export function noiseBuffer(ctx: BaseAudioContext, random: Random, seconds = 2): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
  return buf;
}

/** One looped layer of a bed. */
export interface BedLayer<H extends { level: number }> {
  /** Its name, for the bed's gains. */
  name: string;
  /** Noise through this filter, swayed by a slow wobble (`sway`, [Hz, depth]) when it has one... */
  filter?: Readonly<{ type: BiquadFilterType, freq: number, q: number }>;
  sway?: readonly [number, number];
  /** ...or a source of its own, made once and connected to `out`, its gain returned. */
  make?(ctx: BaseAudioContext, out: AudioNode): GainNode;
  /** The panner it comes from, by name, or all round when left out. */
  from?: string;
  /** Its gain now, from what the place's heard function says and the place's volume. */
  level(h: H, volume: number, t: number, bed: PlaceBed<H>): number;
  /** How quickly it follows that, in seconds (a time constant). */
  smooth: number | ((t: number, bed: PlaceBed<H>) => number);
}

/** A one-off call of a bed, on its own clock. */
export interface BedCall<H extends { level: number }> {
  name: string;
  /** Seconds between calls on average from what the place's heard function says; Infinity when it isn't heard. */
  every(h: H, bed: PlaceBed<H>): number;
  /** Plays one at `t`. */
  play(ctx: BaseAudioContext, t: number, h: H, volume: number, bed: PlaceBed<H>): void;
}

/** A place's sound, as settings for `PlaceBed`. */
export interface BedSettings<H extends { level: number }> {
  /** What it is, for an error naming it. */
  name: string;
  /** What is heard when the place's heard function gives nothing. */
  quiet: H;
  /** The panners it places in the world each frame, by name, from where its heard function says each is (null when not heard). */
  panners: Readonly<Record<string, (h: H) => At | null | undefined>>;
  layers: readonly BedLayer<H>[];
  calls: readonly BedCall<H>[];
  /** Anything of the place's own to work out each frame before its levels (the village's compressor's clock). */
  before?(h: H, t: number, bed: PlaceBed<H>): void;
}

interface BedNodes { src: AudioBufferSourceNode; noise: AudioBuffer; gains: Record<string, GainNode>; pans: Record<string, PannerNode> }

/** A place's bed of sounds: made on first use, then each frame its layers' levels set, its panners placed and its calls played when due. */
export class PlaceBed<H extends { level: number }> {
  declare hub: SoundHub;
  declare random: Random;
  declare settings: BedSettings<H>;
  declare nodes: BedNodes | null;
  declare next: Record<string, number>;

  constructor(hub: SoundHub, random: Random, settings: BedSettings<H>) {
    this.hub = hub;
    this.random = random;
    this.settings = settings;
    this.nodes = null;
    this.next = Object.fromEntries(settings.calls.map((c) => [c.name, 0]));
  }

  /** A panner placed in the world, so a sound from it comes from its side; how loud is the heard function's, not the distance's. */
  panner(): PannerNode {
    const p = liveContext(this.hub).createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'linear';
    p.rolloffFactor = 0;
    p.connect(this.hub.master);
    return p;
  }

  /** The layers and panners, made once on first use. */
  build(): BedNodes {
    const ctx = liveContext(this.hub);
    const noise = noiseBuffer(ctx, this.random);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const pans: Record<string, PannerNode> = {};
    for (const name of Object.keys(this.settings.panners)) pans[name] = this.panner();
    const gains: Record<string, GainNode> = {};
    for (const layer of this.settings.layers) {
      const out = layer.from ? built(pans[layer.from], `${this.settings.name}'s ${layer.from}`) : this.hub.master;
      gains[layer.name] = layer.make ? layer.make(ctx, out) : this.noiseLayer(ctx, src, layer, out);
    }
    this.nodes = { src, noise, gains, pans };
    src.start();
    return this.nodes;
  }

  /** Noise through a layer's filter and sway into its gain, into `out`. */
  noiseLayer(ctx: BaseAudioContext, src: AudioNode, layer: BedLayer<H>, out: AudioNode): GainNode {
    const f = built(layer.filter, `${this.settings.name}'s ${layer.name} filter`);
    const filter = ctx.createBiquadFilter();
    filter.type = f.type;
    filter.frequency.value = f.freq;
    filter.Q.value = f.q;
    const swaying = ctx.createGain();
    swaying.gain.value = 1;
    if (layer.sway) { // the gusts through the trees, the talk rising and falling
      const sway = ctx.createOscillator();
      const depth = ctx.createGain();
      sway.frequency.value = layer.sway[0];
      depth.gain.value = layer.sway[1];
      sway.connect(depth).connect(swaying.gain);
      sway.start();
    }
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(swaying).connect(gain).connect(out);
    return gain;
  }

  /** The panner `name`, made with the bed. */
  pan(name: string): PannerNode {
    return built(built(this.nodes, this.settings.name).pans[name], `${this.settings.name}'s ${name}`);
  }

  /** The bed's noise, for a knock or a wash cut from it. */
  noise(): AudioBuffer {
    return built(this.nodes, this.settings.name).noise;
  }

  /** Moves panner `p` to `at`, at the listener's height. */
  place(p: PannerNode, at: At, t: number): void {
    const y = this.hub.listenerPosition?.y ?? 0;
    if (p.positionX) {
      p.positionX.setTargetAtTime(at.x, t, 0.1);
      p.positionY.setTargetAtTime(y, t, 0.1);
      p.positionZ.setTargetAtTime(at.z, t, 0.1);
    } else p.setPosition(at.x, y, at.z);
  }

  /** The panner `key` moved to `at`, for a one-off from there: one panner a place, made once, so nothing piles up over a long game. */
  from(key: string, at: At | null | undefined, t: number): PannerNode {
    const pans = built(this.nodes, this.settings.name).pans;
    const pan = (pans[`from ${key}`] ??= this.panner());
    this.place(pan, built(at, `${this.settings.name}'s ${key}`), t);
    return pan;
  }

  /** The panned, softened way out for a call from somewhere about: `far` 0..1 duller as it goes from `clear` Hz by `dull`, `spread` how wide. */
  scattered(far: number, clear: number, dull: number, spread: number): BiquadFilterNode {
    const ctx = liveContext(this.hub);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (this.random() * 2 - 1) * spread;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = clear - far * dull;
    filter.connect(pan).connect(this.hub.master);
    return filter;
  }

  /** A call due on its own clock: `every` is seconds on average (Infinity resets the clock, so the first call after waits its turn). True when one plays now. */
  due(key: string, every: number, t: number): boolean {
    if (every === Infinity) { this.next[key] = 0; return false; }
    if (t < (this.next[key] ?? 0)) return false;
    const play = (this.next[key] ?? 0) > 0;
    this.next[key] = t + every * (0.5 + this.random());
    return play;
  }

  /** Plays `heard` (the place's heard function's) at `volume` (its volume param). Called every frame. */
  update(heard: H | null | undefined, volume: number): void {
    const { hub, settings } = this;
    if (!hub.ready || hub.paused) return;
    const ctx = liveContext(hub);
    const t = ctx.currentTime;
    let n = this.nodes;
    if (!n) {
      if (!heard?.level) return; // nothing made until the place is first heard
      n = this.build();
    }
    const h = heard ?? settings.quiet;
    settings.before?.(h, t, this);
    for (const layer of settings.layers) {
      const smooth = typeof layer.smooth === 'number' ? layer.smooth : layer.smooth(t, this);
      n.gains[layer.name].gain.setTargetAtTime(layer.level(h, volume, t, this), t, smooth);
    }
    for (const [name, where] of Object.entries(settings.panners)) {
      const at = where(h);
      if (at) this.place(n.pans[name], at, t);
    }
    for (const call of settings.calls) if (this.due(call.name, call.every(h, this), t)) call.play(ctx, t, h, volume, this);
  }
}

/** A sound's way out into the world from a point: the context, the node to connect it to, and its panner. */
export interface WildOut { ctx: AudioContext; node: BiquadFilterNode; panner: PannerNode }

/** How a creature's call carries: heard `within` metres, full loudness inside `refDistance`, and duller by `dullPerMetre` Hz down to `dullest`. */
export interface CallerParams { within: number; refDistance: number; dullPerMetre: number; dullest: number }

/** The way out for a creature's call from where it is (the sheep's, the wildlife's): a panner there, duller the further off. */
export class WorldCaller {
  declare hub: SoundHub;
  declare p: CallerParams;

  constructor(hub: SoundHub, p: CallerParams) {
    this.hub = hub;
    this.p = p;
  }

  /** How far (x, y, z) is from you, or null when it is too far to be worth starting or the sound isn't running. */
  heard(x: number, y: number, z: number): number | null {
    const hub = this.hub;
    if (!hub.ready || hub.paused) return null;
    const l = hub.listenerPosition;
    const d = l ? Math.hypot(l.x - x, l.y - y, l.z - z) : 0;
    return d > this.p.within ? null : d;
  }

  /** A panner at (x, y, z), `d` metres off, fed through a low-pass (air takes the top off a distant call) and a gain of `gain`. */
  out(x: number, y: number, z: number, d: number, gain: number): WildOut {
    const ctx = liveContext(this.hub);
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = this.p.refDistance;
    panner.maxDistance = 400;
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    } else panner.setPosition(x, y, z);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.max(this.p.dullest, 9000 - d * this.p.dullPerMetre);
    const g = ctx.createGain();
    g.gain.value = gain;
    filter.connect(g).connect(panner).connect(this.hub.master);
    return { ctx, node: filter, panner };
  }
}

// The calls more than one place makes: each takes the context, where it goes, when, how loud and (where it varies) a random, and returns when it ends.

/** The female tawny's "ke-wick" at `t`: a sharp, rising then falling nasal call, about 0.4 s. The farm's night owls answer with it too (#1248). */
export function owlKewick(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number): number {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(1500, t);
  osc.frequency.linearRampToValueAtTime(1900, t + 0.12);
  osc.frequency.linearRampToValueAtTime(1300, t + 0.4);
  const soft = ctx.createBiquadFilter();
  soft.type = 'bandpass';
  soft.frequency.value = 1700;
  soft.Q.value = 2;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(volume * 0.8, t + 0.03);
  env.gain.setValueAtTime(volume * 0.8, t + 0.12);
  env.gain.linearRampToValueAtTime(volume * 0.2, t + 0.18);
  env.gain.linearRampToValueAtTime(volume * 0.7, t + 0.24);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  osc.connect(soft).connect(env).connect(dest);
  osc.start(t);
  osc.stop(t + 0.45);
  return t + 0.42;
}

/** The male tawny's hoot at `t`: a long "hoo", a pause, a short "hu", then the wavering "hoo-oo-oo-oo", about 5.6 s in all. */
export function owlHoot(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number): number {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const wave = ctx.createOscillator();
  const waveDepth = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(390, t);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(volume, t + 0.15); // the first long "hoo"
  osc.frequency.linearRampToValueAtTime(420, t + 0.5);
  env.gain.linearRampToValueAtTime(0.0001, t + 0.9);
  const hu = t + 3.2; // the pause, then the short "hu"
  osc.frequency.setValueAtTime(400, hu);
  env.gain.setValueAtTime(0.0001, hu);
  env.gain.linearRampToValueAtTime(volume * 0.6, hu + 0.05);
  env.gain.linearRampToValueAtTime(0.0001, hu + 0.25);
  const long = hu + 0.55; // and the wavering last one
  osc.frequency.setValueAtTime(420, long);
  osc.frequency.linearRampToValueAtTime(380, long + 1.8);
  env.gain.setValueAtTime(0.0001, long);
  env.gain.linearRampToValueAtTime(volume, long + 0.1);
  env.gain.setValueAtTime(volume, long + 1.4);
  env.gain.linearRampToValueAtTime(0.0001, long + 1.9);
  wave.frequency.value = 7; // the quaver in it
  waveDepth.gain.value = 18;
  wave.connect(waveDepth).connect(osc.frequency);
  osc.connect(env).connect(dest);
  const end = long + 1.95;
  for (const o of [osc, wave]) { o.start(t); o.stop(end + 0.05); }
  return end;
}

/** A drop into the pond at `t`: a quick falling plink. */
export function pondDrip(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.setValueAtTime(1300 + random() * 900, t);
  osc.frequency.exponentialRampToValueAtTime(600, t + 0.07);
  env.gain.setValueAtTime(volume, t);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  osc.connect(env).connect(dest);
  osc.start(t);
  osc.stop(t + 0.12);
  return t + 0.1;
}

/** A common frog at `t`: a low, soft purring croak or two, rolled by a quick flutter. */
export function frogCroak(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  let at = t;
  const croaks = 1 + Math.floor(random() * 3);
  for (let i = 0; i < croaks; i++) {
    const osc = ctx.createOscillator();
    const roll = ctx.createOscillator();
    const rollDepth = ctx.createGain();
    const rolled = ctx.createGain(); // the purr on a gain of its own, so the envelope alone says when the croak starts and ends
    const env = ctx.createGain();
    const band = ctx.createBiquadFilter();
    osc.type = 'square';
    osc.frequency.setValueAtTime(260 + random() * 60, at);
    roll.frequency.value = 22;
    rolled.gain.value = 0.6;
    rollDepth.gain.value = 0.4;
    band.type = 'bandpass';
    band.frequency.value = 520;
    band.Q.value = 3;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(volume * 0.7, at + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    roll.connect(rollDepth).connect(rolled.gain);
    osc.connect(band).connect(rolled).connect(env).connect(dest);
    for (const o of [osc, roll]) { o.start(at); o.stop(at + 0.45); }
    at += 0.5 + random() * 0.3;
  }
  return at;
}

/** A rook at `t`: a hoarse, drawn-out "kaah" or two, lower than a jackdaw's, roughened by a fast flutter. */
export function rookCaw(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, random: Random): number {
  let at = t;
  const caws = 1 + Math.floor(random() * 2);
  for (let i = 0; i < caws; i++) {
    const osc = ctx.createOscillator();
    const rough = ctx.createOscillator();
    const roughDepth = ctx.createGain();
    const band = ctx.createBiquadFilter();
    const env = ctx.createGain();
    const len = 0.35 + random() * 0.15;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520 + random() * 80, at);
    osc.frequency.linearRampToValueAtTime(430, at + len);
    rough.frequency.value = 55; // the rasp in the throat
    roughDepth.gain.value = 60;
    rough.connect(roughDepth).connect(osc.frequency);
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.9;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.04);
    env.gain.setValueAtTime(volume, at + len * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(band).connect(env).connect(dest);
    for (const o of [osc, rough]) { o.start(at); o.stop(at + len + 0.05); }
    at += len + 0.25 + random() * 0.2;
  }
  return at;
}

/** A car passing on the lane at `t`, heard from the pit: a low wash of tyres that swells and dies over a few seconds. */
export function carPassing(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, noise: AudioBuffer, random: Random): number {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const low = ctx.createBiquadFilter();
  const env = ctx.createGain();
  const len = 4 + random() * 3;
  low.type = 'lowpass';
  low.frequency.setValueAtTime(350, t);
  low.frequency.linearRampToValueAtTime(700, t + len * 0.5); // brighter as it passes nearest
  low.frequency.linearRampToValueAtTime(300, t + len);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(volume, t + len * 0.5);
  env.gain.linearRampToValueAtTime(0.0001, t + len);
  src.connect(low).connect(env).connect(dest);
  src.start(t, random());
  src.stop(t + len + 0.05);
  return t + len;
}

/**
 * What the sound kit holds (#1896), for the catalogue of kits (docs/kits.md, src/world/kits/catalogue.ts): heard, not seen, so listed by name
 * and not stood in the line-up. Written as the catalogue's `Kit` without its type, as the world sits above the sound in the layers.
 */
export const KIT = {
  name: 'Sounds',
  about: 'A place\'s bed of sounds, the way out for a creature\'s call, and the calls more than one place makes: a new place\'s sound is settings for these',
  pieces: [],
  heard: {
    PlaceBed: 'A place\'s bed: looped layers of filtered noise (or a source of their own), each from a panner or all round, and one-off calls on their own clocks, played from what its heard function says',
    WorldCaller: 'The way out for a call from a point in the world: heard within so far, through a panner there, duller the further off (the sheep\'s, the wildlife\'s)',
    noiseBuffer: 'Seconds of white noise, looped by a bed and cut from for knocks and washes',
    owlKewick: 'The female tawny owl\'s sharp "ke-wick"',
    owlHoot: 'The male tawny owl\'s hoot, the long "hoo", a pause, and the wavering "hoo-oo-oo-oo"',
    pondDrip: 'A drop into a pond, a quick falling plink',
    frogCroak: 'A common frog\'s low purring croak or two',
    rookCaw: 'A rook\'s hoarse, drawn-out "kaah" or two',
    carPassing: 'A car passing on a lane, a low wash of tyres that swells and dies',
  },
};
