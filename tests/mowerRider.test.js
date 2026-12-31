import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { oneGirl, dress } from './helpers/clothesThrough.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { legPieces, legPoints, sitPose, solids } from './helpers/sitSpots.js';
import { DEFAULT_COMPANION_PARAMS as P } from '../src/npc/companionParams.ts';
import { footMarksFor, placeFeet } from '../src/npc/carFeet.ts';
import { MOWER_FOOT, MOWER_STOOD } from '../src/vehicle/mowerBody.ts';

// Each girl driving the mower (#2342): her hips on its seat, her boots on its footboards and her legs clear of the tower and the levers, as
// tests/t185Rider.test.js has them on the old three-wheeler.

const UNDER_HER = /^seat$/; // every driver sits too low in her seat (#2360)

describe.each(['amy', 'jess'])('%s driving the mower', (id) => {
  let model;
  let rig;
  let pieces;
  const inBody = (p) => model.getObjectByName('bodyRoot').worldToLocal(p.clone());

  beforeAll(async () => {
    const [{ model: m, layout }] = await buildAllModels(['clipper']);
    model = m;
    for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, w.radius + MOWER_STOOD, w.z);
    const girl = await oneGirl(id);
    rig = girl.rig;
    const hips = rig.measureHips('SitIdle', 0);
    await dress(rig, girl.base, 'polo');
    const seat = model.getObjectByName('riderAnchor');
    seat.add(rig.root);
    rig.root.position.set(-hips.x, -hips.y + P.driveSeatRaise - seat.userData.perch.drop, -hips.z + P.driveSeatForward - P.mowerSeatBack);
    model.updateMatrixWorld(true);
    sitPose(rig, P.legSpread, () => placeFeet(rig, footMarksFor(seat)));
    pieces = legPieces(rig);
  }, 60000);

  it('has each boot on its footboard', () => {
    for (const side of [1, -1]) {
      const near = legPoints(pieces).filter(({ part }) => part !== 'thigh').map(({ p }) => inBody(p)).filter((p) => p.x * side > 0 && Math.abs(p.z - (MOWER_FOOT.z0 - 0.045)) < 0.04 && p.y < MOWER_FOOT.y + 0.12);
      expect(near.length, `${side} over its mat`).toBeGreaterThan(3);
      const [lo, hi] = [Math.min(...near.map((p) => p.x)), Math.max(...near.map((p) => p.x))];
      expect(Math.abs((lo + hi) / 2 - side * MOWER_FOOT.x), `${side} across its mat`).toBeLessThan(0.04);
      const sole = Math.min(...near.map((p) => p.y)) - (MOWER_FOOT.y + 0.0095); // the ribs' tops
      expect(sole, `${side} over the ribs`).toBeLessThan(0.02);
      expect(sole, `${side} over the ribs`).toBeGreaterThan(-0.012);
    }
  });

  it('has her hips on the seat, neither over it nor through it', () => {
    const anchor = model.getObjectByName('riderAnchor');
    const [hit] = new THREE.Raycaster(anchor.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.5, 0)), new THREE.Vector3(0, -1, 0)).intersectObject(model.getObjectByName('seat'), true);
    const drop = anchor.getWorldPosition(new THREE.Vector3()).y - hit.point.y - anchor.userData.perch.drop;
    expect(drop).toBeGreaterThan(0.02); // as the old three-wheeler's seat and the anchor are
    expect(drop).toBeLessThan(0.08);
  });

  it('has her knees, shins and boots clear of the tower, the levers and the boards', () => {
    const mine = new Set();
    rig.root.traverse((o) => mine.add(o));
    const mower = solids(model, mine);
    const into = new Map();
    for (const { p, part, bone } of legPoints(pieces)) {
      const [a, b] = [mower.depth(p), mower.through(p, bone)];
      const { depth, what } = a.depth >= b.depth ? a : b;
      if (part === 'thigh' && (UNDER_HER.test(what) || inBody(p).z < -0.1)) continue; // (the seat's welt and its front lip are merged with the rest of the body)
      const at = inBody(p).toArray().map((v) => v.toFixed(2)).join();
      if (depth > 0.012 && depth > (into.get(`${part} in ${what}`)?.[0] ?? 0)) into.set(`${part} in ${what}`, [depth, at]);
    }
    expect([...into]).toEqual([]);
  }, 60000);
});
