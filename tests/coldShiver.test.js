import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { drivingMethods } from '../src/npc/companionDriving.ts';
import { barHold, newBarHold } from '../src/npc/barHold.ts';
import { shiverMethods } from '../src/npc/companionShiver.ts';
import { shiverShare, shiverAmounts, ColdShiver } from '../src/npc/coldShiver.ts';
import { DEFAULT_SOAK_PARAMS } from '../src/npc/soaking.ts';
import { SEAT_POSES, EMPTY_POSE } from '../src/npc/poseMoves.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { readSource } from '../tools/sourceFiles.mjs';
import { chances } from '../src/core/random.ts';

// A soaked girl shivers on the move (#608): a tremor, her shoulders up and hunched over, layered over her walk, how she sits and how she
// drives, scaled by how cold the rain has made her (`soaked.cold`), and her hands left on the bars. The rig tests run the real posers,
// in the order companion.js runs them (the shiver straight after her gait, before the pillion pose and the bars), on both girls' rigs.

const p = DEFAULT_SOAK_PARAMS;
const STEP = 1 / 60;
const SETTLE = 3; // seconds for the shiver to ease in
const WATCH = 1; // seconds measured after
const COLDS = [0.5, 1];

describe('how much she shivers (#608)', () => {
  it('is nothing when she is not cold, and more the colder she is', () => {
    expect(shiverShare(0, p)).toBe(0);
    expect(shiverShare(p.shiverFrom * 0.9, p)).toBe(0);
    expect(shiverShare(0.5, p)).toBeGreaterThan(0);
    expect(shiverShare(1, p)).toBeGreaterThan(shiverShare(0.5, p));
    expect(shiverShare(1, p)).toBe(1);
  });

  it('hunches her and shakes her in proportion, and not at all at 0', () => {
    const swing = (k) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let t = 0; t < 2; t += 0.01) {
        const a = shiverAmounts(k, t, 0, p);
        lo = Math.min(lo, a.shakeX);
        hi = Math.max(hi, a.shakeX);
      }
      return hi - lo;
    };
    const none = shiverAmounts(0, 0.3, 0, p);
    for (const v of Object.values(none)) expect(Math.abs(v)).toBe(0);
    const half = shiverAmounts(0.5, 0.3, 0, p);
    const full = shiverAmounts(1, 0.3, 0, p);
    for (const key of ['hunch', 'shrug', 'head']) {
      expect(half[key]).toBeGreaterThan(0);
      expect(full[key]).toBeCloseTo(half[key] * 2, 6);
    }
    expect(swing(0)).toBe(0);
    expect(swing(1)).toBeGreaterThan(swing(0.5) * 1.9);
  });

  it('eases in and out rather than snapping', () => {
    const s = new ColdShiver();
    s.update(STEP, 1, p);
    expect(s.k).toBeGreaterThan(0);
    expect(s.k).toBeLessThan(0.2);
    for (let t = 0; t < 4; t += STEP) s.update(STEP, 1, p);
    expect(s.k).toBeGreaterThan(0.95);
    for (let t = 0; t < 4; t += STEP) s.update(STEP, 0, p);
    expect(s.k).toBeLessThan(0.05);
  });

  it('hands over quickly to the standing shiver idle, and to a fall', () => {
    for (const away of [{ standingIdles: { name: 'shiver' } }, { gait: { down: true } }]) {
      const c = Object.defineProperties({ rig: { bones: {} }, soaked: { cold: 1 }, character: { id: 'amy' }, fsm: { is: () => false } }, Object.getOwnPropertyDescriptors(shiverMethods));
      for (let t = 0; t < 4; t += STEP) c.poseShiver(STEP);
      expect(c.shiverNow).toBeGreaterThan(0.95);
      Object.assign(c, away);
      for (let t = 0; t < 0.6; t += STEP) c.poseShiver(STEP);
      expect(c.shiverNow, JSON.stringify(away)).toBeLessThan(0.02);
    }
  });

  it('runs in companion.js after her gait and before the pillion pose and the bars', () => {
    const src = readSource('src/npc/companion.ts');
    const at = (call) => src.indexOf(`this.rig.posers.push((dt) => ${call}(dt))`);
    const [gait, shiver, pillion, bars] = ['this.poseGait', 'this.poseShiver', 'this.pillion.apply', 'this.poseDriving'].map(at);
    for (const i of [gait, shiver, pillion, bars]) expect(i).toBeGreaterThan(0);
    expect(gait).toBeLessThan(shiver);
    expect(shiver).toBeLessThan(pillion);
    expect(shiver).toBeLessThan(bars);
  });
});

