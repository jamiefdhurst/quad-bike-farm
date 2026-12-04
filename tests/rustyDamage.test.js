import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createRandom } from '../src/core/random.js';
import { planDamage, applyDamage, DEFAULT_RUSTY_DAMAGE } from '../src/vehicle/rustyDamage.js';
import { DONORS, loadDonors, buildDonor } from './helpers/rustyDamage.js';

// The rusty quad's damage (TODO 97): the plan is seeded and pure; the look is laid on each donor's finished model, and the jobs change it.
// Where the webs and patches sit is in rustyDamagePlacing.test.js, the tarp and the jobs in rustyDamageTarp.test.js, and the damage landing
// the same however the vehicle stands in rustyDamageSteady.test.js and rustyDamageSteadyMore.test.js.

describe('the damage plan', () => {
  it('is the same for the same seed and deals each donor its own: racks have bars to lose, the open engine a nest', () => {
    for (const id of DONORS) {
      const a = planDamage(createRandom(11), id);
      expect(planDamage(createRandom(11), id)).toEqual(a);
      expect(a.patches).toBeGreaterThanOrEqual(DEFAULT_RUSTY_DAMAGE.patches[0]);
      expect(a.patches).toBeLessThanOrEqual(DEFAULT_RUSTY_DAMAGE.patches[1]);
      expect(a.nest).toBe(id === 'hornet');
      expect(!!a.rack).toBe(['farm300', 'bruin', 'rb300'].includes(id));
    }
  });

  it('loses a front rack slat and a rear one, never the rails, and does not both lose and hang the same one', () => {
    for (let seed = 1; seed < 40; seed++) {
      const p = planDamage(createRandom(seed), 'farm300');
      expect(p.rack.front.skip.length).toBe(1);
      expect(p.rack.front.skip[0]).toBeGreaterThan(0);
      expect(p.rack.front.skip[0]).toBeLessThan(5);
      expect(p.rack.front.skip).not.toContain(p.rack.front.hang);
      expect(p.rack.rear.hang).toBeGreaterThan(0);
      expect(p.rack.rear.hang).toBeLessThan(3);
    }
  });
});

describe('the look on each donor', () => {
  let weatherModel;
  let buildTarp;
  const build = buildDonor;
  beforeAll(async () => {
    ({ weatherModel, buildTarp } = await loadDonors());
  });

  for (const id of DONORS) {
    it(`puts patches, cracks and webs on the ${id} and cracked tyres on all four wheels`, () => {
      const plan = planDamage(createRandom(5), id);
      const model = build(id, plan);
      weatherModel(model);
      const tarp = buildTarp();
      model.getObjectByName('bodyRoot').add(tarp);
      const look = applyDamage(model, plan, tarp);
      const count = (name) => { let n = 0; model.traverse((o) => { if (o.name === name) n++; }); return n; };
      expect(count('rustPatch')).toBeGreaterThanOrEqual(6);
      expect(count('crack')).toBeGreaterThanOrEqual(3);
      expect(count('cobweb')).toBeGreaterThanOrEqual(3);
      expect(look.tyres.length).toBe(4);
      expect(count('tyreCracks')).toBe(8);
      expect(count('seatRip')).toBeGreaterThanOrEqual(2);
      expect(count('rimRust')).toBeGreaterThanOrEqual(1);
      expect(count('mouseNest')).toBe(plan.nest ? 1 : 0);
      expect(tarp.castShadow).toBe(true); // a shape under the barn's lamp throws a shadow (#465)
    });
  }

  it('takes bars off a rack: fewer triangles than the same donor with its rack whole', () => {
    const tri = (m) => { let n = 0; m.traverse((o) => { if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; }); return n; };
    const plan = { rack: { front: { skip: [1, 3], hang: null }, rear: { skip: [1], hang: null } } };
    expect(tri(build('farm300', plan))).toBeLessThan(tri(build('farm300', null)));
    const hanging = { rack: { front: { skip: [], hang: 2 }, rear: { skip: [], hang: 1 } } };
    expect(tri(build('farm300', hanging))).not.toBe(tri(build('farm300', null))); // a hanging bar is half a bar and a broken end
  });

  // The hem lies on the barn's slab, wherever the vehicle's own y 0 is against it: sunk on its springs, sat up, nose down (#1525).
  for (const [what, y, pitch] of [['sunk on its springs', -0.03, 0], ['sat up off the floor', 0.03, 0], ['nose down', -0.01, 0.025]]) {
    it(`lays the tarp's hem on the barn floor, above it and within 3 cm of it, with the vehicle ${what}, and the folded tarp too`, () => {
      const FLOOR = 4.2 + 0.011; // the slab's top in the world
      const plan = planDamage(createRandom(5), 'farm300');
      const model = build('farm300', plan);
      weatherModel(model);
      const scene = new THREE.Scene();
      const quad = new THREE.Group();
      quad.position.set(3, 4.2 + y, -2);
      quad.rotation.set(pitch, 0.7, 0);
      quad.add(model);
      scene.add(quad);
      scene.updateMatrixWorld(true);
      const tarp = buildTarp(model);
      model.getObjectByName('bodyRoot').add(tarp);
      const look = applyDamage(model, plan, tarp, { floorAt: () => FLOOR });
      tarp.updateWorldMatrix(true, false);
      const pos = tarp.geometry.attributes.position;
      const { hem } = tarp.geometry.userData;
      const p = new THREE.Vector3();
      let hems = 0;
      for (let k = 0; k < pos.count; k++) {
        p.fromBufferAttribute(pos, k).applyMatrix4(tarp.matrixWorld);
        expect(p.y).toBeGreaterThan(FLOOR); // nothing of it under the slab
        if (!hem[k]) continue;
        hems++;
        expect(p.y).toBeLessThan(FLOOR + 0.03);
      }
      expect(hems).toBeGreaterThan(200);
      const find = { tarpOff: true, isDone: () => false };
      look.sync(find);
      look.step(2);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(tarp, true);
      expect(box.min.y).toBeGreaterThan(FLOOR);
      expect(box.min.y).toBeLessThan(FLOOR + 0.03);
    });
  }
});
