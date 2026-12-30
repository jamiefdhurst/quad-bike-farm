import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';

// Every part the game finds on the mini moto by name and what it is for (#2338): the list was taken off the model before its body was built again from
// photos, as tests/juniorParts.test.js did for the kids' quad, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  crankcase: [1, 'the bottom of the engine'], cylinder: [1, 'the barrel, and what a job shows'], sump: [1, 'the jack'], engineMounts: [1, 'the engine out'], headNuts: [1, 'the top end'], piston: [1, 'the top end'],
  plugCap: [1, 'the plug'], plugSeat: [1, 'the plug'], carb: [1, 'the carb'], floatBowl: [1, 'the carb'], beltCover: [1, 'the drive'], driveBelt: [1, 'the drive'],
  silencer: [1, 'comes off'], silencerBaffle: [1, 'comes off with it'], exhaustJoint: [1, 'the blowing joint'], exhaustTip: [1, 'where the smoke comes out'], chamber: [1, 'the exhaust'],
  chainDrive: [1, 'the chain'], chainFrontSprocket: [1, 'the chain'], chainRearSprocket: [1, 'the chain'], chain: [1, 'hangs as it stretches'], chainGuard: [1, 'the chain'], rearAxle: [1, 'the chain'], chainAdjuster: [1, 'the chain'],
  tank: [1, 'the fuel'], tankCap: [1, 'filling and dipping it, and the two-stroke oil'], fuelTap: [1, 'on, off and reserve'], fuelTapBody: [1, 'of the tap'], fuelHose: [1, 'from it'], airbox: [1, 'the air filter'], airFilter: [1, 'the air filter'],
  intakeBoot: [1, 'from it'], chokeLever: [1, 'the choke'], chokeKnob: [1, 'of it'],
  handlebars: [1, 'steer'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'], dash: [1, 'the key'], dashHousing: [1, 'round it'], podMount: [1, 'the bodged phone or clock'], throttleCable: [1, 'the cable'],
  seat: [1, 'yours'], riderAnchor: [1, 'the seat'], cameraAnchor: [1, 'your eyes'], pillionCameraAnchor: [1, 'your eyes behind'], pegLeft: [1, "the rider's foot"], pegRight: [1, "the rider's foot"],
  wheel_fl: [1, 'steers and rises'], wheel_rl: [1, 'rises'], spin: [2, 'turns with the road'], brakeCaliper: [2, 'the brakes'], frontFender: [1, 'turns with the wheel'], tail: [1, 'the rear mudguard'],
};

let model;
beforeAll(async () => {
  let layout;
  [{ model, layout }] = await buildAllModels(['tz65']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, 0.22, w.z); // where the game stands them
  model.updateMatrixWorld(true);
});
const on = (name) => model.getObjectByName(name);

describe('every part of the mini moto', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
  });

  it('can be seen from somewhere round it, but for the baffle down the silencer’s end', () => {
    expect(unseenParts(model, Object.keys(PARTS).filter((n) => n !== 'silencerBaffle'))).toEqual([]);
    const tip = on('silencerBaffle');
    const mid = new THREE.Box3().setFromObject(tip).getCenter(new THREE.Vector3());
    const back = on('exhaustTip').getWorldPosition(new THREE.Vector3());
    const way = mid.clone().sub(back).normalize();
    const solid = [];
    model.traverseVisible((o) => { if (o.isMesh) solid.push(o); });
    expect(new THREE.Raycaster(back.clone().addScaledVector(way, -0.5), way).intersectObjects(solid, false)[0].object.name).toBe('silencerBaffle');
  });

  it('works its key, its choke and its tap, and shows you each control on the bars from the seat', () => {
    const key = on('ignitionKey');
    model.userData.dash.update({ keyOn: false });
    const off = key.rotation.z;
    model.userData.dash.update({ keyOn: true });
    expect(Math.abs(key.rotation.z - off)).toBeCloseTo(Math.PI / 2, 5);
    model.userData.dash.update({ keyOn: false });
    for (const n of ['chokeLever', 'fuelTap', 'dash', 'handlebars']) expect(on(n).userData.keep, n).toBe(true); // Quad moves these, so none is merged
    const solid = [];
    model.traverseVisible((o) => { if (o.isMesh) solid.push(o); });
    const eye = on('cameraAnchor').getWorldPosition(new THREE.Vector3());
    for (const n of ['stopButton', 'ignitionKey', 'gripLeft', 'gripRight', 'numberPlate', 'tankCap']) {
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
