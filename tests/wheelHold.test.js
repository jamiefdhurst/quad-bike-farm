import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllGirls } from './helpers/girlModels.js';
import { buildAllModels } from './helpers/vehicleModels.js';
import { drivingMethods } from '../src/npc/companionDriving.ts';
import { isWheelGrip } from '../src/npc/wheelHold.ts';
import { SEAT_POSES } from '../src/npc/poseMoves.ts';
import { DEFAULT_COMPANION_PARAMS } from '../src/npc/companionParams.ts';
import { CHARACTERS } from '../src/npc/characters.ts';
import { chances } from '../src/core/random.ts';

// Each girl's hands on a steering wheel (#2342): closed round the rim, wherever it has turned to, and as they were on handlebars.

const WHEELS = ['clipper', 'crag', 'finch', 'griffin', 'hartley', 'tor', 'vauclair', 'yak'];
const HANDS = [['Left', 'gripLeft'], ['Right', 'gripRight']];
const STEP = 1 / 60;

let girls;
let models;

/** Her rig after a second of driving, `turn` radians on the wheel; `off` seconds more with her hands let go. */
function drive({ id, rig }, model, turn = 0, off = 0, hers = {}) {
  const params = { ...DEFAULT_COMPANION_PARAMS, ...(CHARACTERS.find((c) => c.id === id)?.params ?? {}) };
  const bars = model.getObjectByName('gripLeft').parent;
  const was = bars.quaternion.clone();
  bars.rotateY(turn);
  let on = true;
  const c = Object.assign(Object.create(drivingMethods), {
    chance: chances(1, 'test'), rig, params, character: { id }, gripReach: 0,
    quad: { model, physics: { body: { linvel: () => ({ x: 0, y: 0, z: 0 }), angvel: () => ({ x: 0, y: 0, z: 0 }) } } },
    fsm: { is: (...s) => on && s.includes('driving'), time: 1, data: {} },
    ridingStance: { lean: 0, stand: 0, sitBack: 0, live: true, update() {}, reset() {} },
    ...hers,
  });
  const anchor = model.getObjectByName('riderAnchor');
  const hips = rig.measureHips('SitIdle', 0);
  anchor.add(rig.root);
  rig.root.position.set(-hips.x, -hips.y + params.driveSeatRaise - (anchor.userData.perch?.drop ?? 0), -hips.z + params.driveSeatForward);
  rig.root.quaternion.identity();
  rig.mixer.stopAllAction();
  rig.currentAction = null;
  rig.play('SitIdle', { fade: 0 });
  rig.pose = SEAT_POSES.astride;
  rig.posers.length = 0;
  rig.posers.push((dt) => c.poseDriving(dt));
  for (let t = 0; t < 1.5 + off; t += STEP) {
    on = t < 1.5;
    rig.mixer.update(STEP);
    rig.applyProcedural(STEP);
  }
  model.updateMatrixWorld(true);
  const at = (name) => rig.bones[name].getWorldPosition(new THREE.Vector3());
  const out = Object.fromEntries(HANDS.map(([hand, name]) => {
    const [a, b, c3, wrist] = [at(`${hand}HandIndex1`), at(`${hand}HandIndex2`), at(`${hand}HandIndex3`), at(`${hand}Hand`)];
    const grip = model.getObjectByName(name);
    const along = new THREE.Vector3(0, 0, 1).transformDirection(grip.matrixWorld);
    const off = (v) => v.clone().sub(grip.getWorldPosition(new THREE.Vector3())).projectOnPlane(along);
    // How square across the rim her hand lies (0 along it, 1 across), and how far her last joint is from the middle of it.
    const across = a.clone().sub(wrist).normalize().projectOnPlane(along).length();
    const tip = off(c3).length();
    const bend = (THREE.MathUtils.radToDeg(b.clone().sub(a).angleTo(a.clone().sub(wrist))) + THREE.MathUtils.radToDeg(c3.clone().sub(b).angleTo(b.clone().sub(a)))) / 2;
    return [hand, { across, tip, bend }];
  }));
  rig.posers.length = 0;
  anchor.remove(rig.root);
  bars.quaternion.copy(was);
  return out;
}

describe('her hands on a steering wheel (#2342)', () => {
  beforeAll(async () => {
    girls = await buildAllGirls();
    models = Object.fromEntries((await buildAllModels()).map((m) => [m.id, m.model]));
    for (const m of Object.values(models)) m.updateMatrixWorld(true);
  }, 120000);

  it('knows a wheel from handlebars on every vehicle', () => {
    const wheels = Object.entries(models).filter(([, m]) => HANDS.every(([, g]) => isWheelGrip(m.getObjectByName(g)))).map(([id]) => id);
    expect(wheels.sort()).toEqual(WHEELS);
    const bars = Object.entries(models).filter(([, m]) => HANDS.every(([, g]) => !isWheelGrip(m.getObjectByName(g)))).map(([id]) => id);
    expect(bars.length + wheels.length).toBe(Object.keys(models).length);
  });

  it.each(WHEELS)('closes them round the %s\'s rim, straight ahead and turned', (id) => {
    for (const girl of girls) {
      for (const turn of [0, 0.5, -0.5]) {
        for (const [hand, { across, tip, bend }] of Object.entries(drive(girl, models[id], turn))) {
          expect(bend, `${girl.id}'s ${hand} at ${turn}: bend`).toBeGreaterThan(60);
          expect(across, `${girl.id}'s ${hand} at ${turn}: across`).toBeGreaterThan(0.95);
          expect(tip, `${girl.id}'s ${hand} at ${turn}: last joint off the rim`).toBeLessThan(0.045);
          expect(tip, `${girl.id}'s ${hand} at ${turn}: last joint in the rim`).toBeGreaterThan(0.015);
        }
      }
    }
  });

  it('opens the hand she takes to the key, and no other', () => {
    for (const girl of girls) {
      const { Left, Right } = drive(girl, models.clipper, 0, 0, { ctlHand: { arm: -1 }, ctlHandK: 1 });
      expect(Right.bend).toBeLessThan(30);
      expect(Left.bend).toBeGreaterThan(60);
    }
  });

  it('opens them again once she lets go', () => {
    for (const girl of girls) for (const { bend } of Object.values(drive(girl, models.clipper, 0, 3))) expect(bend).toBeLessThan(30);
  });
});
