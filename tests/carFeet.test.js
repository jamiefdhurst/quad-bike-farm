import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { cars, sit, SEATS, CARS } from './helpers/beltWorn.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { quickRays } from './helpers/rays.js';
import { bodyMesh } from '../src/npc/outfit.ts';
import { footMarkName, CAR_FLOOR_TOP, REAR_KNEES_OUT } from '../src/vehicle/footMarks.ts';
import { footMarksFor } from '../src/npc/carFeet.ts';
import { hayRideMethods } from '../src/npc/companionHayRide.ts';
import { CARS as GAME_CARS } from '../src/vehicle/carModel.ts';
import { buildAllModels } from './helpers/vehicleModels.js';

// The girls' feet in the cars (#610): each girl sat in the driver's and the passenger's seat of every car as the game sits her
// (beltWorn.js `sit`: the sitting clip, the bench's pose and her feet put on the car's foot marks, carFeet.js), and every point of each
// foot looked at from straight above it. The first thing of the car's under it that faces up is what she stands on there (the floor, a mat
// or a pedal's pad): no point of her foot may be through it, the lowest point of each foot must be on it, not standing off, and it must be
// the cabin's floor or higher, never something under the car. At the wheel the balls of her feet are on the clutch and the accelerator.
// Her sitting clip alone puts her feet 19 to 27 cm through every car's floor.

const THROUGH = 0.012; // metres a point of her foot may be under what it stands on: her mesh's rounding where the sole rolls onto its edge
const OFF = 0.03; // metres the lowest point of a foot may stand off it
const LOOK = 0.1; // metres above each point the look down starts: under the front seat's cushion, where the back seats' toes go
const UPWARD = 0.6; // what she stands on faces up at least this much: not a seat's front or a cushion's rounded edge
const FOOT = /^(Left|Right)(Foot|ToeBase|Toe_End)$/;
const FRONT = ['driver', 'left', 'rearLeft', 'rearRight']; // every seat, the back ones too (#1608)

let models;
let girls;
const down = new THREE.Vector3(0, -1, 0);
const caster = new THREE.Raycaster();
const normal = new THREE.Vector3();

/** The car's meshes, without her. */
function carMeshes(model, rig) {
  const hers = new Set();
  rig.root.traverse((o) => hers.add(o));
  const out = [];
  model.traverse((o) => o.isMesh && o.visible && !o.isSkinnedMesh && !hers.has(o) && out.push(o));
  return out;
}

/** The points of each foot, in the world: { Left: [...], Right: [...] }, her skin's vertices that follow the foot's bones most. */
function footPoints(rig) {
  const body = bodyMesh(rig);
  body.updateMatrixWorld(true);
  const names = body.skeleton.bones.map((b) => b.name);
  const { skinIndex, skinWeight, position } = body.geometry.attributes;
  const out = { Left: [], Right: [] };
  for (let i = 0; i < position.count; i++) {
    const m = skinWeight.getX(i) >= 0.5 && FOOT.exec(names[skinIndex.getX(i)]);
    if (m) out[m[1]].push(body.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(body.matrixWorld));
  }
  return out;
}

/** What she stands on under `p` (world): the height (in `frame`, the car's root) of the first of the car's surfaces below LOOK over it, or null. */
function under(p, meshes, frame) {
  caster.set(p.clone().addScaledVector(down, -LOOK), down);
  caster.far = LOOK + 0.1; // no further: a foot right through the floor finds nothing under it, rather than something under the car
  const hit = caster.intersectObjects(meshes, false).find((h) => normal.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > UPWARD);
  return hit ? frame.worldToLocal(hit.point.clone()).y : null;
}

/** For each foot: the lowest thing it stands on, the most any point of it is through that, and how far its lowest point stands off it. */
function measureFeet(rig, model, seat) {
  const frame = model.getObjectByName(SEATS[seat]).parent;
  const meshes = carMeshes(model, rig);
  const out = {};
  for (const [side, points] of Object.entries(footPoints(rig))) {
    let through = 0;
    let lowest = null;
    let floorest = Infinity;
    for (const p of points) {
      const y = frame.worldToLocal(p.clone()).y;
      const floor = under(p, meshes, frame);
      if (floor === null) continue;
      through = Math.max(through, floor - y);
      floorest = Math.min(floorest, floor);
      if (!lowest || y < lowest.y) lowest = { y, floor };
    }
    out[side] = { floor: floorest, through, off: lowest ? lowest.y - lowest.floor : Infinity, points: points.length };
  }
  return out;
}

