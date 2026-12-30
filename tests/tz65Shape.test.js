import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { looseParts } from './helpers/looseParts.js';
import { quickRays } from './helpers/rays.js';
import { openTubeEnds, tubeEnds } from './helpers/tubeEnds.js';
import { fairNet } from '../src/vehicle/detail/plastics.ts';
import { COVER, SEAT, TAIL, TZ_BARS_AT, TZ_SCALE, TZ_WHEELS, WING, headZ, real } from '../src/vehicle/tz65Body.ts';
import { isSmallPart } from '../src/world/farDetail.ts';
import { EXTRA_SPECS } from '../src/vehicle/quadSpecs.ts';

// The mini moto held to the real machine it was measured off (#2338), as the kids' quad is (tests/juniorShape.test.js): points marked in eight photos of
// one press machine and met in space (real metres: x out to its left, y up from the ground, z forward of the back axle), on whatever is built there. Its
// rule is the wheelbase: the game's 1.05 m to the published 1.14, so every length is 0.921 of the real one's. The fork, the bars and the number board
// aren't here: they lean to our steering column, which stands where the hands are, 12 cm further forward (tz65Body.ts).

const NEAR = 0.02;

/** [what, the part it is on, the measured point]: a side of its own, as the two sides differ. */
const MEASURED = [
  ["the left shroud's front tip", 'shroud', [0.184, 0.705, 0.871]],
  ["the right shroud's front tip", 'shroud', [-0.184, 0.705, 0.871]],
  ["the shroud's top, beside the tank", 'shroud', [0.072, 0.796, 0.670]],
  ["the left shroud's low tip, beside the radiator", 'shroud', [0.135, 0.523, 0.704]],
  ["the right shroud's, shorter", 'shroud', [-0.187, 0.621, 0.766]],
  ["the left number board's back tip", 'sideBoard', [0.105, 0.697, 0.022]],
  ["the right one's, out over the silencer", 'sideBoard', [-0.145, 0.696, 0.020]],
  ["the left board's foot", 'sideBoard', [0.106, 0.575, 0.314]],
  ["the right board's foot", 'sideBoard', [-0.112, 0.572, 0.311]],
  ["the rear mudguard's tip", 'tail', [0, 0.782, -0.197]],
  ["the front mudguard's tip", 'frontFender', [0, 0.655, 1.288]],
  ["the front mudguard's foot, behind the wheel", 'frontFender', [0, 0.457, 0.784]],
  ["the fuel cap's top", 'tankCap', [0, 0.852, 0.674]],
  ["the seat's nose", 'seat', [0.026, 0.822, 0.630]],
  ["the seat's back, on top", 'seat', [0.021, 0.792, 0.047]],
  ["the seat's back corner, low at the side", 'seatGrip', [0.082, 0.737, 0.168]],
  ["the swingarm's pivot", 'swingarm', [0.105, 0.392, 0.433]],
  ["the clutch's cover", 'crankcase', [-0.120, 0.414, 0.536]],
  ["the silencer's front", 'silencer', [-0.093, 0.532, 0.188]],
  ["the silencer's back", 'silencerCap', [-0.120, 0.683, 0.005]],
];

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['tz65']);
  for (const w of layout.wheels) model.getObjectByName(w.name).position.set(w.x, TZ_WHEELS.radius, w.z); // where the game stands them
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

const part = (name) => model.getObjectByName(name);
/** Everything drawn, for a ray to meet. */
const solid = () => { const all = []; model.traverseVisible((o) => { if (o.isMesh) all.push(o); }); return all; };
const box = (...names) => names.reduce((b, n) => b.union(new THREE.Box3().setFromObject(part(n))), new THREE.Box3());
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

