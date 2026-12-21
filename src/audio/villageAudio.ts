// Nether Thornby's sound, made on the spot (nothing recorded, #1027): loops for the brook under the lane's bridge, the pub's murmur, the garage's
// compressor, the A-road's hum and the wind over the slates, each panned from where it is, and between them calls and knocks: glasses at the pub and
// its door letting the room out, the shop door's bell, a pump's nozzle clicking off, a car going through, a dog in a cottage garden and rooks in the
// oaks (the pit's, pitAudio.ts). `VillageAudio` plays what `villageHeard` (world/villageBed.ts) says, all through the hub's master, so the master volume
// and `muted` hold for it.

import { rookCaw, carPassing } from './pitAudio.ts';
import { built, liveContext, type SoundHub } from './soundHub.ts';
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

/** Two seconds of white noise, looped by the beds and cut from for the knocks. */
function noiseBuffer(ctx: BaseAudioContext, random: Random): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
  return buf;
}

export const DOOR_OPEN = 2.5; // seconds the pub's door stands open, the room's noise out through it
export const COMPRESSOR_RUN = [20, 60]; // seconds the garage's compressor runs once it cuts in, at least and at most

/** A place on the ground. */
type At = { x: number, z: number };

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

interface VillageNodes {
  src: AudioBufferSourceNode;
  noise: AudioBuffer;
  pans: Record<string, PannerNode | undefined>;
  bridgePan: PannerNode;
  pubPan: PannerNode;
  garagePan: PannerNode;
  roadPan: PannerNode;
  slatesPan: AudioNode;
  babble: GainNode;
  gurgle: GainNode;
  murmurLow: GainNode;
  murmurHigh: GainNode;
  compressor: GainNode;
  roadHum: GainNode;
  whistle: GainNode;
}

type VillageCall = 'door' | 'clink' | 'bell' | 'pump' | 'car' | 'dog' | 'rook' | 'slate';

export class VillageAudio {
  declare hub: SoundHub;
  declare random: Random;
  declare nodes: VillageNodes | null;
  declare next: Record<VillageCall, number>;
  declare doorUntil: number;
  declare compressorUntil: number;
  declare compressorRests: number;

  constructor(hub: SoundHub, random: Random) {
    this.hub = hub;
    this.random = random;
    this.nodes = null;
    this.next = { door: 0, clink: 0, bell: 0, pump: 0, car: 0, dog: 0, rook: 0, slate: 0 };
    this.doorUntil = 0; // the pub's door is open, letting the room out, until this time
    this.compressorUntil = 0; // the compressor runs until this time, then rests until `compressorRests`
    this.compressorRests = 0;
  }

  /** A panner placed in the world, so a sound from it comes from its side. */
  panner(): PannerNode {
    const p = liveContext(this.hub).createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'linear';
    p.rolloffFactor = 0; // how loud is villageHeard's
    p.connect(this.hub.master);
    return p;
  }

  /** The loops, made once on first use, each a filtered noise (or a tone) through its own gain into its own panner. */
  build(): VillageNodes {
    const ctx = liveContext(this.hub);
    const noise = noiseBuffer(ctx, this.random);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    /** Noise through a band, swayed by a slow wobble, into `out`; returns its gain. */
    const bed = (out: AudioNode, type: BiquadFilterType, freq: number, q: number, swayHz: number, swayDepth: number): GainNode => {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const swaying = ctx.createGain();
      swaying.gain.value = 1;
      if (swayHz) {
        const sway = ctx.createOscillator();
        const depth = ctx.createGain();
        sway.frequency.value = swayHz;
        depth.gain.value = swayDepth;
        sway.connect(depth).connect(swaying.gain);
        sway.start();
      }
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(swaying).connect(gain).connect(out);
      return gain;
    };
    const bridgePan = this.panner();
    const pubPan = this.panner();
    const garagePan = this.panner();
    const roadPan = this.panner();
    // The compressor: a motor's hum at 50 Hz and its harmonics, chugging with the pump's strokes.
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
    hum.connect(humLow).connect(chugging).connect(compressor).connect(garagePan);
    hum.start();
    chug.start();
    this.nodes = {
      src, noise, pans: {}, bridgePan, pubPan, garagePan, roadPan, slatesPan: this.hub.master,
      babble: bed(bridgePan, 'bandpass', 2400, 0.7, 0.4, 0.3), // water over the stones under the arch
      gurgle: bed(bridgePan, 'bandpass', 600, 1.2, 0.23, 0.5),
      murmurLow: bed(pubPan, 'bandpass', 420, 1.5, 3.1, 0.5), // a room of voices through the walls: rising and falling talk
      murmurHigh: bed(pubPan, 'bandpass', 1150, 2, 4.3, 0.6),
      compressor,
      roadHum: bed(roadPan, 'lowpass', 260, 0.5, 0.05, 0.3), // the A-road's tyres, a steady low wash
      whistle: bed(this.hub.master, 'bandpass', 2300, 10, 0.17, 0.8), // the wind over the ridges and chimneys
    };
    src.start();
    return this.nodes;
  }

