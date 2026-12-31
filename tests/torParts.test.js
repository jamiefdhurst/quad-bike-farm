import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { unseenParts } from './helpers/seenParts.js';
import { poseTorDoors, poseTorTailgate } from '../src/vehicle/torModel.ts';
import { CAB_PROXY, CAB_STAND, poseCabControls } from '../src/vehicle/cabModel.ts';
import { BAY, poseBonnet } from '../src/vehicle/engineBay.ts';
import { poseUtvBelts } from '../src/vehicle/utvModel.ts';
import { poseWipers, poseWiperStalk } from '../src/vehicle/wiperModel.ts';
import { poseSignalControls, setHeadlights, setSignalLamps, setTaillights } from '../src/vehicle/quadModel.ts';
import { addSnorkel, setSnorkel } from '../src/vehicle/snorkelModel.ts';
import { addSnowChains, setSnowChains } from '../src/vehicle/snowChainsModel.ts';
import { addSpotlamps, setSpotlamps } from '../src/vehicle/spotlampModel.ts';
import { jobSpec, specProblems } from '../src/workshop/handJob.ts';
import { JOB_KINDS } from '../src/workshop/benchJobs.ts';

// Every part the game finds on the Tor by name and what it is for (#2345): the list was taken off the finished model (its still parts merged) before it
// was built again from photos, as tests/yakParts.test.js did for the Yak, so that nothing it had was lost. It holds what each part does and which
// side or end it is at, never how big it is.

