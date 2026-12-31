// The post's Crag's sound (#122), and the rolling road tuner's (#1507): the real engine model (engine/engineModel.ts) on the farm's own Crag's engine and recordings, worked by her through the gears
// (world/vanEngine.ts), played where the van is through the engine's own sound path, with the van's doors (the cars' door noises, doorSamples.ts), its
// handbrake's ratchet, its tyres on the gravel and the concrete, and the cattle grid's bars under each axle. In place of the lane's drone (trafficAudio.ts).

import { EngineModel } from '../engine/engineModel.ts';
import { DEFAULT_ENGINE_PARAMS } from '../engine/engineParams.ts';
import { EngineAudio, type AudioHub } from './engineAudio.ts';
import { DEFAULT_AUDIO_PARAMS } from './audioParams.ts';
import { doorSamples, DOOR_PROFILES } from './doorSamples.ts';
import { rideBuffers, type RideBuffers } from './rideAudio.ts';
import { CRAG_SPEC } from '../vehicle/quadSpecs.ts';
import { VanDriver } from '../world/vanEngine.ts';
import { built, liveContext, type Where } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';
import type { Chances } from '../core/random.ts';

export const DEFAULT_VAN_SOUND = {
  doorVolume: 0.9, // the doors' open, shut and slam
  handbrakeVolume: 0.6, // the ratchet
  tyreVolume: 0.5, // the tyres on gravel or concrete, at a walking pace
  gridVolume: 0.9, // the grid's bars under an axle
  startSeconds: 4, // s she turns the key for at most before it catches anyway
};

export const VAN_SOUND_RANGES = {
  doorVolume: [0, 2, 0.05],
  handbrakeVolume: [0, 2, 0.05],
  tyreVolume: [0, 2, 0.05],
  gridVolume: [0, 2, 0.05],
  startSeconds: [0.5, 10, 0.5],
};

/**
 * The handbrake: pulled on, a run of quick clicks as the pawl rides the ratchet's teeth, slowing as it tightens; let off, a click as the button goes in
 * and a clack as the lever drops. As samples, deterministic.
 */
export function handbrakeSamples(rate: number, on: boolean): Float32Array<ArrayBuffer> {
  const len = Math.round(rate * (on ? 0.45 : 0.25));
  const out = new Float32Array(len);
  let seed = on ? 911 : 577;
  const noise = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648 - 1);
  const tick = (at: number, hz: number, amp: number): void => {
    const start = Math.round(at * rate);
    for (let i = 0; start + i < len && i < rate * 0.03; i++) {
      const t = i / rate;
      out[start + i] += amp * (Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * 260) * 0.5 + noise() * Math.exp(-t * 700) * 0.6);
    }
  };
  if (on) {
    let at = 0.01;
    for (let k = 0; k < 7; k++) {
      tick(at, 2400 + k * 60, 0.55 - k * 0.03);
      at += 0.035 + k * 0.008; // slower as it pulls tight
    }
  } else {
    tick(0.01, 1800, 0.5);
    tick(0.09, 900, 0.7); // the lever dropping
  }
  return out;
}

function toBuffer(ctx: BaseAudioContext, samples: Float32Array<ArrayBuffer>): AudioBuffer {
  const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  buf.copyToChannel(samples, 0);
  return buf;
}

/** The van's one-shots. */
export interface VanBuffers { open: AudioBuffer[]; shut: AudioBuffer[]; slam: AudioBuffer[]; handbrakeOn: AudioBuffer; handbrakeOff: AudioBuffer }

/**
 * The one-shots every van shares, made once per AudioContext behind the start card (loadSounds.ts, #1555): made as the van pulled up, they held that
 * frame 35 to 70 ms as the laptop.
 */
export function vanBuffers(hub: Pick<AudioHub, 'ctx' | 'vanBuffers'>): VanBuffers {
  if (hub.vanBuffers) return hub.vanBuffers;
  const ctx = liveContext(hub);
  const prof = DOOR_PROFILES.car;
  const takes = (what: string, p: typeof prof, seed: number): AudioBuffer[] => [1, 2].map((s) => toBuffer(ctx, doorSamples(ctx.sampleRate, what, p, s + seed)));
  hub.vanBuffers = {
    open: takes('open', prof, 10),
    shut: takes('shut', prof, 10),
    slam: takes('slam', { ...prof, ring: 260, size: 0.9 }, 20), // the back doors: bigger panels
    handbrakeOn: toBuffer(ctx, handbrakeSamples(ctx.sampleRate, true)),
    handbrakeOff: toBuffer(ctx, handbrakeSamples(ctx.sampleRate, false)),
  };
  return hub.vanBuffers;
}

export class VanAudio {
  declare hub: AudioHub;
  declare random: Random;
  declare p: typeof DEFAULT_VAN_SOUND;
  declare engine: EngineModel;
  declare voice: EngineAudio;
  declare driver: VanDriver;
  declare starting: number;
  declare on: boolean;
  declare tyre: GainNode | null;
  declare buffers: VanBuffers | null;
  declare ride?: RideBuffers;
  declare at?: Where;

  /** `chance` deals the van's own streams in the day, from the host that sounds her: her engine's, its voice's and her rattles' (#1893). */
  constructor(hub: AudioHub, chance: Chances, params: typeof DEFAULT_VAN_SOUND = { ...DEFAULT_VAN_SOUND }) {
    this.hub = hub;
    this.random = chance('rattles');
    this.p = params;
    this.engine = new EngineModel({ ...DEFAULT_ENGINE_PARAMS, ...CRAG_SPEC.engine }, { random: chance('engine') });
    this.voice = new EngineAudio(hub, chance('voice'), { ...DEFAULT_AUDIO_PARAMS, ...CRAG_SPEC.audio });
    this.driver = new VanDriver();
    this.starting = 0; // s she has had the key turned
    this.on = false; // a van on the map
    this.tyre = null;
    this.buffers = null;
  }

