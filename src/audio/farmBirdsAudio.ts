// The farm's birds by day, made on the spot (nothing recorded, #124): a blackbird's low fluting phrase ending in a squeaky twitter, a robin's thin,
// wistful run of high notes, a wren's loud fast trill with a rattle in it, and a rook's harsh "kaah". Each is played from where the bird is
// through the wildlife's panner (`WildlifeAudio.out`), so it is placed and dulled with distance like the pheasant. world/farmBirds.js says
// who sings where and when. The barn's swallows twitter and the bats tick as they fly (#1246), the panner moved along each one's path. At
// night a tawny owl pair calls from two trees (Hollow Wood's hoot and "ke-wick", audio/woodsAudio.ts) and a vixen screams from a hedge (#1248).

import { owlHoot, owlKewick } from './woodsAudio.ts';
import type { WildlifeAudio } from './wildlifeAudio.ts';
import type { Random } from '../core/saveData.ts';

/** A whistled note on `osc` and its envelope `env`: from `f0` to `f1` Hz over `len` s at `t`, rising to `vol` and back. */
function whistle(osc: OscillatorNode, env: GainNode, t: number, len: number, f0: number, f1: number, vol: number): void {
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + len);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, len * 0.3));
  env.gain.setValueAtTime(vol, t + len * 0.7);
  env.gain.exponentialRampToValueAtTime(0.0001, t + len);
}

/** A sine voice into `dest` from `t` to `end`: { osc, env } to write notes on. */
function voice(ctx: BaseAudioContext, dest: AudioNode, t: number, end: number): { osc: OscillatorNode, env: GainNode } {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  osc.connect(env).connect(dest);
  osc.start(t);
  osc.stop(end + 0.05);
  return { osc, env };
}

/** A call or a song: written into `dest` from `t` at `volume`, about `len` s; returns when it ends. */
type Call = (ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, len: number | undefined, random: Random) => number;

/** A blackbird at `t`: four to seven low fluted notes that slide and warble, then a quick high twitter to end. About `len` s. */
export function blackbirdSong(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, len = 2.5, random: Random): number {
  const { osc, env } = voice(ctx, dest, t, t + len);
  let s = 0;
  const notes = 4 + Math.floor(random() * 4);
  const flute = len * 0.7;
  for (let i = 0; i < notes; i++) {
    const n = (flute / notes) * (0.55 + random() * 0.3);
    const f = 1500 + random() * 1100;
    whistle(osc, env, t + s, n, f, f * (0.8 + random() * 0.45), volume * (0.7 + random() * 0.3));
    s += (flute / notes);
  }
  for (; s < len - 0.06; s += 0.07) whistle(osc, env, t + s, 0.05, 4000 + random() * 2200, 3200 + random() * 1800, volume * 0.35);
  return t + len;
}

/** A robin at `t`: a thin, high, liquid run of short notes, leaping about between 2.5 and 7 kHz with short pauses, `len` s. */
export function robinSong(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, len = 2, random: Random): number {
  const { osc, env } = voice(ctx, dest, t, t + len);
  for (let s = 0; s < len - 0.08; ) {
    const n = 0.05 + random() * 0.12;
    const f = 2500 + random() * 4500;
    whistle(osc, env, t + s, n, f, Math.min(7000, f * (0.7 + random() * 0.6)), volume * (0.5 + random() * 0.5));
    s += n + (random() < 0.2 ? 0.12 : 0.015);
  }
  return t + len;
}

/** A wren at `t`: loud for its size, a fast run of high notes (about 14 a second) with a rattle of quicker ones in the middle, `len` s. */
export function wrenSong(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, len = 4, random: Random): number {
  const { osc, env } = voice(ctx, dest, t, t + len);
  const rattle = [len * (0.35 + random() * 0.15), len * (0.6 + random() * 0.1)];
  for (let s = 0; s < len - 0.05; ) {
    const fast = s > rattle[0] && s < rattle[1];
    const n = fast ? 0.025 : 0.055;
    const f = fast ? 4200 + random() * 600 : 4500 + random() * 2800;
    whistle(osc, env, t + s, n, f, f * (fast ? 0.85 : 0.75 + random() * 0.4), volume * (fast ? 0.8 : 1));
    s += n + (fast ? 0.008 : 0.016);
  }
  return t + len;
}

