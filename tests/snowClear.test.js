import { describe, it, expect } from 'vitest';
import { SnowClear, DEFAULT_SNOW_CLEAR_PARAMS as P, pushLoad, packAfter, RIDGE_MAX } from '../src/world/snowClear.ts';
import { World } from '../src/world/world.ts';
import { DEFAULT_SURFACE_PARAMS } from '../src/world/surfaces.ts';

// Snow the blade clears (#1344): the strip under the blade, the ridge it throws up, and fresh snow filling it back in.

const bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
const make = () => new SnowClear({ bounds, params: { ...P } });
const WIDTH = 1.3;

/** Drives the blade along z from z0 to z1 at x = 0.5 (the middle of a cell), a quarter of a metre a step, as the game does. */
function push(g, { yaw = 0, cover = 0.8, z0 = -10, z1 = 10, x = 0.5 } = {}) {
  let last = { x, z: z0 };
  const out = { moved: 0, depths: [] };
  for (let z = z0 + 0.25; z <= z1 + 1e-9; z += 0.25) {
    const now = { x, z };
    const r = g.clearAlong(last, now, { width: WIDTH, yaw, cover });
    out.moved += r.moved;
    out.depths.push(r.depth);
    last = now;
  }
  return out;
}

/** The strip's width across x at z = 0, as the sum of how far each cell is cleared (metres of bare ground). */
const clearedAcross = (g) => {
  let sum = 0;
  for (let x = -5.5; x <= 5.5; x += 1) sum += g.clearedAt(g.index(x, 0.5));
  return sum * g.cell;
};

describe('the strip a snow blade clears', () => {
  it('drops the cover along the blade\'s path and not beside it', () => {
    const g = make();
    push(g);
    expect(g.coverAt(0.5, 0, 0.8)).toBeLessThan(0.8 * 0.2); // one pass leaves a thin dusting
    expect(g.coverAt(0.5, 0, 0.8)).toBeGreaterThan(0); // not bare
    expect(g.coverAt(-4.5, 0, 0.8)).toBeCloseTo(0.8, 5); // well off to one side, untouched
    expect(g.coverAt(5.5, 0, 0.8)).toBeCloseTo(0.8, 5);
    expect(g.coverAt(0.5, 15, 0.8)).toBeCloseTo(0.8, 5); // beyond where it stopped
    expect(g.coverAt(0.5, -15, 0.8)).toBeCloseTo(0.8, 5); // and before where it started
  });

  it('clears as much however fast the frames come', () => {
    const fine = make();
    push(fine);
    const coarse = make();
    coarse.clearAlong({ x: 0.5, z: -10 }, { x: 0.5, z: 10 }, { width: WIDTH, cover: 0.8 });
    expect(coarse.clearedAt(coarse.index(0.5, 0.5))).toBeCloseTo(fine.clearedAt(fine.index(0.5, 0.5)), 1);
  });

  it('takes more off on a second pass', () => {
    const g = make();
    push(g);
    const once = g.coverAt(0.5, 0, 0.8);
    push(g);
    expect(g.coverAt(0.5, 0, 0.8)).toBeLessThan(once);
  });

  it('clears a narrower strip with the blade angled', () => {
    const straight = make();
    push(straight);
    const angled = make();
    push(angled, { yaw: (25 * Math.PI) / 180 });
    expect(clearedAcross(angled)).toBeLessThan(clearedAcross(straight));
    expect(clearedAcross(straight)).toBeGreaterThan(1); // about the blade's 1.3 m, less what a pass leaves
  });

  it('does nothing with no snow on the ground, or standing still', () => {
    const g = make();
    expect(g.clearAlong({ x: 0, z: 0 }, { x: 0, z: 5 }, { width: WIDTH, cover: 0 }).moved).toBe(0);
    expect(g.clearAlong({ x: 0, z: 0 }, { x: 0, z: 0 }, { width: WIDTH, cover: 0.8 }).moved).toBe(0);
    expect(g.data).toBe(null); // and keeps no grid at all until it does
  });
});

