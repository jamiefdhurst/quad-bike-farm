import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT, fromPlan, NEIGHBOUR_LAND_PLAN } from '../src/world/layout.ts';
import { createFields } from '../src/world/fields.ts';
import { roadNetwork } from '../src/world/roads.ts';
import { streamFor } from '../src/world/propStreams.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { Track } from '../src/world/track.ts';
import { landFieldAt, landGateways, landGatePlan, landThings, neighbourLandShape, LAND_GATE, LAND_STOCK } from '../src/world/neighbourLand.ts';
import { distantTreeSpots, landTreeSpots, hedgeOakSpots, HEDGE_TREES, LAND_TREES, CLUMP_CLEAR } from '../src/world/treeSpots.ts';
import { farmPlacements } from '../src/world/farmPlacement.ts';
import { paintPoached, poachSpots, POACH_STEP } from '../src/world/poachedGround.ts';
import { itemRandom } from '../src/world/groundTexture.ts';

// The neighbour's fields seen from the lane (#1490): gates in her hedges' gaps, trees in her hedges, a trough and a feeder a field, mud where the herd goes.
const land = neighbourLandShape(LAYOUT);
const fields = createFields(LAYOUT);
const roads = roadNetwork(LAYOUT);
const gateways = landGateways(LAYOUT);
const lane = roads.road('lane');
const fromLane = (x, z) => Math.min(...lane.samples.map((p) => Math.hypot(p.x - x, p.z - z)));
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('the far clumps, kept out of her fields where you ride by (#1490)', () => {
  it(`stand none within ${CLUMP_CLEAR} m of the lane on her land, and still 520 of them, over the game's own stream and 19 others`, () => {
    for (const random of [streamFor('buildDistantTrees'), ...Array.from({ length: 19 }, (_, i) => seeded(1 + i * 7919))]) {
      const clumps = distantTreeSpots(LAYOUT, fields, roads, random);
      expect(clumps).toHaveLength(520);
      const near = clumps.filter((t) => landFieldAt(land, t.x, t.z) && fromLane(t.x, t.z) < 150);
      expect(near.map((t) => `(${t.x.toFixed(0)}, ${t.z.toFixed(0)})`)).toEqual([]);
    }
  });
});

describe('the gaps in her hedges (#1490)', () => {
  it('has something in every one: her track, a working gate, or a field gate', () => {
    // Walked from the plan's own table, not from what `landGateways` makes of it.
    const gaps = NEIGHBOUR_LAND_PLAN.lines.flatMap((l) => l.gaps.map(([a, b]) => fromPlan(l.x !== undefined ? [l.x, (a + b) / 2] : [(a + b) / 2, l.z])));
    expect(gateways).toHaveLength(gaps.length);
    const kinds = gaps.map(([x, z]) => gateways.find((g) => Math.hypot(g.x - x, g.z - z) < 0.01)?.kind);
    expect(kinds.filter((k) => k === 'track')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'north')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'lane')).toHaveLength(2); // the second where the lane's houses were (#1520)
    expect(kinds.filter((k) => k === 'field')).toHaveLength(gaps.length - 4);
    const track = gateways.find((g) => g.kind === 'track');
    expect([track.x, track.z]).toEqual(fromPlan([912, 292]));
  });

  it('calls a gap a track\'s only when a road goes through it', () => {
    const off = { ...LAYOUT, roads: LAYOUT.roads.filter((r) => r.id !== 'neighbour') };
    expect(landGateways(off).filter((g) => g.kind === 'track')).toEqual([]);
    expect(landGateways({}).length).toBe(0);
  });

  it('hangs each field gate post to post across its gap, an open one swung clear of it into the field', () => {
    for (const g of gateways.filter((k) => k.kind === 'field')) {
      const p = landGatePlan(g);
      expect(Math.hypot(p.posts[0].x - p.posts[1].x, p.posts[0].z - p.posts[1].z)).toBeCloseTo(g.width, 6);
      const off = Math.hypot(p.leaf.x - g.x, p.leaf.z - g.z);
      if (g.open) expect(off).toBeGreaterThan(g.width / 2);
      else expect(off).toBeLessThan(0.01);
      expect(g.width - 2 * p.leaf.half - 2 * LAND_GATE.post, 'the leaf reaches its posts').toBeLessThan(0.05);
    }
    expect(gateways.filter((g) => g.open)).toHaveLength(NEIGHBOUR_LAND_PLAN.open.length);
  });
});