describe('the mini moto’s shape', () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, p) => {
    expect(Math.min(...meshes(part(name)).map((m) => distance(m, new THREE.Vector3(...real(p)))))).toBeLessThan(NEAR);
  });

  it('is the published length and wheelbase, and as wide and high as its fixed grips make it', () => {
    expect(layout.wheels[0].z - layout.wheels[1].z).toBeCloseTo(1.14 * TZ_SCALE, 2);
    const all = new THREE.Box3().setFromObject(model, true);
    const size = all.getSize(new THREE.Vector3()).divideScalar(TZ_SCALE);
    expect(Math.abs(size.z - 1.615), 'length').toBeLessThan(NEAR);
    expect(Math.abs(size.x - 0.760), 'width').toBeLessThan(NEAR);
    expect(Math.abs(all.max.y / TZ_SCALE - 1.000), 'height').toBeLessThan(NEAR);
  });

  it('has nothing in the air: every piece of it, bolt, strap and rib, touches what holds it', () => {
    // The chain's links are laid along their run and not joined.
    expect(looseParts(model, 0.0015, (o) => o.name === 'chain')).toEqual([]);
  });

  it('is open round its engine and nowhere else: no light through where its mouldings meet', () => {
    const all = solid();
    const open = [];
    const along = (line, n) => line.slice(1).flatMap((b, i) => Array.from({ length: n }, (_, k) => line[i].map((v, j) => v + (b[j] - v) * (k / n))));
    const seams = {
      'the seat and the bodywork under it': fairNet(SEAT, { along: 1, across: 1 }).map((row) => row.at(-1)),
      'the seat and the rear mudguard': TAIL[3].slice(0, 4),
      'the shroud and the tank': WING.slice(0, 4).map((row) => row[0]), // (ahead of that it stands off the tank, for the air)
      'the shroud and the cover': WING.slice(0, 3).map((row) => row[2]),
      'the cover and the tank': COVER.slice(4).map((row) => row[1]),
    };
    const ray = new THREE.Raycaster();
    for (const s of [1, -1]) for (const eye of [[1.2, 1.35, 0.1], [0.9, 1.4, 0.6], [1.0, 1.3, -0.8], [0.2, 2.2, 0]].map(([x, y, z]) => new THREE.Vector3(s * x, y, z))) {
      for (const [what, line] of Object.entries(seams)) for (const p of along(line, 10)) for (const d of [-0.004, 0, 0.004]) {
        const to = new THREE.Vector3(s * p[0], p[1] + d, p[2]);
        ray.set(eye, to.clone().sub(eye).normalize());
        const hit = ray.intersectObjects(all, false)[0];
        if (!hit || hit.distance > eye.distanceTo(to) + 0.07) open.push(`${what} at ${to.toArray().map((v) => v.toFixed(3))} from ${eye.toArray()}: ${hit?.object.name}`);
      }
    }
    expect(open.slice(0, 20)).toEqual([]);
  });

  it('steers to full lock both ways with its bars, cables, fork, mudguard and wheel through nothing', () => {
    const lock = (EXTRA_SPECS.find((s) => s.id === 'tz65').vehicle.maxSteerDeg * Math.PI) / 180;
    const turning = [part('handlebars'), part('wheel_fl')].flatMap(meshes);
    const own = new Set(turning);
    const still = solid().filter((o) => !own.has(o));
    const pivot = new THREE.Vector3(0, 0, TZ_BARS_AT[2]);
    const up = new THREE.Vector3(0, 1, 0);
    const both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mesh = (points, name) => Object.assign(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(points), both), { name });
    const label = (o) => o.name || `${o.parent.name} #${o.material.color?.getHexString()}`;
    const reach = new THREE.Box3(new THREE.Vector3(-0.4, 0, 0.05), new THREE.Vector3(0.4, 1.2, 0.9));
    const fixed = still.map((o) => { const c = corners(o); const near = []; for (let i = 0; i < c.length; i += 3) if (reach.intersectsTriangle(new THREE.Triangle(c[i], c[i + 1], c[i + 2]))) near.push(c[i], c[i + 1], c[i + 2]); return mesh(near, label(o)); }).filter((m) => m.geometry.attributes.position.count);
    fixed.forEach((m) => m.updateMatrixWorld());
    const ray = new THREE.Raycaster();
    const cut = (tris, others) => {
      const hits = [];
      for (let i = 0; i < tris.length; i += 3) for (let e = 0; e < 3; e++) {
        const a = tris[i + e];
        const way = tris[i + ((e + 1) % 3)].clone().sub(a);
        const far = way.length();
        if (far < 1e-5) continue;
        ray.set(a, way.divideScalar(far));
        ray.far = far;
        for (const h of ray.intersectObjects(others, false)) if (Math.hypot(h.point.x, h.point.z - headZ(h.point.y)) > 0.045) hits.push(`${h.object.name} at ${h.point.toArray().map((v) => v.toFixed(2))}`); // (the stem and its bearings are in the head)
      }
      return hits;
    };
    const through = new Set();
    for (const deg of [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]) for (const o of turning) {
      const at = corners(o).map((p) => p.sub(pivot).applyAxisAngle(up, deg * lock).add(pivot));
      for (const h of cut(at, fixed)) through.add(`${label(o)} through ${h} at ${deg}`);
    }
    expect([...through].slice(0, 20)).toEqual([]);
  }, 60000);

  it('keeps both tyres clear of everything as it stands, and the front one of the frame at full lock', () => {
    for (const [z, name, w] of [[TZ_WHEELS.frontZ, 'wheel_fl', TZ_WHEELS.front], [TZ_WHEELS.rearZ, 'wheel_rl', TZ_WHEELS.rear]]) {
      const spin = new Set(meshes(part(name).getObjectByName('spin')));
      const near = [];
      for (const o of solid()) if (!spin.has(o)) for (const p of corners(o)) if (Math.abs(p.x) < w / 2 && Math.hypot(p.y - TZ_WHEELS.radius, p.z - z) > TZ_WHEELS.radius - 0.04 && Math.hypot(p.y - TZ_WHEELS.radius, p.z - z) < TZ_WHEELS.radius + 0.008) near.push(`${o.name || o.parent.name} at ${p.toArray().map((v) => v.toFixed(3))}`);
      expect([...new Set(near)].slice(0, 8), name).toEqual([]);
    }
  });

  it('shows no cut end of a tube: the frame’s, the subframe’s, the hoses’ and the cables’ are each inside what holds them', () => {
    const rubber = part('gripLeft').material;
    const tubes = solid().filter((o) => (o.name === 'frameTubes' || (o.material === rubber && !/^grip/.test(o.name))) && !o.parent.name.startsWith('spin') && tubeEnds(o).length);
    expect(tubes.length).toBeGreaterThan(3);
    // (a panel is a skin with no inside, so it holds nothing)
    const skins = ['numberPlate', 'forkGuards', 'sideBoard', 'shroud', 'innerPlastics', 'seat', 'seatGrip', 'tail', 'frontFender'].map(part);
    const ends = openTubeEnds(tubes, solid().filter((o) => !skins.includes(o) && !Array.isArray(o.material) && !o.material.transparent));
    // The two boots of the inlet are pushed on over what they join, so their ends are open round it.
    expect(ends.filter((e) => !/^intakeBoot| at 0\.000, 0\.(496, 0\.038|500, 0\.073)/.test(e))).toEqual([]);
  });

  it('has its cap standing on the tank and its key let into the pad, both in their housings', () => {
    const down = (x, z) => new THREE.Raycaster(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0)).intersectObjects(solid(), false)[0].object.name;
    const cap = box('tankCap').getCenter(new THREE.Vector3());
    expect(down(cap.x + 0.02, cap.z)).toBe('tankCap');
    expect(down(cap.x + 0.045, cap.z)).toBe('tank');
    const key = part('ignitionKey').getWorldPosition(new THREE.Vector3());
    expect(distance(part('dashHousing'), key)).toBeLessThan(0.011);
  });

  it('has the shrouds’ words wholly on the shrouds, two millimetres or less off them', () => {
    for (const n of ['stripe', 'badge']) for (const p of corners(part(n))) expect(distance(part('shroud'), p), n).toBeLessThan(0.002);
  });

  it('keeps its shape from far off: its plastics, seat, tank, tyres and fork stay when its small parts are left out', () => {
    for (const name of ['shroud', 'tank', 'seat', 'tail', 'frontFender', 'sideBoard', 'frameTubes']) expect(isSmallPart(part(name)) || !!part(name).userData.farOff, name).toBe(false);
    for (const w of ['wheel_fl', 'wheel_rl']) expect(meshes(part(w).getObjectByName('spin')).filter((o) => !isSmallPart(o)).length, `${w}'s tyre and its rim`).toBeGreaterThanOrEqual(2);
  });
});
