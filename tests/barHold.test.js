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

// Each girl's hands on every handlebar (after #2342, whose tests/wheelHold.test.js does the steering wheels): her palm on the grip, her fingers
// over the front of it and back under, her thumb up behind to meet them, wherever the bars are turned to and however she sits.

const BARS = ['adder', 'asp', 'bruin', 'farm300', 'hornet', 'plover', 'rb300', 'shepherd', 't185', 'tz65', 'ursa'];
const HANDS = [['Left', 'gripLeft'], ['Right', 'gripRight']];
const STANCES = { sat: {}, stood: { stand: 1 }, 'sat back': { sitBack: 1 }, 'leant into a turn': { lean: 0.25 }, 'at one lock': { turn: 1 }, 'at the other': { turn: -1 } };
const STEP = 1 / 60;
let girls;
let vehicles;
const skins = new Map();
const v = () => new THREE.Vector3();

/** The points of her skin that move with each hand: { Left: { Hand: [index...], HandIndex1: ... }, Right }. */
function handSkin(rig) {
  let mesh;
  rig.root.traverse((o) => { if (o.isSkinnedMesh && o.name === 'Woman') mesh ??= o; });
  const { skinIndex: si, skinWeight: sw } = mesh.geometry.attributes;
  const points = {};
  for (let i = 0; i < si.count; i++) {
    const k = [0, 1, 2, 3].reduce((m, n) => (sw.getComponent(i, n) > sw.getComponent(i, m) ? n : m), 0);
    const name = mesh.skeleton.bones[si.getComponent(i, k)].name;
    if (/Hand/.test(name)) (points[name] ??= []).push(i);
  }
  return { mesh, points };
}

