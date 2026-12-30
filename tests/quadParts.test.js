import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { jobSpec, specProblems } from '../src/workshop/handJob.ts';
import { JOB_KINDS } from '../src/workshop/benchJobs.ts';
import { EXTRA_SPECS, QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { POD, poseBarPod, poseThumbThrottle } from '../src/vehicle/farm300Controls.ts';
import { poseRangeLever } from '../src/vehicle/bruinControls.ts';
import { poseParkBrake, setHeadlights, setTaillights, poseSuspension } from '../src/vehicle/quadModel.ts';
import { poseSeat } from '../src/vehicle/underSeat.ts';
import { quadLayout } from '../src/vehicle/quadPhysics.ts';
import { DEFAULT_VEHICLE_PARAMS } from '../src/vehicle/vehicleParams.ts';
import { unseenParts } from './helpers/seenParts.js';
import { openTubeEnds, tubeEnds } from './helpers/tubeEnds.js';

// Every part the game finds on the Farm 300 (#2331), the Bruin (#2332) and the RB300 (#2333) by name and what each does, made and passing on each model before its body
// was built again from photos, so that nothing it had was lost in the rebuild. The plastics' own names are in PLASTICS, as only their looks matter.

/** What the Farm 300 has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  // The engine, and what a job by hand works on
  engine: [1, 'shakes and gets hot'], crankcase: [1, 'the bottom of the engine'], cylinder: [1, 'the barrel, and what a job shows'],
  cylinderHead: [1, 'what a job shows'], engineTop: [1, 'the hoist'], sump: [1, 'the jack'], engineMounts: [1, 'the engine out'],
  drainPlug: [1, 'the oil change'], dipstickLoop: [1, 'the oil check'], tappetCovers: [1, 'the valves'], valveAdjusters: [1, 'the valves'],
  crankNut: [1, 'the valves'], headNuts: [1, 'the top end'], piston: [1, 'the top end'], plugCap: [1, 'the plug'], plugSeat: [1, 'the plug'],
  carb: [1, 'the carb'], floatBowl: [1, 'the carb'], beltCover: [1, 'the drive'], driveBelt: [1, 'the drive'], clutchCover: [1, 'the clutch'],
  clutchPlates: [1, 'the clutch'], exhaustTip: [1, 'where the smoke comes out'], silencer: [1, 'comes off'], silencerTip: [1, 'comes off with it'],
  silencerBaffle: [1, 'comes off with it'], silencerShield: [1, 'comes off with it'], exhaustJoint: [1, 'the blowing joint'],
  // Fuel
  tank: [1, 'what a girl warms her hands by, and the dip'], tankCap: [1, 'filling and dipping it'], fuelTap: [1, 'on, off and reserve'],
  fuelTapBody: [1, 'of the tap'], sedimentBowl: [1, 'the water in the fuel'], sedimentWater: [1, 'the water in the fuel'],
  // Bars
  handlebars: [1, 'steer'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'], dash: [1, 'the dials'],
  dashHousing: [1, 'round the dials'], podMount: [1, 'the bodged phone or clock'], parkBrakeLever: [1, 'squeezes'], parkBrakeSlot: [1, 'of the catch'],
  parkBrakeCatch: [1, 'shows while the brake is held'], controlPod: [1, 'the switches'], podBody: [1, 'of the pod'], podLabels: [1, 'of the pod'],
  lightsRocker: [1, 'the lights'], lightsRockerCap: [1, 'of it'], beamRocker: [1, 'high and low'], beamRockerCap: [1, 'of it'],
  stopRocker: [1, 'run and off'], startButton: [1, 'the starter'], chokePlate: [1, 'of the choke'], chokeSlot: [1, 'of the choke'],
  chokeLever: [1, 'the choke'], chokeLeverKnob: [1, 'of it'], driveSwitchHousing: [1, 'of the switch'], driveSwitchRocker: [1, '2WD and 4WD'],
  driveSwitchRockerCap: [1, 'of it'], thumbHousing: [1, 'of the throttle'], thumbThrottle: [1, 'the throttle'], thumbPad: [1, 'of it'],
  throttleCable: [1, 'the cable'], brakeCable: [1, 'the cable'], gearLever: [1, 'a toe on it'],
  // Seats, feet and loads
  seat: [1, 'comes off'], seatTape: [1, 'comes off with it'], seatUnderside: [1, 'seen with it off'], seatTongue: [2, 'of the seat'],
  seatCatch: [1, 'lets it go'], seatCatchArm: [1, 'pulls'], pillionSeat: [1, "a girl's seat"], pillionBase: [1, 'what it stands on'],
  pillionGripLeft: [1, 'a hand'], pillionGripRight: [1, 'a hand'], riderAnchor: [1, 'the seat'], pillionAnchor: [1, "a girl's seat"],
  rackAnchor: [1, 'sat on the front rack'], mugAnchor: [1, 'where a mug stands'], cameraAnchor: [1, 'your eyes'], pillionCameraAnchor: [1, 'your eyes behind'],
  footL_pillionAnchor: [1, 'a foot'], footR_pillionAnchor: [1, 'a foot'], footL_pillionAnchor_sideL: [1, 'a foot'],
  footR_pillionAnchor_sideL: [1, 'a foot'], footL_pillionAnchor_sideR: [1, 'a foot'], footR_pillionAnchor_sideR: [1, 'a foot'],
  footwellLeft: [1, "the rider's foot"], footwellRight: [1, "the rider's foot"], frontRackTop: [1, 'where a load is laid'],
  // Lamps and running gear
  headlightLeft: [1, 'a lamp'], headlightRight: [1, 'a lamp'], headlightBeam: [2, 'its beam'], headlightHalo: [2, 'its glow'],
  taillightHalo: [1, 'its glow'], wheel_fl: [1, 'steers and rises'], wheel_fr: [1, 'steers and rises'], wheel_rl: [1, 'rises'],
  wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'], brakeDrum: [2, 'turns in the wheel'], brakePlate: [2, 'stands still behind it'],
};

/** Names something else in the game looks for on its plastics: the neighbour's faded paint, and a passenger's feet on the rear mudguard. */
const PLASTICS = ['frontPanel', 'rearPanel'];

let red;
let blue;
let green;
let silver;
beforeAll(async () => {
  [{ model: red }, { model: blue }, { model: green }, { model: silver }] = await buildAllModels(['farm300', 'bruin', 'rb300', 'ursa']);
});
const get = (name) => red.getObjectByName(name);
const settle = () => red.updateMatrixWorld(true);
const at = (o) => o.getWorldPosition(new THREE.Vector3());
const middle = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());