/** What it has: how many, and what for. */
const PARTS = {
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels'], registration: [2, 'the number plates'],
  // Opens and shuts
  doorLeft: [1, 'swings out on its front edge'], doorRight: [1, 'swings out on its front edge'],
  tailgate: [1, 'drops on its foot'], gateChainLeft: [1, 'stretches from the tub to it'], gateChainRight: [1, 'stretches from the tub to it'],
  bonnet: [1, 'lifts on its hinges ahead of the screen'], bonnetSkin: [1, "the bonnet's outside"], bonnetFrame: [1, "the bonnet's underside"],
  bonnetCatch: [2, 'hold it down'], catchPlate: [2, 'of a catch'], catchLever: [2, 'of a catch'],
  bonnetStay: [1, 'holds it up'], stayRod: [1, 'of the stay'], stayEye: [1, 'of the stay'], stayHook: [1, 'of the stay'],
  // The fixed body
  wingTop: [2, 'the flat top of each wing'], cabBack: [1, 'under the back window'], roof: [1, 'over the seats'], seatBox: [1, 'under the bench'],
  mirror: [2, 'one each side'], mirrorGlass: [3, 'the two outside and the one inside, each with a live picture'],
  // Glass
  wiper: [2, 'on the screen'], wiperArm: [2, 'of a wiper'], wiperBlade: [2, 'of a wiper'], rainGlass: [1, 'where the rain lands'],
  // The tub, the hitch and the starting handle
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`bedCargo${i}`, [1, 'something stands there']])), bedProxy: [1, 'what you look at to load it'],
  towHitch: [1, 'where a trailer couples'], crankHole: [1, 'where the starting handle goes'],
  // Controls
  steeringColumn: [1, 'holds the wheel'], handlebars: [1, 'the steering wheel'], gripLeft: [1, "the driver's left hand"], gripRight: [1, "the driver's right hand"], riderHands: [1, 'your hands'],
  signalStalk: [1, 'the indicators'], hazardSwitch: [1, 'the hazards'], wiperSwitch: [1, 'the wipers'], pullKnob: [1, 'the lights'], ignitionKey: [1, 'turns with the key'],
  gearLever: [1, 'moves in its gate'], transferKnob: [1, 'four-wheel drive and low range'], diffLockKnob: [1, 'the diff lock'], parkBrakeLever: [1, 'pulls up'],
  chokeKnob: [1, 'pulls out'], handThrottleKnob: [1, 'pulls out'], pedalClutch: [1, 'presses'], pedalBrake: [1, 'presses'], pedalAccel: [1, 'presses'],
  dash: [1, 'the dials and lamps'], dashHousing: [1, 'round them'], radio_cassette: [1, 'the radio'],
  fuelTap: [1, 'posed, not seen'], chokeLever: [1, 'posed, not seen'],
  // Belts: the middle one is a lap belt, with no webbing hung up nor a loop on the pillar
  belt_driver: [1, 'worn or hung up'], belt_mid: [1, 'worn or hung up'], belt_left: [1, 'worn or hung up'], stowed: [3, 'a belt hung up'], worn: [3, 'a belt worn'],
  beltWebbing: [2, 'of a belt'], beltLoop: [2, 'of a belt'], beltTongue: [3, 'of a belt'], beltWorn: [3, 'of a belt'], beltReel: [3, 'of a belt'],
  beltBuckle: [3, 'of a belt'], beltButton: [3, 'of a belt'], beltStalk: [3, 'of a belt'],
  // Seats: where you and the girls sit and look from
  riderAnchor: [1, 'your seat'], seatMid: [1, 'a seat'], seatLeft: [1, 'a seat'], cameraAnchor: [1, 'your eyes'], cameraMid: [1, 'your eyes'], cameraLeft: [1, 'your eyes'],
  // Lights and running gear
  headlampRim: [1, 'off for a new bulb'], headlightBeam: [2, "a headlamp's beam"], headlightHalo: [2, "a headlamp's glow"], horn: [1, 'the horn'],
  silencer: [1, 'the exhaust'], exhaustJoint: [1, 'the blowing joint'], exhaustTip: [1, 'where the smoke comes out'],
  wheel_fl: [1, 'steers'], wheel_fr: [1, 'steers'], wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'],
  // Under the bonnet: what a job works on
  engineBay: [1, 'drawn with the bonnet up'], oilFiller: [1, 'the oil'], dipstickLoop: [1, 'the oil'], sump: [1, 'the oil'], engineMounts: [1, 'the engine out'],
  rockerCover: [1, 'the valves'], valveAdjusters: [1, 'the valves'], crankNut: [1, 'the valves'], radiatorCap: [1, 'the coolant'], thermostatHousing: [1, 'the coolant'], hoseClip: [1, 'the coolant'],
  battery: [1, 'the battery out'], batteryRed: [1, 'its terminal'], batteryBlack: [1, 'its terminal'], batteryHoldDown: [1, 'its clamp'],
  ...Object.fromEntries([1, 2, 3, 4].flatMap((n) => [[`plugSeat${n}`, [1, 'a plug']], [`plugCap${n}`, [1, 'pulls off a plug']]])),
  carb: [1, 'the carb'], floatBowl: [1, 'the carb'], airCleaner: [1, 'the filter'], airFilter: [1, 'the filter'], intakeBoot: [1, 'the intake boot'], throttleCable: [1, 'the cable'], snorkelClamp: [1, 'the snorkel'],
};
/** What the game moves, so it must stay apart from what it is merged with. */
const MOVES = ['doorLeft', 'doorRight', 'tailgate', 'gateChainLeft', 'gateChainRight', 'bonnet', 'bonnetStay', 'engineBay', 'wiper', 'steeringColumn', 'handlebars', 'signalStalk', 'pullKnob', 'gearLever', 'transferKnob',
  'diffLockKnob', 'parkBrakeLever', 'chokeKnob', 'handThrottleKnob', 'pedalClutch', 'pedalBrake', 'pedalAccel', 'dash', 'belt_driver', 'belt_mid', 'belt_left'];
/** Outside, or in plain sight from the driver's seat: what must not end up buried in the body. */
const IN_SIGHT = ['registration', 'doorLeft', 'doorRight', 'tailgate', 'bonnetSkin', 'bonnetCatch', 'wingTop', 'cabBack', 'roof', 'mirror', 'mirrorGlass', 'wiper', 'wiperBlade', 'handlebars', 'signalStalk', 'wiperSwitch', 'pullKnob', 'dash',
  'gearLever', 'transferKnob', 'diffLockKnob', 'parkBrakeLever', 'chokeKnob', 'handThrottleKnob', 'headlampRim', 'silencer', 'wheel_fl', 'wheel_fr'];

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['tor']);
});

const on = (name) => model.getObjectByName(name);
const all = (name) => model.getObjectsByProperty('name', name);
const settle = () => model.updateMatrixWorld(true);
const at = (o) => { settle(); return o.getWorldPosition(new THREE.Vector3()); };
/** The middle of what a part draws, or where it is if it draws nothing. */
const middle = (o) => { settle(); const b = new THREE.Box3().setFromObject(o); return b.isEmpty() ? at(o) : b.getCenter(new THREE.Vector3()); };
const box = (o) => { settle(); return new THREE.Box3().setFromObject(o); };
const meshes = (root, test = () => true) => { const out = []; root.traverse((o) => { if (o.isMesh && test(o)) out.push(o); }); return out; };
const lit = (m) => m.emissive.getHex() !== 0 && m.emissiveIntensity > 0;
/** Whether `mat` is drawn on `side` (1 the left, -1 the right) at the front or the back: merged, one mesh may have both sides. */
const drawn = (mat, side, front) => {
  settle();
  const [axle] = layout.wheels.filter((w) => w.front === front).map((w) => w.z);
  const v = new THREE.Vector3();
  return meshes(model, (o) => o.material === mat).some((o) => {
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).x * side > 0.2 && (front ? v.z > axle : v.z < axle)) return true;
    return false;
  });
};

