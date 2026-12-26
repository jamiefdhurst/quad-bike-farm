import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne, heights, fields } from './helpers/pitHillWood.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { Parts } from '../src/world/parts.ts';
import { createRiver } from '../src/world/river.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { wireFenceRun } from '../src/world/kits/fencing.ts';
import { brookEdgeRuns } from '../src/world/brookEdge.ts';
import { GroundGrid } from '../src/world/groundTiles.ts';
import { LANE_BRIDGE_WALL, bridgePier } from '../src/world/brook.ts';
import { riversidePlaces, fenceStretches } from '../src/world/riverPlaces.ts';
import { LANDMARK_TRUNK } from '../src/world/fieldLandmarks.ts';

// The brook's stock fence (#1535), walked as the game builds it: every post, strand, staple and strut `buildHill` puts into its meshes.

const brook = heights.brook;
const roads = roadNetwork(LAYOUT);
const { fence } = riversidePlaces(LAYOUT, brook, { roads });
const stretches = fenceStretches(fence);
const lane = LAYOUT.publicLane;
const ground = (x, z) => heights.heightAt(x, z);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

let posts;
let strands;
let staples;
let struts;
let group;

/** A post, strand or staple as it was put in: its box, and for a strand its two ends (the middle of each). */
function measured(geo) {
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  return { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, foot: min.y, top: max.y, wide: Math.max(max.x - min.x, max.z - min.z), tall: max.y - min.y };
}

/** A strand's two ends: the middles of its vertices at either end of the way it runs. */
function endsOf(geo, ux, uz) {
  const p = geo.getAttribute('position');
  const along = Array.from({ length: p.count }, (_, i) => p.getX(i) * ux + p.getZ(i) * uz);
  return [Math.min(...along), Math.max(...along)].map((s) => {
    const at = along.flatMap((v, i) => (Math.abs(v - s) < 0.01 ? [[p.getX(i), p.getY(i), p.getZ(i)]] : []));
    return [0, 1, 2].map((k) => at.reduce((t, v) => t + v[k], 0) / at.length);
  });
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const added = [];
  const rods = [];
  const [add, rod] = [Parts.prototype.add, Parts.prototype.rod];
  let inRod = false;
  vi.spyOn(Parts.prototype, 'add').mockImplementation(function (material, geo, ...at) {
    add.call(this, material, geo, ...at);
    if (!inRod) added.push({ material, geo });
    return this;
  });
  vi.spyOn(Parts.prototype, 'rod').mockImplementation(function (material, a, b, r, ...rest) {
    rods.push({ material, a, b, r });
    inRod = true;
    rod.call(this, material, a, b, r, ...rest);
    inRod = false;
    return this;
  });
  const { scene } = buildOne('buildHill');
  vi.restoreAllMocks();
  group = scene.children.find((o) => o.name === 'brookFence');
  const used = new Set(group.children.map((m) => m.material));
  const mine = added.filter((a) => used.has(a.material)).map((a) => ({ ...a, ...measured(a.geo) }));
  posts = mine.filter((a) => a.tall > 1);
  staples = mine.filter((a) => a.wide < 0.03);
  strands = mine.filter((a) => a.wide > 0.5 && a.tall < 1);
  struts = rods.filter((r) => used.has(r.material));
});
afterAll(() => vi.unstubAllGlobals());

const strainers = () => posts.filter((p) => p.wide > 0.15);
const lines = () => posts.filter((p) => p.wide <= 0.15);
/** The post nearest (x, z), and how far its middle is. */
const nearest = (list, x, z) => list.map((p) => ({ p, d: Math.hypot(p.x - x, p.z - z) })).sort((a, b) => a.d - b.d)[0];

