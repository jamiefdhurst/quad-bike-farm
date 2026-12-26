import { describe, it, expect } from 'vitest';
import { makeBank, peaksOf } from '../tools/engine-review/makeBank.mjs';
import { VOICES, centroid, pushed, voiceBank } from '../tools/engine-review/oneBankTwo.mjs';
import { bandsDb, spectrum, toneChange } from '../tools/engine-review/measures.mjs';
import { bankFor, SR } from '../tools/engine-review/ladder.mjs';

// One engine's recording made into another's (#2304): each setting has to move the thing it names, or a voice is tuned blind.
const { data, ...source } = bankFor('public/audio/engine-bank.json');
const own = { rpm: 1407, peaks: source.model['idle/1'].peaks }; // the Farm 300 as recorded: its own pace and resonances
const make = (recipe) => makeBank(source, data, { ...own, ...recipe });
const plain = make({});
const start = (m, g) => Math.round(g.start * SR);
const firings = (m) => m.bank.grains.map((g) => m.data.subarray(start(m, g), start(m, g) + Math.round(g.dur * SR)));
const idle = (m) => m.data.subarray(0, 4 * SR);
const energy = (x) => x.reduce((s, v) => s + v * v, 0);
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
// The share of a firing's energy after its first 30 ms, and in its first 4.
const late = (m) => mean(firings(m).map((x) => energy(x.subarray(Math.round(0.03 * SR))) / energy(x)));
const opening = (m) => mean(firings(m).map((x) => energy(x.subarray(0, Math.round(0.004 * SR))) / energy(x)));
const band = (m, i) => bandsDb(spectrum(idle(m), 131072))[i];
const BAND_250 = 8; // 40 Hz and eight thirds of an octave
const top = (m) => mean(bandsDb(spectrum(idle(m), 131072)).slice(18).map((db) => 10 ** (db / 10)));

describe('making one engine\'s bank from another\'s', () => {
  it('gives the recording back when nothing is changed', () => {
    const from = source.grains.find((g) => g.kind === 'idle');
    const was = data.subarray(Math.round(from.start * SR), Math.round(from.start * SR) + 4 * SR);
    expect(toneChange(was, idle(plain))).toBeLessThan(2.5);
  });

  it('makes the same bank twice, with every firing following the last and the starter carried over', () => {
    const again = make({});
    expect(again.bank).toEqual(plain.bank);
    expect(again.data.every((v, i) => v === plain.data[i])).toBe(true);
    const g = plain.bank.grains;
    for (let i = 1; i < g.length; i++) expect(Math.abs(g[i - 1].start + g[i - 1].dur - g[i].start) * SR).toBeLessThan(2);
    expect(Object.keys(plain.bank.oneshots)).toEqual(Object.keys(source.oneshots));
    expect(plain.data.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true);
  });

  it('lays the idle at the revs it is given, evenly when it is steady', () => {
    const m = make({ rpm: 1200, steady: 1 });
    for (const g of m.bank.grains) expect(g.rpm).toBeCloseTo(1200, 0);
    expect(new Set(plain.bank.grains.map((g) => g.rpm)).size).toBeGreaterThan(10);
  });

  it('lowers the sound with pitch, and shortens or draws out the burst with length', () => {
    expect(centroid(idle(make({ pitch: 0.7, peaks: [] })))).toBeLessThan(0.9 * centroid(idle(make({ peaks: [] }))));
    expect(late(make({ length: 0.5 }))).toBeLessThan(late(plain));
    expect(late(make({ length: 1.5 }))).toBeGreaterThan(late(plain));
  });

  it('softens the opening with attack', () => {
    expect(opening(make({ attack: 0.4 }))).toBeLessThan(opening(plain));
  });

  it('puts a resonance back where it is told, and takes the top off with lowpass', () => {
    const peak = peaksOf([[254, 3, 12]]);
    expect(band(make({ peaks: peak }), BAND_250)).toBeGreaterThan(band(make({ peaks: [] }), BAND_250) + 4);
    expect(top(make({ lowpass: 2500 }))).toBeLessThan(0.5 * top(plain));
  });

  it('weakens every second firing with balance', () => {
    const ratio = (m) => {
      const e = firings(m).map(energy);
      return mean(e.filter((_, i) => i % 2)) / mean(e.filter((_, i) => i % 2 === 0));
    };
    expect(ratio(make({ balance: -6 }))).toBeLessThan(0.6 * ratio(plain));
  });

  it('turns the mechanical noise up and adds the valves\' ticks', () => {
    expect(top(make({ noise: 3 }))).toBeGreaterThan(1.2 * top(plain));
    expect(top(make({ tick: 0.4 }))).toBeGreaterThan(1.05 * top(plain));
  });

  it('is what the Clipper plays: the tin box, as the tool makes it', () => {
    const { bank, data: samples } = voiceBank('box');
    const { data: shipped, ...json } = bankFor('public/audio/engine-bank-clipper.json');
    expect(json).toEqual({ file: 'audio/engine-bank-clipper.flac', ...bank });
    expect(shipped.length).toBe(samples.length);
    let worst = 0;
    for (let i = 0; i < shipped.length; i++) worst = Math.max(worst, Math.abs(shipped[i] - samples[i]));
    expect(worst).toBeLessThan(1 / 16000); // 16 bits' rounding, no more
  });

  it('pushes a voice from the recording, through itself, and past it', () => {
    const { recipe } = VOICES.thumper;
    expect(pushed(recipe, 0)).toMatchObject({ pitch: 1, length: 1, attack: 1, noise: 1, balance: 0, spread: 0 });
    expect(pushed(recipe, 1).pitch).toBeCloseTo(recipe.pitch, 6);
    expect(pushed(recipe, 2).pitch).toBeCloseTo(recipe.pitch ** 2, 6);
  });
});
