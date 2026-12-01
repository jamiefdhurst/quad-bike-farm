import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Bench } from '../src/workshop/bench.js';
import { DEFAULT_BENCH_PARAMS } from '../src/workshop/benchJobs.js';
import { Spares, DEFAULT_SPARES_PARAMS } from '../src/workshop/spares.js';
import { LAYOUT } from '../src/world/layout.js';

// The bench greys out a shed job whose part is not on the shelf (#327), with a stand-in game (game.js is never built in tests).
function setup() {
  const spares = new Spares({ ...DEFAULT_SPARES_PARAMS });
  const game = {
    world: { layout: LAYOUT },
    farm: { day: 3 },
    shed: { has: () => true, onTheWay: () => false },
    spares,
  };
  const unit = {
    id: 'red',
    engine: { isRunning: false, params: { strokes: 4 } },
    quad: { position: new THREE.Vector3(LAYOUT.bay2.x, 0, LAYOUT.bay2.z), sump: {}, faults: { hasChain: true, canHave: () => true } },
  };
  // Not `new Bench(game)`, which builds its panel in the DOM.
  const bench = Object.assign(Object.create(Bench.prototype), { game, params: { ...DEFAULT_BENCH_PARAMS }, fromPit: true, toolboxHere: () => true }); // opened from down in the pit, where the pit's jobs are done (#329)
  return { bench, unit, spares };
}

describe('the bench and the shed jobs\' parts', () => {
  for (const [kind, part, name] of [['gasket', 'gasket', 'sump gasket'], ['bearing', 'bearing', 'wheel bearing'], ['valveCore', 'core', 'valve core']]) {
    it(`greys out the ${kind} job with no ${name} on the shelf, and offers it with one`, () => {
      const { bench, unit, spares } = setup();
      spares.counts[part] = 0;
      expect(bench.shedWhyNot(kind, unit)).toBe(`no ${name} on the shelf`);
      expect(bench.canBegin(kind, unit)).toBe(false);
      spares.counts[part] = 1;
      expect(bench.shedWhyNot(kind, unit)).toBeNull();
      expect(bench.canBegin(kind, unit)).toBe(true);
    });
  }
});
