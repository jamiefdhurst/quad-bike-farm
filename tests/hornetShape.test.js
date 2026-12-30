import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { openTubeEnds, tubeEnds } from './helpers/tubeEnds.js';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import { HORNET_WHEELS } from '../src/vehicle/hornetBody.ts';
import { hornetBarAt } from '../src/vehicle/hornetBars.ts';
import { HORNET_DECALS } from '../src/vehicle/hornetPlastics.ts';
import { ventCorners } from '../src/vehicle/hornetDeck.ts';
import { sheetLayout } from '../src/vehicle/detail/decals.ts';
import { isSmallPart } from '../src/world/farDetail.ts';

// The Hornet held to the real machine it was measured off (#2334), the way the three farm quads are (tests/rb300Shape.test.js): points marked in two or
// more photos and met in space (x out from its middle, y up from the ground, z forward), on whatever is built there, and the maker's own sizes. Its
// rule is the wheelbase: the game's 1.24 m to the book's 1.100, so every length here is the real one's times 1.127.

const NEAR = 0.02;
const SCALE = 1.24 / 1.100;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ["the front mudguard's front corner", 'fender_fl', [0.407, 0.846, 0.603]],
  ['its inner front corner', 'fender_fl', [0.212, 0.845, 0.585]],
  ['the crease along it, over the wheel', 'fender_fl', [0.436, 0.915, 0.352]],
  ['the crease at its front', 'fender_fl', [0.399, 0.874, 0.594]],
  ['its lip over the wheel', 'fender_fl', [0.444, 0.879, 0.381]],
  ['its lip behind the wheel', 'fender_fl', [0.459, 0.779, 0.285]],
  ['the screw at its foot', 'fender_fl', [0.293, 0.612, 0.184]],
  ['the screw in the ear behind the nose', 'nose', [0.169, 0.769, 0.191]],
  ['the screw in the floor beside the nose', 'nose', [0.187, 0.802, 0.474]],
  ["the nose's top edge, behind the lamp", 'nose', [0, 0.964, 0.375]],
  ['the crease down its side, by the tank', 'nose', [0.136, 0.964, 0.263]],
  ['the crease down its side, half way', 'nose', [0.147, 0.900, 0.460]],
  ['the crease beside the mesh', 'nose', [0.109, 0.843, 0.508]],
  ["the mesh's top corner", 'nose', [0.075, 0.873, 0.481]],
  ["the mesh's bottom corner", 'nose', [0.053, 0.803, 0.547]],
  ["the nose's chin", 'nose', [0.075, 0.765, 0.577]],
  ["the tank's front screw", 'tank', [0.148, 0.881, 0.280]],
  ["the tank's crown", 'tank', [0, 0.972, 0.175]],
  ["the tank's edge at the seat, by its shoulder", 'tank', [0.107, 0.885, -0.028]],
  ["the tank's edge at the seat, half way down", 'tank', [0.134, 0.797, -0.056]],
  ["the tank's lowest corner", 'tank', [0.150, 0.708, -0.082]],
  ["the seat's lower front corner", 'seat', [0.162, 0.667, -0.142]],
  ["the seat's top corner at the back", 'seat', [0.118, 0.870, -0.717]],
  ["the seat's bottom corner at the back", 'seat', [0.150, 0.813, -0.735]],
  ["the crease along the rear mudguard, at its front", 'fender_rl', [0.435, 0.768, -0.389]],
  ['that crease over the axle', 'fender_rl', [0.403, 0.799, -0.602]],
  ['that crease at the tail', 'fender_rl', [0.421, 0.832, -0.761]],
  ["the rear mudguard's lip, at its front", 'fender_rl', [0.481, 0.743, -0.397]],
  ["the rear mudguard's lip over the axle", 'fender_rl', [0.469, 0.784, -0.600]],
  ["the rear mudguard's outer back corner", 'fender_rl', [0.432, 0.836, -0.777]],
  ["the tail's peak", 'fender_rl', [0.253, 0.854, -0.764]],
  ["the tail's edge in the middle", 'tail', [0, 0.774, -0.760]],
  ["the rear mudguard's foot, inside", 'fender_rl', [0.259, 0.496, -0.249]],
  ["the rear mudguard's foot, outside", 'fender_rl', [0.395, 0.517, -0.270]],
  ['the frame tube over the engine, by the nose', 'frameTubes', [0.170, 0.848, 0.262]],
  ['the frame tube at the seat', 'frameTubes', [0.157, 0.735, -0.006]],
  ['the frame tube behind the engine', 'frameTubes', [0.132, 0.617, -0.150]],
  ['the bumper, at its bend', 'bumper', [0.179, 0.552, 0.917]],
  ["the bumper's end", 'bumper', [0.190, 0.535, 0.857]],
  ["the grab bar's back corner", 'grabBar', [0.130, 0.785, -0.990]],
];

