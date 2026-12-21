// The flock's bleats: one recording (public/audio/sheep-baa.flac, CC0), loaded the first time a sheep is near enough to be heard, and
// played from the sheep through the sound kit's caller (soundKit.ts, #1896), each at her own pitch, a little duller the further off she is.

import { liveContext, type SoundHub } from './soundHub.ts';
import { WorldCaller, type CallerParams } from './soundKit.ts';
import type { Random } from '../core/saveData.ts';

interface SheepSoundParams extends CallerParams { volume: number; loudVolume: number }

export class SheepAudio {
  declare hub: SoundHub;
  declare random: Random;
  declare p: SheepSoundParams;
  declare buffer: AudioBuffer | null | false;
  declare loading: Promise<void> | null;
  declare caller: WorldCaller;

  constructor(hub: SoundHub, random: Random, params: Partial<SheepSoundParams> = {}) {
    this.hub = hub;
    this.random = random;
    // Heard within 130 m (beyond it a bleat isn't worth starting), the top taken off by 55 Hz a metre down to 1800 Hz.
    this.p = { volume: 0.55, loudVolume: 0.9, refDistance: 5, within: 130, dullPerMetre: 55, dullest: 1800, ...params };
    this.caller = new WorldCaller(hub, this.p);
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
    if (this.buffer === false) return;
    const d = this.caller.heard(x, y, z);
    if (d === null) return;
    if (!this.buffer) {
      this.loading ??= this.load();
      return;
    }
    const { ctx, node, panner } = this.caller.out(x, y, z, d, (loud ? this.p.loudVolume : this.p.volume) * (0.85 + this.random() * 0.3));
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = pitch * (loud ? 1.08 : 1);
    src.connect(node);
    src.onended = () => panner.disconnect();
    src.start();
  }

}
