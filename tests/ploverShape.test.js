import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { looseParts } from './helpers/looseParts.js';
import { quickRays } from './helpers/rays.js';
import { openTubeEnds, tubeEnds } from './helpers/tubeEnds.js';
import { forkZ, PLOVER_BARS_AT, PLOVER_STOOD, PLOVER_WHEELS } from '../src/vehicle/ploverBody.ts';
import { isSmallPart } from '../src/world/farDetail.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { PLOVER_SPEC } from '../src/vehicle/quadSpecs.ts';

// The old bike held to the real machine it was measured off (#2340), as the mini moto is (tests/tz65Shape.test.js): points marked in two to seven photos of
// one machine and met in space, on whatever is built there. Its rule is the wheels: the game's 0.31 m tyre and 1.31 m wheelbase to the real one's, so the
// points are in the game's own metres (x out to its left, y up from the ground, z forward of the middle of the wheelbase). The bars aren't here: they stand
// where the hands are.

const NEAR = 0.02;

/** [what, the part it is on, the measured point]: a side of its own, as the two sides differ. */
const MEASURED = [
  ["the left lamp's bolt, in its ear", 'handlebars', [0.083, 0.871, 0.476]],
  ["the headlamp's rim, at its foot", 'handlebars', [0, 0.795, 0.534]],
  ["the fork's left cap", 'handlebars', [0.067, 0.901, 0.315]],
  ["the band round the left shroud", 'handlebars', [0.068, 0.669, 0.451]],
  ["the left gaiter's top", 'handlebars', [0.069, 0.490, 0.560]],
  ["the front mudguard's rear stay", 'handlebars', [0.057, 0.332, 0.332]],
  ["the front mudguard's front stay", 'handlebars', [0.060, 0.628, 0.727]],
  ["the front mudguard's crown", 'frontFender', [0, 0.737, 0.655]],
  ['the end of the front axle', 'wheel_fl', [0.092, 0.310, 0.655]],
  ["the filler cap's top", 'tankCap', [0.065, 0.840, 0.151]],
  ["the tank's side", 'tank', [0.139, 0.705, 0.150]],
  ["the tip of the tank's cream", 'tankPanel', [0.109, 0.657, -0.045]],
  ["the magneto's cap", 'magnetoCover', [0.129, 0.318, 0.015]],
  ["the sprocket's cap", 'magnetoCover', [0.107, 0.314, -0.089]],
  ["the horn's middle", 'bodyRoot', [0.099, 0.460, -0.276]],
  ["the primary cover's front", 'primaryCover', [-0.081, 0.317, 0.072]],
  ["the primary cover's back", 'primaryCover', [-0.069, 0.311, -0.243]],
  ["the primary cover's top", 'primaryCover', [-0.072, 0.393, -0.077]],
  ["the kickstart's elbow", 'kickStart', [-0.175, 0.456, -0.199]],
  ["the kickstart's rubber end", 'kickRubber', [-0.248, 0.453, -0.204]],
  ['the exhaust at the barrel', 'exhaustPipe', [-0.038, 0.427, 0.131]],
  ["the exhaust's bend", 'exhaustPipe', [-0.065, 0.318, 0.172]],
  ["the toolbox's top corner, at the back", 'bodyRoot', [-0.080, 0.533, -0.237]],
  ["the toolbox's low corner, in front", 'bodyRoot', [-0.082, 0.389, -0.118]],
  ["the brake pedal's pad", 'bodyRoot', [0.163, 0.244, 0.051]],
  ["the gear pedal's end", 'bodyRoot', [-0.179, 0.260, 0.020]],
  ["the carrier's back rail", 'bodyRoot', [0, 0.742, -0.812]],
  ['the tail lamp', 'tailLight', [0, 0.605, -1.032]],
  ["the rear mudguard's tip", 'rearFender', [0, 0.384, -1.050]],
];

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['plover']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, PLOVER_WHEELS.radius, w.z); // where the game stands them
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

const part = (name) => model.getObjectByName(name);
/** Everything drawn, for a ray to meet. */
const solid = () => { const all = []; model.traverseVisible((o) => { if (o.isMesh) all.push(o); }); return all; };
const meshes = (o) => { const all = []; o.traverseVisible((m) => { if (m.isMesh) all.push(m); }); return all; };

