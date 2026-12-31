import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';
import { AG_WHEELS } from '../src/vehicle/shepherdBody.ts';

// Every part the game finds on the farm bike by name and what it is for (#2339): the list was taken off the model before its body was built again from
// photos, as tests/ploverParts.test.js did for the old bike, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  crankcase: [1, 'the bottom of the engine'], generatorCover: [1, 'the generator behind it'], clutchCover: [1, 'the clutch'], clutchPlates: [1, 'the clutch'], dipstickLoop: [1, 'the oil'], sump: [1, 'the jack and the drain'], engineMounts: [1, 'the engine out'],
  tappetCovers: [1, 'the valves'], valveAdjusters: [1, 'the valves'], crankNut: [1, 'the valves'], plugCap: [1, 'the plug, pulled off by hand'], plugSeat: [1, 'the plug'],
  carb: [1, 'the carb'], floatBowl: [1, 'the carb'], airHose: [1, 'the air jobs'], airFilter: [1, 'the air jobs'], intakeBoot: [1, 'the air jobs'], chokeLever: [1, 'the choke'], chokeKnob: [1, 'of it'],
  battery: [1, 'the battery'], batteryRed: [1, 'its terminal'], batteryBlack: [1, 'its terminal'], batteryHoldDown: [1, 'its bar'],
  kickStart: [1, 'starts it'], kickRubber: [1, 'under your foot'], exhaustPipe: [1, 'the exhaust'], exhaustFlange: [1, 'the exhaust'], exhaustJoint: [1, 'the blowing joint'],
  silencer: [1, 'comes off'], silencerTip: [1, 'comes off with it'], silencerBaffle: [1, 'comes off with it'], heatShield: [1, 'over the pipe'], exhaustTip: [1, 'where the smoke comes out'],
  chainDrive: [1, 'the chain'], chainFrontSprocket: [1, 'the chain'], chainRearSprocket: [1, 'the chain'], chain: [1, 'hangs as it stretches'], chainGuard: [1, 'comes off'], rearAxle: [1, 'the chain'], chainAdjuster: [1, 'the chain'],
  tank: [1, 'the fuel'], tankCap: [1, 'filling and dipping it'], sidePanel: [2, 'the paint under the seat'], badge: [2, "the maker's"], fuelTap: [1, 'on, off and reserve'], fuelTapBody: [1, 'of the tap'], fuelHose: [1, 'from it, drained by hand'],
  handlebars: [1, 'steer'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'], handGuard: [2, 'round the levers'], dash: [1, 'the speedo and the key'], dashHousing: [1, 'round it'], podMount: [2, 'the bodged phone or clock'],
  throttleHousing: [1, 'the throttle'], throttleCable: [1, 'the cable'], clutchCable: [1, 'the cable'], brakeCable: [1, 'the cable, and the seized brake'],
  headlight: [1, 'lights up'], lampShell: [1, 'round it'], tailLight: [1, 'lights up'], tailHousing: [1, 'round it'], numberPlate: [1, 'where one would go'], mudFlap: [1, 'behind the back wheel'], twine: [1, 'tied on the rack'],
  seat: [1, 'yours'], pillionSeat: [1, 'hers'], grabStrap: [1, 'what she holds'], pillionGripLeft: [1, 'a hand on it'], pillionGripRight: [1, 'a hand on it'],
  riderAnchor: [1, 'the seat'], pillionAnchor: [1, 'the seat behind'], cameraAnchor: [1, 'your eyes'], pillionCameraAnchor: [1, 'your eyes behind'],
  pegLeft: [1, "the rider's foot"], pegRight: [1, "the rider's foot"], passengerPegLeft: [1, "the passenger's foot"], passengerPegRight: [1, "the passenger's foot"],
  wheel_fl: [1, 'steers and rises'], wheel_rl: [1, 'rises'], spin: [2, 'turns with the road'], hubDrum: [2, 'the brake'], brakePlate: [2, 'the brake'], frontFender: [1, 'turns with the bars'], rearFender: [1, 'over the back wheel'],
};
/** What is behind something until a job takes it off, or down inside another. */
const HIDDEN = /^(silencerBaffle|clutchPlates|chain|chainDrive|chainAdjuster|chain(Front|Rear)Sprocket|plugCap)$/;

let model;
beforeAll(async () => {
  let layout;
  [{ model, layout }] = await buildAllModels(['shepherd']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, AG_WHEELS.radius, w.z); // where the bench stands them
  model.updateMatrixWorld(true);
});
const on = (name) => model.getObjectByName(name);

describe('every part of the farm bike', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
  });

  it('can be seen from somewhere round it, but for the chain in its case and the plug’s cap up under the tank', () => {
    expect(unseenParts(model, Object.keys(PARTS).filter((n) => !HIDDEN.test(n)))).toEqual([]);
  });

  it('keeps what the game moves apart from what it is merged with, and moves its choke and its kickstart', () => {
    for (const n of ['chokeLever', 'fuelTap', 'dash', 'handlebars', 'kickStart']) expect(on(n).userData.keep, n).toBe(true);
    expect(on('chokeLever').userData.travel).toBeGreaterThan(0.02);
    expect(Number.isFinite(on('chokeLever').userData.baseY)).toBe(true);
    expect(Number.isFinite(on('kickStart').userData.restAngle)).toBe(true);
  });

  it('shows you its grips, its speedo, its cap and its throttle from the seat', () => {
    const solid = [];
    model.traverseVisible((o) => { if (o.isMesh) solid.push(o); });
    const eye = on('cameraAnchor').getWorldPosition(new THREE.Vector3());
    for (const n of ['gripLeft', 'gripRight', 'dash', 'tankCap', 'throttleHousing']) {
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

  it('keeps its chain inside its case however slack it is, and shows it hanging with its toothed sprockets once the case is off', () => {
    const drive = model.getObjectByName('chainDrive').userData.drive;
    const guard = model.getObjectByName('chainGuard');
    const teeth = () => drive.rear.geometry.attributes.position.count;
    const low = () => { model.updateMatrixWorld(true); return [drive.chain, guard].map((o) => new THREE.Box3().setFromObject(o, true).min.y); };
    const plain = teeth();
    for (const wear of [{ slack: 1, hook: 1, off: false, dry: 0 }, { slack: 1, hook: 0, off: true, dry: 0 }]) {
      guard.visible = true;
      drive.set(wear);
      const [chain, bottom] = low();
      expect(chain).toBeGreaterThan(bottom);
      expect(teeth()).toBe(plain);
      guard.visible = false;
      drive.set(wear);
      expect(low()[0]).toBeLessThan(bottom); // it hangs below where the case was
      expect(teeth()).toBeGreaterThan(plain);
    }
    guard.visible = true;
    drive.set({ slack: 0, hook: 0, off: false, dry: 0 });
  });
});
