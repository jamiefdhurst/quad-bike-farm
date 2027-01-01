import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { DrawDistance } from '../src/world/tiledInstances.ts';
import { headlessContext } from './helpers/worldModels.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { createTerrainHeight } from '../src/world/terrainHeight.ts';
import { createFields } from '../src/world/fields.ts';
import { createRiver } from '../src/world/river.ts';
import { riversidePlaces, gravelOpacity, rutOpacity } from '../src/world/riverPlaces.ts';
import { Track } from '../src/world/track.ts';
import { farmMapFeatures } from '../src/hud/farmMap.ts';
import { createHost } from '../src/console/gameHost.ts';

// The river's crossing on the new farm (#999): one anchor (brook.js `crossing`), its x `layout.hill.river.crossing.x`, that everything at the crossing
// stands from, and the crossing itself: gravel up both landings, ruts, loose stones and a muddy landing either side.

const track = new Track(LAYOUT.trackPoints);
const heights = createTerrainHeight(LAYOUT, track);
const brook = heights.brook;
const fields = createFields(LAYOUT);
const river = createRiver(LAYOUT, brook);
const anchor = brook.crossing();

/** `tp me to river` as the console works it out, from a stand-in game with the real layout's hill and the real brook. */
function tpRiver() {
  const square = (x, z) => [[x, z], [x + 40, z], [x + 40, z + 40], [x, z + 40]];
  const fs = [{ name: 'top', kind: 'arable', points: square(0, -200) }];
  const layout = { spawn: { player: { x: 1, z: 2 } }, woods: { gate: { x: 10, z: 11 }, leadIn: [[0, 0], [0, 30]], circuit: { points: [[12, 13]] } }, fields: fs, fieldLandmarks: [], hill: LAYOUT.hill };
  const g = {
    units: [],
    companions: [],
    world: { heightAt: () => 0, layout, heights: { brook }, fields: { polygons: { top: fs[0].points } } },
    trafficHost: { places: { rig: { stand: { x: 0, z: 0 } } } },
    villageHost: {},
  };
  return createHost(g).places().river;
}

describe('the crossing\'s one anchor (#999)', () => {
  it('is the layout\'s crossing x, on the river\'s line', () => {
    expect(anchor.x).toBe(LAYOUT.hill.river.crossing.x);
    expect(anchor.z).toBeCloseTo(brook.zAt(anchor.x), 6);
  });

  it('is the one x the river\'s places, the map, `tp me to river` and the frame budget\'s spot agree on', () => {
    const map = farmMapFeatures(LAYOUT, fields, track).labels.find((l) => l.text === 'River crossing');
    const xs = { river: river.places().crossing.x, map: map.x, tp: tpRiver().x, budget: LAYOUT.budgetSpots.river.x, posts: river.posts().reduce((s, p) => s + p.x, 0) / river.posts().length };
    for (const [who, x] of Object.entries(xs)) expect(x, who).toBeCloseTo(anchor.x, 6);
  });

  it('puts the map\'s label and `tp me to river` on the south landing and the budget\'s spot on the north, out of the water', () => {
    const map = farmMapFeatures(LAYOUT, fields, track).labels.find((l) => l.text === 'River crossing');
    expect(map.z).toBeGreaterThan(anchor.z + anchor.half);
    expect(tpRiver().z).toBeGreaterThan(anchor.z + anchor.half);
    expect(LAYOUT.budgetSpots.river.z).toBeLessThan(anchor.z - anchor.half);
    for (const p of [map, tpRiver(), LAYOUT.budgetSpots.river]) expect(brook.waterAt(p.x, p.z)).toBe(0);
  });
});

