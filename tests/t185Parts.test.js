import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';

// Every part the game finds on the old three-wheeler by name and what it is for (#2341): the list was taken off the model before its body was built again
// from photos, as tests/ploverParts.test.js did for the old bike, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  crankcase: [1, 'the bottom of the engine'], cylinder: [1, 'the barrel, and what a job shows'], sump: [1, 'the jack'], engineMounts: [1, 'the engine out'], headNuts: [1, 'the top end'], piston: [1, 'the top end'],
  plugCap: [1, 'the plug, pulled off by hand'], plugSeat: [1, 'the plug'], carb: [1, 'the carb'], floatBowl: [1, 'the carb'], airbox: [1, 'the air jobs'], airFilter: [1, 'the air jobs'], intakeBoot: [1, 'the air jobs'],
  chokeLever: [1, 'the choke, pulled out'], chokeKnob: [1, 'of it'], clutchCover: [1, 'the clutch behind it'], clutchPlates: [1, 'the clutch'], recoilStarter: [1, 'the pull start'], recoilHandle: [1, 'what you pull'],
  header: [1, 'the exhaust'], exhaustFlange: [1, 'the exhaust'], exhaustJoint: [1, 'the blowing joint'], silencer: [1, 'comes off'], silencerBaffle: [1, 'comes off with it'], exhaustTip: [1, 'where the smoke comes out'],
  chainDrive: [1, 'the chain'], chainFrontSprocket: [1, 'the chain'], chainRearSprocket: [1, 'the chain'], chain: [1, 'hangs as it stretches'], chainGuard: [1, 'the chain'], rearAxle: [1, 'the chain'], chainAdjuster: [1, 'the chain'],
  axleHousing: [1, 'between the back wheels'],
  tank: [1, 'the fuel'], tankCap: [1, 'filling and dipping it'], stripe: [2, 'its colours'], badge: [2, "the maker's"], fuelTap: [1, 'on, off and reserve'], fuelTapBody: [1, 'of the tap'], fuelHose: [1, 'from it, drained by hand'],
  handlebars: [1, 'steer'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'], dash: [1, 'the key'], dashHousing: [1, 'round it'], podMount: [1, 'the bodged phone or clock'], clampBlock: [1, 'holds the bars'],
  thumbThrottle: [1, 'the throttle, pushed'], thumbHousing: [1, 'round it'], thumbPad: [1, 'under your thumb'], throttleCable: [1, 'the cable'], clutchCable: [1, 'the cable'], brakeCable: [1, 'the cable, and the seized brake'],
  lightsSwitchHousing: [1, 'the lights'], lightsRocker: [1, 'the lights'], lightsRockerCap: [1, 'of it'],
  headlight: [1, 'lights up'], lampHousing: [1, 'round it'], tailLight: [1, 'lights up'],
  seat: [1, 'yours'], riderAnchor: [1, 'the seat'], cameraAnchor: [1, 'your eyes'], pillionCameraAnchor: [1, 'your eyes behind'], pegLeft: [1, "the rider's foot"], pegRight: [1, "the rider's foot"],
  wheel_fl: [1, 'steers and rises'], wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [3, 'turns with the road'], frontFender: [1, 'over the front wheel'], frontFlap: [1, 'behind it'], rearBody: [1, 'over the back wheels'], flare: [2, 'the black rubber over each'],
};
/** What is behind something until a job takes it off, or down inside another. */
const HIDDEN = /^(silencerBaffle|clutchPlates)/;

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['t185']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, 0.3, w.z); // where the bench stands them
  model.updateMatrixWorld(true);
});
const on = (name) => model.getObjectByName(name);

describe('every part of the old three-wheeler', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
  });

  it('can be seen from somewhere round it, but for the clutch’s plates and the silencer’s insides', () => {
    expect(unseenParts(model, Object.keys(PARTS).filter((n) => !HIDDEN.test(n)))).toEqual([]);
  });

  it('keeps what the game moves apart from what it is merged with, and moves its choke and its throttle', () => {
    for (const n of ['chokeLever', 'fuelTap', 'dash', 'handlebars', 'thumbThrottle', 'lightsRocker', 'chainDrive']) expect(on(n).userData.keep, n).toBe(true);
    expect(on('chokeLever').userData.travel).toBe(0.09);
    expect(on('headlight').material).toBe(model.userData.lensMaterial);
    expect(on('seat').material).toBe(model.userData.seatMaterial);
  });
});
