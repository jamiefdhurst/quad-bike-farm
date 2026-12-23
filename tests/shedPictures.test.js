import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { SHED_PIECE_IDS } from '../src/farm/shed.ts';

// The shed catalogue's pictures (#1387): one for every piece of the shed kit, shot from its own model, and a piece without a model fails before
// anything is drawn. The shoot itself needs WebGL, so a stand-in `render` is passed; the stage and its camera are built for real.
let pics;
let models;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  // The studio's renderer needs WebGL: a stand-in shoots, so the default shoot's own handling of the stage is what is tried.
  vi.doMock('../src/effects/studioShot.ts', async (real) => ({
    ...(await real()),
    Studio: class { shoot() { return { shot: true }; } dispose() {} },
  }));
  pics = await import('../src/workshop/shedPictures.ts');
  models = await import('../src/workshop/shedModels.ts');
});
afterAll(() => vi.unstubAllGlobals());

describe('the shed catalogue pictures (#1387)', () => {
  it('has a model for every piece and makes a picture of each', () => {
    for (const id of SHED_PIECE_IDS) expect(pics.PICTURE_MODELS[id], id).toBeTypeOf('function');
    const shot = [];
    const out = pics.makePictures(SHED_PIECE_IDS, (id) => (shot.push(id), { id }));
    expect(shot).toEqual(SHED_PIECE_IDS);
    expect(Object.keys(out)).toEqual(SHED_PIECE_IDS);
  });

  it('leaves the materials the barn\'s own pieces share with their pictures undisposed (#738)', () => {
    const disposed = [];
    for (const build of [models.buildCompressor, models.buildWasher, () => models.buildPit()]) {
      build().group.traverse((o) => {
        for (const m of [o.material].flat()) if (m) m.addEventListener('dispose', () => disposed.push(m.name));
      });
    }
    const out = pics.makePictures(SHED_PIECE_IDS);
    expect(Object.keys(out)).toEqual(SHED_PIECE_IDS);
    expect(disposed).toEqual([]); // a shared one disposed is drawn afresh by the game in play, its shadow's cut-out material built in the frame
  });

  it('fails a piece with no model, before drawing anything', () => {
    const render = vi.fn();
    expect(() => pics.makePictures([...SHED_PIECE_IDS, 'tyreChanger'], render)).toThrow(/no picture model for "tyreChanger"/);
    expect(render).not.toHaveBeenCalled();
  });

  it('frames each piece whole in its camera, seen from above and in front', () => {
    for (const id of SHED_PIECE_IDS) {
      const { scene, camera } = pics.pictureStage(id);
      expect(camera.position.y, id).toBeGreaterThan(0.5); // a little above
      const model = scene.children[0];
      const box = new THREE.Box3().setFromObject(model);
      if (id === 'pit') box.min.y = Math.max(box.min.y, -0.3);
      camera.updateMatrixWorld();
      for (const cx of [box.min.x, box.max.x]) for (const cy of [box.min.y, box.max.y]) for (const cz of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(cx, cy, cz).project(camera);
        expect(Math.abs(p.x), id).toBeLessThanOrEqual(1);
        expect(Math.abs(p.y), id).toBeLessThanOrEqual(1);
      }
    }
  });
});
