import { describe, it, expect, beforeAll } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { PaintSet, paintWindow, overviewScale } from '../src/world/groundPaint.ts';
import { DEFAULT_GROUND_PARAMS, GROUND_PARAM_RANGES, GroundGrid, REGION_TILES, TileSet, cutRegions, cutTiles, groundBounds, mergeTileData, regionCapacity, stepFor, tileDistance, tileMeshData, tilePoolSizes, tileShape } from '../src/world/groundTiles.ts';

const P = DEFAULT_GROUND_PARAMS;
const flat = () => 0.5;
const noTint = () => 1;
const noUv = (x, z) => [x, z];

// A ground 1,400 by 1,000 m that is not centred on the origin, with the real farm's land on it (and its rolling hills beyond the farm).
const BIG = { ...LAYOUT, ground: { minX: -300, maxX: 1100, minZ: -400, maxZ: 600 } };
const heights = createTerrainHeight(BIG, new Track(BIG.trackPoints));
let big;
beforeAll(() => {
  big = new GroundGrid(groundBounds(BIG), heights.heightAt);
}, 30000);

describe('the ground\'s rectangle', () => {
  it('is the layout\'s, in whole metres rounded outward', () => {
    expect(groundBounds({ ground: { minX: -10.4, maxX: 20.2, minZ: 3, maxZ: 9 } })).toEqual({ minX: -11, maxX: 21, minZ: 3, maxZ: 9 });
  });

  it('has painting for every part of it: each tile has a painting of its own, and the overview covers the lot', () => {
    // Today\'s ground and a big one that is not centred on the origin.
    for (const layout of [LAYOUT, BIG]) {
      const bounds = groundBounds(layout);
      const { tiles } = cutTiles(bounds);
      const painted = new Set();
      const paint = new PaintSet(tiles, { ...DEFAULT_GROUND_PARAMS, paintNear: 1e6 }, { begin: () => ({ step: () => true }), finish: (t) => painted.add(t.id), drop: () => {} });
      paint.prime(0, 0, 1e6);
      expect(painted.size).toBe(tiles.length);
      for (const t of tiles) {
        const w = paintWindow(t);
        expect([w.minX <= t.minX, w.maxX >= t.maxX, w.minZ <= t.minZ, w.maxZ >= t.maxZ]).toEqual([true, true, true, true]);
      }
      expect(Math.ceil((bounds.maxX - bounds.minX) * overviewScale(bounds))).toBeLessThanOrEqual(4096);
    }
  });
});

describe('cutting the ground into tiles', () => {
  it('covers a 1,400 by 1,000 m ground exactly, with no overlap', () => {
    const { tiles, cols, rows } = cutTiles(groundBounds(BIG));
    expect(cols * rows).toBe(tiles.length);
    expect(tiles.length).toBe(Math.ceil(1400 / 64) * Math.ceil(1000 / 64));
    const area = tiles.reduce((sum, t) => sum + (t.maxX - t.minX) * (t.maxZ - t.minZ), 0);
    expect(area).toBe(1400 * 1000);
    for (const t of tiles) {
      expect(t.maxX - t.minX).toBeLessThanOrEqual(64);
      const right = tiles.find((o) => o.tz === t.tz && o.tx === t.tx + 1);
      if (right) expect(right.minX).toBe(t.maxX);
    }
  });

  it('gives a short last tile only the steps that divide it', () => {
    const { tiles } = cutTiles({ minX: 0, maxX: 100, minZ: 0, maxZ: 64 });
    expect(tiles[0].maxStep).toBe(8);
    expect(tiles[1].maxX - tiles[1].minX).toBe(36);
    expect(tiles[1].maxStep).toBe(4);
  });

  it('measures distance to the nearest edge of a tile', () => {
    const t = { minX: 0, maxX: 64, minZ: 0, maxZ: 64 };
    expect(tileDistance(t, 10, 10)).toBe(0);
    expect(tileDistance(t, 100, 32)).toBe(36);
    expect(tileDistance(t, 67, 68)).toBe(5);
  });
});

