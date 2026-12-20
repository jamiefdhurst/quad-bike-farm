import { describe, it, expect, vi } from 'vitest';
import { stream } from '../src/core/random.ts';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { LAYOUT } from '../src/world/layout.ts';
import { barnFrame, barnLocal } from '../src/world/barn.ts';
import { BOTTLE_SHELF, SHELF_PLACES, placeOnShelf } from '../src/world/bottleShelf.ts';
import { OilBottle } from '../src/items/oilBottle.ts';
import { CoolantBottle } from '../src/items/coolantBottle.ts';
import { AntiGelBottle } from '../src/items/antiGelBottle.ts';
import { PlugAdditive, treatPrompt, treatStep, treatRefusal } from '../src/items/plugAdditive.ts';
import { BOTTLE_LOOKS, buildBottleModel } from '../src/items/bottleModels.ts';
import { BOTTLE_NAMES } from '../src/items/bottle.ts';
import { JerryCan } from '../src/items/jerryCan.ts';
import { CargoHold } from '../src/vehicle/cargoHold.ts';
import { CARGO_FOOTPRINTS } from '../src/vehicle/tipTrailerModel.ts';
import { ToolsHost } from '../src/items/toolsHost.ts';

// The four bottles you carry and the bottle shelf in the barn (#246).

const KINDS = { oilBottle: OilBottle, coolantBottle: CoolantBottle, antiGelBottle: AntiGelBottle, plugAdditive: PlugAdditive };
const world = { heightAt: () => 0 };
const make = (Kind, more = {}) => new Kind({ scene: new THREE.Scene(), world, position: new THREE.Vector3(1, 0, 2), yaw: 0.5, ...more });

describe('the four bottles', () => {
  for (const [name, Kind] of Object.entries(KINDS)) {
    it(`${name}: is picked up into your view, put down where you say and stands in a bed`, () => {
      const b = make(Kind);
      const camera = new THREE.Object3D();
      b.pickUp(camera);
      expect(b.held).toBe(true);
      expect(b.model.parent).toBe(camera);
      b.putDown(new THREE.Vector3(4, 0, 5), 1);
      expect(b.held).toBe(false);
      expect(b.model.parent).toBe(b.scene);
      expect([b.model.position.x, b.model.position.z, b.model.rotation.y]).toEqual([4, 5, 1]);
      // Into a bed's row of spots, as the cans and the toolbox go (vehicle/cargoHold.ts), and it has a footprint there.
      const scene = new THREE.Scene();
      const anchor = new THREE.Object3D();
      scene.add(anchor);
      const hold = new CargoHold({ scene, ground: () => 0, anchors: [anchor], random: stream(1, 'test') });
      b.pickUp(camera);
      hold.load(b);
      expect(b.held).toBe(false);
      expect(hold.holds(b)).toBe(true);
      expect(b.model.parent).toBe(anchor);
      expect(CARGO_FOOTPRINTS[name]).toBeTruthy();
      expect(BOTTLE_NAMES[name]).toBeTruthy();
    });
  }

  it('each looks like itself: its own size and colour, not one bottle in four sizes', () => {
    const looks = Object.values(BOTTLE_LOOKS);
    expect(new Set(looks.map((l) => l.plastic)).size).toBe(4);
    expect(new Set(looks.map((l) => `${l.w}x${l.d}x${l.h}`)).size).toBe(4);
    for (const name of Object.keys(KINDS)) {
      const m = buildBottleModel(name);
      expect(m.name).toBe(name);
      expect(m.getObjectByName('label')).toBeTruthy();
    }
  });

  it('has no faces fighting on one plane, the label 1 mm off its face', () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    for (const name of Object.keys(KINDS)) {
      const fights = coplanarOverlaps(buildBottleModel(name), { gap: 0.0008, minArea: 2e-6, textured: true });
      expect(fights.map((f) => `${name}: ${f.a}/${f.b}`)).toEqual([]);
    }
    vi.unstubAllGlobals();
  });
});

