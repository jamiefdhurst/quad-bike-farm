import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { poseTorDoors } from '../src/vehicle/torModel.ts';
import { poseFinchHatch } from '../src/vehicle/finchModel.ts';
import { poseGriffinHatch } from '../src/vehicle/griffinModel.ts';
import { pose309Hatch } from '../src/vehicle/vauclairModel.ts';
import { poseCarControls, poseCarSeats, carLayout, CARS } from '../src/vehicle/carModel.ts';
import { poseUtvBelts } from '../src/vehicle/utvModel.ts';
import { poseBonnet } from '../src/vehicle/engineBay.ts';
import { poseWipers } from '../src/vehicle/wiperModel.ts';
import { setSignalLamps } from '../src/vehicle/quadModel.ts';
import { jobSpec, specProblems } from '../src/workshop/handJob.ts';
import { JOB_KINDS } from '../src/workshop/benchJobs.ts';

// Every part a car has and what it does (#2311), so a car's body can be built again with nothing lost on the way: the lists below are what the
// three had before the Finch was rebuilt, each part with how many of it there are where there is more than one, and what each is for. The
// tests after them work the parts (open, turn, light, sweep) on every car. A part that goes missing fails by name, and so does a new one
// that nobody has put on the list.

/** What every car has: name -> [how many, what it is for]. */
const EVERY_CAR = {
  bodyRoot: [1, 'everything but the wheels, on the ground at rest'], body: [1, 'what the engine shakes'],
  // Opens and shuts
  doorLeft: [1, 'swings out on its front edge'], doorRight: [1, 'swings out on its front edge'], doorPanel: [2, "a door's skin"], doorHandle: [2, 'on each door'],
  mirror: [2, 'on each door'], mirrorGlass: [3, 'the two door mirrors and the one inside, each with a live picture'],
  hatch: [1, 'lifts on its hinge at the roof'], hatchHandle: [1, 'on the hatch'], hatchStrutLeft: [1, 'stretches as the hatch lifts'], hatchStrutRight: [1, 'stretches as the hatch lifts'],
  bonnet: [1, 'lifts on its hinge ahead of the screen'], bonnetSkin: [1, "the bonnet's outside"], bonnetFrame: [1, "the bonnet's underside"], striker: [1, "the bonnet's catch"],
  bonnetStay: [1, 'holds the bonnet up'], stayRod: [1, 'of the stay'], stayEye: [1, 'of the stay'], stayHook: [1, 'of the stay'],
  seatBack_driver: [1, 'tips for the back seat'], seatBack_left: [1, 'tips for the back seat'],
  // The fixed body
  quarter: [2, 'the side behind each door'], sill: [2, 'under each door'], quarterGlass: [2, 'the fixed side glass'], cPillar: [2, 'beside the hatch'], roof: [1, 'over the seats'],
  // Glass
  wiper: [3, 'two on the screen, one on the hatch'], wiperArm: [3, 'of a wiper'], wiperBlade: [3, 'of a wiper'], rainGlass: [1, 'where the rain lands on the screen'],
  // Controls
  steeringColumn: [1, 'holds the wheel'], handlebars: [1, 'the steering wheel'], gripLeft: [1, "the driver's left hand"], gripRight: [1, "the driver's right hand"], riderHands: [1, 'your hands on the wheel'],
  signalStalk: [1, 'the indicators'], wiperStalk: [1, 'the wipers'], ignitionKey: [1, 'turns with the key'], hazardSwitch: [1, 'the hazards'],
  gearLever: [1, 'moves in its gate'], parkBrakeLever: [1, 'pulls up'], chokeKnob: [1, 'pulls out'], pedalClutch: [1, 'presses'], pedalBrake: [1, 'presses'], pedalAccel: [1, 'presses'],
  fuelTap: [1, 'a hidden stand-in'], chokeLever: [1, 'a hidden stand-in'], dash: [1, 'the dials and lamps'], dashHousing: [1, 'round the dials'],
  // Belts
  belt_driver: [1, 'worn or hung up'], belt_left: [1, 'worn or hung up'], belt_rearLeft: [1, 'worn or hung up'], belt_rearRight: [1, 'worn or hung up'],
  stowed: [4, 'a belt hung up'], worn: [4, 'a belt worn'], beltWebbing: [4, 'of a belt'], beltTongue: [4, 'of a belt'], beltWorn: [4, 'of a belt'], beltLoop: [4, 'of a belt'], beltReel: [4, 'of a belt'],
  beltBuckle: [4, 'of a belt'], beltButton: [4, 'of a belt'], beltStalk: [4, 'of a belt'],
  // Seats: where you and the girls sit, look from and put your feet
  riderAnchor: [1, "the driver's seat"], seatLeft: [1, "the passenger's seat"], seatRearLeft: [1, 'a back seat'], seatRearRight: [1, 'a back seat'],
  cameraAnchor: [1, 'the view from it'], cameraLeft: [1, 'the view from it'], cameraRearLeft: [1, 'the view from it'], cameraRearRight: [1, 'the view from it'],
  footL_riderAnchor: [1, 'a foot'], footR_riderAnchor: [1, 'a foot'], footL_seatLeft: [1, 'a foot'], footR_seatLeft: [1, 'a foot'],
  footL_seatRearLeft: [1, 'a foot'], footR_seatRearLeft: [1, 'a foot'], footL_seatRearRight: [1, 'a foot'], footR_seatRearRight: [1, 'a foot'],
  // Lights and running gear
  headlightBeam: [2, "a headlamp's beam"], headlightHalo: [2, "a headlamp's glow"], exhaustTip: [1, 'where the smoke comes out'],
  wheel_fl: [1, 'steers and rises'], wheel_fr: [1, 'steers and rises'], wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'], wheelBarrel: [4, 'of a wheel'], wheelFace: [4, 'of a wheel'],
  // Under the bonnet and the car: what a job works on
  engineBay: [1, 'drawn with the bonnet up'], dipstickLoop: [1, 'the oil check'], oilFiller: [1, 'the oil top-up'], rockerCover: [1, 'the valves'], valveAdjusters: [1, 'the valves'], crankNut: [1, 'the valves'],
  sump: [1, 'the oil change'], engineMounts: [1, 'the engine out'], thermostatHousing: [1, 'the thermostat'], hoseClip: [1, 'the coolant'], battery: [1, 'the battery out'], batteryRed: [1, 'its terminal'],
  batteryBlack: [1, 'its terminal'], batteryHoldDown: [1, 'its clamp'], airCleaner: [1, 'the filter'], airFilter: [1, 'the filter'], throttleCable: [1, 'the cable'], exhaustJoint: [1, 'the joint'], silencer: [1, 'the silencer'],
};

