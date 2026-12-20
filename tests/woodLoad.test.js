import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { stream } from '../src/core/random.ts';
import { WoodLoad, WOOD_FLOORS, DEFAULT_WOOD_LOAD_PARAMS, woodSpots, floorColumns, woodLoadPrompt } from '../src/items/woodLoad.ts';
import { towEffect, DEFAULT_TOW_PARAMS, tipTrailerKg, baleTrailerKg } from '../src/vehicle/towing.ts';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The trailers' models paint decals on a canvas, so a stand-in page comes first.
let TipTrailer, HayTrailer, WoodPiece, WoodOnTrailers;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  ({ TipTrailer } = await import('../src/vehicle/tipTrailer.ts'));
  ({ HayTrailer } = await import('../src/vehicle/hayTrailer.ts'));
  ({ WoodPiece } = await import('../src/items/woodPieces.ts'));
  ({ WoodOnTrailers } = await import('../src/items/woodOnTrailers.ts'));
});

// Rounds and logs carried on the trailers (#342).

const flat = { heightAt: () => 0, groundHeightAt: () => 0 };
const piece = (scene, kind = 'log') => new WoodPiece({ scene, world: flat, kind, random: () => 0.5 });

describe('where the wood lies on a trailer', () => {
  it('fills the front row first, a row across at a time, then goes on top', () => {
    const f = WOOD_FLOORS.tub;
    const cols = floorColumns(f);
    const spots = woodSpots(new Array(cols + 1).fill('log'), f);
    expect(spots[0].z).toBeGreaterThan(spots[f.across].z); // the second row is further back
    expect(spots[1].x).not.toBeCloseTo(spots[0].x);
    expect(spots[cols].x).toBeCloseTo(spots[0].x); // the next layer starts over the first
    expect(spots[cols].y).toBeGreaterThan(spots[0].y + 0.1);
    for (const s of spots) {
      expect(Math.abs(s.x)).toBeLessThan(f.halfWidth);
      expect(s.z).toBeGreaterThan(f.backZ);
      expect(s.z).toBeLessThan(f.frontZ);
    }
  });

  it('settles what lay on one taken off, and fills that gap next only when nothing is above it', () => {
    const cols = floorColumns(WOOD_FLOORS.tub);
    const load = new WoodLoad(WOOD_FLOORS.tub);
    const pieces = Array.from({ length: cols + 1 }, () => ({ kind: 'round' }));
    for (const p of pieces) load.add(p);
    const above = pieces[cols];
    const high = load.spots().find(([p]) => p === above)[1].y;
    load.remove(pieces[0]);
    expect(load.spots().find(([p]) => p === above)[1].y).toBeLessThan(high); // it dropped onto the floor
    const next = { kind: 'log' };
    expect(load.add(next)).toBe(cols + 1); // the gap under it is not filled
    load.remove(next);
    load.remove(pieces[1]);
    expect(load.add(next)).toBe(1); // a gap with nothing above is
    expect(load.count).toBe(cols);
  });

  it('says how many fit and why not', () => {
    expect(woodLoadPrompt({ what: 'log', into: 'in the trailer', count: 2, room: 9 })).toBe('Put the log in the trailer (3 of 9)');
    expect(woodLoadPrompt({ what: 'round', into: 'on the bale trailer', count: 20, room: 20 }).text).toMatch(/full/);
    expect(woodLoadPrompt({ what: 'log', into: 'in the trailer', count: 0, room: 9, blocked: 'The tub is up' }).text).toMatch(/^The tub is up/);
  });
});