/** How far a mesh's surface is from a point in the world. */
function distance(mesh, p) {
  const local = mesh.worldToLocal(p.clone());
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const t = new THREE.Triangle();
  const hit = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i < g.attributes.position.count; i += 3) {
    t.setFromAttributeAndIndices(g.attributes.position, i, i + 1, i + 2);
    best = Math.min(best, t.closestPointToPoint(local, hit).distanceTo(local));
  }
  return best;
}
/** A mesh's triangles' corners in the world, in threes. */
const corners = (o) => { const { position } = o.geometry.attributes; const { index } = o.geometry; return Array.from({ length: index ? index.count : position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld)); };

/** What `moving` goes through as it is posed (each pose moves a corner in the world), its edges against every face still there near it, but where `joint` says they are meant to meet. */
function goesThrough(moving, poses, reach, joint) {
  const own = new Set(moving);
  const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const label = (o) => o.name || `${o.parent.name} #${o.material.color?.getHexString()}`;
  const fixed = solid().filter((o) => !own.has(o)).map((o) => {
    const c = corners(o);
    const near = [];
    for (let i = 0; i < c.length; i += 3) if (reach.intersectsTriangle(new THREE.Triangle(c[i], c[i + 1], c[i + 2]))) near.push(c[i], c[i + 1], c[i + 2]);
    return Object.assign(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(near), both), { name: label(o) });
  }).filter((m) => m.geometry.attributes.position.count);
  fixed.forEach((m) => m.updateMatrixWorld());
  const ray = new THREE.Raycaster();
  const through = new Set();
  poses.forEach((pose, k) => moving.forEach((o) => {
    const tris = corners(o).map(pose);
    for (let i = 0; i < tris.length; i += 3) for (let e = 0; e < 3; e++) {
      const a = tris[i + e];
      const way = tris[i + ((e + 1) % 3)].clone().sub(a);
      const far = way.length();
      if (far < 1e-5) continue;
      ray.set(a, way.divideScalar(far));
      ray.far = far;
      for (const h of ray.intersectObjects(fixed, false)) if (!joint(h.point)) through.add(`${label(o)} through ${h.object.name} at ${h.point.toArray().map((v) => v.toFixed(2))}, pose ${k}`);
    }
  }));
  return [...through].slice(0, 20);
}

