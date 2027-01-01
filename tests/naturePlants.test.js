import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { LAYOUT } from '../src/world/layout.ts';
import { pointInPolygon } from '../src/world/polygons.ts';
import { riversidePlaces, RIVERSIDE_COUNTS } from '../src/world/riverPlaces.ts';
import { ATLAS, ATLAS_WIDTH, LEAF_SPRAYS, leafCrown, twigSprays, drawPlantAtlas, reedModel, rushModel, sedgeModel, tussockModel, thistleModel, dockModel, cowpatModel } from '../src/world/kits/nature.ts';
import { frondGeometry, OLD_POND_REED_DRAWS, POND_REED } from '../src/world/hillProps.ts';
import { OLD_WEED_DRAWS } from '../src/world/riverProps.ts';
import { seeded, streamFor } from '../src/world/propStreams.ts';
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
  it('keeps every column drawn before on the pixels it had, and puts the oak\'s and the alder\'s after them with room for more', () => {
    expect(ATLAS_WIDTH).toBe(1024);
    // On the 512 px atlas the reed's blade was 0 to 32 px, the white patch 204.8 to 230.4 and the holly 480 to 512.
    expect(ATLAS.blade.map((u) => u * ATLAS_WIDTH)).toEqual([0, 32]);
    expect(ATLAS.white.map((u) => u * ATLAS_WIDTH)).toEqual([0.4 * 512, 0.45 * 512]);
    expect(ATLAS.holly.map((u) => u * ATLAS_WIDTH)).toEqual([480, 512]);
    const added = ['oak', 'alder'].map((k) => ATLAS[k].map((u) => u * ATLAS_WIDTH));
    expect(added).toEqual([[512, 640], [640, 768]]);
    for (const [k, [, u1]] of Object.entries(ATLAS)) expect(u1 * ATLAS_WIDTH, k).toBeLessThanOrEqual(768); // 768 to 1024 is the willow's, WILLOW_ATLAS (#564)
  });

  it('paints each of the two on its own column: a leaf drawn in every one, the oak\'s and the alder\'s with its cones', () => {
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
    for (const k of ['oak', 'alder']) {
      const [u0, u1] = ATLAS[k].map((u) => u * ATLAS_WIDTH);
      expect(fills.filter((x) => x >= u0 && x < u1).length, k).toBeGreaterThan(25);
    }
  });
});

