import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { RIDES, v, passengers, girlsAt, ride, skinOf } from './helpers/passenger.js';
import { corners, meshes } from './helpers/shapeOf.js';
import { cushionOf, onSeat } from './helpers/onSeat.js';
import { CHARACTERS } from '../src/npc/characters.ts';
import { AG_PILLION_HANGER, AG_PILLION_PEGS, AG_WHEELS } from '../src/vehicle/shepherdBody.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';

// How a girl sits on the back of the farm bike (after #2339). Her pegs were right under her hips, 67 cm down, so her knees were 121 to 139 degrees open and she
// looked stood up on it. They are up and ahead of her now, and nothing that moves near them touches them, their hangers or her.

const SPEC = EXTRA_SPECS.find((s) => s.id === 'shepherd');
const SITS = {
  ...Object.fromEntries(Object.entries(RIDES).map(([name, r]) => [name, { ride: r }])),
  'nobody in front': { alone: true }, 'behind you': { you: true }, 'side-saddle to her left': { side: 1 }, 'side-saddle to her right': { side: -1 },
};
let vehicles;
let model;
beforeAll(async () => {
  vehicles = await passengers();
  ({ model } = vehicles.shepherd);
}, 120000);

const place = (rig, bone) => rig.bones[bone].getWorldPosition(v());
/** How far open a knee is in degrees: 180 is a straight leg. */
const kneeOf = (rig, side) => {
  const [hip, knee, ankle] = ['UpLeg', 'Leg', 'Foot'].map((b) => place(rig, side + b));
  return THREE.MathUtils.radToDeg(hip.sub(knee).angleTo(ankle.sub(knee)));
};
const facesOf = (list) => list.flatMap((m) => { const c = corners(m); return Array.from({ length: c.length / 3 }, (_, i) => c.slice(i * 3, i * 3 + 3)); });
/** The least gap from the faces of `a` to those of `b`, measured from the middles and corners of the first, up to 6 cm. */
function apart(a, b) {
  const reach = new THREE.Box3().setFromPoints(a.flat()).expandByScalar(0.06);
  const near = b.filter((t) => reach.intersectsBox(new THREE.Box3().setFromPoints(t))).map((t) => new THREE.Triangle(...t));
  const seen = new Set();
  const on = v();
  let least = 0.06;
  for (const t of a) for (const p of [...t, t[0].clone().add(t[1]).add(t[2]).divideScalar(3)]) {
    const key = p.toArray().map((x) => Math.round(x * 250)).join();
    if (seen.has(key)) continue;
    seen.add(key);
    for (const f of near) least = Math.min(least, f.closestPointToPoint(p, on).distanceTo(p));
  }
  return least;
}
/** Everywhere the kickstart goes, from up to right down. */
function kicked() {
  const kick = model.getObjectByName('kickStart');
  const was = kick.rotation.x;
  const all = [];
  for (let k = 0; k <= 8; k++) {
    kick.rotation.x = was + (kick.userData.sweep * k) / 8;
    kick.updateMatrixWorld(true);
    all.push(...facesOf(meshes(kick)));
  }
  kick.rotation.x = was;
  kick.updateMatrixWorld(true);
  return all;
}

describe('a girl on the back of the farm bike', () => {
  it.each(['amy', 'jess'])('has her knees bent as a pillion’s are, however she sits: %s', (who) => {
    for (const [name, how] of Object.entries(SITS)) {
      ride(who, vehicles.shepherd, how, ({ rig }) => {
        for (const side of ['Left', 'Right']) {
          const open = kneeOf(rig, side);
          expect(open, `${name}: her ${side} knee, degrees`).toBeGreaterThan(80);
          expect(open, `${name}: her ${side} knee, degrees`).toBeLessThan(108);
          if (!how.side) expect(place(rig, `${side}UpLeg`).y - place(rig, `${side}Leg`).y, `${name}: her ${side} knee under her hip`).toBeGreaterThan(0.1);
        }
      });
    }
  }, 60000);

  it.each(['amy', 'jess'])('has her legs and boots clear of the exhaust, the kickstart’s swing, the case and the driver’s legs: %s', (who) => {
    const swing = kicked();
    const still = facesOf(['silencer', 'silencerTip', 'heatShield', 'exhaustPipe', 'chainGuard', 'swingarm', 'standLeft', 'standRight'].flatMap((n) => meshes(model.getObjectByName(n))));
    for (const [name, how] of Object.entries(SITS)) {
      ride(who, vehicles.shepherd, how, ({ rig, friend }) => {
        for (const side of ['Left', 'Right']) {
          const hers = skinOf(rig, new RegExp(`^${side}(Leg|Foot|Toe)`));
          expect(apart(hers, still), `${name}: her ${side} leg from the bike`).toBeGreaterThan(0.004);
          expect(apart(hers, swing), `${name}: her ${side} leg from the kickstart`).toBeGreaterThan(0.004);
          if (friend) expect(apart(hers, skinOf(friend, /(Leg|Foot|ToeBase)$/)), `${name}: her ${side} leg from the driver’s`).toBeGreaterThan(0.03);
        }
      });
    }
  }, 90000);
});