describe('every part of the Tor', () => {
  it('is there, as many as there were', () => {
    const counted = {};
    model.traverse((o) => { if (PARTS[o.name]) counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(PARTS).map(([n, [count]]) => [n, count])));
  });

  it('has the marks the rest of the game reads off the model', () => {
    const marks = ['lensMaterial', 'tailMaterial', 'sideMaterial', 'signalMaterials', 'beams', 'beamMaterial', 'haloMaterial', 'tailHaloMaterial', 'tailHalos', 'seatMaterial', 'steerGain', 'liveMaterials', 'dash', 'metalBody', 'cleanMaterials', 'cabin', 'knobZ'];
    for (const k of marks) expect(model.userData[k], k).toBeTruthy();
    expect(model.userData.variant).toBe('tor'); // the snorkel and the chains go by it
    expect(meshes(model, (o) => o.material === model.userData.seatMaterial).length).toBeGreaterThan(0);
    for (const n of ['doorLeft', 'doorRight', 'tailgate', 'bonnet']) expect(on(n).userData.mudRest, n).toEqual(on(n).position.toArray()); // the dirt on it moves with it
    expect(on('bonnetStay').userData.mudRest).toHaveLength(3);
  });

  it('keeps what the game moves apart from what it is merged with', () => {
    for (const n of MOVES) for (const o of all(n)) expect(o.userData.keep, n).toBe(true);
  });

  it('can be seen from round it or from its seat, but for what is hidden until it is wanted', () => {
    for (const w of layout.wheels) on(w.name).position.set(w.x, w.radius, w.z);
    expect(unseenParts(model, IN_SIGHT, { off: 2.8, sat: at(on('cameraAnchor')).toArray() })).toEqual([]);
    for (const w of layout.wheels) on(w.name).position.set(0, 0, 0);
    for (const n of ['fuelTap', 'chokeLever', 'riderHands', 'engineBay', 'bonnetStay']) expect(on(n).visible, n).toBe(false);
  });

  it('is inside the box you look at to get in, but for its mirrors', () => {
    const body = new THREE.Box3();
    const visit = (o) => {
      if (!o.visible || o.name === 'mirror' || /^(wheel_|headlight)/.test(o.name)) return;
      if (o.isMesh && o.material.visible) body.union(new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position).applyMatrix4(o.matrixWorld));
      o.children.forEach(visit);
    };
    settle();
    visit(model);
    expect(Math.max(body.max.x, -body.min.x)).toBeLessThan(CAB_PROXY.w / 2);
    expect(Math.max(body.max.z, -body.min.z)).toBeLessThan(CAB_PROXY.d / 2);
    expect(body.max.y).toBeLessThan(CAB_PROXY.h);
  });
});

