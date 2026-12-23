import { describe, it, expect } from 'vitest';
import { LAYOUT } from '../src/world/layout.ts';
import { createWoods, woodsPlants, gladePatch, ashPatch } from '../src/world/woods.ts';
import { arableThornSpots } from '../src/world/woodsProps.ts';
import { createFields } from '../src/world/fields.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { createRandom } from '../src/core/random.ts';
import { paintWoodFloor } from './helpers/woodFloorPaint.js';

const woods = createWoods(LAYOUT);
const fields = createFields(LAYOUT);
const track = new Track(LAYOUT.trackPoints);
const heights = createTerrainHeight(LAYOUT, track);
const h = heights.heightAt;
const W = LAYOUT.woods;
const half = W.circuit.halfWidth;

/** The circuit's points at every metre round. */
const lap = () => Array.from({ length: Math.floor(woods.track.totalLength) }, (_, m) => woods.at(m));

describe('the wood through the north gate', () => {

  it('has its own circuit name, different from the home track', () => {
    expect(W.circuit.name).toBeTruthy();
    expect(W.circuit.name).not.toBe(LAYOUT.trackName);
    expect(woods.circuitName).toBe(W.circuit.name);
  });

  it('leaves the farm exactly as it was', () => {
    const flat = createTerrainHeight({ ...LAYOUT, woods: undefined }, track).heightAt;
    for (let x = -80; x <= 200; x += 7) for (let z = -80; z <= 80; z += 7) expect(h(x, z)).toBe(flat(x, z));
    for (let x = -80; x <= 80; x += 2) expect(h(x, -79.9)).toBe(flat(x, -79.9));
  });

  it('runs in over the gate with no step in the ground', () => {
    for (let x = -80; x <= 80; x += 4) expect(Math.abs(h(x, -80.2) - h(x, -79.8))).toBeLessThan(0.05);
    expect(Math.abs(woods.profile(W.gate.x, -80))).toBeLessThan(1e-9);
  });


  it('is hedged on its other three sides', () => {
    const lines = fields.hedges.filter((e) => e.z1 <= W.minZ + 0.1 || e.x1 === W.minX || e.x1 === W.maxX);
    expect(lines.length).toBeGreaterThanOrEqual(3);
  });

});

describe('the Hollow Run', () => {
  const pts = lap();

  it('stays inside the wood, clear of the hedges', () => {
    for (const p of pts) expect(woods.inWoods(p.x, p.z, half + 4)).toBe(true);
  });

  it('never crosses or runs close alongside itself', () => {
    let worst = Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      for (let j = i + 25; j < pts.length; j += 2) {
        if (pts.length - (j - i) < 25) continue;
        worst = Math.min(worst, Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z));
      }
    }
    expect(worst).toBeGreaterThan(half * 2 + 8);
  });

  it('has no bend a quad cannot take', () => {
    let tightest = Infinity;
    for (let m = 0; m < pts.length; m++) {
      const a = pts[(m - 4 + pts.length) % pts.length];
      const b = pts[m];
      const c = pts[(m + 4) % pts.length];
      const ab = Math.hypot(b.x - a.x, b.z - a.z);
      const bc = Math.hypot(c.x - b.x, c.z - b.z);
      const ac = Math.hypot(c.x - a.x, c.z - a.z);
      const area2 = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      if (area2 > 1e-6) tightest = Math.min(tightest, (ab * bc * ac) / (2 * area2));
    }
    expect(tightest).toBeGreaterThan(4.5);
  });

  it('is a different sort of lap from the home track: narrower, twistier, hillier', () => {
    expect(half).toBeLessThan(LAYOUT.trackHalfWidth);
    expect(woods.track.totalLength).toBeGreaterThan(450);
    let climb = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of pts) {
      const y = h(p.x, p.z);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    climb = hi - lo;
    expect(climb).toBeGreaterThan(2.5);
  });

  it('is not too steep to ride along, including over the whoops and up the swell', () => {
    let steepest = 0;
    for (let m = 1; m < pts.length; m++) steepest = Math.max(steepest, Math.abs(h(pts[m].x, pts[m].z) - h(pts[m - 1].x, pts[m - 1].z)));
    expect(steepest).toBeLessThan(0.4);
  });

  it('is bedded below the ground beside it, with a berm on the outside of its tight bends', () => {
    let berms = 0;
    for (const p of pts) {
      const bed = h(p.x, p.z);
      const beside = [h(p.x - p.tz * (half + 1.6), p.z + p.tx * (half + 1.6)), h(p.x + p.tz * (half + 1.6), p.z - p.tx * (half + 1.6))];
      if (Math.max(...beside) - bed > 0.35) berms++;
    }
    expect(berms).toBeGreaterThan(20);
  });

  it('has whoops on its first straight, each lifting the track by about their height', () => {
    expect(woods.whoops).toHaveLength(W.whoops.count);
    const without = createTerrainHeight({ ...LAYOUT, woods: { ...W, whoops: { ...W.whoops, count: 0 } } }, track).heightAt;
    for (const p of woods.whoops) expect(h(p.x, p.z) - without(p.x, p.z)).toBeCloseTo(W.whoops.rise, 1);
    const last = woods.whoops[woods.whoops.length - 1];
    expect(h(last.x + last.tx * 12, last.z + last.tz * 12) - without(last.x + last.tx * 12, last.z + last.tz * 12)).toBeCloseTo(0, 5);
  });

  it('is muddy underfoot, and has its bogs on the track', () => {
    for (const p of [pts[40], pts[300]]) expect(heights.mudAt(p.x, p.z)).toBeGreaterThan(0.7);
    expect(heights.bogs.length).toBe(LAYOUT.bogs.length + W.bogs.length);
    for (const b of woods.bogs) expect(woods.nearest(b.x, b.z).d).toBeLessThan(0.3);
  });


  it('has logs across the track that leave a gap to ride through', () => {
    expect(woods.logs).toHaveLength(W.logs.length);
    for (const l of woods.logs) {
      const reach = Math.abs(woods.nearest(l.x, l.z).d);
      expect(reach).toBeLessThan(half);
      // The log covers the far edge but not the whole width.
      expect(l.len).toBeLessThan(half * 2 - 1);
    }
  });
});