describe('the crossing (#999)', () => {
  const places = riversidePlaces(LAYOUT, brook);
  const reach = LAYOUT.hill.river.banks.landing;
  const surface = heights.heightAt(anchor.x, anchor.z) + brook.waterDepthAt(anchor.x);

  it('cuts both banks down to a landing a quad rides up: no step over 0.25 m in half a metre from field to field', () => {
    for (const dx of [-3, 0, 3]) {
      const x = anchor.x + dx;
      let last = null;
      for (let z = brook.zAt(x) - brook.halfAt(x) - reach; z <= brook.zAt(x) + brook.halfAt(x) + reach; z += 0.5) {
        const h = heights.heightAt(x, z);
        if (last !== null) expect(Math.abs(h - last), `${x}, ${z}`).toBeLessThan(0.25);
        last = h;
      }
    }
  });

  it('comes out of the water at its edge just above it, where the cut bank of the bend beside it stands 0.6 m and more', () => {
    const edge = (x, side) => heights.heightAt(x, brook.zAt(x) + side * (brook.halfAt(x) + 0.5)) - (heights.heightAt(x, brook.zAt(x)) + brook.waterDepthAt(x));
    for (const side of [-1, 1]) expect(edge(anchor.x, side)).toBeLessThan(0.35);
    const bend = brook.bends().find((b) => b.x > anchor.x);
    expect(edge(bend.x, bend.out)).toBeGreaterThan(0.6);
  });

  it('has a muddy landing drawn on both banks (`mudAt`, which the ground paints)', () => {
    for (const side of [-1, 1]) expect(brook.mudAt(anchor.x, anchor.z + side * (anchor.half + 1.5))).toBeGreaterThan(0.5);
    expect(brook.mudAt(anchor.x + 20, anchor.z)).toBe(0);
  });

  it('has two ruts a quad\'s width apart, through the water and up both landings to the field', () => {
    expect(places.ruts).toHaveLength(2);
    const [a, b] = places.ruts;
    expect(Math.abs(a.x - b.x)).toBeGreaterThan(0.9);
    expect(Math.abs(a.x - b.x)).toBeLessThan(1.4);
    for (const r of places.ruts) {
      expect(Math.abs(r.x - anchor.x)).toBeLessThan(anchor.reach);
      expect(r.from).toBeLessThan(anchor.z - anchor.half - reach + 0.5);
      expect(r.to).toBeGreaterThan(anchor.z + anchor.half + reach - 0.5);
    }
  });

  it('has loose stones on its bed and its landings, some in the water and some out', () => {
    expect(places.stones.length).toBeGreaterThan(60);
    for (const s of places.stones) expect(Math.abs(s.x - anchor.x)).toBeLessThan(anchor.reach);
    expect(places.stones.some((s) => s.water)).toBe(true);
    expect(places.stones.some((s) => !s.water)).toBe(true);
  });

  it('is still a wade: the water over it stands under what an engine takes in, the surface level across', () => {
    expect(brook.waterDepthAt(anchor.x)).toBeCloseTo(LAYOUT.hill.river.crossing.water, 2);
    expect(surface).toBeLessThan(heights.heightAt(anchor.x, anchor.z - anchor.half - reach));
  });
});