describe('every part of the Farm 300', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    red.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
    for (const n of PLASTICS) expect(get(n)?.isMesh, n).toBe(true);
  });

  it('shows every one of them from somewhere round it, none buried in its plastics but what is inside something', () => {
    expect(unseenParts(red, Object.keys(PARTS))).toEqual(['brakeDrum', 'carb', 'silencerBaffle']); // inside a wheel, the engine and the silencer
  });

  it('has the marks the rest of the game reads off the model', () => {
    for (const k of ['lensMaterial', 'tailMaterial', 'tailHalos', 'beams', 'beamMaterial', 'haloMaterial', 'seatLift', 'dash', 'touchWear']) {
      expect(red.userData[k], k).toBeTruthy();
    }
  });

  it('works its bars: the lights, high and low, stop, start and choke, the throttle, the brake and its catch', () => {
    const still = () => ({ lights: get('lightsRocker').rotation.x, beam: get('beamRocker').rotation.x, stop: get('stopRocker').rotation.y, start: get('startButton').position.z, thumb: get('thumbThrottle').rotation.x, brake: get('parkBrakeLever').rotation.y });
    poseBarPod(red, { lights: 'off', keyOn: false, cranking: false });
    poseThumbThrottle(red, 0);
    poseParkBrake(red, 0);
    const rest = still();
    expect(get('parkBrakeCatch').visible).toBe(false);
    poseBarPod(red, { lights: 'high', keyOn: true, cranking: true });
    poseThumbThrottle(red, 1);
    poseParkBrake(red, 1);
    const worked = still();
    for (const k of Object.keys(rest)) expect(Math.abs(worked[k] - rest[k]), k).toBeGreaterThan(0.003);
    expect(get('parkBrakeCatch').visible).toBe(true);
    expect(get('chokeLever').userData.baseX).toBeTypeOf('number');
    for (const n of ['chokeLever', 'driveSwitchRocker', 'fuelTap']) expect(get(n).userData.keep, n).toBe(true); // Quad moves these, so none is merged
    poseBarPod(red, {});
    poseThumbThrottle(red, 0);
    poseParkBrake(red, 0);
  });

  it('lifts its seat off, tape and all, and puts it back', () => {
    settle();
    const seat = get('seat');
    const shut = middle(seat);
    poseSeat(red, 1);
    settle();
    expect(middle(seat).x).toBeGreaterThan(shut.x + 0.4); // on the ground at its left
    expect(get('seatTape').parent).toBe(seat);
    expect(get('seatUnderside').visible).toBe(true);
    for (const n of ['seatBattery', 'seatAirBox', 'seatAirBoxLid', 'seatEngineTop']) expect(get(n), n).toBeTruthy(); // what is under it
    poseSeat(red, 0);
    settle();
    expect(middle(seat).distanceTo(shut)).toBeLessThan(0.002);
  });

  it('lights two headlamps, one each side of the nose, and a tail lamp in the middle', () => {
    settle();
    for (const [n, side] of [['headlightLeft', 1], ['headlightRight', -1]]) {
      const lamp = middle(get(n));
      expect(lamp.x * side, n).toBeGreaterThan(0.1);
      expect(lamp.z, n).toBeGreaterThan(0.7);
    }
    const beams = [];
    red.traverse((o) => { if (o.name === 'headlightBeam') beams.push(at(o)); });
    expect(beams.map((b) => Math.sign(b.x)).sort()).toEqual([-1, 1]);
    const { lensMaterial, tailMaterial, tailHalos } = red.userData;
    setHeadlights(red, true, 1);
    setTaillights(red, 1);
    expect([lensMaterial.emissive.getHex() !== 0, tailMaterial.emissive.getHex() !== 0, red.userData.beams[0].visible]).toEqual([true, true, true]);
    expect(at(tailHalos[0]).z).toBeLessThan(-0.85);
    expect(at(tailHalos[0]).x).toBeCloseTo(0, 2);
    setHeadlights(red, false);
    setTaillights(red, 0);
    expect(lensMaterial.emissive.getHex()).toBe(0);
  });

  it('has the part every job by hand works on', () => {
    expect(specProblems()).toEqual([]);
    const missing = new Set();
    let jobs = 0;
    for (const job of JOB_KINDS) {
      const spec = jobSpec('farm300', job);
      if (!spec) continue;
      jobs += 1;
      for (const a of Object.values(spec.steps)) {
        const p = a && spec.parts[a.on];
        if (p?.node && !p.spot && !get(p.node)) missing.add(p.node);
      }
    }
    expect(jobs).toBe(14);
    expect([...missing].sort()).toEqual(['plasticCrack', 'spotLamp', 'spotStalks']); // made in play: spotlamps when they are fitted, a crack when it cracks
  });

  it('has its wheels where the physics has them, and its arms and springs follow them', () => {
    for (const w of quadLayout().wheels) expect(get(w.name).getObjectByName('spin'), w.name).toBeTruthy();
    const rig = red.userData.suspension;
    poseSuspension(red, [0.3, 0.3, 0.3, 0.3]);
    const rest = rig.links.map((l) => l.angle);
    poseSuspension(red, [0.36, 0.36, 0.36, 0.36]);
    for (const [i, l] of rig.links.entries()) expect(Math.abs(l.angle - rest[i]), l.kind).toBeGreaterThan(0.05);
    poseSuspension(red, [0.3, 0.3, 0.3, 0.3]);
  });
});