describe('the ridge of pushed snow', () => {
  // Going +z the rider's left is +x (y up, so looking along +z, +x is on your left). With the blade's middle at x = 0.5 the strip runs about
  // 0.5 m either side of it, so the ridge lands in the cell beyond each edge: x 1 to 2 on the left, x -1 to 0 on the right.
  const left = (g) => g.ridgeAt(g.index(1.5, 0.5));
  const right = (g) => g.ridgeAt(g.index(-0.5, 0.5));
  const ANGLE = (25 * Math.PI) / 180;

  it('builds along the side the blade throws to', () => {
    const g = make();
    push(g, { yaw: ANGLE });
    expect(left(g)).toBeGreaterThan(0.3);
    expect(right(g)).toBe(0);
    const h = make();
    push(h, { yaw: -ANGLE });
    expect(right(h)).toBeGreaterThan(0.3);
    expect(left(h)).toBe(0);
    expect(g.ridgeAt(g.index(4.5, 0.5))).toBe(0); // not spread across the field
  });

  it('spills both ways from a straight blade', () => {
    const g = make();
    push(g);
    expect(left(g)).toBeGreaterThan(0.1);
    expect(right(g)).toBeGreaterThan(0.1);
  });

  it('is sized by how deep the snow was', () => {
    const deep = make();
    push(deep, { yaw: ANGLE, cover: 0.9 });
    const thin = make();
    push(thin, { yaw: ANGLE, cover: 0.3 });
    expect(left(deep)).toBeGreaterThan(left(thin) * 2);
    expect(left(deep)).toBeLessThanOrEqual(RIDGE_MAX);
    expect(deep.coverAt(1.5, 0, 0.9)).toBeGreaterThan(0.9); // deeper there than the field round it
  });

  it('holds the snow it moved, none made (a little is lost to the bytes, and the edge of the ridge scraped again counts twice)', () => {
    const g = make();
    const { moved } = push(g, { yaw: 0.4 });
    let ridge = 0;
    for (const i of g.touched) ridge += g.ridgeAt(i);
    const held = (ridge * g.cell * g.cell) / moved;
    expect(held).toBeGreaterThan(0.85);
    expect(held).toBeLessThanOrEqual(1.01);
  });
});

describe('fresh snow and the melt', () => {
  it('fills a cleared strip back in as it snows', () => {
    const g = make();
    push(g);
    const bare = g.coverAt(0.5, 0, 0.8);
    for (let t = 0; t < P.refillSeconds / 2; t += 0.1) g.update(0.1, 1, 0.8);
    const half = g.coverAt(0.5, 0, 0.8);
    expect(half).toBeGreaterThan(bare + 0.2);
    for (let t = 0; t < P.refillSeconds; t += 0.1) g.update(0.1, 1, 0.8);
    expect(g.coverAt(0.5, 0, 0.8)).toBeGreaterThan(0.7);
  });

  it('fills in at the game\'s own snowfall, frame by frame, in about refillSeconds over the snow falling', () => {
    const g = make();
    push(g);
    const i = g.index(0.5, 0.5);
    const start = g.clearedAt(i);
    for (let t = 0; t < 60; t += 1 / 60) g.update(1 / 60, 0.5, 0.8); // a minute of the snowing weather's half
    expect(g.clearedAt(i)).toBeCloseTo(start - (0.5 * 60) / P.refillSeconds, 2);
    for (let t = 0; t < (2 * P.refillSeconds) / 0.5; t += 1 / 60) g.update(1 / 60, 0.5, 0.8);
    expect(g.clearedAt(i)).toBe(0);
  });

  it('takes the ridge down as the cover melts a little each frame', () => {
    const g = make();
    push(g, { yaw: 0.4 });
    const i = g.index(1.5, 0.5);
    const ridge = g.ridgeAt(i);
    let cover = 0.8;
    for (let t = 0; t < 600; t += 1 / 60) g.update(1 / 60, 0, (cover = Math.max(0.2, cover - 0.6 / (600 * 60))));
    expect(g.ridgeAt(i)).toBeCloseTo((ridge * 0.2) / 0.8, 2);
  });

  it('stays cleared while no snow falls', () => {
    const g = make();
    push(g);
    const bare = g.coverAt(0.5, 0, 0.8);
    for (let t = 0; t < 60; t += 0.1) g.update(0.1, 0, 0.8);
    expect(g.coverAt(0.5, 0, 0.8)).toBeCloseTo(bare, 5);
  });

  it('takes the ridge down with the melt, and wipes it all once the snow has gone', () => {
    const g = make();
    push(g, { yaw: 0.4 });
    const ridge = g.ridgeAt(g.index(1.5, 0.5));
    g.update(1, 0, 0.8);
    g.update(1, 0, 0.4);
    expect(ridge).toBeGreaterThan(0.3);
    expect(g.ridgeAt(g.index(1.5, 0.5))).toBeLessThan(ridge * 0.7);
    g.update(1, 0, 0);
    expect(g.touched.size).toBe(0);
    expect(g.coverAt(0.5, 0, 0.5)).toBe(0.5); // fresh snow on another day lies even
  });
});

