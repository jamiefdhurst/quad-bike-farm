// The gravel pit's sound, made on the spot (nothing recorded, #1005): a bed of filtered noise for the wind moaning over the lip, and calls and knocks
// between it: jackdaws and rooks off the walls by day, sand martins twittering in summer, the screening plant's loose tin and the site cabin's door
// in the wind, a drip and frogs from the pond (Hollow Wood's, woodsAudio.ts), and now and then a car on the lane, faint. `PitAudio` plays what
// `pitHeard` (world/pitBed.ts) says, all through the hub's master, so the master volume and `muted` hold for it.

import { pondDrip, frogCroak } from './woodsAudio.ts';
import { liveContext, type SoundHub } from './soundHub.ts';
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

/** Two seconds of white noise, looped by the bed and cut from for the knocks. */
function noiseBuffer(ctx: BaseAudioContext, random: Random): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
  return buf;
}

/** What `pitHeard` says of the pit from where you are (world/pitBed.ts); the calls' shares come with their clocks. */
export interface PitHeard {
  level: number;
  wind: number;
  plantAt?: { x: number, z: number } | null;
  pondAt?: { x: number, z: number } | null;
  laneAt?: { x: number, z: number } | null;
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

interface PitNodes {
  src: AudioBufferSourceNode;
  noise: AudioBuffer;
  moan: GainNode;
  whistle: GainNode;
  plantPan: PannerNode;
  pondPan: PannerNode;
  lanePan: PannerNode;
}

type PitCall = 'crow' | 'martin' | 'tin' | 'door' | 'drip' | 'frog' | 'car';

export class PitAudio {
  declare hub: SoundHub;
  declare random: Random;
  declare nodes: PitNodes | null;
  declare next: Record<PitCall, number>;

  constructor(hub: SoundHub, random: Random) {
    this.hub = hub;
    this.random = random;
    this.nodes = null;
    this.next = { crow: 0, martin: 0, tin: 0, door: 0, drip: 0, frog: 0, car: 0 };
  }

  /** A panner placed in the world, so a sound from it comes from its side. */
  panner(): PannerNode {
    const p = liveContext(this.hub).createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'linear';
    p.rolloffFactor = 0; // how loud is pitHeard's
    p.connect(this.hub.master);
    return p;
  }

  /** The bed, made once on first use: noise into the hollow moan of the wind over the lip and a thin whistle above it, each gusting. */
  build(): PitNodes {
    const ctx = liveContext(this.hub);
    const noise = noiseBuffer(ctx, this.random);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const bed = (freq: number, q: number, swayHz: number, swayDepth: number): GainNode => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = q;
      const sway = ctx.createOscillator();
      const depth = ctx.createGain();
      sway.frequency.value = swayHz;
      depth.gain.value = swayDepth;
      const swaying = ctx.createGain();
      swaying.gain.value = 1;
      sway.connect(depth).connect(swaying.gain);
      sway.start();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(swaying).connect(gain).connect(this.hub.master);
      return gain;
    };
    this.nodes = { src, noise, moan: bed(320, 2.5, 0.09, 0.6), whistle: bed(1900, 9, 0.13, 0.8), plantPan: this.panner(), pondPan: this.panner(), lanePan: this.panner() };
    src.start();
    return this.nodes;
  }

  /** The panned, softened output for a bird off the walls: `far` 0..1 (a far call is duller and bounces off the faces). */
  out(far: number): BiquadFilterNode {
    const ctx = liveContext(this.hub);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (this.random() * 2 - 1) * 0.9;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 7500 - far * 4000;
    filter.connect(pan).connect(this.hub.master);
    return filter;
  }

  /** Moves panner `p` to `at` ({ x, z }). */
  place(p: PannerNode, at: { x: number, z: number }, t: number): void {
    const y = this.hub.listenerPosition?.y ?? 0;
    if (p.positionX) {
      p.positionX.setTargetAtTime(at.x, t, 0.1);
      p.positionY.setTargetAtTime(y, t, 0.1);
      p.positionZ.setTargetAtTime(at.z, t, 0.1);
    } else p.setPosition(at.x, y, at.z);
  }

  /** A call due on its own clock: `every` is seconds on average (Infinity resets the clock, so the first call after waits its turn). True when one plays now. */
  due(key: PitCall, every: number, t: number): boolean {
    if (every === Infinity) { this.next[key] = 0; return false; }
    if (t < this.next[key]) return false;
    const play = this.next[key] > 0;
    this.next[key] = t + every * (0.5 + this.random());
    return play;
  }

  /** Plays `heard` (pitHeard's) at `volume` (the `pitVolume` param). Called every frame. */
  update(heard: PitHeard | null | undefined, volume: number): void {
    const { hub } = this;
    if (!hub.ready || hub.paused) return;
    const ctx = liveContext(hub);
    const t = ctx.currentTime;
    let n = this.nodes;
    if (!n) {
      if (!heard?.level) return; // nothing made until the pit is first heard
      n = this.build();
    }
    const h: PitHeard = heard ?? { level: 0, wind: 0 };
    // (Each share comes with its clock, so a call due has its share; `Number` reads a missing one as JavaScript's arithmetic did.)
    n.moan.gain.setTargetAtTime(volume * 1.6 * h.wind, t, 0.8);
    n.whistle.gain.setTargetAtTime(volume * 0.25 * h.wind * h.wind, t, 0.8);
    if (h.plantAt) this.place(n.plantPan, h.plantAt, t);
    if (h.pondAt) this.place(n.pondPan, h.pondAt, t);
    if (h.laneAt) this.place(n.lanePan, h.laneAt, t);
    if (this.due('crow', h.crowsEvery ?? Infinity, t)) {
      const far = this.random() * 0.8;
      const v = volume * Number(h.crows) * (1 - far * 0.5);
      if (this.random() < 0.6) jackdawCall(ctx, this.out(far), t, v * 0.5, this.random);
      else rookCaw(ctx, this.out(far), t, v * 0.45, this.random);
    }
    if (this.due('martin', h.martinsEvery ?? Infinity, t)) martinTwitter(ctx, this.out(this.random() * 0.5), t, volume * 0.35 * Number(h.martins), this.random);
    if (this.due('tin', h.tinEvery ?? Infinity, t)) tinBang(ctx, n.plantPan, t, volume * 0.9 * Number(h.tin), n.noise, this.random);
    if (this.due('door', h.doorEvery ?? Infinity, t)) doorCreak(ctx, n.plantPan, t, volume * 0.5 * Number(h.door), n.noise, this.random);
    if (this.due('drip', h.dripEvery ?? Infinity, t)) pondDrip(ctx, n.pondPan, t, volume * 0.5 * Number(h.pond), this.random);
    if (this.due('frog', h.frogsEvery ?? Infinity, t)) frogCroak(ctx, n.pondPan, t, volume * 0.9 * Number(h.pond), this.random);
    if (this.due('car', h.carsEvery ?? Infinity, t)) carPassing(ctx, n.lanePan, t, volume * 0.35 * Number(h.cars), n.noise, this.random);
  }
}
