import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';
import { poseUtvBed, poseUtvBelts, poseUtvControls, poseUtvDoors } from '../src/vehicle/utvModel.ts';
import { poseBonnet } from '../src/vehicle/engineBay.ts';
import { poseWipers } from '../src/vehicle/wiperModel.ts';
import { setSignalLamps } from '../src/vehicle/quadModel.ts';
import { jobSpec, specProblems } from '../src/workshop/handJob.ts';
import { JOB_KINDS } from '../src/workshop/benchJobs.ts';

// Every part the game finds on the Yak by name and what it is for (#2344): the list was taken off the model before it was built again from photos, as
// tests/carParts.test.js did for the cars, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  // The front, and the bonnet over the cooling
  frontBody: [1, 'the nose the bonnet shuts on'], bonnet: [1, 'lifts on its hinges at the dash'], bonnetSkin: [1, 'its outside'], bonnetCatch: [2, 'hold it shut'], catchLever: [2, 'of a catch'], hoodRib: [4, 'pressed in it'],
  bonnetStay: [1, 'holds it up'], stayRod: [1, 'of the stay'], stayEye: [1, 'of the stay'], stayHook: [1, 'of the stay'],
  bonnetBay: [1, 'drawn with the bonnet up'], radiatorTank: [1, 'the coolant'], radiatorCap: [1, 'the coolant'], hoseClip: [1, 'the coolant'], reserveTank: [1, 'the coolant'], reserveCap: [1, 'the coolant'], masterCylinder: [1, 'the brakes'],
  brakeFluid: [1, 'the brakes'], storageTray: [1, 'under the bonnet'],
  badge: [1, "the maker's, on the nose"], lampHousing: [2, 'round a headlamp'], headlamp: [2, 'light up'], indicator: [2, 'flash'], bumper: [1, 'across the front'], towLoop: [2, 'under the bumper'], flare_front: [2, 'over the front wheels'], flare_rear: [2, 'over the back wheels'],
  // The dash and what is on it
  dashPanel: [1, 'across the cab'], gloveboxLid: [1, 'on the left'], gloveboxHandle: [1, 'of it'], gloveboxWarning: [1, 'the sticker'], grabHandle: [1, 'for the left seat'],
  dash: [1, 'the readings'], dashHousing: [1, 'round them'], ignitionKey: [1, 'turns'], consolePod: [1, 'the switches'],
  driveLever: [1, 'forward and reverse'], driveStalk: [1, 'of it'], driveKnob: [1, 'of it'], gearGate: [1, 'round it'], rangeLever: [1, 'high and low'], rangeStalk: [1, 'of it'], rangeKnob: [1, 'of it'], rangeGate: [1, 'round it'],
  utv_fourWd: [1, 'four-wheel drive'], utv_lock: [1, 'the diff lock'], utv_lights: [1, 'the lights'], utv_tip: [1, 'the bed'], hazardSwitch: [1, 'the hazards'], parkBrakeLever: [1, 'the hand brake'], handbrakeButton: [1, 'of it'],
  steeringColumn: [1, 'holds the wheel'], handlebars: [1, 'the wheel'], hornPad: [1, 'the horn'], wheelBadge: [1, "the maker's"], signalStalk: [1, 'the indicators'], gripLeft: [1, "the driver's left hand"], gripRight: [1, "the driver's right hand"], riderHands: [1, 'your hands'],
  fuelTap: [1, 'posed, not seen'], chokeLever: [1, 'posed, not seen'],
  // The seats and belts
  seatCushion: [1, 'the bench'], seatBack: [1, 'the bench'], riderAnchor: [1, 'your seat'], seatMid: [1, 'a seat'], seatLeft: [1, 'a seat'], cameraAnchor: [1, 'your eyes'], cameraMid: [1, 'your eyes'], cameraLeft: [1, 'your eyes'],
  belt_driver: [1, 'worn or hung up'], belt_mid: [1, 'worn or hung up'], belt_left: [1, 'worn or hung up'], stowed: [3, 'a belt hung up'], worn: [3, 'a belt worn'], beltLoop: [3, 'of a belt'], beltReel: [3, 'of a belt'], beltBuckle: [3, 'of a belt'], beltButton: [3, 'of a belt'],
  battery: [1, 'under the bench'], batteryRed: [1, 'its terminal'], batteryBlack: [1, 'its terminal'], batteryHoldDown: [1, 'its clamp'],
  // The cab
  roof: [1, 'over the seats'], windscreen: [1, 'the glass'], rainGlass: [1, 'where the rain lands'], wiper: [1, 'sweeps it'], wiperArm: [1, 'of it'], wiperBlade: [1, 'of it'], wiperPivot: [1, 'of it'], rearNet: [1, 'behind the seats'],
  mirror_arm: [2, 'on the front posts'], mirrorGlass: [2, 'a live picture'], mirrorHousing: [2, 'round it'], tailPlate: [1, 'the lamps'], tailIndicator: [2, 'flash'], tailLens: [2, 'light up'], tailReverse: [2, 'light up'],
  doorNetLeft: [1, 'swings out'], doorNetRight: [1, 'swings out'], doorNetMesh: [2, 'of a net'], doorNetFrame: [2, 'round a net'], doorLatch: [2, 'of a net'], doorHinge: [4, 'of a net'],
  // The bed and what is under it
  bed: [1, 'tips'], bedFloor: [1, 'of it'], bedFront: [1, 'of it'], bedSide: [2, 'of it'], tailgate: [1, 'drops'], gateSkin: [1, 'of it'], gateHinge: [1, 'of it'], gateLatch: [2, 'of it'], gateBadge: [1, "the maker's"],
  bedSeat: [1, 'a girl sits on the tailgate'], bedProxy: [1, 'what you look at to load it'], bedStrut: [1, 'holds it up'], strutBody: [1, 'of the strut'], strutRod: [1, 'of the strut'], mudGate: [1, 'splashes'], mudBedSide: [2, 'splashes'],
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`bedCargo${i}`, [1, 'something stands there']])),
  bedBay: [1, 'the engine, drawn with the bed up'], rockerCover: [1, 'the valves'], valveAdjusters: [1, 'the valves'], crankNut: [1, 'the valves'], oilFiller: [1, 'the oil'], dipstickLoop: [1, 'the oil'], sump: [1, 'the oil'], engineMounts: [1, 'the engine out'],
  thermostatHousing: [1, 'the coolant'], injectionPump: [1, 'the fuel'], throttleCable: [1, 'the cable'], airCleaner: [1, 'the filter'], airFilter: [1, 'the filter'], cvtCover: [1, 'the belt'], beltCover: [1, 'the belt'], driveBelt: [1, 'the belt'],
  exhaustManifold: [1, 'the exhaust'], fuelFilter: [1, 'the fuel'], waterTrap: [1, 'the fuel'],
  silencer: [1, 'the exhaust'], exhaustJoint: [1, 'the blowing joint'], exhaustTip: [1, 'where the smoke leaves'], hitchPlate: [1, 'the tow bar'], drawbar: [1, 'the tow bar'], hitchBall: [1, 'a trailer goes on it'],
  headlightBeam: [2, "a headlamp's beam"], headlightHalo: [2, "a headlamp's glow"], taillightHalo: [2, "a tail lamp's glow"],
  wheel_fl: [1, 'steers'], wheel_fr: [1, 'steers'], wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'], wheelRim: [4, 'of a wheel'], wheelDisc: [4, 'of a wheel'], wheelHub: [4, 'of a wheel'], wheelNut: [16, 'the wheel nuts'], wheelCap: [4, 'the hubs'],
};
/** What shows only when it is wanted, or never. */
const EDGES_COVERED = /^(bedFloor|bedFront|bedSide|doorNetMesh|mudBedSide|gateBadge|gateHinge|gateSkin|handbrakeButton|mudGate|rearNet|wheelCap|windscreen|wiperPivot)$/; // seen, but by their middles alone
const HIDDEN = /^(fuelTap|chokeLever|riderHands|bedProxy|bedBay|rockerCover|oilFiller|injectionPump|airCleaner|cvtCover|exhaustManifold|dipstickLoop|fuelFilter|waterTrap|bonnetBay|radiatorTank|radiatorCap|reserveTank|reserveCap|masterCylinder|brakeFluid|storageTray|bonnetStay|stay(Rod|Eye|Hook)|worn|strut(Rod|Body)|bedStrut|catch.*|bonnetCatch|.*Beam|.*Halo)$/;