/** A rook's caw at `t`: a hoarse falling "kaah", a buzzing sawtooth through two throat formants with breath in it; `double` for a second one after. */
export function rookCaw(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, noise: AudioBuffer, double = false, random: Random): number {
  const one = (at: number, len: number, f: number): void => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, at);
    osc.frequency.linearRampToValueAtTime(f * 1.08, at + len * 0.25);
    osc.frequency.exponentialRampToValueAtTime(f * 0.78, at + len);
    const breath = ctx.createBufferSource();
    breath.buffer = noise;
    breath.loop = true;
    const breathGain = ctx.createGain();
    breathGain.gain.value = 0.35;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(volume, at + 0.03);
    env.gain.setValueAtTime(volume * 0.8, at + len * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, at + len);
    for (const [freq, q, g] of [[1150, 4, 1], [1900, 5, 0.6]]) {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = freq * (0.92 + random() * 0.16);
      band.Q.value = q;
      const share = ctx.createGain();
      share.gain.value = g;
      osc.connect(band);
      breath.connect(breathGain).connect(band);
      band.connect(share).connect(env);
    }
    env.connect(dest);
    osc.start(at);
    breath.start(at);
    osc.stop(at + len + 0.05);
    breath.stop(at + len + 0.05);
  };
  const f = 330 + random() * 120;
  const len = 0.32 + random() * 0.18;
  one(t, len, f);
  if (double) one(t + len + 0.12 + random() * 0.1, len * 0.85, f * 0.95);
  return t + len;
}

/** A swallow at `t`: quick "vit-vit" calls, runs of warbling twitter and now and then a dry rattle, with short breaths between, `len` s. */
export function swallowTwitter(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, len = 3, random: Random): number {
  const { osc, env } = voice(ctx, dest, t, t + len);
  for (let s = 0.02; s < len - 0.1; ) {
    const kind = random();
    if (kind < 0.55) {
      // Two to four "vit" calls, each a quick upward flick.
      const n = 2 + Math.floor(random() * 3);
      for (let i = 0; i < n && s < len - 0.08; i++) {
        const f = 3200 + random() * 900;
        whistle(osc, env, t + s, 0.045, f, f * (1.35 + random() * 0.25), volume * (0.7 + random() * 0.3));
        s += 0.045 + 0.06 + random() * 0.03;
      }
    } else if (kind < 0.9) {
      // A warbling run of short notes leaping about.
      const n = 6 + Math.floor(random() * 8);
      for (let i = 0; i < n && s < len - 0.06; i++) {
        const nl = 0.03 + random() * 0.025;
        const f = 2800 + random() * 3600;
        whistle(osc, env, t + s, nl, f, Math.min(7000, f * (0.75 + random() * 0.5)), volume * (0.5 + random() * 0.4));
        s += nl + 0.012;
      }
    } else {
      // The dry rattle, a burr of very short notes on one pitch.
      const f = 3800 + random() * 500;
      for (let i = 0; i < 10 && s < len - 0.04; i++) {
        whistle(osc, env, t + s, 0.014, f, f * 0.9, volume * 0.55);
        s += 0.024;
      }
    }
    s += 0.08 + random() * 0.3;
  }
  return t + len;
}

/** A bat at `t`: faint, high, dry ticks a dozen a second or so as it hunts, and the odd thin squeak dropping in pitch, `len` s. */
export function batFlit(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, len = 4, random: Random): number {
  const { osc, env } = voice(ctx, dest, t, t + len);
  for (let s = 0.02; s < len - 0.06; ) {
    if (random() < 0.12) {
      const nl = 0.03 + random() * 0.03;
      const f = 7500 + random() * 1500;
      whistle(osc, env, t + s, nl, f, f * 0.72, volume * 0.8);
      s += nl + 0.05;
    } else {
      const f = 8000 + random() * 1800;
      whistle(osc, env, t + s, 0.006, f, f * 0.8, volume * (0.4 + random() * 0.4));
      s += 0.05 + random() * 0.08;
    }
  }
  return t + len;
}

