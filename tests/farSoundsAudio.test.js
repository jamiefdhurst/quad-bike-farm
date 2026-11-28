import { describe, it, expect } from 'vitest';
import { farTractorLevel } from '../src/audio/farSoundsAudio.js';

// The far tractor's loudness and dulling by distance (#1247). Nothing here makes a sound.
describe('the far tractor by distance', () => {
  it('is quieter and duller the further off it is', () => {
    const near = farTractorLevel(300);
    const far = farTractorLevel(1200);
    expect(farTractorLevel(400).gain).toBe(1);
    expect(far.gain).toBeLessThan(near.gain);
    expect(far.cutoff).toBeLessThan(near.cutoff);
    expect(farTractorLevel(5000).cutoff).toBeGreaterThanOrEqual(220);
  });
});