let model;
beforeAll(async () => {
  const [{ model: m, layout }] = await buildAllModels(['yak']);
  model = m;
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, w.radius, w.z);
  poseUtvBed(model, { tip: 1, gate: 1 }); // the engine is built the first time the bed goes up
  poseUtvBed(model, { tip: 0, gate: 0 });
  model.updateMatrixWorld(true);
});
const on = (name) => model.getObjectByName(name);
const middle = (o) => { model.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return b.isEmpty() ? o.getWorldPosition(new THREE.Vector3()) : b.getCenter(new THREE.Vector3()); };

describe('every part of the Yak', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
  });

  it('can be seen from somewhere round it, but for what is hidden until it is wanted', () => {
    expect(unseenParts(model, Object.keys(PARTS).filter((n) => !HIDDEN.test(n) && !EDGES_COVERED.test(n)), { off: 2.6, sat: [-0.34, 1.46, -0.35] })).toEqual([]);
    for (const n of ['fuelTap', 'chokeLever', 'riderHands', 'bedBay', 'bonnetBay', 'bonnetStay']) expect(on(n).visible, n).toBe(false);
  });

  it('works its levers and switches the way each goes', () => {
    const goes = (name, from, to) => {
      const at = (pose) => { for (let i = 0; i < 40; i++) poseUtvControls(model, { ...pose }); return middle(on(name)); };
      return at(to).sub(at(from));
    };
    expect(goes('driveKnob', {}, { reverse: true }).y, 'down for reverse').toBeLessThan(-0.005);
    expect(goes('driveKnob', { neutral: true }, {}).length(), 'and out of neutral').toBeGreaterThan(0.01);
    expect(goes('rangeKnob', {}, { low: true }).y, 'down for low').toBeLessThan(-0.004);
    expect(goes('handbrakeButton', {}, { park: true }).y, 'up for on').toBeGreaterThan(0.08);
    expect(goes('hornPad', {}, { horn: true }).length()).toBeGreaterThan(0.005);
    for (const [name, state] of [['utv_fourWd', { fourWd: true }], ['utv_lock', { locked: true }], ['utv_lights', { lights: 'high' }]]) {
      poseUtvControls(model, { lights: 'off' });
      const was = on(name).rotation.x;
      poseUtvControls(model, { lights: 'off', ...state });
      expect(Math.abs(on(name).rotation.x - was), name).toBeGreaterThan(0.5);
    }
    const rest = on('utv_tip').rotation.x;
    poseUtvBed(model, { tip: 1, gate: 1 });
    expect(rest - on('utv_tip').rotation.x).toBeGreaterThan(0.5);
    poseUtvBed(model, { tip: 0, gate: 0 });
    poseUtvControls(model, { lights: 'off' });
  });

  it('turns its key and draws its readings', () => {
    const state = { keyOn: false, ignition: false, rpm: 0, speedMph: 0, fuelLevel: 0.5, temperature: 0.3, hours: 12, odoMiles: 100 };
    const key = on('ignitionKey');
    model.userData.dash.update(state);
    const off = key.rotation.z;
    for (let i = 0; i < 30; i++) model.userData.dash.update({ ...state, keyOn: true, ignition: true, rpm: 900, speedMph: 10 });
    expect(key.rotation.z - off).toBeGreaterThan(0.5);
  });

  it('tips its bed, drops its tailgate, lifts its bonnet and swings its nets', () => {
    const [gate, cargo, hood, latch] = ['gateLatch', 'bedCargo0', 'badge', 'doorLatch'].map((n) => middle(on(n)));
    poseUtvBed(model, { tip: 0, gate: 1 });
    expect(middle(on('gateLatch')).z, 'the tailgate lies back').toBeLessThan(gate.z - 0.1);
    poseUtvBed(model, { tip: 1, gate: 1 });
    expect(middle(on('bedCargo0')).y, 'what is in the bed goes up with it').toBeGreaterThan(cargo.y + 0.4);
    expect(on('bedBay').visible).toBe(true);
    poseUtvBed(model, { tip: 0, gate: 0 });
    poseBonnet(model, 1);
    expect(on('bonnetBay').visible && on('bonnetStay').visible).toBe(true);
    expect(middle(on('hoodRib')).y).toBeGreaterThan(hood.y + 0.2);
    poseBonnet(model, 0);
    poseUtvDoors(model, { left: 1, right: 1 });
    expect(Math.abs(middle(on('doorLatch')).x) - Math.abs(latch.x)).toBeGreaterThan(0.5);
    poseUtvDoors(model, { left: 0, right: 0 });
  });

  it('wears its belts, sweeps its wiper and lights its lamps with the materials the lights code finds', () => {
    for (const seat of ['driver', 'mid', 'left']) {
      const belt = on(`belt_${seat}`);
      poseUtvBelts(model, { [seat]: true });
      expect([belt.getObjectByName('worn').visible, belt.getObjectByName('stowed').visible], seat).toEqual([true, false]);
    }
    poseUtvBelts(model, {});
    poseWipers(model, 0);
    const parked = middle(on('wiperBlade'));
    poseWipers(model, 0.5);
    expect(middle(on('wiperBlade')).distanceTo(parked)).toBeGreaterThan(0.1);
    poseWipers(model, 0);
    const wears = (name, mat) => { const l = []; model.traverse((o) => { if (o.name === name) l.push(o.material === mat); }); return l; };
    expect(wears('headlamp', model.userData.lensMaterial)).toEqual([true, true]);
    expect(wears('tailLens', model.userData.tailMaterial)).toEqual([true, true]);
    expect(on('seatCushion').material).toBe(model.userData.seatMaterial);
    const { left, right, reverse } = model.userData.signalMaterials;
    expect(wears('tailReverse', reverse)).toEqual([true, true]);
    for (const n of ['indicator', 'tailIndicator']) { expect(wears(n, left).filter(Boolean).length, n).toBe(1); expect(wears(n, right).filter(Boolean).length, n).toBe(1); }
    setSignalLamps(model, { left: true, right: false, reverse: false });
    expect(left.emissiveIntensity > 0 && left.emissive.getHex() !== 0).toBe(true);
    setSignalLamps(model, { left: false, right: false, reverse: false });
  });

  it('has every job it is given with nothing wrong in it, and every place a job names on it', () => {
    expect(specProblems()).toEqual([]);
    const jobs = JOB_KINDS.filter((job) => jobSpec('yak', job));
    for (const job of jobs) for (const p of Object.values(jobSpec('yak', job).parts)) if (p?.node && !p.spot && !p.fixture && !p.at && !p.tune) expect(on(p.node) ?? p.near?.some(on), `${job}: ${p.node}`).toBeTruthy();
    expect(jobs.length).toBeGreaterThan(8);
  });
});
