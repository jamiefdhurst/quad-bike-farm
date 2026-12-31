import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { looseParts } from './helpers/looseParts.js';
import { quickRays } from './helpers/rays.js';
import { corners, distance, goesThrough, meshes } from './helpers/shapeOf.js';
import { AG_BARS_AT, AG_FORK, AG_WHEELS, forkZ } from '../src/vehicle/shepherdBody.ts';
import { isSmallPart } from '../src/world/farDetail.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';

// The farm bike held to the real machine it was measured off (#2339), as the old bike is (tests/ploverShape.test.js): points marked in two to six photos of one
// machine and met in space, on whatever is built there, in the game's own metres (x out to its left, y up from the ground, z forward of the middle of the
// wheelbase). Its rule is the wheelbase: the game's 1.33 m to the real one's 1.345. The bars, the fork and what is on them aren't here: they stand where the
// hands and the upright axis they turn about are, 4 to 20 cm ahead of the real ones (docs/decisions/vehicles.md, #2339).

const SPEC = EXTRA_SPECS.find((s) => s.id === 'shepherd');
const NEAR = 0.02;
const SCALE = 1.33 / 1.345;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ["the front corner of the band on the tank's flank", 'bodyRoot', [0.130, 0.908, 0.144]],
  ["the band's back corner, by the seat", 'bodyRoot', [0.086, 0.837, -0.104]],
  ["the filler cap's top", 'tankCap', [0.040, 0.968, 0.085]],
  ["the front mudguard's tip", 'frontFender', [0, 0.685, 0.898]],
  ["the clutch cover's middle", 'clutchCover', [-0.131, 0.412, -0.066]],
  ["the side cover's front corner, at its foot", 'sidePanel', [0.116, 0.539, -0.172]],
  ["the side cover's front corner, at its top", 'sidePanel', [0.085, 0.698, -0.136]],
  ["the side cover's point", 'sidePanel', [0.160, 0.652, -0.410]],
  ["the rear rack's front corner", 'bodyRoot', [0.153, 0.868, -0.610]],
  ["the rear rack's foot", 'bodyRoot', [0.135, 0.747, -0.602]],
  ['the rear indicator', 'indicator', [0.211, 0.806, -0.978]],
  ['the tail lamp', 'tailLight', [0, 0.797, -0.984]],
  ["the mud flap's foot", 'mudFlap', [0, 0.410, -1.136]],
  ['the end of the back axle', 'wheel_rl', [0.111, 0.335, -0.650]],
];

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['shepherd']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, AG_WHEELS.radius, w.z); // where the game stands them, its springs hanging
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

const parts = (name) => { const all = []; model.traverse((o) => { if (o.name === name) all.push(o); }); return all; };
const part = (name) => parts(name)[0];
const box = (o) => new THREE.Box3().setFromObject(o, true);

