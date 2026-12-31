import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { sit } from './helpers/beltWorn.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { quickRays } from './helpers/rays.js';
import { bodyMesh } from '../src/npc/outfit.ts';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import { footMarksFor } from '../src/npc/carFeet.ts';
import { CRAG_FEET, CRAG_FLOOR_TOP } from '../src/vehicle/cragBody.ts';
import { TOR_FEET, TOR_FLOOR_TOP } from '../src/vehicle/torBody.ts';

// The girls' legs in the Crag (#2330), sat in each of its six seats as the game sits them: their feet on its floor or its pedals, and nothing
// from the knee down inside anything of the truck's (the levers, the gearbox's cover, the seats in front, the boxes over the back wheels).
// The sitting clip alone hung their shins 15 cm through the floor. And in the Tor's three (#2345), where nothing had looked.

const THROUGH = 0.013; // metres a point may be in something: her mesh's rounding, and a soft boot leaning away from her
const WAYS = [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]].map((d) => new THREE.Vector3(...d));

const TRUCKS = { crag: { name: 'Crag (#2330)', feet: CRAG_FEET, floor: CRAG_FLOOR_TOP }, tor: { name: 'Tor (#2345)', feet: TOR_FEET, floor: TOR_FLOOR_TOP } };

let girls;
const built = {};
beforeAll(async () => {
  for (const { id, model } of await buildAllModels(Object.keys(TRUCKS))) {
    quickRays(model);
    model.updateMatrixWorld(true);
    const meshes = [];
    model.traverse((o) => o.isMesh && o.visible && meshes.push(o));
    for (const o of meshes) for (const m of [o.material].flat()) m.side = THREE.DoubleSide; // so a ray from inside one meets its skin
    built[id] = { model, meshes, root: model.getObjectByName('riderAnchor').parent };
  }
  girls = await buildAllGirls();
}, 120000);

/** Her shins and feet: how low they come, and the deepest any point of them is inside one of the truck's meshes, with where. */
function legs(rig, { root, meshes }) {
  const body = bodyMesh(rig);
  body.updateMatrixWorld(true);
  const names = body.skeleton.bones.map((b) => b.name);
  const { skinIndex, position } = body.geometry.attributes;
  const ray = new THREE.Raycaster();
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  const out = { low: Infinity, deep: 0, where: '' };
  for (let i = 0; i < position.count; i += 2) {
    const bone = names[skinIndex.getX(i)];
    if (!/^(Left|Right)(Leg|Foot|ToeBase)$/.test(bone)) continue;
    body.getVertexPosition(i, p).applyMatrix4(body.matrixWorld);
    const at = root.worldToLocal(p.clone());
    out.low = Math.min(out.low, at.y);
    const inside = new Map(); // each mesh whose back she sees first, with how many ways and how near
    for (const d of WAYS) {
      ray.set(p, d);
      const seen = new Set();
      for (const h of ray.intersectObjects(meshes, false)) {
        if (seen.has(h.object)) continue;
        seen.add(h.object);
        if (n.copy(h.face.normal).transformDirection(h.object.matrixWorld).dot(d) <= 0) continue;
        const e = inside.get(h.object) ?? { ways: 0, near: Infinity };
        inside.set(h.object, { ways: e.ways + 1, near: Math.min(e.near, h.distance) });
      }
    }
    for (const [o, { ways, near }] of inside) {
      if (ways < 5 || near <= out.deep) continue;
      out.deep = near;
      out.where = `${bone} in ${o.name || o.parent.name} (${o.material.color?.getHexString()}) at ${at.toArray().map((v) => v.toFixed(2))}`;
    }
  }
  return out;
}

describe.each(Object.entries(TRUCKS))('the girls\' legs in the %s', (id, { name, feet, floor }) => {
  it('has a mark for each foot in every seat, the driver\'s on the clutch and the accelerator', () => {
    const { model } = built[id];
    for (const anchor of Object.keys(feet)) expect(footMarksFor(model.getObjectByName(anchor)), `${name} ${anchor}`).toBeTruthy();
    for (const [side, pedal] of [['L', 'pedalClutch'], ['R', 'pedalAccel']]) expect(model.getObjectByName(footMarkName('riderAnchor', side)).parent.parent.name).toBe(pedal);
  });

  for (const seat of ['driver', ...Object.keys(feet)]) {
    it(`sits both girls in ${seat} with their feet down and their shins clear of everything`, async () => {
      for (const { id: girl, rig } of girls) {
        const stand = await sit(rig, built[id].model, seat);
        const { low, deep, where } = legs(rig, built[id]);
        stand();
        expect(low, `${girl}: through the floor`).toBeGreaterThan(floor - THROUGH);
        expect(low, `${girl}: off the floor`).toBeLessThan(floor + 0.03);
        expect(deep, `${girl}: ${where}`).toBeLessThan(THROUGH);
      }
    }, 120000);
  }
});
