// Main-thread side of the engine sound. The sound itself is made in an
// AudioWorklet (engineWorklet.ts), either from recorded pulses or fully
// synthesised.
//
// AudioHub owns the one AudioContext, the master volume, the wind bed and the
// recorded pulse bank. Each quad has an EngineAudio voice: its own worklet node
// and panner, fed with that engine's firing pulses and events at exact
// audio-clock timestamps.

import type * as THREE from 'three';
// The worklet is bundled on its own (`?worker&url`), so its types are stripped and the browser gets plain JavaScript at a URL of its own.
import workletUrl from './engineWorklet.ts?worker&url';
import { DEFAULT_AUDIO_PARAMS, DEFAULT_SOUND_PARAMS } from './audioParams.ts';
import { SoundPath, distanceLevel, airCutoff, type Room } from './propagation.ts';
import { rainHeard } from '../world/barn.ts';
import { yardBed } from '../world/yardBed.ts';
import { tinKnock, TIN_LOUD, TIN_SHAPES } from './yardTin.ts';
import { moorBed, windHeard } from '../world/moorBed.ts';
import { MoorAudio } from './moorAudio.ts';
import { RiverAudio } from './riverAudio.ts';
import { WoodsAudio } from './woodsAudio.ts';
import { PitAudio } from './pitAudio.ts';
import { VillageAudio } from './villageAudio.ts';
import { USE_CUES, useSamples } from './useAudio.ts';
import { STEP_KINDS, stepSamples } from './footstepSamples.ts';
import { wantsBank } from './bankWant.ts';
import { built, liveContext, type Where } from './soundHub.ts';
import { SoundFailure, type SoundFailureHooks } from './soundFailure.ts';
import type { EngineEvent, EnginePulse } from '../engine/engineModel.ts';
import type { DoorBuffers, RideBuffers } from './rideAudio.ts';
import type { Random } from '../core/saveData.ts';
import type { Chances } from '../core/random.ts';

// Recorded pulse banks in public/audio/, made by tools/slice_engine_audio.py and tools/wav_to_flac.py. Only the ones a vehicle near
// the start uses load behind the loading screen; any other loads the first time a voice asks for it (`requestBank`).
const BANK_NAMES = ['engine-bank', 'engine-bank-2t', 'engine-bank-50', 'engine-bank-tractor', 'engine-bank-moto', 'engine-bank-atc', 'engine-bank-plover', 'engine-bank-utv', 'engine-bank-green', 'engine-bank-yellow', 'engine-bank-tor', 'engine-bank-tdi', 'engine-bank-finch', 'engine-bank-griffin', 'engine-bank-vauclair'];

/** The sound tuning, one per game. */
export type SoundParams = typeof DEFAULT_SOUND_PARAMS;

/** One engine's tuning, sent to its worklet each frame. */
export type EngineSoundParams = typeof DEFAULT_AUDIO_PARAMS;

/** A recorded pulse bank as it loaded: its JSON (the file it came from and its slices) and the decoded samples. */
export interface PulseBank { file: string; data: Float32Array; [key: string]: unknown }

/** What the game hands the hub for the sound failing mid-game: its seeds for the log line, and the toast (#2015). */
type FailureHooks = Pick<SoundFailureHooks, 'describe' | 'tell'>;
/** A hub made without them (a tool, a test) logs the line without seeds and tells nobody. */
const NO_FAILURE_HOOKS: FailureHooks = { describe: () => 'no seeds given', tell: () => {} };

/** Whatever a constructor of the browser's audio context is (Safari's old prefixed one is found by name). */
const isContextClass = (v: unknown): v is typeof AudioContext => typeof v === 'function';

/** The browser's AudioContext, or Safari's old prefixed one, or none. */
function audioContextClass(): typeof AudioContext | undefined {
  const old: unknown = Reflect.get(window, 'webkitAudioContext');
  return window.AudioContext || (isContextClass(old) ? old : undefined);
}

/** The echo of the barn: a couple of seconds of noise that dies away fast, duller as it goes (tin and brick, not a cathedral). */
function barnImpulse(ctx: BaseAudioContext, seconds = 1.6, random: Random): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      lp += (0.55 - 0.45 * t) * (random() * 2 - 1 - lp);
      d[i] = lp * Math.pow(1 - t, 3.2) * (i < 400 ? i / 400 : 1);
    }
  }
  return buf;
}