describe('how finely a tile is drawn', () => {
  it('is every metre near, then 2, 4 and 8 m by distance', () => {
    expect(stepFor(10, undefined, P)).toBe(1);
    expect(stepFor(P.near - 1, undefined, P)).toBe(1);
    expect(stepFor(P.near + 1, undefined, P)).toBe(2);
    expect(stepFor(P.mid + 1, undefined, P)).toBe(4);
    expect(stepFor(P.far + 1, undefined, P)).toBe(8);
  });

  it('keeps the detail it has until it is well past the line, so it does not flicker on it', () => {
    expect(stepFor(P.near + 1, 1, P)).toBe(1);
    expect(stepFor(P.near * (1 + P.hysteresis) + 1, 1, P)).toBe(2);
    expect(stepFor(P.near - 1, 2, P)).toBe(2);
    expect(stepFor(P.near * (1 - P.hysteresis) - 1, 2, P)).toBe(1);
  });

  it('is never coarser than the tile can be', () => {
    expect(stepFor(5000, undefined, P, 4)).toBe(4);
  });

  it('has a range for each tunable that holds its default', () => {
    for (const [k, [lo, hi]] of Object.entries(GROUND_PARAM_RANGES)) {
      expect(DEFAULT_GROUND_PARAMS[k]).toBeGreaterThanOrEqual(lo);
      expect(DEFAULT_GROUND_PARAMS[k]).toBeLessThanOrEqual(hi);
    }
  });
});

describe('the height grid', () => {
  it('matches terrainHeight at every sample point of a 1,400 by 1,000 m ground', () => {
    expect(big.nx).toBe(1400);
    expect(big.nz).toBe(1000);
    for (const [x, z] of [[-300, -400], [1100, 600], [0, 0], [412, -77], [999, 599], [-299, 3], [650, 250]]) {
      expect(Math.abs(big.surfaceAt(x, z) - heights.heightAt(x, z))).toBeLessThan(0.001);
    }
  });

  it('is NaN off the ground, and exact between the samples on the flat', () => {
    expect(big.surfaceAt(-301, 0)).toBeNaN();
    expect(big.surfaceAt(0, 601)).toBeNaN();
    const g = new GroundGrid({ minX: 0, maxX: 4, minZ: 0, maxZ: 4 }, (x, z) => x + 2 * z);
    expect(g.surfaceAt(1.25, 2.5)).toBeCloseTo(1.25 + 5, 5);
  });
});

/** The height along a tile's edge by linear interpolation between its edge vertices, at `along` metres from the tile's corner. */
function edgeHeight(mesh, tile, step, side, along) {
  const nz = mesh.nz;
  const vertex = (ix, iz) => mesh.positions[(ix * (nz + 1) + iz) * 3 + 1];
  const i = Math.min(Math.floor(along / step), (side < 2 ? nz : mesh.nx) - 1);
  const t = along / step - i;
  const at = (k) => (side === 0 ? vertex(0, k) : side === 1 ? vertex(mesh.nx, k) : side === 2 ? vertex(k, 0) : vertex(k, nz));
  return at(i) + (at(i + 1) - at(i)) * t;
}