/** What the Farm 300 has and the Bruin doesn't, and what the Bruin has of its own. */
const NOT_ON_THE_BRUIN = ['seatTape', 'beamRocker', 'beamRockerCap', 'chokePlate', 'chokeSlot', 'gearLever', 'brakeDrum', 'brakePlate'];
const BRUIN_PARTS = {
  ...Object.fromEntries(Object.entries(PARTS).filter(([n]) => !NOT_ON_THE_BRUIN.includes(n))),
  // The coolant job's, water-cooled as it is
  thermostatHousing: [1, 'the coolant'], hoseClip: [1, 'the coolant'], radiatorCap: [1, 'the coolant'],
  // Its own controls: high range and low by your knee, the diff lock on the bars, the switches' second row
  rangeLever: [1, 'high and low range'], rangeLeverMount: [1, 'of it'], rangeGate: [1, 'of it'], rangeGrip: [1, 'of it'], rangeLabels: [1, 'of it'],
  diffLockHousing: [1, 'of the lock'], diffLockButton: [1, 'the diff lock'], podStep: [1, 'of the pod'], podStepLabels: [1, 'of the pod'],
  columnShroud: [1, 'round the column'], tailLamp: [1, 'the tail lamp'], bumperBar: [1, 'the winch and a girl\'s feet'],
  brakeDisc: [2, 'turns in the wheel'], brakeCaliper: [2, 'stands still beside it'], badge: [1, "the maker's"], cowlBadge: [1, "the maker's"], tankDecal: [2, 'its name'], warningDecal: [2, 'its warnings'],
};

