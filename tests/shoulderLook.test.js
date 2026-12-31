import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { barHold, newBarHold } from '../src/npc/barHold.ts';
import { SEAT_POSES } from '../src/npc/poseMoves.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { candidates } from '../src/npc/attention.ts';
import { updateShoulderLook } from '../src/npc/shoulderLook.ts';
import { ShoulderLook, backingUp, describeShoulderLook } from '../src/npc/shoulderLook.ts';
import { DEFAULT_COMPANION_PARAMS, COMPANION_PARAM_RANGES } from '../src/npc/companionParams.ts';
import { drivingStates, drivingMethods } from '../src/npc/companionDriving.ts';
import { Companion } from '../src/npc/companion.ts';
import { chances } from '../src/core/random.ts';

const p = { ...DEFAULT_COMPANION_PARAMS };
const run = (s, seconds, ctx) => {
  for (let t = 0; t < seconds; t += 1 / 60) s.update(1 / 60, ctx);
  return s;
};

// Where the driving state has her look, on a quad at the origin facing +z (yaw 0), with her shoulder look as given.
function lookOf(shoulderLook) {
  const her = { shoulderLook, quad: { position: { x: 0, y: 0, z: 0 }, yaw: 0 }, lookAhead: Companion.prototype.lookAhead };
  return drivingStates.driving.look.call(her);
}

describe('looking over her shoulder in reverse (#194)', () => {
  it('turns her body and head back while she reverses, and brings them forward after', () => {
    const s = new ShoulderLook(p);
    expect(lookOf(s).z).toBeGreaterThan(0); // ahead to start with
    run(s, 1, { reversing: true, steer: 0 });
    expect(s.k).toBe(1);
    // Straight back: over her right shoulder, her body turned right (negative about her up axis) by the whole twist.
    expect(s.side).toBe(-1);
    expect(s.twist()).toBeCloseTo(-p.reverseTwist);
    const back = lookOf(s);
    expect(back.z).toBeLessThan(-5); // behind the quad
    expect(back.x).toBeLessThan(0); // out to her right
    expect(back.weight).toBeGreaterThan(2);
    expect(describeShoulderLook(s, true)).toBe('looking back over her right shoulder (100%)');

    run(s, 1, { reversing: false, steer: 0 });
    expect(s.k).toBe(0);
    expect(s.twist()).toBeCloseTo(0);
    expect(lookOf(s).z).toBeGreaterThan(5); // the way she's going again
    expect(describeShoulderLook(s, true)).toBe('looking ahead');
  });

  it('looks over the shoulder the back is going to, and keeps it until she is forward again', () => {
    const s = run(new ShoulderLook(p), 1, { reversing: true, steer: 0.6 }); // bars left: the back goes left
    expect(s.side).toBe(1);
    expect(s.twist()).toBeCloseTo(p.reverseTwist);
    expect(lookOf(s).x).toBeGreaterThan(0);
    run(s, 0.5, { reversing: true, steer: -0.6 });
    expect(s.side).toBe(1); // no swapping mid-look
  });

  it('eases round rather than snapping', () => {
    const s = run(new ShoulderLook(p), 0.15, { reversing: true });
    expect(s.k).toBeGreaterThan(0.2);
    expect(s.k).toBeLessThan(0.8);
    expect(Math.abs(s.twist())).toBeLessThan(p.reverseTwist * 0.6);
  });

  it('counts rolling backwards as backing up, but not creeping', () => {
    expect(backingUp(true, 0, p)).toBe(true);
    expect(backingUp(false, -1, p)).toBe(true);
    expect(backingUp(false, -0.1, p)).toBe(false);
    expect(backingUp(false, 3, p)).toBe(false);
  });

  it('keeps her eyes behind steadily, not tired of them by a long drive looking ahead', () => {
    const s = run(new ShoulderLook(p), 1, { reversing: true });
    const focus = lookOf(s);
    expect(focus.steady).toBe(true);
    const view = { self: { x: 0, y: 1, z: 0 }, facing: 0, people: [], vehicles: [], focus };
    const [c] = candidates(view, [], p).filter((c) => c.kind === 'focus');
    expect(c.habituates).toBe(false);
    expect(c.key).not.toBe('focus'); // not the key the look ahead has built its habit on
  });

  it('is fed by her driving: the reverse, the bars and the speed, and only while driving', () => {
    const her = (state, controls, forwardSpeed) => ({ params: p, fsm: { is: (s) => s === state }, drive: { controls }, quad: { forwardSpeed } });
    const c = her('driving', { reverse: true, steer: 0.5 }, -0.5);
    for (let i = 0; i < 60; i++) updateShoulderLook(c, 1 / 60);
    expect(c.shoulderLook.k).toBe(1);
    expect(c.shoulderLook.side).toBe(1);
    const rolling = her('driving', { reverse: false, steer: 0 }, -1);
    expect(updateShoulderLook(rolling, 0.1).k).toBeGreaterThan(0);
    const walking = her('walking', { reverse: true, steer: 0 }, -1);
    expect(updateShoulderLook(walking, 0.1).k).toBe(0);
    const onFoot = { params: p, fsm: { is: () => false }, drive: null, quad: null };
    expect(updateShoulderLook(onFoot, 0.1).k).toBe(0);
  });

  it('has a range for every param', () => {
    for (const k of ['reverseTwist', 'reverseTurnIn', 'reverseTurnOut', 'reverseFromSpeed', 'reverseSideSteer']) {
      expect(COMPANION_PARAM_RANGES[k]).toHaveLength(3);
    }
  });
});

