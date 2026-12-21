// Snow chains (#142): the clank of steel links slapping tarmac or hard ground as a chained wheel turns, and the lighter clink of a chain
// being handled while it is fitted. Each made once and played where it happens through one panner. Same shape as conkerAudio.ts.

import { built, liveContext, type SoundHub, type Where } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

/** How a bit of steel rings: its length, its partials ([Hz, decay, level]), the strike's noise and a seed. */
interface Steel { seconds: number; partials: number[][]; noise: { bright: number, decay: number, level: number }; seed?: number }

/** A sum of a few inharmonic steel partials, each dying at its own rate, with a tick of noise on the front. Deterministic. */
function steelSamples(rate: number, { seconds, partials, noise, seed = 777 }: Steel): Float32Array<ArrayBuffer> {
  const n = Math.round(rate * seconds);
  const out = new Float32Array(n);
  let s = seed;
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    s = (s * 1664525 + 1013904223) >>> 0;
    const white = s / 2147483648 - 1;
    lp += (white - lp) * noise.bright;
    let v = (white - lp) * Math.exp(-t * noise.decay) * noise.level; // the bright part of the noise: the strike
    for (const [hz, decay, level] of partials) v += Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * decay) * level;
    out[i] = v;
  }
  return out;
}

/** One clank: a heavy link hitting the road, dull and short, a few links rattling after it. */
export function clankSamples(rate: number): Float32Array<ArrayBuffer> {
  return steelSamples(rate, {
    seconds: 0.14,
    partials: [[620, 60, 0.32], [1530, 85, 0.22], [2710, 120, 0.14], [3890, 150, 0.08]],
    noise: { bright: 0.35, decay: 70, level: 0.55 },
  });
}

/** One clink: links knocked together in the hand, higher and ringing a little longer. */
export function clinkSamples(rate: number): Float32Array<ArrayBuffer> {
  return steelSamples(rate, {
    seconds: 0.22,
    partials: [[2100, 30, 0.24], [3350, 38, 0.18], [5200, 55, 0.1]],
    noise: { bright: 0.6, decay: 160, level: 0.3 },
    seed: 4321,
  });
}

const MAKERS: [string, (rate: number) => Float32Array<ArrayBuffer>][] = [['clank', clankSamples], ['clink', clinkSamples]];

export class ChainAudio {
  declare hub: SoundHub | null | undefined;
  declare random: Random;
  declare volume: number;
  declare panner: PannerNode | null;
  declare buffers: Record<string, AudioBuffer>;

  constructor(hub: SoundHub | null | undefined, random: Random, volume = 0.5) {
    this.hub = hub;
    this.random = random;
    this.volume = volume;
    this.panner = null;
  }

  attach(): boolean {
    const hub = this.hub;
    if (this.panner || !hub?.ready) return !!this.panner;
    const ctx = liveContext(hub);
    this.panner = ctx.createPanner();
    this.panner.panningModel = 'HRTF';
    this.panner.distanceModel = 'inverse';
    this.panner.refDistance = 4;
    this.panner.maxDistance = 200;
    this.panner.connect(hub.master);
    this.buffers = {};
    for (const [kind, make] of MAKERS) {
      const samples = make(ctx.sampleRate);
      this.buffers[kind] = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      this.buffers[kind].copyToChannel(samples, 0);
    }
    return true;
  }

  /** One `kind` ('clank' or 'clink') at `at` ({ x, y, z }), `strength` 0 to 1. */
  play(kind: string, at: Where, strength = 0.6): boolean {
    if (!this.attach()) return false;
    const ctx = liveContext(built(this.hub, 'the chains\' sound hub'));
    const panner = built(this.panner, 'the chains\' panner');
    if (panner.positionX) {
      panner.positionX.value = at.x;
      panner.positionY.value = at.y;
      panner.positionZ.value = at.z;
    } else panner.setPosition(at.x, at.y, at.z);
    const src = ctx.createBufferSource();
    src.buffer = this.buffers[kind];
    src.playbackRate.value = 0.85 + this.random() * 0.3;
    const gain = ctx.createGain();
    gain.gain.value = this.volume * (0.25 + 0.75 * strength);
    src.connect(gain).connect(panner);
    src.start();
    return true;
  }
}
