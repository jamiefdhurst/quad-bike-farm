import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { poseBonnet, BAY, bayKind } from '../src/vehicle/engineBay.js';
import { YAK_BONNET, YAK_BED, YAK_CAB, YAK_HOOD_E, loftTop } from '../src/vehicle/yakBody.js';
import { YAK_ENGINE, STRUT_BODY } from '../src/vehicle/yakBay.js';
import { YAK_SPEC } from '../src/vehicle/quadSpecs.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// The Yak's engine under its bed and its bonnet over the cooling (#924).
let model;
let poseUtvBed;
beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  const utv = await import('../src/vehicle/utvModel.js');
  poseUtvBed = utv.poseUtvBed;
  model = utv.buildUtvModel({});
});

const rootOf = () => model.getObjectByName('bodyRoot');

/** Every vertex of a named group (or object), in the body's frame. */
function points(name, every = 1) {
  model.updateMatrixWorld(true);
  const inv = rootOf().matrixWorld.clone().invert();
  const out = [];
  model.getObjectByName(name).traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < p.count; i += every) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m));
  });
  return out;
}

describe('the Yak\'s bonnet (#924)', () => {
  it('is the Yak\'s own in the table, found at its nose', () => {
    expect(bayKind(YAK_SPEC)).toBe('yak');
    expect(BAY.yak.face).toBeCloseTo(1.41, 2);
  });

  it('is shut at rest with the cooling hidden, and lifts on its hinges at the dash to show it', () => {
    poseBonnet(model, 0);
    expect(model.getObjectByName('bonnetBay').visible).toBe(false);
    poseBonnet(model, 1);
    const g = model.getObjectByName('bonnet');
    expect(g.position.z).toBeCloseTo(BAY.yak.hinge.z, 3);
    expect(-g.rotation.x * 180 / Math.PI).toBeGreaterThan(50);
    expect(model.getObjectByName('bonnetBay').visible).toBe(true);
    expect(model.getObjectByName('bonnetStay').visible).toBe(true);
    poseBonnet(model, 0);
  });

  it('stays in front of the windscreen when it is up', () => {
    poseBonnet(model, 1);
    const s = YAK_CAB.glass;
    const rake = (s.base[1] - s.top[1]) / (s.top[0] - s.base[0]);
    for (const p of points('bonnet', 3)) {
      if (p.y <= s.base[0]) continue;
      expect(p.z, `a point at height ${p.y.toFixed(2)}`).toBeGreaterThan(s.base[1] - (p.y - s.base[0]) * rake + 0.02);
    }
    poseBonnet(model, 0);
  });

  it('covers everything under it when it is shut: nothing stands up through the hood', () => {
    poseBonnet(model, 0);
    const over = points('bonnetBay').filter((p) => p.y > loftTop(YAK_BONNET, p.x, p.z, YAK_HOOD_E) - 0.005);
    expect(over.slice(0, 3).map((p) => p.toArray().map((v) => v.toFixed(3)).join(','))).toEqual([]);
  });

  it('has the radiator\'s cap, the coolant\'s reserve tank, the brake fluid and the storage tray under it', () => {
    for (const name of ['radiatorTank', 'radiatorCap', 'reserveTank', 'brakeFluid', 'masterCylinder', 'storageTray']) expect(model.getObjectByName(name), name).toBeTruthy();
    expect(model.getObjectByName('bonnetFrame')).toBeUndefined(); // the underside is the bare moulding
  });

  it('has a bay with no two faces fighting where you can see them when it is up', () => {
    poseBonnet(model, 1);
    model.updateMatrixWorld(true);
    const fights = coplanarOverlaps(model.getObjectByName('bonnetBay'), { gap: 0.002, minArea: 2e-5 }).filter((f) => f.area > 4e-4);
    expect(fights.slice(0, 8).map((f) => `${f.a}|${f.b} ${(f.area * 1e4).toFixed(0)} cm2`)).toEqual([]);
    poseBonnet(model, 0);
  });
});

describe('the Yak\'s engine under the bed (#924)', () => {
  it('is built the first time the bed tips, and drawn only while it is up', () => {
    expect(model.getObjectByName('bedBay')).toBeUndefined(); // a Yak body on the lane never carries it
    poseUtvBed(model, { tip: 0.5, gate: 1 });
    const bay = model.getObjectByName('bedBay');
    expect(bay.visible).toBe(true);
    poseUtvBed(model, { tip: 0, gate: 0 });
    expect(bay.visible).toBe(false);
    poseUtvBed(model, { tip: 1, gate: 1 });
    expect(model.getObjectByName('bedBay')).toBe(bay); // built once
  });

  it('has the diesel and what goes with it under the bed, between the cab and the tailgate', () => {
    for (const name of ['rockerCover', 'oilFiller', 'injectionPump', 'airCleaner', 'cvtCover', 'exhaustManifold', 'dipstickLoop', 'fuelFilter', 'waterTrap']) expect(model.getObjectByName(name), name).toBeTruthy();
    for (const p of points('bedBay')) {
      expect(p.z).toBeLessThan(YAK_BED.front + 0.25); // no further forward than the seat's base
      expect(p.z).toBeGreaterThan(YAK_BED.gate);
      expect(Math.abs(p.x)).toBeLessThan(YAK_BED.half);
    }
  });

  it('sits below the bed\'s floor, so the bed comes down over it', () => {
    poseUtvBed(model, { tip: 0, gate: 0 });
    const floorUnder = YAK_BED.floorY - 0.025;
    const engine = points('bedBay').filter((p) => p.z < YAK_BED.front - 0.01);
    expect(Math.max(...engine.map((p) => p.y))).toBeLessThan(floorUnder);
    expect(YAK_ENGINE.top).toBeLessThan(floorUnder);
  });

  it('has its strut reaching the bed\'s underside however far the bed is up', () => {
    for (const tip of [0, 0.5, 1]) {
      poseUtvBed(model, { tip, gate: tip > 0 ? 1 : 0 });
      model.updateMatrixWorld(true);
      const strut = model.getObjectByName('bedStrut');
      const rod = strut.getObjectByName('strutRod');
      const end = new THREE.Vector3(0, 0, 1).applyMatrix4(rod.matrixWorld);
      const bed = model.getObjectByName('bed');
      const top = new THREE.Vector3(...bed.userData.strutTop).applyMatrix4(bed.matrixWorld);
      expect(end.distanceTo(top), `tip ${tip}`).toBeLessThan(0.005);
      expect(rod.scale.z, `tip ${tip}`).toBeGreaterThan(STRUT_BODY); // the rod is out of the strut's body at every height
      expect(rod.scale.z, `tip ${tip}`).toBeLessThan(STRUT_BODY * 2); // and never out further than the body is long
    }
    poseUtvBed(model, { tip: 0, gate: 0 });
  });

  it('has a bay with no two faces fighting where you can see them', () => {
    poseUtvBed(model, { tip: 1, gate: 1 });
    model.updateMatrixWorld(true);
    const fights = coplanarOverlaps(model.getObjectByName('bedBay'), { gap: 0.002, minArea: 2e-5 }).filter((f) => f.area > 4e-4);
    expect(fights.slice(0, 8).map((f) => `${f.a}|${f.b} ${(f.area * 1e4).toFixed(0)} cm2`)).toEqual([]);
  });
});
