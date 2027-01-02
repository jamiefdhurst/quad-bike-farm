import { describe, it, expect, beforeAll } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { Track } from '../src/world/track.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { createRandom } from '../src/core/random.ts';
import { createGroundPlan, planTrack, drawTrack, paintContext } from '../src/world/groundTexture.ts';

// The grass track's wear (#1646): wheel lines and the grass between them painted as ground worn by wheels, in short marks placed by where they are, never as a
// stripe drawn the length of the track, and the same whichever tile of the ground paints them.

const net = roadNetwork(LAYOUT);
const loop = net.road('boundaryTrack');
let fields;
let heights;
let plan;

beforeAll(() => {
  fields = createFields(LAYOUT);
  heights = createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints));
  plan = planTrack(loop, fields, createRandom(5), undefined, heights);
});

/** Every stroke and ellipse painted in `win` at 10 pixels a metre, as it lies on the ground in metres: { x, z, len, width, colour, alpha }. */
function paint(win, wear = plan) {
  const s = 10;
  const marks = [];
  const state = { fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1 };
  const saved = [];
  let path = [];
  let ell = null;
  const at = (x, z) => [win.minX + x / s, win.minZ + z / s];
  const add = (pts, width, colour) => {
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    marks.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, len: Math.hypot(x1 - x0, z1 - z0), width, colour, alpha: state.globalAlpha });
  };
  const known = {
    save: () => saved.push({ ...state }),
    restore: () => Object.assign(state, saved.pop()),
    beginPath: () => { path = []; ell = null; },
    moveTo: (x, z) => path.push(at(x, z)),
    lineTo: (x, z) => path.push(at(x, z)),
    stroke: () => path.length && add(path, state.lineWidth / s, state.strokeStyle),
    ellipse: (x, z, rx, rz) => { ell = [at(x, z), rx / s, rz / s]; },
    fill: () => ell && add([ell[0]], (ell[1] + ell[2]), state.fillStyle),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const ctx = new Proxy(state, { get: (t, k) => known[k] ?? t[k] ?? (() => {}), set: (t, k, v) => ((t[k] = v), true) });
  drawTrack(paintContext(ctx, win, s), loop, wear);
  return marks;
}
const round = (x, z, r = 30) => ({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
const rgb = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
const earthy = (m) => { const [r, g, b] = rgb(m.colour); return r > g && g > b && r < 150; };

describe('the grass track\'s wear (#1646)', () => {
  it('is painted in short marks: no stripe runs on down the track', () => {
    const p = net.pointAt('boundaryTrack', 1032);
    const marks = paint(round(p.x, p.z));
    expect(marks.length).toBeGreaterThan(500);
    expect(Math.max(...marks.map((m) => m.len))).toBeLessThan(2.5);
  });

  it('is the same in two windows that paint the same stretch', () => {
    for (const s of [60, 1032, 1405, 2400]) {
      const p = net.pointAt('boundaryTrack', s);
      const inner = round(p.x, p.z, 9);
      const inside = (marks) => marks.filter((m) => m.x > inner.minX && m.x < inner.maxX && m.z > inner.minZ && m.z < inner.maxZ)
        .map((m) => [m.x, m.z, m.len, m.width].map((v) => (Math.round(v * 200) / 200 + 0).toFixed(3)).concat(m.colour, m.alpha.toFixed(4)).join());
      const a = inside(paint({ minX: p.x - 33, maxX: p.x + 13, minZ: p.z - 31, maxZ: p.z + 15 }));
      const b = inside(paint({ minX: p.x - 13, maxX: p.x + 37, minZ: p.z - 17, maxZ: p.z + 41 }));
      expect(a.length, `${s}`).toBeGreaterThan(200);
      expect(a, `${s}`).toEqual(b);
    }
  });

  it('wanders in width and darkness down each wheel line, and has grass biting into the lines\' edges', () => {
    const p = net.pointAt('boundaryTrack', 1032);
    const marks = paint(round(p.x, p.z));
    // The wheel lines' earth, a metre of the track at a time (it runs straight down z there).
    const metres = new Map();
    for (const m of marks) if (earthy(m) && m.width > 0.15) metres.set(Math.floor(m.z), Math.max(metres.get(Math.floor(m.z)) ?? 0, m.width));
    const widths = [...metres.values()];
    expect(widths.length).toBeGreaterThan(40);
    expect(Math.max(...widths)).toBeGreaterThan(Math.min(...widths) * 1.5);
    expect(new Set(marks.filter(earthy).map((m) => m.colour)).size).toBeGreaterThan(6); // dry and pale to damp and dark
    // Grass laid over the lines' edges, after the last of their earth: about one for every 22 cm of each edge at most, so well over a hundred in 60 m.
    const last = marks.findLastIndex((m) => m.colour === 'rgba(52,39,26,0.85)'); // the lines' dark bottoms, laid with each stroke of them
    const bites = marks.slice(last + 1).filter((m) => !earthy(m) && m.width < 0.3);
    expect(bites.length).toBeGreaterThan(100);
  });

  it('tufts the grass between the lines and beside them in more than one tone, in patches', () => {
    const p = net.pointAt('boundaryTrack', 1032);
    const tufts = paint(round(p.x, p.z)).filter((m) => { const [r, g, b] = rgb(m.colour); return g >= r && g > b && m.width < 0.5; });
    expect(tufts.length).toBeGreaterThan(150);
    expect(new Set(tufts.map((m) => m.colour)).size).toBeGreaterThanOrEqual(3);
  });

  it('is barer where the ground is wet or steep (`plan.bare`)', () => {
    const mean = (pick) => { const v = plan.bare.filter((_, s) => pick(net.pointAt('boundaryTrack', s))); return v.reduce((a, b) => a + b, 0) / v.length; };
    expect(plan.bare.length).toBeGreaterThan(loop.length - 2);
    const wet = mean((p) => heights.mudAt(p.x, p.z) > 0.6);
    const pitch = (p) => Math.abs(heights.heightAt(p.x + p.tx, p.z + p.tz) - heights.heightAt(p.x - p.tx, p.z - p.tz)) / 2;
    const steep = mean((p) => pitch(p) > 0.25);
    const plain = mean((p) => heights.mudAt(p.x, p.z) < 0.05 && pitch(p) < 0.05);
    expect(wet).toBeGreaterThan(0.6);
    expect(steep).toBeGreaterThan(0.5);
    expect(plain).toBeLessThan(0.3);
  });

  it('is painted wider and darker where it is barer', () => {
    const p = net.pointAt('boundaryTrack', 1032);
    const win = round(p.x, p.z);
    const earth = (bare) => {
      const wheels = paint(win, { ...plan, bare: plan.bare.map(() => bare) }).filter((m) => earthy(m) && m.width > 0.15);
      const mean = (pick) => wheels.reduce((sum, m) => sum + pick(m), 0) / wheels.length;
      return { wide: mean((m) => m.width), pale: mean((m) => rgb(m.colour)[0]) };
    };
    const [dry, worn] = [earth(0), earth(1)];
    expect(worn.wide).toBeGreaterThan(dry.wide * 1.15);
    expect(worn.pale).toBeLessThan(dry.pale - 15);
  });

  it('covers what it crosses as well in the middle as beside it, so no drilled row of the field shows up it as a line', () => {
    const p = net.pointAt('boundaryTrack', 1032);
    const marks = paint(round(p.x, p.z, 12));
    /** The share of the ground that still shows through every mark `off` m from the middle line, down 16 m of it (the track runs straight down z there). */
    const shows = (off) => {
      let sum = 0;
      for (let z = p.z - 8; z < p.z + 8; z += 0.1) {
        sum += marks.reduce((t, m) => (Math.hypot(p.x + off - m.x, Math.max(0, Math.abs(z - m.z) - m.len / 2)) < m.width / 2 ? t * (1 - m.alpha * (rgb(m.colour)[3] ?? 1)) : t), 1);
      }
      return sum / 160;
    };
    for (let off = -0.4; off <= 0.4; off += 0.1) expect(shows(off), off.toFixed(1)).toBeLessThan(0.2);
  });

  it('wears the way to the moor gate no barer than it was: two faint ruts (#1648)', () => {
    const { roads } = createGroundPlan({ track: new Track(LAYOUT.trackPoints), layout: LAYOUT, fields, ground: heights });
    const bare = (id) => roads.find((r) => r.road.id === id).plan.bare;
    expect(bare('boundaryTrack').length).toBeGreaterThan(3000);
    expect(bare('moorWay')).toEqual([]);
  });

  it('draws no more of the plan\'s random numbers than it did', () => {
    let n = 0;
    const counted = (random) => () => { n++; return random(); };
    planTrack(loop, fields, counted(createRandom(5)), undefined, heights);
    const withGround = n;
    n = 0;
    planTrack(loop, fields, counted(createRandom(5)));
    expect(n).toBe(withGround);
    expect(n).toBe(836);
  });
});
