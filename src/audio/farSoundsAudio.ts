// Far off (#1247), made on the spot (nothing recorded): someone else's tractor working a field beyond the farm's edge, a low diesel drone that
// rises and falls through each headland turn, and an aeroplane high up, a slow broad roar crossing the sky. Both are hundreds of metres to
// kilometres away, past where the wildlife's panner gives up, so each has its own: a panner for the direction only (it never fades them), with
// the loudness and the dulling set here by distance. world/farmBirds.js says when and where.

import { tractorCurve, planeLoud, type TractorLeg } from '../world/farmBirds.ts';
import { liveContext, type SoundHub, type Where } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

const FAR = 1e5; // a panner reference distance no sound here reaches, so the panner only places it
const STEP = 0.5; // seconds between the points a curve is written in
const TRACTOR_GAIN = 0.06; // at 400 m, before `tractorVolume`: under the Moor's wind at 570 m, where it was the loudest thing there (#1431)
const PLANE_GAIN = 0.22; // at its loudest, before `planeVolume`
const RPM_HZ = 62; // the far tractor's firing note at working revs (four cylinders at about 1850 rpm)

/** The far tractor's spell, as `FarSounds.update` starts it: where, how long, and its runs and turns (read by `tractorCurve`). */
interface TractorSpell { kind: 'tractor'; x: number; z: number; len: number; legs: TractorLeg[] }
/** An aeroplane's line across the sky. */
interface PlaneLine { kind: 'plane'; from: { x: number, z: number }; to: { x: number, z: number }; height: number; len: number }
/** One event from `FarSounds.update`. */
export type FarEvent = TractorSpell | PlaneLine | { kind: 'stop', what: string };

/** The drone playing now. */
interface FarTractor { out: GainNode; filter: BiquadFilterNode; x: number; z: number; end: number; sources: AudioScheduledSourceNode[] }

/** How loud and how dull a far tractor `d` metres off is: { gain (1 at 400 m), cutoff Hz }. */
export function farTractorLevel(d: number): { gain: number, cutoff: number } {
  const m = Math.max(100, d);
  return { gain: 400 / m, cutoff: Math.max(220, 620 - m * 0.4) };
}

export class FarSoundsAudio {
  declare hub: SoundHub;
  declare random: Random;
  declare p: { tractorVolume: number, planeVolume: number };
  declare noise: AudioBuffer | null;
  declare tractor: FarTractor | null;

  /** `hub` the game's AudioHub; `params` the far sounds' (read live). */
  constructor(hub: SoundHub, random: Random, params: { tractorVolume: number, planeVolume: number }) {
    this.hub = hub;
    this.random = random;
    this.p = params;
    this.noise = null;
    this.tractor = null; // the drone playing now: { gain, filter, x, z, end, stop }
  }

