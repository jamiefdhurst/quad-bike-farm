import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { fairNet, netNormals } from '../src/vehicle/detail/plastics.ts';
import { FRONT, REAR, SEAT, SIDE, TANK } from '../src/vehicle/farm300Deck.ts';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import { FRONT_RACK, REAR_RACK } from '../src/vehicle/farm300Body.ts';

// The Farm 300 held to the real machine it was measured off (#2331): points marked in two or more photos and met in space (x out from its middle, y up
// from the ground, z forward), on whatever is built there, and the published sizes. Then no slit you can see through where two mouldings meet.

const NEAR = 0.02;
/** The body's own pieces and what is stuck on them, which shut a join. */
const BODY = /^(frontPanel|rearPanel|sidePanel|tank|seat|flare_|innerWing_|darkParts|shaftCover|pillionBase|footwell|bands|sizeDecal|badge)/;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ['the front mudguard behind the wheel, its foot', 'frontPanel', [0.420, 0.538, 0.250]],
  ['its shoulder, at the seam with the black', 'frontPanel', [0.423, 0.766, 0.393]],
  ['the seam over the front axle', 'frontPanel', [0.411, 0.770, 0.620]],
  ['the cowl, at the top of its flat face', 'frontPanel', [0.058, 0.920, 0.507]],
  ['the flat top under the rack', 'frontPanel', [0.145, 0.781, 0.710]],
  ["the nose's top edge", 'frontPanel', [0.080, 0.770, 0.854]],
  ["the nose's chin", 'frontPanel', [0.200, 0.612, 0.874]],
  ['the widest of the front mudguard', 'flare_fl', [0.522, 0.733, 0.408]],
  ['the foot of the flap behind the front wheel', 'flare_fl', [0.368, 0.199, 0.182]],
  ["the tank's top by the cap", 'tank', [0.055, 0.892, 0.180]],
  ["the tank's lower edge at your knee", 'tank', [0.170, 0.669, 0.130]],
  ["the tank's back, where the seat runs up it", 'tank', [0.153, 0.758, -0.050]],
  ["the seat's lower edge, its lowest", 'seat', [0.181, 0.648, -0.130]],
  ["the seat's lower edge at the back", 'seat', [0.212, 0.716, -0.390]],
  ['the side cover, its lower corner', 'sidePanel', [0.200, 0.496, -0.222]],
  ['the rear leg, its foot', 'rearPanel', [0.417, 0.355, -0.237]],
  ['the rear mudguard, at the turn', 'rearPanel', [0.441, 0.722, -0.426]],
  ['the rear mudguard over the axle', 'rearPanel', [0.446, 0.768, -0.640]],
  ["the tail's lower edge", 'rearPanel', [0.170, 0.673, -0.862]],
  ['the widest of the rear mudguard', 'flare_rl', [0.533, 0.743, -0.695]],
  ['the foot of the black flap at the tail', 'flare_rl', [0.471, 0.622, -0.922]],
];

let model;
let layout;
const part = (name) => model.getObjectByName(name);
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['farm300']);
  model.updateMatrixWorld(true);
  quickRays(model);
});

/** How far `p` is from the nearest triangle of a mesh. */
function distance(mesh, p) {
  const at = mesh.worldToLocal(p.clone());
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const pos = g.attributes.position;
  const t = new THREE.Triangle();
  const hit = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i < pos.count; i += 3) {
    t.setFromAttributeAndIndices(pos, i, i + 1, i + 2);
    best = Math.min(best, t.closestPointToPoint(at, hit).distanceTo(at));
  }
  return best;
}