describe('what opens on the Tor', () => {
  it('its doors, each on its front edge and at its own side, with its glass and its card, where you stand to get in', () => {
    for (const [side, name, sign] of [['left', 'doorLeft', 1], ['right', 'doorRight', -1]]) {
      const door = on(name);
      poseTorDoors(model, { left: 0, right: 0 });
      const [glass] = meshes(door, (o) => o.material.userData.glass && o.name !== 'mirrorGlass');
      expect(glass, `${name}'s glass`).toBeTruthy();
      expect(meshes(door, (o) => model.userData.cleanMaterials.includes(o.material)).length, `${name}'s card`).toBeGreaterThan(0);
      const shut = box(door);
      expect(at(door).x * sign).toBeGreaterThan(0);
      expect(shut.getCenter(new THREE.Vector3()).z, `${name} hangs back from its hinge`).toBeLessThan(at(door).z - 0.2);
      const stand = CAB_STAND[side === 'left' ? 'left' : 'driver'];
      expect(Math.sign(stand.x)).toBe(sign);
      expect(stand.z > shut.min.z && stand.z < shut.max.z, `you stand by ${name}`).toBe(true);
      const [glassShut, other] = [middle(glass).x, middle(on(side === 'left' ? 'doorRight' : 'doorLeft'))];
      poseTorDoors(model, { left: 0, right: 0, [side]: 1 });
      expect((middle(glass).x - glassShut) * sign, `${name}'s glass goes out with it`).toBeGreaterThan(0.2);
      expect((middle(door).x - shut.getCenter(new THREE.Vector3()).x) * sign).toBeGreaterThan(0.2);
      expect(middle(on(side === 'left' ? 'doorRight' : 'doorLeft')).distanceTo(other), 'the other stays shut').toBeLessThan(1e-6);
      poseTorDoors(model, { left: 0, right: 0 });
    }
  });

  it('its tailgate, on its foot at the back of the tub, its chains still on it', () => {
    const gate = on('tailgate');
    poseTorTailgate(model, 0);
    const shut = middle(gate);
    const chain = (name) => new THREE.Vector3(0, 0, 1).applyMatrix4(on(name).matrixWorld);
    /** How far a chain's far end is from the gate's own box, in the gate's frame, so it is the same however far down it is. */
    const off = (name) => { settle(); return new THREE.Box3().setFromObject(gate).distanceToPoint(chain(name)); };
    expect([Math.sign(at(on('gateChainLeft')).x), Math.sign(at(on('gateChainRight')).x)]).toEqual([1, -1]);
    for (const open of [0, 0.5, 1]) {
      poseTorTailgate(model, open);
      for (const n of ['gateChainLeft', 'gateChainRight']) expect(off(n), `${n} at ${open}`).toBeLessThan(0.05);
    }
    const down = middle(gate);
    expect(down.z, 'it lies out behind').toBeLessThan(shut.z - 0.1);
    expect(down.y, 'and down').toBeLessThan(shut.y - 0.1);
    poseTorTailgate(model, 0);
    expect(middle(gate).distanceTo(shut)).toBeLessThan(1e-6);
  });

  it('its bonnet, on the stay over the engine, drawn only then, hinged where the engine bay has it', () => {
    poseBonnet(model, 0);
    expect([on('engineBay').visible, on('bonnetStay').visible]).toEqual([false, false]);
    expect(at(on('bonnet')).z).toBeCloseTo(BAY.tor.hinge.z, 3);
    expect(at(on('bonnet')).y).toBeCloseTo(BAY.tor.hinge.y, 3);
    const shut = middle(on('bonnetSkin'));
    expect(shut.z, 'it runs forward from its hinge').toBeGreaterThan(at(on('bonnet')).z + 0.2);
    const riding = all('bonnetCatch').map(middle);
    poseBonnet(model, 1);
    expect([on('engineBay').visible, on('bonnetStay').visible]).toEqual([true, true]);
    expect(middle(on('bonnetSkin')).y).toBeGreaterThan(shut.y + 0.2);
    all('bonnetCatch').forEach((c, i) => expect(middle(c).y, 'its catches go up with it').toBeGreaterThan(riding[i].y + 0.4));
    poseBonnet(model, 0);
  });

  it('its bonnet carries the spare wheel up with it', () => {
    const [tyre] = meshes(on('wheel_fl').getObjectByName('spin')).map((o) => o.material).filter((m) => meshes(on('bonnet'), (o) => o.material === m).length);
    expect(tyre, "a tyre's rubber on the bonnet").toBeTruthy();
    const [spare] = meshes(on('bonnet'), (o) => o.material === tyre);
    poseBonnet(model, 0);
    const shut = middle(spare).y;
    poseBonnet(model, 1);
    expect(middle(spare).y).toBeGreaterThan(shut + 0.2);
    poseBonnet(model, 0);
  });
});

