import { describe, it, expect, vi, beforeAll } from 'vitest';
import { stream } from '../src/core/random.ts';
import * as THREE from 'three';
import { countBuilt } from './helpers/countBuilt.js';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { MaterialPool } from '../src/core/materialPool.ts';
import { PartShelf } from '../src/workshop/partModels.ts';
import { PART_READINGS, PLUG_GAP, CHAIN_HANG } from '../src/workshop/heldPart.ts';
import { DipView } from '../src/items/dipView.ts';
import { buildRackStrap, prepareRackStraps } from '../src/items/rackStrap.ts';
import { Mugs, MUG_COLOURS } from '../src/items/mug.ts';
import { SnowClearView } from '../src/world/snowClearView.ts';

// Effects, items and props made once, not in a frame of play (#1806): each is made with its host or behind the card, and using it builds nothing.

describe('copies of a material from a pool (core/materialPool.ts)', () => {
  it('hands out a spare made into a copy, takes it back, and clones only when there is none', () => {
    const pool = new MaterialPool([[THREE.MeshStandardMaterial, 2]]);
    pool.top();
    const source = new THREE.MeshStandardMaterial({ color: 0x336699, roughness: 0.3 });
    let a;
    expect(countBuilt(() => (a = pool.take(source)))).toEqual([]);
    expect(a).not.toBe(source);
    expect(a.color.getHex()).toBe(0x336699);
    expect(a.roughness).toBe(0.3);
    a.emissive.setHex(0xffffff); // the glow on the copy leaves the original alone
    expect(source.emissive.getHex()).toBe(0);
    pool.give(a);
    const again = pool.take(new THREE.MeshStandardMaterial({ color: 0x112233 }));
    expect(again).toBe(a);
    expect(again.emissive.getHex()).toBe(0); // made over as the new one, not left glowing
    pool.take(source);
    expect(countBuilt(() => pool.take(source))).toEqual(['isMaterial']); // none left: a clone, and counted
    expect(pool.missed).toBe(1);
  });
});

describe('the bench\'s parts (workshop/partModels.ts PartShelf)', () => {
  it('has every part at every reading made once, and holding one up builds nothing', () => {
    const shelf = new PartShelf();
    for (const [part, kinds] of Object.entries(PART_READINGS)) {
      for (const kind of kinds) {
        const r = { part, kind, gap: PLUG_GAP[kind], hang: CHAIN_HANG[kind], clog: 0.4, dry: true };
        let m;
        expect(countBuilt(() => (m = shelf.take(r))), `${part} ${kind}`).toEqual([]);
        expect(shelf.take(r)).toBe(m);
      }
    }
  });

  it('colours the filter\'s paper for how clogged it is, in place', () => {
    const shelf = new PartShelf();
    const paper = (clog) => shelf.take({ part: 'filter', kind: 'dusty', clog }).userData.paper.color.getHex();
    expect(paper(0.3)).not.toBe(paper(0.6));
  });

  it('lays a part flat on the bench and holds it up again the right way round', () => {
    const shelf = new PartShelf();
    const m = shelf.take({ part: 'filter', kind: 'clean', clog: 0 });
    m.rotation.set(-Math.PI / 2, 0.4, 0, 'YXZ');
    expect(shelf.take({ part: 'filter', kind: 'clean', clog: 0 }).rotation.order).toBe('XYZ');
  });
});

describe('the dipstick\'s view (items/dipView.ts)', () => {
  const check = (diesel) => ({ diesel, age: 0.5, step: 'look', surface: { below: 0.1, tilt: 0, dry: false }, film: 0, out: 1, t: 0 });

  it('builds its pieces once, and a check of the oil or a tank builds nothing, at any depth', () => {
    const view = new DipView(new THREE.Group());
    expect(countBuilt(() => view.showOil(check(false)))).toEqual([]);
    view.hide();
    expect(countBuilt(() => view.showTank(check(true), { depth: 0.3, neck: 0.12 }))).toEqual([]);
    expect(view.neck.userData.floorY).toBeCloseTo(-0.42, 5);
    view.hide();
    view.showTank(check(true), { depth: 0.2, neck: 0.1 });
    expect(view.neck.userData.floorY).toBeCloseTo(-0.3, 5);
    expect(view.neck.userData.fuel.position.y).toBeCloseTo(-0.2, 5);
  });

  it('puts every piece back as it was built: a part the last check hid shows again', () => {
    const view = new DipView(new THREE.Group());
    view.showTank(check(false), {});
    view.update({ ...check(false), step: 'stick', wet: 0.3 });
    expect(view.neck.visible).toBe(false);
    view.hide();
    view.showTank(check(false), {});
    expect(view.neck.visible).toBe(true);
  });
});

