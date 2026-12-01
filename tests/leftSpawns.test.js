import { describe, it, expect } from 'vitest';
import { createRandom } from '../src/core/random.js';
import { LAYOUT } from '../src/world/layout.js';
import { Track } from '../src/world/track.js';
import { randomiseQuadSpawns, spawnKeepOut, spawnBlocked, leftKeepOut, clearFixedPlaces, fixedPlaces } from '../src/world/spawns.js';
import { barnFrame } from '../src/world/barn.js';

// A vehicle dealt on top of a bale you moved yesterday (#257): the saved bales are kept out of the morning's spawns.
const spawn = LAYOUT.spawn;
const track = new Track(LAYOUT.trackPoints);
const kinds = (n, bigOnes) => Array.from({ length: n }, (_, i) => bigOnes.includes(i));
const every = [...spawn.quads, ...spawn.away];
const saveWith = (spots) => ({ bales: spots.map(([x, z], i) => [`bale${i}`, x, z, 0.4, 0.6]) });
const deal = (save, seed) => {
  const left = leftKeepOut(save, LAYOUT);
  const keepOut = spawnKeepOut(LAYOUT, left);
  const blocked = (x, z) => spawnBlocked(keepOut, x, z, { track, trackHalfWidth: LAYOUT.trackHalfWidth });
  return randomiseQuadSpawns(spawn, 12, createRandom(seed), { homeCount: 9, big: kinds(12, [9, 10, 11]), blocked, left }).placed;
};
const nearest = (p, spots) => Math.min(...spots.map(([x, z]) => Math.hypot(p.x - x, p.z - z)));