describe('what works on the Tor', () => {
  const pose = (st) => { for (let i = 0; i < 40; i++) poseCabControls(model, st); };
  /** Where a control goes from one pose to another. */
  const goes = (name, to, from = {}) => {
    pose(from);
    const was = middle(on(name));
    pose(to);
    const by = middle(on(name)).sub(was);
    pose({});
    return by;
  };

  it('its levers, knobs and pedals, the way each goes', () => {
    expect(goes('gearLever', { gear: 1 }).z, 'first is forward').toBeGreaterThan(0.02);
    expect(goes('gearLever', { gear: 2 }).z, 'second is back').toBeLessThan(-0.02);
    expect(goes('gearLever', { gear: 1 }).x, 'and to the left').toBeGreaterThan(goes('gearLever', { gear: 3 }).x + 0.02);
    expect(goes('gearLever', { gear: -1 }).x, 'reverse further left').toBeGreaterThan(goes('gearLever', { gear: 1 }).x + 0.01);
    expect(goes('transferKnob', { fourWd: true }).y, 'down for four-wheel drive').toBeLessThan(-0.03);
    expect(goes('transferKnob', { low: true }).z, 'back for low').toBeLessThan(-0.02);
    expect(goes('diffLockKnob', { locked: true }).y, 'down to lock').toBeLessThan(-0.03);
    expect(goes('chokeKnob', { choke: 1 }).z, 'out for the choke').toBeLessThan(-0.05);
    expect(goes('handThrottleKnob', { hand: 1 }).z, 'out for the revs').toBeLessThan(-0.05);
    expect(goes('parkBrakeLever', { park: true }).y, 'up for on').toBeGreaterThan(0.03);
    for (const [name, press] of [['pedalClutch', { clutch: 1 }], ['pedalBrake', { brake: 1 }], ['pedalAccel', { throttle: 1 }]]) expect(goes(name, press).z, name).toBeGreaterThan(0.02);
    const [clutch, brake, accel] = ['pedalClutch', 'pedalBrake', 'pedalAccel'].map((n) => at(on(n)).x);
    expect(clutch > brake && brake > accel, 'the clutch on the left').toBe(true);
  });

  it('its wheel, in front of you with a hand at each side, which turns them with it', () => {
    const [left, right, wheel, seat] = ['gripLeft', 'gripRight', 'handlebars', 'riderAnchor'].map((n) => at(on(n)));
    expect(left.x).toBeGreaterThan(wheel.x);
    expect(right.x).toBeLessThan(wheel.x);
    expect(wheel.z).toBeGreaterThan(seat.z + 0.2);
    expect(Math.abs(wheel.x - seat.x)).toBeLessThan(0.1);
    on('handlebars').rotateY(0.5);
    expect(at(on('gripLeft')).distanceTo(left)).toBeGreaterThan(0.05);
    on('handlebars').rotateY(-0.5);
  });

  it('its indicator stalk, its hazard switch and its wiper switch', () => {
    const tip = (mode, lamp = false) => { for (let i = 0; i < 40; i++) poseSignalControls(model, { mode, lit: lamp }); return middle(on('signalStalk')).y; };
    const [left, off, right] = [tip('left'), tip(null), tip('right')];
    expect(left).toBeLessThan(off - 0.005);
    expect(right).toBeGreaterThan(off + 0.005);
    tip('hazard', true);
    expect(lit(on('hazardSwitch').userData.mat)).toBe(true);
    tip(null);
    expect(lit(on('hazardSwitch').userData.mat)).toBe(false);
    const toggle = on('wiperSwitch').getObjectByName('toggleLever');
    poseWiperStalk(model, 0, 2);
    const down = toggle.rotation.x;
    poseWiperStalk(model, 2, 2);
    expect(down - toggle.rotation.x).toBeGreaterThan(0.5);
    poseWiperStalk(model, 0, 2);
  });

  it('its dash: the key turns, the lights knob comes out, the radio lights, and the dials and lamps are drawn again as they change', () => {
    const { dash } = model.userData;
    const water = (c) => ({ c, air: 12, warm: 80, hot: 105, top: 120 }); // a reading in degrees C and the gauge's marks (tempGauge.ts)
    const rest = { keyOn: false, ignition: false, cranking: false, rpm: 0, speedMph: 0, fuelLevel: 0.5, gauge: water(80), odoMiles: 100, choke: 0, parkBrake: false, radioOn: false, lightLamps: { lights: false, main: false }, indicatorLamps: {} };
    const going = { ...rest, keyOn: true, ignition: true, rpm: 1500, speedMph: 20 };
    const run = (st) => { for (let i = 0; i < 120; i++) dash.update({ seconds: 1000 + i / 60, ...st }); };
    const maps = [];
    dash.group.traverse((o) => { if (o.isMesh && o.material.map) maps.push(o.material.map); });
    expect(maps.length).toBeGreaterThan(0);
    const drawnTimes = () => maps.reduce((n, m) => n + m.version, 0);
    run(rest);
    const key = on('ignitionKey').rotation.z;
    run(going);
    expect(on('ignitionKey').rotation.z - key, 'the key').toBeGreaterThan(0.5);
    const changes = {
      speed: { speedMph: 45 }, fuel: { fuelLevel: 0.1 }, water: { gauge: water(118) }, charge: { rpm: 0 }, oil: { oilLow: true }, choke: { choke: 1 }, handbrake: { parkBrake: true },
      'main beam': { lightLamps: { lights: true, main: true } }, indicators: { indicatorLamps: { left: true } }, odometer: { odoMiles: 250 },
    };
    for (const [what, change] of Object.entries(changes)) {
      run(going);
      const was = drawnTimes();
      run(going);
      expect(drawnTimes(), `${what}: still while nothing changes`).toBe(was);
      run({ ...going, ...change });
      expect(drawnTimes(), what).toBeGreaterThan(was);
    }
    run(going);
    const knob = () => at(on('pullKnob')).z;
    const off = knob();
    run({ ...going, lightLamps: { lights: true, main: false } });
    const dipped = knob();
    run({ ...going, lightLamps: { lights: true, main: true } });
    expect(dipped, 'out for the lights').toBeLessThan(off - 0.005);
    expect(knob(), 'and again for main beam').toBeLessThan(dipped - 0.005);
    const unit = on('radio_cassette');
    run({ ...going, radioOn: true });
    expect(unit.userData.powered).toBe(true);
    expect(model.userData.liveMaterials).toContain(unit.userData.faceMaterial);
    expect(meshes(model, (o) => o.material === unit.userData.faceMaterial).length, 'the face it lights is the one drawn').toBe(1);
    run(rest);
    expect(unit.userData.powered).toBe(false);
  });

  it('its belts, worn or hung up, each at its own seat', () => {
    for (const [seat, anchor] of [['driver', 'riderAnchor'], ['mid', 'seatMid'], ['left', 'seatLeft']]) {
      const belt = on(`belt_${seat}`);
      const [worn, stowed] = ['worn', 'stowed'].map((n) => belt.getObjectByName(n));
      poseUtvBelts(model, { [seat]: true });
      expect([worn.visible, stowed.visible], seat).toEqual([true, false]);
      expect(Math.abs(middle(worn).x - at(on(anchor)).x), `${seat}'s lies over the seat`).toBeLessThan(0.25);
      poseUtvBelts(model, { [seat]: false });
      expect([worn.visible, stowed.visible], seat).toEqual([false, true]);
    }
  });

  it('its wipers, one up each half of the screen, over the glass the rain lands on all the way across', () => {
    const rain = on('rainGlass');
    expect(rain.userData.panes.length).toBeGreaterThan(0);
    settle();
    const toGlass = rain.matrixWorld.clone().invert();
    expect(new THREE.Vector3(0, 0, 1).transformDirection(rain.matrixWorld).z, 'it faces forward').toBeGreaterThan(0.5);
    const wipers = all('wiper');
    const blades = () => wipers.map((w) => middle(w.getObjectByName('wiperBlade')));
    poseWipers(model, 0);
    const parked = blades();
    expect(parked.map((b) => Math.sign(b.x)).sort()).toEqual([-1, 1]);
    for (const sweep of [0, 0.5, 1]) {
      poseWipers(model, sweep);
      for (const b of blades()) expect(Math.abs(b.applyMatrix4(toGlass).z), `off the glass at ${sweep}`).toBeLessThan(0.05);
    }
    blades().forEach((b, i) => expect(b.y, 'swept up').toBeGreaterThan(parked[i].y + 0.1));
    poseWipers(model, 0);
  });

  it('its lamps, each on the side and at the end it lights', () => {
    const { lensMaterial, sideMaterial, tailMaterial, signalMaterials } = model.userData;
    for (const s of [1, -1]) {
      const mine = s > 0 ? signalMaterials.left : signalMaterials.right;
      expect([drawn(lensMaterial, s, true), drawn(sideMaterial, s, true), drawn(mine, s, true), drawn(mine, s, false), drawn(tailMaterial, s, false)], `side ${s}`).toEqual([true, true, true, true, true]);
      expect(drawn(mine, -s, true) || drawn(mine, -s, false), `an indicator on the wrong side ${s}`).toBe(false);
    }
    expect(drawn(signalMaterials.reverse, 1, false) || drawn(signalMaterials.reverse, -1, false), 'reversing lamp').toBe(true);
    const nose = layout.wheels.find((w) => w.front).z;
    for (const n of ['headlightBeam', 'headlightHalo']) {
      expect(all(n).map((b) => Math.sign(at(b).x)).sort(), n).toEqual([-1, 1]);
      for (const b of all(n)) expect(at(b).z, n).toBeGreaterThan(nose);
    }
    expect(middle(on('headlampRim')).x, 'the rim that comes off is the left one').toBeGreaterThan(0.2);
    setHeadlights(model, true, 1);
    expect([lit(lensMaterial), lit(sideMaterial), all('headlightBeam').every((b) => b.visible)]).toEqual([true, true, true]);
    setHeadlights(model, false, 0);
    expect([lit(lensMaterial), lit(sideMaterial), all('headlightBeam').some((b) => b.visible)]).toEqual([false, false, false]);
    setTaillights(model, 1);
    expect(lit(tailMaterial)).toBe(true);
    setTaillights(model, 0);
    expect(lit(tailMaterial)).toBe(false);
    const { left, right, reverse } = signalMaterials;
    setSignalLamps(model, { left: true, right: false, reverse: 1 });
    expect([left, right, reverse].map(lit)).toEqual([true, false, true]);
    setSignalLamps(model, { left: false, right: true, reverse: 0 });
    expect([left, right, reverse].map(lit)).toEqual([false, true, false]);
    setSignalLamps(model, { left: false, right: false, reverse: 0 });
  });

  it('its mirrors, one each side and one inside, its plates at both ends', () => {
    const glass = all('mirrorGlass').map(middle);
    expect(glass.filter((p) => Math.abs(p.x) < 0.2), 'inside').toHaveLength(1);
    expect(glass.filter((p) => p.x > 0.6), 'left').toHaveLength(1);
    expect(glass.filter((p) => p.x < -0.6), 'right').toHaveLength(1);
    for (const p of glass) expect(p.z, 'ahead of your eyes').toBeGreaterThan(at(on('cameraAnchor')).z + 0.2);
    /** The way each plate faces, and which end it is at. */
    const plates = all('registration').map((o) => [Math.sign(at(o).z), Math.round(new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld).z)]);
    expect(plates.sort((a, b) => a[0] - b[0])).toEqual([[-1, -1], [1, 1]]);
  });
});