/**
 * A vixen's scream at `t`, `len` s: a sudden, hoarse, high "waaagh", leaping up in pitch, held and falling away, with a rasp through it. Two
 * buzzing sawtooths a little apart (the roughness), shaken at 50 to 70 Hz (the rasp) with breath, through the throat's three formants.
 */
export function foxScream(ctx: BaseAudioContext, dest: AudioNode, t: number, volume: number, noise: AudioBuffer, len = 0.9, random: Random): number {
  const f = 520 + random() * 160;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(volume, t + 0.04); // sudden
  env.gain.setValueAtTime(volume, t + len * 0.55);
  env.gain.exponentialRampToValueAtTime(volume * 0.5, t + len * 0.8);
  env.gain.exponentialRampToValueAtTime(0.0001, t + len);
  const rasp = ctx.createGain();
  rasp.gain.value = 0.6;
  const shake = ctx.createOscillator();
  shake.frequency.value = 50 + random() * 20;
  const shakeDepth = ctx.createGain();
  shakeDepth.gain.value = 0.4;
  shake.connect(shakeDepth).connect(rasp.gain);
  const oscs: AudioScheduledSourceNode[] = [shake];
  for (const detune of [0, 1.035]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const g = detune ? f * detune : f;
    osc.frequency.setValueAtTime(g * 0.7, t);
    osc.frequency.exponentialRampToValueAtTime(g * 1.25, t + 0.08); // the leap up
    osc.frequency.linearRampToValueAtTime(g * 1.15, t + len * 0.6);
    osc.frequency.exponentialRampToValueAtTime(g * 0.75, t + len); // and falling away
    osc.connect(rasp);
    oscs.push(osc);
  }
  const breath = ctx.createBufferSource();
  breath.buffer = noise;
  breath.loop = true;
  const breathGain = ctx.createGain();
  breathGain.gain.value = 0.5;
  breath.connect(breathGain).connect(rasp);
  oscs.push(breath);
  for (const [freq, q, g] of [[1100, 3, 1], [2300, 4, 0.7], [3500, 5, 0.35]]) {
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = freq * (0.92 + random() * 0.16);
    band.Q.value = q;
    const share = ctx.createGain();
    share.gain.value = g;
    rasp.connect(band).connect(share).connect(env);
  }
  env.connect(dest);
  for (const o of oscs) {
    o.start(t);
    o.stop(t + len + 0.05);
  }
  return t + len;
}

/** A point on a flyer's path: `t` s after it starts, and where, `y` above the ground. */
interface PathPoint { t: number; x: number; y: number; z: number }

/** Moves `panner` along `path` ({ t, x, y, z }, y above `ground`) from `t0`, so the sound flies the way the bird does. */
function follow(panner: PannerNode | null | undefined, path: readonly PathPoint[], ground: number, t0: number): void {
  if (!panner?.positionX) return;
  const axes: [AudioParam, 'x' | 'y' | 'z', number][] = [[panner.positionX, 'x', 0], [panner.positionY, 'y', ground], [panner.positionZ, 'z', 0]];
  for (const [param, k, add] of axes) {
    param.setValueAtTime(path[0][k] + add, t0);
    for (let i = 1; i < path.length; i++) param.linearRampToValueAtTime(path[i][k] + add, t0 + path[i].t);
  }
}

/** The farm birds' tuning (world/farmBirds.js), read live. */
interface FarmBirdsParams { volume: number; owlVolume?: number; foxVolume?: number; swallowVolume?: number; batVolume?: number }

const FLYERS: Record<string, [Call, number, 'swallowVolume' | 'batVolume'] | undefined> = { swallow: [swallowTwitter, 0.45, 'swallowVolume'], bat: [batFlit, 0.16, 'batVolume'] };

const SONGS: Record<string, [Call, number] | undefined> = { blackbird: [blackbirdSong, 0.55], robin: [robinSong, 0.4], wren: [wrenSong, 0.6] };

