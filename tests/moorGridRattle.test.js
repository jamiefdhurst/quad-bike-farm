import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { moorGrids } from '../src/world/moorPlaces.ts';
import { gridNear, laneGridsFor } from '../src/world/cattleGrid.ts';
import { RideAudio } from '../src/audio/rideAudio.ts';
import { DEFAULT_VIBRATION_PARAMS } from '../src/vibration/vibrationParams.ts';
import { DEFAULT_AUDIO_PARAMS } from '../src/audio/audioParams.ts';

// The Moor's two cattle grids as the game itself makes them (#1090): the world's list of grids, and a quad's wheels over one of them.

const roads = roadNetwork(LAYOUT);
const grids = laneGridsFor(LAYOUT, roads);

/** The ride sounds of a quad at (x, z) heading along (tx, tz), its four wheels on the ground, over a world with the Moor's grids. */
function ride(x, z, tx, tz) {
  const wheels = [[0.6, 0.45], [0.6, -0.45], [-0.6, 0.45], [-0.6, -0.45]].map(([f, s]) => ({ x: x + tx * f - tz * s, y: 0, z: z + tz * f + tx * s }));
  const unit = {
    quad: {
      speed: 6, position: { x, y: 0.5, z }, rider: true,
      physics: { vehicle: { wheelIsInContact: () => true, wheelContactPoint: (i) => wheels[i], wheelSuspensionLength: () => 0.1 }, body: { linvel: () => ({ x: 6, y: 0, z: 0 }) } },
    },
    vibration: { params: { ...DEFAULT_VIBRATION_PARAMS } },
  };
  const world = { layout: LAYOUT, heights: {}, mudAt: () => 0, roadAt: () => null, cattleGrid: null, gridNear: (px, pz) => gridNear(grids, px, pz) };
  const audio = new RideAudio({ params: { ...DEFAULT_AUDIO_PARAMS } }, unit, world, () => 0.5);
  audio.step(1 / 60);
  return audio;
}

describe('the Moor\'s grids as the wheels meet them (#1090)', () => {
  it('are both made, where they are built and as wide as the lane and its edges', () => {
    const lane = roads.road('backLane');
    expect(grids.map((g) => [g.x, g.z])).toEqual(moorGrids(lane, LAYOUT).map((g) => [g.x, g.z]));
    expect(grids).toHaveLength(2);
    for (const g of grids) expect(g.half).toBeCloseTo(lane.halfWidth + 0.25, 5);
  });

  it.each(grids.map((g) => [g.id, g]))('%s: rattles a quad on it, and says which grid it is', (_id, grid) => {
    const on = ride(grid.x, grid.z, grid.tx, grid.tz);
    expect(on.gridShare).toBe(1);
    expect(on.grid).toBe(grid);
    expect(on.events.take().some((e) => e.type === 'grid')).toBe(true);
    const past = ride(grid.x + grid.tx * 4, grid.z + grid.tz * 4, grid.tx, grid.tz);
    expect(past.gridShare).toBe(0);
  });
});
