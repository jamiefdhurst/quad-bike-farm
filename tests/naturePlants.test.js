import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { pointInPolygon } from '../src/world/polygons.ts';
import { riversidePlaces, RIVERSIDE_COUNTS } from '../src/world/riverPlaces.ts';
import { ATLAS, ATLAS_WIDTH, LEAF_SPRAYS, leafCrown, twigSprays, weepingWhips, drawPlantAtlas, reedModel, rushModel, sedgeModel, tussockModel, thistleModel, dockModel, cowpatModel } from '../src/world/kits/nature.ts';
import { frondGeometry } from '../src/world/hillProps.ts';
import { seeded } from '../src/world/propStreams.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';

// The wet edges' and the meadow's plants (#999): the reed is a model with its own texture, richer than the pond's fronds, and Brook Meadow has tussocks,
// thistles, docks and cowpats, drawn through `tiledInstances`.

const size = (geo) => {
  geo.computeBoundingBox();
  return geo.boundingBox.getSize(new THREE.Vector3());
};
const tris = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
/** The share of a model's vertices whose u falls in atlas column `col`. */
const inColumn = (geo, col) => {
  const uv = geo.attributes.uv;
  let n = 0;
  for (let i = 0; i < uv.count; i++) if (uv.getX(i) >= ATLAS[col][0] && uv.getX(i) <= ATLAS[col][1]) n++;
  return n / uv.count;
};

describe('the reed (#999)', () => {
  const reed = reedModel(seeded(5), { height: 1.9, blades: 16, seeds: 0.6, dead: 3 });
  const pond = frondGeometry(seeded(5), 6, 1.3, 0.035, 0.12); // the pond's reeds (hillProps.ts `buildPond`)

  it('is textured from its own atlas: its blades on the blade column, its plumes on the plume column', () => {
    expect(reed.attributes.uv).toBeDefined();
    expect(inColumn(reed, 'blade')).toBeGreaterThan(0.5);
    expect(inColumn(reed, 'plume')).toBeGreaterThan(0.05);
    expect(pond.attributes.uv).toBeUndefined(); // the pond's are plain colour
  });

  it('is a reed\'s size: its blades and plumes up to about 2 m, a clump a third of a metre across at its foot', () => {
    const s = size(reed);
    expect(s.y).toBeGreaterThan(1.5);
    expect(s.y).toBeLessThan(2.6);
    expect(Math.max(s.x, s.z)).toBeLessThan(2.2);
  });

  it('has more to it than the pond\'s reeds: more blades and leaves, plumes and dead stalks', () => {
    expect(tris(reed)).toBeGreaterThan(tris(pond) * 2);
  });

  it('draws its atlas: every column painted, the plume and the leaves cut out round their shapes', () => {
    const calls = [];
    const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls.push(k); return k === 'createLinearGradient' ? { addColorStop() {} } : undefined; }), set: (t, k, v) => ((t[k] = v), true) });
    drawPlantAtlas(g, 256, 256);
    expect(calls.filter((c) => c === 'fillRect').length).toBeGreaterThan(400);
    expect(calls).toContain('ellipse');
  });
});

describe('the landmark trees\' leaves in the atlas (#955)', () => {
  it('keeps every column drawn before on the pixels it had, and puts the oak\'s, the alder\'s and the willow\'s after them with room for more', () => {
    expect(ATLAS_WIDTH).toBe(1024);
    // On the 512 px atlas the reed's blade was 0 to 32 px, the white patch 204.8 to 230.4 and the holly 480 to 512.
    expect(ATLAS.blade.map((u) => u * ATLAS_WIDTH)).toEqual([0, 32]);
    expect(ATLAS.white.map((u) => u * ATLAS_WIDTH)).toEqual([0.4 * 512, 0.45 * 512]);
    expect(ATLAS.holly.map((u) => u * ATLAS_WIDTH)).toEqual([480, 512]);
    const added = ['oak', 'alder', 'willow'].map((k) => ATLAS[k].map((u) => u * ATLAS_WIDTH));
    expect(added).toEqual([[512, 640], [640, 768], [768, 896]]);
    for (const [k, [, u1]] of Object.entries(ATLAS)) expect(u1 * ATLAS_WIDTH, k).toBeLessThanOrEqual(896); // 896 to 1024 left for the next
  });

  it('paints each of the three on its own column: a leaf drawn in every one, the oak\'s, the alder\'s cones and the willow\'s whips', () => {
    const fills = [];
    const saved = [];
    let at = 0; // how far across the canvas the drawing has been moved (the columns are painted unscaled at 256 tall)
    const g = new Proxy({}, {
      get: (t, k) => {
        if (k in t) return t[k];
        return (...a) => {
          if (k === 'translate') at += a[0];
          if (k === 'save') saved.push(at);
          if (k === 'restore') at = saved.pop() ?? 0;
          if (k === 'fill') fills.push(at);
          return k === 'createLinearGradient' ? { addColorStop() {} } : undefined;
        };
      },
      set: (t, k, v) => ((t[k] = v), true),
    });
    drawPlantAtlas(g, ATLAS_WIDTH, 256);
    for (const k of ['oak', 'alder', 'willow']) {
      const [u0, u1] = ATLAS[k].map((u) => u * ATLAS_WIDTH);
      expect(fills.filter((x) => x >= u0 && x < u1).length, k).toBeGreaterThan(25);
    }
  });
});

