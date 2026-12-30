import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { oneGirl, dress } from './helpers/clothesThrough.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { legPieces, legPoints, sitPose, solids } from './helpers/sitSpots.js';
import { DEFAULT_COMPANION_PARAMS as P } from '../src/npc/companionParams.ts';
import { footMarksFor, placeFeet } from '../src/npc/carFeet.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { T185_LAYOUT } from '../src/vehicle/t185Model.ts';
import { T185_BARS_AT, T185_PEGS, T185_STOOD, T185_WHEELS } from '../src/vehicle/t185Body.ts';

// Each girl riding the old three-wheeler (#2341): her hips on its seat, her boots on its pegs, and her legs clear of the engine, the pull start, the exhaust and
// the bars whichever way they are turned, as tests/ploverRider.test.js has them on the old bike.

const UNDER_HER = /^(seat|tank|stripe|badge|bodyRoot)$/; // every driver sits too low in her seat (#2360): the cover, its piping, and the tank against her thighs
const lock = (EXTRA_SPECS.find((s) => s.id === 't185').vehicle.maxSteerDeg * Math.PI) / 180;

describe.each(['amy', 'jess'])('%s riding the old three-wheeler', (id) => {
  let model;
  let rig;
  let pieces;
  const inBody = (p) => model.getObjectByName('bodyRoot').worldToLocal(p.clone());
  const stand = (turn, lift) => {
    const y = T185_WHEELS.radius + lift;
    for (const w of T185_LAYOUT.wheels) {
      const o = model.getObjectByName(w.name);
      o.position.set(w.x, y, w.z);
      if (!w.front) continue;
      o.rotation.y = model.getObjectByName('handlebars').rotation.y = turn;
      o.position.x += (w.z - T185_BARS_AT[2]) * Math.sin(turn);
      o.position.z += (w.z - T185_BARS_AT[2]) * (Math.cos(turn) - 1);
    }
    poseSuspension(model, [y, y, y]);
  };

  beforeAll(async () => {
    [{ model }] = await buildAllModels(['t185']);
    stand(0, T185_STOOD);
    const girl = await oneGirl(id);
    rig = girl.rig;
    const hips = rig.measureHips('SitIdle', 0);
    await dress(rig, girl.base, 'polo');
    const seat = model.getObjectByName('riderAnchor');
    seat.add(rig.root);
    rig.root.position.set(-hips.x, -hips.y + P.driveSeatRaise - seat.userData.perch.drop, -hips.z + P.driveSeatForward);
    sitPose(rig, P.legSpread, () => placeFeet(rig, footMarksFor(seat)));
    pieces = legPieces(rig);
  }, 60000);

  it('has the sole of each boot on the rubber of its peg', () => {
    const top = T185_PEGS.y + 0.0165; // its blocks' tops
    for (const side of [1, -1]) {
      const near = legPoints(pieces).map(({ p }) => inBody(p)).filter((p) => p.x * side > 0 && Math.abs(p.z - T185_PEGS.z) < 0.03 && p.y < top + 0.1);
      expect(near.length, `${side} over its peg`).toBeGreaterThan(3);
      const ball = near.filter((p) => p.y < top + 0.03);
      const [lo, hi] = [Math.min(...ball.map((p) => p.x)), Math.max(...ball.map((p) => p.x))];
      expect(Math.abs((lo + hi) / 2 - side * T185_PEGS.x), `${side} along its peg`).toBeLessThan(0.03);
      const sole = Math.min(...near.map((p) => p.y)) - top;
      expect(sole, `${side} above its rubber`).toBeLessThan(0.015);
      expect(sole, `${side} above its rubber`).toBeGreaterThan(-0.010); // (a rubber sole gives to it)
    }
  });

  it('has her hips on the seat, neither over it nor through it', () => {
    model.updateMatrixWorld(true);
    const anchor = model.getObjectByName('riderAnchor');
    const [hit] = new THREE.Raycaster(anchor.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.5, 0)), new THREE.Vector3(0, -1, 0)).intersectObject(model.getObjectByName('seat'), false);
    const drop = anchor.getWorldPosition(new THREE.Vector3()).y - hit.point.y - anchor.userData.perch.drop;
    expect(drop).toBeGreaterThan(0.02); // as the old bike's saddle and the anchor are
    expect(drop).toBeLessThan(0.08);
  });

  it('has her knees, shins and boots clear of it, the bars straight or hard over, its springs hanging or right down', () => {
    const mine = new Set();
    rig.root.traverse((o) => mine.add(o));
    const into = new Map();
    for (const [turn, lift] of [[0, 0], [-1, T185_STOOD], [-0.5, T185_STOOD], [0, T185_STOOD], [0.5, T185_STOOD], [1, T185_STOOD], [-1, 0.14], [1, 0.14]]) {
      stand(turn * lock, lift);
      const trike = solids(model, mine);
      for (const { p, part, bone } of legPoints(pieces)) {
        const [a, b] = [trike.depth(p), trike.through(p, bone)];
        const { depth, what } = a.depth >= b.depth ? a : b;
        if (part === 'thigh' && UNDER_HER.test(what)) continue;
        if (depth > 0.012) into.set(`${part} in ${what} at ${turn}, up ${lift}`, Math.max(depth, into.get(`${part} in ${what} at ${turn}, up ${lift}`) ?? 0));
      }
    }
    stand(0, T185_STOOD);
    expect([...into]).toEqual([]);
  }, 60000);
});