describe('a tile\'s vertices', () => {
  const tile = { minX: 64, maxX: 128, minZ: 128, maxZ: 192, maxStep: 8 };
  const edgesOf = (s) => [s, s, s, s];

  it('are the ground\'s height at each, at every step', () => {
    for (const step of [1, 2, 4, 8]) {
      const m = tileMeshData(big, tile, step, edgesOf(step), noTint, noUv);
      expect(m.nx).toBe(64 / step);
      for (let ix = 0; ix <= m.nx; ix += 3) {
        for (let iz = 0; iz <= m.nz; iz += 5) {
          const i = ix * (m.nz + 1) + iz;
          expect(m.positions[i * 3]).toBe(tile.minX + ix * step);
          expect(Math.abs(m.positions[i * 3 + 1] - heights.heightAt(tile.minX + ix * step, tile.minZ + iz * step))).toBeLessThan(0.001);
        }
      }
    }
  });

  it('have unit normals that point up on level ground and lean away from a rise', () => {
    const level = new GroundGrid({ minX: 0, maxX: 64, minZ: 0, maxZ: 64 }, flat);
    const t = { minX: 0, maxX: 64, minZ: 0, maxZ: 64, maxStep: 8 };
    const m = tileMeshData(level, t, 2, edgesOf(2), noTint, noUv);
    expect(Math.abs(m.normals[0]) + Math.abs(m.normals[2])).toBe(0);
    expect(m.normals[1]).toBe(1);
    const slope = new GroundGrid({ minX: 0, maxX: 64, minZ: 0, maxZ: 64 }, (x) => x * 0.5);
    const s = tileMeshData(slope, t, 1, edgesOf(1), noTint, noUv);
    const i = (10 * 65 + 10) * 3;
    expect(s.normals[i]).toBeLessThan(0);
    expect(Math.hypot(s.normals[i], s.normals[i + 1], s.normals[i + 2])).toBeCloseTo(1, 5);
  });

  it('use the same grid points as the physics, so a coarse vertex is always on the ground', () => {
    const m = tileMeshData(big, tile, 8, edgesOf(8), noTint, noUv);
    for (let k = 0; k < m.positions.length; k += 3) {
      expect(Math.abs(m.positions[k + 1] - big.surfaceAt(m.positions[k], m.positions[k + 2]))).toBeLessThan(1e-4);
    }
  });
});

describe('tiles meeting', () => {
  // Draw every tile of the big ground as a camera at (cx, cz) would, and compare the two edges of every pair of neighbours at every metre.
  function seams(cx, cz) {
    const bounds = groundBounds(BIG);
    const { tiles, cols, rows } = cutTiles(bounds);
    const drawn = new Map();
    const set = new TileSet(tiles, cols, rows, { ...P }, {
      build: (tile, step, edges) => drawn.set(tile.id, { step, mesh: tileMeshData(big, tile, step, edges, noTint, noUv) }),
    });
    set.prime(cx, cz, 1e9);
    let worst = 0;
    let checked = 0;
    const steps = new Set();
    for (const t of tiles) {
      const right = set.neighbour(t, 1, 0);
      const up = set.neighbour(t, 0, 1);
      const a = drawn.get(t.id);
      steps.add(a.step);
      for (const [o, mySide, theirSide, len] of [[right, 1, 0, t.maxZ - t.minZ], [up, 3, 2, t.maxX - t.minX]]) {
        if (!o) continue;
        const b = drawn.get(o.id);
        for (let along = 0; along <= len; along++) {
          const ha = edgeHeight(a.mesh, t, a.step, mySide, along);
          const hb = edgeHeight(b.mesh, o, b.step, theirSide, along);
          worst = Math.max(worst, Math.abs(ha - hb));
          checked++;
        }
      }
    }
    return { worst, checked, steps: [...steps].sort(), drawn };
  }

  it('match to 1 cm along every seam of the 1,400 by 1,000 m ground, with every step meeting its neighbours', () => {
    const r = seams(200, 100);
    expect(r.steps).toEqual([1, 2, 4, 8]);
    expect(r.checked).toBeGreaterThan(20000);
    expect(r.worst).toBeLessThan(0.01);
  });

  it('match when the camera is somewhere else', () => {
    expect(seams(-250, -380).worst).toBeLessThan(0.01);
    expect(seams(1090, 590).worst).toBeLessThan(0.01);
  });

  it('would not, without the snapping, which is what the snapping is for', () => {
    const bounds = groundBounds(BIG);
    const t = cutTiles(bounds).tiles.find((x) => x.minX === bounds.minX + 64 * 5 && x.minZ === bounds.minZ + 64 * 5);
    const fine = tileMeshData(big, t, 1, [1, 1, 1, 1], noTint, noUv);
    const stitched = tileMeshData(big, t, 1, [8, 1, 1, 1], noTint, noUv);
    let differ = 0;
    for (let iz = 1; iz < 64; iz++) differ = Math.max(differ, Math.abs(fine.positions[iz * 3 + 1] - stitched.positions[iz * 3 + 1]));
    expect(differ).toBeGreaterThan(0.01);
  });
});

