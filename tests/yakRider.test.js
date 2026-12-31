import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { sit } from './helpers/beltWorn.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { quickRays } from './helpers/rays.js';
import { bodyMesh } from '../src/npc/outfit.ts';
import { footMarksFor } from '../src/npc/carFeet.ts';
import { YAK_FEET, YAK_FLOOR } from '../src/vehicle/yakBody.ts';

// The girls' legs in the Yak (#2344), sat in each of its three seats as the game sits them: their feet on its floor, and nothing from the knee down inside anything of
// it (the pedals, the dash, the seat's boxes). The sitting clip alone hung their shins through the floor.

const THROUGH = 0.013; // metres a point may be in something: her mesh's rounding, and a soft boot leaning away from her
const WAYS = [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]].map((d) => new THREE.Vector3(...d));

let model;
let root;
let girls;
let meshes;

beforeAll(async () => {
  model = (await buildAllModels(['yak'])).find((m) => m.id === 'yak').model;
  quickRays(model);
  model.updateMatrixWorld(true);
  root = model.getObjectByName('riderAnchor').parent;
  meshes = [];
  model.traverse((o) => o.isMesh && o.visible && meshes.push(o));
  for (const o of meshes) for (const m of [o.material].flat()) m.side = THREE.DoubleSide; // so a ray from inside one meets its skin
  girls = await buildAllGirls();
}, 120000);

/** Her shins and feet: how low they come, and the deepest any point of them is inside one of its meshes, with where. */
function legs(rig) {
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

/** How many points of her shins stand out through her wellies, looked at from the middle of each shin outwards. */
function throughHerWellies(rig) {
  const body = bodyMesh(rig);
  body.updateMatrixWorld(true);
  const names = body.skeleton.bones.map((b) => b.name);
  const { skinIndex, position } = body.geometry.attributes;
  const [ray, p] = [new THREE.Raycaster(), new THREE.Vector3()];
  let out = 0;
  for (const side of ['Left', 'Right']) {
    const boot = rig.root.getObjectByName(`${side.toLowerCase()}Welly`);
    expect(boot, `${side} welly`).toBeTruthy();
    const knee = rig.bones[`${side}Leg`].getWorldPosition(new THREE.Vector3());
    const shin = rig.bones[`${side}Foot`].getWorldPosition(new THREE.Vector3()).sub(knee);
    for (let i = 0; i < position.count; i++) {
      if (!names[skinIndex.getX(i)].match(`^${side}(Leg|Foot)$`)) continue;
      body.getVertexPosition(i, p).applyMatrix4(body.matrixWorld);
      const t = p.clone().sub(knee).dot(shin) / shin.lengthSq();
      if (t < 0.35 || t > 0.95) continue;
      const middle = knee.clone().addScaledVector(shin, t);
      const far = p.distanceTo(middle);
      ray.set(middle, p.clone().sub(middle).normalize());
      const hits = ray.intersectObject(boot, false);
      if (hits.length && hits[hits.length - 1].distance < far) out++;
    }
  }
  return out;
}

describe('the girls\' legs in the Yak (#2344)', () => {
  it('has a mark for each foot in every seat', () => {
    for (const anchor of Object.keys(YAK_FEET)) expect(footMarksFor(model.getObjectByName(anchor)), anchor).toBeTruthy();
  });

  for (const seat of ['driver', 'seatMid', 'seatLeft']) {
    it(`sits both girls in ${seat} with their feet down and their shins clear of everything`, async () => {
      for (const { id, rig } of girls) {
        const stand = await sit(rig, model, seat);
        const { low, deep, where } = legs(rig);
        const bare = throughHerWellies(rig);
        stand();
        expect(bare, `${id}: her shins through her wellies`).toBe(0);
        expect(low, `${id}: through the floor`).toBeGreaterThan(YAK_FLOOR - THROUGH);
        expect(low, `${id}: off the floor`).toBeLessThan(YAK_FLOOR + 0.03);
        expect(deep, `${id}: ${where}`).toBeLessThan(THROUGH);
      }
    }, 120000);
  }
});