describe('the bales you left keep the vehicles off them', () => {
  it('turns each saved bale into a 2.5 m keep-out where it was left, and leaves its place alone', () => {
    const left = leftKeepOut(saveWith([[12.5, -40.25], [spawn.quads[0].x, spawn.quads[0].z]]), LAYOUT);
    expect(left).toEqual([
      { x: 12.5, z: -40.25, r: 2.5, what: 'a bale you left' },
      { x: spawn.quads[0].x, z: spawn.quads[0].z, r: 2.5, what: 'a bale you left' },
    ]);
    expect(leftKeepOut(null, LAYOUT)).toEqual([]);
    expect(leftKeepOut({ bales: [['b', 'x', 3], 'junk'] }, LAYOUT)).toEqual([]);
  });

  it('leaves out a bale saved where the barn stands, which goes back to its start', () => {
    const inBarn = barnFrame(LAYOUT).toWorld(LAYOUT.barn.x, LAYOUT.barn.z);
    expect(leftKeepOut(saveWith([[inBarn.x, inBarn.z]]), LAYOUT)).toEqual([]);
  });

  it('adds whatever else is left to the layout keep-out, so anything later can join the list', () => {
    const can = { x: 3, z: 4, r: 1, what: 'a can you left' };
    const keepOut = spawnKeepOut(LAYOUT, [can]);
    expect(keepOut).toContainEqual(can);
    expect(keepOut.length).toBe(spawnKeepOut(LAYOUT).length + 1);
    expect(spawnBlocked(keepOut, 3.5, 4)).toBe('a can you left');
  });

  it('never deals a vehicle on a bale left on one spawn spot', () => {
    for (const [i, s] of every.entries()) {
      for (let seed = 1; seed <= 20; seed++) {
        for (const p of deal(saveWith([[s.x, s.z]]), seed * 31 + i)) {
          expect(nearest(p, [[s.x, s.z]]), `spot ${i} (${s.where ?? 'yard'}), seed ${seed}: ${p.where}`).toBeGreaterThanOrEqual(2.5);
        }
      }
    }
  });

  it('deals no vehicle within 2.5 m of a bale when there is one on every spawn spot', () => {
    const spots = every.map((s) => [s.x, s.z]);
    for (let seed = 1; seed <= 150; seed++) {
      const placed = deal(saveWith(spots), seed);
      expect(placed).toHaveLength(12);
      for (const p of placed) expect(nearest(p, spots), `seed ${seed}: ${p.where} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBeGreaterThanOrEqual(2.5);
    }
  });

  it('keeps clear of a block of bales on a spot, whichever bale was saved first', () => {
    for (const [i, s] of every.entries()) {
      const block = [[0, 0], ...[-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a, b])).filter(([a, b]) => a || b)].map(([a, b]) => [s.x + a * 1.55, s.z + b * 1.6]);
      for (let seed = 1; seed <= 10; seed++) {
        for (const p of deal(saveWith(block), seed * 17 + i)) {
          expect(nearest(p, block), `spot ${i} (${s.where ?? 'yard'}), seed ${seed}: ${p.where}`).toBeGreaterThanOrEqual(2.5);
        }
      }
    }
  });

  it('deals as it always did on a farm with nothing left about', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const blocked = (x, z) => spawnBlocked(spawnKeepOut(LAYOUT), x, z, { track, trackHalfWidth: LAYOUT.trackHalfWidth });
      const before = randomiseQuadSpawns(spawn, 12, createRandom(seed), { homeCount: 9, big: kinds(12, [9, 10, 11]), blocked }).placed;
      expect(deal({ bales: [] }, seed)).toEqual(before);
    }
  });
});

// A bale left on your car's pad or the tipping trailer's spot (#1385): those are put down as laid out, so the bale is moved instead.
describe('a bale you left on a fixed place is moved off it', () => {
  const car = LAYOUT.cars.vauclair;
  const tt = LAYOUT.tipTrailer;
  const stands = spawnKeepOut(LAYOUT).filter((k) => k.what !== 'the tipping trailer');
  const morning = (save) => clearFixedPlaces(save, LAYOUT)?.bales;
  const near = (rows, p) => Math.min(...rows.map((r) => Math.hypot(r[1] - p.x, r[2] - p.z)));

  it('names the cars\' pads and the trailer\'s spot', () => {
    const places = fixedPlaces(LAYOUT);
    expect(places.map((p) => p.what)).toEqual(["the vauclair's pad", "the finch's pad", "the griffin's pad", "the tipping trailer's spot"]);
    expect(places[0]).toMatchObject({ x: car.x, z: car.z });
  });

  it('leaves no bale within 2.5 m of the car\'s pad or the trailer\'s spot next morning', () => {
    const save = saveWith([[car.x, car.z], [car.x + 0.8, car.z - 0.5], [tt.x + 1, tt.z], [tt.x, tt.z]]);
    const before = save.bales;
    const rows = morning(save);
    expect(save.bales).toBe(rows); // in the save itself, so the quads' deal, the bale spike and the next save all see it
    expect(before[0].slice(1, 3)).toEqual([car.x, car.z]); // with new rows, not the old ones changed under anything holding them
    for (const p of fixedPlaces(LAYOUT)) expect(near(rows, p), p.what).toBeGreaterThanOrEqual(2.5);
    // moved beside it, not across the farm, and not onto another bale
    for (const [i, r] of rows.entries()) {
      expect(Math.min(Math.hypot(r[1] - car.x, r[2] - car.z), Math.hypot(r[1] - tt.x, r[2] - tt.z)), r[0]).toBeLessThan(10);
      for (const o of rows.slice(i + 1)) expect(Math.hypot(r[1] - o[1], r[2] - o[2])).toBeGreaterThanOrEqual(1.5);
      expect(spawnBlocked(stands, r[1], r[2])).toBeNull();
    }
  });

  it('moves the bale straight out from the place it covers, keeping its id, yaw and the rest of the row', () => {
    const [row] = morning(saveWith([[car.x, car.z + 1]]));
    expect(row[0]).toBe('bale0');
    expect(row.slice(3)).toEqual([0.4, 0.6]);
    expect(row[1]).toBeCloseTo(car.x, 1);
    expect(row[2] - car.z).toBeGreaterThanOrEqual(3.5);
  });

  it('leaves bales elsewhere, and a save with none, as they were', () => {
    const away = saveWith([[12.5, -40.25]]);
    const rows = away.bales.slice();
    expect(morning(away)).toEqual(rows);
    expect(clearFixedPlaces(null, LAYOUT)).toBeNull();
    expect(clearFixedPlaces({}, LAYOUT)).toEqual({});
    expect(morning({ bales: [['b', 'x', 3], 'junk'] })).toEqual([['b', 'x', 3], 'junk']);
  });
});
