import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';
import { jobSpec, specProblems } from '../src/workshop/handJob.ts';
import { JOB_KINDS } from '../src/workshop/benchJobs.ts';
import { poseBarPod, poseThumbThrottle } from '../src/vehicle/farm300Controls.ts';
import { poseParkBrake, setHeadlights, setTaillights, poseSuspension } from '../src/vehicle/quadModel.ts';
import { poseSeat } from '../src/vehicle/underSeat.ts';

// Every part the game finds on the Hornet by name and what each does (#2334), made and passing on the model before its body was built again from
// photos, as tests/quadParts.test.js does for the Farm 300, the Bruin and the RB300, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  // The engine, and what a job by hand works on
  engine: [1, 'shakes and gets hot'], crankcase: [1, 'the bottom of the engine'], cylinder: [1, 'the barrel, and what a job shows'], cylinderHead: [1, 'what a job shows'],
  engineTop: [1, 'the hoist'], sump: [1, 'the jack'], engineMounts: [1, 'the engine out'], drainPlug: [1, 'the oil change'], headNuts: [1, 'the top end'], piston: [1, 'the top end'],
  plugCap: [1, 'the plug'], plugSeat: [1, 'the plug'], carb: [1, 'the carb'], floatBowl: [1, 'the carb'], intakeBoot: [2, 'the split boot, and what is drawn of it under the seat'], airbox: [1, 'the filter'],
  beltCover: [1, 'the drive'], driveBelt: [1, 'the drive'], clutchCover: [1, 'the clutch'], clutchPlates: [1, 'the clutch'],
  exhaustTip: [1, 'where the smoke comes out'], silencer: [1, 'comes off'], silencerTip: [1, 'comes off with it'], silencerBaffle: [1, 'comes off with it'], exhaustJoint: [1, 'the blowing joint'],
  chainDrive: [1, 'the chain'], chainFrontSprocket: [1, 'the chain'], chainRearSprocket: [1, 'the chain'], chain: [1, 'hangs as it stretches'], chainGuard: [1, 'comes off'], rearAxle: [1, 'the chain'], chainAdjuster: [1, 'the chain'],
  // Fuel
  tank: [1, 'what a girl warms her hands by, and the dip'], tankCap: [1, 'filling and dipping it, and the two-stroke oil'], fuelTap: [1, 'on, off and reserve'], fuelTapBody: [1, 'of the tap'],
  sedimentBowl: [1, 'the water in the fuel'], sedimentWater: [1, 'the water in the fuel'], fuelHose: [1, 'from the tap to the carb'], chokeLever: [1, 'the choke'], chokeKnob: [1, 'of it'],
  // Bars
  handlebars: [1, 'steer'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'], dash: [1, 'the key'], dashHousing: [1, 'round the key'], podMount: [1, 'the bodged phone or clock'],
  parkBrakeLever: [1, 'squeezes'], parkBrakeCatch: [1, 'shows while the brake is held'], lightsSwitchHousing: [1, 'of the switch'], lightsRocker: [1, 'the lights'], lightsRockerCap: [1, 'of it'],
  switchKey: [1, 'turns'], engineStop: [1, 'goes with the key'], kickStart: [1, 'kicked to start it'], kickFoot: [1, 'of it'], thumbHousing: [1, 'of the throttle'], thumbThrottle: [1, 'the throttle'], thumbPad: [1, 'of it'], throttleCable: [1, 'the cable'], brakeCable: [1, 'the cable'], throttleCableLower: [1, 'the cable'], brakeCableLower: [1, 'the cable'],
  // Seats and feet
  seat: [1, 'comes off'], seatUnderside: [1, 'seen with it off'], seatTongue: [2, 'of the seat'], seatCatch: [1, 'lets it go'], seatCatchArm: [1, 'pulls'], pillionSeat: [1, "a girl's seat"], grabStrap: [1, 'her hands'],
  pillionGripLeft: [1, 'a hand'], pillionGripRight: [1, 'a hand'], riderAnchor: [1, 'the seat'], pillionAnchor: [1, "a girl's seat"], cameraAnchor: [1, 'your eyes'], pillionCameraAnchor: [1, 'your eyes behind'],
  footL_pillionAnchor: [1, 'a foot'], footR_pillionAnchor: [1, 'a foot'], footL_pillionAnchor_sideL: [1, 'a foot'], footR_pillionAnchor_sideL: [1, 'a foot'], footL_pillionAnchor_sideR: [1, 'a foot'], footR_pillionAnchor_sideR: [1, 'a foot'],
  pegLeft: [1, "the rider's foot"], pegRight: [1, "the rider's foot"],
  // Lamps and running gear
  headlight: [1, 'the lamp'], headlightBeam: [1, 'its beam'], headlightHalo: [1, 'its glow'], taillightHalo: [1, 'its glow'], decals: [1, "the maker's name, the model's and the warnings"], padName: [1, 'the name on the pad'],
  wheel_fl: [1, 'steers and rises'], wheel_fr: [1, 'steers and rises'], wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'],
};

