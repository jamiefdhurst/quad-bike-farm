// The yard animals' sounds, made on the spot (nothing recorded): a hen's cluck is two or three short falling notes, a scatter a burst of
// high ragged squawks with a clatter of noise for the wings, a hungry pig's squeal a long rising and falling shriek with a wobble in it,
// and the pig's own voice (#1398): a content grunt a low, nasal, creaking "hrunk" or two, a snort a hard blast of breath down her nose, and
// a snuffle a run of quick wet sniffs as she roots. All played from where they happen; the pig's variety comes from her own stream.

import { WildlifeAudio, type WildOut } from './wildlifeAudio.ts';
import { noiseBuffer } from './soundKit.ts';
import type { SoundHub } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

/** Where an animal is on the ground. */
interface Ground { x: number; z: number }

export class AnimalAudio extends WildlifeAudio {
  declare pigRandom: Random;
  declare pigNoise: AudioBuffer | null;

  /** `random` for the hens and the squeal, `pigRandom` for the pig's grunts, snorts and snuffles (#1398). */
  constructor(hub: SoundHub, random: Random, pigRandom: Random, params: { volume?: number, refDistance?: number } = {}) {
    super(hub, random, { volume: 0.55, refDistance: 4, ...params });
    this.pigRandom = pigRandom;
    this.pigNoise = null;
  }

  /**
   * One sound of the pig's throat: a buzz at `f0` falling to `f1` Hz over `len` s, chopped by a creak (`creak` pulses a second, the vocal
   * fry that makes a grunt a pig's and not a hum), through her nose's two resonances, starting `at` s from now.
   */
  throat(o: WildOut, at: number, len: number, f0: number, f1: number, creak: number, vol: number): void {
    const { ctx, node } = o;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + len);
    const pulse = ctx.createOscillator(); // the creak: the level dips to nothing creak times a second
    pulse.type = 'square';
    pulse.frequency.setValueAtTime(creak, t);
    pulse.frequency.linearRampToValueAtTime(creak * 0.8, t + len);
    const chop = ctx.createGain();
    chop.gain.value = 0.5;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    pulse.connect(depth).connect(chop.gain);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.025);
    g.gain.setValueAtTime(vol, t + len * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    for (const [f, q, level] of [[420, 3, 1], [1150, 4, 0.45]] as const) { // the nose's two resonances, the low one the louder
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = f * (0.92 + this.pigRandom() * 0.16);
      band.Q.value = q;
      const lv = ctx.createGain();
      lv.gain.value = level * 2.4;
      osc.connect(chop).connect(band).connect(lv).connect(g);
    }
    g.connect(node);
    osc.start(t);
    pulse.start(t);
    osc.stop(t + len + 0.05);
    pulse.stop(t + len + 0.05);
  }

  /** A burst of breath: noise through a band-pass at `f` Hz, up in `rise` s and gone by `len`, starting `at` s from now. */
  breath(o: WildOut, at: number, len: number, f: number, q: number, rise: number, vol: number): void {
    const { ctx, node } = o;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    this.pigNoise ??= noiseBuffer(ctx, this.pigRandom, 1); // her own second of noise, so her breath draws nothing from the hens'
    src.buffer = this.pigNoise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(f, t);
    band.frequency.exponentialRampToValueAtTime(f * 0.7, t + len);
    band.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(band).connect(g).connect(node);
    src.start(t, this.pigRandom() * 0.5);
    src.stop(t + len + 0.02);
  }

  /** A hen's cluck: a few short notes, falling a little. */
  cluck({ x, z }: Ground, y = 0.3): void {
    const o = this.out(x, y, z, 0.5);
    if (!o) return;
    const n = 2 + Math.floor(this.random() * 2);
    const pitch = 520 + this.random() * 120;
    for (let i = 0; i < n; i++) this.note(o, i * 0.11, 0.08, pitch * (1.1 - i * 0.07), pitch * (0.8 - i * 0.05), 0.7);
  }

  /** A scatter: ragged squawks and the clatter of wings. */
  squawk({ x, z }: Ground, y = 0.4): void {
    const o = this.out(x, y, z, 0.9);
    if (!o) return;
    const { ctx, node } = o;
    for (let i = 0; i < 4; i++) this.note(o, i * 0.13 + this.random() * 0.04, 0.16, 700 + this.random() * 300, 450 + this.random() * 150, 0.8);
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    src.connect(bp).connect(g).connect(node);
    src.start(t);
    src.stop(t + 0.75);
  }

  /** The hungry pig's squeal: up, a wobble, and down. */
  squeal({ x, z }: Ground, y = 0.6): void {
    const o = this.out(x, y, z, 1);
    if (!o) return;
    const { ctx, node } = o;
    const t = ctx.currentTime;
    const len = 0.75 + this.random() * 0.25;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(700, t);
    osc.frequency.linearRampToValueAtTime(1500, t + len * 0.35);
    osc.frequency.linearRampToValueAtTime(950, t + len);
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 22;
    const depth = ctx.createGain();
    depth.gain.value = 70;
    wobble.connect(depth).connect(osc.frequency);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1800;
    band.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.06);
    g.gain.setValueAtTime(0.7, t + len - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(band).connect(g).connect(node);
    osc.start(t);
    wobble.start(t);
    osc.stop(t + len + 0.05);
    wobble.stop(t + len + 0.05);
  }

  /** A content grunt: one to three low creaking "hrunk"s, each a little lower, the first the longest. */
  grunt({ x, z }: Ground, y = 0.5): void {
    const o = this.out(x, y, z, 1);
    if (!o) return;
    const r = this.pigRandom;
    const n = 1 + Math.floor(r() * 3);
    const pitch = 105 + r() * 35;
    let at = 0;
    for (let i = 0; i < n; i++) {
      const len = (i === 0 ? 0.26 : 0.17) + r() * 0.08;
      this.throat(o, at, len, pitch * (1.18 - i * 0.06), pitch * (0.86 - i * 0.05), 26 + r() * 10, 0.85);
      this.breath(o, at, len, 700, 1.2, 0.02, 0.18); // the breath through her nose under it
      at += len + 0.07 + r() * 0.1;
    }
  }

  /** A snort: a hard blast of breath down her nose with a rumble in it, now and then two. */
  snort({ x, z }: Ground, y = 0.35): void {
    const o = this.out(x, y, z, 0.8);
    if (!o) return;
    const r = this.pigRandom;
    const n = r() < 0.3 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const at = i * (0.22 + r() * 0.08);
      this.breath(o, at, 0.16 + r() * 0.06, 650 + r() * 250, 0.9, 0.008, 0.9);
      this.throat(o, at, 0.12, 80 + r() * 20, 65, 34, 0.35);
    }
  }

  /** A snuffle: a run of quick, wet sniffs with her nose in the ground, each at its own pitch. */
  snuffle({ x, z }: Ground, y = 0.15): void {
    const o = this.out(x, y, z, 0.55);
    if (!o) return;
    const r = this.pigRandom;
    const n = 3 + Math.floor(r() * 4);
    let at = 0;
    for (let i = 0; i < n; i++) {
      this.breath(o, at, 0.05 + r() * 0.04, 1300 + r() * 900, 1.6, 0.006, 0.55 + r() * 0.3);
      at += 0.08 + r() * 0.06;
    }
  }
}
