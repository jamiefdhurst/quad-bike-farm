import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { oneGirl, dress } from './helpers/clothesThrough.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { legPieces, legPoints, sitPose, solids } from './helpers/sitSpots.js';
import { DEFAULT_COMPANION_PARAMS as P } from '../src/npc/companionParams.ts';
import { footMarksFor, placeFeet } from '../src/npc/carFeet.ts';
import { HARTLEY_FOOT, HARTLEY_STOOD } from '../src/vehicle/hartleyBody.ts';

// Each girl driving the tractor (#2343): her hips on its seat, her boots on its footplates and her legs clear of the levers, the pedals and the wheel, as
// tests/mowerRider.test.js has them on the mower.

const UNDER_HER = /^seat/; // every driver sits too low in her seat (#2360)

describe.each(['amy', 'jess'])('%s driving the tractor', (id) => {
  let model;
  let rig;
  let pieces;
  const inBody = (p) => model.getObjectByName('bodyRoot').worldToLocal(p.clone());

  beforeAll(async () => {
    const [{ model: m, layout }] = await buildAllModels(['hartley']);
    model = m;
    for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, w.radius + HARTLEY_STOOD, w.z);
    const girl = await oneGirl(id);
    rig = girl.rig;
    const hips = rig.measureHips('SitIdle', 0);
    await dress(rig, girl.base, 'polo');
    const seat = model.getObjectByName('riderAnchor');
    seat.add(rig.root);
    rig.root.position.set(-hips.x, -hips.y + P.driveSeatRaise - (seat.userData.perch?.drop ?? 0), -hips.z + P.driveSeatForward);
    model.updateMatrixWorld(true);
    sitPose(rig, P.legSpread, () => placeFeet(rig, footMarksFor(seat)));
    pieces = legPieces(rig);
  }, 60000);

  it('has each boot on its footplate', () => {
    const top = HARTLEY_FOOT.y + HARTLEY_STOOD;
    for (const side of [1, -1]) {
      const near = legPoints(pieces).filter(({ part }) => part !== 'thigh').map(({ p }) => inBody(p)).filter((p) => p.x * side > 0 && p.y < top + 0.12);
      expect(near.length, `${side} by its plate`).toBeGreaterThan(3);
      const sole = Math.min(...near.map((p) => p.y)) - top;
      expect(sole, `${side} over the plate`).toBeLessThan(0.02);
      expect(sole, `${side} over the plate`).toBeGreaterThan(-0.012);
      for (const p of near) {
        expect(p.x * side, 'on it').toBeGreaterThan(HARTLEY_FOOT.x0 - 0.02);
        expect(p.x * side, 'on it').toBeLessThan(HARTLEY_FOOT.x1);
      }
    }
  });

  it('has her hips on the seat, neither over it nor through it', () => {
    const anchor = model.getObjectByName('riderAnchor');
    const at = anchor.getWorldPosition(new THREE.Vector3());
    const [hit] = new THREE.Raycaster(at.clone().add(new THREE.Vector3(0, 0.12, 0)), new THREE.Vector3(0, -1, 0)).intersectObject(model.getObjectByName('seatCushion'), true);
    const drop = at.y - hit.point.y;
    expect(drop).toBeGreaterThan(-0.01);
    expect(drop).toBeLessThan(0.08);
  });

  it('has her knees, shins and boots clear of the levers, the pedals, the castings and the wheel', () => {
    const mine = new Set();
    rig.root.traverse((o) => mine.add(o));
    const tractor = solids(model, mine);
    const into = new Map();
    for (const { p, part, bone } of legPoints(pieces)) {
      const [a, b] = [tractor.depth(p), tractor.through(p, bone)];
      const { depth, what } = a.depth >= b.depth ? a : b;
      if (part === 'thigh' && UNDER_HER.test(what)) continue;
      const at = inBody(p).toArray().map((v) => v.toFixed(2)).join();
      if (depth > 0.012 && depth > (into.get(`${part} in ${what}`)?.[0] ?? 0)) into.set(`${part} in ${what}`, [depth, at]);
    }
    expect([...into]).toEqual([]);
  }, 60000);
});