describe('where things go on the Tor', () => {
  it('its seats, side by side in the cabin with you on the right, and a view over each', () => {
    const { min, max } = model.userData.cabin;
    const seats = [['riderAnchor', 'cameraAnchor'], ['seatMid', 'cameraMid'], ['seatLeft', 'cameraLeft']].map(([seat, camera]) => {
      const [s, eye] = [at(on(seat)), at(on(camera))];
      for (const [i, k] of ['x', 'y', 'z'].entries()) for (const p of [s, eye]) expect(p[k] > min[i] && p[k] < max[i], `${seat} ${k}`).toBe(true);
      expect(eye.y - s.y).toBeCloseTo(0.69, 2);
      return s.x;
    });
    expect(seats[0] < 0 && seats[0] < seats[1] && seats[1] < seats[2]).toBe(true);
    // The dash and the levers are inside it, so no mud gets on them; the tub and the bonnet are out of it.
    for (const n of ['dash', 'gearLever', 'handlebars', 'parkBrakeLever']) { const p = middle(on(n)); expect(p.z > min[2] && p.z < max[2], n).toBe(true); }
    expect(at(on('tailgate')).z).toBeLessThan(min[2]);
    expect(middle(on('bonnetSkin')).z).toBeGreaterThan(max[2]);
  });

  it('its six places for a load, in the tub under the box you look at, clear of the cab and the tailgate', () => {
    poseTorTailgate(model, 0);
    const proxy = box(on('bedProxy'));
    expect(meshes(on('bedProxy'))[0].material.visible, 'the box is not drawn').toBe(false);
    for (let i = 0; i < 6; i++) {
      const p = at(on(`bedCargo${i}`));
      expect(proxy.containsPoint(p.clone().setY(proxy.getCenter(new THREE.Vector3()).y)), `bedCargo${i}`).toBe(true);
      expect(p.z).toBeGreaterThan(box(on('tailgate')).max.z);
      expect(p.z).toBeLessThan(middle(on('cabBack')).z);
      const ground = new THREE.Raycaster(p.clone().setY(p.y + 0.3), new THREE.Vector3(0, -1, 0)).intersectObjects(meshes(on('bodyRoot'), (o) => o.material.visible && !/^(bed|headlight)/.test(o.name)), false)[0];
      expect(Math.abs(ground.point.y - p.y), `bedCargo${i} is on the floor`).toBeLessThan(0.03);
    }
  });

  it('its hitch behind it, its handle hole ahead of it and its smoke out at the back, low down', () => {
    poseTorTailgate(model, 0);
    const [hitch, hole, tip] = ['towHitch', 'crankHole', 'exhaustTip'].map((n) => at(on(n)));
    expect(hitch.z).toBeLessThan(at(on('tailgate')).z);
    expect(Math.abs(hitch.x)).toBeLessThan(0.01);
    expect(Math.abs(hole.x)).toBeLessThan(0.1);
    expect(hole.z).toBeGreaterThan(at(on('headlampRim')).z);
    expect(hole.y).toBeLessThan(at(on('headlampRim')).y);
    expect(tip.z).toBeLessThan(layout.wheels.find((w) => !w.front).z);
    expect(tip.y).toBeLessThan(0.5);
    expect(at(on('exhaustJoint')).z, 'the joint is behind the silencer').toBeLessThan(middle(on('silencer')).z);
  });

  it('its wheels, each with what turns in it, named for its corner', () => {
    for (const w of layout.wheels) {
      expect(on(w.name).getObjectByName('spin').parent, w.name).toBe(on(w.name));
      expect([Math.sign(w.x), w.front], w.name).toEqual([w.name.endsWith('l') ? 1 : -1, w.name.includes('_f')]);
    }
  });

  it('its tank filler, on the skin of its right side where the job points', () => {
    const [x, y, z] = jobSpec('tor', 'plug').parts.tankFiller.spot;
    settle();
    const skin = meshes(on('bodyRoot'), (o) => o.visible && o.material.visible && !/^headlight/.test(o.name));
    const hit = new THREE.Raycaster(new THREE.Vector3(-3, y, z), new THREE.Vector3(1, 0, 0)).intersectObjects(skin, false)[0];
    expect(Math.abs(hit.point.x - x)).toBeLessThan(0.08);
  });
});

