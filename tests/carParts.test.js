import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { poseTorDoors } from '../src/vehicle/torModel.ts';
import { poseCragBackDoor } from '../src/vehicle/cragModel.ts';
import { CRAG_LAYOUT, poseCabControls } from '../src/vehicle/cabModel.ts';
import { poseFinchHatch } from '../src/vehicle/finchModel.ts';
import { poseGriffinHatch } from '../src/vehicle/griffinModel.ts';
import { poseVauclairHatch } from '../src/vehicle/vauclairModel.ts';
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
  registration: [2, 'the number plates'],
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
    amysAtlas: [1, "Amy's"],
    steeringWheel: [1, 'the wheel itself'], wheelRim: [1, 'of it'], wheelSpokes: [1, 'of it'], wheelBoss: [1, 'its middle'], bossGap: [1, 'round its middle'], handbrakeLever: [1, 'the handbrake\'s own'], handbrakeGrip: [1, 'of it'], handbrakeButton: [1, 'of it'],
    ...PLUGS, wing: [2, 'the side ahead of each door'], fuelFlap: [1, 'the filler'], tailLampBody: [2, 'the tail lamps'], grille: [1, 'the dark behind the slats and the lamps'], grilleWall: [1, 'round it'], joinBacking: [1, 'the black behind the joins'], finchLPlate: [2, "Amy's L plates"], radiatorCap: [1, 'the coolant'], carb: [1, 'the carb'],
    floatBowl: [1, 'the carb'], intakeBoot: [1, 'the intake boot'], radio_cassette: [1, 'the radio'], rockerRadio: [1, "the radio's switch"], roadWheel_slots: [4, 'a wheel'], wheelDark: [4, "a wheel's slots"], wheelNuts: [4, 'a wheel off'],
  },
  griffin: {
    ...PLUGS, wing: [1, 'the side ahead of a door'], primerWing: [1, 'the side ahead of the other'], lining: [1, 'the headlining, over the screen and the hatch too'], jessSpoiler: [1, "Jess's"], jessSticker: [1, "Jess's"],
    jessStrip: [1, "Jess's"], scuttle: [1, 'under the screen'], expansionCap: [1, 'the coolant'], engineCover: [1, 'over the engine'], engineCoverRib0: [1, 'of it'], engineCoverRib1: [1, 'of it'], engineCoverRib2: [1, 'of it'],
    intakeBoot: [1, 'the intake boot'], silencerLiner: [1, 'the big exhaust'], silencerLip: [1, 'of it'], silencerBaffle: [1, 'of it'], silencerMouth: [1, 'of it'], radio_headunit: [1, 'the radio'],
    lightsKnob: [1, 'the lights'], roadWheel_trim: [3, 'a wheel'], wheelCap: [3, 'its trim'], trimVents: [3, 'its trim'], roadWheel_steel: [1, 'the wheel that lost its trim'], wheelNuts: [1, 'on that one'],
    archTrim: [1, 'round the wheels'], bumper: [2, 'front and back'], fuelFlap: [1, 'the filler'], grille: [1, 'the nose'], joinBacking: [1, 'the black behind the joins'], aerial: [1, 'the roof'], hornPush: [1, 'the wheel'], mudflap: [1, 'behind the wheels'], steeringWheel: [1, 'the wheel'], wheelRim: [1, 'of it'], wheelSpokes: [1, 'of it'], wheelMark: [1, 'of it'], wheelBoss: [1, 'of it'], handbrakeLever: [1, 'the handbrake'], handbrakeGrip: [1, 'of it'], handbrakeButton: [1, 'of it'], decal_badge: [2, 'the nose and the hatch'],
  },
  vauclair: {
    wing: [2, 'the side ahead of each door'], fuelFlap: [1, 'the filler'], tailLampBody: [2, 'the tail lamps'], expansionCap: [1, 'the coolant'], radio_cassette: [1, 'the radio'], pushRadio: [1, "the radio's switch"],
    roadWheel_trim: [4, 'a wheel'], wheelCap: [4, 'its trim'], trimVents: [4, 'its trim'], dent: [3, 'your knocks'], bottle: [2, 'in the door pocket'], aerial: [1, 'on the roof'], bumperFront: [1, 'the bumper'], bumperRear: [1, 'the bumper'],
    joinBacking: [1, 'the black behind the joins'], bumperRibs: [1, 'along both bumpers'], badge_VAUCLAIR: [1, "the maker's name"], badge_39D: [1, "the model's"], badge_grille: [1, "the maker's shield"], badge_wheel: [1, 'the same'],
    dashTray: [1, 'on the dash'], glovebox: [1, 'in the dash'], vent: [4, 'in the dash'], parcelShelf: [1, 'over the boot'],
    lining: [1, 'the headlining'], mudflap: [1, 'behind the wheels'], steeringWheel: [1, 'the wheel'], wheelRim: [1, 'of it'], wheelSpokes: [1, 'of it'], wheelBoss: [1, 'of it'],
    handbrakeLever: [1, "the handbrake's own"], handbrakeGrip: [1, 'of it'], handbrakeButton: [1, 'of it'],
  },
};

