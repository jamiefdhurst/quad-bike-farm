import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';

// Every part the game finds on the ride-on mower by name and what it is for (#2342): the list was taken off the model before its body was built again from
// photos, as tests/t185Parts.test.js did for the old three-wheeler, so that nothing it had was lost.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'],
  deck: [1, 'the cutter deck'], heightLever: [1, 'how high it cuts'], bladeLever: [1, 'lets the blade in'],
  steerColumn: [1, 'leans the wheel back'], handlebars: [1, 'steer'], steeringWheel: [1, 'what you hold'], gripLeft: [1, 'a hand'], gripRight: [1, 'a hand'], riderHands: [1, 'your hands'],
  dash: [1, 'the hours, the lamps and the key'], podMount: [1, 'the bodged phone or clock'], chokeLever: [1, 'the choke, pulled out'], fuelTap: [1, 'on, off and reserve'],
  cylinder: [1, 'the barrel, and what a job shows'], cylinderHead: [1, 'the head, and what a job shows'], plugSeat: [1, 'the plug'], plugCap: [1, 'the plug, pulled off by hand'],
  carb: [1, 'the carb'], floatBowl: [1, 'the carb'], airFilter: [1, 'the air jobs'], intakeBoot: [1, 'the air jobs'], throttleCable: [1, 'the cable'], beltCover: [1, 'the belt'], driveBelt: [1, 'the belt'],
  dipstickLoop: [1, 'the oil'], rockerCover: [1, 'the valves'], valveAdjusters: [1, 'the valves'], crankNut: [1, 'the valves'], sump: [1, 'the jack'], engineMounts: [1, 'the engine out'], engineTop: [1, 'the hoist'],
  silencer: [1, 'comes off'], exhaustJoint: [1, 'the blowing joint'], exhaustTip: [1, 'where the smoke comes out'],
  battery: [1, 'comes out'], batteryRed: [1, 'its red lead'], batteryBlack: [1, 'its black lead'], batteryHoldDown: [1, 'what holds it'],
  seat: [1, 'yours'], riderAnchor: [1, 'the seat'], footL_riderAnchor: [1, "a girl's boot"], footR_riderAnchor: [1, "a girl's boot"], cameraAnchor: [1, 'your eyes'], pillionCameraAnchor: [1, 'your eyes behind'],
  headlightHalo: [1, 'shines at night'], taillightHalo: [2, 'shines behind at night'],
  wheel_fl: [1, 'steers and rises'], wheel_fr: [1, 'steers and rises'], wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'],
};

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['clipper']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, w.radius, w.z); // where the bench stands them
  model.updateMatrixWorld(true);
});
const on = (name) => model.getObjectByName(name);

describe('every part of the ride-on mower', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
  });

  it('can be seen from somewhere round it, what is on the outside of it', () => {
    expect(unseenParts(model, ['deck', 'heightLever', 'bladeLever', 'steeringWheel', 'dash', 'chokeLever', 'fuelTap', 'silencer', 'seat', 'wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'])).toEqual([]);
  });

  it('keeps what the game moves apart from what it is merged with, and says how far each goes', () => {
    for (const n of ['handlebars', 'bladeLever', 'chokeLever', 'fuelTap', 'dash']) expect(on(n).userData.keep, n).toBe(true);
    expect(on('bladeLever').userData.restAngle).toBe(0.5);
    expect(on('chokeLever').userData.travel).toBe(0.05);
    expect(on('chokeLever').userData.baseY).toBe(0);
    expect(on('plugCap').userData.offQuaternion.isQuaternion).toBe(true);
    let lit = 0;
    model.traverse((o) => { if (o.isMesh && o.material === model.userData.lensMaterial) lit += 1; });
    expect(lit).toBeGreaterThan(0);
    for (const s of ['seatMaterial', 'beamMaterial']) expect(model.userData[s], s).toBeTruthy();
  });
});
