import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';

// What is fitted to a quad stands on that quad (#2331): the Farm 300's body was built again under its spotlamps, light bar and L plate, which were left inside
// its nose and in the air. Measured from the parts themselves, so a body that changes under its kit fails here.

let models;
let kit;
beforeAll(async () => {
  models = await buildAllModels(['farm300', 'bruin', 'rb300', 'ursa', 'hornet', 't185', 'hartley']);
  const [{ addSpotlamps }, { addBodges }, { LPlateSet }] = await Promise.all(['spotlampModel', 'bodgeModel', 'lPlateModel'].map((m) => import(`../src/vehicle/${m}.ts`)));
  kit = { addSpotlamps, addBodges, LPlateSet };
  for (const { model } of models) { model.updateMatrixWorld(true); quickRays(model); }
}, 60000);

const solid = (root, but = () => false) => {
  const found = [];
  root.traverseVisible((o) => { if (o.isMesh && !o.material.transparent && !but(o)) found.push(o); });
  return found;
};
const tri = new THREE.Triangle();
/** How near a point (in the world) comes to any of some meshes. */
function near(p, meshes) {
  let best = Infinity;
  const hit = new THREE.Vector3();
  for (const m of meshes) {
    const at = m.worldToLocal(p.clone());
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i += 3) {
      tri.setFromAttributeAndIndices(pos, i, i + 1, i + 2);
      best = Math.min(best, tri.closestPointToPoint(at, hit).distanceTo(at));
    }
  }
  return best;
}
const id = (name) => models.find((m) => m.id === name).model;