const HATCH = { finch: poseFinchHatch, griffin: poseGriffinHatch, vauclair: poseVauclairHatch };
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
      const glass = riding.find((o) => o.material.userData.glass && o.name !== 'mirrorGlass');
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

// The Crag (#2329): not one of the three cars, so a list and tests of its own, made and passing before its body was built again.

/** What the Crag has. */
const CRAG = {
  registration: [2, 'the number plates'],
  // Opens and shuts
  doorLeft: [1, 'swings out on its front edge'], doorRight: [1, 'swings out on its front edge'],
  backDoor: [1, 'swings on its right edge, the spare on it'], bonnet: [1, 'lifts on its hinges ahead of the screen'],
  bonnetSkin: [1, "the bonnet's outside"], bonnetFrame: [1, "the bonnet's underside"], bonnetCatch: [2, 'holds it down'],
  catchPlate: [2, 'of a catch'], catchLever: [2, 'of a catch'], bonnetStay: [1, 'holds the bonnet up'], stayRod: [1, 'of the stay'],
  stayEye: [1, 'of the stay'], stayHook: [1, 'of the stay'], seatBack_driver: [1, 'tips for the back bench'],
  seatBack_left: [1, 'tips for the back bench'], gloveboxLid: [1, 'in the dash'], gloveboxLatch: [1, 'of it'],
  gloveboxDark: [1, 'inside it'],
  // The fixed body
  body: [1, 'what the engine shakes'], bodyRoot: [1, 'everything but the wheels, on the ground at rest'], roof: [1, 'over the seats'],
  wingTop: [2, 'where a mug stands'], seatBox: [1, 'under the front seats'], mirror: [2, 'one each side'],
  mirrorGlass: [3, 'the two outside and the one inside, each with a live picture'], towHitch: [1, 'where a trailer couples'],
  // Glass
  wiper: [2, 'two on the screen'], wiperArm: [2, 'of a wiper'], wiperBlade: [2, 'of a wiper'],
  rainGlass: [1, 'where the rain lands on the screen'],
  // Controls
  steeringColumn: [1, 'holds the wheel'], handlebars: [1, 'the steering wheel'], gripLeft: [1, "the driver's left hand"],
  gripRight: [1, "the driver's right hand"], riderHands: [1, 'your hands on the wheel'], signalStalk: [1, 'the indicators'],
  wiperStalk: [1, 'the wipers'], ignitionKey: [1, 'turns with the key'], rockerHazard: [1, 'the hazards'], rockerLights: [1, 'the lights'],
  rockerRadio: [1, "the radio's switch"], radio_dab: [1, 'the radio'], gearLever: [1, 'moves in its gate'],
  transferKnob: [1, 'high and low range'], diffLockKnob: [1, 'the diff lock'], parkBrakeLever: [1, 'pulls up'],
  pedalClutch: [1, 'presses'], pedalBrake: [1, 'presses'], pedalAccel: [1, 'presses'], chokeKnob: [1, 'a hidden stand-in'],
  handThrottleKnob: [1, 'a hidden stand-in'], fuelTap: [1, 'a hidden stand-in'], chokeLever: [1, 'a hidden stand-in'],
  dash: [1, 'the dials and lamps'], dashHousing: [1, 'round the dials'], dashTop: [1, 'the shelf'], dashFace: [1, 'its face'],
  // Belts
  belt_driver: [1, 'worn or hung up'], belt_mid: [1, 'worn or hung up'], belt_left: [1, 'worn or hung up'],
  belt_rearLeft: [1, 'worn or hung up'], belt_rearMid: [1, 'worn or hung up'], belt_rearRight: [1, 'worn or hung up'],
  stowed: [6, 'a belt hung up'], worn: [6, 'a belt worn'], beltWebbing: [4, 'of a belt'], beltTongue: [6, 'of a belt'],
  beltWorn: [6, 'of a belt'], beltLoop: [4, 'of a belt'], beltReel: [6, 'of a belt'], beltBuckle: [6, 'of a belt'],
  beltButton: [6, 'of a belt'], beltStalk: [6, 'of a belt'],
  // Where a girl's feet go from each seat (#2330)
  footL_riderAnchor: [1, 'a foot'], footR_riderAnchor: [1, 'a foot'], footL_seatMid: [1, 'a foot'], footR_seatMid: [1, 'a foot'],
  footL_seatLeft: [1, 'a foot'], footR_seatLeft: [1, 'a foot'], footL_seatRearLeft: [1, 'a foot'], footR_seatRearLeft: [1, 'a foot'],
  footL_seatRearMid: [1, 'a foot'], footR_seatRearMid: [1, 'a foot'], footL_seatRearRight: [1, 'a foot'], footR_seatRearRight: [1, 'a foot'],
  // Seats: where you and the girls sit and look from, and the load behind
  riderAnchor: [1, "the driver's seat"], seatMid: [1, 'between the two'], seatLeft: [1, "the passenger's seat"],
  seatRearLeft: [1, 'on the back bench'], seatRearMid: [1, 'on the back bench'], seatRearRight: [1, 'on the back bench'],
  cameraAnchor: [1, 'the view from it'], cameraMid: [1, 'the view from it'], cameraLeft: [1, 'the view from it'],
  cameraRearLeft: [1, 'the view from it'], cameraRearMid: [1, 'the view from it'], cameraRearRight: [1, 'the view from it'],
  bedCargo0: [1, 'where a load stands'], bedCargo1: [1, 'where a load stands'], bedProxy: [1, 'what you look at to load it'],
  // Lights and running gear
  headlampRim: [1, 'off for a new bulb'], headlightBeam: [2, "a headlamp's beam"], headlightHalo: [2, "a headlamp's glow"],
  exhaustTip: [1, 'where the smoke comes out'], wheel_fl: [1, 'steers and rises'], wheel_fr: [1, 'steers and rises'],
  wheel_rl: [1, 'rises'], wheel_rr: [1, 'rises'], spin: [4, 'turns with the road'],
  // Under the bonnet and the truck: what a job works on
  engineBay: [1, 'drawn with the bonnet up'], oilFiller: [1, 'the oil top-up'], rockerCover: [1, 'the valves'],
  valveAdjusters: [1, 'the valves'], crankNut: [1, 'the valves'], sump: [1, 'the oil change'], engineMounts: [1, 'the engine out'],
  dipstickLoop: [1, 'the oil check'], radiatorCap: [1, 'the coolant'], thermostatHousing: [1, 'the thermostat'],
  hoseClip: [1, 'the coolant'], battery: [1, 'the battery out'], batteryRed: [1, 'its terminal'], batteryBlack: [1, 'its terminal'],
  batteryHoldDown: [1, 'its clamp'], throttleCable: [1, 'the cable'], airCleaner: [1, 'the filter'], airFilter: [1, 'the filter'],
  snorkelClamp: [1, 'the snorkel'], horn: [1, 'the horn'], silencer: [1, 'the silencer'], exhaustJoint: [1, 'the joint'],
};