  /** Moves panner `p` to `at` ({ x, z }). */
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
    const pans = built(this.nodes, 'the village sound').pans;
    const pan = (pans[key] ??= this.panner());
    // Each call comes with its place; JavaScript threw reading a missing one, and this throws the same, naming it.
    this.place(pan, built(at, `the village's ${key}`), t);
    return pan;
  }

  /** A call due on its own clock: `every` is seconds on average (Infinity resets the clock, so the first call after waits its turn). True when one plays now. */
  due(key: VillageCall, every: number, t: number): boolean {
    if (every === Infinity) { this.next[key] = 0; return false; }
    if (t < this.next[key]) return false;
    const play = this.next[key] > 0;
    this.next[key] = t + every * (0.5 + this.random());
    return play;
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

  /** Plays `heard` (villageHeard's) at `volume` (the `villageVolume` param), `compressorOn` the share of the time it runs. Called every frame. */
  update(heard: VillageHeard | null | undefined, volume: number, compressorOn = 0.3): void {
    const { hub } = this;
    if (!hub.ready || hub.paused) return;
    const ctx = liveContext(hub);
    const t = ctx.currentTime;
    let n = this.nodes;
    if (!n) {
      if (!heard?.level) return; // nothing made until the village is first heard
      n = this.build();
    }
    const h: VillageHeard = heard ?? { level: 0 };
    // (Each share comes with its clock, so a call due has its share; `Number` reads a missing one as JavaScript's arithmetic did.)
    const running = (h.compressor ?? 0) > 0 && this.compressorRunning(t, compressorOn);
    n.babble.gain.setTargetAtTime(volume * 1.4 * (h.brook ?? 0), t, 0.5);
    n.gurgle.gain.setTargetAtTime(volume * 1.0 * (h.brook ?? 0), t, 0.5);
    const doorOpen = t < this.doorUntil;
    n.murmurLow.gain.setTargetAtTime(volume * (doorOpen ? 3 : 1.3) * (h.pub ?? 0), t, doorOpen ? 0.1 : 0.4);
    n.murmurHigh.gain.setTargetAtTime(volume * 0.6 * (h.pub ?? 0), t, 1);
    n.compressor.gain.setTargetAtTime(running ? volume * 0.5 * Number(h.compressor) : 0, t, 0.3);
    n.roadHum.gain.setTargetAtTime(volume * 1.2 * (h.road ?? 0), t, 1);
    n.whistle.gain.setTargetAtTime(volume * 0.3 * (h.slates ?? 0), t, 0.8);
    if (h.bridgeAt) this.place(n.bridgePan, h.bridgeAt, t);
    if (h.pubAt) this.place(n.pubPan, h.pubAt, t);
    if (h.garageAt) this.place(n.garagePan, h.garageAt, t);
    if (h.roadAt) this.place(n.roadPan, h.roadAt, t);
    if (this.due('door', h.doorEvery ?? Infinity, t)) {
      // The door lets the room out: the murmur swells for a couple of seconds (the per-frame target above reads `doorUntil`), with a chink or two.
      this.doorUntil = t + DOOR_OPEN;
      glassClink(ctx, n.pubPan, t + 0.3, volume * 0.6 * Number(h.pub), this.random);
    }
    const pub = h.pub ?? 0;
    const slates = h.slates ?? 0;
    if (this.due('clink', pub > 0.05 ? 6 / pub : Infinity, t)) glassClink(ctx, n.pubPan, t, volume * 0.25 * pub, this.random);
    if (this.due('bell', h.bellEvery ?? Infinity, t)) shopBell(ctx, this.from('shop', h.shopAt, t), t, volume * 0.5 * Number(h.bell), this.random);
    if (this.due('pump', h.pumpEvery ?? Infinity, t)) pumpClick(ctx, this.from('pump', h.pumpAt, t), t, volume * 0.8 * Number(h.pumps), n.noise, this.random);
    if (this.due('car', h.carsEvery ?? Infinity, t) && h.streetAt) carPassing(ctx, this.from('street', h.streetAt, t), t, volume * 0.7 * Number(h.cars), n.noise, this.random);
    if (this.due('dog', h.dogEvery ?? Infinity, t)) gardenBark(ctx, this.from('dog', h.dogAt, t), t, volume * 0.6 * Number(h.dog), this.random);
    if (this.due('rook', h.rooksEvery ?? Infinity, t) && h.oakAt) rookCaw(ctx, this.from('oak', h.oakAt, t), t, volume * 0.45 * Number(h.rooks), this.random);
    if (this.due('slate', slates > 0.05 ? 3 / slates : Infinity, t)) slateTick(ctx, n.slatesPan, t, volume * 0.5 * slates, n.noise, this.random);
  }
}