describe('the girls\' feet in the cars (#610)', () => {
  beforeAll(async () => {
    models = await cars();
    for (const m of models) quickRays(m.model);
    girls = await buildAllGirls();
  }, 120000);

  it('builds every car and both girls', () => {
    expect([...CARS].sort()).toEqual(Object.keys(GAME_CARS).sort()); // a new car in the game's table is checked here too
    expect(models.map((m) => m.id).sort()).toEqual([...CARS].sort());
    expect(girls.map((g) => g.id).sort()).toEqual(['amy', 'jess']);
  });

  it('gives every seat of every car a mark for each foot', () => {
    for (const m of models) {
      for (const seat of FRONT) {
        for (const side of ['L', 'R']) expect(m.model.getObjectByName(footMarkName(SEATS[seat], side)), `${m.id} ${seat} ${side}`).toBeTruthy();
      }
    }
  });

  for (const car of CARS) {
    it(`sits both girls in every seat of the ${car} with their feet on its floor, none of either foot through it`, async () => {
      const { model } = models.find((m) => m.id === car);
      for (const seat of FRONT) {
        for (const { id, rig } of girls) {
          const stand = await sit(rig, model, seat);
          const feet = measureFeet(rig, model, seat);
          stand();
          for (const [side, f] of Object.entries(feet)) {
            const where = `${id}'s ${side.toLowerCase()} foot in the ${car}'s ${seat} seat`;
            expect(f.points, where).toBeGreaterThan(50);
            expect(f.floor, `${where}: on the car's floor, not something under it`).toBeGreaterThan(CAR_FLOOR_TOP - 0.005);
            expect(f.through, `${where}: through what it stands on`).toBeLessThanOrEqual(THROUGH);
            expect(f.off, `${where}: standing off it`).toBeLessThanOrEqual(OFF);
          }
        }
      }
    }, 120000);
  }

  for (const car of CARS) {
    it(`keeps both girls' legs in the back of the ${car} out of the seats in front (#2313)`, async () => {
      const { model } = models.find((m) => m.id === car);
      const backs = [];
      for (const n of ['seatBack_driver', 'seatBack_left']) model.getObjectByName(n).traverse((o) => o.isMesh && backs.push(o));
      expect(backs.length).toBeGreaterThan(1);
      const sides = backs.map((o) => o.material.side);
      const look = new THREE.Raycaster();
      const n = new THREE.Vector3();
      const ways = [[0, 1, 0], [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]].map((d) => new THREE.Vector3(...d));
      for (const o of backs) o.material.side = THREE.DoubleSide; // so a ray from inside one meets its skin
      try {
        for (const seat of ['rearLeft', 'rearRight']) {
          for (const { id, rig } of girls) {
            const stand = await sit(rig, model, seat);
            const body = bodyMesh(rig);
            body.updateMatrixWorld(true);
            const names = body.skeleton.bones.map((b) => b.name);
            const { skinIndex, position } = body.geometry.attributes;
            let deepest = 0;
            const p = new THREE.Vector3();
            for (let i = 0; i < position.count; i++) {
              if (!/^(Left|Right)(UpLeg|Leg|Foot|ToeBase)$/.test(names[skinIndex.getX(i)])) continue;
              body.getVertexPosition(i, p).applyMatrix4(body.matrixWorld);
              let from = 0;
              let out = Infinity;
              for (const d of ways) {
                look.set(p, d);
                const hit = look.intersectObjects(backs, false)[0];
                if (!hit || n.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).dot(d) <= 0) continue;
                from++;
                out = Math.min(out, hit.distance);
              }
              if (from >= 4) deepest = Math.max(deepest, out); // its inside seen nearly every way she looks: she is in it
            }
            stand();
            expect(deepest, `${id}'s legs in the ${car}'s ${seat} seat: this far into the seat in front`).toBeLessThan(0.005);
          }
        }
      } finally {
        backs.forEach((o, i) => { o.material.side = sides[i]; });
      }
    }, 120000);
  }

  it('puts the balls of the driver\'s feet on the clutch and the accelerator', async () => {
    const v = new THREE.Vector3();
    for (const { id: car, model } of models) {
      for (const { id, rig } of girls) {
        const stand = await sit(rig, model, 'driver');
        for (const [side, name, pedal] of [['L', 'Left', 'pedalClutch'], ['R', 'Right', 'pedalAccel']]) {
          const mark = model.getObjectByName(footMarkName('riderAnchor', side));
          expect(mark.parent.parent.name, `${car}: the ${side} mark is on the ${pedal}`).toBe(pedal);
          const ball = rig.bones[`${name}ToeBase`] ?? rig.model.getObjectByName(`${name}ToeBase`);
          const gap = ball.getWorldPosition(v).distanceTo(mark.getWorldPosition(new THREE.Vector3()));
          expect(gap, `${id}'s ${name.toLowerCase()} ball on the ${car}'s ${pedal}`).toBeLessThan(0.04);
        }
        stand();
      }
    }
  }, 120000);
});