let model;
let layout;
beforeAll(async () => {
  const built = (await buildAllModels(['hornet'])).find((m) => m.id === 'hornet');
  model = built.model;
  layout = built.layout;
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

const part = (name) => model.getObjectByName(name);
const at = (p) => part('bodyRoot').localToWorld(new THREE.Vector3(...p));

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

describe("the Hornet's shape", () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, [x, y, z]) => {
    for (const s of [1, -1]) {
      const mesh = part(name.startsWith('fender') && s < 0 ? `${name.slice(0, -1)}r` : name);
      expect(mesh, name).toBeTruthy();
      expect(distance(mesh, at([s * x, y, z])), s > 0 ? 'left' : 'right').toBeLessThan(NEAR);
    }
  });

  it("is as long, as wide as the maker's own book has it, within 2 cm, on the same wheelbase, and as high as its low bars let it be", () => {
    const box = (names) => names.reduce((b, n) => b.union(new THREE.Box3().setFromObject(part(n))), new THREE.Box3());
    const long = box(['bumper', 'grabBar']);
    expect(Math.abs(long.max.z - long.min.z - 1.735 * SCALE), 'length').toBeLessThanOrEqual(NEAR);
    const tyre = layout.wheels[2];
    expect(Math.abs(2 * Math.abs(tyre.x) + HORNET_WHEELS.rear - 1.035 * SCALE), 'width').toBeLessThanOrEqual(NEAR);
    const bars = new THREE.Box3();
    part('handlebars').traverse((o) => { if (o.isMesh && !/Beam|Halo/.test(o.name)) bars.expandByObject(o); });
    // The grips stay where the riders' hands are, lower than the real one's, so it is 4.2 cm short of the book with its brake reservoir the real size.
    const short = 1.040 * SCALE - bars.max.y;
    expect(short, 'height').toBeGreaterThan(0);
    expect(short, 'height').toBeLessThan(0.045);
    expect(layout.wheels[0].z - layout.wheels[2].z).toBeCloseTo(1.100 * SCALE, 6);
  });

  /** Everything drawn, for a ray to meet. */
  const solid = () => { const all = []; model.traverseVisible((o) => { if (o.isMesh && !/Beam|Halo|Underside/.test(o.name)) all.push(o); }); return all; };
  const near = (p) => Math.min(...solid().filter((m) => m.geometry.attributes.position.count).map((m) => distance(m, p)));

  it('has its oil light and the label under it on the back of the lamp, facing you, and its brake reservoir low on the bar', () => {
    const bars = part('handlebars');
    const local = (name) => { const m = part(name); m.geometry.computeBoundingBox(); return m.geometry.boundingBox; };
    expect(local('oilLight').min.z, 'proud of the shell').toBeLessThan(local('headlightHousing').min.z);
    expect(local('oilLight').max.y).toBeLessThan(local('headlightHousing').max.y);
    const { position: pos, normal } = part('padName').geometry.attributes;
    const label = [...Array(pos.count).keys()].filter((i) => pos.getZ(i) > 0.03);
    expect(label.length).toBe(4);
    for (const i of label) { expect(normal.getZ(i)).toBeLessThan(-0.99); expect(pos.getY(i)).toBeLessThan(local('oilLight').min.y); }
    let top = -Infinity; // over the bar's middle, out by the right perch
    bars.traverse((o) => {
      const p = o.isMesh && o.parent === bars ? o.geometry.attributes.position : null;
      for (let i = 0; p && i < p.count; i++) if (p.getX(i) < -0.19 && p.getX(i) > -0.275) top = Math.max(top, p.getY(i));
    });
    expect(top - hornetBarAt(0.232).y).toBeGreaterThan(0.050);
    expect(top - hornetBarAt(0.232).y).toBeLessThan(0.060);
  });

  it('keeps the name on its tank clear of the flash under it', () => {
    const [name, flash] = sheetLayout(HORNET_DECALS).places;
    const { position: pos, uv } = part('decals').geometry.attributes;
    const of = (place) => [...Array(pos.count).keys()].filter((i) => pos.getX(i) > 0 && pos.getX(i) < 0.19 && pos.getY(i) > 0.8 && uv.getY(i) >= place.v[0] - 1e-6 && uv.getY(i) <= place.v[1] + 1e-6)
      .map((i) => ({ y: pos.getY(i), z: pos.getZ(i) }));
    const [words, blades] = [of(name), of(flash)];
    expect(Math.min(words.length, blades.length)).toBeGreaterThan(10);
    for (const w of words) for (const b of blades) if (Math.abs(w.z - b.z) < 0.012) expect(w.y - b.y, `at z ${w.z.toFixed(3)}`).toBeGreaterThan(0);
  });

  it('shows only black through the mesh in its nose, right to the edges of the opening', () => {
    const { topOut, lowOut } = ventCorners();
    model.updateMatrixWorld(true);
    const black = solid().filter((o) => o.material.color?.getHex() === 0x0a0a0a);
    for (const s of [1, -1]) for (const u of [0.02, 0.5, 0.98]) for (const v of [0.02, 0.5, 0.98]) {
      const at = [0, 1, 2].map((i) => topOut[i] + (lowOut[i] - topOut[i]) * v);
      const ray = new THREE.Raycaster(new THREE.Vector3(s * at[0] * u, at[1] + 0.05, at[2] + 0.05), new THREE.Vector3(0, -1, -1).normalize(), 0, 0.2);
      expect(ray.intersectObjects(black, false).length, `${s * u} across, ${v} down`).toBeGreaterThan(0);
    }
  });

  it('leaves nothing standing on a part that is left out far away: the lettering on its panel and the head on its barrel are all drawn', () => {
    for (const name of ['decals', 'sidePlate', 'cylinder', 'cylinderHead']) {
      const all = model.getObjectsByProperty('name', name);
      expect(all.length, name).toBeGreaterThan(0);
      for (const m of all) expect(isSmallPart(m), name).toBe(false);
    }
  });

  it('has its filler cap standing out of the top of its tank, and a mark for each boot on the pegs and on the rear mudguards', () => {
    const top = part('tankCap').getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.022, 0, 0)).setY(3);
    const hits = new THREE.Raycaster(top, new THREE.Vector3(0, -1, 0)).intersectObjects([part('tankCap'), part('tank')], false);
    expect(hits[0].object.name).toBe('tankCap');
    expect(hits[0].point.y - hits.find((h) => h.object.name === 'tank').point.y).toBeGreaterThan(0.01);
    for (const [anchor, names] of [['riderAnchor', ['pegLeft', 'pegRight']], ['pillionAnchor', ['fender_rl', 'fender_rr']]]) for (const side of ['L', 'R']) {
      const foot = part(footMarkName(anchor, side)).getWorldPosition(new THREE.Vector3());
      const under = [];
      for (const dx of [0, 0.004, 0.008]) for (const dz of [-0.021, -0.019, 0, 0.019, 0.021]) {
        under.push(...new THREE.Raycaster(foot.clone().add(new THREE.Vector3(dx, 0.1, dz)), new THREE.Vector3(0, -1, 0)).intersectObjects(names.map(part), false).slice(0, 1).map((h) => h.point.y));
      }
      expect(Math.abs(foot.y - Math.max(...under)), `${anchor} ${side}`).toBeLessThan(0.010);
    }
  });

  it('lets no light through where its mouldings meet: the seat and the tank, the tank and the nose, the seat and the panel under it', () => {
    const all = solid();
    const open = [];
    const look = (what, eye, p, reach) => {
      const from = at(eye);
      const to = at(p);
      const hit = new THREE.Raycaster(from, to.clone().sub(from).normalize()).intersectObjects(all, false)[0];
      if (!hit || hit.distance > from.distanceTo(to) + reach) open.push(`${what} at ${p.map((v) => v.toFixed(3))} from ${eye}: ${hit?.object.name}`);
    };
    const between = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    for (const s of [1, -1]) for (const eye of [[1.4, 0.95, 0.1], [0.9, 1.4, 0.4], [1.0, 1.3, -0.6]].map(([x, y, z]) => [s * x, y, z])) for (let t = 0; t <= 1; t += 0.02) for (const d of [-0.008, -0.004, 0, 0.004, 0.008]) {
      const [seat, nose] = [between([0.112, 0.870, -0.034], [0.150, 0.722, -0.083], t), between([0.138, 0.950, 0.274], [0.168, 0.874, 0.273], t)];
      look('seat and tank', eye, [s * seat[0], seat[1], seat[2] + d], 0.05);
      look('tank and nose', eye, [s * nose[0], nose[1], nose[2] + d], 0.05);
    }
    for (const eye of [[0, 1.69, -0.22], [0.3, 1.8, -0.1], [-0.3, 1.8, 0.1]]) for (let x = -0.13; x <= 0.131; x += 0.01) for (let z = 0.25; z <= 0.375; z += 0.005) look('the well', eye, [x, 0.945, z], 0.09);
    expect(open.slice(0, 20)).toEqual([]);
  });

  it('shows no cut end of a tube: each of the frame\'s, the bumper\'s, the grab bar\'s and the loops\' under the pegs is inside what holds it', () => {
    const tubes = ['frameTubes', 'bumper', 'grabBar', 'footPlate'].map(part);
    for (const m of tubes) expect(tubeEnds(m).length, m.name).toBeGreaterThan(1);
    const holds = solid().filter((o) => !Array.isArray(o.material) && !/^(fender|nose|tail|tank$|sidePlate|decals)/.test(o.name));
    expect(openTubeEnds(tubes, holds)).toEqual([]);
  });

  it('has nothing held by one end alone: the lamp, the oil tank, the silencer, the tail lamp, the tap and the levers all reach what carries them', () => {
    const silver = [part('frameTubes'), part('bumper'), part('grabBar')];
    const toFrame = (p) => Math.min(...silver.map((m) => distance(m, at(p))));
    for (const s of [1, -1]) {
      expect(toFrame([s * 0.092, 0.712, 0.632]), "the bumper's legs start on the frame").toBeLessThan(0.018);
      expect(toFrame([s * 0.085, 0.277, 0.701]), 'and end on it').toBeLessThan(0.018);
      expect(distance(part('frameTubes'), at([s * 0.101, 0.738, -0.700])), 'the grab bar stands on the frame').toBeLessThan(0.018);
      expect(distance(part('frameTubes'), at([s * 0.130, 0.262, -0.030])), 'the loop under the peg').toBeLessThan(0.018);
    }
    for (const [what, name] of [['the silencer', 'silencer'], ['the tap', 'fuelTapBody'], ['the kick starter', 'kickStart'], ['the airbox', 'airbox'], ['the crankcase', 'crankcase']]) {
      const mine = [];
      part(name).traverse((o) => { if (o.isMesh) mine.push(o); });
      const others = solid().filter((o) => !mine.includes(o));
      const p = new THREE.Vector3();
      let best = Infinity;
      for (const m of mine) for (let i = 0; i < m.geometry.attributes.position.count && best > 0.004; i += 5) {
        m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position, i));
        for (const o of others) best = Math.min(best, distance(o, p));
      }
      expect(best, `${what} touches something`).toBeLessThan(0.006);
    }
    expect(near(at([0.190, 0.572, -0.682])), 'the oil tank stands on its tray').toBeLessThan(0.004);
  });

  it("shows you the key's face from the seat, over the tank and under the pad", () => {
    const eye = part('cameraAnchor').getWorldPosition(new THREE.Vector3());
    const dash = part('dash');
    const face = [];
    dash.traverse((o) => { if (o.isMesh && o.name !== 'dashHousing') face.push(o); });
    const box = new THREE.Box3();
    for (const o of face) box.expandByObject(o);
    const middle = box.getCenter(new THREE.Vector3());
    const hit = new THREE.Raycaster(eye, middle.clone().sub(eye).normalize()).intersectObjects(solid(), false)[0];
    let own = false;
    for (let o = hit.object; o; o = o.parent) own ||= o === dash;
    expect(own, hit.object.name).toBe(true);
  });
});