describe('the brook\'s stock fence, as built (#1535)', () => {
  it('has a straining post at each end of every run and at every turn', () => {
    expect(stretches.length).toBeGreaterThan(10);
    for (const ends of stretches) for (const [x, z] of ends) expect(nearest(strainers(), x, z).d, `the end at ${x}, ${z}`).toBeLessThan(0.03);
  });

  it('has no alder\'s trunk within a metre of it, nor in the water (#2299)', () => {
    const { trees } = LAYOUT.fieldLandmarks.find((l) => l.kind === 'brookAlders');
    expect(trees).toHaveLength(6);
    for (const t of trees) {
      const off = Math.min(...stretches.map(([a, b]) => {
        const long = apart(a, b);
        const f = Math.max(0, Math.min(1, ((t[0] - a[0]) * (b[0] - a[0]) + (t[1] - a[1]) * (b[1] - a[1])) / long ** 2));
        return apart(t, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }));
      expect(off - LANDMARK_TRUNK.brookAlders, `the alder at ${t}`).toBeGreaterThan(1);
      expect(Math.abs(t[1] - brook.zAt(t[0])), `the alder at ${t}`).toBeGreaterThan(brook.halfAt(t[0]) - 0.1);
    }
  });

  it('stands each end against what it comes to, but at the ford and the one gap half-way', () => {
    const river = createRiver(LAYOUT, brook);
    const gatePosts = river.hurdles(fields.gateways).map((h) => [h.x, h.z - h.half]);
    const pier = bridgePier(lane, brook.zAt(lane.x), -1, -1);
    const met = [];
    stretches.forEach(([a, b], i) => {
      for (const [end, next] of [[a, stretches[i - 1]?.[1]], [b, stretches[i + 1]?.[0]]]) {
        if (next && apart(end, next) < 0.01) continue; // a turn: the next run starts at the same post
        const gate = gatePosts.find((g) => Math.abs(end[1] - g[1]) < 0.05 && Math.abs(Math.abs(end[0] - g[0]) - 0.13 - 0.09) < 0.03);
        if (gate) met.push('gate');
        else if (Math.abs(end[1] - pier.z) < 0.05 && Math.abs(pier.x - pier.base - 0.09 - end[0]) < 0.03) met.push('bridge');
        else if (next && apart(end, next) < 5.5) met.push('opening');
        else met.push(`nothing at ${end}`);
      }
    });
    expect(met).toEqual(['gate', 'opening', 'opening', 'opening', 'opening', 'gate', 'gate', 'bridge']);
    const openings = stretches.slice(1).map(([a], i) => [stretches[i][1], a]).filter(([a, b]) => apart(a, b) > 1);
    expect(openings.filter(([a, b]) => Array.from({ length: 21 }, (_, k) => k / 20).some((t) => roads.surfaceAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))).length, 'one is the track\'s ford').toBe(1);
  });

  it('has round posts of a stock fence\'s sizes, 3 m apart or less', () => {
    for (const p of lines()) {
      expect(p.wide, 'a line post is 75 to 100 mm').toBeGreaterThan(0.075);
      expect(p.wide).toBeLessThan(0.1);
      const out = p.top - ground(p.x, p.z);
      expect(out, `its height at ${p.x}`).toBeGreaterThan(1.05);
      expect(out).toBeLessThan(1.25);
      expect(p.geo.getAttribute('position').count, 'round').toBeGreaterThan(24);
    }
    for (const [a, b] of stretches) {
      const on = posts.filter((p) => {
        const t = ((p.x - a[0]) * (b[0] - a[0]) + (p.z - a[1]) * (b[1] - a[1])) / apart(a, b) ** 2;
        return t > -0.01 && t < 1.01 && Math.hypot(a[0] + (b[0] - a[0]) * t - p.x, a[1] + (b[1] - a[1]) * t - p.z) < 0.1;
      }).map((p) => apart(a, [p.x, p.z])).sort((m, n) => m - n);
      expect(on.at(-1)).toBeGreaterThan(apart(a, b) - 0.05);
      for (let i = 1; i < on.length; i++) expect(on[i] - on[i - 1], `along the run from ${a}`).toBeLessThan(3.05);
    }
  });

  it('runs four plain strands and a barbed one from post to post, on their faces, with no end in the air', () => {
    const spans = group.userData.count.spans;
    expect(strands.length, 'four plain, and the wire and the barbs of the top one').toBe(spans * 6);
    for (const s of strands) {
      const box = s.geo.boundingBox;
      const p = s.geo.getAttribute('position');
      const [i, j] = [0, p.count - 1];
      const way = [p.getX(j) - p.getX(i), p.getZ(j) - p.getZ(i)];
      const len = Math.hypot(...way) || 1;
      const [ux, uz] = Math.hypot(...way) > 0.5 ? way.map((v) => v / len) : [1, 0];
      for (const [x, y, z] of endsOf(s.geo, ux, uz)) {
        const { p: post, d } = nearest(posts, x, z);
        const r = post.wide / 2;
        expect(Math.abs(d - r), `a strand's end at ${x}, ${z}, off its post's face`).toBeLessThan(0.012);
        expect(y, 'under its post\'s top').toBeLessThan(post.top);
        expect(y - ground(post.x, post.z), 'over the turf').toBeGreaterThan(0.2);
        if (post.wide < 0.15) expect(staples.some((t) => Math.hypot(t.x - x, t.z - z) < 0.02 && y > t.foot && y < t.top), `a staple at ${x}, ${y}, ${z}`).toBe(true);
      }
      expect(box.max.y - box.min.y, 'taut').toBeLessThan(1.6);
    }
  });

  it('keeps the wire level along the slope: its lowest strand never in the turf nor high enough to creep under', () => {
    for (const [a, b] of stretches) {
      const n = Math.max(1, Math.ceil(apart(a, b) / 3 - 1e-6));
      for (let k = 0; k < n; k++) for (let t = 0; t <= 1; t += 0.25) {
        const at = (s) => [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n];
        const y = ground(...at(k)) * (1 - t) + ground(...at(k + 1)) * t + 0.3;
        const over = y - ground(...at(k + t));
        expect(over, `the lowest strand at ${at(k + t)}`).toBeGreaterThan(0.05);
        expect(over).toBeLessThan(0.6);
      }
    }
  });

  it('lets each strut into its post and buries its foot, one for each end of a run', () => {
    expect(struts.length).toBe(stretches.length * 2);
    for (const { a, b, r } of struts) {
      const { p, d } = nearest(strainers(), a[0], a[2]);
      expect(d, `the strut at ${a}`).toBeLessThan(p.wide / 2);
      expect(a[1]).toBeLessThan(p.top);
      const drawn = new GroundGrid({ minX: Math.floor(b[0]) - 2, maxX: Math.floor(b[0]) + 3, minZ: Math.floor(b[2]) - 2, maxZ: Math.floor(b[2]) + 3 }, ground); // on a steep bank its triangles lie well under the true height
      for (const [x, z] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) expect(drawn.surfaceAt(b[0] + x, b[2] + z) - b[1], `its sawn end under the turf at ${b}`).toBeGreaterThan(r + 0.08);
      expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeLessThan(1.9);
      expect(Math.atan2(a[1] - b[1], Math.hypot(b[0] - a[0], b[2] - a[2])), 'at 45 degrees or so, a little more down a steep bank').toBeLessThan(1);
      expect(nearest(lines(), b[0], b[2]).d, 'clear of the next post').toBeGreaterThan(0.1);
    }
  });

  it('stands no post nor foot in the water, on a road or track or in the bridge', () => {
    const W = LANE_BRIDGE_WALL;
    const z0 = brook.zAt(lane.x);
    for (const [x, z] of [...posts.map((p) => [p.x, p.z]), ...struts.map((s) => [s.b[0], s.b[2]])]) {
      expect(brook.waterAt(x, z), `${x}, ${z}`).toBe(0);
      expect(roads.surfaceAt(x, z), `${x}, ${z}`).toBeNull();
      expect(x + 0.09 > lane.x - lane.halfWidth - 0.55 - W.splay - 0.42 && Math.abs(z - z0) < W.reach + 0.54).toBe(false);
    }
  });

  it('has no two faces fighting over one plane', () => {
    expect(coplanarOverlaps(group, { textured: true })).toEqual([]);
  });
});

