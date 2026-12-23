// #738: the logs, the cones, the tyre rack and the workshop's kit brought up to the standard. What a test can hold of it: each model's draws from
// the props' streams are what they were (so nothing else on the farm moves), no two of its faces fight, and the differences the brief names are there.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
});

/** A random that counts how many times it is drawn from. */
function counted() {
  let n = 0;
  let s = 7;
  const random = () => {
    n++;
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return { random, drawn: () => n };
}

describe('the logs\' bark and cut ends (#738)', () => {
  it('draw from the props\' stream exactly what the old log bark and ends did, so nothing built after them moves', async () => {
    const { barkTexture, logEndTexture } = await import('../src/world/neighbourTextures.ts');
    const bark = counted();
    barkTexture(bark.random);
    expect(bark.drawn()).toBe(90 * 6 + 14 * 4); // the old bark's streaks and lichen flecks
    // The ends' rings, counted out on the old 128-pixel face, and the two splits: the same draws for the same stream as before.
    const ends = counted();
    logEndTexture(ends.random);
    const again = counted();
    let rings = 0;
    for (let r = 64 * 0.85; r > 3; r -= 3 + again.random() * 3) rings++;
    expect(ends.drawn()).toBe(rings * 4 + 2);
  });

  it('give the bark kind to the timber kit, the logs\' and the brushwood\'s', async () => {
    const { TIMBER_KINDS, timberTexture } = await import('../src/world/kits/timber.ts');
    expect(TIMBER_KINDS).toContain('bark');
    expect(timberTexture(counted().random, 'bark').image).toBeTruthy();
  });
});

describe('the tyre rack (#738)', () => {
  it('is a welded steel frame on foot plates, its boards lying on its rails, and nothing fights', async () => {
    const { buildTyreRackModel } = await import('../src/workshop/tyreRackModel.ts');
    const rack = buildTyreRackModel();
    const frame = rack.children[0];
    expect(frame.children.length).toBeLessThanOrEqual(5); // merged by material: paint, welds, bolts, boards
    expect(coplanarOverlaps(frame, { gap: 0.001, minArea: 2e-5, textured: true })).toEqual([]);
    const box = new THREE.Box3().setFromObject(frame);
    expect(box.min.y).toBeGreaterThanOrEqual(0); // the foot plates bedded in the barn's floor, its top a centimetre or so up
    expect(box.min.y).toBeLessThan(0.012);
  });

  it('shows each bay\'s stack whatever it held when first drawn, and a tied tag only with a tyre to tie it to', async () => {
    const { buildTyreRackModel, BAYS } = await import('../src/workshop/tyreRackModel.ts');
    const rack = buildTyreRackModel();
    const stacks = rack.children.filter((o) => o instanceof THREE.InstancedMesh);
    expect(stacks).toHaveLength(BAYS.length);
    for (const s of stacks) expect(s.boundingSphere?.radius ?? 0).toBeGreaterThan(0.1); // bounded by the whole stack, not the empty one
    const tags = rack.children.filter((o) => o.name === 'tyreTag');
    expect(tags).toHaveLength(BAYS.filter((b) => b.tied).length);
    rack.userData.setCounts({});
    for (const t of tags) expect(t.visible).toBe(false);
    rack.userData.setCounts({ tyreUtv: 1, tyreTrike: 2 });
    for (const t of tags) expect(t.visible).toBe(true);
  });
});

describe('the helmet hooks (#738)', () => {
  it('are a painted board screwed to the wall with a bent hook for each thing, in one merged group, and nothing fights', async () => {
    const { HelmetHooks, HOOK_ITEMS } = await import('../src/world/helmetHooks.ts');
    const layout = { helmetHooks: { x: 0, z: 0, y: 1.5, length: 1.6 } };
    const hooks = new HelmetHooks(new THREE.Group(), layout, () => 0);
    const board = hooks.group.getObjectByName('hooksBoard');
    expect(board).toBeTruthy();
    expect(board.children.length).toBeLessThanOrEqual(3); // the board, the hooks' paint and the steel (the bends and the screws)
    expect(coplanarOverlaps(board, { gap: 0.001, minArea: 2e-5, textured: true })).toEqual([]);
    expect(Object.keys(hooks.items)).toEqual(HOOK_ITEMS);
  });
});

describe('the spares rack (#738)', () => {
  it('is slotted angle and pressed-steel shelves in one merged frame that nothing fights, with its bins labelled by hand', async () => {
    const { buildSparesModel } = await import('../src/workshop/sparesModel.ts');
    const rack = buildSparesModel();
    const frame = rack.getObjectByName('rackFrame');
    expect(frame.children.length).toBeLessThanOrEqual(5); // the board, the angle, the two shelves' paint and the bolts
    expect(coplanarOverlaps(frame, { gap: 0.001, minArea: 2e-5, textured: true })).toEqual([]);
    for (const text of ['PLUGS', 'PISTONS', 'TUBES']) {
      const bin = rack.getObjectByName(`bin ${text}`);
      expect(bin, text).toBeTruthy();
      expect(coplanarOverlaps(bin, { gap: 0.001, minArea: 2e-5, textured: true }), text).toEqual([]);
    }
  });
});

describe('the generator (#738)', () => {
  it('has its fixed parts merged, two sockets, a toggle that shows it running and a maker\'s plate', async () => {
    const { buildGeneratorModel } = await import('../src/items/generatorModel.ts');
    const { group, set } = buildGeneratorModel();
    const body = group.getObjectByName('generatorBody');
    expect(body.children.length).toBeLessThanOrEqual(12);
    expect(group.getObjectByName('generatorPlate')).toBeTruthy();
    const lever = group.getObjectByName('toggleLever');
    set({ running: true });
    const on = lever.rotation.x;
    set({ running: false });
    expect(lever.rotation.x).not.toBe(on);
  });
});

describe('the compressor (#738)', () => {
  it('has its fixed parts merged, the detail kit\'s gauge and knob, a data plate, oil by the pump and its air line coiled', async () => {
    const { buildCompressor } = await import('../src/workshop/shedModels.ts');
    const { group, size } = buildCompressor();
    expect(size).toEqual({ x: 0.95, y: 0.95, z: 0.5 });
    expect(group.getObjectByName('compressorBody').children.length).toBeLessThanOrEqual(8);
    for (const name of ['gaugeBezel', 'rotaryKnob', 'compressorPlate', 'pumpOil', 'airLine']) expect(group.getObjectByName(name), name).toBeTruthy();
    expect(group.getObjectByName('pumpOil').castShadow).toBe(false);
  });
});

describe('the brushwood (#738)', () => {
  it('draws what the old bundle did, is barked with pale cut ends, and has its twine round the outside of the sticks', async () => {
    const { buildBundle } = await import('../src/items/brushwood.ts');
    const { barkMaterial, cutEndMaterial } = await import('../src/world/kits/timber.ts');
    const { random, drawn } = counted();
    const g = buildBundle(random);
    expect(drawn()).toBe(16 * 7 + 4 * 4); // sixteen sticks and four leafy tufts, as before
    const used = new Set();
    g.traverse((o) => o.isMesh && used.add(o.material));
    expect(used.has(barkMaterial())).toBe(true);
    expect(used.has(cutEndMaterial())).toBe(true);
    const size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(1.1);
    expect(size.x).toBeLessThan(1.45);
  });
});

describe('the trolley jack (#738)', () => {
  it('has its handle in two tubes with a sleeve, a release valve at its foot, castors on forks, its badge and oil under it', async () => {
    const { buildJack } = await import('../src/workshop/jackModel.ts');
    const jack = buildJack();
    const handle = jack.getObjectByName('jackHandle');
    expect(handle.children.length).toBe(5); // two tubes, the sleeve, the grip and the cap
    expect(jack.getObjectByName('jackReleaseValve')).toBeTruthy();
    expect(jack.getObjectByName('jackBadge')).toBeTruthy();
    const oil = jack.getObjectByName('jackOil');
    expect(oil.castShadow).toBe(false);
    expect(oil.position.y).toBeGreaterThan(0.011); // over the barn's slab, not under it
    expect(jack.getObjectByName('jackDetail').children.length).toBeLessThanOrEqual(5);
  });
});

describe('the inspection pit (#738)', () => {
  it('is lined in shuttered concrete, its kerb scraped at its corners, its treads trowelled and its size what it was', async () => {
    const { buildPit } = await import('../src/workshop/shedModels.ts');
    const { CONCRETE_KINDS } = await import('../src/world/kits/concrete.ts');
    expect(CONCRETE_KINDS).toContain('shuttered');
    const { group, size } = buildPit();
    expect(size).toEqual({ x: 1.9 * 2 + 0.6, y: 1.4, z: 0.45 * 2 + 0.4 });
    const stains = group.children.filter((c) => c.name === 'pitOil');
    expect(stains).toHaveLength(4); // two soaked into the floor, two run down the lining
    // Every step's box has its tread on a material of its own, apart from its sides.
    const steps = group.children.filter((c) => Array.isArray(c.material));
    expect(steps).toHaveLength(4);
    for (const s of steps) expect(s.material[2]).not.toBe(s.material[0]);
  });
});

describe('the cut-out stuffs\' shadows (#831)', () => {
  it('give every mesh cut out over a map one shared shadow material, made before play, and leave the rest to three.js', async () => {
    const { cutOutShadows } = await import('../src/world/kits/workshop.ts');
    const g = new THREE.Group();
    const cut = () => new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.5 }));
    const tray = cut();
    const grille = cut();
    const body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
    g.add(tray, grille, body);
    cutOutShadows(g);
    expect(tray.customDepthMaterial).toBeInstanceOf(THREE.MeshDepthMaterial);
    expect(grille.customDepthMaterial).toBe(tray.customDepthMaterial);
    expect(tray.customDepthMaterial.depthPacking).toBe(THREE.RGBADepthPacking);
    expect(body.customDepthMaterial).toBeUndefined();
  });
});