  /** A van comes onto the map, its engine warm and running. */
  arrive(): void {
    this.on = true;
    this.engine.runWarm(0.9);
    this.starting = 0;
  }

  /** The van has gone off the map: its engine stops being run. */
  leave(): void {
    this.on = false;
    this.engine.setIgnition(false);
    // Tell the worklet once that it has stopped, or it would carry on from the last state it was sent.
    this.engine.update(0.05, {});
    if (this.at) this.voice.update(0.05, this.engine, this.at);
    if (this.tyre) this.tyre.gain.value = 0;
  }

  /** Her engine off at the barn, or turned on again: the key (and the starter until it catches). */
  ignition(on: boolean): void {
    if (on) {
      this.engine.setIgnition(true);
      this.starting = this.p.startSeconds;
    } else {
      this.engine.setIgnition(false);
      this.starting = 0;
    }
  }

  /** Builds the one-shots' buffers and the tyres' loop once the hub and the engine's sound path exist. */
  build(): boolean {
    if (this.buffers || !this.voice.path) return !!this.buffers;
    const ctx = liveContext(this.hub);
    this.buffers = vanBuffers(this.hub);
    const ride = rideBuffers(this.hub);
    this.ride = ride;
    // The tyres: grit noise looped through a band-pass, louder on gravel and concrete than on tarmac, rising with speed.
    const src = ctx.createBufferSource();
    src.buffer = ride.grit;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(band).connect(gain).connect(this.voice.path.input);
    src.start();
    this.tyre = gain;
    return true;
  }

  oneShot(buffer: AudioBuffer | undefined, gain: number, rate = 1, delay = 0): void {
    if (!buffer || gain < 0.002 || !this.voice.path) return;
    const ctx = liveContext(this.hub);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.voice.path.input);
    src.start(ctx.currentTime + this.hub.params.latency + delay);
    src.onended = () => g.disconnect();
  }

  /** A sound of the visit's: 'doorOpen', 'doorShut', 'backOpen', 'backShut', 'handbrakeOn', 'handbrakeOff'. */
  play(kind: string): void {
    if (!this.build()) return;
    const b = built(this.buffers, 'the van sounds');
    const pick = (list: AudioBuffer[]): AudioBuffer | undefined => list[Math.floor(this.random() * list.length)];
    const p = this.p;
    if (kind === 'doorOpen' || kind === 'backOpen') this.oneShot(pick(b.open), p.doorVolume, kind === 'backOpen' ? 0.85 : 1);
    else if (kind === 'doorShut') this.oneShot(pick(b.shut), p.doorVolume, 1);
    else if (kind === 'backShut') {
      this.oneShot(pick(b.slam), p.doorVolume, 0.95); // one leaf, then the other over it
      this.oneShot(pick(b.slam), p.doorVolume * 0.8, 1.05, 0.28);
    } else if (kind === 'handbrakeOn') this.oneShot(b.handbrakeOn, p.handbrakeVolume);
    else if (kind === 'handbrakeOff') this.oneShot(b.handbrakeOff, p.handbrakeVolume);
  }

  /** An axle over the cattle grid: a run of hard knocks, a bar a tyre, and the steel's rattle. */
  grid(speed: number): void {
    if (!this.build() || !this.ride) return;
    const k = Math.min(1, 0.4 + speed / 6);
    const bars = 4;
    for (let i = 0; i < bars; i++) {
      const knocks = this.ride.knocks;
      this.oneShot(knocks[Math.floor(this.random() * knocks.length)], this.p.gridVolume * 0.5 * k, 1.4 + this.random() * 0.5, (i * 0.16) / Math.max(1, speed));
    }
    const rattles = this.ride.rattles;
    this.oneShot(rattles[Math.floor(this.random() * rattles.length)], this.p.gridVolume * 0.6 * k, 0.9 + this.random() * 0.2, 0.02);
  }

  /**
   * Each frame: `drive` the van's ({ speed }, or null with no van), `at` where it is ({ x, y, z }), `rough` 0..1 how much of the ground under it is gravel or
   * concrete rather than tarmac, `towing` with a trailer behind (the tuner's Crag, #1507).
   */
  update(dt: number, drive: { speed: number } | null | undefined, at: Where, rough = 0, towing = false): void {
    if (!this.on || !drive) return;
    const controls = this.driver.update(dt, drive.speed, towing);
    let starter = false;
    if (this.starting > 0) {
      this.starting -= dt;
      starter = !this.engine.isRunning;
      if (this.starting <= 0 && !this.engine.isRunning) this.engine.runWarm(0.9); // it always catches in the end: she drives off
      if (this.engine.isRunning) this.starting = 0;
    }
    // Her tank is diesel: with none said, the Crag's engine took it for petrol in a diesel and choked within 12 s stood idling (found testing #1204).
    this.engine.update(dt, { ...controls, starter, speed: drive.speed, diesel: 1 });
    this.at = at;
    this.voice.update(dt, this.engine, at);
    if (this.tyre) {
      const s = Math.min(1, drive.speed / 8);
      this.tyre.gain.value = this.p.tyreVolume * s * (0.25 + 0.75 * rough);
    }
  }
}