describe.each(['natural', 'medium', 'large', 'huge'])('her seat, at the figure %s', (figure) => {
  // She hung up to 9 cm over it. She is on it now in whatever she has on her legs, by no more than its padding gives.
  let girls;
  let cushion;
  beforeAll(async () => {
    girls = await girlsAt(figure);
    cushion = cushionOf(model);
  }, 120000);
  it.each(['amy', 'jess'])('is on the cushion, neither over it nor through it, however she sits: %s', async (who) => {
    const { restyle, OUTFITS } = await import('../src/npc/outfit.ts');
    const { completeStyle } = await import('../src/npc/outfits.ts');
    const { rig } = girls.find((g) => g.id === who);
    const base = OUTFITS[CHARACTERS.find((c) => c.id === who).params.outfit];
    for (const bottoms of ['leggings', 'jeans', 'shorts']) {
      restyle(rig, { ...base, coat: null, jumper: null }, completeStyle({ kind: 'polo', bottoms }));
      for (const [name, how] of Object.entries(SITS)) {
        const { least, touching } = ride(who, vehicles.shepherd, how, ({ rig: hers }) => onSeat(hers, cushion));
        expect(least, `${bottoms}, ${name}: m from the cushion to her`).toBeLessThan(0.003);
        expect(least, `${bottoms}, ${name}: m from the cushion to her`).toBeGreaterThan(bottoms === 'shorts' ? -0.045 : -0.03); // (the shorts' loose legs lie under her)
        expect(touching, `${bottoms}, ${name}: square cm of it with her on it`).toBeGreaterThan(/side/i.test(name) ? 15 : 50);
      }
    }
  }, 120000);
});

describe('her pegs', () => {
  it('hang off the frame by a hanger each side that meets both of them', () => {
    const frame = facesOf(meshes(model).filter((m) => m.parent.name === 'bodyRoot' && !m.name && m.material.color.getHex() === 0x1f2123));
    const { x, y, z } = AG_PILLION_PEGS;
    for (const s of [1, -1]) {
      const peg = facesOf(meshes(model.getObjectByName(s > 0 ? 'passengerPegLeft' : 'passengerPegRight')));
      expect(new THREE.Box3().setFromPoints(peg.flat()).getCenter(v()).distanceTo(v().set(s * x, y, z))).toBeLessThan(0.006);
      for (const arm of AG_PILLION_HANGER.arms) {
        const [top, foot] = [arm[0], arm[arm.length - 1]].map(([px, py, pz]) => v().set(s * px, py, pz));
        const gap = (p, faces) => Math.min(...faces.map((t) => new THREE.Triangle(...t).closestPointToPoint(p, v()).distanceTo(p)));
        expect(gap(top, frame), 'its top, in the frame’s tube').toBeLessThan(0.0106);
        expect(gap(foot, peg), 'its foot, at the peg').toBeLessThan(0.012);
      }
    }
  });

  it('are clear of the exhaust, the kick, the stands, and the swing arm and chain’s case with the springs from hanging to right down', () => {
    const heights = [AG_WHEELS.radius, AG_WHEELS.radius];
    const { arms, r } = AG_PILLION_HANGER;
    const along = [1, -1].flatMap((s) => arms.flatMap(([a, b]) => Array.from({ length: 21 }, (_, i) => v().set(...a).lerp(v().set(...b), i / 20).multiply(v().set(s, 1, 1)))));
    const pegs = facesOf(['passengerPegLeft', 'passengerPegRight'].flatMap((n) => meshes(model.getObjectByName(n))));
    for (const lift of [0, 0.25, 0.5, 0.75, 1].map((k) => k * SPEC.vehicle.maxSuspensionTravel)) {
      poseSuspension(model, heights.map((h) => h + lift));
      model.updateMatrixWorld(true);
      const moving = facesOf(['swingarm', 'chainGuard'].flatMap((n) => meshes(model.getObjectByName(n))));
      expect(apart(pegs, moving), `her pegs, up ${lift}`).toBeGreaterThan(0.004);
      const faces = moving.map((t) => new THREE.Triangle(...t));
      expect(Math.min(...along.map((p) => Math.min(...faces.map((t) => t.closestPointToPoint(p, v()).distanceTo(p))))) - r, `their hangers, up ${lift}`).toBeGreaterThan(0.002);
    }
    poseSuspension(model, heights);
    model.updateMatrixWorld(true);
    // And of the exhaust, the kickstart's swing and both stands' (tests/shepherdShape.test.js swings those past the rest of the bike).
    const rest = [...kicked(), ...facesOf(['silencer', 'silencerTip', 'heatShield', 'exhaustPipe'].flatMap((n) => meshes(model.getObjectByName(n))))];
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      model.userData.stand(k, heights);
      model.updateMatrixWorld(true);
      rest.push(...facesOf(['standLeft', 'standRight'].flatMap((n) => meshes(model.getObjectByName(n)))));
    }
    model.userData.stand(0, heights);
    model.updateMatrixWorld(true);
    expect(apart(pegs, rest), 'her pegs from the exhaust, the kick and the stands').toBeGreaterThan(0.004);
    const faces = rest.map((t) => new THREE.Triangle(...t));
    expect(Math.min(...along.map((p) => Math.min(...faces.map((t) => t.closestPointToPoint(p, v()).distanceTo(p))))) - r, 'their hangers from them').toBeGreaterThan(0.002);
  });
});