describe('a landmark tree\'s crown (#955)', () => {
  const clumps = [[0, 8, 0, 2], [3, 7, 1, 1.6], [-2.5, 7.5, -1, 1.8]].map(([x, y, z, r]) => ({ at: new THREE.Vector3(x, y, z), r }));
  it.each(['oak', 'ash', 'alder', 'willow'])('cuts %s\'s sprays from its own column, as many as asked, two triangles a piece of a spray', (kind) => {
    const geo = leafCrown(seeded(3), kind, clumps, { cards: 200 });
    expect(tris(geo)).toBe(200 * 2 * LEAF_SPRAYS[kind].segs);
    expect(inColumn(geo, LEAF_SPRAYS[kind].col)).toBe(1);
  });
  it('is darker in the middle of the crown than on its outside, and has no solid mass: every triangle a textured card', () => {
    const geo = leafCrown(seeded(3), 'oak', clumps, { cards: 600 });
    const p = geo.attributes.position;
    const c = geo.attributes.color;
    const mid = new THREE.Box3().setFromBufferAttribute(p).getCenter(new THREE.Vector3());
    const inner = [];
    const outer = [];
    for (let i = 0; i < p.count; i++) (new THREE.Vector3().fromBufferAttribute(p, i).distanceTo(mid) < 1.5 ? inner : outer).push(c.getY(i));
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    expect(mean(inner)).toBeLessThan(mean(outer) * 0.9);
  });
  it('grows the oak\'s sprays from its twigs: every spray\'s foot on a twig, as many as asked, from the oak\'s column, darker inside', () => {
    const twigs = Array.from({ length: 12 }, (_, k) => {
      const out = new THREE.Vector3(Math.cos(k), 0.3, Math.sin(k)).normalize();
      return { a: out.clone().multiplyScalar(3).setY(6), b: out.clone().multiplyScalar(4.2).setY(6.4) };
    });
    const geo = twigSprays(seeded(5), 'oak', twigs, { cards: 120 });
    expect(tris(geo)).toBe(120 * 2);
    expect(inColumn(geo, 'oak')).toBe(1);
    // A card's foot is the middle of one of its edges: for every card, some edge's middle is within half a metre of a twig.
    const p = geo.attributes.position;
    const near = (v) => Math.min(...twigs.map(({ a, b }) => {
      const ab = b.clone().sub(a);
      const t = Math.max(0, Math.min(1, v.clone().sub(a).dot(ab) / ab.lengthSq()));
      return a.clone().addScaledVector(ab, t).distanceTo(v);
    }));
    let worst = 0;
    for (let i = 0; i < p.count; i += 6) {
      const c = [0, 1, 2, 3, 4, 5].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k));
      const mids = c.flatMap((x, j) => c.slice(j + 1).map((y) => x.clone().lerp(y, 0.5)));
      worst = Math.max(worst, Math.min(...mids.map(near)));
    }
    expect(worst, 'a spray\'s foot off its twig').toBeLessThan(0.5);
  });
  it('hangs each willow whip from its start on a branch down to its bottom, a narrow strip from the willow\'s column coming to a point', () => {
    const starts = [0, 1, 2, 3].map((k) => ({ at: new THREE.Vector3(Math.cos(k) * 3, 5, Math.sin(k) * 3), out: new THREE.Vector3(Math.cos(k), 0, Math.sin(k)) }));
    const geo = weepingWhips(seeded(4), 'willow', starts, [0.5, 0.5, 1, 1], { width: 0.3 });
    expect(inColumn(geo, 'willow')).toBe(1);
    const p = geo.attributes.position;
    const box = new THREE.Box3().setFromBufferAttribute(p);
    expect(box.max.y, 'a whip rises a little off its branch before it falls').toBeLessThan(5.45);
    expect(box.min.y).toBeGreaterThan(0.45);
    expect(box.min.y).toBeLessThan(0.6);
    // Each whip leaves its branch: some piece has an edge whose middle is within 10 cm of its start.
    const mids = [];
    for (let i = 0; i < p.count; i += 6) {
      const c = [0, 1, 2, 3, 4, 5].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k));
      mids.push(...c.flatMap((x, j) => c.slice(j + 1).map((y) => x.clone().lerp(y, 0.5))));
    }
    for (const s of starts) expect(Math.min(...mids.map((m) => m.distanceTo(s.at))), 'a whip off its branch').toBeLessThan(0.1);
    // And it comes to a point: its lowest piece is a fifth as wide as its top or less.
    let lowest = Infinity;
    let width = 0;
    for (let i = 0; i < p.count; i += 3) {
      const ys = [0, 1, 2].map((k) => p.getY(i + k));
      if (Math.min(...ys) < lowest) {
        lowest = Math.min(...ys);
        const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)).sort((a, b) => a.y - b.y);
        width = v[0].distanceTo(v[1]);
      }
    }
    expect(width).toBeLessThan(0.3 / 5 + 0.05);
  });
});