let girls;
let farm300;
const paramsOf = (id) => ({ ...DEFAULT_COMPANION_PARAMS, ...(CHARACTERS.find((c) => c.id === id)?.params ?? {}) });

/** A stand-in for the companion as her posers see her, `cold` from the rain, in `state`. */
function standIn(id, rig, cold, state, quad = null) {
  const c = Object.create(drivingMethods);
  Object.defineProperties(c, Object.getOwnPropertyDescriptors(shiverMethods));
  return Object.assign(c, {
    chance: chances(1, 'test'),
    rig,
    quad,
    params: paramsOf(id),
    character: { id },
    soaked: { cold },
    fsm: { is: (...s) => s.includes(state), time: 1, data: {} },
    gripReach: 0,
    ridingStance: { lean: 0, stand: 0, sitBack: 0, live: true, update() {}, reset() {} },
  });
}

/** Plays `clip` on her rig with `posers` for SETTLE + WATCH seconds; each frame of the watch, her head's place and each wrist's. */
function run(rig, clip, pose, posers, place) {
  place();
  rig.mixer.stopAllAction();
  rig.currentAction = null;
  rig.play(clip, { fade: 0 });
  rig.pose = pose;
  rig.posers.length = 0;
  rig.posers.push(...posers);
  const frames = [];
  for (let t = 0; t < SETTLE + WATCH; t += STEP) {
    rig.mixer.update(STEP);
    rig.applyProcedural(STEP);
    if (t < SETTLE) continue;
    rig.root.updateMatrixWorld(true);
    frames.push({
      head: rig.bones.Head.getWorldPosition(new THREE.Vector3()),
      LeftHand: rig.bones.LeftHand.getWorldPosition(new THREE.Vector3()),
      RightHand: rig.bones.RightHand.getWorldPosition(new THREE.Vector3()),
    });
  }
  rig.posers.length = 0;
  rig.pose = EMPTY_POSE;
  return frames;
}

/**
 * Against `base` (the same frames not cold): how far her head is hunched over on average (`hunch`, metres, over and down), how far it
 * drops (`drop`), and how much it shakes about that (`shake`, the root mean square).
 */
function against(frames, base) {
  const d = frames.map((f, i) => f.head.clone().sub(base[i].head));
  const mean = d.reduce((m, v) => m.add(v), new THREE.Vector3()).divideScalar(d.length);
  const shake = Math.sqrt(d.reduce((s, v) => s + v.clone().sub(mean).lengthSq(), 0) / d.length);
  const most = Math.max(...d.map((v) => v.length()));
  return { hunch: mean.length(), drop: -mean.y, shake, most };
}

const POSES = {
  walking: (id, rig) => ({
    clip: 'Walking',
    pose: EMPTY_POSE,
    state: 'walking',
    place: () => {
      rig.root.position.set(0, 0, 0);
      rig.root.quaternion.identity();
    },
  }),
  'sat astride': (id, rig) => ({
    clip: 'SitIdle',
    pose: SEAT_POSES.astride,
    state: 'seated',
    place: () => {
      rig.root.position.set(0, 0, 0);
      rig.root.quaternion.identity();
      rig.legSpread = paramsOf(id).legSpread;
    },
  }),
};

