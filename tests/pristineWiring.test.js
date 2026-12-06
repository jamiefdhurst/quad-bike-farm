import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// The game's side of a brand-new vehicle (#1694), read from the source as the game can't be built in a test: the load makes each one pristine
// after everything it deals and before the farm puts back what it remembers, the mover's build does the same, and the farm's one-offs pass it by.
const game = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const delivery = readFileSync(new URL('../src/farm/deliveryJoin.js', import.meta.url), 'utf8');

describe('a brand-new vehicle in the game (#1694)', () => {
  it('is made pristine at the load after the last deal and before restoreVehicles', () => {
    const gear = game.indexOf('this.wearGearbox();');
    const pristine = game.indexOf('if (isBrandNew(u)) this.history.quads[u.id] = makePristine(u, this.quirkParams)');
    const restore = game.indexOf('this.restoreVehicles();');
    expect(gear).toBeGreaterThan(0);
    expect(pristine).toBeGreaterThan(gear);
    expect(restore).toBeGreaterThan(pristine);
    expect(game.indexOf('pickLeak(')).toBeLessThan(pristine); // the coolant leak is dealt before, so it is cleared
  });

  it('is made pristine when the mover builds it', () => {
    expect(delivery).toMatch(/if \(spec\.brandNew\) game\.history\.quads\[unit\.id\] = makePristine\(unit, game\.quirkParams\)/);
  });

  it('is passed by the blown bulb, the bodges, the sticky starter, the dripping carb and the worn gear', () => {
    for (const deal of ['const blownCandidates = ', 'dealBodges(this.units.filter', 'dealSticky(this.units.filter', 'new CarbDrip(this.units.filter', 'const manual = this.units.filter']) {
      const at = game.indexOf(deal);
      expect(at, deal).toBeGreaterThan(0);
      expect(game.slice(at, game.indexOf('\n', at)), deal).toContain('!isBrandNew(u)');
    }
  });
});