const PLUGS = Object.fromEntries([1, 2, 3, 4].flatMap((n) => [[`plugSeat${n}`, [1, 'a plug']], [`plugCap${n}`, [1, 'pulls off a plug']]]));

/** And what each has of its own. */
const ITS_OWN = {
  finch: {
    steeringWheel: [1, 'the wheel itself'], wheelRim: [1, 'of it'], wheelSpokes: [1, 'of it'], wheelBoss: [1, 'its middle'], bossGap: [1, 'round its middle'], handbrakeLever: [1, 'the handbrake\'s own'], handbrakeGrip: [1, 'of it'], handbrakeButton: [1, 'of it'],
    ...PLUGS, wing: [2, 'the side ahead of each door'], fuelFlap: [1, 'the filler'], tailLampBody: [2, 'the tail lamps'], finchLPlate: [2, "Amy's L plates"], radiatorCap: [1, 'the coolant'], carb: [1, 'the carb'],
    floatBowl: [1, 'the carb'], intakeBoot: [1, 'the intake boot'], radio_cassette: [1, 'the radio'], rockerRadio: [1, "the radio's switch"], roadWheel_slots: [4, 'a wheel'], wheelDark: [4, "a wheel's slots"], wheelNuts: [4, 'a wheel off'],
  },
  griffin: {
    ...PLUGS, wing: [1, 'the side ahead of a door'], primerWing: [1, 'the side ahead of the other'], lining: [1, 'the headlining'], header: [1, 'over the screen'], headerRear: [1, 'over the hatch'], jessSpoiler: [1, "Jess's"], jessSticker: [1, "Jess's"],
    jessStrip: [1, "Jess's"], scuttle: [1, 'under the screen'], expansionCap: [1, 'the coolant'], engineCover: [1, 'over the engine'], engineCoverRib0: [1, 'of it'], engineCoverRib1: [1, 'of it'], engineCoverRib2: [1, 'of it'],
    intakeBoot: [1, 'the intake boot'], apron: [1, 'the nose'], silencerLiner: [1, 'the big exhaust'], silencerLip: [1, 'of it'], silencerBaffle: [1, 'of it'], silencerMouth: [1, 'of it'], radio_headunit: [1, 'the radio'],
    lightsKnob: [1, 'the lights'], roadWheel_trim: [3, 'a wheel'], wheelCap: [3, 'its trim'], trimVents: [3, 'its trim'], roadWheel_steel: [1, 'the wheel that lost its trim'], wheelNuts: [1, 'on that one'],
  },
  vauclair: {
    wing: [2, 'the side ahead of each door'], fuelFlap: [1, 'the filler'], tailLampBody: [2, 'the tail lamps'], expansionCap: [1, 'the coolant'], radio_cassette: [1, 'the radio'], pushRadio: [1, "the radio's switch"],
    roadWheel_trim: [4, 'a wheel'], wheelCap: [4, 'its trim'], trimVents: [4, 'its trim'], dent: [3, 'your knocks'], bottle: [2, 'in the door pocket'], aerial: [1, 'on the roof'], bumperFront: [1, 'the bumper'], bumperRear: [1, 'the bumper'],
    dashTray: [1, 'on the dash'], glovebox: [1, 'in the dash'], vent: [4, 'in the dash'], parcelShelf: [1, 'over the boot'],
  },
};

