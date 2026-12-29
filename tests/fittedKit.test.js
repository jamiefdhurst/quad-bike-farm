import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';

// What is fitted to a quad stands on that quad (#2331): the Farm 300's body was built again under its spotlamps, light bar and L plate, which were left inside
// its nose and in the air. Measured from the parts themselves, so a body that changes under its kit fails here.

let models;
let kit;
beforeAll(async () => {
  models = await buildAllModels(['farm300', 'bruin', 'rb300', 'ursa']);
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

  it.each(['farm300', 'bruin', 'rb300', 'ursa'])('tapes an L plate flat to the back of the %s, and clear of the Farm 300\'s lamp', (name) => {
    const root = id(name).getObjectByName('bodyRoot');
    const set = new kit.LPlateSet();
    set.showOn(root);
    root.updateMatrixWorld(true);
    const at = set.plate.getWorldPosition(new THREE.Vector3());
    const own = new Set();
    set.plate.traverse((o) => own.add(o));
    const hits = new THREE.Raycaster(at, new THREE.Vector3(0, 0, 1), 0, 0.3).intersectObjects(solid(root, (o) => own.has(o)), false);
    expect(hits[0]?.distance).toBeLessThan(0.05);
    if (name === 'farm300') expect(new THREE.Box3().setFromObject(set.plate).max.y).toBeLessThan(new THREE.Box3().setFromObject(root.getObjectByName('tailLens')).min.y);
    set.showOn(null);
  });
});
