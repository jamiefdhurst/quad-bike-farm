import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas, ALL_SPECS, buildAllModels, triangles } from './helpers/vehicleModels.js';
import { FOR_SALE } from '../src/farm/classifieds.ts';

// The small ads' pictures (#1392): every vehicle for sale has a model to shoot, built in the ad's colour and framed whole in its camera, and a
// vehicle with no model fails before anything is drawn. The shoot itself needs WebGL; the stage and its camera are built for real.
let pics;
let models;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  pics = await import('../src/vehicle/vehiclePictures.ts');
  models = await buildAllModels();
});
afterAll(() => vi.unstubAllGlobals());

const specOf = (id) => ALL_SPECS.find((s) => s.id === id);

describe('the small ads pictures (#1392)', () => {
  it('has a picture model for every vehicle for sale, framed whole from three-quarter front and above', () => {
    for (const id of Object.keys(FOR_SALE)) {
      const spec = specOf(id);
      expect(spec, `${id} has no spec`).toBeTruthy();
      expect(pics.pictureBuilder(spec), id).toBeTypeOf('function');
      const { scene, camera, box } = pics.vehicleStage(spec, { colour: FOR_SALE[id].colours.at(-1), wear: 0.7, bake: false });
      const size = box.getSize(new THREE.Vector3());
      expect(Math.min(size.x, size.y, size.z), id).toBeGreaterThan(0.3); // a real vehicle, not an empty group or a bar
      expect(Math.max(size.x, size.y, size.z), id).toBeLessThan(6);
      const centre = box.getCenter(new THREE.Vector3());
      expect(camera.position.y, id).toBeGreaterThan(centre.y); // a little above
      expect(camera.position.z, id).toBeGreaterThan(centre.z); // in front
      camera.updateMatrixWorld();
      for (const cx of [box.min.x, box.max.x]) for (const cy of [box.min.y, box.max.y]) for (const cz of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(cx, cy, cz).project(camera);
        expect(Math.abs(p.x), id).toBeLessThanOrEqual(1);
        expect(Math.abs(p.y), id).toBeLessThanOrEqual(1);
      }
      expect(scene.children.length, id).toBeGreaterThan(1); // the model and the studio round it
    }
  });

  it("shoots each vehicle's own model, as the game builds it, so a vehicle of a new kind can't be pictured as a quad", () => {
    const withoutBeams = (m) => {
      for (const o of m.userData.beams ?? []) o.removeFromParent();
      return triangles(m);
    };
    for (const id of Object.keys(FOR_SALE)) {
      const spec = specOf(id);
      const own = models.find((m) => m.id === id);
      expect(withoutBeams(pics.pictureModel(spec).model), id).toBe(withoutBeams(own.model));
    }
  });

  it('stands every vehicle on its own wheels, each where its layout puts it with its tyre on the ground', () => {
    for (const id of Object.keys(FOR_SALE)) {
      const { model, layout } = pics.pictureModel(specOf(id));
      const seen = new Set();
      for (const w of layout.wheels) {
        const wheel = model.getObjectByName(w.name);
        expect(wheel, `${id} ${w.name}`).toBeTruthy();
        expect(wheel.position.x, `${id} ${w.name}`).toBeCloseTo(w.x, 3);
        expect(wheel.position.z, `${id} ${w.name}`).toBeCloseTo(w.z, 3);
        const tyre = new THREE.Box3().setFromObject(wheel.getObjectByName('spin') ?? wheel);
        expect(Math.abs(tyre.min.y), `${id} ${w.name} off the ground`).toBeLessThan(0.01);
        seen.add(`${wheel.position.x.toFixed(3)},${wheel.position.z.toFixed(3)}`);
      }
      expect(seen.size, `${id}: wheels on top of each other`).toBe(layout.wheels.length);
    }
  });

  it('paints it in the colour asked for, with the wear on its coat', () => {
    const spec = specOf('farm300');
    const { scene } = pics.vehicleStage(spec, { colour: 0x1f5fb0, wear: 0.8, bake: false });
    const colours = new Set();
    let worn = false;
    scene.traverse((o) => {
      if (!o.isMesh || !o.material?.color) return;
      colours.add(o.material.color.getHex());
      if (o.material.userData.wearKind) worn = true;
    });
    expect(colours.has(0x1f5fb0)).toBe(true);
    expect(colours.has(spec.bodyColor)).toBe(false);
    expect(worn).toBe(true);
  });

  it('fails a vehicle with no model, before anything is built', () => {
    expect(pics.pictureBuilder({ id: 'hovercraft', style: 'skirt' })).toBe(null);
    expect(() => pics.vehicleStage({ id: 'hovercraft', style: 'skirt' })).toThrow(/no picture model for "hovercraft"/);
  });
});