/** Each of her hands on its grip after a second and a half of driving `model`, in the grip's own frame. */
function drive({ id, rig }, { model, spec }, { turn = 0, lean = 0, stand = 0, sitBack = 0 } = {}, hers = {}, after = 0) {
  const params = { ...DEFAULT_COMPANION_PARAMS, ...(CHARACTERS.find((c) => c.id === id)?.params ?? {}) };
  const bars = model.getObjectByName('handlebars');
  const was = bars.quaternion.clone();
  bars.rotateY(turn * THREE.MathUtils.degToRad(spec.vehicle?.maxSteerDeg ?? 34));
  let on = true;
  const c = Object.assign(Object.create(drivingMethods), {
    chance: chances(1, 'test'), rig, params, character: { id }, gripReach: 0,
    quad: { model, physics: { body: { linvel: () => ({ x: 0, y: 0, z: 0 }), angvel: () => ({ x: 0, y: 0, z: 0 }) } } },
    fsm: { is: (...s) => on && s.includes('driving'), time: 1, data: {} },
    ridingStance: { lean, stand, sitBack, live: true, update() {}, reset() {} },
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
  rig.legSpread = params.legSpread;
  rig.pose = SEAT_POSES.astride;
  rig.posers.length = 0;
  rig.posers.push((dt) => c.poseDriving(dt));
  for (let t = 0; t < 1.5 + after; t += STEP) {
    on = t < 1.5;
    rig.mixer.update(STEP);
    rig.applyProcedural(STEP);
  }
  model.updateMatrixWorld(true);
  if (!skins.has(rig)) skins.set(rig, handSkin(rig));
  const { mesh, points } = skins.get(rig);
  const forward = v().set(0, 0, 1).transformDirection(model.matrixWorld);
  const out = {};
  for (const [hand, name] of HANDS) {
    const grip = model.getObjectByName(name);
    const mid = grip.localToWorld(v().set(0, 0.055, 0));
    const axis = v().set(0, 1, 0).transformDirection(grip.matrixWorld);
    const ahead = forward.clone().projectOnPlane(axis).normalize();
    const up = v().crossVectors(ahead, axis).multiplyScalar(hand === 'Left' ? 1 : -1);
    const see = (p) => { const d = p.clone().sub(mid); const [along, f, u] = [d.dot(axis), d.dot(ahead), d.dot(up)]; return { along, f, u, off: Math.hypot(f, u) }; };
    const at = (bone) => see(rig.bones[`${hand}Hand${bone}`].getWorldPosition(v()));
    const skin = Object.fromEntries(['', 'Index1', 'Index2', 'Index3', 'Thumb1', 'Thumb2', 'Thumb3'].map((b) => [b, (points[`${hand}Hand${b}`] ?? []).map((i) => see(mesh.getVertexPosition(i, v()).applyMatrix4(mesh.matrixWorld)))]));
    out[hand] = { wrist: at(''), fingers: ['Index1', 'Index2', 'Index3'].map(at), thumb: ['Thumb1', 'Thumb2', 'Thumb3'].map(at), skin };
  }
  rig.posers.length = 0;
  anchor.remove(rig.root);
  bars.quaternion.copy(was);
  return out;
}

/** How far her finger joints are bent, on average, in degrees. */
function bend({ wrist, fingers }) {
  const [w, a, b, c] = [wrist, ...fingers].map((p) => new THREE.Vector3(p.along, p.f, p.u));
  const angle = (p, q, r) => THREE.MathUtils.radToDeg(r.clone().sub(q).angleTo(q.clone().sub(p)));
  return (angle(w, a, b) + angle(a, b, c)) / 2;
}

describe('her hands on handlebars', () => {
  beforeAll(async () => {
    girls = await buildAllGirls();
    vehicles = Object.fromEntries((await buildAllModels()).map((m) => [m.id, m]));
    for (const m of Object.values(vehicles)) m.model.updateMatrixWorld(true);
  }, 120000);

  it('has every vehicle with handlebars, and no other', () => {
    const bars = Object.values(vehicles).filter(({ model }) => HANDS.every(([, g]) => !isWheelGrip(model.getObjectByName(g)))).map(({ id }) => id);
    expect(bars.sort()).toEqual(BARS);
  });

  it.each(BARS)('closes them round the %s\'s grips in every stance and at each lock', (id) => {
    for (const girl of girls) {
      for (const [name, stance] of Object.entries(STANCES)) {
        for (const [hand, { wrist, fingers, thumb, skin }] of Object.entries(drive(girl, vehicles[id], stance))) {
          const who = `${girl.id}'s ${hand}, ${name}`;
          const [knuckle, middle, last] = fingers;
          for (const [i, j] of [...fingers, ...thumb].entries()) expect(j.off, `${who}: joint ${i} in the grip`).toBeGreaterThan(0.015);
          expect(last.off, `${who}: last finger joint off the grip`).toBeLessThan(0.045);
          expect(thumb[2].off, `${who}: last thumb joint off the grip`).toBeLessThan(0.045);
          // Her wrist behind the grip and over it, her fingers in front and then under, her thumb behind and then under.
          expect(wrist.f, `${who}: wrist behind`).toBeLessThan(-0.03);
          expect(wrist.u, `${who}: wrist above`).toBeGreaterThan(0.02);
          expect((knuckle.f + middle.f) / 2, `${who}: fingers in front`).toBeGreaterThan(0.012);
          expect(last.u, `${who}: fingers under`).toBeLessThan(-0.005);
          expect(thumb[1].f, `${who}: thumb behind`).toBeLessThan(-0.015);
          expect(thumb[2].u, `${who}: thumb under`).toBeLessThan(-0.01);
          // Her palm on it: the skin over the grip's middle, no further off the rubber (16 to 18 mm out) than a hand gives.
          const palm = Object.values(skin).flat().filter((p) => p.u > 0 && Math.abs(p.f) < 0.012 && Math.abs(p.along) < 0.03);
          const near = Math.min(...palm.map((p) => p.off));
          expect(near, `${who}: palm off the grip`).toBeLessThan(0.024);
          expect(near, `${who}: palm in the grip`).toBeGreaterThan(0.008);
        }
      }
    }
  });

  it('opens the hand she takes to the key or puts out for a turn, and no other', () => {
    const arm = { way: 'right', k: 1, fresh: true, update() {} };
    for (const hers of [{ ctlHand: { arm: -1 }, ctlHandK: 1 }, { drive: { armSignal: arm } }]) {
      for (const girl of girls) {
        const { Left, Right } = drive(girl, vehicles.farm300, {}, hers);
        expect(bend(Right)).toBeLessThan(30);
        expect(bend(Left)).toBeGreaterThan(60);
      }
    }
  });

  it('keeps her fingers in line with her hand as her arm goes out for a turn', () => {
    for (const girl of girls) {
      for (const k of [0.2, 0.4, 0.5, 0.6, 0.8]) {
        const { wrist, fingers, thumb } = drive(girl, vehicles.farm300, {}, { drive: { armSignal: { way: 'right', k, fresh: true, update() {} } } }).Right;
        const at = (p) => new THREE.Vector3(p.along, p.f, p.u);
        const [w, first, middle, last, web] = [wrist, ...fingers, thumb[0]].map(at);
        // How far the last piece of her fingers leans out of the plane the rest of her hand bends in, in degrees.
        const along = first.clone().sub(w).normalize();
        const across = web.clone().sub(w).projectOnPlane(along).normalize();
        expect(Math.abs(THREE.MathUtils.radToDeg(Math.asin(last.clone().sub(middle).normalize().dot(across)))), `${girl.id} at ${k}`).toBeLessThan(15);
      }
    }
  });

  it('opens them again once she lets go', () => {
    for (const girl of girls) for (const hand of Object.values(drive(girl, vehicles.farm300, {}, {}, 3))) expect(bend(hand)).toBeLessThan(30);
  });
});