describe("the Farm 300's shape", () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, [x, y, z]) => {
    const root = part('bodyRoot');
    for (const s of [1, -1]) {
      const mesh = name.startsWith('flare') ? part(name.slice(0, -1) + (s > 0 ? 'l' : 'r')) : name === 'sidePanel' ? model.getObjectsByProperty('name', name)[s > 0 ? 0 : 1] : part(name);
      expect(distance(mesh, root.localToWorld(new THREE.Vector3(s * x, y, z))), `${s > 0 ? 'left' : 'right'}`).toBeLessThan(NEAR);
    }
  });

  it('is as long, wide and high and stands on the wheelbase it was published with, within 2 cm', () => {
    const size = (names, axis) => {
      const box = new THREE.Box3();
      for (const n of names) box.union(new THREE.Box3().setFromObject(part(n)));
      return [box.min[axis], box.max[axis]];
    };
    // From the bumper to the rear rack's rail: the deck behind that, for the mug and the crate, and the ball are the farm's.
    const long = size(['bumper'], 'z')[1] - (REAR_RACK.z1 - 0.0125);
    const [left, right] = size(['flare_fl', 'flare_fr', 'flare_rl', 'flare_rr'], 'x');
    const high = size(['handlebars', 'speedo'], 'y')[1];
    const base = layout.wheels[0].z - layout.wheels[2].z;
    for (const [is, was] of [[long, 1.895], [right - left, 1.064], [high, 1.1], [base, 1.234]]) expect(Math.abs(is - was), `${is} for ${was}`).toBeLessThanOrEqual(NEAR);
  });

  it('has a mark for each of a driver\'s boots on the teeth of its pegs', () => {
    const ray = new THREE.Raycaster();
    for (const side of ['L', 'R']) {
      const at = part(footMarkName('riderAnchor', side)).getWorldPosition(new THREE.Vector3());
      ray.set(at.clone().add(new THREE.Vector3(0, 0.1, 0)), new THREE.Vector3(0, -1, 0));
      const under = ray.intersectObject(part('pegs'), false)[0];
      expect(under, side).toBeDefined();
      expect(at.y - under.point.y, side).toBeGreaterThan(-0.002);
      expect(at.y - under.point.y, side).toBeLessThan(0.012);
    }
  });

  it('has its racks at the height the plastics leave room for, on feet that stand on them', () => {
    for (const [y, z, x] of [[FRONT_RACK.y, 0.600, 0.291], [REAR_RACK.y, -0.700, 0.360]]) {
      const from = part('bodyRoot').localToWorld(new THREE.Vector3(x + 0.03, y - 0.02, z));
      const hit = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0), 0, 0.2).intersectObjects([part('frontPanel'), part('rearPanel')], false)[0];
      expect(hit?.distance).toBeGreaterThan(0);
      expect(hit?.distance).toBeLessThan(0.05);
    }
  });

  it('shows no slit where two mouldings meet, from the side, from above and from your seat', () => {
    // Each seam as [its points, the way out of the skin at each].
    const column = (net, k) => { const n = netNormals(net); return [net.map((row) => row.at(k)), n.map((row) => row.at(k))]; };
    const front = (net, from) => { const fine = fairNet(net, { along: 2, across: 6 }); return [fine.at(-1).slice(from, 30), netNormals(fine).at(-1).slice(from, 30)]; };
    const fine = (net) => fairNet(net, { along: 6, across: 1 });
    const seams = {
      'the front mudguard and its black': column(fine(FRONT.slice(0, 15)), -1),
      'the rear mudguard and its black': column(fine(REAR.slice(4)), -1),
      'the tank and the front moulding': front(TANK.slice(0, -1), 0),
      'the tank and the seat': front(SEAT, 6),
      'the seat and the side cover': column(fine(SIDE.slice(1, -1)), 0),
    };
    const root = part('bodyRoot');
    const names = new Set(); // (not the bolts, whose heads stand past an edge with air between)
    model.traverse((o) => { if (o.isMesh && o.visible && !/headlight|plasticBolts/.test(o.name)) names.add(o); });
    const ray = new THREE.Raycaster();
    const holes = [];
    let shot = 0;
    const world = (p) => root.localToWorld(new THREE.Vector3(...p));
    for (const [name, [line, outs]] of Object.entries(seams)) {
      for (const at of [[2.2, 1.2, 0.3], [2.2, 1.2, -0.6], [1.4, 1.9, 0], [0.9, 1.7, 1.2], [0.15, 1.75, -0.2]]) {
        const eye = world(at);
        for (let i = 1; i < line.length - 1; i++) {
          const p = world(line[i]);
          const far = eye.distanceTo(p);
          const face = Math.abs(new THREE.Vector3(...outs[i]).dot(p.clone().sub(eye).normalize()));
          if (face < 0.2) continue; // seen edge-on: what is past it is open air in front of the skin or behind it
          // Square across the seam as you see it from there, a millimetre at a time: a slit is a miss with plastic either side of it.
          // (A skin seen nearly edge-on is met a good way past the seam, so the body anywhere within 0.3 m shuts it; a peg or a pipe beyond does not.)
          const over = new THREE.Vector3().subVectors(world(line[i + 1]), world(line[i - 1])).cross(p.clone().sub(eye)).normalize();
          const row = [];
          for (let mm = -10; mm <= 10; mm++) {
            ray.set(eye, p.clone().addScaledVector(over, mm / 1000).sub(eye).normalize());
            const hit = ray.intersectObjects([...names], false)[0];
            row.push(!!hit && (hit.distance < far || (BODY.test(hit.object.name) && hit.distance < far + 0.3)));
            shot++;
          }
          if (row.slice(row.indexOf(true), row.lastIndexOf(true) + 1).includes(false)) holes.push(`${name} at ${line[i].map((v) => v.toFixed(3))} from ${at}: ${row.map((h) => (h ? '#' : '.')).join('')}`);
        }
      }
    }
    expect(shot).toBeGreaterThan(1000);
    expect(holes.slice(0, 12)).toEqual([]);
  }, 60000);
});
