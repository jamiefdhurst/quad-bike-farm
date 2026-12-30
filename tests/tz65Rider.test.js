import { describe, it, expect, beforeAll } from 'vitest';
import { oneGirl, dress } from './helpers/clothesThrough.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { legPieces, legPoints, sitPose, solids } from './helpers/sitSpots.js';
import { DEFAULT_COMPANION_PARAMS as P } from '../src/npc/companionParams.ts';
import { footMarksFor, placeFeet } from '../src/npc/carFeet.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { TZ_BARS_AT, TZ_PEGS, TZ_WHEELS } from '../src/vehicle/tz65Body.ts';

// Each girl riding the mini moto (#2338): her boots on its pegs, and her legs clear of it whichever way the bars are turned. Sat as companion.ts
// (seatOffset) sits a driver, and her feet put on the marks as it does each frame, so what holds here holds riding along: her pose hangs from the
// frame, and the bars and the front wheel are all that move against her.

// What her thighs are sunk in where she sits, as every driver sits too low in her seat (#2360): the seat, and the tank and boards against its sides.
const UNDER_HER = /^(seat|seatGrip|tank|sideBoard|innerPlastics|airbox|bodyRoot)$/;
const lock = (EXTRA_SPECS.find((s) => s.id === 'tz65').vehicle.maxSteerDeg * Math.PI) / 180;

describe.each(['amy', 'jess'])('%s riding the mini moto', (id) => {
  let model;
  let rig;
  let pieces;

  beforeAll(async () => {
    [{ model }] = await buildAllModels(['tz65']);
    for (const [name, z] of [['wheel_fl', TZ_WHEELS.frontZ], ['wheel_rl', TZ_WHEELS.rearZ]]) model.getObjectByName(name).position.set(0, TZ_WHEELS.radius, z); // where the game stands them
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

  it('has the sole of each boot on the teeth of its peg', () => {
    const teeth = TZ_PEGS.y + TZ_PEGS.teeth;
    for (const side of [1, -1]) {
      const over = legPoints(pieces).map(({ p }) => model.getObjectByName('bodyRoot').worldToLocal(p.clone())).filter((p) => Math.abs(p.x - side * TZ_PEGS.x) < 0.037 && Math.abs(p.z - TZ_PEGS.z) < 0.020 && p.y < teeth + 0.1);
      expect(over.length, `${side} over its peg`).toBeGreaterThan(3);
      // The ball of her boot is over the peg's middle, along it and across it.
      const ball = legPoints(pieces).map(({ p }) => model.getObjectByName('bodyRoot').worldToLocal(p.clone())).filter((p) => p.x * side > 0 && p.y < teeth + 0.03 && Math.abs(p.z - TZ_PEGS.z) < 0.03);
      const [lo, hi] = [Math.min(...ball.map((p) => p.x)), Math.max(...ball.map((p) => p.x))];
      expect(Math.abs((lo + hi) / 2 - side * TZ_PEGS.x), `${side} along its peg`).toBeLessThan(0.02);
      const sole = Math.min(...over.map((p) => p.y)) - teeth;
      expect(sole, `${side} above its teeth`).toBeLessThan(0.015);
      expect(sole, `${side} above its teeth`).toBeGreaterThan(-0.008); // (a rubber sole gives to the teeth)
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
      const ahead = at.z - TZ_BARS_AT[2]; // swung round the bars' axis, as quad.ts does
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