describe('every part of the Crag', () => {
  let crag;
  beforeAll(async () => {
    [{ model: crag }] = await buildAllModels(['crag']);
  });
  const get = (name) => crag.getObjectByName(name);
  const settle = () => crag.updateMatrixWorld(true);

  it('is there, as many as there were, and nothing named is missing from the list', () => {
    const counted = {};
    crag.traverse((o) => { if (o.name && o.name !== 'quad') counted[o.name] = (counted[o.name] ?? 0) + 1; });
    expect(counted).toEqual(Object.fromEntries(Object.entries(CRAG).map(([n, [count]]) => [n, count])));
  });

  it('has the marks the rest of the game reads off the model', () => {
    for (const k of ['lensMaterial', 'tailMaterial', 'sideMaterial', 'signalMaterials', 'beams', 'beamMaterial', 'haloMaterial', 'seatMaterial', 'steerGain', 'liveMaterials', 'dash', 'metalBody', 'cleanMaterials', 'cabin']) {
      expect(crag.userData[k], k).toBeTruthy();
    }
    for (const n of ['doorLeft', 'doorRight', 'backDoor', 'bonnet', 'bonnetStay']) expect(get(n).userData.mudRest, n).toHaveLength(3); // the dirt on it moves with it
  });

  it('opens its side doors with their glass, and its back door with its glass and the spare', () => {
    for (const [side, name, sign] of [['left', 'doorLeft', 1], ['right', 'doorRight', -1]]) {
      const door = get(name);
      poseTorDoors(crag, { left: 0, right: 0 });
      settle();
      const glass = meshes(door, (o) => o.material.userData.glass)[0];
      expect(glass, `${name}'s glass`).toBeTruthy();
      const shut = [middle(glass).x, middle(door).x];
      poseTorDoors(crag, { [side]: 1 });
      settle();
      expect((middle(glass).x - shut[0]) * sign).toBeGreaterThan(0.2); // out at its own side
      expect((middle(door).x - shut[1]) * sign).toBeGreaterThan(0.2);
      poseTorDoors(crag, { left: 0, right: 0 });
    }
    const back = get('backDoor');
    expect(meshes(back, (o) => o.material.userData.glass).length).toBeGreaterThan(0);
    settle();
    const box = new THREE.Box3().setFromObject(back);
    expect(box.min.z).toBeLessThan(-1.95); // the spare stands out behind it
    const shut = middle(back);
    poseCragBackDoor(crag, 1);
    settle();
    expect(middle(back).z).toBeLessThan(shut.z - 0.3); // out behind,
    expect(middle(back).x).toBeLessThan(shut.x - 0.3); // and round to the right, its hinge's side
    poseCragBackDoor(crag, 0);
    settle();
  });

  it('lifts its bonnet on the stay over the engine, drawn only then', () => {
    poseBonnet(crag, 0);
    expect([get('engineBay').visible, get('bonnetStay').visible]).toEqual([false, false]);
    settle();
    const shut = middle(get('bonnetSkin')).y;
    poseBonnet(crag, 1);
    settle();
    expect([get('engineBay').visible, get('bonnetStay').visible]).toEqual([true, true]);
    expect(middle(get('bonnetSkin')).y).toBeGreaterThan(shut + 0.2);
    poseBonnet(crag, 0);
    settle();
  });

  it('works its controls: the seats tip, all six belts go on, the levers, pedals and wipers move', () => {
    poseCarSeats(crag, { left: 1, driver: 1 });
    for (const n of ['seatBack_left', 'seatBack_driver']) expect(get(n).rotation.x, n).toBeGreaterThan(0.5);
    poseCarSeats(crag, {});
    for (const seat of ['driver', 'mid', 'left', 'rearLeft', 'rearMid', 'rearRight']) {
      poseUtvBelts(crag, { [seat]: true });
      expect([get(`belt_${seat}`).getObjectByName('worn').visible, get(`belt_${seat}`).getObjectByName('stowed').visible], seat).toEqual([true, false]);
    }
    poseUtvBelts(crag, {});
    const NAMES = ['gearLever', 'transferKnob', 'diffLockKnob', 'parkBrakeLever', 'pedalClutch', 'pedalBrake', 'pedalAccel'];
    const still = () => NAMES.map((n) => [get(n).rotation.x + get(n).position.y, get(n).rotation.z]); // (the diff lock's knob is pushed down)
    const pose = (st) => { for (let i = 0; i < 40; i++) poseCabControls(crag, st); };
    pose({});
    const rest = still();
    pose({ gear: 1, gears: 5, park: true, low: true, locked: true, clutch: 1, brake: 1, throttle: 1 });
    still().forEach(([x, z], i) => expect(Math.abs(x - rest[i][0]) + Math.abs(z - rest[i][1]), NAMES[i]).toBeGreaterThan(0.02));
    pose({});
    const wipers = [];
    crag.traverse((o) => { if (o.name === 'wiper') wipers.push(o); });
    poseWipers(crag, 0);
    const parked = wipers.map((w) => w.rotation.z);
    poseWipers(crag, 1);
    expect(wipers.filter((w, i) => Math.abs(w.rotation.z - parked[i]) > 1)).toHaveLength(2);
    poseWipers(crag, 0);
  });

  it('sweeps its wipers over the glass the rain lands on, all the way across', () => {
    settle();
    const toGlass = get('rainGlass').matrixWorld.clone().invert();
    for (const blade of [0, 0.5, 1]) {
      poseWipers(crag, blade);
      settle();
      crag.traverse((o) => { if (o.name === 'wiper') expect(Math.abs(middle(o.getObjectByName('wiperBlade')).applyMatrix4(toGlass).z), `off the glass at ${blade}`).toBeLessThan(0.05); });
    }
    poseWipers(crag, 0);
    settle();
  });

  it('has every lamp on the side and at the end it lights', () => {
    settle();
    const { lensMaterial, sideMaterial, tailMaterial, signalMaterials } = crag.userData;
    const drawn = (mat, side, front) => meshes(crag, (o) => o.material === mat).some((o) => {
      const p = o.geometry.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).x * side > 0.2 && (front ? v.z > 1.2 : v.z < -1.2)) return true;
      return false;
    });
    for (const s of [1, -1]) {
      const mine = s > 0 ? signalMaterials.left : signalMaterials.right;
      expect([drawn(lensMaterial, s, true), drawn(sideMaterial, s, true), drawn(mine, s, true), drawn(mine, s, false), drawn(tailMaterial, s, false)], `side ${s}`).toEqual([true, true, true, true, true]);
      expect(drawn(mine, -s, true) || drawn(mine, -s, false), `an indicator on the wrong side ${s}`).toBe(false);
    }
    expect(drawn(signalMaterials.reverse, 1, false) || drawn(signalMaterials.reverse, -1, false), 'reversing lamp').toBe(true);
    const beams = [];
    crag.traverse((o) => { if (o.name === 'headlightBeam') beams.push(at(o)); });
    expect(beams.map((b) => Math.sign(b.x)).sort()).toEqual([-1, 1]);
    for (const b of beams) expect(b.z).toBeGreaterThan(1.4);
  });

  it('has the part every job works on, its seats in the cab, a view over each, its load, its hitch and its wheels', () => {
    expect(specProblems()).toEqual([]);
    const found = [];
    for (const job of JOB_KINDS) {
      const spec = jobSpec('crag', job);
      if (!spec) continue;
      found.push(job);
      for (const a of Object.values(spec.steps)) {
        const p = spec.parts[a.on];
        if (p?.node && !p.spot && CRAG[p.node]) expect(get(p.node), `${job}: ${a.on} (${p.node})`).toBeTruthy();
      }
    }
    expect(found).toEqual(['tyre', 'coolant', 'mounts', 'valves', 'exhaustJoint', 'crash', 'newTyres', 'spotlamps', 'snorkel', 'electrics', 'cable']);
    settle();
    const { min, max } = crag.userData.cabin;
    for (const [seat, camera] of [['riderAnchor', 'cameraAnchor'], ['seatMid', 'cameraMid'], ['seatLeft', 'cameraLeft'], ['seatRearLeft', 'cameraRearLeft'], ['seatRearMid', 'cameraRearMid'], ['seatRearRight', 'cameraRearRight']]) {
      const s = at(get(seat));
      for (const [i, k] of ['x', 'y', 'z'].entries()) expect(s[k] > min[i] && s[k] < max[i], `${seat} ${k}`).toBe(true);
      expect(at(get(camera)).y - s.y).toBeCloseTo(0.69, 2);
    }
    for (const n of ['bedCargo0', 'bedCargo1']) expect(at(get(n)).z).toBeLessThan(at(get('seatRearMid')).z - 0.3);
    expect(at(get('towHitch')).z).toBeLessThan(-1.95);
    expect(at(get('exhaustTip')).y).toBeLessThan(0.5);
    for (const w of CRAG_LAYOUT.wheels) expect(inside(get(w.name).getObjectByName('spin'), get(w.name))).toBe(true);
  });
});