// The poser the game runs on her each frame (companionHayRide.js poseCarFeet): which seat she is in, and how far her feet are on its marks.
describe('which seat\'s marks a girl\'s feet go to (#610)', () => {
  const her = (root, extra = {}) => Object.assign(Object.create(hayRideMethods), { root, moving: null, moveFrame: null, hayPivot: null }, extra);
  let finch;
  let quad;
  let red;
  let blue;
  beforeAll(async () => {
    const all = await buildAllModels();
    finch = all.find((m) => m.id === 'finch').model;
    red = all.find((m) => m.id === 'farm300').model;
    blue = all.find((m) => m.id === 'bruin').model;
    quad = all.find((m) => m.id !== 'farm300' && !['bruin', 'hornet', 'rb300', 'adder', 'asp', 'tz65', 't185', 'plover'].includes(m.id) && !Object.keys(GAME_CARS).includes(m.id) && m.model.getObjectByName('riderAnchor') && !m.model.getObjectByName('pedalAccel')).model;
  }, 120000);

  it('at the wheel, driving (sat on the riderAnchor itself): the clutch and the accelerator', () => {
    const root = new THREE.Object3D();
    finch.getObjectByName('riderAnchor').add(root);
    const marks = footMarksFor(her(root).seatAnchorNow());
    root.removeFromParent();
    expect(marks.L.parent.parent.name).toBe('pedalClutch');
    expect(marks.R.parent.parent.name).toBe('pedalAccel');
  });

  it('in the passenger seat (sat on her pivot under seatLeft): the floor in front of it', () => {
    const root = new THREE.Object3D();
    const hayPivot = new THREE.Object3D();
    finch.getObjectByName('seatLeft').add(hayPivot);
    hayPivot.add(root);
    const marks = footMarksFor(her(root, { hayPivot }).seatAnchorNow());
    hayPivot.removeFromParent();
    expect(marks.L.name).toBe(footMarkName('seatLeft', 'L'));
  });

  it('in a back seat: the floor behind the front seat, her knees a little wider apart (#1608)', () => {
    const root = new THREE.Object3D();
    const hayPivot = new THREE.Object3D();
    finch.getObjectByName('seatRearLeft').add(hayPivot);
    hayPivot.add(root);
    const marks = footMarksFor(her(root, { hayPivot }).seatAnchorNow());
    hayPivot.removeFromParent();
    expect(marks.L.name).toBe(footMarkName('seatRearLeft', 'L'));
    expect(marks.kneesOut).toBe(REAR_KNEES_OUT);
  });

  it('getting in or out, the move\'s seat, her feet on it only once she is past half sat', () => {
    const seat = finch.getObjectByName('seatLeft');
    const at = (sit) => her(new THREE.Object3D(), { moving: { seat }, moveFrame: { sit } });
    expect(at(0.3).seatAnchorNow()).toBe(seat);
    expect(at(0.5).carFeetWeight()).toBe(0);
    expect(at(0.75).carFeetWeight()).toBeGreaterThan(0);
    expect(at(0.75).carFeetWeight()).toBeLessThan(1);
    expect(at(1).carFeetWeight()).toBe(1);
    expect(her(new THREE.Object3D()).carFeetWeight()).toBe(1);
  });

  it('driving the Farm 300: on its pegs (#2331)', () => {
    const marks = footMarksFor(red.getObjectByName('riderAnchor'));
    expect(marks.L.name).toBe(footMarkName('riderAnchor', 'L'));
    expect(marks.R.name).toBe(footMarkName('riderAnchor', 'R'));
  });

  it('driving the Bruin: on the blocks in its footwells (#2332)', () => {
    const marks = footMarksFor(blue.getObjectByName('riderAnchor'));
    expect(marks.L.name).toBe(footMarkName('riderAnchor', 'L'));
    expect(marks.R.name).toBe(footMarkName('riderAnchor', 'R'));
  });

  it('on a quad without them or stood about: no marks, so her legs are left as they were', () => {
    expect(footMarksFor(quad.getObjectByName('riderAnchor'))).toBeNull();
    expect(footMarksFor(her(new THREE.Object3D()).seatAnchorNow())).toBeNull();
  });
});
