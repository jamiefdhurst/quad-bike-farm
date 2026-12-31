import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';
import { poseBaleSpike, poseLogSplitter, poseTractorControls } from '../src/vehicle/tractorModel.ts';

// Every part the game finds on the tractor by name and what it is for (#2343): the list was taken off the model before it was built again from photos, as
// tests/t185Parts.test.js did for the old three-wheeler, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  engine: [1, 'the block'], thermostatHousing: [1, 'the coolant'], hoseClip: [1, 'the coolant'], rockerCover: [1, 'the valves'], valveAdjusters: [1, 'the valves'], crankNut: [1, 'the valves'],
  sump: [1, 'the jack'], engineMounts: [1, 'the engine out'], drainPlug: [1, 'the service'], dipstick: [1, 'the service'], fuelFilter: [1, 'the fuel'], bleedScrew: [1, 'the fuel'], liftPump: [1, 'the fuel'], battery: [1, 'the battery out'], batteryRed: [1, 'its lead'], batteryBlack: [1, 'its lead'], batteryHoldDown: [1, 'its clamp'], airFilter: [1, 'the air cleaner'],
  bonnet: [1, 'the tinwork'], bonnetLid: [1, 'down its middle'], nose: [1, 'round the radiator'], cowl: [1, 'round the tank'], radiatorCap: [1, 'the coolant'], tankCap: [1, 'filling it and pumping it out'],
  airCleaner: [1, 'the stack'], airCleanerCap: [1, 'on it'], headlight: [2, 'light up'], lampBracket: [2, 'carry them'], guardLamp: [2, 'the tail lamps'],
  dash: [1, 'the dials'], dashPlate: [1, 'the metal they are set in'], ignitionSwitch: [1, 'the key'], dataPlate: [1, 'on the cowl'], lightsRocker: [1, 'the lights'], podMount: [1, 'where a pod goes'],
  handlebars: [1, 'steer'], steeringColumn: [1, 'under it'], wheelSpoke: [3, 'of the wheel'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'],
  gearLever: [1, 'the gears'], rangeLever: [1, 'high and low'], handThrottle: [1, 'the revs'], throttleGrip: [1, 'of it'], throttleBracket: [1, 'under it'], throttleCable: [1, 'the cable'], stopKnob: [1, 'stops it'],
  clutchPedal: [1, 'the clutch'], brakePedals: [1, 'both brakes'], accelPedal: [1, 'the throttle'], parkBrakeLever: [1, 'the hand brake'], spikeLever: [1, 'the lift'],
  fuelTap: [1, 'posed, not seen'], chokeLever: [1, 'posed, not seen'],
  gearbox: [1, 'the casting'], tunnelCover: [1, 'on top of it'], frontAxle: [1, 'the beam'], mudguard: [2, 'over the back wheels'], footplate: [2, 'under your feet'],
  seatBracket: [1, 'the seat'], seatArm: [1, 'the seat'], seatSpring: [1, 'the seat'], seatPan: [1, 'the seat'], seatCushion: [1, 'the seat'], seatBack: [1, 'the seat'],
  silencer: [1, 'the exhaust'], exhaustJoint: [1, 'the blowing joint'], exhaustFlap: [1, 'rattles'], exhaustTip: [1, 'where the smoke leaves'],
  baleSpike: [1, 'on the back'], spikeCarriage: [1, 'goes up and down'], logSplitter: [1, 'in its place'], splitterRam: [1, 'splits'],
  mudguardLeft: [1, 'a girl sits there'], mudguardRight: [1, 'a girl sits there'], riderAnchor: [1, 'your seat'], cameraAnchor: [1, 'your eyes'],
  wheel_fl: [1, 'steers'], wheel_fr: [1, 'steers'], wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'], wheelDisc: [4, 'the centres'], wheelNut: [28, 'the wheel nuts'], wheelCap: [4, 'the hubs'],
};
/** What shows only when it is wanted. */
const HIDDEN = /^(fuelTap|chokeLever|riderHands|logSplitter|splitterRam|wheelCap|wheel_f[lr])$/; // (a cap is sunk in its hub with only its end showing; a front wheel is all tyre, rim and hub, each looked for by its own name)