describe('the brook\'s banks past the village (#1535)', () => {
  const places = riversidePlaces(LAYOUT, brook, { roads });

  it('has thin drifts of rushes at the water and sedge up the bank, with bare bank between, off the roads and clear of the headwall', () => {
    const all = [...places.bankRushes, ...places.bankSedge];
    expect(places.bankRushes.length).toBeGreaterThan(20);
    expect(all.length).toBeLessThan(160);
    for (const p of all) {
      expect(p.x).toBeGreaterThan(679);
      expect(p.x).toBeLessThan(brook.maxX - 3);
      expect(roads.surfaceAt(p.x, p.z)).toBeNull();
      expect(Math.abs(p.z - brook.zAt(p.x))).toBeLessThan(brook.halfAt(p.x) + 2.5);
    }
    for (const side of [-1, 1]) {
      const xs = all.filter((p) => Math.sign(p.z - brook.zAt(p.x)) === side).map((p) => p.x).sort((a, b) => a - b);
      expect(Math.max(...xs.slice(1).map((x, i) => x - xs[i])), 'bare bank between two drifts').toBeGreaterThan(3.5);
    }
  });
});

describe('the Old Pit\'s kind of fence', () => {
  it('has the struts of its corners let into their posts, a metre and a half long whatever the way to the next post (#1535)', () => {
    const rods = [];
    const parts = { add() {}, rod: (_mat, from, to) => void rods.push([from, to]) };
    wireFenceRun({ parts, mats: { post: {}, strainer: {}, wire: {} }, points: [[0, 0], [40, 0], [40, 25]], groundY: () => 0, fixedBox() {}, random: () => 0.5 });
    expect(rods.length).toBe(4);
    for (const [top, foot] of rods) {
      const post = Math.min(...[[0, 0], [40, 0], [40, 25]].map(([x, z]) => Math.hypot(top[0] - x, top[2] - z)));
      expect(post, 'its top in the post').toBeLessThan(0.12);
      expect(Math.hypot(foot[0] - top[0], foot[2] - top[2])).toBeLessThan(1.6);
      expect(foot[1], 'its foot under the turf').toBeLessThan(0);
    }
  });
});