/** Raindrops on tin: sparse sharp ticks, each a short ring, looped. */
function tinRain(ctx: BaseAudioContext, seconds = 3, random: Random): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const drops = Math.floor(seconds * 520);
  for (let n = 0; n < drops; n++) {
    const at = Math.floor(random() * len);
    const amp = 0.15 + random() ** 3 * 0.9;
    const ring = 0.0015 + random() * 0.004;
    const f = 2200 + random() * 2600;
    for (let k = 0; k < ring * ctx.sampleRate * 5 && at + k < len; k++) {
      d[at + k] += amp * Math.sin((2 * Math.PI * f * k) / ctx.sampleRate) * Math.exp(-k / (ring * ctx.sampleRate));
    }
  }
  return buf;
}

function brownNoise(ctx: BaseAudioContext, seconds: number, random: Random): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
    d[i] = last * 3.5;
  }
  return buf;
}

export class AudioHub {
  declare params: SoundParams;
  /** The day's sounds' own streams, by name (#1893): the wind's, the ambiences', the ride's shared buffers. */
  declare chance: Chances;
  declare random: Random;
  declare ctx: AudioContext | null;
  declare ready: boolean;
  declare banks: Record<string, PulseBank>;
  declare pending?: Record<string, Promise<void>>;
  declare loading?: Promise<unknown>;
  declare startNames?: string[];
  declare paused?: boolean;
  declare played?: boolean;
  declare master: GainNode;
  declare windFilter: BiquadFilterNode;
  declare windGain: GainNode;
  declare windPhase: number;
  declare pourFilter: BiquadFilterNode;
  declare pourGain: GainNode;
  declare hoseFilter: BiquadFilterNode;
  declare hoseGain: GainNode;
  declare rainFilter: BiquadFilterNode;
  declare rainGain: GainNode;
  declare tinGain: GainNode;
  /** The yard's loose tin (#1408): its knocks as they are made, its own stream, how near the next knock is (1 to 0) and when it was last moved on. */
  declare tinKnocks?: AudioBuffer[];
  declare tinRandom?: Random;
  declare tinDue?: number;
  declare tinLast?: number;
  declare nextDrip: number;
  declare reverb: ConvolverNode;
  declare reverbOut: GainNode;
  declare glugTimer: number;
  declare listenerPosition?: Where;
  declare stepBuffers?: Record<string, AudioBuffer>;
  declare useBuffers?: Record<string, AudioBuffer>;
  declare moorWind?: number;
  declare moorLevel?: number;
  declare whistleGain?: GainNode;
  declare moorAudio?: MoorAudio;
  declare riverAudio?: RiverAudio;
  declare woodsAudio?: WoodsAudio;
  declare pitAudio?: PitAudio;
  declare villageAudio?: VillageAudio;
  declare resumeWait?: number;
  declare levelled?: boolean;
  declare tmpFwd?: THREE.Vector3;
  /** The barn's room, set by the game (world/barnRoomFeature): every quad's sound path reads it. */
  declare room?: Room | null;
  /** The ride sounds' buffers, made once for every quad by rideAudio.ts. */
  declare rideBuffers?: RideBuffers;
  /** The doors' buffers, made once for every vehicle by rideAudio.ts. */
  declare doorBuffers?: DoorBuffers;
  declare failureHooks: FailureHooks;
  /** The watch on the context's own error, once there is a context (soundFailure.ts). */
  declare failure?: SoundFailure;

  constructor(chance: Chances, params: SoundParams = { ...DEFAULT_SOUND_PARAMS }, failureHooks: FailureHooks = NO_FAILURE_HOOKS) {
    this.params = params;
    this.failureHooks = failureHooks;
    this.chance = chance;
    this.random = chance('hubSounds');
    this.ctx = null;
    this.ready = false;
    this.banks = {}; // recorded pulse banks by name, filled in as they load
  }

  /**
   * Makes the audio context and loads everything (the worklet, then every recorded engine bank), behind the loading screen. A context
   * made before any click starts suspended but decodes all the same, so the game never starts silent: the click only switches it on
   * (`unlock`). `onBank(done, total)` is told as each bank arrives.
   */
  prepare(onBank: (done: number, total: number) => void = () => {}, names: string[] = BANK_NAMES): Promise<unknown> | null | undefined {
    if (this.ctx) return this.loading;
    this.startNames = names;
    const Ctx = audioContextClass();
    if (!Ctx) return null;
    const ctx = new Ctx();
    this.ctx = ctx;
    // If the browser pauses the sound (it can, after a while, if it thinks nothing's playing) say so in the console and keep trying to resume it.
    ctx.onstatechange = () => console.warn(`Audio context ${ctx.state}`);
    // If the device or the renderer fails (#2015): a line with the seeds, a resume, and the player told once if it doesn't come back.
    this.failure = new SoundFailure(ctx, { ...this.failureHooks, paused: () => this.paused === true });
    let done = 0;
    this.loading = ctx.audioWorklet
      .addModule(workletUrl)
      .then(() => this.build())
      .then(() => Promise.all(names.map((name) => this.requestBank(name).then(() => onBank(++done, names.length)))))
      .catch((err: unknown) => console.error('Engine audio failed to load', err));
    return this.loading;
  }

