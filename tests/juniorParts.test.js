import { JUNIOR_LETTERING } from '../src/vehicle/juniorBars.ts';
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';
import { jobSpec, specProblems } from '../src/workshop/handJob.ts';
import { JOB_KINDS } from '../src/workshop/benchJobs.ts';
import { poseThumbThrottle } from '../src/vehicle/farm300Controls.ts';
import { poseParkBrake, poseSuspension } from '../src/vehicle/quadModel.ts';
import { poseSeat } from '../src/vehicle/underSeat.ts';

// Every part the game finds on the kids' quad by name and what each does (#2336), made and passing on the model before its body was built again from
// photos, as tests/adderParts.test.js does for the Adder, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  // The engine, and what a job by hand works on
  engine: [1, 'shakes and gets hot'], crankcase: [1, 'the bottom of the engine'], cylinder: [1, 'the barrel, and what a job shows'], cylinderHead: [1, 'of it'],
  engineTop: [1, 'the hoist'], sump: [1, 'the jack'], engineMounts: [1, 'the engine out'], drainPlug: [1, 'the oil change'], headNuts: [1, 'the top end'], piston: [1, 'the top end'],
  plugCap: [1, 'the plug'], plugSeat: [1, 'the plug'], carb: [1, 'the carb'], floatBowl: [1, 'the carb'],
  beltCover: [1, 'the drive'], driveBelt: [1, 'the drive'], clutchCover: [1, 'the clutch'], clutchPlates: [1, 'the clutch'], recoilCover: [1, 'the pull start'],
  exhaustTip: [1, 'where the smoke comes out'], silencer: [1, 'comes off'], silencerBaffle: [1, 'comes off with it'], exhaustJoint: [1, 'the blowing joint'],
  chainDrive: [1, 'the chain'], chainFrontSprocket: [1, 'the chain'], chainRearSprocket: [1, 'the chain'], chain: [1, 'hangs as it stretches'], chainGuard: [1, 'comes off'], rearAxle: [1, 'the chain'], chainAdjuster: [1, 'the chain'],
  // Fuel and air
  tankCap: [1, 'filling and dipping it, and the two-stroke oil'], fuelTap: [1, 'on, off and reserve'], fuelTapBody: [1, 'of the tap'], fuelHose: [1, 'from it'], airbox: [1, 'the air filter'], intakeBoot: [2, 'from it, and the one under the seat'],
  sedimentBowl: [1, 'the water in the fuel'], sedimentWater: [1, 'the water in the fuel'], chokeLever: [1, 'the choke'], chokeKnob: [1, 'of it'],
  // Bars
  handlebars: [1, 'steer'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'], dash: [1, 'the key'], dashHousing: [1, 'round it'], podMount: [1, 'the bodged phone or clock'],
  parkBrakeLever: [1, 'squeezes'], parkBrakeCatch: [1, 'shows while the brake is held'],
  thumbHousing: [1, 'of the throttle'], thumbThrottle: [1, 'the throttle'], thumbPad: [1, 'of it'], throttleCable: [1, 'the cable'], brakeCable: [1, 'the cable'], throttleCableLower: [1, 'the cable, down to the carb'], brakeCableLower: [1, 'the cable, back to the drum'],
  // Seat and feet
  seat: [1, 'comes off'], seatUnderside: [1, 'seen with it off'], seatTongue: [2, 'of the seat'], seatCatch: [1, 'lets it go'], seatCatchArm: [1, 'pulls'],
  riderAnchor: [1, 'the seat'], cameraAnchor: [1, 'your eyes'], pillionCameraAnchor: [1, 'your eyes behind'], pegLeft: [1, "the rider's foot"], pegRight: [1, "the rider's foot"],
  // Running gear
  wheel_fl: [1, 'steers and rises'], wheel_fr: [1, 'steers and rises'], wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'],
};

/** Where a mudguard cracks and is tied up (plasticMarks.ts), front left and right, then the back's. */
const MUDGUARDS = ['fender_fl', 'fender_fr', 'fender_rl', 'fender_rr'];

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['asp']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, 0.3, w.z); // where the game stands them
  poseSeat(model, 1); // what is under the seat is made the first time it lifts
  poseSeat(model, 0);
});
const on = (name) => model.getObjectByName(name);
const at = (o) => o.getWorldPosition(new THREE.Vector3());
const middle = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());

