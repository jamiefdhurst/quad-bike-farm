import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { looseParts } from './helpers/looseParts.js';
import { solids } from './helpers/sitSpots.js';
import { YAK_SPEC } from '../src/vehicle/quadSpecs.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { poseUtvBed } from '../src/vehicle/utvModel.ts';

// The Yak's fittings and its wheels under it (#2344): nothing left in the air, and nothing its tyres run into on their springs, at either lock or with the bed up.

const LOCK = ((YAK_SPEC.vehicle.maxSteerDeg ?? DEFAULT_VEHICLE_PARAMS.maxSteerDeg) * Math.PI) / 180;
const STOOD = 0.088; // metres its wheels stand up into it on its springs at rest, measured

describe('the Yak’s fittings', () => {
  let model;
  let layout;
  const part = (name) => model.getObjectByName(name);
  const stand = (lift, turn = 0) => {
    for (const w of layout.wheels) {
      part(w.name).position.set(w.x, w.radius + lift, w.z);
      if (w.front) part(w.name).rotation.y = turn;
    }
    model.updateMatrixWorld(true);
  };
  beforeAll(async () => {
    [{ model, layout }] = await buildAllModels(['yak']);
    stand(STOOD);
  }, 60000);

  it('has nothing in the air: every piece of it touches what holds it', () => {
    for (const tip of [1, 0]) poseUtvBed(model, { tip, gate: 0 });
    stand(STOOD);
    const solid = new Set();
    model.traverseVisible((o) => { if (o.isMesh && !/Beam|Halo/.test(o.name)) solid.add(o); });
    require('node:fs').writeFileSync('/tmp/l44.json', JSON.stringify(looseParts(model, 0.0015, (o) => o.material.transparent || !solid.has(o))));
    expect(looseParts(model, 0.0015, (o) => o.material.transparent || !solid.has(o))).toEqual([]);
  }, 60000);

  it('keeps its tyres off the body, the mudguards and the bed, on its springs and at either lock', () => {
    const into = new Map();
    let tried = 0;
    for (const [how, lift] of [['hanging', 0], ['stood', STOOD], ['down hard', STOOD + 0.05]]) for (const side of [-1, 0, 1]) {
      stand(lift, side * LOCK);
      for (const w of layout.wheels) {
        if (!w.front && side) continue;
        const mine = new Set();
        part(w.name).traverse((o) => mine.add(o));
        const rest = solids(model, mine);
        const tyre = part(w.name).getObjectByName('tyre');
        const pos = tyre.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 1) {
          tried++;
          const { depth, what } = rest.depth(tyre.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i)));
          const key = `${w.name} in ${what}, ${how} at ${side}`;
          if (depth > 0.003) { into.set(key, Math.max(depth, into.get(key) ?? 0)); }
        }
      }
    }
    stand(STOOD);
    expect(tried).toBeGreaterThan(500);
    require('node:fs').writeFileSync('/tmp/t44.json', JSON.stringify([...into]));
    expect([...into]).toEqual([]);
  }, 60000);
});