describe('the water\'s edge by the lane\'s bridge (#1535)', () => {
  const runs = brookEdgeRuns(brook, ground, lane.x);

  it('has a strip of wet mud on both banks either side, over every tooth of the drawn ground, meeting the water in a smooth line', () => {
    expect(runs.length).toBe(4);
    const grid = new GroundGrid({ minX: Math.floor(lane.x) - 30, maxX: Math.floor(lane.x) + 30, minZ: 260, maxZ: 320 }, ground);
    for (const run of runs) {
      for (let i = 1; i < run.length; i++) for (let k = 2; k < run[i].length; k++) { // inside each of its triangles, where no point of it stands
        const [a, b, c, d] = [run[i - 1][k - 1], run[i - 1][k], run[i][k - 1], run[i][k]];
        for (const [p, q, r] of [[a, b, c], [d, c, b]]) for (const [u, v] of [[1 / 3, 1 / 3], [0.6, 0.2], [0.2, 0.6], [0.2, 0.2]]) {
          const [x, y, z] = [0, 1, 2].map((n) => p[n] * (1 - u - v) + q[n] * u + r[n] * v);
          expect(y, `ground through it at ${x}, ${z}`).toBeGreaterThan(grid.surfaceAt(x, z));
        }
      }
      for (const [x, y, z] of run.flatMap((section) => section.slice(1))) expect(y - Math.max(brook.levelAt(x), grid.surfaceAt(x, z)), `stood up in the air at ${x}, ${z}`).toBeLessThan(0.2);
      const whole = run[0][1][0] < lane.x ? run.slice(4, -1) : run.slice(1, -4); // (its ends draw back up the bank)
      expect(Math.min(...whole.map((s) => Math.abs(s[1][0] - lane.x))), 'on to the bridge').toBeLessThan(4.6);
      for (const section of whole) {
        const [x, , z] = section[1];
        const side = Math.sign(z - brook.zAt(x));
        for (let r = 0; r < Math.abs(z - brook.zAt(x)) - 0.25; r += 0.05) {
          expect(grid.surfaceAt(x, brook.zAt(x) + side * r), `a tooth in front of it at ${x}`).toBeLessThan(brook.levelAt(x) + 0.05);
        }
        expect(section[0][1]).toBeLessThan(brook.levelAt(x));
        for (const [px, y, pz] of section.slice(1)) expect(y).toBeGreaterThan(Math.max(brook.levelAt(px), grid.surfaceAt(px, pz)));
      }
      const out = whole.map((s) => Math.abs(s[1][2] - brook.zAt(s[1][0])));
      for (let i = 1; i + 1 < out.length; i++) expect(Math.abs(out[i + 1] - 2 * out[i] + out[i - 1]), `a kink at ${whole[i][1][0]}`).toBeLessThan(0.1);
    }
  });
});