  /** How many banks `prepare` loads, for the loading screen's count. */
  get bankCount(): number {
    return (this.startNames ?? BANK_NAMES).length;
  }

  /** Must be called from a user gesture: switches the sound on (making and loading it first if `prepare` hasn't). Safe to call repeatedly. */
  unlock(): Promise<unknown> | undefined {
    if (!this.ctx) this.prepare();
    // Resumed here, inside the click, since some browsers only allow it then; if the game is still paused next frame, it suspends again.
    if (this.ctx?.state === 'suspended') this.ctx.resume();
    this.paused = false;
    return this.loading;
  }

  /** The game is paused (the start or pause card is up): every sound stops where it is, and carries on from there afterwards. */
  setPaused(on: boolean): void {
    if (this.paused === on) return;
    this.paused = on;
    if (!on) this.played = true;
    if (!this.ctx) return;
    // Not before the game has begun: the click that unlocks the sound leaves the card up for a frame or two while the pointer locks, and
    // suspending then (Firefox) shuts the sound off again with no click left to switch it back on.
    if (on && this.played && this.ctx.state === 'running') this.ctx.suspend();
    else if (!on && this.ctx.state === 'suspended') this.ctx.resume();
  }

  build(): void {
    const ctx = liveContext(this);
    this.master = ctx.createGain();
    this.master.gain.value = this.params.masterVolume;
    this.master.connect(ctx.destination);

    // Ambient wind, not positional.
    const wind = ctx.createBufferSource();
    wind.buffer = brownNoise(ctx, 4, this.random);
    wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 500;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();
    this.windPhase = this.random() * 10;

    // Fuel pouring: white noise through a band-pass that glugs about.
    const len = ctx.sampleRate * 2;
    const noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = this.random() * 2 - 1;
    const pour = ctx.createBufferSource();
    pour.buffer = noise;
    pour.loop = true;
    this.pourFilter = ctx.createBiquadFilter();
    this.pourFilter.type = 'bandpass';
    this.pourFilter.Q.value = 3;
    this.pourFilter.frequency.value = 700;
    this.pourGain = ctx.createGain();
    this.pourGain.gain.value = 0;
    pour.connect(this.pourFilter).connect(this.pourGain).connect(this.master);
    pour.start();
    // The grass hissing at the top of the Moor's strongest gusts (#1431): the same noise on a fixed, broad band, so nothing sweeps or rings.
    const whistle = ctx.createBufferSource();
    whistle.buffer = noise;
    whistle.loop = true;
    const grass = ctx.createBiquadFilter();
    grass.type = 'bandpass';
    grass.frequency.value = 2600;
    grass.Q.value = 0.9;
    this.whistleGain = ctx.createGain();
    this.whistleGain.gain.value = 0;
    whistle.connect(grass).connect(this.whistleGain).connect(this.master);
    whistle.start();
    // The hose: a bright hiss, with a patter when it hits something.
    const hose = ctx.createBufferSource();
    hose.buffer = noise;
    hose.loop = true;
    hose.playbackRate.value = 0.83;
    this.hoseFilter = ctx.createBiquadFilter();
    this.hoseFilter.type = 'bandpass';
    this.hoseFilter.Q.value = 0.7;
    this.hoseFilter.frequency.value = 3200;
    this.hoseGain = ctx.createGain();
    this.hoseGain.gain.value = 0;
    hose.connect(this.hoseFilter).connect(this.hoseGain).connect(this.master);
    hose.start();
    // Rain: a soft wash of noise, brighter the harder it falls.
    const rain = ctx.createBufferSource();
    rain.buffer = noise;
    rain.loop = true;
    rain.playbackRate.value = 0.61;
    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.Q.value = 0.35;
    this.rainFilter.frequency.value = 1400;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(this.rainFilter).connect(this.rainGain).connect(this.master);
    rain.start();
    // Rain on the barn's tin roof, only heard under it.
    const tin = ctx.createBufferSource();
    tin.buffer = tinRain(ctx, 3, this.random);
    tin.loop = true;
    this.tinGain = ctx.createGain();
    this.tinGain.gain.value = 0;
    tin.connect(this.tinGain).connect(this.master);
    tin.start();
    this.nextDrip = 0;
    // The barn's echo: every quad's sound path can send into this (propagation.ts).
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = barnImpulse(ctx, 1.6, this.random);
    this.reverbOut = ctx.createGain();
    this.reverb.connect(this.reverbOut).connect(this.master);
    this.glugTimer = 0;
    this.ready = true;
  }

