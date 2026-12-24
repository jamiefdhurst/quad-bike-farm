import { describe, it, expect } from 'vitest';
import { AudioHub } from '../src/audio/engineAudio.ts';
import { chances } from '../src/core/random.ts';
import { windHeard } from '../src/world/moorBed.ts';
import { DEFAULT_SOUND_PARAMS } from '../src/audio/audioParams.ts';

// The ambient wind on the Moor and off it (#1431): its lowpass's cutoff and its gain over ten minutes of gusts, read from AudioHub.update with a
// stand-in context. Nothing here makes a sound.
const param = () => ({ values: [], setValueAtTime(v) { this.values.push(v); }, setTargetAtTime(v) { this.values.push(v); } });
const listener = () => ({
  position: { x: 0, y: 0, z: 0, clone() { return { ...this }; } },
  up: { clone: () => ({ applyQuaternion: () => ({ x: 0, y: 1, z: 0 }) }) },
  quaternion: {},
  getWorldDirection: (v) => Object.assign(v, { x: 0, y: 0, z: -1 }),
});

/** Ten minutes of the wind's gusts heard with the Moor at `level` (0 off it) and its extra wind `extra` (`moorBed`'s `wind`). */
function tenMinutes(level, extra) {
  const hub = new AudioHub(chances(1, 'test'));
  Object.assign(hub, {
    ready: true,
    ctx: { state: 'running', currentTime: 0, listener: { setPosition() {}, setOrientation() {} } },
    master: { gain: param() },
    windGain: { gain: param() },
    windFilter: { frequency: param() },
    whistleGain: { gain: param() },
    windPhase: 0,
    moorWind: extra,
    moorLevel: level,
  });
  for (let t = 0; t < 600; t += 0.5) hub.update(0.5, listener());
  const cut = hub.windFilter.frequency.values;
  const gain = hub.windGain.gain.values;
  return { hub, cut, gain, whistle: hub.whistleGain.gain.values, swing: (a) => Math.log2(Math.max(...a) / Math.min(...a)) };
}

describe('the Moor\'s wind (#1431)', () => {
  for (const [name, extra] of [['calm', 0.5], ['windy', 1]]) {
    it(`keeps its cutoff in one band on the Moor, ${name}, and swells in loudness more than in pitch`, () => {
      const { cut, gain, swing } = tenMinutes(1, extra);
      expect(Math.min(...cut)).toBeGreaterThanOrEqual(500);
      expect(Math.max(...cut)).toBeLessThanOrEqual(900);
      expect(swing(cut)).toBeLessThan(0.2); // under a fifth of an octave over the gusts
      expect(swing(gain)).toBeGreaterThan(5 * swing(cut)); // the gust moves the loudness, not the pitch
      expect(swing(gain)).toBeGreaterThan(1); // and it does move it: more than twice as loud at the top of a gust
    });
  }

  it('hisses in the grass only at the top of the strongest gusts', () => {
    const { whistle, gain } = tenMinutes(1, 1);
    const on = whistle.filter((v) => v > 0);
    expect(on.length).toBeGreaterThan(0);
    expect(on.length).toBeLessThan(whistle.length * 0.3);
    const loudest = Math.max(...gain);
    whistle.forEach((v, i) => { if (v > 0) expect(gain[i]).toBeGreaterThan(loudest * 0.6); });
  });

  it('blends from the wind off the Moor into the Moor\'s at its fading edge, with no jump', () => {
    const off = windHeard(1, 0, 0, DEFAULT_SOUND_PARAMS).cutoff;
    const on = windHeard(1, 1, 0, DEFAULT_SOUND_PARAMS).cutoff;
    const edge = windHeard(1, 0.5, 0, DEFAULT_SOUND_PARAMS).cutoff;
    expect(edge).toBeGreaterThan(Math.min(off, on));
    expect(edge).toBeLessThan(Math.max(off, on));
  });

  it('is the wind it always was off the Moor', () => {
    const { hub, cut, gain, whistle } = tenMinutes(0, 0);
    const p = hub.params;
    let phase = 0;
    for (let i = 0; i < cut.length; i++) {
      phase += 0.5;
      const gust = 0.7 + 0.3 * Math.sin(phase * 0.23) * Math.sin(phase * 0.071 + 1);
      expect(cut[i]).toBeCloseTo(300 + 250 * gust, 6);
      expect(gain[i]).toBeCloseTo(p.ambientVolume * gust, 9);
    }
    expect(Math.max(...whistle)).toBe(0);
  });
});