  /** Brown-ish noise, eight seconds looped: the roar and the rumble are both made of it. */
  noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
    if (!this.noise) {
      const len = Math.floor(ctx.sampleRate * 8);
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = last * 0.97 + (this.random() * 2 - 1) * 0.03;
        d[i] = last * 6;
      }
    }
    return this.noise;
  }

  /** A panner at (x, y, z) that only places a sound, into the master. */
  panner(ctx: BaseAudioContext, x: number, y: number, z: number): PannerNode {
    const pan = ctx.createPanner();
    pan.panningModel = 'equalpower';
    pan.distanceModel = 'inverse';
    pan.refDistance = FAR;
    pan.maxDistance = FAR;
    if (pan.positionX) {
      pan.positionX.value = x;
      pan.positionY.value = y;
      pan.positionZ.value = z;
    } else pan.setPosition(x, y, z);
    pan.connect(this.hub.master);
    return pan;
  }

  listener(): Where {
    return this.hub.listenerPosition ?? { x: 0, y: 0, z: 0 };
  }

  /** Plays one event from `FarSounds.update`. `groundAt` gives the ground's height at (x, z). */
  play(e: FarEvent, groundAt: (x: number, z: number) => number = () => 0): void {
    const hub = this.hub;
    if (!hub.ready || hub.paused) return;
    if (e.kind === 'tractor') this.playTractor(e, groundAt);
    else if (e.kind === 'plane') this.playPlane(e);
    else if (e.kind === 'stop' && e.what === 'tractor') this.stopTractor();
  }

  /** The far tractor's drone for its spell: a sawtooth on its firing note and a half-note thump, with rumble, low-passed by distance. */
  playTractor(e: TractorSpell, groundAt: (x: number, z: number) => number): void {
    this.stopTractor();
    const vol = this.p.tractorVolume;
    if (vol <= 0) return;
    const ctx = liveContext(this.hub);
    const t0 = ctx.currentTime + 0.05;
    const end = t0 + e.len;
    const l = this.listener();
    const { gain: at, cutoff } = farTractorLevel(Math.hypot(e.x - l.x, e.z - l.z));
    const out = ctx.createGain(); // the distance and the volume, set again as you move (`update`)
    out.gain.value = TRACTOR_GAIN * vol * at;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const env = ctx.createGain(); // the spell's curve: the runs and the turns
    env.gain.setValueAtTime(0.0001, t0);
    const fire = ctx.createOscillator();
    fire.type = 'sawtooth';
    const thump = ctx.createOscillator();
    thump.type = 'triangle';
    const thumpGain = ctx.createGain();
    thumpGain.gain.value = 0.6;
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.noiseBuffer(ctx);
    rumble.loop = true;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.5;
    fire.frequency.setValueAtTime(RPM_HZ, t0);
    thump.frequency.setValueAtTime(RPM_HZ / 2, t0);
    for (let t = 0; t <= e.len; t += STEP) {
      const c = tractorCurve(e, t);
      const f = RPM_HZ * Math.max(0.5, c.revs);
      fire.frequency.linearRampToValueAtTime(f, t0 + t);
      thump.frequency.linearRampToValueAtTime(f / 2, t0 + t);
      env.gain.linearRampToValueAtTime(Math.max(0.0001, c.loud), t0 + t);
    }
    fire.connect(env);
    thump.connect(thumpGain).connect(env);
    rumble.connect(rumbleGain).connect(env);
    env.connect(filter).connect(out).connect(this.panner(ctx, e.x, groundAt(e.x, e.z) + 2, e.z));
    for (const s of [fire, thump, rumble]) {
      s.start(t0);
      s.stop(end + 0.1);
    }
    this.tractor = { out, filter, x: e.x, z: e.z, end, sources: [fire, thump, rumble] };
  }

  /** Fades the far tractor out over a few seconds: its hours are over, or the rain has come. */
  stopTractor(): void {
    const tr = this.tractor;
    if (!tr) return;
    this.tractor = null;
    const ctx = liveContext(this.hub);
    const t = ctx.currentTime;
    if (t >= tr.end) return;
    tr.out.gain.cancelScheduledValues(t);
    tr.out.gain.setValueAtTime(tr.out.gain.value, t);
    tr.out.gain.linearRampToValueAtTime(0.0001, t + 4);
    for (const s of tr.sources) s.stop(t + 4.1);
  }

  /** An aeroplane: low-passed rumble with a broad roar band, its panner moved along the line it flies, swelling to the middle and away. */
  playPlane(e: PlaneLine): void {
    const vol = this.p.planeVolume;
    if (vol <= 0) return;
    const ctx = liveContext(this.hub);
    const t0 = ctx.currentTime + 0.05;
    const roar = ctx.createBufferSource();
    roar.buffer = this.noiseBuffer(ctx);
    roar.loop = true;
    roar.playbackRate.value = 0.8 + this.random() * 0.3;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.Q.value = 0.5;
    const band = ctx.createBiquadFilter();
    band.type = 'peaking';
    band.frequency.value = 420;
    band.Q.value = 0.8;
    band.gain.value = 6;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    const pan = this.panner(ctx, e.from.x, e.height, e.from.z);
    low.frequency.setValueAtTime(500, t0);
    if (pan.positionX) {
      pan.positionX.setValueAtTime(e.from.x, t0);
      pan.positionZ.setValueAtTime(e.from.z, t0);
    }
    for (let t = 0; t <= e.len; t += STEP) {
      const k = t / e.len;
      env.gain.linearRampToValueAtTime(Math.max(0.0001, PLANE_GAIN * vol * planeLoud(k)), t0 + t);
      low.frequency.linearRampToValueAtTime(500 + 700 * planeLoud(k), t0 + t); // brighter overhead, the far ends dulled by the air
      if (pan.positionX) {
        pan.positionX.linearRampToValueAtTime(e.from.x + (e.to.x - e.from.x) * k, t0 + t);
        pan.positionZ.linearRampToValueAtTime(e.from.z + (e.to.z - e.from.z) * k, t0 + t);
      }
    }
    roar.connect(low).connect(band).connect(env).connect(pan);
    roar.start(t0);
    roar.stop(t0 + e.len + 0.1);
  }

  /** Every frame: the far tractor's loudness and dulling follow you as you move about the farm. */
  update(): void {
    const tr = this.tractor;
    if (!tr) return;
    const ctx = liveContext(this.hub);
    if (ctx.currentTime >= tr.end) {
      this.tractor = null;
      return;
    }
    const l = this.listener();
    const { gain, cutoff } = farTractorLevel(Math.hypot(tr.x - l.x, tr.z - l.z));
    tr.out.gain.setTargetAtTime(TRACTOR_GAIN * this.p.tractorVolume * gain, ctx.currentTime, 0.5);
    tr.filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.5);
  }
}