describe('the pond and the trees', () => {
  it('has a pond that holds water like the south one, clear of the track', () => {
    const p = woods.pond;
    expect(woods.waterAt(p.x, p.z)).toBe(1);
    expect(heights.puddleAt(p.x, p.z)).toBe(1);
    expect(woods.waterAt(p.x + p.rx * 1.2, p.z)).toBe(0);
    expect(woods.trackDistance(p.x, p.z) - p.rx).toBeGreaterThan(half);
    // Shin to knee deep at its edge, like the meadow's.
    expect(p.water).toBeLessThan(0.7);
  });

  it('plants the trees clear of the track, the pond and the bogs, and not too close together', () => {
    const { trees, bushes } = woodsPlants(woods, LAYOUT, createRandom(7), null);
    expect(trees.length).toBeGreaterThanOrEqual(W.trees * 0.9);
    expect(bushes.length).toBeGreaterThan(W.bushes * 0.8);
    for (const [x, z] of trees) {
      expect(woods.trackDistance(x, z)).toBeGreaterThan(half + 2.4);
      expect(woods.inWoods(x, z, 3)).toBe(true);
      expect(Math.hypot((x - woods.pond.x) / woods.pond.rx, (z - woods.pond.z) / woods.pond.rz)).toBeGreaterThan(1.4);
      for (const b of woods.bogs) expect(Math.hypot(x - b.x, z - b.z)).toBeGreaterThan(b.radius);
    }
    for (let i = 0; i < trees.length; i++) for (let j = i + 1; j < trees.length; j++) expect(Math.hypot(trees[i][0] - trees[j][0], trees[i][1] - trees[j][1])).toBeGreaterThan(5.9);
  });

  it('keeps the trees off the lead-in from the gate', () => {
    const { trees } = woodsPlants(woods, LAYOUT, createRandom(3), null);
    for (const [x, z] of trees) expect(Math.abs(x - W.gate.x) < half + 2.4 && z > W.maxZ - 24).toBe(false);
  });

});