describe('the trees in her hedges (#1490)', () => {
  const spots = landTreeSpots(LAYOUT, streamFor('neighbourTrees'));

  it('stand on her hedges\' lines, out of the gateways, of several sorts, and thick enough within 150 m of the lane', () => {
    for (const t of spots) {
      const on = land.lines.find((l) => (l.axis === 'x' ? t.x === l.at && t.z > l.from && t.z < l.to : t.z === l.at && t.x > l.from && t.x < l.to));
      expect(on, `(${t.x}, ${t.z})`).toBeTruthy();
      for (const g of gateways) expect(Math.hypot(g.x - t.x, g.z - t.z)).toBeGreaterThanOrEqual(g.width / 2 + LAND_TREES.gatewayClear);
    }
    const near = spots.filter((t) => fromLane(t.x, t.z) <= 150);
    expect(near.length).toBeGreaterThan(20);
    expect(new Set(near.map((t) => t.sort)).size).toBeGreaterThanOrEqual(6);
    const kinds = near.map((t) => HEDGE_TREES[t.sort].model.slice(0, 3));
    for (const k of ['oak', 'ash']) expect(kinds.filter((m) => m === k).length, k).toBeGreaterThan(4);
  });

  it('are the same on every load, and leave the farm\'s own hedge oaks where they were', () => {
    expect(landTreeSpots(LAYOUT, streamFor('neighbourTrees'))).toEqual(spots);
    const oaks = hedgeOakSpots(LAYOUT, fields, streamFor('buildTrees'));
    expect(oaks.every((o) => !landFieldAt(land, o.x, o.z))).toBe(true);
  });

  it('are on the farm\'s list of placed things, with the gates, troughs and feeders', () => {
    const list = farmPlacements(LAYOUT);
    expect(list.filter((t) => t.name === "a tree in the neighbour's hedge")).toHaveLength(spots.length);
    for (const k of landThings(LAYOUT)) expect(list.some((t) => t.name === k.name && t.x === k.x && t.z === k.z && t.solid), k.name).toBe(true);
  });
});

describe('a trough and a ring feeder in each of her fields (#1490)', () => {
  it('stands both in every field, by one of its gateways, clear of the cows, the way the herd is to walk and her hedges', () => {
    expect(land.stock.map((k) => k.field).sort()).toEqual(land.fields.map((f) => f.name).sort());
    const walk = [[912, 286], [912, 130], [930, 130]].map(fromPlan); // the herd's walk on the map (#714), as far as her field
    const toWalk = (x, z) => Math.min(...walk.slice(1).map((b, i) => {
      const a = walk[i];
      const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      const k = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L2));
      return Math.hypot(x - a[0] - k * (b[0] - a[0]), z - a[1] - k * (b[1] - a[1]));
    }));
    for (const k of land.stock) {
      for (const p of [k.trough, k.feeder]) {
        expect(landFieldAt(land, p.x, p.z), k.field).toBe(k.field);
        for (const c of land.cows) expect(Math.hypot(c.x - p.x, c.z - p.z), `${k.field}, a cow`).toBeGreaterThan(4);
        expect(toWalk(p.x, p.z), `${k.field}, the herd's walk`).toBeGreaterThan(4);
        for (const s of land.stretches) expect(Math.hypot(Math.max(Math.abs(p.x - s.x) - s.hx, 0), Math.max(Math.abs(p.z - s.z) - s.hz, 0)), `${k.field}, a hedge`).toBeGreaterThan(1.2);
      }
      expect(Math.min(...gateways.map((g) => Math.hypot(g.x - k.trough.x, g.z - k.trough.z))), `${k.field}'s trough by a gateway`).toBeLessThan(15);
      expect(Math.hypot(k.trough.x - k.feeder.x, k.trough.z - k.feeder.z)).toBeGreaterThan(LAND_STOCK.troughX + LAND_STOCK.feeder + 2);
    }
  });
});