/** One event from `FarmBirds.update` or `BarnBirds.update` (world/farmBirds.js). */
export type BirdEvent =
  | { kind: 'song', species: string, x: number, z: number, len?: number }
  | { kind: 'flock', height: number, caws: { x: number, z: number, at: number, double?: boolean }[] }
  | { kind: 'owls', hoot: { x: number, z: number }, answer: { x: number, z: number, at: number } }
  | { kind: 'fox', x: number, z: number, screams: { at: number, len?: number }[] }
  | { kind: 'swallow' | 'bat', path?: PathPoint[], len?: number };

export class FarmBirdsAudio {
  declare wildlife: WildlifeAudio;
  declare p: FarmBirdsParams;

  /** `wildlife` is the game's WildlifeAudio, whose panner and noise these share; `params` the farm birds' (read live for `volume`). */
  constructor(wildlife: WildlifeAudio, params: FarmBirdsParams) {
    this.wildlife = wildlife;
    this.p = params;
  }

  /** Plays one event from `FarmBirds.update` or `BarnBirds.update`: a song 2.5 m up in its hedge, a rook flock at its own height, a swallow or a bat along its path, an owl pair up in their trees, a vixen low in her hedge. */
  play(e: BirdEvent, groundAt: (x: number, z: number) => number): void {
    const vol = this.p.volume;
    if (vol <= 0) return;
    if (e.kind === 'song') {
      const [song, gain] = SONGS[e.species] ?? [];
      if (!song || gain === undefined) return;
      const o = this.wildlife.out(e.x, groundAt(e.x, e.z) + 2.5, e.z, gain * vol);
      if (o) song(o.ctx, o.node, o.ctx.currentTime + 0.02, 1, e.len, this.wildlife.random);
    } else if (e.kind === 'flock') {
      for (const c of e.caws) {
        const o = this.wildlife.out(c.x, groundAt(c.x, c.z) + e.height, c.z, 0.7 * vol);
        if (o) rookCaw(o.ctx, o.node, o.ctx.currentTime + c.at, 1, this.wildlife.noiseBuffer(o.ctx), c.double, this.wildlife.random);
      }
    } else if (e.kind === 'owls') {
      const own = this.p.owlVolume ?? 1;
      if (own <= 0) return;
      // Up in their trees, a little lower than the canopy's top.
      const he = this.wildlife.out(e.hoot.x, groundAt(e.hoot.x, e.hoot.z) + 7, e.hoot.z, 0.8 * vol * own);
      if (he) owlHoot(he.ctx, he.node, he.ctx.currentTime + 0.02, 1);
      const she = this.wildlife.out(e.answer.x, groundAt(e.answer.x, e.answer.z) + 7, e.answer.z, 0.6 * vol * own);
      if (she) owlKewick(she.ctx, she.node, she.ctx.currentTime + 0.02 + e.answer.at, 1);
    } else if (e.kind === 'fox') {
      const own = this.p.foxVolume ?? 1;
      if (own <= 0) return;
      const o = this.wildlife.out(e.x, groundAt(e.x, e.z) + 0.4, e.z, 1.1 * vol * own);
      if (!o) return;
      const t0 = o.ctx.currentTime + 0.02;
      for (const s of e.screams) foxScream(o.ctx, o.node, t0 + s.at, 1, this.wildlife.noiseBuffer(o.ctx), s.len, this.wildlife.random);
    } else {
      const flyer = FLYERS[e.kind];
      if (!flyer || !e.path?.length) return;
      const [call, gain, volumeKey] = flyer;
      const own = this.p[volumeKey] ?? 1;
      if (own <= 0) return;
      const ground = groundAt(e.path[0].x, e.path[0].z);
      const o = this.wildlife.out(e.path[0].x, ground + e.path[0].y, e.path[0].z, gain * vol * own);
      if (!o) return;
      const t0 = o.ctx.currentTime + 0.02;
      follow(o.panner, e.path, ground, t0);
      call(o.ctx, o.node, t0, 1, e.len, this.wildlife.random);
    }
  }
}
