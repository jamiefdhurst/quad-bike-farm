import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { looseParts } from './helpers/looseParts.js';
import { isSmallPart } from '../src/world/farDetail.ts';
import { solids } from './helpers/sitSpots.js';
import { pullCordAt } from '../src/npc/companionControlHands.ts';
import { MOWER_STOOD } from '../src/vehicle/mowerBody.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';

// The mower's fittings and its wheels under it (#2342): nothing left in the air, and nothing its wheels run into as its springs work and it steers.

const SPEC = EXTRA_SPECS.find((s) => s.id === 'clipper');
const LOCK = ((SPEC.vehicle.maxSteerDeg ?? DEFAULT_VEHICLE_PARAMS.maxSteerDeg) * Math.PI) / 180;

describe('the mower’s fittings', () => {
  let model;
  let layout;
  const part = (name) => model.getObjectByName(name);
  const stand = (lift, turn = 0) => {
    for (const w of layout.wheels) {
      const o = part(w.name);
      o.position.set(w.x, w.radius + lift, w.z);
      if (w.front) o.rotation.y = turn;
    }
    model.updateMatrixWorld(true);
  };
  beforeAll(async () => {
    [{ model, layout }] = await buildAllModels(['clipper']);
    stand(MOWER_STOOD);
  }, 60000);

  it('has nothing in the air: every piece of it touches what holds it', () => {
    stand(MOWER_STOOD);
    const solid = new Set();
    model.traverseVisible((o) => { if (o.isMesh && !/Beam|Halo/.test(o.name)) solid.add(o); });
    expect(looseParts(model, 0.0015, (o) => o.material.transparent || !solid.has(o))).toEqual([]);
  });

  it('keeps its tyres off the body, the deck and the boards, on its springs and at either lock', () => {
    const into = new Map();
    let tried = 0;
    for (const [how, lift] of [['hanging', 0], ['stood', MOWER_STOOD], ['down hard', MOWER_STOOD + 0.03]]) for (const side of [-1, 0, 1]) {
      stand(lift, side * LOCK);
      for (const w of layout.wheels) {
        if (!w.front && side) continue;
        const mine = new Set();
        part(w.name).traverse((o) => mine.add(o));
        const rest = solids(model, mine);
        const tyre = part(w.name).getObjectByName('spin').children.find((o) => o.isMesh && new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y > w.radius * 1.9);
        const pos = tyre.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 5) {
          tried++;
          const { depth, what } = rest.depth(tyre.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i)));
          const key = `${w.name} in ${what}, ${how} at ${side}`;
          if (depth > 0.003) into.set(key, Math.max(depth, into.get(key) ?? 0));
        }
      }
    }
    stand(MOWER_STOOD);
    expect(tried).toBeGreaterThan(500);
    expect([...into]).toEqual([]);
  }, 60000);

  it('closes the black of each knob over the end of its lever', () => {
    for (const name of ['bladeLever', 'heightLever']) {
      const box = new THREE.Box3();
      const metal = new THREE.Box3();
      part(name).traverse((o) => { if (o.isMesh) (o.material.metalness > 0.3 ? metal : box).expandByObject(o, true); });
      expect(box.max.y, name).toBeGreaterThan(metal.isEmpty() ? 0 : metal.max.y);
    }
  });
  it('leaves its mats, knobs, bolts and belt out from across the farm, so it is drawn there in no more than 26,000 triangles', () => {
    let left = 0;
    model.traverseVisible((o) => { if (o.isMesh && !isSmallPart(o) && !o.userData.farOff) left += (o.geometry.index ?? o.geometry.attributes.position).count / 3; });
    expect(left).toBeLessThanOrEqual(26000);
  });
  it('has its pull handle where a girl who has to pull it can find it, out on the right under the bonnet', () => {
    const at = pullCordAt({ model, engine: { params: { pullStart: true, noStarter: true } } });
    expect(at?.x).toBeCloseTo(-0.18, 2);
    expect(at?.z).toBeCloseTo(0.44, 2);
  });
});
