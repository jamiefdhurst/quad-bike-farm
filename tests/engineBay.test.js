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

// The cars' bonnets and bays (#921): hinged a hand's width ahead of the screen, on a stay from the slam panel.
describe.each(['finch', 'griffin', 'vauclair'])('the %s\'s bonnet', (kind) => {
  let model;
  let body;
  beforeAll(async () => {
    const { buildCarModel, CARS } = await import('../src/vehicle/carModel.js');
    model = buildCarModel({ kind });
    body = CARS[kind];
  });

  it('is shut at rest with the bay hidden, and lifts on its hinge ahead of the scuttle to about 60 degrees', () => {
    poseBonnet(model, 0);
    expect(model.getObjectByName('engineBay').visible).toBe(false);
    expect(model.getObjectByName('bonnetStay').visible).toBe(false);
    poseBonnet(model, 1);
    const g = model.getObjectByName('bonnet');
    expect(g.position.z).toBeCloseTo(BAY[kind].hingeZ, 3);
    expect(g.position.z).toBeGreaterThan(body.screenBase[0]); // the scuttle, its vents and the wipers' spindles behind it stay put
    expect(-g.rotation.x * 180 / Math.PI).toBeGreaterThan(55);
    expect(-g.rotation.x * 180 / Math.PI).toBeLessThan(65);
    expect(model.getObjectByName('engineBay').visible).toBe(true);
  });

  it('stays in front of the windscreen when it is up', () => {
    poseBonnet(model, 1);
    const [zs, ys] = body.screenBase;
    const [zt, yt] = body.screenTop;
    for (const p of points(model, 'bonnet')) {
      if (p.y <= ys) continue;
      const screenZ = zs + ((p.y - ys) * (zt - zs)) / (yt - ys);
      expect(p.z, `a point at height ${p.y.toFixed(2)}`).toBeGreaterThan(screenZ + 0.02);
    }
  });

  it('blocks the view forward from the seat when it is up, and not when it is shut', () => {
    const eye = model.getObjectByName('cameraAnchor');
    const look = (lift) => {
      poseBonnet(model, lift);
      model.updateMatrixWorld(true);
      const from = eye.getWorldPosition(new THREE.Vector3());
      const ahead = new THREE.Vector3(0, from.y - 0.3, from.z + 6);
      const ray = new THREE.Raycaster(from, ahead.sub(from).normalize(), 0, 6);
      return ray.intersectObject(model.getObjectByName('bonnet'), true).length > 0;
    };
    expect(look(1)).toBe(true);
    expect(look(0)).toBe(false);
  });

  it('is held up by its stay, pinned on the slam panel: its hook reaches the bonnet\'s underside', () => {
    poseBonnet(model, 1);
    model.updateMatrixWorld(true);
    const stay = model.getObjectByName('bonnetStay');
    const bonnet = model.getObjectByName('bonnet');
    const hook = new THREE.Vector3(0, 0, stay.userData.len).applyMatrix4(stay.matrixWorld);
    const top = new THREE.Vector3(...stay.userData.top).applyMatrix4(bonnet.matrixWorld);
    expect(hook.distanceTo(top)).toBeLessThan(0.02);
    expect(stay.position.z).toBeGreaterThan(body.nose - 0.2); // at the front, not on a wing
    expect(stay.position.x).toBeGreaterThan(0); // on the left
    poseBonnet(model, 0.3);
    model.updateMatrixWorld(true);
    const lying = new THREE.Vector3(0, 0, 1).applyQuaternion(stay.quaternion);
    expect(Math.abs(lying.x)).toBeGreaterThan(0.9); // lying along the slam panel until the bonnet is most of the way up
  });

  it('has a bay with the engine across the car, its dipstick, and no two faces fighting where you can see them', () => {
    poseBonnet(model, 1);
    model.updateMatrixWorld(true);
    const bay = model.getObjectByName('engineBay');
    expect(bay.getObjectByName('dipstickLoop')).toBeTruthy();
    const box = new THREE.Box3().setFromObject(bay);
    expect(box.max.x - box.min.x).toBeGreaterThan(1.0); // wing to wing
    const fights = coplanarOverlaps(bay, { gap: 0.002, minArea: 2e-5 }).filter((f) => f.area > 4e-4);
    expect(fights.slice(0, 8).map((f) => `${f.a}|${f.b} ${(f.area * 1e4).toFixed(0)} cm2 at ${f.at.map((v) => v.toFixed(2)).join(',')}`)).toEqual([]);
  });

  it('keeps everything in the bay under the shut bonnet\'s underside', () => {
    poseBonnet(model, 0);
    model.updateMatrixWorld(true);
    const skin = model.getObjectByName('bonnetSkin');
    const ray = new THREE.Raycaster();
    const bay = model.getObjectByName('engineBay');
    bay.visible = true;
    const high = [];
    for (const p of points(model, 'engineBay')) {
      ray.set(new THREE.Vector3(p.x, p.y, p.z).add(rootOf(model).getWorldPosition(new THREE.Vector3())), new THREE.Vector3(0, 1, 0));
      if (Math.abs(p.x) < 0.5 && p.z > BAY[kind].hingeZ + 0.05 && !ray.intersectObject(skin, false).length) high.push(p.toArray().map((v) => v.toFixed(2)).join(','));
    }
    bay.visible = false;
    expect(high.slice(0, 5)).toEqual([]);
  });
});