describe('the ground the herd has poached (#1490)', () => {
  it('is in every gateway but her track\'s, and round each feeder and trough', () => {
    const spots = poachSpots(LAYOUT);
    for (const g of gateways) expect(spots.some((p) => p.kind === 'gateway' && p.x === g.x && p.z === g.z), g.kind).toBe(g.kind !== 'track');
    for (const kind of ['feeder', 'trough']) expect(spots.filter((p) => p.kind === kind)).toHaveLength(land.stock.length);
  });

  it('is laid only near those places, in daubs that each fade to nothing, so no edge shows', () => {
    const stops = [];
    const at = [];
    let here = null;
    const ctx = {
      createRadialGradient: () => {
        const own = [];
        stops.push(own);
        return { addColorStop: (o, c) => own.push([o, c]) };
      },
      save() {}, restore() {}, rotate() {}, scale() {}, translate: (x, z) => { here = [x, z]; }, fillRect: () => at.push(here), beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    };
    const painted = [];
    // It is painted a little a frame as you ride by, so no step between pauses may lay much.
    let most = 0;
    let before = 0;
    for (const _ of paintPoached({ toPx: (x, z) => [x, z], inWin: () => true, fine: true }, ctx, 1, LAYOUT, itemRandom)) {
      most = Math.max(most, at.length - before);
      before = at.length;
    }
    expect(most).toBeGreaterThan(0);
    expect(Math.max(most, at.length - before)).toBeLessThanOrEqual(POACH_STEP + 10);
    expect(at.length).toBeGreaterThan(1000);
    for (const own of stops) expect(own.at(-1)[0] === 1 && own.at(-1)[1].endsWith(',0)'), JSON.stringify(own)).toBe(true);
    const spots = poachSpots(LAYOUT);
    for (const [x, z] of at) if (!spots.some((p) => Math.hypot(p.x - x, p.z - z) < p.reach + 8)) painted.push([x, z]);
    expect(painted).toEqual([]);
    // A window with none of it in is left alone.
    const n = at.length;
    for (const _ of paintPoached({ toPx: (x, z) => [x, z], inWin: () => false, fine: true }, ctx, 1, LAYOUT, itemRandom));
    expect(at.length).toBe(n);
  });
});

