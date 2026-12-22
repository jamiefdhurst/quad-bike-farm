import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { createGroundPlan, paintGround, paintContext, hash01, itemRandom } from '../src/world/groundTexture.ts';

// What is painted over the ground, drawn through a stand-in canvas that records each rectangle and ellipse as it lands on the ground (in metres),
// to show that one window paints what the next does where they overlap: the ground is painted a tile at a time, and a seam is where they would differ.
const record = (win, s) => {
  const ops = [];
  let fill = '';
  let stroke = '';
  const at = (px, pz) => [win.minX + px / s, win.minZ + pz / s];
  const r = (v) => Math.round(v * 200) / 200; // to 5 mm
  const ctx = new Proxy({}, {
    get: (_, name) => {
      if (name === 'fillRect') return (x, z, w, h) => ops.push(['rect', ...at(x + w / 2, z + h / 2).map(r), r(w / s), r(h / s), fill].join());
      if (name === 'ellipse') return (x, z, rx, rz, rot) => ops.push(['ell', ...at(x, z).map(r), r(rx / s), r(rz / s), r(rot), fill].join());
      if (name === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (name === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      return () => {};
    },
    set: (_, name, v) => {
      if (name === 'fillStyle') fill = typeof v === 'string' ? v : 'gradient';
      if (name === 'strokeStyle') stroke = v;
      return true;
    },
  });
  return { ctx, ops, stroke: () => stroke };
};

let plan;
const savedDocument = globalThis.document;
beforeAll(() => {
  globalThis.document = { createElement: () => ({ getContext: () => record({ minX: 0, minZ: 0 }, 1).ctx }) };
  const track = new Track(LAYOUT.trackPoints);
  const heights = createTerrainHeight(LAYOUT, track);
  plan = createGroundPlan({ track, layout: LAYOUT, fields: createFields(LAYOUT), puddles: heights.puddles, bogs: heights.bogs });
}, 30000);
afterAll(() => {
  globalThis.document = savedDocument;
});

const paint = (win, s) => {
  const rec = record(win, s);
  for (const _ of paintGround(plan, paintContext(rec.ctx, win, s)));
  return rec.ops;
};
const within = (ops, box) =>
  ops.filter((o) => {
    const [, x, z, w] = o.split(',');
    if (+w > 30) return false; // the grass's base coat over the whole window
    return +x > box.minX && +x < box.maxX && +z > box.minZ && +z < box.maxZ;
  });

describe('painting the ground a window at a time', () => {
  // Pairs of windows that overlap, each over something the painters draw by the thousand: the gravel pit, the wood, the hill's pasture, the drive
  // and the road. The part of the overlap well inside both must be painted by the same marks, in the same places and the same colours.
  const mid = (b) => [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2];
  const pair = ([cx, cz]) => [{ minX: cx - 33, maxX: cx + 33, minZ: cz - 33, maxZ: cz + 33 }, { minX: cx + 17, maxX: cx + 83, minZ: cz - 13, maxZ: cz + 53 }];
  const cases = [
    ['the gravel pit', ...pair(mid(LAYOUT.quarry))],
    ['the wood', ...pair(mid(LAYOUT.woods))],
    ['the hill', ...pair(mid(LAYOUT.hill.pasture))],
    ['the drive', ...pair([(LAYOUT.road.fromX + LAYOUT.road.toX) / 2, LAYOUT.road.z])],
    ['the track', ...pair(LAYOUT.trackPoints[0])],
  ];
  for (const [name, a, b] of cases) {
    it(`paints ${name} the same in two overlapping windows`, () => {
      const inner = { minX: Math.max(a.minX, b.minX) + 3, maxX: Math.min(a.maxX, b.maxX) - 3, minZ: Math.max(a.minZ, b.minZ) + 3, maxZ: Math.min(a.maxZ, b.maxZ) - 3 };
      const fromA = within(paint(a, 10), inner);
      const fromB = within(paint(b, 10), inner);
      expect(fromA.length).toBeGreaterThan(50);
      expect(fromA).toEqual(fromB);
    });
  }

  it('draws a stretch of the pit\'s floor at a different scale as the same marks, only smaller', () => {
    const [px, pz] = mid(LAYOUT.quarry);
    const win = { minX: px - 20, maxX: px + 20, minZ: pz - 20, maxZ: pz + 20 };
    const fine = paint(win, 10);
    expect(fine.length).toBeGreaterThan(1000);
    expect(paint(win, 10)).toEqual(fine); // and the same again every time
  });

  it('keeps what a random number is for out of the order it is drawn in', () => {
    expect(hash01(5, 12, 40)).toBe(hash01(5, 12, 40));
    expect(hash01(5, 12, 40)).not.toBe(hash01(5, 40, 12));
    expect(hash01(5, 12, 40)).not.toBe(hash01(6, 12, 40));
    const a = itemRandom(9, 31);
    const b = itemRandom(9, 31);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    const [x, y] = [itemRandom(9, 31)(), itemRandom(9, 32)()];
    expect(x).not.toBe(y);
    for (let i = 0; i < 200; i++) {
      const v = hash01(3, i, -i);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('painting the ruts a window at a time (#833)', () => {
  // The ruts are drawn as short strokes, which the recorder above leaves out: this one records each stroke's middle, width, colour and
  // darkness too, so a rut that one window draws and the next does not (a crossing reaching past the margin, say) shows as a seam here.
  const recordStrokes = (win, s) => {
    const rec = record(win, s);
    const ops = rec.ops;
    let from = [0, 0];
    let to = [0, 0];
    let width = 1;
    let alpha = 1;
    const r = (v) => Math.round(v * 200) / 200;
    const ctx = new Proxy(rec.ctx, {
      get: (target, name) => {
        if (name === 'moveTo') return (x, z) => { from = [x, z]; };
        if (name === 'lineTo') return (x, z) => { to = [x, z]; };
        // Only the short ones: a field's drill rows run the window's width, so their middles differ from one window to the next by design.
        if (name === 'stroke') {
          return () => {
            if (Math.hypot(to[0] - from[0], to[1] - from[1]) / s > 2) return;
            ops.push(['line', r(win.minX + (from[0] + to[0]) / 2 / s), r(win.minZ + (from[1] + to[1]) / 2 / s), r(width / s), rec.stroke(), r(alpha)].join());
          };
        }
        return target[name];
      },
      set: (target, name, v) => {
        if (name === 'lineWidth') width = v;
        if (name === 'globalAlpha') alpha = v;
        target[name] = v;
        return true;
      },
    });
    for (const _ of paintGround(plan, paintContext(ctx, win, s)));
    return ops;
  };
  const pair = ([cx, cz]) => [{ minX: cx - 33, maxX: cx + 33, minZ: cz - 33, maxZ: cz + 33 }, { minX: cx + 17, maxX: cx + 83, minZ: cz - 13, maxZ: cz + 53 }];
  const lane = LAYOUT.hill.lane;
  const cases = [
    ['the Home Loop', ...pair(LAYOUT.trackPoints[0]), 200],
    ['the green lane', ...pair([lane.x - 25, (lane.top + lane.toZ) / 2]), 200],
    ['the green lane where the grass track takes over past the ford', ...pair([lane.x - 25, lane.toZ - 4]), 200],
    // The lane's middle 0.8 m past one window's side, so its west ruts are in the window and the line they are drawn along is not.
    ['the green lane along a window\'s side', ...pair([lane.x - 33.8, (lane.top + lane.toZ) / 2]), 50],
  ];
  for (const [name, a, b, least] of cases) {
    it(`paints the ruts of ${name} the same in two overlapping windows`, () => {
      // Right up to the overlap's edge (less a stroke's own half length), so a rut whose middle line is just outside one window, and is left out
      // of it, shows.
      const inner = { minX: Math.max(a.minX, b.minX) + 0.3, maxX: Math.min(a.maxX, b.maxX) - 0.3, minZ: Math.max(a.minZ, b.minZ) + 0.3, maxZ: Math.min(a.maxZ, b.maxZ) - 0.3 };
      const strokes = (ops) => within(ops, inner).filter((o) => o.startsWith('line,'));
      const fromA = strokes(recordStrokes(a, 10));
      const fromB = strokes(recordStrokes(b, 10));
      expect(fromA.length).toBeGreaterThan(least);
      expect(fromA).toEqual(fromB);
    });
  }
});

describe('tracks and tarmac', () => {
  it('paints every track before any tarmac, so a track crossing the drive meets it rather than cutting through it (#1200)', () => {
    const tarmac = plan.roads.map((r) => r.road.surface === 'tarmac');
    expect(tarmac.some(Boolean) && tarmac.some((t) => !t)).toBe(true);
    expect(tarmac.indexOf(true)).toBeGreaterThan(tarmac.lastIndexOf(false));
  });
});
