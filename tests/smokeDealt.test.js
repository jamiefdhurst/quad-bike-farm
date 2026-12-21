// The smoke test loads one seed twice and compares what was dealt (#1893): the comparison names every difference, and the summary reads
// the fleet, the weather and the girls from a game as the page holds them.
import { describe, it, expect, afterEach } from 'vitest';
import { dealtSummary, dealtDifferences, dealtHoles, dealtLine } from '../tools/smokeDealt.mjs';

const game = (over = {}) => ({
  seed: 3, farmSeed: 3, farm: { day: 1 }, date: { year: 1, dayOfYear: 120 },
  units: [{ id: 'bruin', quad: { spawn: { x: 1.234, z: -5.678, yaw: 0.5 }, faults: { levels: { tyre: 0.25, brakes: 0 } } } }],
  weather: { kind: 'sunny', peak: 17.04, temperature: 15.5 }, wind: { heading: 1.2345 }, forecast: { promise: () => null },
  companions: [{ character: { id: 'amy' }, outfit: { style: { kind: 'polo', popped: true }, poloOpen: 2 }, agenda: { id: 'tea' } }],
  ...over,
});

afterEach(() => { delete globalThis.window; });

describe('what a seed dealt (#1893)', () => {
  it('reads the fleet, the weather and the girls, rounded to the centimetre', () => {
    globalThis.window = { game: game() };
    const s = dealtSummary();
    expect(s.fleet).toEqual([{ id: 'bruin', at: [1.23, -5.68, 0.5], faults: { brakes: 0, tyre: 0.25 } }]);
    expect(s.weather).toEqual({ kind: 'sunny', peak: 17.04, temperature: 15.5, wind: 1.23, told: null });
    expect(s.girls).toEqual([{ who: 'amy', clothes: { kind: 'polo', popped: true }, poloOpen: 2, agenda: 'tea' }]);
    expect(dealtLine(s)).toBe('1 vehicles, 1 girls, sunny at 15.5 °C, farm day 1');
  });

  it('finds no difference between two loads that dealt the same, and names each one that differs', () => {
    globalThis.window = { game: game() };
    const a = dealtSummary();
    expect(dealtDifferences(a, dealtSummary())).toEqual([]);
    globalThis.window = { game: game({ weather: { kind: 'rain', peak: 17.04, temperature: 15.5 } }) };
    const b = dealtSummary();
    b.girls[0].clothes.kind = 'plaid';
    b.fleet.push({ id: 'hornet' });
    expect(dealtDifferences(a, b)).toEqual([
      'dealt.fleet.1: undefined, then {"id":"hornet"}',
      'dealt.weather.kind: "sunny", then "rain"',
      'dealt.girls.0.clothes.kind: "polo", then "plaid"',
    ]);
  });
});

describe('a summary with nothing to compare (#1893)', () => {
  it('names each field that read as empty, so a rename fails the run rather than comparing the same', () => {
    globalThis.window = { game: game() };
    expect(dealtHoles(dealtSummary())).toEqual([]);
    globalThis.window = { game: game({ units: [], wind: undefined, companions: [{ character: { id: 'jess' }, outfit: {}, agenda: undefined }] }) };
    expect(dealtHoles(dealtSummary())).toEqual(['no vehicles', 'no peak, temperature or wind', 'no clothes for jess']);
  });
});