describe('a soaked girl shivers walking, sat and driving (#608)', () => {
  beforeAll(async () => {
    girls = await buildAllGirls();
    farm300 = (await buildAllModels()).find((m) => m.id === 'farm300').model;
    farm300.updateMatrixWorld(true);
  }, 120000);

  for (const [name, setUp] of Object.entries(POSES)) {
    it(`hunches her and shakes her more the colder she is, ${name}`, () => {
      for (const { id, rig } of girls) {
        const s = setUp(id, rig);
        const framesAt = (cold) => {
          const c = standIn(id, rig, cold, s.state);
          return run(rig, s.clip, s.pose, [(dt) => c.poseShiver(dt)], s.place);
        };
        const base = run(rig, s.clip, s.pose, [], s.place); // the layer not there at all
        const zero = against(framesAt(0), base);
        expect(zero.most, `${id} ${name}, not cold`).toBeLessThan(1e-6);
        const [half, full] = COLDS.map((cold) => against(framesAt(cold), base));
        expect(half.drop, `${id} ${name}: head down at 0.5`).toBeGreaterThan(0);
        expect(half.hunch, `${id} ${name}: hunch at 0.5`).toBeGreaterThan(0.01);
        expect(full.hunch, `${id} ${name}: hunch at 1 against 0.5`).toBeGreaterThan(half.hunch * 1.5);
        expect(half.shake, `${id} ${name}: shake at 0.5`).toBeGreaterThan(0.001);
        expect(full.shake, `${id} ${name}: shake at 1 against 0.5`).toBeGreaterThan(half.shake * 1.5);
        rig.legSpread = 0;
      }
    });
  }

  it('hunches her and shakes her more the colder she is driving, and leaves her hands on the grips', () => {
    for (const { id, rig } of girls) {
      const params = paramsOf(id);
      const anchor = farm300.getObjectByName('riderAnchor');
      const quad = {
        model: farm300,
        physics: { body: { linvel: () => ({ x: 0, y: 0, z: 0 }), angvel: () => ({ x: 0, y: 0, z: 0 }) } },
      };
      const place = () => {
        const hips = rig.measureHips('SitIdle', 0);
        anchor.add(rig.root);
        rig.root.position.set(-hips.x, -hips.y + params.driveSeatRaise, -hips.z + params.driveSeatForward);
        rig.root.quaternion.identity();
        rig.legSpread = params.legSpread;
      };
      const framesAt = (cold, shiver = true) => {
        const c = standIn(id, rig, cold, 'driving', quad);
        const posers = shiver ? [(dt) => c.poseShiver(dt), (dt) => c.poseDriving(dt)] : [(dt) => c.poseDriving(dt)];
        return run(rig, 'SitIdle', SEAT_POSES.astride, posers, place);
      };
      const base = framesAt(0, false);
      expect(against(framesAt(0), base).most, `${id} driving, not cold`).toBeLessThan(1e-6);
      const runs = COLDS.map((cold) => framesAt(cold));
      const [half, full] = runs.map((f) => against(f, base));
      expect(half.drop, `${id} driving: head down at 0.5`).toBeGreaterThan(0);
      expect(half.hunch, `${id} driving: hunch at 0.5`).toBeGreaterThan(0.01);
      expect(full.hunch, `${id} driving: hunch at 1 against 0.5`).toBeGreaterThan(half.hunch * 1.5);
      expect(half.shake, `${id} driving: shake at 0.5`).toBeGreaterThan(0.001);
      expect(full.shake, `${id} driving: shake at 1 against 0.5`).toBeGreaterThan(half.shake * 1.5);
      // Each wrist on its grip (where poseDriving aims it, barHold.ts) in every frame, shivering or not (gripReach.test.js).
      farm300.updateMatrixWorld(true);
      for (const hand of ['LeftHand', 'RightHand']) {
        const grip = barHold(newBarHold(), rig, farm300.getObjectByName(hand === 'LeftHand' ? 'gripLeft' : 'gripRight'), hand === 'LeftHand' ? 1 : -1, farm300.getWorldQuaternion(new THREE.Quaternion()), params).wrist;
        for (const [i, frames] of [base, ...runs].entries()) {
          const worst = Math.max(...frames.map((f) => f[hand].distanceTo(grip)));
          expect(worst, `${id}'s ${hand} driving, run ${i}: ${Math.round(worst * 1000)} mm off`).toBeLessThan(0.03);
        }
      }
      anchor.remove(rig.root);
      rig.legSpread = 0;
    }
  });
});