describe('what is fitted to the Tor', () => {
  it('a snorkel up its left wing, a chain on each wheel with their bag in the tub, and a pair of spotlamps, each hidden until it is on', async () => {
    const [{ model: kitted }] = await buildAllModels(['tor']);
    const find = (name) => kitted.getObjectByName(name);
    const place = (o) => { kitted.updateMatrixWorld(true); return o.getWorldPosition(new THREE.Vector3()); };
    const [snorkel, bag, spots] = [addSnorkel(kitted), addSnowChains(kitted), addSpotlamps(kitted)];
    expect([snorkel?.visible, !!bag, spots?.visible]).toEqual([false, true, false]);
    setSnorkel(kitted, true);
    expect(snorkel.visible).toBe(true);
    for (const n of ['snorkelBase', 'snorkelJoint', 'snorkelPipe']) expect(place(find(n)).x, n).toBeGreaterThan(0.2);
    expect(place(find('snorkelPipe')).y).toBeGreaterThan(place(find('snorkelBase')).y);
    setSnowChains(kitted, { fitted: [true, true, true, true], inBag: 0 });
    for (const w of layout.wheels) expect(find(w.name).getObjectByName('spin').getObjectByName('snowChain').visible, w.name).toBe(true);
    const tub = new THREE.Box3().setFromObject(find('bedProxy'));
    expect(place(bag).z > tub.min.z && place(bag).z < tub.max.z, 'the bag is in the tub').toBe(true);
    setSpotlamps(kitted, true, 1);
    expect(spots.visible && lit(spots.userData.lensMaterial)).toBe(true);
    const lenses = kitted.userData.spotLamps.map(place);
    expect(lenses.map((p) => Math.sign(p.x)).sort()).toEqual([-1, 1]);
    for (const p of lenses) expect(p.y, 'over the headlamps').toBeGreaterThan(place(find('headlampRim')).y);
    // Every place a job by hand names is on it once its kit is: the bare model has all but the snorkel's and the spotlamps'.
    expect(specProblems()).toEqual([]);
    const jobs = JOB_KINDS.filter((job) => jobSpec('tor', job));
    expect(jobs).toEqual(['plug', 'carb', 'tyre', 'sump', 'coolant', 'mounts', 'valves', 'boot', 'exhaustJoint', 'crash', 'newTyres', 'spotlamps', 'snorkel', 'electrics', 'cable']);
    for (const job of jobs) {
      const { steps, parts } = jobSpec('tor', job);
      for (const { on: key } of Object.values(steps).filter(Boolean)) {
        const p = parts[key];
        if (p?.node && !p.spot && !p.fixture && !p.at) expect(find(p.node) ?? p.near?.some(find), `${job}: ${key} (${p.node})`).toBeTruthy();
      }
    }
  });
});