describe('no two faces fight on the models brought to detail (#738)', () => {
  // Labels, plates and badges sit a millimetre off their faces on purpose, drawn over with a polygon offset: left out, as the helper says.
  const decal = (o) => /Plate|Badge|Hazard|plate|decal/.test(o.name);
  const fights = (model) => coplanarOverlaps(model, { gap: 0.001, minArea: 2e-5, textured: true, skip: decal }).map((f) => `${f.a} / ${f.b} at ${f.at.map((v) => v.toFixed(3))}`);
  it('the generator, the compressor and the parts washer', async () => {
    const { buildGeneratorModel } = await import('../src/items/generatorModel.ts');
    const { buildCompressor, buildWasher } = await import('../src/workshop/shedModels.ts');
    expect(fights(buildGeneratorModel().group), 'generator').toEqual([]);
    expect(fights(buildCompressor().group), 'compressor').toEqual([]);
    expect(fights(buildWasher().group), 'washer').toEqual([]);
  });
  it('the brushwood, the trolley jack and the pit', async () => {
    const { buildBundle } = await import('../src/items/brushwood.ts');
    const { buildJack } = await import('../src/workshop/jackModel.ts');
    const { buildPit } = await import('../src/workshop/shedModels.ts');
    expect(fights(buildBundle(counted().random)), 'brushwood').toEqual([]);
    expect(fights(buildJack()), 'jack').toEqual([]);
    expect(fights(buildPit().group), 'pit').toEqual([]);
  });
  it('the logs, the cone course and the racks, as the world builds them', async () => {
    const { buildWorldModels } = await import('./helpers/worldModels.js');
    const { models } = await buildWorldModels();
    for (const name of ['logs', 'coneCourse', 'tyreRack', 'helmetHooks', 'sparesRack']) {
      const m = models.find((x) => x.name === name);
      expect(m, name).toBeTruthy();
      expect(fights(m.group), name).toEqual([]);
    }
  });
});

