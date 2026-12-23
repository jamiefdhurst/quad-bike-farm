import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  ATLAS, ashModel, beechModel, birchModel, hazelModel, hollyModel, snagModel, farTreeModel, farShrubModel,
} from '../src/world/kits/nature.ts';
import { seeded } from '../src/world/propStreams.ts';
import { WOOD_AUTUMN, WOOD_WINTER } from '../src/world/autumnView.ts';

// The wood's trees from the nature kit (#848): each a real tree's size, cut from the plants' atlas in the plants' one material, inside its triangles
// near and far, and its far version the same tree, thinned.

const size = (geo) => {
  geo.computeBoundingBox();
  return geo.boundingBox.getSize(new THREE.Vector3());
};
const tris = (geo) => geo.attributes.position.count / 3;
/** The share of a model's vertices whose u falls in atlas column `col`. */
const inColumn = (geo, col) => {
  const uv = geo.attributes.uv;
  let n = 0;
  for (let i = 0; i < uv.count; i++) if (uv.getX(i) >= ATLAS[col][0] && uv.getX(i) <= ATLAS[col][1]) n++;
  return n / uv.count;
};

const TREES = {
  ash: { make: (r) => ashModel(r), height: [13, 19], bark: 'ashBark', leaves: 'ash', far: farTreeModel },
  beech: { make: (r) => beechModel(r), height: [14, 21], bark: 'beechBark', leaves: 'beech', far: farTreeModel },
  birch: { make: (r) => birchModel(r, { height: 12, mature: true }), height: [11, 14], bark: 'silverBark', leaves: 'birchSpray', far: farTreeModel },
  hazel: { make: (r) => hazelModel(r), height: [3.5, 6.5], bark: 'beechBark', leaves: 'hazel', far: farShrubModel },
  holly: { make: (r) => hollyModel(r), height: [4.5, 6.5], bark: 'beechBark', leaves: 'holly', far: farShrubModel },
};

describe('the wood\'s trees (#848)', () => {
  for (const [name, t] of Object.entries(TREES)) {
    describe(name, () => {
      const geo = t.make(seeded(name.length * 31));
      const far = t.far(geo);

      it('stands its own height, from its foot at the origin', () => {
        const s = size(geo);
        expect(s.y).toBeGreaterThan(t.height[0]);
        expect(s.y).toBeLessThan(t.height[1]);
        expect(geo.boundingBox.min.y).toBeGreaterThan(-0.4);
        expect(geo.boundingBox.min.y).toBeLessThan(0);
      });

      it('has its bark on its own column and its leaves on theirs', () => {
        expect(inColumn(geo, t.bark)).toBeGreaterThan(0.05);
        expect(inColumn(geo, t.leaves)).toBeGreaterThan(0.2);
      });

      it('costs at most 4,000 triangles near and 1,200 far, and its far version is the lighter by half', () => {
        expect(tris(geo)).toBeLessThanOrEqual(4000);
        expect(tris(far)).toBeLessThanOrEqual(1200);
        expect(tris(far)).toBeLessThan(tris(geo) / 2);
      });

      it('stays inside those whatever it is dealt', () => {
        for (let i = 0; i < 24; i++) {
          const g = t.make(seeded(1000 + i));
          expect(tris(g)).toBeLessThanOrEqual(4000);
          expect(tris(t.far(g))).toBeLessThanOrEqual(1200);
        }
      });

      it('keeps its far version where the tree stands, a crown about as wide', () => {
        const near = size(geo);
        const away = size(far);
        expect(far.boundingBox.max.y).toBeGreaterThan(geo.boundingBox.max.y * 0.8); // as tall: a shrub's far version has no stems under it
        expect(away.x).toBeGreaterThan(near.x * 0.6);
        expect(away.z).toBeGreaterThan(near.z * 0.6);
      });

      it('is dealt the same from the same stream', () => {
        expect(tris(t.make(seeded(name.length * 31)))).toBe(tris(geo));
      });
    });
  }

  it('makes a grown birch only when asked: the young one the pit and the river take is as it was', () => {
    const young = birchModel(seeded(4));
    expect(inColumn(young, 'birchSpray')).toBe(0);
    expect(size(young).y).toBeLessThan(6);
  });

  it('stands the snag dead: bleached wood and no leaves, a stump of a tree about 8 m tall', () => {
    const snag = snagModel(seeded(9));
    expect(size(snag).y).toBeGreaterThan(7);
    expect(size(snag).y).toBeLessThan(10);
    for (const col of ['ash', 'beech', 'birchSpray', 'hazel', 'holly', 'birch']) expect(inColumn(snag, col)).toBe(0);
    expect(inColumn(snag, 'deadBark')).toBeGreaterThan(0.4);
    expect(tris(farTreeModel(snag))).toBeLessThan(200);
  });

  it('turns the leaves with `leaf` and leaves the bark alone', () => {
    const plain = ashModel(seeded(2));
    const gold = ashModel(seeded(2), { leaf: [2, 1, 0.5] });
    const colour = (geo, i) => [0, 1, 2].map((c) => geo.attributes.color.getComponent(i, c));
    const solid = plain.userData.solid; // in triangles: the first spray's first vertex is three times on
    expect(colour(gold, 0)).toEqual(colour(plain, 0));
    const leafAt = solid * 3 + 1;
    const [r0, g0, b0] = colour(plain, leafAt);
    const [r1, g1, b1] = colour(gold, leafAt);
    expect(r1 / r0).toBeGreaterThan(1.3);
    expect(b1 / b0).toBeLessThan(0.8);
    expect(Math.abs(g1 / g0 - 1)).toBeLessThan(0.05);
  });

  it('refuses to thin something that is not one of the wood\'s trees', () => {
    expect(() => farTreeModel(new THREE.BoxGeometry(1, 1, 1))).toThrow(TypeError);
  });
});

describe('the wood\'s trees in autumn and winter (#848)', () => {
  it('turns each kind its own colour: birch and hazel yellow, beech copper, ash still mostly green, holly evergreen', () => {
    const [br, bg, bb] = WOOD_AUTUMN.birch;
    expect(br).toBeGreaterThan(bg);
    expect(bg).toBeGreaterThan(1);
    expect(bb).toBeLessThan(1);
    expect(WOOD_AUTUMN.hazel[0]).toBeGreaterThan(WOOD_AUTUMN.hazel[1]);
    expect(WOOD_AUTUMN.beech[0] / WOOD_AUTUMN.beech[1]).toBeGreaterThan(br / bg); // redder than the birch: copper
    expect(Math.max(...WOOD_AUTUMN.ash) - Math.min(...WOOD_AUTUMN.ash)).toBeLessThan(0.5);
    expect(WOOD_AUTUMN.holly).toEqual([1, 1, 1]);
  });

  it('dulls them in winter, all but the holly', () => {
    for (const [kind, tint] of Object.entries(WOOD_WINTER)) {
      if (kind === 'holly') expect(tint).toEqual([1, 1, 1]);
      else for (const c of tint) expect(c).toBeLessThan(1);
    }
  });
});