/** Where a mudguard cracks and is tied up (plasticMarks.ts), front left and right, then the back's. */
const MUDGUARDS = ['fender_fl', 'fender_fr', 'fender_rl', 'fender_rr'];

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['hornet']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, 0.3, w.z); // where the game stands them
  poseSeat(model, 1); // what is under the seat is made the first time it lifts
  poseSeat(model, 0);
});
const on = (name) => model.getObjectByName(name);
const at = (o) => o.getWorldPosition(new THREE.Vector3());
const middle = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());

describe('every part of the Hornet', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
    for (const n of MUDGUARDS) expect(on(n)?.isMesh, n).toBe(true);
  });

  it('has the marks the rest of the game reads off the model', () => {
    for (const k of ['lensMaterial', 'tailMaterial', 'tailHalos', 'beams', 'beamMaterial', 'haloMaterial', 'seatLift', 'dash']) expect(model.userData[k], k).toBeTruthy();
  });

  it('works its bars: the lights, the throttle, the brake and its catch', () => {
    const still = () => ({ lights: on('lightsRocker').rotation.x, thumb: on('thumbThrottle').rotation.x, brake: on('parkBrakeLever').rotation.y });
    poseBarPod(model, { lights: 'off' });
    poseThumbThrottle(model, 0);
    poseParkBrake(model, 0);
    const rest = still();
    expect(on('parkBrakeCatch').visible).toBe(false);
    poseBarPod(model, { lights: 'low' });
    poseThumbThrottle(model, 1);
    poseParkBrake(model, 1);
    const worked = still();
    for (const k of Object.keys(rest)) expect(Math.abs(worked[k] - rest[k]), k).toBeGreaterThan(0.0025);
    expect(on('parkBrakeCatch').visible).toBe(true);
    for (const n of ['chokeLever', 'fuelTap']) expect(on(n).userData.keep, n).toBe(true); // Quad moves these, so none is merged
    poseBarPod(model, {});
    poseThumbThrottle(model, 0);
    poseParkBrake(model, 0);
  });

  it("shows you its key from your eye, with nothing in front of it", () => {
    model.userData.dash.update({ ignition: true, running: true, keyOn: true, rpm: 1400, speedMph: 0 });
    model.updateMatrixWorld(true);
    const faces = [];
    model.userData.dash.group.traverse((o) => { if (o.isMesh && o.material.map) faces.push(o); });
    expect(faces).toHaveLength(1);
    const eye = at(on('cameraAnchor'));
    const solid = [];
    model.traverseVisible((o) => { if (o.isMesh && !/beam|halo/i.test(o.name)) solid.push(o); });
    const hit = new THREE.Raycaster(eye, middle(faces[0]).sub(eye).normalize()).intersectObjects(solid, false)[0];
    expect(hit?.object === faces[0], `meets ${hit?.object.name}`).toBe(true);
  });

  it('lifts its seat off, the pad on its tail with it, and puts it back', () => {
    model.updateMatrixWorld(true);
    const shut = middle(on('seat'));
    poseSeat(model, 1);
    model.updateMatrixWorld(true);
    expect(middle(on('seat')).x).toBeGreaterThan(shut.x + 0.4);
    expect(on('pillionSeat').parent).toBe(on('seat'));
    expect(on('seatUnderside').visible).toBe(true);
    for (const n of ['seatBattery', 'seatAirBox', 'seatAirBoxLid', 'seatEngineTop']) expect(on(n), n).toBeTruthy(); // what is under it
    poseSeat(model, 0);
    model.updateMatrixWorld(true);
    expect(middle(on('seat')).distanceTo(shut)).toBeLessThan(0.002);
  });

  it('lights one headlamp in the middle, that turns with the bars, and a tail lamp', () => {
    model.updateMatrixWorld(true);
    expect(on('handlebars').getObjectByName('headlight')).toBeTruthy();
    expect(middle(on('headlight')).x).toBeCloseTo(0, 2);
    expect(middle(on('headlight')).z).toBeGreaterThan(0.45);
    const { lensMaterial, tailMaterial, tailHalos, beams } = model.userData;
    setHeadlights(model, true, 1);
    setTaillights(model, 1);
    expect([lensMaterial.emissive.getHex() !== 0, tailMaterial.emissive.getHex() !== 0, beams[0].visible]).toEqual([true, true, true]);
    expect(at(tailHalos[0]).z).toBeLessThan(-0.8);
    expect(at(tailHalos[0]).x).toBeCloseTo(0, 2);
    setHeadlights(model, false);
    setTaillights(model, 0);
    expect(lensMaterial.emissive.getHex()).toBe(0);
  });

  it('has the part every job by hand works on', () => {
    expect(specProblems()).toEqual([]);
    const missing = new Set();
    let jobs = 0;
    for (const job of JOB_KINDS) {
      const spec = jobSpec('hornet', job);
      if (!spec) continue;
      jobs += 1;
      for (const a of Object.values(spec.steps)) {
        const p = a && spec.parts[a.on];
        if (p?.node && !p.spot && !on(p.node)) missing.add(p.node);
      }
    }
    expect(jobs).toBe(17);
    expect([...missing].sort()).toEqual(['plasticCrack', 'spotLamp', 'spotStalks']); // made in play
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
    // All but the front sprocket: it turns inside the cover the photos have over it, whose slots show the chain going in.
    expect(unseenParts(model, Object.keys(PARTS))).toEqual(['chainFrontSprocket']);
  });
});