  /** A soft two-note chime for an achievement (a fifth up, bell-like: sines with a quick attack and a slow fade). */
  chime(): void {
    if (!this.ready || this.params.muted) return;
    const ctx = liveContext(this);
    const t0 = ctx.currentTime + 0.02;
    [[784, 0], [1175, 0.13]].forEach(([freq, delay]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = t0 + delay;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }

  /**
   * The UTV's seat belt reminder: a soft, round "bong", a low note with an octave over it that rings for a moment. `at` is where it
   * sounds from, so it fades and dulls as you walk away from the UTV like its engine does; left out, it plays at full level.
   */
  beltBing(at: Where | null = null): void {
    if (!this.ready || this.params.muted) return;
    const ctx = liveContext(this);
    const l = this.listenerPosition;
    const distance = at && l ? Math.hypot(at.x - l.x, at.y - l.y, at.z - l.z) : 0;
    const p = DEFAULT_AUDIO_PARAMS; // the same reference distance and rolloff as a vehicle's engine
    const near = distanceLevel(distance, p.refDistance, p.rolloff);
    if (near < 0.002) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = airCutoff(distance, this.params.airAbsorptionDistance);
    filter.connect(this.master);
    const t = ctx.currentTime + 0.02;
    [[523, 1, 0.7], [1046, 0.35, 0.35]].forEach(([freq, level, ring]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(this.params.beltBingVolume * level * near, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + ring);
      osc.connect(gain).connect(filter);
      osc.start(t);
      osc.stop(t + ring + 0.05);
    });
  }

  /**
   * One footstep on `kind` of ground (`STEP_KINDS`), `level` 0 to 1 already faded for the distance (audio/footsteps.ts `stepGain`), placed at
   * `at` so a girl coming up behind you is heard from behind. Yours pass no `at` and play at the listener.
   */
  footstep(kind: string, level: number, at: { x: number, y?: number, z: number } | null = null): void {
    if (!this.ready || this.params.muted || level < 0.01 || !STEP_KINDS.includes(kind)) return;
    const ctx = liveContext(this);
    const stepBuffers = (this.stepBuffers ??= {});
    const variant = Math.floor(this.random() * 3);
    const key = `${kind}${variant}`;
    if (!stepBuffers[key]) {
      const samples = stepSamples(kind, ctx.sampleRate, variant);
      stepBuffers[key] = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      stepBuffers[key].copyToChannel(samples, 0);
    }
    const src = ctx.createBufferSource();
    src.buffer = stepBuffers[key];
    src.playbackRate.value = 0.92 + this.random() * 0.16;
    const gain = ctx.createGain();
    gain.gain.value = this.params.footstepVolume * level;
    src.connect(gain);
    if (at && ctx.createPanner) {
      // Placed by direction only: the level already has the distance in it.
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'linear';
      panner.rolloffFactor = 0;
      if (panner.positionX) {
        panner.positionX.value = at.x;
        panner.positionY.value = at.y ?? 0;
        panner.positionZ.value = at.z;
      } else panner.setPosition(at.x, at.y ?? 0, at.z);
      gain.connect(panner).connect(this.master);
    } else gain.connect(this.master);
    src.start(ctx.currentTime + 0.01);
  }

  /** One of the small sounds of using things (`USE_CUES`), at the listener. */
  useCue(kind: string): void {
    if (!this.ready || this.params.muted || !USE_CUES.includes(kind)) return;
    const ctx = liveContext(this);
    const useBuffers = (this.useBuffers ??= {});
    if (!useBuffers[kind]) {
      const samples = useSamples(kind, ctx.sampleRate);
      useBuffers[kind] = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      useBuffers[kind].copyToChannel(samples, 0);
    }
    const src = ctx.createBufferSource();
    src.buffer = useBuffers[kind];
    src.playbackRate.value = 0.94 + this.random() * 0.12;
    const gain = ctx.createGain();
    gain.gain.value = this.params.useVolume;
    src.connect(gain).connect(this.master);
    src.start(ctx.currentTime + 0.01);
  }

  /**
   * The indicator relay's tick and tock: a short dry click, a little higher when the lamp comes on than when it goes off. `at` is where it
   * sounds from, so it fades as you walk away.
   */
  indicatorClick(on: boolean, at: Where | null = null): void {
    if (!this.ready || this.params.muted) return;
    const ctx = liveContext(this);
    const l = this.listenerPosition;
    const distance = at && l ? Math.hypot(at.x - l.x, at.y - l.y, at.z - l.z) : 0;
    const near = distanceLevel(distance, DEFAULT_AUDIO_PARAMS.refDistance, DEFAULT_AUDIO_PARAMS.rolloff);
    if (near < 0.002) return;
    const t = ctx.currentTime + 0.01;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = on ? 1900 : 1500;
    gain.gain.setValueAtTime(this.params.indicatorVolume * near, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(4500, airCutoff(distance, this.params.airAbsorptionDistance));
    osc.connect(gain).connect(filter).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  /** Call every frame with whether fuel is being poured. */
  /** The hose spraying; `onTarget` when it's hitting something close (it patters lower). */
  setSpraying(active: boolean, onTarget = false): void {
    if (!this.ready) return;
    const t = liveContext(this).currentTime;
    this.hoseGain.gain.setTargetAtTime(active ? this.params.hoseVolume * (onTarget ? 1 : 0.7) : 0, t, 0.06);
    this.hoseFilter.frequency.setTargetAtTime(onTarget ? 1800 : 3200, t, 0.1);
  }

  /** How hard it's raining, 0..1, and how far indoors you are (0..1): under the barn's tin roof it drums (see `rainHeard`). `yard` is the yard's share (`yardHeard`), with the weather's windiness (`weather.wind`, not the gusts). */
  setRain(
    level: number, indoor = 0, barnParams?: Parameters<typeof rainHeard>[2] | null, yard = 0, windiness = 0, moor: MoorHeard | null = null, tap: TapHeard | null = null,
    tin: YardTinHeard | null = null,
  ): void {
    if (!this.ready) return;
    this.setYard(yard, Math.min(1, windiness / 1.5), level, tap, tin);
    this.setMoor(moor, Math.min(1, windiness / 1.5));
    const t = liveContext(this).currentTime;
    const heard = barnParams ? rainHeard(level, indoor, barnParams) : { level, tin: 0 };
    this.rainGain.gain.setTargetAtTime(this.params.rainVolume * Math.sqrt(Math.max(0, heard.level)), t, 0.5);
    this.rainFilter.frequency.setTargetAtTime(1000 + 1400 * level, t, 0.5);
    this.tinGain.gain.setTargetAtTime(this.params.rainVolume * 2.2 * heard.tin * Math.sqrt(Math.max(0, level)), t, 0.4);
  }

  /** The Moor's bed (#821): `moor` is { level, birds } from `world.moorHeard` (null off the Moor): the wind rises on the common and the curlews and larks call, by `moorBed`. */
  setMoor(moor: MoorHeard | null, wind: number): void {
    const bed = moorBed(moor?.level ?? 0, moor?.birds ?? { curlew: 0, lark: 0 }, wind);
    this.moorWind = bed.wind;
    this.moorLevel = moor?.level ?? 0;
    this.moorAudio ??= new MoorAudio(this, this.chance('moorBirds'));
    this.moorAudio.update(bed, this.params.moorVolume);
  }

  /** The river (#999): `heard` is `world.riverHeard`'s (null with no river): its babble and murmur from its nearest point, the willows and the birds by day. */
  setRiver(heard: Parameters<RiverAudio['update']>[0]): void {
    if (!this.ready) return;
    this.riverAudio ??= new RiverAudio(this, this.chance('riverSounds'));
    this.riverAudio.update(heard, this.params.riverVolume, this.params.riverBirdVolume);
  }

  /** Hollow Wood (#980): `heard` is `world.woodsHeardFrom`'s (null with no wood): its birds, the canopy, the leaves under you, the pond and the owl. */
  setWoods(heard: Parameters<WoodsAudio['update']>[0]): void {
    if (!this.ready) return;
    this.woodsAudio ??= new WoodsAudio(this, this.chance('woodsSounds'));
    this.woodsAudio.update(heard, this.params.woodsVolume);
  }

  /** The gravel pit (#1005): `heard` is `world.pitHeardFrom`'s (null with no pit): the wind over the lip, its birds, the plant's tin, the cabin door, the pond and the lane. */
  setPit(heard: Parameters<PitAudio['update']>[0]): void {
    if (!this.ready) return;
    this.pitAudio ??= new PitAudio(this, this.chance('pitSounds'));
    this.pitAudio.update(heard, this.params.pitVolume);
  }

  /** Nether Thornby (#1027): `heard` is `villageHeard`'s (world/villageBed.ts), `compressorOn` the share of the garage's hours its compressor runs. */
  setVillage(heard: Parameters<VillageAudio['update']>[0], compressorOn: number): void {
    if (!this.ready) return;
    this.villageAudio ??= new VillageAudio(this, this.chance('villageSounds'));
    this.villageAudio.update(heard, this.params.villageVolume, compressorOn);
  }

  /**
   * The yard's bed: `level` (world/yardBed.ts `yardHeard`), the wind and the rain 0..1. `tin` (`world.yardTinAt` and the gust now) is the loose sheet on the
   * barn roof, knocking in the gusts (`knockTin`). `tap` (`world.tapHeard`) is the tap at the barn wall: it drips into the bucket every so often, played from the
   * tap so you hear where it is, and only near it.
   */
  setYard(level: number, wind: number, rain: number, tap: TapHeard | null = null, tin: YardTinHeard | null = null): void {
    if (!this.ready) return;
    const ctx = liveContext(this);
    const t = ctx.currentTime;
    if (tin) this.knockTin(ctx, t, yardBed(level, wind, rain, tin.gust), tin.at);
    const drip = tap ? yardBed(tap.level, wind, rain).dripEvery : Infinity;
    if (!tap || t < this.nextDrip || drip === Infinity) return;
    this.nextDrip = t + drip * (0.6 + this.random() * 0.8);
    // A drop into water: a small bubble that rings up in pitch as it closes (not down, which reads as a bell), with a soft knock of the drop under it.
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const f = 900 + this.random() * 400;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.035);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(this.params.yardVolume * tap.level * 0.8, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'linear';
    panner.rolloffFactor = 0; // the level already has the distance in it
    if (panner.positionX) {
      panner.positionX.value = tap.at.x;
      panner.positionY.value = tap.at.y;
      panner.positionZ.value = tap.at.z;
    } else panner.setPosition(tap.at.x, tap.at.y, tap.at.z);
    osc.connect(env).connect(panner).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  /**
   * The yard's loose tin (#1408): the sheet lifts and knocks back on its purlin, sometimes with a short rattle, now and then as `bed` (`yardBed`) says, each
   * knock played from the barn roof through a panner. The gap to the next is drawn from its own stream, from a third to one and a half of the usual, and
   * counted down at the rate the wind gives now, so a gust brings the next knock on at once. A knock is made the first time its shape is drawn and kept.
   */
  knockTin(ctx: BaseAudioContext, t: number, bed: { tin: number, knockEvery: number, rattle: number }, at: Where): void {
    const dt = Math.min(0.5, Math.max(0, t - (this.tinLast ?? t)));
    this.tinLast = t;
    const random = (this.tinRandom ??= this.chance('yardTin'));
    this.tinDue ??= 0.3 + random() * 0.7;
    this.tinDue -= dt / bed.knockEvery;
    if (this.tinDue > 0) return;
    this.tinDue = 0.35 + random() * 1.3;
    const rattle = random() < bed.rattle;
    const shape = (rattle ? TIN_SHAPES : 0) + Math.floor(random() * TIN_SHAPES);
    const knocks = (this.tinKnocks ??= []);
    const src = ctx.createBufferSource();
    src.buffer = knocks[shape] ??= tinKnock(ctx, random, rattle);
    src.playbackRate.value = 0.9 + random() * 0.2;
    const env = ctx.createGain();
    env.gain.value = this.params.yardVolume * TIN_LOUD * bed.tin * (0.6 + 0.4 * random());
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 12; // it fades as you walk away across the yard, which is a hundred metres and more wide
    panner.rolloffFactor = 1;
    if (panner.positionX) {
      panner.positionX.value = at.x;
      panner.positionY.value = at.y;
      panner.positionZ.value = at.z;
    } else panner.setPosition(at.x, at.y, at.z);
    src.connect(env).connect(panner).connect(this.master);
    src.start(t);
  }

  setPouring(active: boolean, dt: number): void {
    if (!this.ready) return;
    const t = liveContext(this).currentTime;
    if (!active) {
      this.pourGain.gain.setTargetAtTime(0, t, 0.05);
      return;
    }
    // A glug every so often: the pitch jumps and the level swells.
    this.glugTimer -= dt;
    if (this.glugTimer <= 0) {
      this.glugTimer = 0.09 + this.random() * 0.12;
      this.pourFilter.frequency.setTargetAtTime(450 + this.random() * 700, t, 0.02);
      this.pourGain.gain.setTargetAtTime(this.params.pourVolume * (0.6 + this.random() * 0.6), t, 0.03);
    }
  }

  /** Starts loading a bank unless it's loaded or on its way. */
  requestBank(name: string): Promise<void> {
    const pending = (this.pending ??= {});
    if (!this.banks[name] && !pending[name]) pending[name] = this.loadBank(name);
    return pending[name];
  }

  /** Loads one bank of recorded engine pulses (see tools/slice_engine_audio.py). Until then, or if it fails, voices use the synth. */
  async loadBank(name: string): Promise<void> {
    const base = import.meta.env?.BASE_URL ?? '/';
    try {
      const bank: { file: string } = await (await fetch(`${base}audio/${name}.json`)).json();
      const buffer = await liveContext(this).decodeAudioData(await (await fetch(base + bank.file)).arrayBuffer());
      this.banks[name] = { ...bank, data: buffer.getChannelData(0) };
    } catch (err) {
      console.warn(`Recorded engine sound ${name} unavailable, using the synth`, err);
    }
  }

  /** Points the listener at the camera and drives the master volume and wind. */
  update(dt: number, listener: THREE.Object3D): void {
    this.failure?.update(dt); // before the ready check: a context can fail while the banks still load
    if (!this.ready) return;
    const ctx = liveContext(this);
    if (ctx.state !== 'running' && ctx.state !== 'closed' && (this.resumeWait = (this.resumeWait ?? 0) - dt) <= 0) {
      this.resumeWait = 1;
      ctx.resume().catch(() => {});
    }
    const p = this.params;
    const t = ctx.currentTime;
    // The first update of play sets each level outright, so the sound starts once at its level rather than swelling up from nothing over
    // the first second (#1429); after that each eases to where it is going.
    const first = !this.levelled;
    this.levelled = true;
    const ease = (param: AudioParam, value: number, tc: number): AudioParam => (first ? param.setValueAtTime(value, t) : param.setTargetAtTime(value, t, tc));
    ease(this.master.gain, p.muted ? 0 : p.masterVolume, 0.05);

    const l = ctx.listener;
    const pos = listener.position;
    // Where each quad's sound path measures its distance from (see propagation.ts).
    this.listenerPosition = { x: pos.x, y: pos.y, z: pos.z };
    const fwd = listener.getWorldDirection(this.tmpFwd ?? (this.tmpFwd = listener.position.clone()));
    const up = listener.up.clone().applyQuaternion(listener.quaternion);
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.02);
      l.positionY.setTargetAtTime(pos.y, t, 0.02);
      l.positionZ.setTargetAtTime(pos.z, t, 0.02);
      l.forwardX.setTargetAtTime(fwd.x, t, 0.02);
      l.forwardY.setTargetAtTime(fwd.y, t, 0.02);
      l.forwardZ.setTargetAtTime(fwd.z, t, 0.02);
      l.upX.setTargetAtTime(up.x, t, 0.02);
      l.upY.setTargetAtTime(up.y, t, 0.02);
      l.upZ.setTargetAtTime(up.z, t, 0.02);
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }

    this.windPhase += dt;
    const gust = 0.7 + 0.3 * Math.sin(this.windPhase * 0.23) * Math.sin(this.windPhase * 0.071 + 1);
    const heard = windHeard(gust, this.moorLevel ?? 0, this.moorWind ?? 0, p); // the Moor is open ground: more of it, a broad rush swelling with the gust (#1431)
    ease(this.windGain.gain, p.ambientVolume * heard.gain, 0.5);
    ease(this.windFilter.frequency, heard.cutoff, 0.5);
    if (this.whistleGain) ease(this.whistleGain.gain, p.moorWhistleVolume * heard.whistle, 0.5);
  }
}

/** The Moor as `world.moorHeard` hears it: how much of it, and its birds. */
interface MoorHeard { level: number; birds: { curlew: number, lark: number } }

/** The yard's loose tin (#1408): where it is on the barn roof and the gust now (0..1). */
interface YardTinHeard { at: Where; gust: number }

/** The yard's tap as `world.tapHeard` hears it: how much of it, and where it is. */
interface TapHeard { level: number; at: Where }

/** An engine, as its sound reads it each frame (engine/engineModel.ts's). */
export interface HeardEngine {
  state: string;
  pulses: EnginePulse[];
  events: EngineEvent[];
  slap: number;
  blow: number;
  rpm: number;
  throttle: number;
  roughness: number;
  isRunning: boolean;
  fan: boolean;
  exhaustLoud: number;
  revsPerFiring: number;
}

/** One scheduled sound sent to the worklet: when, what and how hard. */
interface WorkletEvent { time: number; type: string; strength?: number; period?: number }

/** One engine's sound, positioned at its quad. */
export class EngineAudio {
  declare hub: AudioHub;
  declare params: EngineSoundParams;
  declare node: AudioWorkletNode | null;
  declare random: Random;
  declare bankSent: string | null;
  declare path: SoundPath;
  declare panner: PannerNode;
  declare nextFrameTime: number;
  /** Set by the quad's unit while you're riding it. */
  declare onBoard?: boolean;

  constructor(hub: AudioHub, random: Random, params: EngineSoundParams = { ...DEFAULT_AUDIO_PARAMS }) {
    this.hub = hub;
    this.random = random;
    this.params = params;
    this.node = null;
    this.bankSent = null; // name of the bank the worklet has
  }

  /** Creates the worklet node once the hub is ready, and sends it the pulse bank once that has loaded. */
  attach(): boolean {
    const hub = this.hub;
    if (!hub.ready) return false;
    if (!this.node) {
      const ctx = liveContext(hub);
      const p = this.params;
      // Travel delay (Doppler), air absorption and panning; the ride sounds join it too.
      this.path = new SoundPath(hub, { refDistance: p.refDistance, rolloff: p.rolloff });
      this.panner = this.path.panner;
      // Its chances are seeded once, here, from this voice's own stream: the audio thread can't be handed a function (#1893).
      this.node = new AudioWorkletNode(ctx, 'engine-processor', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { seed: Math.floor(this.random() * 2 ** 32) } });
      this.node.onprocessorerror = () => console.error(`Engine sound processor failed (${ctx.currentTime.toFixed(0)} s in)`);
      this.node.port.onmessage = (e) => e.data?.warn && console.warn(e.data.warn);
      this.node.connect(this.path.input);
      this.nextFrameTime = 0;
    }
    const bank = hub.banks[this.params.recBank];
    if (!bank) hub.requestBank(this.params.recBank);
    if (this.bankSent !== this.params.recBank && bank) {
      // Each voice gets its own copy; the worklet keeps it until it's replaced.
      const data = new Float32Array(bank.data);
      this.node.port.postMessage({ bank: { ...bank, data } }, [data.buffer]);
      this.bankSent = this.params.recBank;
    }
    return true;
  }

  get bankLoaded(): boolean {
    return !!this.bankSent;
  }

  /**
   * @param dt  Duration of the engine update whose pulses are being played.
   * @param source  World position of the engine { x, y, z }.
   */
  update(dt: number, engine: HeardEngine, source: Where): void {
    const l = this.hub.listenerPosition;
    const distance = l && source ? Math.hypot(source.x - l.x, source.z - l.z) : undefined;
    // A stopped vehicle far from you has no use for its bank yet (and so no voice), which keeps its download off the load.
    if (!this.node && !wantsBank(engine.state, distance)) return;
    if (!this.attach()) return;
    const ctx = liveContext(this.hub);
    const node = built(this.node, 'the engine\'s worklet node');
    const p = this.params;
    const now = ctx.currentTime;
    const latency = this.hub.params.latency;

    // Keep a running schedule so pulse spacing survives frame jitter.
    if (this.nextFrameTime < now || this.nextFrameTime > now + 0.3) this.nextFrameTime = now + latency;
    const frameStart = this.nextFrameTime;
    this.nextFrameTime += dt;

    const events: WorkletEvent[] = engine.pulses.map((pulse) => ({
      time: frameStart + pulse.t,
      type: pulse.type,
      strength: pulse.strength,
      period: pulse.period,
    }));
    for (const e of engine.events) {
      const time = frameStart + e.t;
      if (e.type === 'stalled') {
        // A couple of uneven coughs as it dies (the synth uses these; the recorded engine plays its own run-down).
        const v = p.coughVolume;
        events.push({ time, type: 'cough', strength: 0.9 * v });
        events.push({ time: time + 0.1 + this.random() * 0.06, type: 'cough', strength: 0.55 * v });
        events.push({ time: time + 0.27 + this.random() * 0.08, type: 'cough', strength: 0.3 * v });
      }
      events.push({ time, type: e.type, strength: e.type === 'slap' ? engine.slap : e.type === 'blow' ? engine.blow : e.strength }); // (a pop's and a spit-back's strength: without it their loudness was NaN)
    }

    node.port.postMessage({
      params: p,
      state: {
        rpm: engine.rpm,
        throttle: engine.throttle,
        roughness: engine.roughness,
        running: engine.isRunning,
        cranking: engine.state === 'cranking',
        fan: engine.fan,
        loud: engine.exhaustLoud,
        revsPerCycle: engine.revsPerFiring, // the synth's 'cycle' is the gap between firings
      },
      events,
    });

    this.panner.refDistance = p.refDistance;
    this.panner.rolloffFactor = p.rolloff;
    // onBoard is set by the quad's unit while you're riding it.
    this.path.update(dt, source, !!this.onBoard);
  }
}