describe('the crossing as it is built', () => {
  let c;
  let riverside;
  const named = (name) => {
    const out = [];
    c.scene.traverse((o) => o.name === name && out.push(o));
    return out;
  };
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildRiverside } = await import('../src/world/riverProps.ts');
    c = headlessContext();
    c.drawDistance = new DrawDistance({});
    buildRiverside(c);
    riverside = c.scene.children.find((o) => o.name === 'riverside');
  });

  /** The points of a strip laid on the ground that are on its outline (an edge only one triangle has), each with how much shows there, and every point's. */
  const outline = (mesh) => {
    const { index } = mesh.geometry;
    const colour = mesh.geometry.getAttribute('color');
    expect(colour.itemSize).toBe(4);
    const edges = new Map();
    for (let i = 0; i < index.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const e = [index.getX(i + k), index.getX(i + ((k + 1) % 3))].sort((a, b) => a - b).join();
        edges.set(e, (edges.get(e) ?? 0) + 1);
      }
    }
    const rim = new Set([...edges].filter(([, n]) => n === 1).flatMap(([e]) => e.split(',').map(Number)));
    return { rim: [...rim].map((i) => colour.getW(i)), all: Array.from({ length: colour.count }, (_, i) => colour.getW(i)) };
  };

  it('fades its gravel and its ruts out: under 0.1 showing everywhere along their outer edges, and in full in the middle (#1677)', () => {
    for (const name of ['gravel', 'ruts']) {
      const mesh = riverside.getObjectByName(name);
      const { rim, all } = outline(mesh);
      expect(rim.length, name).toBeGreaterThan(40);
      expect(Math.max(...rim), name).toBeLessThan(0.1);
      expect(Math.max(...all), name).toBeGreaterThan(0.95);
    }
  });

  it('fades them over their last metre, raggedly', () => {
    const at = (side) => [...Array(40).keys()].map((i) => gravelOpacity(i * 0.37, 200, side, 5, 0));
    expect(Math.max(...at(0))).toBe(0);
    expect(Math.min(...at(1.6))).toBeGreaterThan(0.95);
    const half = at(0.6);
    expect(Math.max(...half) - Math.min(...half)).toBeGreaterThan(0.2);
    expect(rutOpacity(0, 0, 1, 5)).toBe(0);
    expect(rutOpacity(0, 0, 0, 0)).toBe(0);
    expect(rutOpacity(0, 0, 0, 8)).toBe(1);
  });

  it('marks its depth posts from the bed each stands in, toward the crossing, every quarter metre to 1.0 (#1676)', async () => {
    const { DEPTH_SCALE } = await import('../src/world/villageTextures.ts');
    const { postStance } = await import('../src/world/riverCrossing.ts');
    const group = riverside.getObjectByName('crossingPosts');
    const marks = group.children.filter((m) => m.material.map && m.material.transparent);
    expect(marks).toHaveLength(1);
    const pos = marks[0].geometry.getAttribute('position');
    const uv = marks[0].geometry.getAttribute('uv');
    const v = new THREE.Vector3();
    for (const p of river.posts()) {
      const bed = heights.heightAt(p.x, p.z);
      const on = [];
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        if (Math.hypot(v.x - p.x, v.z - p.z) < 0.3 && uv.getX(i) <= 1 / DEPTH_SCALE.columns + 1e-6) on.push({ up: v.y - bed, mark: uv.getY(i) * DEPTH_SCALE.high, x: v.x - p.x });
      }
      expect(on.length, `${p.x}, ${p.z}`).toBeGreaterThanOrEqual(6);
      for (const q of on) expect(q.up, 'reads the height over the bed').toBeCloseTo(q.mark, 1);
      const x = on.reduce((s, q) => s + q.x, 0) / on.length;
      expect(Math.sign(x), 'on the face to the crossing').toBe(-p.line);
    }
    for (const draw of [0, 0.2, 0.5, 0.9]) {
      const s = postStance(draw);
      expect(Math.abs(s.leanX)).toBeLessThan(0.06);
      expect(Math.abs(s.leanZ)).toBeLessThan(0.06);
    }
    expect(new Set([0.1, 0.4, 0.7].map((d) => postStance(d).leanX)).size).toBe(3);
  });

  it('builds the posts of the kit\'s painted timber, 10 cm across, with the lamps\' tape and no two faces fighting (#1676)', async () => {
    const { buildCrossingPosts, CROSSING_POST } = await import('../src/world/riverCrossing.ts');
    expect(CROSSING_POST.w).toBe(0.1);
    const group = buildCrossingPosts([{ x: 0, z: 0, bed: 0, tall: 1.6, water: 0.4, facing: 1, draw: 0.5 }], () => 0.4, new THREE.MeshLambertMaterial());
    expect(group.children).toHaveLength(4);
    expect(group.children.some((m) => m.material.userData.palette === 'paintedTimber')).toBe(true);
    expect(coplanarOverlaps(group, { textured: true })).toEqual([]);
  });

  it('draws its stones as the kit\'s rocks worn to cobbles, in three shapes, flatter than they are long, with the wet ones dark and green (#1679)', async () => {
    const { cobbleGeometry, cobbleTint, COBBLE_SHAPES } = await import('../src/world/kits/nature.ts');
    expect(new Set(named('crossingStones').flatMap((g) => (g.isMesh ? [g] : g.children)).map((m) => m.geometry)).size).toBe(3);
    for (const shape of COBBLE_SHAPES) {
      const geo = cobbleGeometry(() => 0.37, shape);
      geo.computeBoundingBox();
      const s = geo.boundingBox.getSize(new THREE.Vector3());
      expect(s.y / s.x, shape[0]).toBeLessThan(0.7);
      expect(s.z / s.x, shape[0]).toBeLessThan(0.95);
    }
    const sum = (k) => k.r + k.g + k.b;
    for (const a of [0, 0.3, 0.5, 0.7, 0.95]) {
      const [dry, wet] = [cobbleTint(a, 0.5, false), cobbleTint(a, 0.5, true)];
      expect(sum(wet)).toBeLessThan(sum(dry) * 0.5);
      expect(wet.g / (wet.r + wet.b)).toBeGreaterThan(dry.g / (dry.r + dry.b));
    }
  });
});