describe('building the tiles as they are needed', () => {
  const make = (params = {}, clock = () => 0) => {
    const { tiles, cols, rows } = cutTiles(groundBounds(BIG));
    const built = [];
    const set = new TileSet(tiles, cols, rows, { ...P, ...params }, { build: (tile, step, edges) => built.push({ tile, step, edges }), now: clock });
    return { set, built, tiles };
  };

  it('primes the tiles round the start, then draws something everywhere, coarsely, so there is no hole', () => {
    const { set, built, tiles } = make();
    set.prime(0, 0);
    expect(built.length).toBe(tiles.length);
    expect(new Set(built.map((b) => b.tile.id)).size).toBe(tiles.length);
  });

  it('builds nothing more when nothing has changed', () => {
    const { set, built } = make();
    set.prime(0, 0);
    const n = built.length;
    expect(set.update(0, 0, 100)).toBe(0);
    expect(built.length).toBe(n);
  });

  it('builds the nearest tile first, and only as many as the time allows', () => {
    let t = 0;
    const { set, built } = make({}, () => (t += 1));
    const n = set.update(0, 0, 3);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(5);
    const first = built[0].tile;
    expect(tileDistance(first, 0, 0)).toBe(0);
    for (const b of built) expect(tileDistance(b.tile, 0, 0)).toBeLessThanOrEqual(tileDistance(built[built.length - 1].tile, 0, 0) + 1e-9);
    expect(set.stats().waiting).toBeGreaterThan(0);
  });

  it('always builds at least one tile when it has work, however small the budget', () => {
    let t = 0;
    const { set } = make({}, () => (t += 10));
    expect(set.update(0, 0, 0.1)).toBe(1);
  });

  it('redraws the tiles whose detail changes when you move, and the neighbours that must follow their edges', () => {
    const { set, built } = make();
    set.prime(0, 0);
    built.length = 0;
    set.update(300, 0, 1e9);
    expect(built.length).toBeGreaterThan(0);
    const changed = new Set(built.map((b) => b.tile.id));
    expect(changed.size).toBe(built.length); // none twice
    const nearNow = built.filter((b) => b.step === 1).length;
    expect(nearNow).toBeGreaterThan(0);
    // After which it is steady.
    built.length = 0;
    expect(set.update(300, 0, 1e9)).toBe(0);
  });

  it('draws the tiles near as 1 m, and the farthest as 8 m', () => {
    const { set, built } = make();
    set.prime(0, 0);
    const byDist = [...built].sort((a, b) => tileDistance(a.tile, 0, 0) - tileDistance(b.tile, 0, 0));
    expect(byDist[0].step).toBe(1);
    expect(byDist[byDist.length - 1].step).toBe(8);
  });

  it('records what it built and how long that took', () => {
    let t = 0;
    const { set } = make({}, () => (t += 2));
    set.prime(0, 0);
    const s = set.stats();
    expect(s.built).toBe(s.tiles);
    expect(s.builds).toBe(s.tiles);
    expect(s.worstBuildMs).toBeGreaterThan(0);
    expect(Object.keys(s.bySteps).length).toBeGreaterThan(1);
  });
});

