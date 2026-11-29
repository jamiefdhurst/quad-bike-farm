import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { WoodLoad, WOOD_FLOORS, DEFAULT_WOOD_LOAD_PARAMS, woodSpots, floorColumns, woodKg, woodLoadPrompt } from '../src/items/woodLoad.js';
import { towEffect, towLoad, DEFAULT_TOW_PARAMS } from '../src/vehicle/towing.js';
import { fakeCanvas } from './helpers/vehicleModels.js';

// The trailers' models paint decals on a canvas, so a stand-in page comes first.
let TipTrailer, HayTrailer, WoodPiece;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  ({ TipTrailer } = await import('../src/vehicle/tipTrailer.js'));
  ({ HayTrailer } = await import('../src/vehicle/hayTrailer.js'));
  ({ WoodPiece } = await import('../src/items/woodPieces.js'));
});

// Rounds and logs carried on the trailers (#342).

const flat = { heightAt: () => 0 };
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
    const t = new TipTrailer({ scene, world: flat });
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
    const t = new TipTrailer({ scene, world: flat });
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
    const t = new TipTrailer({ scene, world: flat });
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
  it('takes more of its drive the more is on', () => {
    const p = DEFAULT_WOOD_LOAD_PARAMS;
    const empty = towEffect(towLoad(0, 0, DEFAULT_TOW_PARAMS), true, DEFAULT_TOW_PARAMS);
    const tub = towEffect(towLoad(0, 0, DEFAULT_TOW_PARAMS) + woodKg(p.tubRoom, p), true, DEFAULT_TOW_PARAMS);
    expect(tub.driveFactor).toBeLessThan(empty.driveFactor);
    expect(tub.brakeFactor).toBeLessThan(empty.brakeFactor);
    // The bale trailer empty takes nothing; a full bed does.
    expect(towEffect(woodKg(p.bedRoom, p), true, DEFAULT_TOW_PARAMS).driveFactor).toBeLessThan(1);
    expect(woodKg(0, p)).toBe(0);
  });
});
