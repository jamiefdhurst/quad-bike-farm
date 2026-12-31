import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WEED_KINDS, WEED_HEIGHT, weedModel, weedModels, drawMoorPage, weedMaterial, cottonHeadModel, cowpatModel, MOOR_PAGE, MOOR_PAGE_WIDTH, MOOR_PAGE_HEIGHT } from '../src/world/kits/nature.ts';
import { seeded } from '../src/world/propStreams.ts';
import { sourceFiles, readSource } from '../tools/sourceFiles.mjs';

// One weed kit (#1422): every place's nettles, docks, grass tufts, thistles and cow parsley are the nature kit's models, with leaves every way, where
// each place once built its own as a few crossed cards. Where each weed stands is held by weedKitStill.test.js.

const size = (geo) => {
  geo.computeBoundingBox();
  return geo.boundingBox.getSize(new THREE.Vector3());
};

/** How many of `sectors` compass sectors a model's surfaces face, by the horizontal part of each triangle's normal (either face: they are two-sided). */
function waysFaced(geo, sectors = 12) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const seen = new Set();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.length() < 1e-9) continue;
    n.normalize();
    if (Math.abs(n.y) > 0.97) continue; // facing straight up or down: no way round
    for (const s of [1, -1]) seen.add(Math.floor(((Math.atan2(s * n.z, s * n.x) + Math.PI) / (2 * Math.PI)) * sectors) % sectors);
  }
  return seen.size;
}

/** The Moor's page painted on a stand-in canvas: each plain rectangle filled, with its colour, and the strength of each wash laid under a sprig. */
function paintedPage() {
  const rects = [];
  const washes = [];
  const state = { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '' };
  const g = new Proxy(state, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (k === 'fillRect') return (...at) => (t.globalCompositeOperation === 'destination-over' ? washes.push(t.globalAlpha) : rects.push({ at, fill: t.fillStyle }));
      return () => {};
    },
  });
  drawMoorPage(g);
  return { rects, washes };
}

describe('the weed kit (#1422)', () => {
  it.each(WEED_KINDS)('builds a %s, about its own height', (kind) => {
    const geo = weedModel(kind, seeded(3));
    expect(geo.getAttribute('position').count).toBeGreaterThan(30);
    expect(geo.getAttribute('uv')).toBeDefined();
    expect(geo.getAttribute('color')).toBeDefined();
    const s = size(geo);
    expect(s.y).toBeGreaterThan(WEED_HEIGHT[kind] * 0.6);
    expect(s.y).toBeLessThan(WEED_HEIGHT[kind] * 1.5);
  });

  it.each(WEED_KINDS)('a %s has leaves facing more than four ways, where a crossed card faces four', (kind) => {
    const card = mergeGeometries([new THREE.PlaneGeometry(0.45, 0.45), new THREE.PlaneGeometry(0.45, 0.45).rotateY(Math.PI / 2)]); // the yard's old nettle
    expect(waysFaced(card)).toBe(4);
    expect(waysFaced(weedModel(kind, seeded(11)))).toBeGreaterThanOrEqual(8); // of twelve
  });

  it.each(WEED_KINDS)('a %s is cards of its own painted sprig on the Moor\'s page, a few dozen triangles, fewer where light', (kind) => {
    const geo = weedModel(kind, seeded(5));
    const uv = geo.getAttribute('uv');
    const columns = [MOOR_PAGE[`${kind}Sprig`], ...(kind === 'dock' ? [MOOR_PAGE.dockLeaf] : [])]; // a dock's rosette is its leaf's cards
    for (let i = 0; i < uv.count; i++) expect(columns.some(([u0, u1]) => uv.getX(i) >= u0 && uv.getX(i) <= u1)).toBe(true);
    const tris = geo.getAttribute('position').count / 3;
    expect(tris).toBeLessThanOrEqual(64); // the round-3 models were hundreds each: the yard's 76 weeds about 20k
    expect(weedModel(kind, seeded(5), { light: true }).getAttribute('position').count / 3).toBeLessThanOrEqual(tris / 2);
  });

  it('keeps the page\'s white patch clear of the dock\'s leaf and the nettle on either side of it, and under every part that reads it (#1567)', () => {
    // At 10 m a leaf's smaller mipmaps take in what is painted beside its column: the patch, once its whole column, drew a white line on nettles and a pale ring on docks.
    const [W, H] = [MOOR_PAGE_WIDTH, MOOR_PAGE_HEIGHT];
    const { rects, washes } = paintedPage();
    const [x, y, w, h] = rects.find((r) => r.fill === '#ffffff').at;
    expect(x - MOOR_PAGE.dockLeaf[1] * W).toBeGreaterThanOrEqual(16);
    expect(MOOR_PAGE.nettleSprig[0] * W - (x + w)).toBeGreaterThanOrEqual(16);
    for (const geo of [cottonHeadModel(), cowpatModel(seeded(2))]) {
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        const [px, py] = [uv.getX(i) * W, (1 - uv.getY(i)) * H];
        if (uv.getX(i) < MOOR_PAGE.white[0]) continue; // the cotton's own column
        expect(px > x + 1 && px < x + w - 1 && py > y + 1 && py < y + h - 1).toBe(true);
      }
    }
    expect(washes.length).toBe(4); // the nettle's, the dock's, its leaf's and the cow parsley's clear ground
    for (const alpha of washes) expect(alpha).toBeLessThan(weedMaterial('nettle').alphaTest / 2); // never drawn itself
  });

  it('makes each kind a place asks for, in its order, at its scale', () => {
    const pairs = weedModels(seeded(1), ['dock', 'grass'], { scale: 0.5 });
    expect(pairs.map(([k]) => k)).toEqual(['dock', 'grass']);
    expect(size(pairs[0][1]).y).toBeLessThan(WEED_HEIGHT.dock * 0.8);
  });
});

// The files that once built their own weeds, and the verge's, which built a fourth set (the issue's Every: line, `weed` over src/world).
const PLACES = ['src/world/yardKit.ts', 'src/world/lineUpBays.ts', 'src/world/laneVerge.ts', 'src/world/quarryProps.ts', 'src/world/landmarkProps.ts'];

describe('every place takes its weeds from the kit (#1422)', () => {
  it.each(PLACES)('%s takes its weeds from the nature kit', (path) => {
    expect(readSource(path)).toMatch(/import \{[^}]*\bweedModels?\b[^}]*\} from '\.\/kits\/nature\.ts'/);
  });

  it('no file in src/world but the kit builds a weed model or a weed texture of its own', () => {
    const own = /\b(nettle|dock|parsley|weed|umbel)\w*(Texture|Geometry|Model|Card)\s*\(/i;
    const makers = sourceFiles('src/world').filter((f) => !f.endsWith('kits/nature.ts')).flatMap((f) => readSource(f).split('\n')
      .filter((l) => /^\s*(export )?function /.test(l) && own.test(l)).map((l) => `${f}: ${l.trim()}`));
    expect(makers).toEqual([]);
  });
});