describe('wood on the tipping trailer', () => {
  it('rides with the trailer as it moves', () => {
    const scene = new THREE.Scene();
    const t = new TipTrailer({ scene, world: flat, random: stream(1, 'test') });
    t.place(0, 0, 0);
    const log = piece(scene);
    expect(t.loadWood(log)).toBe(true);
    expect(log.onTrailer).toBe(true);
    const before = log.worldPosition();
    expect(before.y).toBeGreaterThan(0.5); // up in the tub, not on the ground
    t.place(10, 4, Math.PI / 2);
    const after = log.worldPosition();
    expect(after.distanceTo(before)).toBeGreaterThan(9);
    expect(after.distanceTo(t.model.position)).toBeCloseTo(before.distanceTo(new THREE.Vector3(0, 0, 0)), 1);
  });

  it('tips them off in a heap behind it when the tub goes up', () => {
    const scene = new THREE.Scene();
    const t = new TipTrailer({ scene, world: flat, random: stream(1, 'test') });
    t.place(0, 0, 0);
    const wood = [piece(scene, 'log'), piece(scene, 'round'), piece(scene, 'log')];
    for (const w of wood) t.loadWood(w);
    t.toggleTip();
    for (let i = 0; i < 600; i++) t.update(1 / 60);
    expect(t.wood.count).toBe(0);
    for (const w of wood) {
      expect(w.onGround).toBe(true);
      expect(w.model.parent).toBe(scene);
      expect(w.model.position.z).toBeLessThan(-1.5); // behind the tub's back end (-0.95)
    }
  });

  it('will not take wood while the tub is up, and a girl will not sit on it', () => {
    const scene = new THREE.Scene();
    const t = new TipTrailer({ scene, world: flat, random: stream(1, 'test') });
    t.place(0, 0, 0);
    t.loadWood(piece(scene));
    expect(t.freeSlot()).toBe(null);
    t.bed.tip = 0.5;
    expect(t.loadWood(piece(scene))).toBe(false);
  });
});

describe('wood on the bale trailer', () => {
  it('rides on the bed and comes off by hand, and the ramps stay up', () => {
    const scene = new THREE.Scene();
    const t = new HayTrailer({ scene, world: flat });
    t.place(0, 0, 0);
    const round = piece(scene, 'round');
    t.loadWood(round);
    const before = round.worldPosition();
    expect(before.y).toBeGreaterThan(0.78);
    t.place(-6, 3, 1);
    expect(round.worldPosition().distanceTo(before)).toBeGreaterThan(6);
    expect(t.toggleRamps()).toMatch(/wood/);
    expect(t.releaseWood(round)).toBe(true);
    expect(t.wood.count).toBe(0);
    expect(t.toggleRamps()).toBe(null);
  });
});

describe('a load of wood drags on the tractor', () => {
  it('takes more of its drive the fuller the trailer, through the weights the game uses', () => {
    const scene = new THREE.Scene();
    const tip = new TipTrailer({ scene, world: flat, random: stream(1, 'test') });
    const bale = new HayTrailer({ scene, world: flat });
    tip.place(0, 0, 0);
    bale.place(10, 0, 0);
    const felt = (kg) => towEffect(kg, true, DEFAULT_TOW_PARAMS);
    const emptyTip = felt(tipTrailerKg(tip));
    expect(baleTrailerKg(bale)).toBe(0); // the empty bale trailer takes nothing
    for (let i = 0; i < DEFAULT_WOOD_LOAD_PARAMS.tubRoom; i++) tip.loadWood(piece(scene));
    for (let i = 0; i < 10; i++) bale.loadWood(piece(scene, 'round'));
    expect(felt(tipTrailerKg(tip)).driveFactor).toBeLessThan(emptyTip.driveFactor);
    expect(felt(tipTrailerKg(tip)).brakeFactor).toBeLessThan(emptyTip.brakeFactor);
    expect(tipTrailerKg(tip) - tipTrailerKg({ ...tip, girlCount: 0, cargo: [], wood: { count: 0 } })).toBe(DEFAULT_WOOD_LOAD_PARAMS.tubRoom * DEFAULT_WOOD_LOAD_PARAMS.pieceKg);
    expect(felt(baleTrailerKg(bale)).driveFactor).toBeLessThan(1);
  });
});

