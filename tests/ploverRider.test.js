import { describe, it, expect, beforeAll } from 'vitest';
import { oneGirl, dress } from './helpers/clothesThrough.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { legPieces, legPoints, sitPose, solids } from './helpers/sitSpots.js';
import { DEFAULT_COMPANION_PARAMS as P } from '../src/npc/companionParams.ts';
import { footMarksFor, placeFeet } from '../src/npc/carFeet.ts';
import { PLOVER_SPEC } from '../src/vehicle/quadSpecs.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { PLOVER_BARS_AT, PLOVER_PEGS, PLOVER_WHEELS } from '../src/vehicle/ploverBody.ts';

// Each girl riding the old bike (#2340): her boots on its pegs, and her legs clear of it whichever way the bars are turned. Sat as companion.ts
// (seatOffset) sits a driver, and her feet put on the marks as it does each frame, so what holds here holds riding along: her pose hangs from the
// frame, and the bars and the front wheel are all that move against her.

// What her thighs are sunk in where she sits, as every driver sits too low in her seat (#2360): the saddle and its pan, and the tank against its sides.
const UNDER_HER = /^(seat|tank|tankPanel|badge|bodyRoot)$/;
const lock = (PLOVER_SPEC.vehicle.maxSteerDeg * Math.PI) / 180;

describe.each(['amy', 'jess'])('%s riding the old bike', (id) => {
  let model;
  let rig;
  let pieces;

  beforeAll(async () => {
    [{ model }] = await buildAllModels(['plover']);
    for (const [name, z] of [['wheel_fl', PLOVER_WHEELS.frontZ], ['wheel_rl', PLOVER_WHEELS.rearZ]]) model.getObjectByName(name).position.set(0, PLOVER_WHEELS.radius, z); // where the game stands them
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
    const top = PLOVER_PEGS.y + PLOVER_PEGS.r;
    for (const side of [1, -1]) {
      const over = legPoints(pieces).map(({ p }) => model.getObjectByName('bodyRoot').worldToLocal(p.clone())).filter((p) => Math.abs(p.x - side * PLOVER_PEGS.x) < 0.037 && Math.abs(p.z - PLOVER_PEGS.z) < 0.020 && p.y < top + 0.1);
      expect(over.length, `${side} over its peg`).toBeGreaterThan(3);
      // The ball of her boot is over the peg's middle, along it and across it.
      const ball = legPoints(pieces).map(({ p }) => model.getObjectByName('bodyRoot').worldToLocal(p.clone())).filter((p) => p.x * side > 0 && p.y < top + 0.03 && Math.abs(p.z - PLOVER_PEGS.z) < 0.03);
      const [lo, hi] = [Math.min(...ball.map((p) => p.x)), Math.max(...ball.map((p) => p.x))];
      expect(Math.abs((lo + hi) / 2 - side * PLOVER_PEGS.x), `${side} along its peg`).toBeLessThan(0.02);
      const sole = Math.min(...over.map((p) => p.y)) - top;
      expect(sole, `${side} above its rubber`).toBeLessThan(0.015);
      expect(sole, `${side} above its rubber`).toBeGreaterThan(-0.008); // (a rubber sole gives to it)
    }
  });

  it('has her knees, shins and boots clear of it, the bars straight or hard over, its springs hanging or right down', () => {
    const mine = new Set();
    rig.root.traverse((o) => mine.add(o));
    const [bars, wheel] = ['handlebars', 'wheel_fl'].map((n) => model.getObjectByName(n));
    const hang = wheel.position.clone();
    const into = new Map();
    for (const [turn, lift] of [[-1, 0], [-0.5, 0.07], [0, 0], [0, 0.07], [0.5, 0.07], [1, 0], [-1, 0.07], [1, 0.07], [-1, 0.1], [1, 0.1]]) {
      const at = hang.clone().setY(hang.y + lift);
      bars.rotation.y = wheel.rotation.y = turn * lock;
      const ahead = at.z - PLOVER_BARS_AT[2]; // swung round the bars' axis, as quad.ts does
      wheel.position.set(at.x + ahead * Math.sin(turn * lock), at.y, at.z + ahead * (Math.cos(turn * lock) - 1));
      poseSuspension(model, [at.y, at.y]);
      const bike = solids(model, mine);
      for (const { p, part, bone } of legPoints(pieces)) {
        const [a, b] = [bike.depth(p), bike.through(p, bone)];
        const { depth, what } = a.depth >= b.depth ? a : b;
        if (part === 'thigh' && UNDER_HER.test(what)) continue;
        if (depth > 0.012) into.set(`${part} in ${what} at ${turn}, up ${lift}`, Math.max(depth, into.get(`${part} in ${what} at ${turn}, up ${lift}`) ?? 0));
      }
    }
    bars.rotation.y = wheel.rotation.y = 0;
    wheel.position.copy(hang);
    poseSuspension(model, [hang.y, hang.y]);
    expect([...into]).toEqual([]);
  }, 60000);
});