describe('the farm bike’s shape', () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, p) => {
    const on = parts(name).flatMap(meshes).filter((m) => m.name !== 'headlightBeam');
    expect(Math.min(...on.map((m) => distance(m, new THREE.Vector3(...p))))).toBeLessThan(NEAR);
  });

  it('is as long, as wide, as high and as far between its wheels as the maker says, to 2 cm', () => {
    expect(layout.wheels[0].z - layout.wheels[1].z).toBeCloseTo(1.345 * SCALE, 3);
    const body = new THREE.Box3();
    for (const o of meshes(model)) if (!/Beam/.test(o.name)) body.expandByObject(o, true);
    const size = body.getSize(new THREE.Vector3());
    expect(Math.abs(size.z - 2.160 * SCALE), 'length').toBeLessThan(NEAR);
    expect(Math.abs(size.x - 0.930 * SCALE), 'width').toBeLessThan(NEAR);
    expect(Math.abs(body.max.y - 1.155 * SCALE), 'height').toBeLessThan(NEAR);
  });

  it('has a tank with flat flanks, wide at the front and drawn in to the seat, and a seat that dips and rises to a hump', () => {
    const tank = box(part('tank'));
    expect(tank.max.y).toBeGreaterThan(0.94);
    expect(tank.max.z - tank.min.z).toBeGreaterThan(0.36);
    const down = new THREE.Raycaster();
    const seatAt = (z) => { down.set(new THREE.Vector3(0.02, 2, z), new THREE.Vector3(0, -1, 0)); return down.intersectObjects([part('seat'), part('pillionSeat')], false)[0].point.y; };
    expect(seatAt(-0.55) - seatAt(-0.25)).toBeGreaterThan(0.05);
  });

  it('has nothing in the air: every piece of it, bolt, strap and rib, touches what holds it', () => {
    expect(looseParts(model, 0.0015, (o) => o.name === 'chain' || o.name === 'headlightBeam')).toEqual([]);
  });

  it('steers to full lock both ways with its bars, cables, fork, mudguard and wheel through nothing', () => {
    const lock = (SPEC.vehicle.maxSteerDeg * Math.PI) / 180;
    const pivot = new THREE.Vector3(0, 0, AG_BARS_AT[2]);
    const up = new THREE.Vector3(0, 1, 0);
    const poses = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((k) => (p) => p.sub(pivot).applyAxisAngle(up, k * lock).add(pivot));
    const reach = new THREE.Box3(new THREE.Vector3(-0.5, 0, 0.02), new THREE.Vector3(0.5, 1.3, 1.1));
    const inTheHead = (p) => p.y > 0.8 && p.y < 1 && Math.hypot(p.x, p.z - (forkZ(p.y) - AG_FORK.stem)) <= 0.055; // the stem in its bearings
    expect(goesThrough(model, [part('handlebars'), part('wheel_fl')].flatMap(meshes), poses, reach, inTheHead)).toEqual([]);
  }, 60000);

  it('swings its kickstart back and down beside the engine through nothing', () => {
    const pedal = part('kickStart');
    const at = pedal.getWorldPosition(new THREE.Vector3());
    const swing = (a) => (p) => p.sub(at).applyAxisAngle(new THREE.Vector3(1, 0, 0), a).add(at);
    const poses = [0.12, ...Array.from({ length: 13 }, (_, k) => (pedal.userData.sweep * k) / 12)].map(swing); // drawn back a little first, as the game does
    const reach = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(0.7, 0.7, 0.7));
    expect(goesThrough(model, meshes(pedal), poses, reach, (p) => Math.hypot(p.y - at.y, p.z - at.z) < 0.030 && p.x > at.x)).toEqual([]);
    const rubber = box(part('kickRubber')).getCenter(new THREE.Vector3());
    const down = swing(pedal.userData.sweep)(rubber.clone());
    expect(down.z).toBeLessThan(rubber.z - 0.08);
    expect(down.y).toBeLessThan(rubber.y - 0.08);
  }, 60000);

  it('swings its stands from folded to down through nothing, with its springs hanging, half down and right down', () => {
    const reach = new THREE.Box3(new THREE.Vector3(-0.35, -0.05, -0.62), new THREE.Vector3(0.35, 0.45, 0));
    const heights = layout.wheels.map(({ name }) => part(name).position.y);
    for (const lift of [0, 0.05, SPEC.vehicle.maxSuspensionTravel]) {
      const at = heights.map((y) => y + lift);
      layout.wheels.forEach(({ name }, i) => { part(name).position.y = at[i]; });
      poseSuspension(model, at);
      for (let k = 0; k <= 8; k++) {
        model.userData.stand(k / 8, at);
        model.updateMatrixWorld(true);
        for (const leg of part('stand').children) {
          const pivot = leg.getWorldPosition(new THREE.Vector3());
          expect(goesThrough(model, meshes(leg), [(p) => p], reach, (p) => p.distanceTo(pivot) < 0.034), `${leg.name}, ${k} eighths down, up ${lift}`).toEqual([]);
        }
      }
      layout.wheels.forEach(({ name }, i) => { part(name).position.set(layout.wheels[i].x, heights[i], layout.wheels[i].z); });
    }
    poseSuspension(model, heights);
    model.userData.stand(0, heights);
    model.updateMatrixWorld(true);
  }, 90000);

  it('keeps both tyres clear of everything as it stands, and with its springs right down', () => {
    const heights = layout.wheels.map(({ name }) => part(name).position.y);
    for (const lift of [0, SPEC.vehicle.maxSuspensionTravel]) {
      const at = heights.map((y) => y + lift);
      layout.wheels.forEach(({ name, x, z }, i) => part(name).position.set(x, at[i], z));
      poseSuspension(model, at);
      model.updateMatrixWorld(true);
      for (const [name, w] of [['wheel_fl', 0.080], ['wheel_rl', 0.100]]) {
        const hub = part(name).getWorldPosition(new THREE.Vector3());
        const spin = new Set(meshes(part(name).getObjectByName('spin')));
        const near = [];
        for (const o of meshes(model)) if (!spin.has(o)) for (const p of corners(o)) {
          const r = Math.hypot(p.y - hub.y, p.z - hub.z);
          if (Math.abs(p.x) < w / 2 && r > AG_WHEELS.radius - 0.05 && r < AG_WHEELS.radius + 0.001) near.push(`${o.name || o.parent.name} at ${p.toArray().map((v) => v.toFixed(2))}, up ${lift}`);
        }
        expect([...new Set(near)].slice(0, 8), name).toEqual([]);
      }
    }
    layout.wheels.forEach(({ name, x, z }, i) => part(name).position.set(x, heights[i], z));
    poseSuspension(model, heights);
    model.updateMatrixWorld(true);
  });

  it('keeps its shape from far off: its tank, seat, mudguards, tyres and rims stay when its small parts are left out', () => {
    for (const name of ['tank', 'seat', 'rearFender', 'frontFender', 'exhaustPipe', 'silencer', 'mudFlap']) expect(isSmallPart(part(name)) || !!part(name).userData.farOff, name).toBe(false);
    for (const w of ['wheel_fl', 'wheel_rl']) expect(meshes(part(w).getObjectByName('spin')).filter((o) => !isSmallPart(o)).length, `${w}'s tyre and its rim`).toBeGreaterThanOrEqual(2);
  });
});