describe('loading by hand', () => {
  // A stand-in game with the two trailers and the interaction list, as the log splitter's set-up gives them.
  function standIn() {
    const scene = new THREE.Scene();
    const items = [];
    const g = {
      scene,
      camera: new THREE.Object3D(),
      tipTrailer: new TipTrailer({ scene, world: flat, random: stream(1, 'test') }),
      trailer: new HayTrailer({ scene, world: flat }),
      muck: { empty: true },
      woodLoadParams: { ...DEFAULT_WOOD_LOAD_PARAMS },
      interaction: { add: (i) => items.push(i) },
      held: null,
      get heldWood() {
        return this.held?.held ? this.held : null;
      },
    };
    g.tipTrailer.place(0, 0, 0);
    g.trailer.place(10, 0, 0);
    const w = new WoodOnTrailers(g);
    w.setUp(() => true);
    const at = (t) => items.find((i) => i.target === (t === g.tipTrailer ? t.proxy : w.bedProxy));
    return { g, w, at };
  }

  it('prompts with the count, lays it on with E, and takes it off again', () => {
    const { g, w, at } = standIn();
    const log = piece(g.scene);
    log.pickUp(g.camera);
    g.held = log;
    expect(at(g.tipTrailer).isAvailable()).toBe(true);
    expect(at(g.tipTrailer).prompt()).toBe('Put the log in the trailer (1 of 9)');
    at(g.tipTrailer).interact();
    expect(log.onTrailer).toBe(true);
    expect(g.tipTrailer.wood.count).toBe(1);
    w.pickUp(log);
    expect(log.held).toBe(true);
    expect(g.tipTrailer.wood.count).toBe(0);
    g.trailer.ramp = 1;
    expect(at(g.trailer).prompt().text).toMatch(/^Put the ramps up first/);
    at(g.trailer).interact();
    expect(log.held).toBe(true); // refused
    g.trailer.ramp = 0;
    expect(at(g.trailer).prompt()).toBe('Put the log on the bale trailer (1 of 20)');
  });

  it('says why not: a tub that is up, muck in it, or full', () => {
    const { g, w, at } = standIn();
    const log = piece(g.scene);
    log.pickUp(g.camera);
    g.held = log;
    g.muck.empty = false;
    expect(at(g.tipTrailer).prompt().text).toMatch(/^There is muck in the tub/);
    g.muck.empty = true;
    g.tipTrailer.bed.tip = 0.4;
    expect(at(g.tipTrailer).prompt().text).toMatch(/^The tub is up/);
    g.tipTrailer.bed.tip = 0;
    g.woodLoadParams.tubRoom = 0;
    expect(at(g.tipTrailer).prompt().text).toMatch(/full/);
    expect(w.load(g.tipTrailer)).toBe(false);
  });
});

describe('wood and hay bales on the bale trailer', () => {
  it('keeps them apart: no wood on with bales, and no bale up onto wood', async () => {
    const { Haymaking } = await import('../src/world/haymaking.ts');
    const { FieldWorkHost } = await import('../src/world/fieldWorkHost.ts');
    const scene = new THREE.Scene();
    const trailer = new HayTrailer({ scene, world: flat });
    const hay = new Haymaking({ rect: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 } });
    hay.bales = [{ id: 1, state: 'loose', slot: -1 }];
    const g = { scene, tipTrailer: new TipTrailer({ scene, world: flat, random: stream(1, 'test') }), trailer, hay, muck: { empty: true }, woodLoadParams: { ...DEFAULT_WOOD_LOAD_PARAMS }, interaction: { add() {} } };
    const wood = new WoodOnTrailers(g);
    wood.setUp(() => true);
    const field = Object.assign(Object.create(FieldWorkHost.prototype), { g, hayCapacity: 8 });
    expect(wood.blocked(trailer)).toBe(null);
    expect(field.haySlot()).toBe(0);
    trailer.loadWood(piece(scene));
    expect(field.haySlot()).toBe(-1); // no bale goes up onto the logs
    trailer.wood.clear();
    hay.bales[0] = { id: 1, state: 'loaded', slot: 0 };
    expect(hay.onTrailer).toBe(1);
    expect(wood.blocked(trailer)).toMatch(/hay bales/);
  });
});