describe('a landmark tree\'s crown (#955)', () => {
  const clumps = [[0, 8, 0, 2], [3, 7, 1, 1.6], [-2.5, 7.5, -1, 1.8]].map(([x, y, z, r]) => ({ at: new THREE.Vector3(x, y, z), r }));
  it.each(['oak', 'ash', 'alder'])('cuts %s\'s sprays from its own column, as many as asked, two triangles a piece of a spray', (kind) => {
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

describe('a sedge\'s flower heads (#1724)', () => {
  it('each sit on the end of a stem', () => {
    const geo = sedgeModel(seeded(9));
    const [p, c] = [geo.attributes.position, geo.attributes.color];
    const brown = new THREE.Color('#4a3a24');
    const heads = [];
    const stems = [];
    for (let i = 0; i < p.count; i++) (Math.abs(c.getX(i) - brown.r) + Math.abs(c.getY(i) - brown.g) + Math.abs(c.getZ(i) - brown.b) < 1e-3 ? heads : stems).push(new THREE.Vector3().fromBufferAttribute(p, i));
    expect(heads.length).toBeGreaterThan(0);
    // A head's points are within its own 9 cm of each other: each head has a point within two centimetres of a stem's (they were 15 cm clear of them).
    const loose = heads.filter((h) => !heads.some((q) => q.distanceTo(h) < 0.095 && stems.some((s) => s.distanceTo(q) < 0.02)));
    expect(loose).toEqual([]);
  });
});

describe('a sedge\'s flower stems (#2300)', () => {
  it('are as wide seen from the side as from the front, from the foot to the head, in no more triangles than the flat ones took', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const geo = sedgeModel(seeded(seed));
      const [p, c] = [geo.attributes.position, geo.attributes.color];
      const brown = new THREE.Color('#4a3a24');
      const isHead = (i) => Math.abs(c.getX(i) - brown.r) + Math.abs(c.getY(i) - brown.g) + Math.abs(c.getZ(i) - brown.b) < 1e-3;
      const HEAD = 24; // points in a head: eight faces
      const STEM = 54; // and in its stem just before it: three sides of three pieces
      let stems = 0;
      for (let i = STEM; i < p.count; i++) {
        if (!isHead(i) || isHead(i - 1)) continue;
        expect(isHead(i + HEAD - 1)).toBe(true);
        stems++;
        for (let piece = 0; piece < 3; piece++) {
          // The three corners of the stem at the foot of this piece, seen from every way round it.
          const ring = [0, 1, 2].map((side) => new THREE.Vector3().fromBufferAttribute(p, i - STEM + piece * 18 + side * 6));
          const widths = Array.from({ length: 24 }, (_, k) => {
            const across = ring.map((v) => v.x * Math.cos((k / 24) * Math.PI) + v.z * Math.sin((k / 24) * Math.PI));
            return Math.max(...across) - Math.min(...across);
          });
          expect(Math.min(...widths), `seed ${seed}, piece ${piece}`).toBeGreaterThan(0.85 * Math.max(...widths));
          expect(Math.min(...widths)).toBeGreaterThan(0.006);
        }
      }
      expect(stems).toBeGreaterThanOrEqual(2);
    }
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

describe('the reed, the rush and the sedge as the real plants (#1680)', () => {
  const verts = (geo, pick) => Array.from({ length: geo.attributes.position.count }, (_, i) => i).filter(pick).map((i) => new THREE.Vector3().fromBufferAttribute(geo.attributes.position, i));
  const inCol = (geo, col) => (i) => geo.attributes.uv.getX(i) >= ATLAS[col][0] && geo.attributes.uv.getX(i) <= ATLAS[col][1];
  /** How far a point is from the nearest of a model's triangles. */
  const gap = (at, points) => {
    const t = new THREE.Triangle();
    const near = new THREE.Vector3();
    let best = Infinity;
    for (let i = 0; i + 2 < points.length; i += 3) best = Math.min(best, t.set(points[i], points[i + 1], points[i + 2]).closestPointToPoint(at, near).distanceTo(at));
    return best;
  };
  it('carries every plume on the end of a stem and every rush\'s flowers on a stem, whatever the seed', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const reed = reedModel(seeded(seed));
      const plumes = verts(reed, inCol(reed, 'plume'));
      const stems = verts(reed, inCol(reed, 'blade'));
      expect(plumes.length % 12).toBe(0);
      for (let i = 0; i < plumes.length; i += 12) expect(gap(plumes[i].clone().lerp(plumes[i + 1], 0.5), stems), `reed ${seed}`).toBeLessThan(0.008); // the middle of a card's foot
      const rush = rushModel(seeded(seed));
      const tufts = verts(rush, inCol(rush, 'plume'));
      const green = verts(rush, inCol(rush, 'rush'));
      expect(tufts.length).toBeGreaterThan(0);
      for (let i = 0; i < tufts.length; i += 18) { // three cards of six points round the one place
        const mid = tufts.slice(i, i + 18).reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(18);
        expect(gap(mid, green), `rush ${seed}`).toBeLessThan(0.02);
      }
    }
  });
  it('takes as many numbers as it did and no more triangles, so nothing dealt after one moves and the pit\'s view costs no more', () => {
    const made = (make) => Array.from({ length: 6 }, (_, k) => {
      const r = seeded(k + 1);
      let n = 0;
      return [tris(make(() => (n++, r()))), n];
    });
    const was = { reed: [[256, 124], [256, 124], [240, 122], [256, 124], [272, 126], [264, 125]], rush: [[460, 291], [460, 291], [560, 296], [440, 290], [540, 295], [460, 291]], sedge: [[278, 87], [278, 87], [252, 85], [252, 85], [252, 85], [278, 87]] }; // main's before #1680
    for (const [k, make] of Object.entries({ reed: reedModel, rush: rushModel, sedge: sedgeModel })) {
      made(make).forEach(([t, n], i) => {
        expect(n, `${k} ${i + 1}'s numbers`).toBe(was[k][i][1]);
        expect(t, `${k} ${i + 1}'s triangles`).toBeLessThanOrEqual(was[k][i][0]);
      });
    }
  });
  it('leaves the Moor\'s rush as it was', () => {
    const geo = rushModel(seeded(5), { height: 0.8, stems: 28, onStem: true });
    const hash = (a) => Array.from(a, (v) => v.toFixed(5)).join(',').split('').reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
    expect(['position', 'color', 'uv', 'normal'].map((k) => hash(geo.attributes[k].array).toString(16))).toEqual(['794684c9', 'ee0417ab', '8da1ab67', '4e101fb1']);
  });
  it('draws a pond\'s reeds from the same model in no more triangles than its plain fronds plus a plume, and takes the numbers they took', () => {
    let n = 0;
    const fronds = frondGeometry(() => (n++, 0.5), 6, 1.3, 0.035, 0.12);
    expect(n).toBe(OLD_POND_REED_DRAWS);
    const reed = reedModel(streamFor('pondReeds'), POND_REED);
    expect(inColumn(reed, 'blade')).toBeGreaterThan(0.5);
    expect(tris(reed)).toBeLessThanOrEqual(tris(fronds) + 8);
  });
  it('takes the numbers the meadow\'s old thistle and dock took, so the tints after them are as they were', () => {
    const r = streamFor('riversideModels');
    let n = 0;
    const count = () => (n++, r());
    const took = (make) => { const from = n; make(count); return n - from; };
    for (const make of [rushModel, sedgeModel, tussockModel]) make(count);
    expect({ thistle: took(thistleModel), dock: took(dockModel) }).toEqual(OLD_WEED_DRAWS);
  });
});
