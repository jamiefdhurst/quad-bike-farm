import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';
import { PLOVER_WHEELS } from '../src/vehicle/ploverBody.ts';

// Every part the game finds on the old bike by name and what it is for (#2340): the list was taken off the model before its body was built again from
// photos, as tests/tz65Parts.test.js did for the mini moto, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  crankcase: [1, 'the bottom of the engine'], cylinder: [1, 'the barrel, and what a job shows'], sump: [1, 'the jack'], engineMounts: [1, 'the engine out'], headNuts: [1, 'the top end'], piston: [1, 'the top end'],
  plugCap: [1, 'the plug, pulled off by hand'], plugSeat: [1, 'the plug'], carb: [1, 'the carb'], floatBowl: [1, 'the carb'], airFilter: [1, 'the air jobs'], intakeBoot: [1, 'the air jobs'],
  tickler: [1, 'goes down as you flood it'], ticklerButton: [1, 'of it'], chokeLever: [1, 'the choke'], chokeKnob: [1, 'of it'],
  magnetoCover: [1, 'comes off for the points'], magnetoCoverBoss: [1, 'comes off with it'], magnetoCoverScrew0: [1, 'of it'], magnetoCoverScrew1: [1, 'of it'], magnetoCoverScrew2: [1, 'of it'],
  points: [1, 'the points, under the cover'], pointsPlate: [1, 'of them'], pointsCam: [1, 'of them'], pointsScrew: [1, 'of them'], pointsArm: [1, 'of them'], pointsFixedContact: [1, 'of them'], pointsMovingContact: [1, 'of them'],
  pointsCondenser: [1, 'of them'], primaryCover: [1, 'the clutch behind it'], clutchCover: [1, 'the clutch'], clutchPlates: [1, 'the clutch'],
  kickStart: [1, 'starts it'], kickRubber: [1, 'under your foot'], exhaustPipe: [1, 'the exhaust'], exhaustFlange: [1, 'the exhaust'], exhaustJoint: [1, 'the blowing joint'],
  silencer: [1, 'comes off'], silencerBand: [1, 'comes off with it'], silencerBaffle: [1, 'comes off with it'], exhaustTip: [1, 'where the smoke comes out'],
  chainDrive: [1, 'the chain'], chainFrontSprocket: [1, 'the chain'], chainRearSprocket: [1, 'the chain'], chain: [1, 'hangs as it stretches'], chainGuard: [1, 'the chain'], rearAxle: [1, 'the chain'], chainAdjuster: [1, 'the chain'],
  tank: [1, 'the fuel'], tankCap: [1, 'filling and dipping it'], tankPanel: [2, 'the cream'], badge: [2, "the maker's"], fuelTap: [1, 'on, off and reserve'], fuelTapBody: [1, 'of the tap'], fuelHose: [1, 'from it, drained by hand'],
  handlebars: [1, 'steer'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'], dash: [1, 'the speedo and the key'], dashHousing: [1, 'round it'], podMount: [2, 'the bodged phone or clock'],
  throttleHousing: [1, 'the throttle'], throttleCable: [1, 'the cable'], clutchCable: [1, 'the cable'], brakeCable: [1, 'the cable, and the seized brake'],
  lightsSwitchHousing: [1, 'the lights'], lightsRocker: [1, 'the lights'], lightsRockerCap: [1, 'of it'], advanceLever: [1, 'the spark'], advanceArm: [1, 'swings'], advanceKnob: [1, 'of it'],
  headlight: [1, 'lights up'], lampShell: [1, 'round it'], tailLight: [1, 'lights up'], tailHousing: [1, 'round it'], numberPlate: [1, 'what the rear one is on'],
  seat: [1, 'yours'], riderAnchor: [1, 'the seat'], cameraAnchor: [1, 'your eyes'], pillionCameraAnchor: [1, 'your eyes behind'], pegLeft: [1, "the rider's foot"], pegRight: [1, "the rider's foot"],
  wheel_fl: [1, 'steers and rises'], wheel_rl: [1, 'rises'], spin: [2, 'turns with the road'], brakePlate: [1, 'the brake'], frontFender: [1, 'turns with the bars'], rearFender: [1, 'over the back wheel'],
  stand: [1, 'down when it is parked, up when it is ridden'],
};
/** What is behind something until a job takes it off, or down inside another. */
const HIDDEN = /^(points|silencerBaffle|clutchPlates)/;

let model;
beforeAll(async () => {
  let layout;
  [{ model, layout }] = await buildAllModels(['plover']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, PLOVER_WHEELS.radius, w.z); // where the bench stands them
  model.updateMatrixWorld(true);
});
const on = (name) => model.getObjectByName(name);

describe('every part of the old bike', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
  });

  it('can be seen from somewhere round it, but for the points under their cover, the plug’s cap up under the tank and the engine’s sprocket, inside its casing as the real one’s is', () => {
    expect(unseenParts(model, Object.keys(PARTS).filter((n) => !HIDDEN.test(n) && n !== 'plugCap' && n !== 'chainFrontSprocket'))).toEqual([]);
  });

  it('shows the points once the cover and its boss and screws are off', () => {
    const cover = on('magnetoCover');
    cover.visible = false;
    expect(unseenParts(model, ['pointsPlate', 'pointsScrew'])).toEqual([]);
    cover.visible = true;
    for (const n of ['magnetoCoverBoss', 'magnetoCoverScrew0', 'magnetoCoverScrew1', 'magnetoCoverScrew2']) expect(on(n).parent.name, n).toBe('magnetoCover');
  });

  it('keeps what the game moves apart from what it is merged with, and moves its choke, its tickler and its spark lever', () => {
    for (const n of ['chokeLever', 'fuelTap', 'dash', 'handlebars', 'kickStart', 'advanceLever', 'advanceArm', 'tickler', 'lightsRocker', 'points', 'stand']) expect(on(n).userData.keep, n).toBe(true);
    expect(on('chokeLever').userData.travel).toBe(0.07);
    expect(on('tickler').userData.travel).toBe(0.012);
    expect(Number.isFinite(on('kickStart').userData.restAngle)).toBe(true);
  });

  it('shows you its grips, its speedo, its lights switch, its spark lever and its cap from the seat', () => {
    const solid = [];
    model.traverseVisible((o) => { if (o.isMesh) solid.push(o); });
    const eye = on('cameraAnchor').getWorldPosition(new THREE.Vector3());
    for (const n of ['gripLeft', 'gripRight', 'dash', 'lightsRocker', 'advanceLever', 'tankCap', 'throttleHousing']) {
      const mine = new Set();
      on(n).traverse((o) => { if (o.isMesh) mine.add(o); });
      let seen = 0;
      for (const m of mine) {
        const { position } = m.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          const p = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
          const ray = new THREE.Raycaster(eye, p.clone().sub(eye).normalize(), 0, eye.distanceTo(p) + 0.003);
          if (mine.has(ray.intersectObjects(solid, false)[0]?.object)) seen++;
        }
      }
      expect(seen, n).toBeGreaterThan(3);
    }
  });
});