describe('the grip under each wheel', () => {
  it('grips better on the cleared strip than in the snow beside it, and worse on the ridge', () => {
    const g = make();
    push(g, { yaw: 0.4 });
    const fields = { tarmacAt: () => 0, stubbleAt: () => 0, stoneAt: () => 0, woods: [] };
    const world = { surfaceParams: { ...DEFAULT_SURFACE_PARAMS }, fields, lie: fields, wet: 0, weather: { cover: 0.8 }, snowCoverAt: (x, z) => g.coverAt(x, z, 0.8) };
    const feel = (x) => World.prototype.surfaceFeelAt.call(world, x, 0).grip;
    expect(feel(0.5)).toBeGreaterThan(feel(-4.5)); // the strip against the untouched snow
    expect(feel(1.5)).toBeLessThan(feel(-4.5)); // the ridge, deeper than the field
    delete world.snowCoverAt; // no grid: the day's cover everywhere, as before
    expect(feel(0.5)).toBe(feel(-4.5));
  });
});

describe('the console\'s clearing and the yard\'s share', () => {
  it('clears a circle and fills it all in again', () => {
    const g = make();
    expect(g.shareCleared(0, 0, 10)).toBe(0);
    g.clearCircle(0, 0, 10);
    expect(g.shareCleared(0, 0, 10)).toBeGreaterThan(0.85);
    expect(g.coverAt(20, 20, 0.8)).toBe(0.8);
    g.fill();
    expect(g.shareCleared(0, 0, 10)).toBe(0);
  });

  it('marks the rows that changed for the view', () => {
    const g = make();
    g.clearAlong({ x: 0.5, z: 0 }, { x: 0.5, z: 3 }, { width: WIDTH, cover: 0.8 });
    const d = g.takeDirty();
    expect(d.r0).toBeLessThanOrEqual(g.index(0.5, 0) / g.cols);
    expect(d.r1).toBeGreaterThanOrEqual(Math.floor(g.index(0.5, 2.5) / g.cols));
    expect(g.takeDirty()).toBe(null);
  });
});

describe('what pushing asks of the engine and the blade', () => {
  it('loads the engine by how deep the snow is and how fast it goes', () => {
    expect(pushLoad(0.9, 3)).toBeGreaterThan(pushLoad(0.3, 3));
    expect(pushLoad(0.9, 3)).toBeGreaterThan(pushLoad(0.9, 1));
    expect(pushLoad(0, 3)).toBe(0);
    expect(pushLoad(0.9, 0)).toBe(0);
  });

  it('packs snow on the face while it pushes and sheds it once it is raised', () => {
    let pack = 0;
    for (let t = 0; t < 10; t += 0.1) pack = packAfter(pack, 0.1, { depth: 0.8, pushing: true });
    expect(pack).toBeGreaterThan(0.6);
    const held = packAfter(pack, 5, { depth: 0, pushing: false });
    expect(held).toBe(pack); // stopped with it down, it stays
    let off = pack;
    for (let t = 0; t < P.shedSeconds + 0.2; t += 0.1) off = packAfter(off, 0.1, { raised: true });
    expect(off).toBe(0);
    let thin = 0;
    for (let t = 0; t < 30; t += 0.1) thin = packAfter(thin, 0.1, { depth: 0.2, pushing: true });
    expect(thin).toBeLessThan(0.3); // a little snow never fills the face
  });
});

describe('the share of a set of cells cleared (#1346)', () => {
  it('lists a circle\'s and a rectangle\'s cells and averages how far they are cleared', () => {
    const g = make();
    const rect = g.cellsInRect(0, 10, -3, 3);
    expect(rect.length).toBe(60);
    expect(g.shareOf(rect)).toBe(0); // no grid yet
    g.clearCircle(0, 0, 3, 1);
    const circle = g.cellsInCircle(0, 0, 3);
    expect(g.shareOf(circle)).toBe(1);
    expect(g.shareOf(rect)).toBeGreaterThan(0);
    expect(g.shareOf(rect)).toBeLessThan(0.3);
    expect(g.shareOf([])).toBe(0);
  });
});
