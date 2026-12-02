import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels, triangles } from './helpers/vehicleModels.js';
import { coplanarOverlaps } from './helpers/coplanar.js';
import { budgetFor } from '../src/vehicle/detail/budgets.js';
import { hasLiftSeat } from '../src/vehicle/bonnet.js';
import { poseSeat } from '../src/vehicle/underSeat.js';

// A quad's seat coming off, and what is under it (#922), on every four-wheeled quad.

let quads;
beforeAll(async () => {
  quads = (await buildAllModels()).filter((v) => hasLiftSeat(v.spec));
});

const boxOf = (o) => {
  o.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(o, true); // from the vertices: a turned box's corners reach past the seat
};

describe('what is under a quad\'s seat (#922)', () => {
  it('readies every four-wheeled quad\'s seat, with the catch lever showing from the start and nothing under it built yet', () => {
    expect(quads.map((v) => v.id).sort()).toEqual(['adder', 'asp', 'bruin', 'farm300', 'hornet', 'rb300', 'ursa']);
    for (const { id, model } of quads) {
      expect(model.userData.seatLift, id).toBeTruthy();
      expect(model.getObjectByName('seatCatch'), id).toBeTruthy();
      expect(model.getObjectByName('underSeat'), id).toBeUndefined(); // built the first time it lifts
      expect(model.getObjectByName('seatUnderside').visible, id).toBe(false);
    }
  });

  it('sets the seat down upside down on the ground beside the quad, and clips it back where it was', () => {
    for (const { id, model, layout } of quads) {
      const before = new THREE.Box3(); // the wheels: the quad's widest part and what stands on the ground (not the headlamps' beams)
      for (const w of layout.wheels) before.union(boxOf(model.getObjectByName(w.name)));
      const seat = model.getObjectByName('seat');
      const sat = boxOf(seat);
      poseSeat(model, 1);
      const lying = boxOf(seat);
      expect(lying.min.y, `${id} on the ground`).toBeCloseTo(before.min.y, 1);
      expect(lying.min.y, `${id} not in it`).toBeGreaterThanOrEqual(before.min.y - 0.001);
      expect(lying.min.x, `${id} beside it`).toBeGreaterThan(before.max.x);
      expect(lying.max.y - lying.min.y, `${id} lying flat`).toBeLessThan(sat.max.y - sat.min.y + 0.08);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(seat.getWorldQuaternion(new THREE.Quaternion()));
      expect(up.y, `${id} upside down`).toBeLessThan(-0.9);
      expect(model.getObjectByName('seatUnderside').visible, id).toBe(true);
      poseSeat(model, 0);
      expect(seat.position.length(), id).toBe(0);
      expect(seat.quaternion.equals(new THREE.Quaternion()), id).toBe(true);
      expect(model.getObjectByName('underSeat').visible, id).toBe(false);
    }
  });

  it('swings the back of the seat up about its tongues first, and pulls the catch while it does', () => {
    const { model } = quads.find((v) => v.id === 'farm300');
    const seat = model.getObjectByName('seat');
    const front = boxOf(seat).max.z;
    poseSeat(model, 0.15);
    expect(seat.quaternion.x).toBeGreaterThan(0); // its back up
    expect(boxOf(seat).max.z).toBeLessThan(front + 0.05); // the front stays where it hooks in
    expect(model.getObjectByName('seatCatchArm').rotation.x).toBeLessThan(-0.3);
    poseSeat(model, 0);
    expect(model.getObjectByName('seatCatchArm').rotation.x).toBeCloseTo(0);
  });

  it('has the Looks like list under each: the tank\'s back, the air box and its lid, the engine top, the battery with its strap and boots, the tool pouch on the utility quads', () => {
    for (const { id, model, spec } of quads) {
      poseSeat(model, 1);
      for (const name of ['seatTankBack', 'seatAirBox', 'seatAirBoxLid', 'seatEngineTop', 'seatBattery', 'seatStrap', 'seatBootRed', 'seatBootBlack', 'seatTongue']) {
        expect(model.getObjectByName(name), `${id} ${name}`).toBeTruthy();
      }
      const utility = !['hornet', 'racer', 'junior'].includes(spec.style);
      expect(!!model.getObjectByName('seatToolPouch'), `${id} pouch`).toBe(utility);
      // Everything under it stands about as high as the seat did.
      const under = boxOf(model.getObjectByName('underSeat'));
      const seatOn = model.userData.seatLift.box;
      expect(under.max.y, id).toBeLessThan(seatOn.max.y + 0.07); // about the seat's height (the race seat is thin)
      poseSeat(model, 0);
    }
  });

  it('keeps each quad within its triangle budget with its seat off', () => {
    for (const { id, model, spec } of quads) {
      poseSeat(model, 1);
      expect(triangles(model), id).toBeLessThanOrEqual(budgetFor(spec));
      poseSeat(model, 0);
    }
  });

  it('has no two faces fighting under the seat or on its underside', () => {
    for (const { id, model } of quads) {
      poseSeat(model, 1);
      const fights = coplanarOverlaps(model.getObjectByName('underSeat'), { gap: 0.003, minArea: 2e-5, textured: true });
      if (fights.length) console.log(id, JSON.stringify(fights.slice(0, 6)));
      expect(fights, id).toEqual([]);
      const under = coplanarOverlaps(model.getObjectByName('seatUnderside'), { gap: 0.003, minArea: 2e-5, textured: true });
      if (under.length) console.log(id, JSON.stringify(under));
      expect(under, id).toEqual([]);
      poseSeat(model, 0);
    }
  });
});