describe('every part of the kids\u2019 quad', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
    for (const n of MUDGUARDS) expect(on(n)?.isMesh, n).toBe(true);
  });

  it('has the marks the rest of the game reads off the model, and no lamps', () => {
    for (const k of ['seatLift', 'dash']) expect(model.userData[k], k).toBeTruthy();
    for (const n of ['headlight', 'headlightHousing', 'lightsRocker', 'pillionAnchor', 'pillionSeat']) expect(on(n), n).toBeFalsy();
  });

  it('works its bars: the throttle, the brake and its catch', () => {
    const still = () => ({ thumb: on('thumbThrottle').rotation.x, brake: on('parkBrakeLever').rotation.y });
    poseThumbThrottle(model, 0);
    poseParkBrake(model, 0);
    const rest = still();
    expect(on('parkBrakeCatch').visible).toBe(false);
    poseThumbThrottle(model, 1);
    poseParkBrake(model, 1);
    const worked = still();
    for (const k of Object.keys(rest)) expect(Math.abs(worked[k] - rest[k]), k).toBeGreaterThan(0.0025);
    expect(on('parkBrakeCatch').visible).toBe(true);
    for (const n of ['chokeLever', 'fuelTap']) expect(on(n).userData.keep, n).toBe(true); // Quad moves these, so neither is merged
    poseThumbThrottle(model, 0);
    poseParkBrake(model, 0);
  });

  it('shows you its key from your eye, with nothing in front of it', () => {
    model.userData.dash.update({ ignition: true, running: true, keyOn: true, rpm: 1400, speedMph: 0 });
    model.updateMatrixWorld(true);
    const eye = at(on('cameraAnchor'));
    const solid = [];
    model.traverseVisible((o) => { if (o.isMesh) solid.push(o); });
    const hit = new THREE.Raycaster(eye, middle(on('dash')).sub(eye).normalize()).intersectObjects(solid, false)[0];
    let own = false;
    for (let o = hit.object; o; o = o.parent) own ||= o === on('dash');
    expect(own, `meets ${hit.object.name}`).toBe(true);
  });

  it('lifts its seat off and puts it back', () => {
    model.updateMatrixWorld(true);
    const shut = middle(on('seat'));
    poseSeat(model, 1);
    model.updateMatrixWorld(true);
    expect(middle(on('seat')).x).toBeGreaterThan(shut.x + 0.4);
    expect(on('seatUnderside').visible).toBe(true);
    for (const n of ['seatBattery', 'seatAirBox', 'seatAirBoxLid', 'seatEngineTop']) expect(on(n), n).toBeTruthy(); // what is under it
    poseSeat(model, 0);
    model.updateMatrixWorld(true);
    expect(middle(on('seat')).distanceTo(shut)).toBeLessThan(0.002);
  });

  it('works every one of its controls: the key and the stop knob, the throttle, the brake and its catch, the choke, the tap and the pull start', () => {
    const bars = on('handlebars');
    const run = { keyOn: true };
    const turned = (name) => on(name).rotation.z;
    model.userData.dash.update({ keyOn: false });
    const off = [turned('ignitionKey'), turned('killKnob')];
    model.userData.dash.update(run);
    expect(Math.abs(turned('ignitionKey') - off[0])).toBeCloseTo(Math.PI / 2, 5);
    expect(Math.abs(turned('killKnob') - off[1])).toBeGreaterThan(0.5);
    model.userData.dash.update({ keyOn: false });
    // Each turns about the middle of its own face, so nothing swings out of its housing.
    for (const n of ['ignitionKey', 'killKnob']) expect(on(n).parent, n).toBeTruthy();
    // They are lettered: ENGINE STOP and its three places on the throttle's housing, OFF and ON round the key, and the label by the brake.
    const words = JUNIOR_LETTERING.map((l) => l.opts.text).join(' ');
    for (const w of ['ENGINE', 'STOP', 'RUN', 'OFF', 'ON', 'PARKING BRAKE']) expect(words).toContain(w);
    expect(on('controlLettering').geometry.attributes.position.count).toBeGreaterThanOrEqual(6 * JUNIOR_LETTERING.length);
    // The tap's lever turns where the game turns it, and stays clear of the tank.
    const [tap, tank] = [on('fuelTap'), new THREE.Box3().setFromObject(on('tank'))];
    for (const turn of [0, Math.PI / 2, Math.PI]) {
      tap.rotation.x = turn;
      tap.updateMatrixWorld(true);
      expect(new THREE.Box3().setFromObject(tap).max.y, `the tap at ${turn}`).toBeLessThan(tank.min.y + 0.06);
    }
    tap.rotation.x = 0;
    // No plain box stands in for one: each has many more faces than a box's twelve.
    for (const n of ['thumbHousing', 'killKnob', 'dash', 'fuelTapBody', 'fuelTap', 'chokeKnob', 'parkBrakeLever', 'thumbThrottle', 'recoilCover', 'gripLeft', 'stopCord', 'tankCap']) {
      let faces = 0;
      (on(n) ?? bars).traverse((o) => { if (o.isMesh) faces += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
      expect(faces, n).toBeGreaterThan(80);
    }
  });

  it('has the part every job by hand works on', () => {
    expect(specProblems()).toEqual([]);
    const missing = new Set();
    let jobs = 0;
    for (const job of JOB_KINDS) {
      const spec = jobSpec('asp', job);
      if (!spec) continue;
      jobs += 1;
      for (const a of Object.values(spec.steps)) {
        const p = a && spec.parts[a.on];
        if (p?.node && !p.spot && !on(p.node)) missing.add(p.node);
      }
    }
    expect(jobs).toBe(14);
    expect([...missing].sort()).toEqual(['plasticCrack']); // made in play
  });

  it('has its wheels where the physics has them, and its arms and springs follow them', () => {
    for (const w of layout.wheels) expect(on(w.name).getObjectByName('spin'), w.name).toBeTruthy();
    const rig = model.userData.suspension;
    poseSuspension(model, [0.3, 0.3, 0.3, 0.3]);
    const rest = rig.links.map((l) => l.angle);
    poseSuspension(model, [0.36, 0.36, 0.36, 0.36]);
    for (const [i, l] of rig.links.entries()) expect(Math.abs(l.angle - rest[i]), l.kind).toBeGreaterThan(0.05);
    poseSuspension(model, [0.3, 0.3, 0.3, 0.3]);
  });

  it('shows every one of them from somewhere round it, none buried in its plastics', () => {
    expect(unseenParts(model, Object.keys(PARTS))).toEqual([]);
  });
});