describe('the small ads pictures, kept and shot one at a time (#1392)', () => {
  let ap;
  beforeAll(async () => {
    ap = await import('../src/visitors/adPictures.ts');
  });
  const ad = (id, colour = 0xa8271f, wear = 0.4) => ({ id, specId: 'farm300', colour, wear });

  it('shoots each wanted picture once, in spare moments, and tells the board after each', () => {
    const waiting = [];
    const shot = [];
    const ready = [];
    const pics = new ap.AdPictures({ schedule: (fn) => waiting.push(fn), shoot: (spec, look) => (shot.push(look.colour), { canvas: {}, url: 'x' }), onReady: (k) => ready.push(k) });
    const jobs = [ad('a1'), ad('a2', 0x1f5fb0)].map((a) => ({ key: ap.adKey(a), spec: { id: 'farm300' }, look: { colour: a.colour, wear: a.wear } }));
    pics.want('ad', jobs);
    pics.want('ad', jobs); // the board redrawn before anything is shot asks for nothing more
    expect(waiting.length).toBe(1);
    expect(shot).toEqual([]); // nothing in the deal itself
    waiting.shift()({ timeRemaining: () => 0 });
    expect(shot).toEqual([0xa8271f, 0x1f5fb0]);
    expect(ready).toEqual(jobs.map((j) => j.key));
    expect(waiting.length).toBe(0);
    expect(pics.busy).toBe(false);
    pics.want('ad', jobs);
    expect(waiting.length).toBe(0); // kept for the day
    expect(pics.get(jobs[1].key).url).toBe('x');
  });

  it('spreads a shoot over spare moments, waiting while its shaders compile', async () => {
    const waiting = [];
    let compiled;
    const pics = new ap.AdPictures({ schedule: (fn) => waiting.push(fn) });
    pics.steps = function* () {
      yield;
      yield new Promise((r) => (compiled = r));
      return { canvas: {}, url: 'y' };
    };
    pics.want('ad', [{ key: 'ad:a1', spec: { id: 'farm300' }, look: {} }]);
    waiting.shift()({ timeRemaining: () => 0 });
    expect(pics.get('ad:a1')).toBe(null);
    expect(waiting.length).toBe(0); // nothing more until the shaders are ready
    compiled();
    await Promise.resolve();
    waiting.shift()({ timeRemaining: () => 0 });
    expect(pics.get('ad:a1').url).toBe('y');
  });

  it("lets an ad's picture go when the ad does, and keeps your vehicles' apart", () => {
    const pics = new ap.AdPictures({ schedule: (fn) => fn({ timeRemaining: () => 0 }), shoot: () => ({ canvas: {}, url: 'x' }) });
    const job = (key) => ({ key, spec: { id: 'farm300' }, look: {} });
    pics.want('ad', [job(ap.adKey(ad('a1')))]);
    pics.want('unit', [job(ap.unitKey('bruin', 0x1d4fa3, 0.3))]);
    pics.want('ad', []);
    expect(pics.get(ap.adKey(ad('a1')))).toBe(null);
    expect(pics.get(ap.unitKey('bruin', 0x1d4fa3, 0.3))).not.toBe(null);
  });

  it('shoots your vehicle again once its colour or wear has moved', () => {
    expect(ap.unitKey('bruin', 0x1d4fa3, 0.301)).toBe(ap.unitKey('bruin', 0x1d4fa3, 0.3));
    expect(ap.unitKey('bruin', 0x1d4fa3, 0.32)).not.toBe(ap.unitKey('bruin', 0x1d4fa3, 0.3));
    expect(ap.unitKey('bruin', 0xa8271f, 0.3)).not.toBe(ap.unitKey('bruin', 0x1d4fa3, 0.3));
    expect(ap.adKey(ad('a1', 0xa8271f))).not.toBe(ap.adKey(ad('a1', 0x1f5fb0)));
  });

  it('shows the text alone for a picture that failed, and does not try it again', () => {
    const waiting = [];
    const pics = new ap.AdPictures({ schedule: (fn) => waiting.push(fn), shoot: () => { throw new Error('no WebGL'); } });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const jobs = [{ key: 'ad:a1', spec: { id: 'farm300' }, look: {} }];
    pics.want('ad', jobs);
    waiting.shift()({ timeRemaining: () => 0 });
    expect(pics.get('ad:a1')).toBe(null);
    pics.want('ad', jobs);
    expect(waiting.length).toBe(0);
    warn.mockRestore();
  });
});

describe("a car in an ad is nobody's (#1574)", () => {
  it("shoots a Griffin from an ad, or one bought, without Jess's things, and hers with them", async () => {
    const { usedSpec } = await import('../src/farm/classifieds.ts');
    const griffin = specOf('griffin');
    expect(griffin.owner).toBe('jess');
    const has = (spec, n) => !!pics.pictureModel(spec, 0x2f5fa8).model.getObjectByName(n);
    expect(has(griffin, 'jessStrip')).toBe(true);
    expect(has(pics.adSpec(griffin), 'jessStrip')).toBe(false);
    expect(has(pics.adSpec(griffin), 'jessSticker')).toBe(false);
    expect(has(usedSpec(griffin, { specId: 'griffin', colour: 0x2f5fa8, hours: 1, miles: 1, wear: 0.2, bodyWear: 0.2 }), 'primerWing')).toBe(false);
    expect(pics.adSpec(undefined)).toBe(undefined);
    // and the game builds the delivered car from the same options as the photo (quadUnit.js)
    const { carModelOptions } = await import('../src/vehicle/carModel.ts');
    expect(carModelOptions(griffin)).toEqual({ kind: 'griffin', own: true });
    expect(carModelOptions(usedSpec(griffin, { specId: 'griffin', colour: 0x2f5fa8, hours: 1, miles: 1, wear: 0.2, bodyWear: 0.2 }))).toEqual({ kind: 'griffin', own: false });
  });
});
