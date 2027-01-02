import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { riversidePlaces } from '../src/world/riverPlaces.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { dealRuts, rutsAt, grassTrackRuts } from '../src/world/trackRuts.ts';

// The stones and the ruts on the boundary track's ford over the east brook (#1723), dealt as the river crossing's are.

const brook = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)).brook;
const net = roadNetwork(LAYOUT);
const ford = brook.ford();
const places = riversidePlaces(LAYOUT, brook, { roads: net });
/** How far (x, z) is up a landing from the water's edge: below 0 on the bed. */
const out = (p) => Math.abs(p.z - brook.zAt(p.x)) - brook.halfAt(p.x);

describe('the stones on the boundary track\'s ford (#1723)', () => {
  it('lie on its bed and on both landings, about sixty of them', () => {
    const { fordStones } = places;
    expect(fordStones.length).toBeGreaterThanOrEqual(50);
    expect(fordStones.length).toBeLessThanOrEqual(75);
    expect(fordStones.filter((p) => out(p) < 0).length).toBeGreaterThan(8);
    for (const side of [-1, 1]) expect(fordStones.filter((p) => out(p) > 0 && Math.sign(p.z - brook.zAt(p.x)) === side).length, `${side}`).toBeGreaterThan(8);
    expect(fordStones.some((p) => p.water)).toBe(true);
    expect(fordStones.some((p) => !p.water)).toBe(true);
  });

  it('lie nowhere off the landings, and nowhere in the brook away from the ford', () => {
    for (const p of places.fordStones) {
      expect(Math.abs(p.x - ford.x), `${p.x}`).toBeLessThan(ford.reach);
      expect(out(p), `${p.z}`).toBeLessThan(ford.back);
    }
  });

  it('are thicker at the water\'s edges than up the landings', () => {
    const near = places.fordStones.filter((p) => Math.abs(out(p)) < 1.2).length / 2.4;
    const far = places.fordStones.filter((p) => out(p) > 1.2).length / (ford.back * 0.7 - 1.2);
    expect(near).toBeGreaterThan(far);
  });

  it('has them pushed out of the wheel lines', () => {
    const lineX = (r, z) => r.path.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a))[0];
    for (const p of places.fordStones) for (const r of places.fordRuts) expect(Math.abs(p.x - lineX(r, p.z))).toBeGreaterThan(r.width / 2);
  });
});

describe('the ruts through the ford (#1723)', () => {
  // On the farms of several seeds, as each has its own ruts.
  const farms = [LAYOUT, ...[1, 2, 3, 41].map((seed) => dealRuts(LAYOUT, seed))];

  it('are two, a quad\'s or a tractor\'s width apart, through the water and up each landing, and none off them', () => {
    for (const layout of farms) {
      const { fordRuts } = riversidePlaces(layout, brook, { roads: net });
      expect(fordRuts).toHaveLength(2);
      const [a, b] = fordRuts;
      a.path.forEach(([x], i) => {
        expect(Math.abs(x - b.path[i][0])).toBeGreaterThan(0.8);
        expect(Math.abs(x - b.path[i][0])).toBeLessThan(2);
      });
      for (const r of fordRuts) {
        expect(r.from).toBeCloseTo(brook.zAt(r.x) - brook.halfAt(r.x) - ford.back, 1);
        expect(r.to).toBeCloseTo(brook.zAt(r.x) + brook.halfAt(r.x) + ford.back, 1);
        for (const [x] of r.path) expect(Math.abs(x - ford.x)).toBeLessThan(ford.reach);
      }
    }
  });

  it('meet the boundary track\'s own wheel lines at the top of each landing, as this farm\'s are painted', () => {
    const loop = net.road('boundaryTrack');
    for (const layout of farms) {
      const line = grassTrackRuts(loop, layout.rutSeed);
      const { fordRuts } = riversidePlaces(layout, brook, { roads: net });
      for (const r of fordRuts) {
        for (const z of [r.from, r.to]) {
          // Where the track's painter puts a wheel line there (`paintRuts`): `off` m to the left of the track's middle.
          let s = 0;
          for (let t = 1380; t < 1450; t += 0.1) if (Math.abs(net.pointAt('boundaryTrack', t).z - z) < Math.abs(net.pointAt('boundaryTrack', s).z - z)) s = t;
          const p = net.pointAt('boundaryTrack', s);
          const wheels = rutsAt(line, s).wheels.map((w) => p.x - p.tz * w.off);
          const x = r.path.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a))[0];
          expect(Math.min(...wheels.map((w) => Math.abs(w - x)))).toBeLessThan(0.05);
        }
      }
    }
  });
});

describe('the farm\'s list of placed things (#1723)', () => {
  it('has the ford\'s stones and ruts beside the crossing\'s', () => {
    const all = farmPlacements(LAYOUT);
    const named = (name) => all.filter((p) => p.name === name);
    expect(named('a stone at the brook\'s ford')).toHaveLength(places.fordStones.length);
    expect(named('a stone at the crossing')).toHaveLength(places.stones.length);
    expect(named('a rut through the brook\'s ford')).toHaveLength(2);
    expect(named('a rut through the crossing')).toHaveLength(2);
  });
});