describe('the old bike’s shape', () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, p) => {
    expect(Math.min(...meshes(part(name)).filter((m) => m.name !== 'headlightBeam').map((m) => distance(m, new THREE.Vector3(...p))))).toBeLessThan(NEAR);
  });

  it('is as long as the real one in the photos, on its wheelbase, with its bars as wide and as high as the hands make them', () => {
    expect(layout.wheels[0].z - layout.wheels[1].z).toBeCloseTo(1.31, 2);
    const body = new THREE.Box3();
    model.traverseVisible((o) => { if (o.isMesh && o.name !== 'headlightBeam') body.expandByObject(o, true); });
    const size = body.getSize(new THREE.Vector3());
    expect(Math.abs(size.z - 2.02), 'length').toBeLessThan(NEAR);
    expect(Math.abs(size.x - 0.72), 'width').toBeLessThan(0.03);
    expect(Math.abs(body.max.y - 0.975), 'height').toBeLessThan(0.03);
  });

  it('has nothing in the air: every piece of it, bolt, strap and rib, touches what holds it', () => {
    // The chain's links are laid along their run and not joined.
    expect(looseParts(model, 0.0015, (o) => o.name === 'chain' || o.name === 'headlightBeam')).toEqual([]);
  });

  it('steers to full lock both ways with its bars, cables, fork, mudguard and wheel through nothing', () => {
    const lock = (PLOVER_SPEC.vehicle.maxSteerDeg * Math.PI) / 180;
    const pivot = new THREE.Vector3(0, 0, PLOVER_BARS_AT[2]);
    const up = new THREE.Vector3(0, 1, 0);
    const poses = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((k) => (p) => p.sub(pivot).applyAxisAngle(up, k * lock).add(pivot));
    const reach = new THREE.Box3(new THREE.Vector3(-0.4, 0, 0.05), new THREE.Vector3(0.4, 1.2, 1.1));
    const inTheHead = (p) => Math.hypot(p.x, p.z - (forkZ(p.y) - 0.03)) <= 0.05; // the stem and its bearings
    expect(goesThrough([part('handlebars'), part('wheel_fl')].flatMap(meshes), poses, reach, inTheHead)).toEqual([]);
  }, 60000);

  it('swings its kickstart back and down beside the engine, through nothing, and stops short of the foot rest', () => {
    const pedal = part('kickStart');
    const at = pedal.getWorldPosition(new THREE.Vector3());
    const across = new THREE.Vector3(1, 0, 0);
    const swing = (a) => (p) => p.sub(at).applyAxisAngle(across, a).add(at);
    const poses = [0.12, ...Array.from({ length: 13 }, (_, k) => (pedal.userData.sweep * k) / 12)].map(swing); // drawn back a little first, as the game does
    const reach = new THREE.Box3().setFromCenterAndSize(at, new THREE.Vector3(0.6, 0.6, 0.6));
    expect(goesThrough(meshes(pedal), poses, reach, (p) => p.distanceTo(at) < 0.045)).toEqual([]);
    const rubber = new THREE.Box3().setFromObject(part('kickRubber')).getCenter(new THREE.Vector3());
    const down = swing(pedal.userData.sweep)(rubber.clone());
    expect(down.z).toBeLessThan(rubber.z - 0.08);
    expect(down.y).toBeLessThan(rubber.y - 0.08);
  }, 60000);

  it('swings its stand from folded to down through nothing, its springs hanging, as it stands parked and right down', () => {
    const stand = part('stand');
    const pivot = stand.getWorldPosition(new THREE.Vector3());
    const reach = new THREE.Box3().setFromCenterAndSize(pivot, new THREE.Vector3(0.5, 0.5, 0.5));
    const were = { turn: stand.rotation.x, scale: stand.scale.clone() };
    const heights = layout.wheels.map(({ name }) => part(name).position.y);
    for (const lift of [0, PLOVER_STOOD, PLOVER_SPEC.vehicle.maxSuspensionTravel]) {
      const at = heights.map((y) => y + lift);
      layout.wheels.forEach(({ name }, i) => { part(name).position.y = at[i]; });
      poseSuspension(model, at); // the brake's rod and the chain come up with the wheel
      for (let k = 0; k <= 12; k++) {
        model.userData.stand(k / 12, at);
        model.updateMatrixWorld(true);
        // It meets the frame at its pivot alone.
        expect(goesThrough(meshes(stand), [(p) => p], reach, (p) => Math.hypot(p.y - pivot.y, p.z - pivot.z) < 0.016 && Math.abs(p.x) < 0.07), `${k} twelfths down, up ${lift}`).toEqual([]);
      }
    }
    layout.wheels.forEach(({ name }, i) => { part(name).position.y = heights[i]; });
    poseSuspension(model, heights);
    stand.rotation.x = were.turn;
    stand.scale.copy(were.scale);
    model.updateMatrixWorld(true);
  }, 60000);

  it('keeps both tyres clear of everything as it stands, and the front one of the frame at full lock', () => {
    for (const [z, name, w] of [[PLOVER_WHEELS.frontZ, 'wheel_fl', PLOVER_WHEELS.width], [PLOVER_WHEELS.rearZ, 'wheel_rl', PLOVER_WHEELS.width]]) {
      const spin = new Set(meshes(part(name).getObjectByName('spin')));
      const near = [];
      for (const o of solid()) if (!spin.has(o)) for (const p of corners(o)) if (Math.abs(p.x) < w / 2 && Math.hypot(p.y - PLOVER_WHEELS.radius, p.z - z) > PLOVER_WHEELS.radius - 0.04 && Math.hypot(p.y - PLOVER_WHEELS.radius, p.z - z) < PLOVER_WHEELS.radius + 0.008) near.push(`${o.name || o.parent.name} at ${p.toArray().map((v) => v.toFixed(3))}`);
      expect([...new Set(near)].slice(0, 8), name).toEqual([]);
    }
  });

  it('shows no cut end of a tube: the cables’, the hose’s and the plug lead’s are each inside what holds them', () => {
    const rubber = part('gripLeft').material;
    const tubes = solid().filter((o) => o.material === rubber && !/^(grip|peg|kick|advance|points)/.test(o.name) && !o.parent.name.startsWith('spin') && tubeEnds(o).length);
    expect(tubes.length).toBeGreaterThan(3);
    const skins = ['numberPlate', 'rearFender', 'seat', 'frontFender'].map(part);
    expect(openTubeEnds(tubes, solid().filter((o) => !skins.includes(o) && !Array.isArray(o.material) && !o.material.transparent))).toEqual([]);
  });

  it('keeps its shape from far off: its tank, seat, mudguards, tyres and rims stay when its small parts are left out', () => {
    for (const name of ['tank', 'seat', 'rearFender', 'frontFender', 'exhaustPipe', 'silencer', 'numberPlate']) expect(isSmallPart(part(name)) || !!part(name).userData.farOff, name).toBe(false);
    for (const w of ['wheel_fl', 'wheel_rl']) expect(meshes(part(w).getObjectByName('spin')).filter((o) => !isSmallPart(o)).length, `${w}'s tyre and its rim`).toBeGreaterThanOrEqual(2);
  });
});