describe('the rack straps, the mugs and the snow blade\'s strip', () => {
  it('does a strap up of pieces made with the rack host', () => {
    prepareRackStraps();
    expect(countBuilt(() => buildRackStrap('can'))).toEqual([]);
    expect(countBuilt(() => buildRackStrap('toolbox'))).toEqual([]);
  });

  it('makes a mug of any of the game\'s colours from pieces made with the Mugs', () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() }); // the steam's dot is drawn on a canvas
    const mugs = new Mugs(new THREE.Scene(), () => 0, stream(1, 'test'));
    for (const c of MUG_COLOURS) expect(countBuilt(() => mugs.make(c))).toEqual([]);
  });

  it('sets out the flask and its cup, and steams a mug, from what the Mugs made', () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() }); // the steam's dot is drawn on a canvas
    const scene = new THREE.Scene();
    const mugs = new Mugs(scene, () => 0, stream(1, 'test'));
    expect(countBuilt(() => scene.add(mugs.makeFlask(), mugs.makeFlaskCup()))).toEqual([]);
    const mug = mugs.make(MUG_COLOURS[0]);
    expect(countBuilt(() => mugs.setSteam(mug, 0.8))).toEqual([]);
    scene.remove(mug);
    mugs.updateSteam(0.1, { x: 0, z: 0 }); // the mug gone, its wisp goes back
    const again = mugs.make(MUG_COLOURS[1]);
    for (let i = 0; i < 6; i++) expect(countBuilt(() => mugs.setSteam(i ? mugs.make(MUG_COLOURS[0]) : again, 0.8))).toEqual([]);
  });

  it('has the strip\'s texture from the start, and the first clearing gives it the grid\'s bytes without making one', () => {
    const grid = { cols: 4, rows: 3, cell: 1, minX: 0, minZ: 0, data: null, takeDirty: () => null };
    const uniforms = { map: { value: null }, origin: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, cell: { value: 0 } };
    const view = new SnowClearView({ grid, uniforms });
    view.update();
    expect(uniforms.map.value).toBe(null);
    grid.data = new Uint8Array(4 * 3 * 4);
    expect(countBuilt(() => view.update())).toEqual([]);
    expect(uniforms.map.value).toBe(view.tex);
    expect(view.tex.image.data).toBe(grid.data);
  });
});

describe('the key board (workshop/keyBoardModel.ts)', () => {
  let m;
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    m = await import('../src/workshop/keyBoardModel.ts');
  });

  it('is laid out again for more vehicles or fewer in place, building nothing', () => {
    const board = m.buildKeyBoardModel(['Farm 300', 'Bruin', 'Hornet'], () => 0.5);
    const names = ['Farm 300', 'Bruin', 'Hornet', 'Adder', 'Shepherd', 'Asp 50', 'TZ 65', 'T185', 'Clipper 12', 'Ursa 450'];
    expect(countBuilt(() => board.userData.setNames(names, () => 0.5))).toEqual([]);
    expect(board.userData.layout.hooks).toHaveLength(names.length);
    const width = board.userData.layout.width;
    expect(board.children.find((c) => c.isMesh && c.geometry.type === 'BoxGeometry').scale.x).toBeCloseTo(width, 5);
    expect(countBuilt(() => board.userData.setNames(names.slice(0, 2), () => 0.5))).toEqual([]);
    expect(board.userData.layout.hooks).toHaveLength(2);
  });

  it('hangs a key in the grass of the board\'s own pieces', () => {
    m.buildKeyBoardModel(['Farm 300', 'Bruin', 'Hornet'], () => 0.5);
    for (const fob of ['tag', 'opener', 'twine']) expect(countBuilt(() => m.buildHungKey(fob, 0x2a64b4, () => 0.5))).toEqual([]);
  });
});