describe('the kit fitted to a quad', () => {
  it('stands the Farm 300\'s spotlamps on its bumper, clear of its nose, bumper and rack', () => {
    const model = id('farm300');
    const group = kit.addSpotlamps(model);
    group.visible = true;
    model.updateMatrixWorld(true);
    const tubes = ['bumper', 'racks', 'frontPanel'].map((n) => model.getObjectByName(n));
    const stalks = group.children.filter((o) => o.userData.spotStalk);
    expect(stalks).toHaveLength(2);
    for (const s of stalks) {
      const box = new THREE.Box3().setFromObject(s);
      expect(box.min.y).toBeLessThan(model.getObjectByName('bodyRoot').localToWorld(new THREE.Vector3(0, 0.742, 0)).y);
      expect(near(new THREE.Vector3(box.getCenter(new THREE.Vector3()).x, model.getObjectByName('bodyRoot').localToWorld(new THREE.Vector3(0, 0.742, 0)).y, box.min.z), [tubes[0]])).toBeLessThan(0.012); // clamped to its top tube
    }
    for (const lamp of group.children.filter((o) => o.isMesh && !o.userData.spotStalk)) {
      const p = lamp.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 5) expect(near(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(lamp.matrixWorld), tubes), lamp.name || lamp.geometry.type).toBeGreaterThan(0.002);
    }
    model.remove(group);
  });

  it('stands the Bruin\'s on its bumper\'s bar, clear of its nose, lamps, bumper and rack', () => {
    const model = id('bruin');
    const group = kit.addSpotlamps(model);
    group.visible = true;
    model.updateMatrixWorld(true);
    const bar = model.getObjectByName('bumperBar');
    const stalks = group.children.filter((o) => o.userData.spotStalk);
    expect(stalks).toHaveLength(2);
    for (const s of stalks) {
      const box = new THREE.Box3().setFromObject(s);
      const middle = new THREE.Box3().setFromObject(bar).getCenter(new THREE.Vector3());
      expect(box.min.y).toBeLessThan(middle.y);
      expect(near(new THREE.Vector3(box.getCenter(new THREE.Vector3()).x, middle.y, box.min.z), [bar])).toBeLessThan(0.012);
    }
    const round = ['bumperBar', 'bumperUprights', 'bumperBlocks', 'racks', 'rackBlocks', 'frontPanel', 'headlightLeft', 'headlightRight'].map((n) => model.getObjectByName(n));
    for (const lamp of group.children.filter((o) => o.isMesh && !o.userData.spotStalk)) {
      const p = lamp.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 5) expect(near(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(lamp.matrixWorld), round), lamp.name || lamp.geometry.type).toBeGreaterThan(0.002);
    }
    model.remove(group);
  });

  it('stands the Hornet\'s on its bumper\'s bar, clear of its bumper, nose and headlamp, where they stay put as the bars turn (#2334)', () => {
    const model = id('hornet');
    const group = kit.addSpotlamps(model);
    group.visible = true;
    model.updateMatrixWorld(true);
    const bumper = model.getObjectByName('bumper');
    const root = model.getObjectByName('bodyRoot');
    const stalks = group.children.filter((o) => o.userData.spotStalk);
    expect(stalks).toHaveLength(2);
    for (const s of stalks) {
      const box = new THREE.Box3().setFromObject(s);
      const y = root.localToWorld(new THREE.Vector3(0, 0.549, 0)).y;
      expect(box.min.y).toBeLessThan(y);
      expect(near(new THREE.Vector3(box.getCenter(new THREE.Vector3()).x, y, box.min.z), [bumper])).toBeLessThan(0.012);
    }
    const round = ['bumper', 'nose', 'headlight', 'headlightHousing'].map((n) => model.getObjectByName(n));
    for (const lamp of group.children.filter((o) => o.isMesh && !o.userData.spotStalk)) {
      const p = lamp.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 5) expect(near(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(lamp.matrixWorld), round), lamp.name || lamp.geometry.type).toBeGreaterThan(0.002);
    }
    model.remove(group);
  });

  it.each(['farm300', 'bruin', 'rb300', 'ursa'])('bolts the light bar to the %s\'s front rack and ties its wire along it', (name) => {
    const model = id(name);
    expect(kit.addBodges(model)).toBe(true);
    const { bar, can, box } = model.userData.bodges;
    bar.visible = true;
    model.updateMatrixWorld(true);
    const mine = new Set();
    for (const g of [bar, can, box]) g.traverse((o) => mine.add(o));
    const body = solid(model, (o) => mine.has(o));
    const feet = bar.children.filter((o) => o.geometry?.type === 'BoxGeometry' && o.geometry.parameters.depth === 0.05);
    const ties = bar.children.filter((o) => o.geometry?.type === 'TorusGeometry');
    expect([feet.length, ties.length]).toEqual([2, 2]);
    for (const f of feet) expect(Math.min(...[-0.024, 0, 0.024].map((dz) => near(f.localToWorld(new THREE.Vector3(0, -0.0025, dz)), body)))).toBeLessThan(0.01);
    for (const t of ties) expect(near(t.getWorldPosition(new THREE.Vector3()), body)).toBeLessThan(0.012);
    bar.visible = false;
  });

  it.each(['farm300', 'bruin', 'rb300', 'ursa', 'hornet', 't185'])('tapes an L plate to the back of the %s, with nothing through it and its lamp clear', (name) => {
    const root = id(name).getObjectByName('bodyRoot');
    const set = new kit.LPlateSet();
    set.showOn(root);
    root.updateMatrixWorld(true);
    const own = new Set();
    set.plate.traverse((o) => own.add(o));
    const body = solid(root, (o) => own.has(o));
    const away = new THREE.Vector3(0, 0, 1);
    /** What is ahead of a point on the plate's face, from half a metre behind it: how far past the plate, or short of it if it stands through. */
    const past = (x, y) => {
      const hit = new THREE.Raycaster(set.plate.localToWorld(new THREE.Vector3(x, y, 0)).addScaledVector(away, -0.5), away).intersectObjects(body, false)[0];
      return { gap: hit ? hit.distance - 0.5 : Infinity, on: hit?.object };
    };
    for (let x = -0.085; x < 0.086; x += 0.01) {
      for (let y = -0.085; y < 0.086; y += 0.01) {
        const { gap, on } = past(x, y);
        expect(gap, `${on?.name} through it at ${x.toFixed(3)}, ${y.toFixed(3)}`).toBeGreaterThan(0);
        expect(on?.name ?? '').not.toMatch(/tailLamp|tailLens|tailLight/);
      }
    }
    for (const x of [-0.07, 0.07]) expect(Math.min(...[0.076, 0.08, 0.085, 0.09].map((y) => past(x, y).gap)), 'its tape').toBeLessThan(0.012);
    set.showOn(null);
  });

  it('tapes the tractor’s to its grille, with nothing through it and no air behind it', () => {
    const root = id('hartley').getObjectByName('bodyRoot');
    const set = new kit.LPlateSet();
    set.showOn(root, 'tractor');
    root.updateMatrixWorld(true);
    const own = new Set();
    set.plate.traverse((o) => own.add(o));
    const body = solid(root, (o) => own.has(o));
    const gaps = [];
    for (let x = -0.08; x < 0.081; x += 0.01) for (let y = -0.08; y < 0.081; y += 0.01) {
      const hit = new THREE.Raycaster(set.plate.localToWorld(new THREE.Vector3(x, y, 0.5)), new THREE.Vector3(0, 0, -1)).intersectObjects(body, false)[0];
      gaps.push(hit ? hit.distance - 0.5 : Infinity);
    }
    expect(Math.min(...gaps)).toBeGreaterThan(0);
    expect(Math.min(...gaps)).toBeLessThan(0.012);
    set.showOn(null);
  });
});