describe('her fields built (#1490)', () => {
  const boxes = [];
  const trunks = [];
  const rounds = []; // the ring feeders' and the trunks' colliders, [half height, radius, x, z]
  let made;
  let trees;
  let c;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const base = headlessContext();
    c = { ...base, scene: new THREE.Scene(), layout: LAYOUT, heights: createTerrainHeight(LAYOUT, new Track(LAYOUT.trackPoints)), fixedBox: (...a) => void boxes.push(a), anchors: trunks,
      RAPIER: { ColliderDesc: { cylinder: (half, r) => ({ setTranslation: (x, _y, z) => [half, r, x, z] }) } }, physics: { createCollider: (d) => void rounds.push(d) } };
    const { buildLandDressing } = await import('../src/world/landDressing.ts');
    const { standHedgeTrees } = await import('../src/world/hedgeTrees.ts');
    made = buildLandDressing(c);
    trees = standHedgeTrees(c, landTreeSpots(LAYOUT, streamFor('neighbourTrees')), 'neighbourTrees');
  });

  it('puts a collider on everything the list calls solid, where the list has it', () => {
    for (const t of landThings(LAYOUT)) {
      if (t.round) {
        expect(rounds.some(([, r, x, z]) => Math.hypot(x - t.x, z - t.z) < 1e-6 && Math.abs(r - t.hx) < 1e-6), t.name).toBe(true);
        continue;
      }
      const own = boxes.filter((b) => Math.hypot(b[0] - t.x, b[2] - t.z) < 1e-6);
      expect(own.some((b) => Math.abs(b[3] - t.hx) < 1e-6 && Math.abs(b[5] - t.hz) < 1e-6 && Math.abs((b[6] ?? 0) - t.turn) < 1e-6), t.name).toBe(true);
    }
  });

  it('draws each gate inside its colliders: its posts in the ground, its leaf over it', () => {
    made.gates.updateMatrixWorld(true);
    const near = [];
    made.gates.traverse((o) => { if (o.name.endsWith('Near')) near.push(o); });
    const count = near.reduce((n, g) => n + g.children.filter((m) => m.material === g.children[0].material).reduce((k, m) => k + m.count, 0), 0);
    expect(count).toBe(gateways.filter((g) => g.kind === 'field').length);
    for (const g of gateways.filter((k) => k.kind === 'field')) for (const p of landGatePlan(g).posts) {
      const mid = landGatePlan(g).posts.reduce((s, q) => s + c.heights.heightAt(q.x, q.z), 0) / 2;
      expect(Math.abs(c.heights.heightAt(p.x, p.z) - mid), 'a post is in the ground, and the leaf clear of it').toBeLessThan(0.17);
    }
  });

  it('gives every gate and ash a plain far version, and stands each tree\'s trunk where the winch can hook it', () => {
    for (const root of [made.gates, trees]) for (const piece of root.children) expect(piece.userData.farSwap, piece.name).toBeTruthy();
    expect(trunks).toHaveLength(landTreeSpots(LAYOUT, streamFor('neighbourTrees')).length);
  });

  it('keeps a hedge ash\'s trunk in its far version, from the ground up into its crown', async () => {
    const { hedgeAshModel, farTreeModel } = await import('../src/world/kits/nature.ts');
    for (const height of [15, 14]) {
      const near = hedgeAshModel(streamFor(`ash ${height}`), { height });
      const far = farTreeModel(near, { keep: 2, grow: 1.35 });
      expect(far.attributes.position.count).toBeLessThan(near.attributes.position.count / 1.6);
      const p = far.attributes.position;
      for (const y of [0, 0.1, 0.2].map((k) => k * height)) {
        const crosses = Array.from({ length: p.count / 3 }, (_, t) => [0, 1, 2].map((k) => t * 3 + k)).some((v) =>
          Math.min(...v.map((i) => p.getY(i))) <= y && Math.max(...v.map((i) => p.getY(i))) >= y && v.every((i) => Math.hypot(p.getX(i), p.getZ(i)) < 0.8));
        expect(crosses, `${height} m, trunk at ${y} m`).toBe(true);
      }
    }
  });

  it('has no faces fighting on one plane in a gate, a trough or a feeder', async () => {
    const { buildLandGate, buildLandStock } = await import('../src/world/landDressing.ts');
    for (const g of [buildLandGate(5, false), buildLandGate(5, true), buildLandStock(LAYOUT.neighbourLand.stock[0], () => 0)]) {
      const plants = g.children.filter((m) => m.material.alphaTest > 0); // leaves cross one another, as the nature kit's do
      g.remove(...plants);
      g.updateMatrixWorld(true);
      const fights = coplanarOverlaps(g, { gap: 0.003, minArea: 2e-5, textured: true });
      expect(fights.map((f) => `${g.name} ${f.axis}${f.dir > 0 ? '+' : '-'} at ${f.at.map((v) => v.toFixed(2)).join(',')} area ${f.area.toFixed(4)}`)).toEqual([]);
    }
  });
});