describe('the first view\'s ground before play (#1817)', () => {
  // The load primes round the spawn, but play starts with the camera in the car some way off (about 55 m on the real farm).
  const spawn = [0, 0];
  const view = [250, -120];
  const make = () => {
    const { tiles, cols, rows } = cutTiles(groundBounds(BIG));
    const built = [];
    let t = 0;
    const set = new TileSet(tiles, cols, rows, P, { build: (tile, step) => built.push({ tile, step }), now: () => (t += 1) });
    const painted = new Set();
    const paint = new PaintSet(tiles, P, { begin: () => ({ step: () => true }), finish: (tile) => painted.add(tile.id), drop: () => {}, now: () => (t += 1) });
    return { set, built, paint, painted };
  };

  it('builds every tile the view wants, at its detail, before play, and leaves play nothing to build', async () => {
    const { set, built } = make();
    set.prime(...spawn);
    expect(set.pending(...view).length).toBeGreaterThan(0); // primed round the spawn, the view wants tiles at another detail
    built.length = 0;
    let pauses = 0;
    const n = await set.primeView(...view, { pause: async () => pauses++, sliceMs: 3 });
    expect(n).toBe(built.length);
    expect(n).toBeGreaterThan(0);
    expect(pauses).toBeGreaterThan(0); // a slice at a time, so the start screen stays responsive
    expect(set.pending(...view)).toEqual([]);
    expect(set.update(...view)).toBe(0); // the first frame of play builds nothing
  });

  it('stops as soon as play begins, leaving the rest to the frame\'s own update', async () => {
    const { set, paint } = make();
    set.prime(...spawn);
    paint.prime(...spawn);
    let slices = 0;
    const stop = () => slices >= 1;
    const n = await set.primeView(...view, { pause: async () => slices++, sliceMs: 3, stop });
    expect(n).toBeGreaterThan(0);
    expect(set.pending(...view).length).toBeGreaterThan(0);
    expect(await set.primeView(...view, { pause: async () => {}, stop: () => true })).toBe(0);
    expect(await paint.primeView(...view, { pause: async () => {}, stop: () => true })).toBe(0);
  });

  it('paints no wider than it paints in play, so a wide radius still ends', async () => {
    const { paint } = make();
    const n = await paint.primeView(...view, { pause: async () => {}, radius: 1e6 });
    expect(n).toBe(paint.painted.size);
    expect(paint.pending(...view, P.paintNear)).toEqual([]);
  });

  it('paints the tiles round the view, a slice at a time', async () => {
    const { paint, painted } = make();
    paint.prime(...spawn);
    const before = paint.pending(...view, P.paintPrime).length;
    expect(before).toBeGreaterThan(0);
    const n = await paint.primeView(...view, { pause: async () => {}, sliceMs: 3 });
    expect(n).toBe(before);
    expect(paint.pending(...view, P.paintPrime)).toEqual([]);
    expect(painted.size).toBeGreaterThan(n);
  });
});

describe('the heightfield for physics', () => {
  it('puts every wheel on the same ground the tiles are drawn from, on a ground that is not square or centred', async () => {
    await RAPIER.init();
    const bounds = { minX: -300, maxX: 500, minZ: 40, maxZ: 340 };
    const grid = new GroundGrid(bounds, (x, z) => 3 * Math.sin(x * 0.01) + 2 * Math.cos(z * 0.02) + x * 0.001);
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.createCollider(
      RAPIER.ColliderDesc.heightfield(grid.nz, grid.nx, grid.heights, { x: grid.nx, y: 1, z: grid.nz }).setTranslation(
        (bounds.minX + bounds.maxX) / 2,
        0,
        (bounds.minZ + bounds.maxZ) / 2,
      ),
    );
    world.step();
    let worst = 0;
    for (const [x, z] of [[-299.999, 40.001], [499.999, 339.999], [-298.5, 338.5], [0.001, 100.001], [123.001, 200.001], [498.999, 41.001], [250.2, 300.2], [250.8, 300.8], [-150.5, 250.25]]) {
      const hit = world.castRay(new RAPIER.Ray({ x, y: 100, z }, { x: 0, y: -1, z: 0 }), 200, true);
      expect(hit).not.toBeNull();
      worst = Math.max(worst, Math.abs(100 - hit.timeOfImpact - grid.surfaceAt(x, z)));
    }
    expect(worst).toBeLessThan(0.01);
    // And nothing under the ground off its edge.
    expect(world.castRay(new RAPIER.Ray({ x: -320, y: 100, z: 100 }, { x: 0, y: -1, z: 0 }), 200, true)).toBeNull();
    expect(world.castRay(new RAPIER.Ray({ x: 100, y: 100, z: 360 }, { x: 0, y: -1, z: 0 }), 200, true)).toBeNull();
  });
});

