import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { sourceFiles, readSource } from '../tools/sourceFiles.mjs';
import { readFileSync } from 'node:fs';
import { LAYOUT } from '../src/world/layout.ts';

// The look bench (#2155): the shared list of pieces (src/debug/benchPieces.ts) builds the hen house, the pig ark and a kit piece by name,
// headless, and the lookup the bench page builds from (src/debug/benchLookup.ts) takes the same names.

const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const kit = () => ({ trace: (b) => b, random: seeded(1), wear: seeded(2), seeded, layout: LAYOUT, heightAt: () => 0 });
const meshCount = (o) => {
  let n = 0;
  o.traverse((x) => (n += x.isMesh ? 1 : 0));
  return n;
};

let lookup;
let list;
let views;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  lookup = await import('../src/debug/benchLookup.ts');
  list = await import('../src/debug/benchPieces.ts');
  views = await import('../src/debug/benchViews.ts');
});

describe('the look bench (#2155)', () => {
  it('builds the hen house and the pig ark from the shared list and a kit piece from its kit, each by name', () => {
    for (const [name, from] of [['henHouse', 'list'], ['pigArk', 'list'], ['buildDrainGrate', 'kit']]) {
      const found = lookup.findPiece(name);
      expect(found?.from, name).toBe(from);
      const model = found.build(kit());
      expect(model.isObject3D, name).toBe(true);
      expect(meshCount(model), name).toBeGreaterThan(3);
    }
    expect(list.BENCH_PIECES.map((p) => p.name)).toEqual(expect.arrayContaining(['henHouse', 'pigArk']));
  });

  it('takes every name on the shared list, every kit piece and its kinds, and every vehicle id, each meaning one thing', () => {
    const names = lookup.benchNames();
    for (const p of list.BENCH_PIECES) expect(names).toContain(p.name);
    expect(names).toContain('buildDrainGrate');
    expect(names).toContain(lookup.BENCH_VEHICLES[0].id);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    for (const name of names) expect(lookup.findPiece(name), name).not.toBeNull();
  });

  it('builds a kit piece of a kind, refuses a kind it has not got, and finds nothing for a name it does not know', () => {
    const withKinds = lookup.benchNames().find((n) => n.includes(':'));
    expect(lookup.findPiece(withKinds).build(kit()).isObject3D).toBe(true);
    expect(() => lookup.findPiece('buildDrainGrate:tartan')).toThrow(/has no kind "tartan"/);
    expect(lookup.findPiece('noSuchPiece')).toBeNull();
  });

  it('builds a vehicle by its id, standing on its wheels', () => {
    const id = lookup.BENCH_VEHICLES[0].id;
    const model = lookup.findPiece(id).build(kit());
    const box = new THREE.Box3().setFromObject(model);
    expect(meshCount(model)).toBeGreaterThan(20);
    expect(box.min.y).toBeGreaterThan(-0.05);
  });

  it('poses a built piece by its pose name, and refuses a pose it has not got', () => {
    const standIn = {
      kind: 'world',
      name: 'standInHen',
      build: () => {
        const g = new THREE.Group();
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
        head.name = 'head';
        g.add(head);
        return g;
      },
      poses: [{ name: 'pecking', pose: (m) => (m.getObjectByName('head').rotation.x = 1) }],
    };
    const from = { pieces: [standIn], kits: [], vehicles: [] };
    const found = lookup.findPiece('standInHen', from);
    const model = found.build(kit());
    lookup.posePiece(model, found, 'pecking');
    expect(model.getObjectByName('head').rotation.x).toBe(1);
    expect(() => lookup.posePiece(model, found, 'flying')).toThrow(/has no pose "flying": it has pecking/);
    expect(() => lookup.posePiece(model, lookup.findPiece('henHouse'), 'pecking')).toThrow(/it has none/);
  });

  it('opens the biscuit tin, the first piece on main whose module exports BENCH_POSES', () => {
    const found = lookup.findPiece('biscuitTin');
    const model = found.build(kit());
    expect(model.getObjectByName('biscuits').visible).toBe(false);
    lookup.posePiece(model, found, 'open');
    expect(model.getObjectByName('biscuit-tin-lid').rotation.z).toBeGreaterThan(1.5);
    expect(model.getObjectByName('biscuits').visible).toBe(true);
  });

  it('takes the poses of every module that exports BENCH_POSES', () => {
    const table = readSource('src/debug/benchPieces.ts');
    const posing = sourceFiles('src').filter((f) => /export const BENCH_POSES\b/.test(readSource(f)));
    expect(posing).toContain('src/world/biscuitTin.ts');
    for (const f of posing) expect(table, `${f} exports BENCH_POSES that no entry takes`).toContain(`'../${f.slice('src/'.length)}'`);
  });

  it('is served by the dev server only: the build\'s input leaves bench.html out', () => {
    const config = readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8');
    const input = /^\s*input:.*$/m.exec(config)?.[0];
    expect(input).toContain('index.html');
    expect(input).not.toContain('bench');
  });

  it('builds the carried items, the barn\'s class-built props and her farmhouse by name, flat on the bench\'s ground', () => {
    for (const name of ['jerryCan', 'toolbox', 'woodStack', 'snackTin', 'wallClock', 'jumperRack', 'farmhouse']) {
      const model = lookup.findPiece(name).build(kit());
      expect(meshCount(model), name).toBeGreaterThan(0);
    }
  });

  it('frames four sides and a close-up square on to the largest side, as tools/shot.mjs does', () => {
    // A wall 4 m along x, 2 m high and 0.2 m thick: its largest sides face +z and -z, and the +z side carries more triangles.
    const boxes = [
      { min: [-2, 0, -0.1], max: [2, 2, 0.1], centre: [0, 1, 0], tris: 12 },
      { min: [-0.5, 0.5, 0.1], max: [0.5, 1.5, 0.15], centre: [0, 1, 0.125], tris: 200 },
    ];
    const shots = views.benchViews(boxes, 50, 1100 / 700);
    expect(shots.map((s) => s.label)).toEqual(['north', 'east', 'south', 'west', 'closeup-+z']);
    const close = shots[4];
    expect(close.eye[0]).toBeCloseTo(0);
    expect(close.eye[2]).toBeGreaterThan(2);
    expect(() => views.benchViews([])).toThrow(/no meshes/);
  });

  it('builds every piece with a place for each of its corners: one with no number for a height draws nothing (#2249)', () => {
    const lost = new Set();
    for (const { name } of list.BENCH_PIECES) {
      lookup.findPiece(name).build(kit()).traverse((o) => {
        const at = o.isMesh ? o.geometry.getAttribute('position') : null;
        if (at && !at.array.every(Number.isFinite)) lost.add(name);
      });
    }
    expect([...lost]).toEqual([]);
  }, 30000);
});