describe('the wood thickened and mixed (#848)', () => {
  const M = W.mix;
  const first = woodsPlants(woods, LAYOUT, createRandom(7), null);
  const { trees, bushes, mix } = woodsPlants(woods, LAYOUT, createRandom(7), createRandom(11));
  const added = mix.trees;
  const ofKind = (k) => added.filter((t) => t.kind === k);

  it('deals the first oaks and bushes exactly as before, from the wood\'s own stream, and the mix after them from its own', () => {
    expect(trees).toEqual(first.trees);
    expect(bushes).toEqual(first.bushes);
    expect(first.mix).toBeNull();
    expect(woodsPlants(woods, LAYOUT, createRandom(7), createRandom(11)).mix).toEqual(mix);
  });

  it('adds more oaks, ash in patches, a birch stand, the beeches the layout asks for (none yet) and the snag', () => {
    expect(ofKind('oak').length).toBeGreaterThanOrEqual(M.oaks * 0.9);
    expect(ofKind('ash').length).toBeGreaterThanOrEqual(M.ash * 0.9);
    expect(ofKind('birch').length).toBe(M.birch);
    expect(ofKind('beech').length).toBe(M.beech);
    expect(ofKind('snag').length).toBe(M.snag);
    expect(trees.length + added.length).toBeGreaterThan(W.trees * 1.3);
    for (const a of ofKind('ash')) expect(ashPatch(a.x, a.z)).toBeGreaterThan(M.ashPatch);
  });

  it('plants them clear of the track, the pond and the bogs, and closer together than the first deal but never on top of one another', () => {
    const all = [...trees.map(([x, z]) => ({ x, z, kind: 'first' })), ...added];
    for (const t of added) {
      expect(woods.trackDistance(t.x, t.z)).toBeGreaterThan(half + 2.4);
      expect(woods.inWoods(t.x, t.z, 3)).toBe(true);
      expect(Math.hypot((t.x - woods.pond.x) / woods.pond.rx, (t.z - woods.pond.z) / woods.pond.rz)).toBeGreaterThan(1.4);
      for (const b of woods.bogs) expect(Math.hypot(t.x - b.x, t.z - b.z)).toBeGreaterThan(b.radius);
      for (const l of [...woods.logs, ...woods.deadwood]) expect(Math.hypot(t.x - l.x, t.z - l.z)).toBeGreaterThan(l.r + 0.5);
      expect(Math.abs(t.x - W.gate.x) < half + 2.4 && t.z > W.maxZ - 24).toBe(false);
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const d = Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z);
        expect(d).toBeGreaterThan(all[i].kind === 'birch' || all[j].kind === 'birch' ? M.standSpacing - 1e-6 : M.spacing - 1e-6);
      }
    }
  });

  it('stands no tree or shrub on a log: every trunk clear of the whole length of each log and branch', () => {
    // The distance to a log's axis, from end to end (`yaw` turns the log's +x, so it lies along (cos yaw, -sin yaw)), not to its middle.
    const offLog = (l, x, z) => {
      const ax = Math.cos(l.yaw);
      const az = -Math.sin(l.yaw);
      const along = Math.max(-l.len / 2, Math.min(l.len / 2, (x - l.x) * ax + (z - l.z) * az));
      return Math.hypot(x - (l.x + ax * along), z - (l.z + az * along));
    };
    const trunks = [
      ...trees.map(([x, z, s]) => ({ x, z, r: 0.32 * s })),
      ...added.map((t) => ({ x: t.x, z: t.z, r: 0.5 * t.s })),
      ...bushes.filter((_, i) => mix.bushKinds[i]).map(([x, z]) => ({ x, z, r: 0.35 })),
    ];
    const logs = [...woods.logs, ...woods.deadwood];
    expect(logs.length).toBeGreaterThan(0);
    for (const t of trunks) for (const l of logs) expect(offLog(l, t.x, t.z)).toBeGreaterThan(l.r + t.r);
  });

  it('keeps the glades: no new oak or ash where the glade pattern is low', () => {
    for (const t of [...ofKind('oak'), ...ofKind('ash')]) expect(gladePatch(t.x, t.z)).toBeGreaterThanOrEqual(M.glade);
  });

  it('stands the birches together in a glade, and the beeches with room round them', () => {
    const b = ofKind('birch');
    const cx = b.reduce((s, t) => s + t.x, 0) / b.length;
    const cz = b.reduce((s, t) => s + t.z, 0) / b.length;
    for (const t of b) expect(Math.hypot(t.x - cx, t.z - cz)).toBeLessThan(M.standRadius * 2);
    for (const beech of ofKind('beech')) {
      for (const [x, z] of trees) expect(Math.hypot(beech.x - x, beech.z - z)).toBeGreaterThanOrEqual(7);
    }
  });

  it('stands the snag beside the lead-in a way in from the gate, its woodpecker hole turned to face it', () => {
    const [s] = ofKind('snag');
    const off = woods.lineDistance(woods.leadIn, s.x, s.z);
    expect(off).toBeGreaterThanOrEqual(M.snagOff[0]);
    expect(off).toBeLessThanOrEqual(M.snagOff[1]);
    // The hole faces the model's +x, which a turn of `yaw` about the up axis sends to (cos yaw, -sin yaw): towards the lead-in, within a quarter turn.
    const ahead = { x: s.x + Math.cos(s.yaw) * off, z: s.z - Math.sin(s.yaw) * off };
    expect(woods.lineDistance(woods.leadIn, ahead.x, ahead.z)).toBeLessThan(off * 0.75);
  });

  it('grows hazel at the bush spots, holly where an oak\'s crown is over them, and nothing on a trunk', () => {
    expect(mix.bushKinds.length).toBe(bushes.length);
    const oaks = [...trees, ...ofKind('oak').map((t) => [t.x, t.z, t.s])];
    const kinds = { hazel: 0, holly: 0, none: 0 };
    mix.bushKinds.forEach((k, i) => {
      const [x, z] = bushes[i];
      kinds[k ?? 'none']++;
      if (k === 'holly') expect(oaks.some(([ox, oz, s]) => Math.hypot(ox - x, oz - z) < M.hollyReach * s)).toBe(true);
      if (k) for (const t of [...trees, ...added.map((a) => [a.x, a.z])]) expect(Math.hypot(t[0] - x, t[1] - z)).toBeGreaterThanOrEqual(1.8);
    });
    expect(kinds.hazel).toBeGreaterThan(bushes.length * 0.2);
    expect(kinds.holly).toBeGreaterThan(bushes.length * 0.2);
  });

  it('thickens the sides against arable with thorn, inside the wood and clear of the gates and the track', () => {
    const gates = [W.gate, W.backLane].filter(Boolean);
    const spots = arableThornSpots(woods, LAYOUT.boundaries, fields.kinds, gates, createRandom(5));
    expect(spots.length).toBeGreaterThan(20);
    for (const p of spots) {
      expect(woods.inWoods(p.x, p.z, 0.8)).toBe(true);
      expect(woods.trackDistance(p.x, p.z)).toBeGreaterThan(half + 3);
      for (const g of gates) expect(Math.hypot(g.x - p.x, g.z - p.z)).toBeGreaterThan(5);
    }
    const noArable = Object.fromEntries(Object.keys(fields.kinds).map((k) => [k, 'pasture']));
    expect(arableThornSpots(woods, LAYOUT.boundaries, noArable, gates, createRandom(5))).toEqual([]);
  });
});