// Where a rider goes in a few minutes of play: across the ground and back, round in a loop, and a jump as `tp` makes, so the tiles change step
// both ways and many at once.
function* ridePath(bounds) {
  const { minX, maxX, minZ, maxZ } = bounds;
  for (let x = minX; x <= maxX; x += 7) yield [x, (minZ + maxZ) / 2];
  for (let a = 0; a < Math.PI * 4; a += 0.02) yield [(minX + maxX) / 2 + Math.cos(a) * 300, (minZ + maxZ) / 2 + Math.sin(a) * 250];
  for (const [x, z] of [[minX, minZ], [maxX, maxZ], [minX, maxZ], [maxX, minZ], [(minX + maxX) / 2, (minZ + maxZ) / 2]]) for (let i = 0; i < 40; i++) yield [x, z];
  for (let z = maxZ; z >= minZ; z -= 5) yield [maxX - 20, z];
}

describe('the pool the tiles\' meshes come from (#1803)', () => {
  it('fills the arrays it is given, the same as fresh ones, and refuses arrays of the wrong size', () => {
    const t = cutTiles(groundBounds(BIG)).tiles[40];
    const fresh = tileMeshData(big, t, 2, [2, 4, 2, 2], noTint);
    const count = (fresh.nx + 1) * (fresh.nz + 1);
    const out = { positions: new Float32Array(count * 3).fill(9), normals: new Float32Array(count * 3), colors: new Float32Array(count * 3) };
    const m = tileMeshData(big, t, 2, [2, 4, 2, 2], noTint, null, out);
    expect(m.positions).toBe(out.positions);
    expect([...m.positions]).toEqual([...fresh.positions]);
    expect([...m.normals]).toEqual([...fresh.normals]);
    expect(() => tileMeshData(big, t, 1, [1, 1, 1, 1], noTint, null, out)).toThrow(/vertices/);
  });

  it('is never short of a mesh of any shape and step on a ride round the farm with jumps, building a few a frame, at default settings and with near and mid pushed out', () => {
    for (const layout of [LAYOUT, BIG]) {
      const bounds = groundBounds(layout);
      const { tiles, cols, rows } = cutTiles(bounds);
      for (const params of [{ ...P }, { ...P, near: 220, mid: 520 }]) {
        const sizes = tilePoolSizes(tiles, bounds, params);
        const keyOf = new Map();
        const inUse = new Map();
        const most = new Map();
        const c = { t: 0 };
        const free = (key) => sizes.get(key) - (inUse.get(key) ?? 0);
        const set = new TileSet(tiles, cols, rows, params, {
          now: () => c.t,
          canBuild: (tile, step) => keyOf.get(tile.id) === `${tileShape(tile)}@${step}` || free(`${tileShape(tile)}@${step}`) > 0,
          build(tile, step) {
            c.t += 1; // a millisecond a build, so a frame's 2 ms builds a couple, as in play
            const key = `${tileShape(tile)}@${step}`;
            const old = keyOf.get(tile.id);
            if (old === key) return;
            if (old) inUse.set(old, inUse.get(old) - 1);
            inUse.set(key, (inUse.get(key) ?? 0) + 1);
            most.set(key, Math.max(most.get(key) ?? 0, inUse.get(key)));
            keyOf.set(tile.id, key);
          },
        });
        set.prime(bounds.minX, bounds.minZ); // as the load does, round the spawn
        for (const [x, z] of ridePath(bounds)) set.update(x, z, 2);
        for (let i = 0; i < 2000 && set.waiting; i++) set.update(bounds.maxX - 20, bounds.minZ, 2);
        expect(set.waiting).toBe(0);
        for (const [key, n] of most) expect(n, key).toBeLessThanOrEqual(sizes.get(key));
        expect(most.get('64x64@1')).toBeGreaterThan(10); // the ride drew plenty at the finest step
      }
    }
  });
});