describe('the wet edges\' and the meadow\'s other plants (#999)', () => {
  const r = seeded(9);
  const cases = [
    ['rush', rushModel(r), [0.6, 1.3]],
    ['sedge', sedgeModel(r), [0.4, 1.2]],
    ['tussock', tussockModel(r), [0.25, 0.7]],
    ['thistle', thistleModel(r), [0.7, 1.3]],
    ['dock', dockModel(r), [0.6, 1.4]],
    ['cowpat', cowpatModel(r), [0.02, 0.08]],
  ];
  it.each(cases)('builds a %s its real height, textured or coloured', (name, geo, [lo, hi]) => {
    const s = size(geo);
    expect(s.y).toBeGreaterThan(lo);
    expect(s.y).toBeLessThan(hi);
    expect(geo.attributes.uv.count).toBe(geo.attributes.position.count);
    expect(geo.attributes.color.count).toBe(geo.attributes.position.count);
  });
});

describe('Brook Meadow\'s grazing (#999)', () => {
  let c;
  let places;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildRiverside } = await import('../src/world/riverProps.ts');
    c = { ...headlessContext(), drawDistance: { add: (g) => g } };
    places = riversidePlaces(LAYOUT, c.heights.brook);
    buildRiverside(c);
  });

  it('has tussocks, thistles, docks and cowpats in Brook Meadow, none in the water', () => {
    const poly = LAYOUT.hill.riverside.points;
    for (const key of ['tussocks', 'thistles', 'docks', 'dung']) {
      expect(places[key].length, key).toBeGreaterThan(RIVERSIDE_COUNTS[key] * 0.8);
      for (const p of places[key]) {
        expect(pointInPolygon(poly, p.x, p.z), key).toBe(true);
        expect(c.heights.brook.waterAt(p.x, p.z), key).toBe(0);
      }
    }
  });

  it('draws each of them through `tiledInstances`: a group of instanced tiles, each with its tile\'s bounds', () => {
    for (const name of ['meadowTussocks', 'thistles', 'docks', 'cowpats', 'rushes', 'sedge', 'reeds-tall', 'crossingStones']) {
      const group = c.scene.children.find((o) => o.name === name);
      expect(group, name).toBeDefined();
      expect(group.children.length, name).toBeGreaterThan(0);
      for (const tile of group.children) {
        expect(tile.isInstancedMesh, name).toBe(true);
        expect(tile.userData.tile, name).toBeDefined();
      }
    }
  });

  it('builds the brook\'s stock fence as a set piece of its own', () => {
    const fence = c.scene.children.find((o) => o.name === 'brookFence');
    expect(fence).toBeDefined();
    expect(fence.userData.count.posts).toBeGreaterThan(50);
    expect(fence.userData.count.spans).toBeGreaterThan(60);
  });
});