describe('the plug-saver treats the pre-mix from your hand or near you', () => {
  const premix = () => {
    const can = new JerryCan({ scene: new THREE.Scene(), world, position: new THREE.Vector3(), params: { capacity: 20, startLitres: 10, startOil: 0.02, fillRate: 1, pourRate: 1 } });
    return can;
  };

  it('holding the can and looking at the bottle, or holding the bottle and looking at the can: the same hold treats it', () => {
    for (const holdingBottle of [false, true]) {
      const can = premix();
      const p = treatPrompt(can, { holdingBottle });
      expect(p.hold).toBe(true);
      expect(p.action).toMatch(/^Treat the pre-mix with plug-saver/);
      expect(p.keys.length).toBe(holdingBottle ? 1 : 0);
      let litres = 0;
      for (let i = 0; i < 100; i++) litres += treatStep(can, 0.1);
      expect(litres).toBeCloseTo(10);
      expect(can.additive).toBeGreaterThan(0.99);
      expect(treatPrompt(can, { holdingBottle }).text).toBe('The pre-mix is already treated');
    }
  });

  it('refuses a can with no oil in it, and an empty one', () => {
    const petrol = new JerryCan({ scene: new THREE.Scene(), world, position: new THREE.Vector3(), params: { capacity: 20, startLitres: 10, fillRate: 1, pourRate: 1 } });
    expect(treatRefusal(petrol)).toBe('empty');
    expect(treatStep(petrol, 1)).toBe(0);
    expect(petrol.additive).toBe(0);
    const empty = premix();
    empty.litres = 0;
    expect(treatRefusal(empty)).toBe('empty');
  });
});

describe('the bottle shelf', () => {
  const L = LAYOUT;

  it('has a place for each of the four bottles and each of the three cans, apart from each other and on the shelf', () => {
    expect(SHELF_PLACES.map((p) => p.key).sort()).toEqual(['antiGelBottle', 'coolantBottle', 'dieselCan', 'oilBottle', 'petrolCan', 'plugAdditive', 'premixCan']);
    for (const board of [0, 1]) {
      const row = SHELF_PLACES.filter((p) => p.board === board).sort((a, b) => a.x - b.x);
      for (const p of row) {
        expect(Math.abs(p.x) + p.w / 2).toBeLessThan(BOTTLE_SHELF.length / 2 - 0.05);
        expect(p.d).toBeLessThan(BOTTLE_SHELF.depth);
      }
      for (let i = 1; i < row.length; i++) expect(row[i].x - row[i].w / 2).toBeGreaterThan(row[i - 1].x + row[i - 1].w / 2 + 0.02);
    }
    // A can stands under the bottles' board with room to lift it out.
    expect(BOTTLE_SHELF.boards[1] - BOTTLE_SHELF.board - 0.06 - BOTTLE_SHELF.boards[0]).toBeGreaterThan(0.46 + 0.05);
  });

  it('stands inside the barn against the bench wall, clear of the parts washer and the doors', () => {
    const own = barnLocal(L);
    const s = own.bottleShelf;
    const inner = own.barn.z - own.barn.halfZ + own.barn.wall;
    expect(s.z).toBeCloseTo(inner + 0.002, 3);
    expect(s.x - BOTTLE_SHELF.length / 2).toBeGreaterThan(own.shed.washer.x + 0.6);
    expect(s.x + BOTTLE_SHELF.length / 2).toBeLessThan(own.barn.x + own.barn.halfX - own.barn.wall - 0.5);
  });

  it('the bottles start the game in their places on it', () => {
    const own = barnLocal(L).bottleShelf;
    const f = barnFrame(L);
    for (const key of Object.keys(KINDS)) {
      const p = placeOnShelf(own, key);
      const w = f.toWorld(p.x, p.z);
      expect(L[key].x).toBeCloseTo(w.x, 6);
      expect(L[key].z).toBeCloseTo(w.z, 6);
      expect(L[key].lift).toBe(BOTTLE_SHELF.boards[1]);
      const b = make(KINDS[key], { position: L[key], yaw: L[key].yaw, lift: L[key].lift });
      expect(b.model.position.y).toBeCloseTo(0.005 + BOTTLE_SHELF.boards[1]);
    }
  });

  it('E with a bottle or a can in your hands puts it in its own marked place, on its board', () => {
    const scene = new THREE.Scene();
    const g = { world: { layout: L, heightAt: () => 0 } };
    for (const name of Object.keys(KINDS)) g[name] = make(KINDS[name]);
    for (const name of ['petrolCan', 'premixCan', 'dieselCan']) g[name] = new JerryCan({ scene, world, position: new THREE.Vector3(), name });
    g.bottles = Object.keys(KINDS).map((k) => g[k]);
    const tools = new ToolsHost(g);
    const camera = new THREE.Object3D();
    expect(tools.shelfItem()).toBe(null);
    for (const key of [...Object.keys(KINDS), 'petrolCan', 'premixCan', 'dieselCan']) {
      g[key].pickUp(camera);
      const it = tools.shelfItem();
      expect(it.item).toBe(g[key]);
      expect(it.name).toBe(BOTTLE_NAMES[key] ?? { petrolCan: 'red jerry can', premixCan: 'yellow jerry can', dieselCan: 'dark green jerry can' }[key]);
      tools.putOnShelf(it);
      expect(g[key].held).toBe(false);
      const spot = tools.shelfSpot(key);
      const board = BOTTLE_SHELF.boards[SHELF_PLACES.find((p) => p.key === key).board];
      expect([g[key].model.position.x, g[key].model.position.z]).toEqual([spot.x, spot.z]);
      expect(g[key].model.position.y).toBeCloseTo(0.005 + board);
      if (KINDS[key]) expect(spot.x).toBeCloseTo(L[key].x, 6); // the bottle's own place is where it started
    }
    expect(tools.shelfItem()).toBe(null);
  });

  it('has no faces fighting on one plane', async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { buildBottleShelfModel } = await import('../src/world/bottleShelfModel.ts');
    const fights = coplanarOverlaps(buildBottleShelfModel(() => 0.5), { gap: 0.003, minArea: 2e-5, textured: true });
    expect(fights.map((f) => `${f.a}/${f.b} at ${f.at.map((v) => v.toFixed(2))}`)).toEqual([]);
    vi.unstubAllGlobals();
  });
});

