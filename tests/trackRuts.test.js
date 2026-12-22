import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { createGroundPlan, paintGround, paintContext } from '../src/world/groundTexture.ts';
import { dealRuts, trackRuts, rutsAt, crossingAt, UNDEALT_RUT_SEED, laneRuts, laneRutSpan, inLaneRut, LANE_RUT_WIDE } from '../src/world/trackRuts.ts';

// The Home Loop's and the green lane's ruts are painted into the ground (#833). Jamie found them repeating like a tiled texture: two stripes the
// same width, darkness and gap all the way round. Two stretches of a track 50 m apart are painted through a stand-in canvas that records every
// stroke and dab in metres, and the ruts each draws are measured across the track: where the pair runs, how far apart its wheels are, how dark
// each wheel is and how wide. Stretches that draw the same ruts match on all four.

/** A stand-in canvas over `win` at `s` pixels a metre, recording each stroke's points and each ellipse as { x, z, width, colour, alpha }. */
const record = (win, s) => {
  const marks = [];
  const state = { fill: '', stroke: '', width: 1, alpha: 1 };
  const saved = [];
  let path = [];
  const at = (px, pz) => [win.minX + px / s, win.minZ + pz / s];
  const ctx = new Proxy({}, {
    get: (_, name) => {
      if (name === 'save') return () => saved.push({ ...state });
      if (name === 'restore') return () => Object.assign(state, saved.pop());
      if (name === 'beginPath') return () => { path = []; };
      if (name === 'moveTo' || name === 'lineTo') return (px, pz) => path.push(at(px, pz));
      if (name === 'stroke') return () => { for (const [x, z] of path) marks.push({ x, z, width: state.width / s, colour: state.stroke, alpha: state.alpha }); };
      if (name === 'ellipse') return (px, pz, rx, rz, rot) => {
        const [x, z] = at(px, pz);
        path = [];
        marks.push({ x, z, width: 2 * Math.max(Math.abs(rx * Math.cos(rot)), Math.abs(rz * Math.sin(rot))) / s, colour: state.fill, alpha: state.alpha, ell: true });
      };
      if (name === 'createRadialGradient' || name === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (name === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (name === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      return () => {};
    },
    set: (_, name, v) => {
      if (name === 'fillStyle') state.fill = typeof v === 'string' ? v : 'gradient';
      if (name === 'strokeStyle') state.stroke = typeof v === 'string' ? v : 'gradient';
      if (name === 'lineWidth') state.width = v;
      if (name === 'globalAlpha') state.alpha = v;
      return true;
    },
  });
  return { ctx, marks };
};

/** [r, g, b, a] of a CSS colour as the painters write them ('#3b2c1c' or 'rgba(60,45,28,0.8)'), or null for anything else. */
const rgba = (c) => {
  if (/^#[0-9a-f]{6}$/i.test(c)) return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(1);
  const m = /^rgba?\(([^)]+)\)$/.exec(c);
  if (!m) return null;
  const v = m[1].split(',').map(Number);
  return [v[0], v[1], v[2], v[3] ?? 1];
};
/** A rut's mark: bare earth (red over green over blue, browner than any grass), narrower than a metre: not the track's whole worn band. */
const rutMark = (m) => {
  const c = rgba(m.colour);
  return !!c && c[0] > c[1] && c[1] > c[2] && c[0] - c[2] > 25 && c[0] < 135 && m.width < 0.95;
};

let plan;
let loop;
let lane;
const savedDocument = globalThis.document;
beforeAll(() => {
  globalThis.document = { createElement: () => ({ getContext: () => record({ minX: 0, minZ: 0 }, 1).ctx }) };
  const track = new Track(LAYOUT.trackPoints);
  const heights = createTerrainHeight(LAYOUT, track);
  const fields = createFields(LAYOUT);
  plan = createGroundPlan({ track, layout: LAYOUT, fields, puddles: heights.puddles, bogs: heights.bogs });
  loop = track;
  lane = fields.hill.lane;
}, 30000);
afterAll(() => {
  globalThis.document = savedDocument;
});

/** The marks painted in a 14 m window round (x, z), the fine speckle left off so only the tracks' own lines and dabs are left. */
const paintAround = (x, z) => {
  const win = { minX: x - 7, maxX: x + 7, minZ: z - 7, maxZ: z + 7 };
  const rec = record(win, 10);
  for (const _ of paintGround(plan, paintContext(rec.ctx, win, 10, { fine: false })));
  return rec.marks;
};

/**
 * The ruts of a stretch 8 m long, measured across it: `marks` in (along, across) metres from the stretch's middle. `centre` is where the pair
 * runs, `gap` how far apart its two wheels are, `balance` how much of the rut is on the left (0.5 even, 1 a right wheel dry) and `width` the
 * mean width of a rut's mark, each weighted by how wide and how dark the mark is.
 */
const measure = (marks) => {
  const ruts = marks.filter((m) => Math.abs(m.along) < 4 && Math.abs(m.across) < 2.2 && rutMark(m));
  const weight = (m) => m.width * m.alpha * rgba(m.colour)[3];
  const total = ruts.reduce((t, m) => t + weight(m), 0);
  const centre = ruts.reduce((t, m) => t + m.across * weight(m), 0) / total;
  const left = ruts.filter((m) => m.across < centre);
  const right = ruts.filter((m) => m.across >= centre);
  const mean = (list) => list.reduce((t, m) => t + m.across * weight(m), 0) / Math.max(1e-9, list.reduce((t, m) => t + weight(m), 0));
  return {
    count: ruts.length,
    centre,
    gap: right.length && left.length ? mean(right) - mean(left) : 0,
    balance: left.reduce((t, m) => t + weight(m), 0) / total,
    width: ruts.reduce((t, m) => t + m.width * weight(m), 0) / total,
  };
};
/** Whether two stretches' ruts are the same to within what an eye could tell at the saddle: 5 cm of line or gap, a tenth of balance, 3 cm wide. */
const same = (a, b) => Math.abs(a.centre - b.centre) < 0.05 && Math.abs(a.gap - b.gap) < 0.05 && Math.abs(a.balance - b.balance) < 0.1 && Math.abs(a.width - b.width) < 0.03;

/** The loop's stretch `s` metres round it: its ruts measured along and across its own line. */
const loopStretch = (s) => {
  const p = loop.sample(s / loop.totalLength);
  const marks = paintAround(p.x, p.z).map((m) => {
    const dx = m.x - p.x;
    const dz = m.z - p.z;
    // Across is to the left of the way round, as the painter offsets it: (-tz, tx).
    return { ...m, along: dx * p.tx + dz * p.tz, across: -dx * p.tz + dz * p.tx };
  });
  return measure(marks);
};
/** The green lane's stretch `s` metres down from its gate. */
const laneStretch = (s) => {
  const z = lane.top + s;
  return measure(paintAround(lane.x, z).map((m) => ({ ...m, along: m.z - z, across: m.x - lane.x })));
};

describe('the ruts along a track (#833)', () => {
  it('draws different ruts on two stretches of the Home Loop 50 m apart, all the way round', () => {
    const pairs = [];
    for (let s = 10; s + 50 < loop.totalLength; s += 45) pairs.push([s, s + 50]);
    expect(pairs.length).toBeGreaterThan(6);
    for (const [a, b] of pairs) {
      const ra = loopStretch(a);
      const rb = loopStretch(b);
      expect(ra.count, `ruts painted ${a} m round`).toBeGreaterThan(5);
      expect(rb.count, `ruts painted ${b} m round`).toBeGreaterThan(5);
      expect(same(ra, rb), `${a} m and ${b} m round: ${JSON.stringify([ra, rb])}`).toBe(false);
    }
  });

  it('draws different ruts on two stretches of the green lane 50 m apart', () => {
    for (const [a, b] of [[10, 60], [30, 80], [60, 110]]) {
      const ra = laneStretch(a);
      const rb = laneStretch(b);
      expect(ra.count).toBeGreaterThan(5);
      expect(same(ra, rb), `${a} m and ${b} m down: ${JSON.stringify([ra, rb])}`).toBe(false);
    }
  });

  it('paints one pair down the green lane where the boundary track runs in it, not the lane\'s and the track\'s both', () => {
    const z = lane.top + 100;
    const across = paintAround(lane.x, z).filter((m) => Math.abs(m.z - z) < 4 && Math.abs(m.x - lane.x) < 2.2 && rutMark(m));
    expect(across.length).toBeGreaterThan(5);
    expect(across.filter((m) => m.colour === 'rgba(92,72,48,0.8)')).toEqual([]); // the boundary track's ruts' colour
  });
});

describe('the ruts dealt from the farm\'s seed (#833)', () => {
  const loopLine = (seed) => trackRuts(dealRuts(LAYOUT, seed).rutSeed, 'loop', loop.totalLength, { closed: true, room: LAYOUT.trackHalfWidth });
  const range = (values) => Math.max(...values) - Math.min(...values);
  const along = (line, every = 1) => Array.from({ length: Math.floor(line.length / every) }, (_, i) => rutsAt(line, i * every));

  it('changes where the pair runs, its gap, each wheel\'s depth and width along the loop, with a wheel dry and a line crossing in places', () => {
    for (const seed of [1, 2, 3, 40, 9001]) {
      const line = loopLine(seed);
      const here = along(line);
      expect(range(here.map((r) => r.centre)), `seed ${seed}: where the pair runs`).toBeGreaterThan(0.25);
      expect(range(here.map((r) => r.gap)), `seed ${seed}: the gap`).toBeGreaterThan(0.35);
      expect(range(here.map((r) => r.wheels[0].depth)), `seed ${seed}: how deep`).toBeGreaterThan(0.4);
      expect(range(here.map((r) => r.wheels[1].width)), `seed ${seed}: how wide`).toBeGreaterThan(0.12);
      expect(here.some((r) => Math.min(r.wheels[0].depth, r.wheels[1].depth) < 0.1), `seed ${seed}: a wheel dry`).toBe(true);
      expect(here.filter((_, i) => crossingAt(line, i)).length, `seed ${seed}: metres crossed`).toBeGreaterThan(10);
      // Every rut keeps inside the track's worn earth.
      for (const r of here) for (const w of r.wheels) expect(Math.abs(w.off) + w.width / 2).toBeLessThan(LAYOUT.trackHalfWidth);
    }
  });

  it('gives the green lane a gap that changes and a wheel that runs dry, on any farm', () => {
    const hill = createFields(LAYOUT).hill;
    for (const seed of [1, 2, 3, 40, 9001]) {
      const line = trackRuts(dealRuts(LAYOUT, seed).rutSeed, 'lane', hill.lane.toZ - hill.lane.top, { room: hill.lane.halfWidth });
      const here = along(line, 0.5);
      expect(range(here.map((r) => r.gap)), `seed ${seed}`).toBeGreaterThan(0.2);
      expect(here.some((r) => Math.min(r.wheels[0].depth, r.wheels[1].depth) < 0.1), `seed ${seed}: a wheel dry`).toBe(true);
    }
  });

  it('deals the same ruts to a farm every time it is loaded, and other ruts to another farm', () => {
    const a = along(loopLine(7), 5);
    expect(along(loopLine(7), 5)).toEqual(a);
    expect(along(loopLine(8), 5)).not.toEqual(a);
    expect(trackRuts(undefined, 'loop', 100)).toEqual(trackRuts(UNDEALT_RUT_SEED, 'loop', 100));
  });

  it('runs the loop\'s ruts on round into their start with no step', () => {
    const line = loopLine(5);
    const end = rutsAt(line, line.length - 0.001);
    const start = rutsAt(line, 0.001);
    expect(end.centre).toBeCloseTo(start.centre, 2);
    expect(end.gap).toBeCloseTo(start.gap, 2);
    end.wheels.forEach((w, k) => {
      expect(w.off).toBeCloseTo(start.wheels[k].off, 2);
      expect(w.depth).toBeCloseTo(start.wheels[k].depth, 2);
    });
  });

  it('leaves the ground\'s shape, its puddles and its bogs as they were: only the paint changes', () => {
    const dealt = dealRuts(LAYOUT, 12345);
    const before = createTerrainHeight(LAYOUT, loop);
    const after = createTerrainHeight(dealt, loop);
    expect(after.puddles).toEqual(before.puddles);
    expect(after.bogs).toEqual(before.bogs);
    for (let i = 0; i < loop.points.length; i += 7) {
      const [x, z] = loop.points[i];
      for (const off of [-3, 0, 3]) expect(after.heightAt(x + off, z - off)).toBe(before.heightAt(x + off, z - off));
    }
    for (let z = lane.top; z < lane.toZ; z += 5) expect(after.heightAt(lane.x + 0.7, z)).toBe(before.heightAt(lane.x + 0.7, z));
    // and nothing of the layout but the one number
    expect(Object.keys(dealt).filter((k) => !(k in LAYOUT))).toEqual(['rutSeed']);
  });

  it('keeps a line crossing over inside the track, never up its bank', () => {
    const hill = createFields(LAYOUT).hill;
    for (const seed of [1, 2, 3, 40, 9001]) {
      for (const [line, room, wide] of [[loopLine(seed), LAYOUT.trackHalfWidth, 1], [laneRuts(seed, hill), hill.lane.halfWidth, LANE_RUT_WIDE]]) {
        for (let s = 0; s < line.length; s += 0.5) {
          for (const w of crossingAt(line, s) ?? []) expect(Math.abs(w.off) + (w.width * wide) / 2, `seed ${seed}, ${s} m`).toBeLessThan(room);
        }
      }
    }
  });

  it('lets a line cross right over on the grass track, within its worn band', () => {
    const grass = plan.roads.filter((r) => r.road.surface === 'grass');
    expect(grass.length).toBeGreaterThan(0);
    for (const { road, plan: p } of grass) {
      const sweeps = p.ruts.crossings.map((c) => Math.abs(c.to - c.from));
      expect(Math.max(...sweeps), road.id).toBeGreaterThan(0.8);
      for (const c of p.ruts.crossings) expect(Math.max(Math.abs(c.from), Math.abs(c.to)) + 0.45, road.id).toBeLessThan(road.halfWidth + 0.4);
    }
  });

  it('grows the green lane\'s tussocks up the crown and on the banks, out of the ruts the farm was dealt', () => {
    const hill = createFields(LAYOUT).hill;
    const [from] = laneRutSpan(hill);
    for (const seed of [1, 40]) {
      const line = laneRuts(seed, hill);
      let inRut = 0;
      let onCrown = 0;
      for (let s = 2; s < line.length - 2; s += 3) {
        const here = rutsAt(line, s);
        const deep = here.wheels.filter((w) => w.depth > 0.3);
        // where the farm's ruts run (the lane runs along +z, so a wheel `off` to its left is at lane.x - off)
        for (const w of deep) if (inLaneRut(line, hill, hill.lane.x - w.off, from + s)) inRut++;
        if (!crossingAt(line, s) && inLaneRut(line, hill, hill.lane.x - here.centre, from + s)) onCrown++;
      }
      expect(inRut, `seed ${seed}`).toBeGreaterThan(40);
      expect(onCrown, `seed ${seed}`).toBe(0);
      expect(inLaneRut(line, hill, hill.lane.x + hill.lane.halfWidth - 0.05, from + 30), `seed ${seed}: the bank`).toBe(false);
    }
  });
});