describe('the parts washer (#738)', () => {
  it('has its fixed parts merged, the brush on a hose, drips down three sides and its own hazard label', async () => {
    const { buildWasher } = await import('../src/workshop/shedModels.ts');
    const { decalLayout } = await import('../src/vehicle/detail/decals.ts');
    const { group, size } = buildWasher();
    expect(size).toEqual({ x: 0.96, y: 1.2, z: 0.65 });
    expect(group.getObjectByName('washerBody').children.length).toBeLessThanOrEqual(12);
    expect(group.getObjectByName('brushHose')).toBeTruthy();
    expect(group.children.filter((c) => c.name === 'washerDrips')).toHaveLength(3);
    const words = decalLayout('warning', { text: 'DANGER|FLAMMABLE SOLVENT' }).ops.filter((o) => o.op === 'text').map((o) => o.text);
    expect(words).toEqual(['DANGER', 'FLAMMABLE SOLVENT']);
    expect(group.getObjectByName('washerHazard')).toBeTruthy();
  });
});

describe('the cone course\'s cones (#738)', () => {
  it('are not a matched set: the second sits crooked and the third is faded, by place, not by a draw', async () => {
    const { buildConeCourse } = await import('../src/world/startLine.ts');
    const spots = [0, 1, 2, 3].map((i) => ({ x: i * 3, z: 0 }));
    const { cones } = buildConeCourse(new THREE.Group(), () => 0, spots);
    const body = (i) => cones[i].children[0].children[0];
    const lean = cones.map((p) => Math.abs(p.children[0].rotation.z));
    expect(lean.filter((l) => l > 0.05)).toHaveLength(1);
    expect(lean[1]).toBeGreaterThan(0.05);
    const looks = cones.map((_, i) => body(i).material);
    expect(new Set(looks).size).toBe(2); // one bleached, the rest their orange
    expect(looks[2]).not.toBe(looks[0]);
    expect(looks[2].map).not.toBe(looks[0].map); // the bleach is in its texture
  });

  it('stand on a square base with its corners cut, a hollow top under a rolled lip, and nothing fights', async () => {
    const { cone } = await import('../src/world/startLine.ts');
    for (const kind of ['orange', 'start', 'finish']) {
      const c = cone(kind);
      const box = new THREE.Box3().setFromObject(c);
      expect(box.min.y, kind).toBeCloseTo(0, 2); // on the ground
      const body = c.children[0];
      expect(body.geometry.type, kind).toBe('LatheGeometry');
      // The outline goes up the outside, over the lip and back down inside the top: a hollow, not a point.
      const ys = body.geometry.parameters.points.map((p) => p.y);
      expect(Math.max(...ys) - ys[ys.length - 1], kind).toBeGreaterThan(0.05);
      expect(coplanarOverlaps(c, { gap: 0.001, minArea: 2e-5, textured: true }), kind).toEqual([]);
    }
  });
});