describe('every part of the Bruin', () => {
  const on = (name) => blue.getObjectByName(name);

  it('is there, as many as there were', () => {
    const counted = {};
    blue.traverse((o) => { if (BRUIN_PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(BRUIN_PARTS).map(([n, [count]]) => [n, count])));
    for (const n of [...PLASTICS, 'flare_fl', 'flare_fr', 'flare_rl', 'flare_rr']) expect(on(n)?.isMesh, n).toBe(true); // where a mudguard cracks, too
  });

  it('shows every one of them from somewhere round it, none buried in its plastics but what is inside something', () => {
    expect(unseenParts(blue, Object.keys(BRUIN_PARTS))).toEqual(['brakeDisc', 'carb', 'cylinder', 'silencerBaffle']); // inside a wheel, behind the side covers and in the silencer
  });

  it('has the marks the rest of the game reads off the model', () => {
    for (const k of ['lensMaterial', 'tailMaterial', 'tailHalos', 'beams', 'beamMaterial', 'haloMaterial', 'seatLift', 'dash', 'touchWear']) expect(blue.userData[k], k).toBeTruthy();
  });

  it('works its bars and its range lever', () => {
    const still = () => ({ lights: on('lightsRocker').rotation.x, stop: on('stopRocker').rotation.y, start: on('startButton').position.z, thumb: on('thumbThrottle').rotation.x, brake: on('parkBrakeLever').rotation.y, range: on('rangeLever').rotation.x });
    poseBarPod(blue, { lights: 'off', keyOn: false, cranking: false });
    poseThumbThrottle(blue, 0);
    poseParkBrake(blue, 0);
    poseRangeLever(blue, false);
    const rest = still();
    poseBarPod(blue, { lights: 'high', keyOn: true, cranking: true });
    poseThumbThrottle(blue, 1);
    poseParkBrake(blue, 1);
    poseRangeLever(blue, true);
    const worked = still();
    for (const k of Object.keys(rest)) expect(Math.abs(worked[k] - rest[k]), k).toBeGreaterThan(0.0025);
    for (const n of ['chokeLever', 'driveSwitchRocker', 'fuelTap', 'rangeLever']) expect(on(n).userData.keep, n).toBe(true);
    poseBarPod(blue, {});
    poseThumbThrottle(blue, 0);
    poseParkBrake(blue, 0);
    poseRangeLever(blue, false);
  });

  it('lifts its seat off and puts it back', () => {
    blue.updateMatrixWorld(true);
    const shut = middle(on('seat'));
    poseSeat(blue, 1);
    blue.updateMatrixWorld(true);
    expect(middle(on('seat')).x).toBeGreaterThan(shut.x + 0.4);
    expect(on('seatUnderside').visible).toBe(true);
    for (const n of ['seatBattery', 'seatAirBox', 'seatAirBoxLid', 'seatEngineTop']) expect(on(n), n).toBeTruthy();
    poseSeat(blue, 0);
    blue.updateMatrixWorld(true);
    expect(middle(on('seat')).distanceTo(shut)).toBeLessThan(0.002);
  });

  it('lights two headlamps, one each side of the nose, and a tail lamp in the middle', () => {
    blue.updateMatrixWorld(true);
    for (const [n, side] of [['headlightLeft', 1], ['headlightRight', -1]]) {
      const lamp = middle(on(n));
      expect(lamp.x * side, n).toBeGreaterThan(0.1);
      expect(lamp.z, n).toBeGreaterThan(0.7);
    }
    const { lensMaterial, tailMaterial, tailHalos, beams } = blue.userData;
    setHeadlights(blue, true, 1);
    setTaillights(blue, 1);
    expect([lensMaterial.emissive.getHex() !== 0, tailMaterial.emissive.getHex() !== 0, beams[0].visible]).toEqual([true, true, true]);
    expect(at(tailHalos[0]).z).toBeLessThan(-0.85);
    expect(at(tailHalos[0]).x).toBeCloseTo(0, 2);
    setHeadlights(blue, false);
    setTaillights(blue, 0);
    expect(lensMaterial.emissive.getHex()).toBe(0);
  });

  it('has the part every job by hand works on', () => {
    const missing = new Set();
    let jobs = 0;
    for (const job of JOB_KINDS) {
      const spec = jobSpec('bruin', job);
      if (!spec) continue;
      jobs += 1;
      for (const a of Object.values(spec.steps)) {
        const p = a && spec.parts[a.on];
        if (p?.node && !p.spot && !on(p.node)) missing.add(p.node);
      }
    }
    expect(jobs).toBe(15);
    expect([...missing].sort()).toEqual(['plasticCrack', 'spotLamp', 'spotStalks']); // made in play
  });

  it('has its wheels where the physics has them, and its arms and springs follow them', () => {
    for (const w of quadLayout().wheels) expect(on(w.name).getObjectByName('spin'), w.name).toBeTruthy();
    const rig = blue.userData.suspension;
    poseSuspension(blue, [0.3, 0.3, 0.3, 0.3]);
    const rest = rig.links.map((l) => l.angle);
    poseSuspension(blue, [0.36, 0.36, 0.36, 0.36]);
    for (const [i, l] of rig.links.entries()) expect(Math.abs(l.angle - rest[i]), l.kind).toBeGreaterThan(0.05);
    poseSuspension(blue, [0.3, 0.3, 0.3, 0.3]);
  });
});

/** What the Bruin has and the Ursa doesn't: fuel injected, always in four-wheel drive, and no bright winch bar's cowl badge. The list passed on the model it had before it was built again (#2337). */
const NOT_ON_THE_URSA = ['chokeLever', 'chokeLeverKnob', 'fuelTap', 'fuelTapBody', 'sedimentBowl', 'sedimentWater', 'driveSwitchHousing', 'driveSwitchRocker', 'driveSwitchRockerCap', 'diffLockHousing', 'diffLockButton', 'thermostatHousing', 'hoseClip', 'radiatorCap', 'cowlBadge', 'silencerShield'];
const URSA_PARTS = {
  ...Object.fromEntries(Object.entries(BRUIN_PARTS).filter(([n]) => !NOT_ON_THE_URSA.includes(n))),
  grille: [1, 'between the lamps'], nose: [1, 'the panel round it'], tailPanel: [1, 'round the tail lamp'], dealerDecal: [1, 'who lends it'], warningDecal: [1, 'its warnings'], sidePanel: [2, 'the side covers'],
  footL_rackAnchor: [1, 'a foot'], footR_rackAnchor: [1, 'a foot'],
};
/** And what it has only since. */
const URSA_NEW = { keySwitch: 1, ignitionKey: 1, throttleBox: 1, powerSocket: 1, bumper: 1, armBrackets: 1, racks: 1, engineCovers: 1, exhaustPipe: 1, makerDecal: 2, footL_riderAnchor: 1, footR_riderAnchor: 1 };

describe('every part of the Ursa', () => {
  const on = (name) => silver.getObjectByName(name);
  const count = (names) => {
    const counted = {};
    silver.traverse((o) => { if (names.includes(o.name)) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    return counted;
  };

  it('is there, as many as there were', () => {
    expect(count(Object.keys(URSA_PARTS))).toEqual(Object.fromEntries(Object.entries(URSA_PARTS).map(([n, [c]]) => [n, c])));
    for (const n of [...PLASTICS, 'flare_fl', 'flare_fr', 'flare_rl', 'flare_rr']) expect(on(n)?.isMesh, n).toBe(true); // where a mudguard cracks, too
    for (const n of NOT_ON_THE_URSA) expect(on(n), n).toBeUndefined();
  });

  it('has what it was given when it was built again', () => {
    expect(count(Object.keys(URSA_NEW))).toEqual(URSA_NEW);
  });

  it('shows every one of them from somewhere round it, none buried in its plastics but what is inside something', () => {
    expect(unseenParts(silver, [...Object.keys(URSA_PARTS), ...Object.keys(URSA_NEW)])).toEqual(['brakeDisc', 'carb', 'cylinder']); // inside a wheel and behind the side covers
  });

  it('has the marks the rest of the game reads off the model', () => {
    for (const k of ['lensMaterial', 'tailMaterial', 'tailHalos', 'beams', 'beamMaterial', 'haloMaterial', 'seatLift', 'dash', 'touchWear']) expect(silver.userData[k], k).toBeTruthy();
  });

  it('works its bars and its range lever', () => {
    const still = () => ({ lights: on('lightsRocker').rotation.x, stop: on('stopRocker').rotation.y, start: on('startButton').position.z, thumb: on('thumbThrottle').rotation.x, brake: on('parkBrakeLever').rotation.y, range: on('rangeLever').rotation.x });
    const pose = (at) => {
      poseBarPod(silver, at ? { lights: 'high', keyOn: true, cranking: true } : { lights: 'off', keyOn: false, cranking: false });
      poseThumbThrottle(silver, at);
      poseParkBrake(silver, at);
      poseRangeLever(silver, !!at);
    };
    pose(0);
    const rest = still();
    expect(on('parkBrakeCatch').visible).toBe(false);
    pose(1);
    const worked = still();
    expect(on('parkBrakeCatch').visible).toBe(true);
    for (const k of Object.keys(rest)) expect(Math.abs(worked[k] - rest[k]), k).toBeGreaterThan(0.0025);
    expect(on('rangeLever').userData.keep).toBe(true);
    pose(0);
    poseBarPod(silver, {});
  });

  it('lifts its seat off and puts it back', () => {
    silver.updateMatrixWorld(true);
    const shut = middle(on('seat'));
    poseSeat(silver, 1);
    silver.updateMatrixWorld(true);
    expect(middle(on('seat')).x).toBeGreaterThan(shut.x + 0.4);
    expect(on('seatUnderside').visible).toBe(true);
    for (const n of ['seatBattery', 'seatAirBox', 'seatAirBoxLid', 'seatEngineTop']) expect(on(n), n).toBeTruthy();
    poseSeat(silver, 0);
    silver.updateMatrixWorld(true);
    expect(middle(on('seat')).distanceTo(shut)).toBeLessThan(0.002);
  });

  it('lights two headlamps, one each side of the nose, and a tail lamp in the middle', () => {
    silver.updateMatrixWorld(true);
    for (const [n, side] of [['headlightLeft', 1], ['headlightRight', -1]]) {
      const lamp = middle(on(n));
      expect(lamp.x * side, n).toBeGreaterThan(0.1);
      expect(lamp.z, n).toBeGreaterThan(0.7);
    }
    const { lensMaterial, tailMaterial, tailHalos, beams } = silver.userData;
    setHeadlights(silver, true, 1);
    setTaillights(silver, 1);
    expect([lensMaterial.emissive.getHex() !== 0, tailMaterial.emissive.getHex() !== 0, beams[0].visible]).toEqual([true, true, true]);
    expect(at(tailHalos[0]).z).toBeLessThan(-0.85);
    expect(at(tailHalos[0]).x).toBeCloseTo(0, 2);
    setHeadlights(silver, false);
    setTaillights(silver, 0);
    expect(lensMaterial.emissive.getHex()).toBe(0);
  });

  it('has the part every job by hand works on', () => {
    const missing = new Set();
    let jobs = 0;
    for (const job of JOB_KINDS) {
      const spec = jobSpec('ursa', job);
      if (!spec) continue;
      jobs += 1;
      for (const a of Object.values(spec.steps)) {
        const p = a && spec.parts[a.on];
        if (p?.node && !p.spot && !on(p.node)) missing.add(p.node);
      }
    }
    expect(jobs).toBeGreaterThan(12);
    expect([...missing].sort()).toEqual(['plasticCrack', 'spotLamp', 'spotStalks']); // made in play
  });

  it('has its wheels where the physics has them, and its arms and springs follow them', () => {
    for (const w of quadLayout().wheels) expect(on(w.name).getObjectByName('spin'), w.name).toBeTruthy();
    const rig = silver.userData.suspension;
    poseSuspension(silver, [0.3, 0.3, 0.3, 0.3]);
    const rest = rig.links.map((l) => l.angle);
    poseSuspension(silver, [0.36, 0.36, 0.36, 0.36]);
    for (const [i, l] of rig.links.entries()) expect(Math.abs(l.angle - rest[i]), l.kind).toBeGreaterThan(0.05);
    poseSuspension(silver, [0.3, 0.3, 0.3, 0.3]);
  });
});

/** What the Farm 300 has and the RB300 doesn't, and what the RB300 has of its own. */
const NOT_ON_THE_RB300 = ['seatTape', 'beamRocker', 'beamRockerCap', 'driveSwitchHousing', 'driveSwitchRocker', 'driveSwitchRockerCap', 'gearLever', 'brakeDrum', 'brakePlate'];
const RB300_PARTS = {
  ...Object.fromEntries(Object.entries(PARTS).filter(([n]) => !NOT_ON_THE_RB300.includes(n))),
  engineStop: [1, 'of the stop switch'], speedoBracket: [1, 'what the speedo stands on'], barClamp: [1, 'holds the bars'], speedoCable: [1, 'the cable'],
  footL_rackAnchor: [1, 'a foot'], footR_rackAnchor: [1, 'a foot'],
  // The guard, and the winch that lifts the snow blade
  cageLoop: [1, 'the guard'], grille: [1, 'between the lamps'], badge: [1, "the maker's"], winchUnit: [1, 'the winch'], winchDrum: [1, 'of it'], winchMotor: [1, 'of it'], winchRopeOut: [1, 'of it'],
  winchHook: [1, 'what is carried off'], winchFairlead: [1, 'where the rope comes out'], winchSideLeft: [1, 'its housing'], winchSideRight: [1, 'its housing'], fairleadPlate: [1, 'of it'], fairleadRoller: [4, 'of it'],
  // The back
  tailLamp: [2, 'a tail lamp'], taillightHalo: [2, 'its glow'], hitchPlate: [1, 'the hitch'], drawbar: [1, 'the hitch'], drawbarHole: [1, 'the hitch'], hitchPin: [1, 'the hitch'],
  // Its lettering and its age
  tankDecal: [2, 'its name'], nickDecal: [2, 'its other name'], warningDecal: [2, 'its warnings'], mudguardCrack: [1, 'its age'], mudguardTies: [1, 'its age'], oilWeep: [4, 'its age'],
};

describe('every part of the RB300', () => {
  const on = (name) => green.getObjectByName(name);

  it('is there, as many as there were', () => {
    const counted = {};
    green.traverse((o) => { if (RB300_PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(RB300_PARTS).map(([n, [count]]) => [n, count])));
    for (const n of [...PLASTICS, 'flare_fl', 'flare_fr', 'flare_rl', 'flare_rr']) expect(on(n)?.isMesh, n).toBe(true); // where a mudguard cracks, too
  });

  it('has the marks the rest of the game reads off the model', () => {
    for (const k of ['lensMaterial', 'tailMaterial', 'tailHalos', 'beams', 'beamMaterial', 'haloMaterial', 'seatLift', 'dash', 'touchWear']) expect(green.userData[k], k).toBeTruthy();
  });

  it('works its bars: the lights, stop, start, the throttle, the brake and its catch', () => {
    const still = () => ({ lights: on('lightsRocker').rotation.y, stop: on('stopRocker').rotation.y, start: on('startButton').position.z, thumb: on('thumbThrottle').rotation.x, brake: on('parkBrakeLever').rotation.y });
    poseBarPod(green, { lights: 'off', keyOn: false, cranking: false });
    poseThumbThrottle(green, 0);
    poseParkBrake(green, 0);
    const rest = still();
    expect(on('parkBrakeCatch').visible).toBe(false);
    poseBarPod(green, { lights: 'high', keyOn: true, cranking: true });
    poseThumbThrottle(green, 1);
    poseParkBrake(green, 1);
    const worked = still();
    for (const k of Object.keys(rest)) expect(Math.abs(worked[k] - rest[k]), k).toBeGreaterThan(0.0025);
    expect(on('parkBrakeCatch').visible).toBe(true);
    for (const n of ['chokeLever', 'fuelTap']) expect(on(n).userData.keep, n).toBe(true); // Quad moves these, so none is merged
    poseBarPod(green, {});
    poseThumbThrottle(green, 0);
    poseParkBrake(green, 0);
  });

  it("shows you its speedo's face from your eye, with nothing in front of it, once the key is on", () => {
    const { dash } = green.userData;
    dash.update({ ignition: true, running: true, keyOn: true, rpm: 1400, speedMph: 0, tripMiles: 0, odoMiles: 4127, hours: 812 });
    green.updateMatrixWorld(true);
    const faces = [];
    dash.group.traverse((o) => { if (o.isMesh && o.material.map) faces.push(o); });
    expect(faces).toHaveLength(1);
    const eye = at(on('cameraAnchor'));
    const solid = [];
    green.traverseVisible((o) => { if (o.isMesh && !/beam|halo/i.test(o.name)) solid.push(o); });
    const centre = middle(faces[0]);
    for (const [x, y] of [[0, 0], [-0.025, 0], [0.025, 0], [0, 0.025], [0, -0.025]]) {
      const p = centre.clone().add(new THREE.Vector3(x, y, 0));
      const hit = new THREE.Raycaster(eye, p.sub(eye).normalize()).intersectObjects(solid, false)[0];
      expect(hit?.object === faces[0], `${x}, ${y} meets ${hit?.object.name}`).toBe(true);
    }
  });

  it('lifts its seat off and puts it back', () => {
    green.updateMatrixWorld(true);
    const shut = middle(on('seat'));
    poseSeat(green, 1);
    green.updateMatrixWorld(true);
    expect(middle(on('seat')).x).toBeGreaterThan(shut.x + 0.4);
    expect(on('seatUnderside').visible).toBe(true);
    for (const n of ['seatBattery', 'seatAirBox', 'seatAirBoxLid', 'seatEngineTop']) expect(on(n), n).toBeTruthy();
    poseSeat(green, 0);
    green.updateMatrixWorld(true);
    expect(middle(on('seat')).distanceTo(shut)).toBeLessThan(0.002);
  });

  it('lights two headlamps and two tail lamps, one each side', () => {
    green.updateMatrixWorld(true);
    for (const [n, side] of [['headlightLeft', 1], ['headlightRight', -1]]) {
      const lamp = middle(on(n));
      expect(lamp.x * side, n).toBeGreaterThan(0.1);
      expect(lamp.z, n).toBeGreaterThan(0.7);
    }
    const { lensMaterial, tailMaterial, tailHalos, beams } = green.userData;
    setHeadlights(green, true, 1);
    setTaillights(green, 1);
    expect([lensMaterial.emissive.getHex() !== 0, tailMaterial.emissive.getHex() !== 0, beams[0].visible]).toEqual([true, true, true]);
    expect(tailHalos.map((h) => Math.sign(at(h).x)).sort()).toEqual([-1, 1]);
    for (const h of tailHalos) expect(at(h).z).toBeLessThan(-0.8);
    setHeadlights(green, false);
    setTaillights(green, 0);
    expect(lensMaterial.emissive.getHex()).toBe(0);
  });

  it('has the part every job by hand works on', () => {
    const missing = new Set();
    let jobs = 0;
    for (const job of JOB_KINDS) {
      const spec = jobSpec('rb300', job);
      if (!spec) continue;
      jobs += 1;
      for (const a of Object.values(spec.steps)) {
        const p = a && spec.parts[a.on];
        if (p?.node && !p.spot && !on(p.node)) missing.add(p.node);
      }
    }
    expect(jobs).toBeGreaterThan(13);
    expect([...missing].filter((n) => !/^(plasticCrack|spotLamp|spotStalks|blade|snowBlade)/.test(n))).toEqual([]); // made in play
  });

  it('has its wheels where the physics has them, and its arms and springs follow them', () => {
    for (const w of quadLayout().wheels) expect(on(w.name).getObjectByName('spin'), w.name).toBeTruthy();
    const rig = green.userData.suspension;
    poseSuspension(green, [0.3, 0.3, 0.3, 0.3]);
    const rest = rig.links.map((l) => l.angle);
    poseSuspension(green, [0.36, 0.36, 0.36, 0.36]);
    for (const [i, l] of rig.links.entries()) expect(Math.abs(l.angle - rest[i]), l.kind).toBeGreaterThan(0.05);
    poseSuspension(green, [0.3, 0.3, 0.3, 0.3]);
  });

  it('shows every one of them from somewhere round it, none buried in its plastics but what is inside something', () => {
    expect(unseenParts(green, Object.keys(RB300_PARTS))).toEqual(['plugCap', 'silencerBaffle']); // inside the engine and in the silencer
  });
});

// The controls built again from photos (#2366): every one on each quad's bars, and what is worked from the seat beside them, moved as the game
// moves it (quad.ts for those it poses itself), so none is a dummy and none was forgotten.

/** The same everywhere: what is moved, and how the game moves it from one end to the other (`at` 0 or 1). */
const EVERY_QUADS = {
  gripLeft: null, gripRight: null, // a hand's, which don't move
  lightsRocker: (m, at) => poseBarPod(m, { lights: at ? 'high' : 'off' }),
  stopRocker: (m, at) => poseBarPod(m, { keyOn: !!at }),
  startButton: (m, at) => poseBarPod(m, { cranking: !!at }),
  thumbThrottle: (m, at) => poseThumbThrottle(m, at),
  parkBrakeLever: (m, at) => poseParkBrake(m, at),
  fuelTap: (m, at) => { m.getObjectByName('fuelTap').rotation.x = at * Math.PI; },
  ignitionKey: (m, at) => m.userData.dash.update({ keyOn: !!at, speedMph: 0, odoMiles: 0, tripMiles: 0, hours: 0, fuelLevel: 1, reserveLevel: 0.1, gauge: null, rpm: 0 }),
};
const swing = (m, at) => { m.getObjectByName('chokeLever').rotation.x = 0.5 - at * 1.45; };
const CONTROLS_ON = {
  bruin: {
    ...EVERY_QUADS, chokeLever: swing, rangeLever: (m, at) => poseRangeLever(m, !!at),
    driveSwitchRocker: (m, at) => { m.getObjectByName('driveSwitchRocker').rotation.x = 0.35 - at * 0.7; },
    diffLockButton: (m, at) => { const b = m.getObjectByName('diffLockButton'); b.position.y = b.userData.baseY - at * 0.006; },
  },
};

CONTROLS_ON.ursa = { ...EVERY_QUADS, rangeLever: CONTROLS_ON.bruin.rangeLever };
delete CONTROLS_ON.ursa.fuelTap; // fuel injected: no tap, and no choke either

const slideChoke = (m, at) => { const c = m.getObjectByName('chokeLever'); c.position.x = c.userData.baseX - at * POD.slide; };
CONTROLS_ON.rb300 = {
  ...EVERY_QUADS, chokeLever: slideChoke, engineStop: EVERY_QUADS.stopRocker,
  reverseKnob: (m, at) => m.userData.dash.update({ ignition: true, reverse: !!at, neutral: !at, speedMph: 0, odoMiles: 0, tripMiles: 0, hours: 0, fuelLevel: 1, reserveLevel: 0.1, gauge: null, rpm: 0 }),
};

CONTROLS_ON.farm300 = {
  ...EVERY_QUADS, chokeLever: slideChoke, driveSwitchRocker: CONTROLS_ON.bruin.driveSwitchRocker,
  beamRocker: (m, at) => poseBarPod(m, { lights: at ? 'high' : 'low' }),
};

describe.each(Object.keys(CONTROLS_ON))('the controls of the %s, built again from photos', (id) => {
  const model = () => ({ farm300: red, bruin: blue, rb300: green, ursa: silver })[id];
  const corners = (o) => {
    model().updateMatrixWorld(true);
    const all = [];
    o.traverse((m) => { if (m.isMesh) for (let i = 0; i < m.geometry.attributes.position.count; i++) all.push(new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld)); });
    return all;
  };

  it('moves every one of them that moves, by 2.5 mm or more somewhere on it, and puts it back', () => {
    const table = Object.entries(CONTROLS_ON[id]);
    for (const [name, work] of table) {
      const o = model().getObjectByName(name);
      expect(o, name).toBeTruthy();
      if (!work) continue;
      work(model(), 0);
      const rest = corners(o);
      work(model(), 1);
      const worked = corners(o);
      expect(Math.max(...rest.map((p, i) => p.distanceTo(worked[i]))), name).toBeGreaterThan(0.0025);
      work(model(), 0);
      expect(Math.max(...corners(o).map((p, i) => p.distanceTo(rest[i]))), `${name} back`).toBeLessThan(1e-6);
    }
    poseBarPod(model(), {});
  });

  it('shows you each of them from the seat', () => {
    const m = model();
    m.updateMatrixWorld(true);
    const solid = [];
    m.traverseVisible((o) => { if (o.isMesh) solid.push(o); });
    const eye = m.getObjectByName('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const ray = new THREE.Raycaster();
    const hidden = Object.keys(CONTROLS_ON[id]).filter((name) => {
      const mine = new Set();
      m.getObjectByName(name).traverse((o) => { if (o.isMesh) mine.add(o); });
      const points = corners(m.getObjectByName(name));
      const seen = points.filter((p, i) => {
        if (i % 3) return false;
        ray.set(eye, p.clone().sub(eye).normalize());
        ray.far = eye.distanceTo(p) + 0.003;
        return mine.has(ray.intersectObjects(solid, false)[0]?.object);
      });
      return seen.length < 4;
    });
    expect(hidden).toEqual([]);
  });

  it('runs every cable and hose from inside one part to inside another, no cut end to be seen', () => {
    const m = model();
    m.updateMatrixWorld(true);
    const cables = [];
    const solids = [];
    m.traverseVisible((o) => { if (o.isMesh && !o.material.transparent) (/Cable$/.test(o.name) ? cables : solids).push(o); });
    expect(cables.length).toBeGreaterThan(1);
    expect(openTubeEnds(cables, solids)).toEqual([]);
  });
});

describe('what stands on a bare lever\'s perch, and on the fuel tap\'s floor (#2366)', () => {
  /** Whether anything but `mine` covers a point from above, within 20 mm of it. */
  const covered = (quad, mine, point) => {
    const solid = [];
    quad.traverseVisible((o) => { if (o.isMesh && o !== mine && !o.material.transparent) solid.push(o); });
    return new THREE.Raycaster(point.clone().add(new THREE.Vector3(0, 0.02, 0)), new THREE.Vector3(0, -1, 0), 0, 0.02).intersectObjects(solid, false).length > 0;
  };

  it('keeps the RB300\'s levers inside their perches at the pivots, none of the alloy up through the top', () => {
    green.updateMatrixWorld(true);
    const bars = green.getObjectByName('handlebars');
    const alloy = [];
    bars.traverse((o) => { if (o.isMesh && o.material.metalness > 0.6 && new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).x > 0.17) alloy.push(o); });
    expect(alloy.length).toBeGreaterThan(0);
    const bolts = { lock: green.getObjectByName('parkBrakeLever').getWorldPosition(new THREE.Vector3()) };
    const lever = alloy.find((o) => o.parent.name === 'parkBrakeLever' || o.parent.parent?.name === 'parkBrakeLever');
    expect(lever).toBeTruthy();
    const { position: p } = lever.geometry.attributes;
    const corner = (i) => new THREE.Vector3().fromBufferAttribute(p, lever.geometry.index ? lever.geometry.index.getX(i) : i).applyMatrix4(lever.matrixWorld);
    const skin = [];
    for (let i = 0; i < (lever.geometry.index ?? p).count; i += 3) { // each triangle, six to a side
      const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
      for (let u = 0; u <= 6; u++) for (let w = 0; u + w <= 6; w++) skin.push(a.clone().multiplyScalar(1 - (u + w) / 6).addScaledVector(b, u / 6).addScaledVector(c, w / 6));
    }
    let near = 0;
    for (const v of skin) {
      if (Math.hypot(v.x - bolts.lock.x, v.z - bolts.lock.z) > 0.0075) continue;
      near++;
      expect(covered(green, lever, v), v.toArray().map((n) => n.toFixed(4)).join()).toBe(true);
    }
    expect(near).toBeGreaterThan(3);
  });

  it('has nothing of the Bruin\'s side cover through the floor of its tap', () => {
    blue.updateMatrixWorld(true);
    const body = blue.getObjectByName('fuelTapBody');
    const at = body.getWorldPosition(new THREE.Vector3());
    const others = [];
    blue.traverseVisible((o) => { if (o.isMesh && o !== body && !o.material.transparent && o.parent.name !== 'fuelTap') others.push(o); });
    for (let i = 0; i < 24; i++) {
      const [y, z] = [Math.sin(i * 0.2618) * 0.022, Math.cos(i * 0.2618) * 0.022];
      const ray = new THREE.Raycaster(new THREE.Vector3(at.x - 0.02, at.y + y, at.z + z), new THREE.Vector3(1, 0, 0), 0, 0.0199);
      expect(ray.intersectObjects(others, false).map((h) => h.object.name), `${i}`).toEqual([]);
    }
  });
});

describe('every cable and hose on the bars, named or not (#2366)', () => {
  it.each([['bruin', 'buildBruinBars', 'bruinBars'], ['rb300', 'buildRb300Bars', 'rb300Bars'], ['farm300', 'buildFarm300Bars', 'farm300Bars'], ['ursa', 'buildUrsaBars', 'ursaBars']])('of the %s runs from inside one part to inside another', async (id, name, file) => {
    const mats = {};
    const MAT = new Proxy(mats, { get: (_, k) => (mats[k] ??= new THREE.MeshStandardMaterial()) });
    const { bars } = (await import(`../src/vehicle/${file}.ts`))[name](MAT);
    const quad = { farm300: red, bruin: blue, rb300: green, ursa: silver }[id];
    quad.updateMatrixWorld(true);
    quad.getObjectByName('handlebars').matrixWorld.decompose(bars.position, bars.quaternion, bars.scale);
    bars.updateMatrixWorld(true);
    const [tubes, solids] = [[], []];
    bars.traverse((o) => { if (o.isMesh && o.material === mats.rubber && tubeEnds(o).length === 2) { o.name ||= 'a hose'; tubes.push(o); } });
    quad.traverseVisible((o) => { if (o.isMesh && !o.material.transparent) solids.push(o); });
    expect(tubes.length, 'cables and hoses').toBeGreaterThan(2);
    expect(openTubeEnds(tubes, solids)).toEqual([]);
  });
});

describe.each([['bruin', () => blue, 0.99, 'innerWings', 0], ['ursa', () => silver, 0.95, 'noseCover', 0.062]])('the dash of the %s in its cowl', (id, quad, low, cowl, boot) => {
  it('stays with the body as the bars turn, and nothing on them meets it or the cowl at full lock', () => {
    const at = (name) => quad().getObjectByName(name);
    expect(at('handlebars').getObjectByName('dash')).toBeUndefined();
    const lock = [...QUAD_SPECS, ...EXTRA_SPECS].find((s) => s.id === id).vehicle.maxSteerDeg * (Math.PI / 180) * (quad().userData.steerGain ?? 0.85);
    const round = [at(cowl), at('dashHousing')];
    const ray = new THREE.Raycaster();
    for (const turn of [0, lock, -lock]) {
      at('handlebars').rotation.y = turn;
      quad().updateMatrixWorld(true);
      const met = new Set();
      at('handlebars').traverse((m) => {
        if (!m.isMesh) return;
        const v = new THREE.Vector3();
        for (let i = 0; i < m.geometry.attributes.position.count; i++) {
          v.fromBufferAttribute(m.geometry.attributes.position, i).applyMatrix4(m.matrixWorld);
          if (v.y < low || v.y > low + 0.056) continue; // between the cover under the bars and the dash's tub, where the cowl's neck is
          const from = new THREE.Vector3(0, v.y, 0.455);
          if (from.distanceTo(v) < boot) continue; // inside the rubber boot round its column, which is the same all the way round
          ray.set(from, v.clone().sub(from).normalize());
          ray.near = boot;
          ray.far = from.distanceTo(v);
          if (ray.intersectObjects(round, false).length) met.add(`${m.name || m.parent.name} at ${v.toArray().map((n) => n.toFixed(3))}`);
        }
      });
      expect([...met], `turned ${turn.toFixed(2)}`).toEqual([]);
    }
    at('handlebars').rotation.y = 0;
    quad().updateMatrixWorld(true);
  });
});

describe('the grey cover of the farm300', () => {
  it('is as wide for its height as the real one, and clears the loops from the rack and the body at full lock', () => {
    const quad = red;
    const [bars, cover] = ['handlebars', 'dashHousing'].map((n) => quad.getObjectByName(n));
    const pointsOf = (mesh, near) => {
      const { position: p } = mesh.geometry.attributes;
      const [a, b, c, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), []];
      for (let i = 0; i < p.count; i += 3) { // each triangle, five to a side
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, i + k).applyMatrix4(mesh.matrixWorld));
        if (!near(a)) continue;
        for (let u = 0; u <= 4; u++) for (let w = 0; u + w <= 4; w++) out.push(a.clone().multiplyScalar(1 - (u + w) / 4).addScaledVector(b, u / 4).addScaledVector(c, w / 4));
      }
      return out;
    };
    quad.updateMatrixWorld(true);
    // Seen from 25 degrees above, straight on, as photo 8408 is: 1.73 there.
    const seen = pointsOf(cover, (v) => v.z < 0.432).map((v) => [v.x, v.y * Math.cos(0.436) + v.z * Math.sin(0.436)]);
    const span = (k) => Math.max(...seen.map((s) => s[k])) - Math.min(...seen.map((s) => s[k]));
    expect(span(0) / span(1)).toBeGreaterThan(1.6);
    expect(span(0) / span(1)).toBeLessThan(1.8);
    const still = pointsOf(quad.getObjectByName('racks'), (v) => v.y > 0.86 && v.z > 0.4 && v.z < 0.55 && Math.abs(v.x) < 0.14);
    expect(still.length).toBeGreaterThan(50);
    const lock = (QUAD_SPECS.find((s) => s.id === 'farm300').vehicle?.maxSteerDeg ?? DEFAULT_VEHICLE_PARAMS.maxSteerDeg) * (Math.PI / 180) * 0.85;
    for (const turn of [0, lock, -lock]) {
      bars.rotation.y = turn;
      quad.updateMatrixWorld(true);
      const moving = pointsOf(cover, () => true);
      let gap = Infinity;
      for (const p of still) for (const q of moving) gap = Math.min(gap, p.distanceTo(q));
      expect(gap, `turned ${turn.toFixed(2)}`).toBeGreaterThan(0.004);
    }
    bars.rotation.y = 0;
    quad.updateMatrixWorld(true);
  });
});
