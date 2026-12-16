import { describe, it, expect } from 'vitest';
import { tuneTheFarm } from '../src/debug/farmTuning.ts';
import { getTuningGroups } from '../src/core/tuning.ts';

// A stand-in game that has every field the tuning reads (#1890): each tuned thing is an object with `p`, `params` and `lp`, the girls and the
// big vehicles are their own, and the winch and the chains are present or not as the farm deals them.
const standIn = ({ winch = null, chains = [] } = {}) => {
  const tuned = () => ({ p: {}, params: {}, lp: {}, refreshRamps() {} });
  const girls = ['Amy', 'Jess'].map((name) => ({ name, params: {}, pillion: { params: {} }, refreshFigure() {} }));
  const own = { companions: girls, bigs: { chains: () => chains }, winch };
  const made = {};
  return new Proxy(own, {
    has: () => true,
    get: (o, k) => (k in o ? o[k] : (made[k] ??= tuned())),
  });
};

const tunedBy = (game) => {
  const before = getTuningGroups().length;
  tuneTheFarm(game);
  return getTuningGroups().slice(before).map((g) => g.name);
};

describe('tuneTheFarm', () => {
  it('registers the Tune groups load() made, sound first and the girls\' figures and pillion seats last', () => {
    const names = tunedBy(standIn());
    expect(names[0]).toBe('Sound');
    expect(names.slice(-4)).toEqual(['Amy', 'Amy pillion', 'Jess', 'Jess pillion']);
    expect(names).toContain('Favour');
    expect(names).toContain('Things walk off');
    expect(new Set(names).size).toBe(names.length);
  });

  it('leaves the winch and the tow chain out on a farm without them, and tunes them on one with them', () => {
    const without = tunedBy(standIn());
    expect(without).not.toContain('Winch');
    expect(without).not.toContain('Tow chain');
    const withBoth = tunedBy(standIn({ winch: { params: {} }, chains: [{}] }));
    expect(withBoth).toContain('Winch');
    expect(withBoth).toContain('Tow chain');
    expect(withBoth.length).toBe(without.length + 2);
  });

  it('the loading ramps refresh when their tuning changes', () => {
    let refreshed = 0;
    const game = standIn();
    game.trailer.refreshRamps = () => refreshed++;
    const before = getTuningGroups().length;
    tuneTheFarm(game);
    getTuningGroups().slice(before).find((g) => g.name === 'Loading ramps').onChange();
    expect(refreshed).toBe(1);
  });

  it('refuses a game that isn\'t built yet, naming what is missing', () => {
    expect(() => tuneTheFarm({ companions: [] })).toThrow(/missing/);
  });
});
