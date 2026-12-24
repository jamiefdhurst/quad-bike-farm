import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WEED_KINDS, WEED_HEIGHT, weedModel, weedModels, nettleModel, MOOR_PAGE } from '../src/world/kits/nature.ts';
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

  it('a nettle is cut from its own leaf in the atlas, its leaves in pairs all the way up its stems', () => {
    const geo = nettleModel(seeded(5), { height: 0.8, stems: 4, nodes: 5 });
    const uv = geo.getAttribute('uv');
    let inLeaf = 0;
    for (let i = 0; i < uv.count; i++) if (uv.getX(i) >= MOOR_PAGE.nettle[0] && uv.getX(i) <= MOOR_PAGE.nettle[1]) inLeaf++;
    expect(inLeaf / uv.count).toBeGreaterThan(0.5);
    const p = geo.getAttribute('position');
    const heights = new Set();
    for (let i = 0; i < p.count; i++) heights.add(Math.floor(p.getY(i) / 0.1));
    expect(heights.size).toBeGreaterThanOrEqual(7); // leaves from the foot to the top, not one tier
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
