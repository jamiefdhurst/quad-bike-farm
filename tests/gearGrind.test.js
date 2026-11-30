import { describe, it, expect } from 'vitest';
import { grindSound } from '../src/audio/rideAudio.js';
import { createRandom } from '../src/core/random.js';
import { DEFAULT_SOUND_PARAMS, SOUND_PARAM_RANGES } from '../src/audio/audioParams.js';

// The sound a crunched gear or range makes (#918): only the samples are checked, nothing is played.
describe('the gear grind', () => {
  const sr = 44100;
  const take = () => {
    const d = new Float32Array(Math.floor(0.36 * sr));
    grindSound(d, sr, createRandom(7));
    return d;
  };
  const rms = (d, a, b) => Math.sqrt(d.subarray(a, b).reduce((s, v) => s + v * v, 0) / (b - a));

  it('is a burst that is loud at once and has all but gone by the end', () => {
    const d = take();
    expect(d.every(Number.isFinite)).toBe(true);
    const start = rms(d, 0, sr * 0.05);
    expect(start).toBeGreaterThan(0.05);
    expect(rms(d, d.length - sr * 0.05, d.length)).toBeLessThan(start * 0.2);
  });

  it('does not clip', () => {
    expect(Math.max(...take().map(Math.abs))).toBeLessThan(1.1); // about 1.02 at worst, before grindVolume scales it
  });

  it('has its own volume to tune', () => {
    expect(DEFAULT_SOUND_PARAMS.grindVolume).toBeGreaterThan(0);
    expect(SOUND_PARAM_RANGES.grindVolume).toHaveLength(3);
  });
});