describe('the console knows the bottles and the shelf', () => {
  it('lists all four bottles as things to tp, moves one, and has a place in front of the shelf', async () => {
    const { createHost } = await import('../src/console/gameHost.ts');
    const scene = new THREE.Scene();
    const g = { units: [], companions: [], world: { heightAt: () => 0, layout: LAYOUT, fields: { polygons: {} } }, trafficHost: { places: { rig: { stand: { x: 0, z: 0 } } } }, villageHost: { spots: {} }, roads: null };
    g.world.roads = null;
    for (const [name, Kind] of Object.entries(KINDS)) g[name] = make(Kind, { scene });
    const host = createHost(g);
    expect(host.things()).toEqual(expect.arrayContaining(['oil-bottle', 'coolant-bottle', 'anti-gel', 'plug-saver']));
    host.put('plug-saver', { x: 7, z: 8 });
    expect([g.plugAdditive.model.position.x, g.plugAdditive.model.position.z]).toEqual([7, 8]);
    const { shelfSpot } = await import('../src/console/gameHost.ts');
    const spot = shelfSpot(LAYOUT);
    expect(Math.hypot(spot.x - LAYOUT.bottleShelf.x, spot.z - LAYOUT.bottleShelf.z)).toBeCloseTo(1.3, 3);
  });
});