let model;
beforeAll(async () => {
  [{ model }] = await buildAllModels(['hartley']);
  model.updateMatrixWorld(true);
});
const on = (name) => model.getObjectByName(name);
const middle = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());

describe('every part of the tractor', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
  });

  it('can be seen from somewhere round it, but for what is hidden until it is wanted', () => {
    expect(unseenParts(model, Object.keys(PARTS).filter((n) => !HIDDEN.test(n)))).toEqual([]);
    for (const n of ['fuelTap', 'chokeLever', 'riderHands', 'logSplitter']) expect(on(n).visible, n).toBe(false);
  });

  it('keeps what the game moves apart from what it is merged with', () => {
    for (const n of ['handlebars', 'gearLever', 'rangeLever', 'handThrottle', 'stopKnob', 'clutchPedal', 'brakePedals', 'accelPedal', 'parkBrakeLever', 'spikeLever', 'lightsRocker', 'dash', 'exhaustFlap', 'baleSpike', 'spikeCarriage', 'logSplitter', 'splitterRam']) expect(on(n).userData.keep, n).toBe(true);
  });

  it('works its levers, pedals and knob the way each goes', () => {
    /** Where the free end of a control goes from one pose to another. */
    const goes = (name, from, to) => {
      const at = (pose) => { poseTractorControls(model, { gear: 0, hand: 0, pedal: 0, ...pose }); model.updateMatrixWorld(true); return middle(on(name)); };
      return at(to).sub(at(from));
    };
    expect(goes('clutchPedal', {}, { pedal: 1 }).length()).toBeGreaterThan(0.03);
    expect(goes('brakePedals', {}, { brake: 1 }).length()).toBeGreaterThan(0.03);
    expect(goes('accelPedal', {}, { throttle: 1 }).length()).toBeGreaterThan(0.015);
    expect(goes('stopKnob', {}, { stop: 1 }).z).toBeCloseTo(-0.06); // pulled out towards you
    expect(goes('handThrottle', {}, { hand: 1 }).length()).toBeGreaterThan(0.05);
    expect(goes('parkBrakeLever', {}, { park: 1 }).z).toBeLessThan(-0.02);
    expect(goes('gearLever', {}, { gear: 1 }).z).toBeLessThan(-0.02);
    expect(goes('gearLever', {}, { gear: -1 }).z).toBeGreaterThan(0.02);
    expect(goes('rangeLever', { low: true }, { low: false }).z).toBeGreaterThan(0.03); // forward for high
    poseTractorControls(model, { gear: 0, hand: 0, pedal: 0 });
  });

  it('lifts its spike, and puts the splitter there in its place', () => {
    const lever = () => { model.updateMatrixWorld(true); return middle(on('spikeLever')).z; };
    poseBaleSpike(model, 0.6, true, 0);
    const down = lever();
    poseBaleSpike(model, 1.8, true, 1);
    expect(lever()).toBeLessThan(down - 0.05); // back is up
    expect(on('spikeCarriage').position.y).toBe(1.8);
    poseLogSplitter(model, 1, true);
    expect(on('logSplitter').visible).toBe(true);
    poseLogSplitter(model, 0, false);
    poseBaleSpike(model, 1.1, true, 0);
  });

  it('turns its key, and lights its lamps with the materials the lights code finds', () => {
    const state = { rpm: 0, fuelLevel: 0.5, gauge: 0.4, hours: 4321, ignition: false, keyOn: false, glow: false, seconds: 10 };
    const turned = (s) => { on('dash'); model.userData.dash.update(s); let z = 0; on('ignitionSwitch').traverse((o) => { z += o.rotation.z; }); return z; };
    expect(Math.abs(turned({ ...state, keyOn: true, ignition: true }) - turned(state))).toBeGreaterThan(0.8);
    const lens = model.userData.lensMaterial;
    const lamps = [];
    model.traverse((o) => { if (o.name === 'headlight') lamps.push(o.material === lens); });
    expect(lamps).toEqual([true, true]);
    expect(on('guardLamp').material).toBe(model.userData.tailMaterial);
    expect(on('seatCushion').material).toBe(model.userData.seatMaterial);
    expect(on('mudguardLeft').userData.perch.forward).toBe(0.45);
  });
});
