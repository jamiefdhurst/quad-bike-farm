import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { drivingMethods } from '../src/npc/companionDriving.ts';
import { barHold, newBarHold } from '../src/npc/barHold.ts';
import { isWheelGrip } from '../src/npc/wheelHold.ts';
import { SEAT_POSES } from '../src/npc/poseMoves.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { chances } from '../src/core/random.ts';

// A girl's hands on a quad's grips (#1638). Each girl sat at the Farm 300's bars as the driving state sits her (the sitting clip, her
// thighs spread to straddle it, the astride pose, her hips on the rider's anchor raised as her params say), then the game's own poser
// (`poseDriving`, with ridingPose.js's stance inside it) run on her over a second: sat, stood on the footboards and sat back downhill.
// Each wrist must end within 3 cm of where the poser aims it (`barHold`, or the grip plus 5.5 cm up on a wheel): behind the grip and over it
// since her hands closed round handlebars (after #2342), where her wrist used to be on the grip itself. Before #1638 Jess's wrists stopped about 20 cm short.

const NEAR = 0.03; // metres a wrist may be from its target
const STEP = 1 / 60;
const GRIPS = [['LeftHand', 'gripLeft'], ['RightHand', 'gripRight']];
const STANCES = {
  sat: { lean: 0, stand: 0, sitBack: 0 },
  stood: { lean: 0, stand: 1, sitBack: 0 }, // up on the footboards, her hips up `rideStandLift`
  'sat back': { lean: 0, stand: 0, sitBack: 1 }, // downhill, her body back `rideSitBackLean` and her hips `rideSitBackSlide`
  'leant into a turn': { lean: 0.25, stand: 0, sitBack: 0 },
};

let girls;
let models;

const paramsOf = (id) => ({ ...DEFAULT_COMPANION_PARAMS, ...(CHARACTERS.find((c) => c.id === id)?.params ?? {}) });

/** A stand-in for the companion as poseDriving sees her: her rig, her params, sat driving the quad, her stance held at `stance`. */
function driver(id, rig, model, stance) {
  const quad = {
    model,
    physics: { body: { linvel: () => ({ x: 0, y: 0, z: 0 }), angvel: () => ({ x: 0, y: 0, z: 0 }) } },
  };
  const c = Object.create(drivingMethods);
  return Object.assign(c, {
    chance: chances(1, 'test'),
    rig,
    quad,
    params: paramsOf(id),
    character: { id },
    fsm: { is: (...s) => s.includes('driving'), time: 1, data: {} },
    gripReach: 0,
    ridingStance: { ...stance, live: true, update() {}, reset() {} },
  });
}

/** Where the poser aims the wrist of the hand on `name`, from the game's own hold. */
function aimOf(rig, model, name, params) {
  const grip = model.getObjectByName(name);
  if (isWheelGrip(grip)) return grip.localToWorld(new THREE.Vector3(0, 0.055, 0));
  return barHold(newBarHold(), rig, grip, name === 'gripLeft' ? 1 : -1, model.getWorldQuaternion(new THREE.Quaternion()), params).wrist;
}

/** Sits her on the rider's anchor as the driving state does and runs a second of her poser; returns each wrist's gap to its target. */
function drive(id, rig, stance, model) {
  const p = paramsOf(id);
  const anchor = model.getObjectByName('riderAnchor');
  const hips = rig.measureHips('SitIdle', 0);
  anchor.add(rig.root);
  rig.root.position.set(-hips.x, -hips.y + p.driveSeatRaise - (anchor.userData.perch?.drop ?? 0), -hips.z + p.driveSeatForward);
  rig.root.quaternion.identity();
  rig.mixer.stopAllAction();
  rig.currentAction = null;
  rig.play('SitIdle', { fade: 0 });
  rig.legSpread = p.legSpread;
  rig.pose = SEAT_POSES.astride;
  const c = driver(id, rig, model, stance);
  rig.posers.length = 0;
  rig.posers.push((dt) => c.poseDriving(dt));
  for (let t = 0; t < 1.5; t += STEP) {
    rig.mixer.update(STEP);
    rig.applyProcedural(STEP);
  }
  model.updateMatrixWorld(true);
  const gaps = {};
  for (const [hand, grip] of GRIPS) {
    const target = aimOf(rig, model, grip, p);
    gaps[hand] = rig.bones[hand].getWorldPosition(new THREE.Vector3()).distanceTo(target);
  }
  rig.posers.length = 0;
  anchor.remove(rig.root);
  return gaps;
}

describe('her hands on a quad\'s grips (#1638)', () => {
  beforeAll(async () => {
    girls = await buildAllGirls();
    models = Object.fromEntries((await buildAllModels(['farm300', 't185', 'clipper'])).map((m) => [m.id, m.model]));
    for (const m of Object.values(models)) m.updateMatrixWorld(true);
  }, 120000);

  // The T185 as well (#2341), whose lower seat drops her 3.6 cm while its grips stay where they were.
  for (const [vehicle, name, stance] of ['farm300', 't185', 'clipper'].flatMap((v) => Object.entries(STANCES).map((s) => [v, ...s]))) {
    it(`puts each girl's wrists on the ${vehicle}'s grips, ${name}`, () => {
      for (const { id, rig } of girls) {
        const gaps = drive(id, rig, stance, models[vehicle]);
        for (const [hand, gap] of Object.entries(gaps)) expect(gap, `${id}'s ${hand}, ${name}: ${Math.round(gap * 1000)} mm off`).toBeLessThan(NEAR);
      }
    });
  }
});