describe('a wood with no outline: its floor (#985)', () => {
  // Hollow Wood is clipped to its outline (tests/woodMove.test.js); a wood with none is painted over its rectangle.
  const old = createWoods({ ...LAYOUT, woods: { ...LAYOUT.woods, outline: undefined } });
  const litter = (opts) => paintWoodFloor(old, opts).spots.filter((s) => s.litter);
  it('sets no clip and lays its leaf litter over the whole rectangle, every cell once, then every drift', () => {
    expect(old.outline).toBe(null);
    const r = old.rect;
    for (const fine of [true, false]) {
      const { spots, clips } = paintWoodFloor(old, { fine });
      expect(clips).toHaveLength(0);
      const ws = fine ? 0.5 : 2;
      const all = spots.filter((s) => s.litter);
      const cells = all.slice(0, Math.ceil((r.maxX - r.minX) / ws) * Math.ceil((r.maxZ - r.minZ) / ws));
      const seen = new Set(cells.map(({ x, z }) => `${Math.floor((x - r.minX) / ws)},${Math.floor((z - r.minZ) / ws)}`));
      expect(seen.size).toBe(cells.length);
      for (const { x, z } of cells) expect(x > r.minX && x < r.maxX + ws && z > r.minZ && z < r.maxZ + ws).toBe(true);
      expect(all.length - cells.length).toBe(fine ? 7000 : 0); // none of the drifts left out
    }
    expect(litter({ autumn: true }).length - litter().length).toBe(14000); // three times as many in autumn
  });
});