// The game's own poser on each girl at the Farm 300's bars (set up as tests/gripReach.test.js does): backing up turns her shoulders
// round, her hands stay on the grips, and she squares up again once she drives on. Fails if the look isn't wired into poseDriving.
describe('her body turned in the driving pose (#194)', () => {
  let girls;
  let farm300;
  const STEP = 1 / 60;
  const paramsOf = (id) => ({ ...DEFAULT_COMPANION_PARAMS, ...(CHARACTERS.find((c) => c.id === id)?.params ?? {}) });

  beforeAll(async () => {
    girls = await buildAllGirls();
    farm300 = (await buildAllModels()).find((m) => m.id === 'farm300').model;
    farm300.updateMatrixWorld(true);
  }, 120000);

  /** Sits her driving the Farm 300 and runs her poser, backing up for a second and a half then driving on for as long. */
  function backUp(id, rig) {
    const p = paramsOf(id);
    const anchor = farm300.getObjectByName('riderAnchor');
    const hips = rig.measureHips('SitIdle', 0);
    anchor.add(rig.root);
    rig.root.position.set(-hips.x, -hips.y + p.driveSeatRaise, -hips.z + p.driveSeatForward);
    rig.root.quaternion.identity();
    rig.mixer.stopAllAction();
    rig.currentAction = null;
    rig.play('SitIdle', { fade: 0 });
    rig.legSpread = p.legSpread;
    rig.pose = SEAT_POSES.astride;
    const quad = { model: farm300, forwardSpeed: -0.8, physics: { body: { linvel: () => ({ x: 0, y: 0, z: 0 }), angvel: () => ({ x: 0, y: 0, z: 0 }) } } };
    const c = Object.assign(Object.create(drivingMethods), {
      chance: chances(1, 'test'),
      rig, quad, params: p, character: { id }, gripReach: 0,
      fsm: { is: (...s) => s.includes('driving'), time: 1, data: {} },
      drive: { controls: { reverse: true, steer: 0 } },
      ridingStance: { lean: 0, stand: 0, sitBack: 0, live: true, update() {}, reset() {} },
    });
    rig.posers.length = 0;
    rig.posers.push((dt) => c.poseDriving(dt));
    const run = (seconds) => {
      for (let t = 0; t < seconds; t += STEP) {
        rig.mixer.update(STEP);
        rig.applyProcedural(STEP);
      }
      farm300.updateMatrixWorld(true);
      // Her shoulders' line in the quad's frame: 0 square to the bars, positive turned to her right (her left shoulder forward).
      const l = farm300.worldToLocal(rig.bones.LeftArm.getWorldPosition(new THREE.Vector3()));
      const r = farm300.worldToLocal(rig.bones.RightArm.getWorldPosition(new THREE.Vector3()));
      const turn = Math.atan2(l.z - r.z, l.x - r.x);
      const grip = Math.max(...['Left', 'Right'].map((s) => {
        const target = barHold(newBarHold(), rig, farm300.getObjectByName(`grip${s}`), s === 'Left' ? 1 : -1, farm300.getWorldQuaternion(new THREE.Quaternion()), p).wrist;
        return rig.bones[`${s}Hand`].getWorldPosition(new THREE.Vector3()).distanceTo(target);
      }));
      return { turn, grip };
    };
    const back = run(1.5);
    c.drive.controls.reverse = false;
    quad.forwardSpeed = 2;
    const after = run(1.5);
    rig.posers.length = 0;
    anchor.remove(rig.root);
    return { back, after };
  }

  it('turns each girl\'s shoulders round to her right backing up, hands on the grips, and squares her up after', () => {
    for (const { id, rig } of girls) {
      const { back, after } = backUp(id, rig);
      expect(back.turn, `${id} backing up`).toBeGreaterThan(after.turn + 0.25);
      expect(back.grip, `${id}'s hands backing up`).toBeLessThan(0.05);
      expect(Math.abs(after.turn), `${id} after`).toBeLessThan(0.15);
    }
  });
});