describe('the bottles in a stand-in game (bottlesHost.ts)', () => {
  // The game's side: the prompts on the cans, the bottles and the shelf, as game.ts builds them, with a stand-in game rather than game.ts.
  const standIn = async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    const { BottlesHost } = await import('../src/items/bottlesHost.ts');
    const scene = new THREE.Scene();
    const items = [];
    const g = {
      scene, seed: 1, camera: new THREE.Object3D(), player: { isRiding: false },
      world: { layout: LAYOUT, heightAt: () => 0 },
      interaction: { add: (it) => items.push(it) },
      rackLoads: { onRack: () => false },
      said: 0,
      saySomethingAboutAdditive() { this.said += 1; },
      get bottles() { return [this.oilBottle, this.coolantBottle, this.antiGelBottle, this.plugAdditive]; },
      get handsFull() { return [...this.bottles, this.petrolCan, this.premixCan, this.dieselCan].some((i) => i.held); },
      get can() { return [this.petrolCan, this.premixCan, this.dieselCan].find((c) => c.held) ?? this.petrolCan; },
    };
    for (const name of ['petrolCan', 'premixCan', 'dieselCan']) {
      g[name] = new JerryCan({ scene, world, position: new THREE.Vector3(), name, params: { capacity: 20, startLitres: 10, startOil: name === 'premixCan' ? 0.02 : 0, fillRate: 1, pourRate: 1 } });
    }
    g.bottlesHost = new BottlesHost(g);
    g.tools = new ToolsHost(g);
    vi.unstubAllGlobals();
    const of = (thing) => items.find((it) => it.target === thing.proxy);
    const shelf = items.find((it) => it.priority === -1);
    return { g, of, shelf };
  };
  const show = (it) => (typeof it.prompt() === 'string' ? it.prompt() : it.prompt().action ?? it.prompt().text);

  it('holding the plug-saver, the pre-mix can is something to treat: hold E treats it, E never picks it up', async () => {
    const { g, of } = await standIn();
    const can = of(g.premixCan);
    expect(show(can)).toMatch(/^Pick up the yellow jerry can/);
    g.plugAdditive.pickUp(g.camera);
    expect(can.isAvailable()).toBe(true);
    const p = can.prompt();
    expect(p.hold).toBe(true);
    expect(p.action).toMatch(/^Treat the pre-mix with plug-saver/);
    expect(p.keys).toEqual([['G', 'Put the plug-saver down']]);
    can.interact();
    expect(g.premixCan.held).toBe(false);
    for (let i = 0; i < 60; i++) can.hold(0.1);
    expect(g.premixCan.additive).toBeGreaterThan(0.99);
    expect(g.said).toBe(1); // a girl remarks once it is half treated
  });

  it('holding the pre-mix can, the plug-saver wherever it stands treats it the same way', async () => {
    const { g, of } = await standIn();
    const bottle = of(g.plugAdditive);
    expect(show(bottle)).toBe('Pick up the plug-saver');
    g.premixCan.pickUp(g.camera);
    expect(bottle.prompt().action).toMatch(/^Treat the pre-mix with plug-saver/);
    expect(bottle.hold(1)).toBe(true);
    expect(g.premixCan.additive).toBeGreaterThan(0);
  });

  it('every bottle is picked up with E empty-handed, and goes in a bed or the trailer as a held load', async () => {
    const { g, of } = await standIn();
    for (const b of g.bottles) {
      expect(show(of(b))).toMatch(/^Pick up the/);
      of(b).interact();
      expect(b.held).toBe(true);
      expect(g.bottles.find((x) => x.held)).toBe(b); // what heldLoad() offers a bed, the trailer and G
      b.putDown(new THREE.Vector3(), 0);
    }
  });

  it('the shelf says nothing with empty hands, and puts what you hold in its place, its prompt winning over the other bottles', async () => {
    const { g, of, shelf } = await standIn();
    expect(shelf.isAvailable()).toBe(false);
    g.coolantBottle.pickUp(g.camera);
    expect(shelf.isAvailable()).toBe(true);
    expect(shelf.prompt()).toBe('Put the coolant bottle on the bottle shelf');
    for (const b of [g.oilBottle, g.antiGelBottle, g.plugAdditive]) expect(of(b).isAvailable()).toBe(false);
    shelf.interact();
    expect(g.coolantBottle.held).toBe(false);
    expect(g.coolantBottle.model.position.x).toBeCloseTo(LAYOUT.coolantBottle.x, 6);
    g.dieselCan.pickUp(g.camera);
    expect(shelf.prompt()).toBe('Put the dark green jerry can on the bottle shelf');
  });
});
