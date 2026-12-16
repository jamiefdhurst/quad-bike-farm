import { describe, it, expect } from 'vitest';
import { readSource } from '../tools/sourceFiles.mjs';

// The game's side of a brand-new vehicle (#1694), read from the source as the game can't be built in a test: the load makes each one pristine
// after everything it deals and before the farm puts back what it remembers, the mover's build does the same, and the farm's one-offs pass it by.
// The load's deal is farm/vehicleDeal.ts (#1890), where the game is `g`.
const game = readSource('src/farm/vehicleDeal.ts');
const delivery = readSource('src/farm/deliveryJoin.ts');

describe('a brand-new vehicle in the game (#1694)', () => {
  it('is made pristine, or a project wrecked (#1695), at the load after the last deal and before restoreVehicles', () => {
    const gear = game.indexOf('this.wearGearbox();');
    const pristine = game.indexOf('for (const u of g.units) dealBoughtCondition(u, g);');
    const restore = game.indexOf('this.restoreVehicles();');
    expect(gear).toBeGreaterThan(0);
    expect(pristine).toBeGreaterThan(gear);
    expect(restore).toBeGreaterThan(pristine);
    expect(game.indexOf('pickLeak(')).toBeLessThan(pristine); // the coolant leak is dealt before, so it is cleared
  });

  it('is made pristine, or a project wrecked, when the mover builds it', () => {
    expect(delivery).toMatch(/dealBoughtCondition\(unit, game\)/);
  });

  it('is passed by the blown bulb, the bodges, the sticky starter, the dripping carb and the worn gear', () => {
    for (const deal of ['const blownCandidates = ', 'dealBodges(g.units.filter', 'dealSticky(g.units.filter', 'new CarbDrip(g.units.filter', 'const manual = g.units.filter']) {
      const at = game.indexOf(deal);
      expect(at, deal).toBeGreaterThan(0);
      expect(game.slice(at, game.indexOf('\n', at)), deal).toContain('!isBrandNew(u)');
    }
  });
});
