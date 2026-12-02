import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { poseBonnet, BAY } from '../src/vehicle/engineBay.js';
import { TOR_SCREEN } from '../src/vehicle/torBody.js';
import { DEF_SCREEN } from '../src/vehicle/cragBody.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The Tor's and the Crag's bonnet up on its stay and the bay under it (#920).
let models;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const { buildTorModel } = await import('../src/vehicle/torModel.js');
  const { buildCragModel } = await import('../src/vehicle/cragModel.js');
  models = { tor: buildTorModel({}), crag: buildCragModel({}) };
});

const SCREEN = { tor: TOR_SCREEN, crag: DEF_SCREEN };
const rootOf = (model) => model.getObjectByName('bodyRoot');

/** Every vertex of a named group, in the body's frame. */
function points(model, name) {
  const root = rootOf(model);
  model.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const out = [];
  model.getObjectByName(name).traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < p.count; i += 3) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m));
  });
  return out;
}

describe.each(['tor', 'crag'])('the %s\'s bonnet', (kind) => {
  it('is shut at rest with the bay hidden, and lifts on its hinges at the scuttle to about 70 degrees', () => {
    const model = models[kind];
    poseBonnet(model, 0);
    expect(model.getObjectByName('engineBay').visible).toBe(false);
    poseBonnet(model, 1);
    const g = model.getObjectByName('bonnet');
    expect(g.position.z).toBeCloseTo(BAY[kind].hinge.z, 3);
    expect(-g.rotation.x * 180 / Math.PI).toBeGreaterThan(60);
    expect(-g.rotation.x * 180 / Math.PI).toBeLessThan(75);
    expect(model.getObjectByName('engineBay').visible).toBe(true);
  });

  it('stays in front of the windscreen when it is up (it does not go through the glass)', () => {
    const model = models[kind];
    poseBonnet(model, 1);
    const s = SCREEN[kind];
    for (const p of points(model, 'bonnet')) {
      if (p.y <= s.baseY) continue;
      const screenZ = s.baseZ - (p.y - s.baseY) * Math.tan(s.rake);
      expect(p.z, `a point at height ${p.y.toFixed(2)}`).toBeGreaterThan(screenZ + 0.02);
    }
  });

  it('blocks the view forward from the seat when it is up, and not when it is shut', () => {
    const model = models[kind];
    const eye = model.getObjectByName('cameraAnchor');
    const look = (lift) => {
      poseBonnet(model, lift);
      model.updateMatrixWorld(true);
      const from = eye.getWorldPosition(new THREE.Vector3());
      const ahead = new THREE.Vector3(0, from.y - 0.3, from.z + 6); // the road 6 m ahead, down the middle: the driver sits on the right
      const ray = new THREE.Raycaster(from, ahead.sub(from).normalize(), 0, 6);
      return ray.intersectObject(model.getObjectByName('bonnet'), true).length > 0;
    };
    expect(look(1)).toBe(true);
    expect(look(0)).toBe(false);
  });

  it('is held up by its stay: the stay\'s hook reaches the bonnet\'s underside', () => {
    const model = models[kind];
    poseBonnet(model, 1);
    model.updateMatrixWorld(true);
    const stay = model.getObjectByName('bonnetStay');
    const hook = new THREE.Vector3(0, 0, stay.userData.len).applyMatrix4(stay.matrixWorld);
    const top = new THREE.Vector3(...stay.userData.top);
    const bonnet = model.getObjectByName('bonnet');
    bonnet.children[0].localToWorld(top.add(new THREE.Vector3(0, BAY[kind].hinge.y, BAY[kind].hinge.z)));
    expect(hook.distanceTo(top)).toBeLessThan(0.02);
  });

  it('has a bay with no two faces fighting where you can see them when it is up', () => {
    const model = models[kind];
    poseBonnet(model, 1);
    model.updateMatrixWorld(true);
    const fights = coplanarOverlaps(model.getObjectByName('engineBay'), { gap: 0.002, minArea: 2e-5 }).filter((f) => f.area > 4e-4);
    expect(fights.slice(0, 8).map((f) => `${f.a}|${f.b} ${(f.area * 1e4).toFixed(0)} cm2 at ${f.at.map((v) => v.toFixed(2)).join(',')}`)).toEqual([]);
    poseBonnet(model, 0);
  });
});