describe('the far tiles drawn as one mesh a region (#753)', () => {
  /** Each triangle as its three corners, rounded to the millimetre, sorted so the same triangle reads the same whichever mesh it is in. */
  const triangles = (positions, index, count = index.length) => {
    const out = [];
    for (let k = 0; k < count; k += 3) {
      const corners = [0, 1, 2].map((j) => [0, 1, 2].map((a) => Math.round(positions[index[k + j] * 3 + a] * 1000)).join(','));
      out.push(corners.sort().join(' '));
    }
    return out.sort();
  };

  it('cuts the ground into regions of 4 by 4 tiles, every tile in one', () => {
    const { tiles } = cutTiles(groundBounds(BIG));
    const regions = cutRegions(tiles);
    expect(regions.length).toBe(Math.ceil(Math.ceil(1400 / 64) / REGION_TILES) * Math.ceil(Math.ceil(1000 / 64) / REGION_TILES));
    expect(regions.reduce((n, r) => n + r.tiles.length, 0)).toBe(tiles.length);
    for (const r of regions) expect(r.tiles.length).toBeLessThanOrEqual(REGION_TILES * REGION_TILES);
  });

  it('has the same triangles as the tiles it is made from, with their edges snapped as they were', () => {
    const { tiles } = cutTiles(groundBounds(BIG));
    const region = cutRegions(tiles).find((r) => r.tiles.length === 16);
    // Half the region at 4 m and half at 8 m, so the 4 m ones along the line are snapped to the 8 m ones' edges.
    const stepOf = (t) => (t.tx % REGION_TILES < 2 ? 4 : 8);
    const parts = region.tiles.map((t) => {
      const step = stepOf(t);
      const side = (o) => Math.max(step, o === undefined ? step : o);
      const left = region.tiles.find((o) => o.tx === t.tx - 1 && o.tz === t.tz);
      const right = region.tiles.find((o) => o.tx === t.tx + 1 && o.tz === t.tz);
      return tileMeshData(big, t, step, [side(left && stepOf(left)), side(right && stepOf(right)), step, step], noTint);
    });
    const cap = regionCapacity(region, 4);
    const out = { positions: new Float32Array(cap.vertices * 3), normals: new Float32Array(cap.vertices * 3), colors: new Float32Array(cap.vertices * 3), index: new Uint16Array(cap.indices) };
    const r = mergeTileData(parts, out);
    expect(r.vertices).toBe(parts.reduce((n, p) => n + p.positions.length / 3, 0));
    expect(r.indices).toBe(parts.reduce((n, p) => n + p.index.length, 0));
    const own = parts.flatMap((p) => triangles(p.positions, p.index)).sort();
    expect(triangles(out.positions, out.index, r.indices)).toEqual(own);
    // Its normals and colours are the tiles' too, vertex for vertex.
    expect([...out.normals.subarray(0, parts[0].normals.length)]).toEqual([...parts[0].normals]);
    // The box round it holds every vertex.
    for (let i = 0; i < r.vertices * 3; i++) {
      expect(out.positions[i]).toBeGreaterThanOrEqual(r.min[i % 3]);
      expect(out.positions[i]).toBeLessThanOrEqual(r.max[i % 3]);
    }
  });

  it('refuses more than the region was made to hold', () => {
    const { tiles } = cutTiles(groundBounds(BIG));
    const region = cutRegions(tiles)[0];
    const part = tileMeshData(big, region.tiles[0], 2, [2, 2, 2, 2], noTint);
    const cap = regionCapacity({ tiles: [region.tiles[0]] }, 4);
    const out = { positions: new Float32Array(cap.vertices * 3), normals: new Float32Array(cap.vertices * 3), colors: new Float32Array(cap.vertices * 3), index: new Uint16Array(cap.indices) };
    expect(() => mergeTileData([part], out)).toThrow(/more than the region holds/);
  });

  /** A tile set over the big ground that records each merge: the region and which tiles it was told to draw as one. */
  const merging = (params = {}, opts = {}) => {
    const { tiles, cols, rows } = cutTiles(groundBounds(BIG));
    const merges = [];
    const c = { t: 0 };
    const set = new TileSet(tiles, cols, rows, { ...P, ...params }, {
      build: () => {},
      merge: (region, members) => {
        c.t += opts.mergeMs ?? 0;
        merges.push({ region, members });
      },
      now: () => c.t,
      ...opts,
    });
    return { set, merges, c };
  };
  const lastMerge = (merges) => {
    const by = new Map();
    for (const m of merges) by.set(m.region.id, m.members);
    return by;
  };

  it('draws every tile at 4 or 8 m in its region\'s mesh, and no finer one', () => {
    const { set, merges } = merging();
    set.prime(-200, -300, 1e6);
    const by = lastMerge(merges);
    let merged = 0;
    for (const r of set.regions) {
      const members = new Set((by.get(r.id) ?? []).map((t) => t.id));
      for (const t of r.tiles) {
        const step = set.built.get(t.id).step;
        expect(members.has(t.id), `tile ${t.id} at ${step} m`).toBe(step >= 4);
        if (members.has(t.id)) merged++;
      }
    }
    expect(merged).toBeGreaterThan(100);
    expect(set.stats().merged).toBe(merged);
  });

  it('merges a region again when one of its tiles is rebuilt, and leaves the rest', () => {
    const { set, merges } = merging();
    set.prime(-200, -300, 1e6);
    const primed = merges.length;
    // Come 300 m closer: the tiles that cross 400 or 800 m change detail, and only their regions (and their neighbours' edges') are merged again.
    for (let i = 0; i < 50 && (i === 0 || set.waiting); i++) set.update(100, -300, Infinity);
    expect(set.waiting).toBe(0);
    expect(merges.length - primed).toBeGreaterThan(0);
    expect(merges.length - primed).toBeLessThan(set.regions.length);
    // After it, each region's mesh is exactly its tiles drawn at 4 m or coarser now: one rebuilt finer has left it, one rebuilt coarser joined.
    const by = lastMerge(merges);
    let left = 0;
    for (const r of set.regions) {
      const members = new Set((by.get(r.id) ?? []).map((t) => t.id));
      for (const t of r.tiles) {
        const step = set.built.get(t.id).step;
        expect(members.has(t.id), `tile ${t.id} at ${step} m in region ${r.id}`).toBe(step >= 4);
        if (step < 4 && merges.slice(0, primed).some((m) => m.region === r && m.members.includes(t))) left++;
      }
    }
    expect(left).toBeGreaterThan(0); // the move did take tiles out of their regions' meshes
    // Standing still merges nothing more.
    merges.length = 0;
    set.update(100, -300, Infinity);
    expect(merges.length).toBe(0);
  });

  it('merges a few milliseconds a frame, never all of them in one, and one at least however long the building took', () => {
    const { set, merges } = merging({}, { mergeMs: 1 });
    for (const t of set.tiles) set.draw({ tile: t, want: { step: 8, edges: [8, 8, 8, 8] } });
    const frame = merges.length;
    set.update(-200, -300, 2);
    expect(merges.length - frame).toBeGreaterThanOrEqual(1);
    expect(merges.length - frame).toBeLessThanOrEqual(3);
    expect(set.waiting).toBeGreaterThan(0);
    for (let i = 0; i < 400 && set.waiting; i++) set.update(-200, -300, 2);
    expect(set.waiting).toBe(0);
  });

  it('leaves out a tile with a painting of its own, and takes it back when the painting goes', () => {
    const painted = new Set();
    const { set, merges } = merging({}, { canMerge: (t) => !painted.has(t.id) });
    set.prime(-200, -300, 1e6);
    const far = set.tiles.find((t) => set.built.get(t.id).step === 8);
    painted.add(far.id);
    set.touch(far);
    set.update(-200, -300, Infinity);
    expect(lastMerge(merges).get(set.regionOf.get(far.id).id).some((t) => t.id === far.id)).toBe(false);
    painted.delete(far.id);
    set.touch(far);
    set.update(-200, -300, Infinity);
    expect(lastMerge(merges).get(set.regionOf.get(far.id).id).some((t) => t.id === far.id)).toBe(true);
  });

  it('merges none at a merge step coarser than any, and every region again when it is tuned', () => {
    const { set, merges } = merging();
    set.prime(-200, -300, 1e6);
    merges.length = 0;
    set.params.mergeStep = 16;
    set.update(-200, -300, Infinity);
    expect(merges.length).toBe(set.regions.length);
    expect(merges.every((m) => m.members.length === 0)).toBe(true);
    expect(set.stats().merged).toBe(0);
  });
});