const HATCH = { finch: poseFinchHatch, griffin: poseGriffinHatch, vauclair: pose309Hatch };
/** How far a front blade's middle may stand off the glass anywhere in its sweep, as each car's did: the other two's lift away by 10 cm half way over. */
const OFF_GLASS = { finch: 0.05, griffin: 0.11, vauclair: 0.11 };
const KINDS = ['finch', 'griffin', 'vauclair'];

let cars;
beforeAll(async () => {
  cars = Object.fromEntries((await buildAllModels(KINDS)).map((m) => [m.id, m]));
});

const at = (o) => o.getWorldPosition(new THREE.Vector3());
/** The middle of what a mesh draws, in the world. */
const middle = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
const inside = (o, root) => { for (let p = o; p; p = p.parent) if (p === root) return true; return false; };
const meshes = (model, test) => {
  const out = [];
  model.traverse((o) => { if (o.isMesh && test(o)) out.push(o); });
  return out;
};

it('checks every car the game has', () => {
  expect(Object.keys(CARS).sort()).toEqual([...KINDS].sort());
  expect(Object.keys(cars).sort()).toEqual([...KINDS].sort());
});

describe.each(KINDS)('every part of the %s', (kind) => {
  const model = () => cars[kind].model;
  const get = (name) => model().getObjectByName(name);
  const settle = () => model().updateMatrixWorld(true);

  it('is there, as many as there were, and nothing named is missing from the list', () => {
    const counted = {};
    model().traverse((o) => { if (o.name && o.name !== 'quad') counted[o.name] = (counted[o.name] ?? 0) + 1; });
    const listed = Object.fromEntries(Object.entries({ ...EVERY_CAR, ...ITS_OWN[kind] }).map(([n, [count]]) => [n, count]));
    expect(counted).toEqual(listed);
  });

  it('has the marks the rest of the game reads off the model', () => {
    for (const k of ['lensMaterial', 'tailMaterial', 'signalMaterials', 'beams', 'beamMaterial', 'haloMaterial', 'seatMaterial', 'steerGain', 'liveMaterials', 'dash', 'metalBody', 'cleanMaterials', 'cabin']) expect(model().userData[k], k).toBeTruthy();
    for (const n of ['doorLeft', 'doorRight', 'hatch', 'bonnet', 'bonnetStay']) expect(get(n).userData.mudRest, n).toHaveLength(3); // the dirt on it moves with it
  });

  it('opens its doors, each taking its glass, its mirror, its handle and its card with it', () => {
    for (const [side, name] of [['left', 'doorLeft'], ['right', 'doorRight']]) {
      const door = get(name);
      const sign = side === 'left' ? 1 : -1;
      const riding = meshes(door, () => true);
      expect(riding.filter((o) => o.material.userData.glass).length, `${name}'s glass`).toBeGreaterThan(0);
      expect(riding.some((o) => model().userData.cleanMaterials.includes(o.material)), `${name}'s card`).toBe(true);
      for (const n of ['mirror', 'mirrorGlass']) expect(door.getObjectByName(n), `${name}'s ${n}`).toBeTruthy();
      poseTorDoors(model(), { left: 0, right: 0 });
      settle();
      const glass = riding.find((o) => o.material.userData.glass);
      const shut = middle(glass);
      const panelShut = middle(door).x * sign;
      poseTorDoors(model(), { left: side === 'left' ? 1 : 0, right: side === 'right' ? 1 : 0 });
      settle();
      expect((middle(glass).x - shut.x) * sign).toBeGreaterThan(0.2); // out at its own side
      expect(middle(door).x * sign).toBeGreaterThan(panelShut + 0.2);
      poseTorDoors(model(), { left: 0, right: 0 });
      settle();
    }
  });

  it('lifts its hatch on two struts with its glass, its wiper and its handle on it, and the plate behind', () => {
    const hatch = get('hatch');
    expect(meshes(hatch, (o) => o.material.userData.glass).length).toBeGreaterThan(0);
    for (const n of ['wiper', 'hatchHandle']) expect(hatch.getObjectByName(n), n).toBeTruthy();
    const long = () => ['hatchStrutLeft', 'hatchStrutRight'].map((n) => get(n).scale.z);
    HATCH[kind](model(), 0);
    settle();
    const shut = middle(hatch);
    const [l0, r0] = long();
    HATCH[kind](model(), 1);
    settle();
    expect(middle(hatch).y).toBeGreaterThan(shut.y + 0.3);
    const [l1, r1] = long();
    expect(l1).toBeGreaterThan(l0 + 0.05);
    expect(r1).toBeGreaterThan(r0 + 0.05);
    for (const n of ['hatchStrutLeft', 'hatchStrutRight']) { // each strut's far end is still on the hatch
      const end = new THREE.Vector3(0, 0, 1).applyMatrix4(get(n).matrixWorld);
      expect(end.distanceTo(new THREE.Vector3(...get(n).userData.hatchEnd).applyMatrix4(hatch.matrixWorld)), n).toBeLessThan(0.01);
    }
    HATCH[kind](model(), 0);
    settle();
  });

  it('lifts its bonnet on the stay over the engine, drawn only then', () => {
    poseBonnet(model(), 0);
    expect([get('engineBay').visible, get('bonnetStay').visible]).toEqual([false, false]);
    settle();
    const shut = middle(get('bonnetSkin')).y;
    poseBonnet(model(), 1);
    settle();
    expect([get('engineBay').visible, get('bonnetStay').visible]).toEqual([true, true]);
    expect(middle(get('bonnetSkin')).y).toBeGreaterThan(shut + 0.2);
    poseBonnet(model(), 0);
    settle();
  });

  it('works its controls: the seats tip, the belts go on, the levers, pedals and wipers move', () => {
    poseCarSeats(model(), { left: 1, driver: 1 });
    for (const n of ['seatBack_left', 'seatBack_driver']) expect(get(n).rotation.x, n).toBeGreaterThan(0.5);
    poseCarSeats(model(), {});
    for (const seat of ['driver', 'left', 'rearLeft', 'rearRight']) {
      poseUtvBelts(model(), { [seat]: true });
      expect([get(`belt_${seat}`).getObjectByName('worn').visible, get(`belt_${seat}`).getObjectByName('stowed').visible], seat).toEqual([true, false]);
    }
    poseUtvBelts(model(), {});
    const still = () => ({ gear: get('gearLever').rotation.x, park: get('parkBrakeLever').rotation.x, choke: get('chokeKnob').position.z, clutch: get('pedalClutch').rotation.x, brake: get('pedalBrake').rotation.x, throttle: get('pedalAccel').rotation.x });
    for (let i = 0; i < 40; i++) poseCarControls(model(), {});
    const rest = still();
    for (let i = 0; i < 40; i++) poseCarControls(model(), { gear: 1, gears: 4, choke: 1, park: true, clutch: 1, brake: 1, throttle: 1 });
    const worked = still();
    for (const k of Object.keys(rest)) expect(Math.abs(worked[k] - rest[k]), k).toBeGreaterThan(0.02);
    for (let i = 0; i < 40; i++) poseCarControls(model(), {});
    const wipers = [];
    model().traverse((o) => { if (o.name === 'wiper') wipers.push(o); });
    poseWipers(model(), 0);
    const parked = wipers.map((w) => w.rotation.z);
    poseWipers(model(), 1);
    // The two on the screen sweep; the one on the hatch is there and stands parked, on all three.
    expect(wipers.map((w, i) => Math.abs(w.rotation.z - parked[i]) > 1).filter(Boolean)).toHaveLength(2);
    poseWipers(model(), 0);
  });

  it('sweeps its wipers over the glass: the front blades lie on the screen the rain lands on, all the way across', () => {
    const rain = get('rainGlass');
    settle();
    const toGlass = rain.matrixWorld.clone().invert();
    const front = [];
    model().traverse((o) => { if (o.name === 'wiper' && at(o).z > 0) front.push(o); });
    expect(front).toHaveLength(2);
    for (const blade of [0, 0.5, 1]) {
      poseWipers(model(), blade);
      settle();
      for (const w of front) {
        const p = middle(w.getObjectByName('wiperBlade')).applyMatrix4(toGlass);
        expect(Math.abs(p.z), `off the glass at ${blade}`).toBeLessThan(OFF_GLASS[kind]);
      }
    }
    poseWipers(model(), 0);
    settle();
  });

  it('has every lamp, on the side and at the end it lights: two headlamps, four indicators, two tail lamps, a reversing lamp', () => {
    settle();
    const { lensMaterial, tailMaterial, signalMaterials } = model().userData;
    const lamps = (mat) => meshes(model(), (o) => o.material === mat).flatMap((o) => { // where a material is drawn, by the side and end of each triangle
      const p = o.geometry.attributes.position;
      const v = new THREE.Vector3();
      return Array.from({ length: p.count }, (_, i) => v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
    });
    const drawn = (mat, side, front) => lamps(mat).some((p) => p.x * side > 0.2 && (front ? p.z > 1.2 : p.z < -1.2));
    for (const s of [1, -1]) {
      expect(drawn(lensMaterial, s, true), `headlamp ${s}`).toBe(true);
      expect(drawn(tailMaterial, s, false), `tail lamp ${s}`).toBe(true);
      const mine = s > 0 ? signalMaterials.left : signalMaterials.right;
      expect(drawn(mine, s, true), `front indicator ${s}`).toBe(true);
      expect(drawn(mine, s, false), `rear indicator ${s}`).toBe(true);
      expect(drawn(mine, -s, true) || drawn(mine, -s, false), `an indicator on the wrong side ${s}`).toBe(false);
    }
    expect(drawn(signalMaterials.reverse, 1, false) || drawn(signalMaterials.reverse, -1, false) || lamps(signalMaterials.reverse).some((p) => p.z < -1.2), 'reversing lamp').toBe(true);
    const beams = [];
    model().traverse((o) => { if (o.name === 'headlightBeam') beams.push(at(o)); });
    expect(Math.min(...beams.map((b) => b.x))).toBeLessThan(-0.3);
    expect(Math.max(...beams.map((b) => b.x))).toBeGreaterThan(0.3);
    for (const b of beams) expect(b.z).toBeGreaterThan(1.4);
    setSignalLamps(model(), { left: true, right: false, reverse: 1 });
    expect([signalMaterials.left, signalMaterials.right, signalMaterials.reverse].map((m) => m.emissive.getHex() !== 0)).toEqual([true, false, true]);
    setSignalLamps(model(), { left: false, right: false, reverse: 0 });
  });

  it('has a mirror on each door and one inside, each facing back at you', () => {
    settle();
    const glass = meshes(model(), (o) => o.name === 'mirrorGlass').map(middle);
    expect(glass.filter((p) => p.x > 0.7)).toHaveLength(1);
    expect(glass.filter((p) => p.x < -0.7)).toHaveLength(1);
    expect(glass.filter((p) => Math.abs(p.x) < 0.1)).toHaveLength(1);
  });

  it('has the part every job works on', () => {
    expect(specProblems()).toEqual([]);
    const found = [];
    for (const job of JOB_KINDS) {
      const spec = jobSpec(kind, job);
      if (!spec) continue;
      found.push(job);
      for (const a of Object.values(spec.steps)) {
        const p = spec.parts[a.on];
        if (p?.node && !p.spot) expect(get(p.node), `${job}: ${a.on} (${p.node})`).toBeTruthy();
      }
    }
    expect(found.length).toBe({ finch: 12, griffin: 11, vauclair: 8 }[kind]);
  });

  it('has its seats in the cabin, a view over each and its feet on the floor, its plates at both ends and its smoke at the back', () => {
    settle();
    const { min, max } = model().userData.cabin;
    for (const [seat, camera] of [['riderAnchor', 'cameraAnchor'], ['seatLeft', 'cameraLeft'], ['seatRearLeft', 'cameraRearLeft'], ['seatRearRight', 'cameraRearRight']]) {
      const s = at(get(seat));
      const eye = at(get(camera));
      for (const [i, k] of ['x', 'y', 'z'].entries()) expect(s[k] > min[i] && s[k] < max[i], `${seat} ${k}`).toBe(true);
      expect(eye.y - s.y).toBeCloseTo(0.66, 2);
      for (const foot of ['footL_', 'footR_']) expect(at(get(foot + seat)).y, foot + seat).toBeLessThan(s.y - 0.1);
    }
    const tip = at(get('exhaustTip'));
    expect(tip.z).toBeLessThan(CARS[kind].tail + 0.2);
    expect(tip.y).toBeLessThan(0.5);
  });

  it('has its wheels where the physics has them', () => {
    for (const w of carLayout(kind).wheels) {
      expect(inside(get(w.name).getObjectByName('spin'), get(w.name))).toBe(true);
      expect(CARS[kind].wheelbase).toBeCloseTo(2 * Math.abs(w.z), 3);
    }
  });
});
