// The flock's bleats: one recording (public/audio/sheep-baa.flac, CC0), loaded the first time a sheep is near enough to be heard, and
// played from the sheep through a panner, each at her own pitch, a little duller the further off she is.

import { liveContext, type SoundHub } from './soundHub.ts';
import type { Random } from '../core/saveData.ts';

const HEARD_WITHIN = 130; // m beyond which a bleat isn't worth starting

interface SheepSoundParams { volume: number; loudVolume: number; refDistance: number }

export class SheepAudio {
  declare hub: SoundHub;
  declare random: Random;
  declare p: SheepSoundParams;
  declare buffer: AudioBuffer | null | false;
  declare loading: Promise<void> | null;

  constructor(hub: SoundHub, random: Random, params: Partial<SheepSoundParams> = {}) {
    this.hub = hub;
    this.random = random;
    this.p = { volume: 0.55, loudVolume: 0.9, refDistance: 5, ...params };
    this.buffer = null;
    this.loading = null;
  }

  async load(): Promise<void> {
    const base = import.meta.env?.BASE_URL ?? '/';
    try {
      this.buffer = await liveContext(this.hub).decodeAudioData(await (await fetch(`${base}audio/sheep-baa.flac`)).arrayBuffer());
    } catch (err) {
      console.warn('Sheep sound unavailable', err);
      this.buffer = false;
    }
  }

  /** One bleat from (x, y, z): `pitch` is the sheep's playback rate, `loud` when she is frightened. */
  bleat({ x, y, z, pitch = 1, loud = false }: { x: number, y: number, z: number, pitch?: number, loud?: boolean }): void {
    const hub = this.hub;
    if (!hub.ready || hub.paused || this.buffer === false) return;
    const l = hub.listenerPosition;
    const d = l ? Math.hypot(l.x - x, l.y - y, l.z - z) : 0;
    if (d > HEARD_WITHIN) return;
    if (!this.buffer) {
      this.loading ??= this.load();
      return;
    }
    const ctx = liveContext(hub);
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
    // Air takes the top off a distant call.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.max(1800, 9000 - d * 55);
    const gain = ctx.createGain();
    gain.gain.value = (loud ? this.p.loudVolume : this.p.volume) * (0.85 + this.random() * 0.3);
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = pitch * (loud ? 1.08 : 1);
    src.connect(filter).connect(gain).connect(panner).connect(hub.master);
    src.onended = () => panner.disconnect();
    src.start();
  }
}
