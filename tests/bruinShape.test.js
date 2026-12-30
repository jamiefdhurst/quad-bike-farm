import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { fairNet, netNormals } from '../src/vehicle/detail/plastics.ts';
import { FRONT, LAMP, REAR, SEAT, SIDE } from '../src/vehicle/bruinDeck.ts';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import { FRONT_RACK, REAR_RACK } from '../src/vehicle/bruinBody.ts';

// The Bruin held to the real machine it was measured off (#2332), the way the Farm 300 is (tests/farm300Shape.test.js): points marked in two or more
// photos and met in space (x out from its middle, y up from the ground, z forward), on whatever is built there, and the published sizes.

const NEAR = 0.02;
/** The body's own pieces and what is stuck on them, which shut a join. */
const BODY = /^(frontPanel|rearPanel|sidePanel|tank|seat|pillionSeat|flare_|innerWings|darkParts|pillionBase|footwell|engineCovers|tankDecal)/;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ['the bolt at the foot of the front mudguard', 'flare_fl', [0.487, 0.601, 0.292]],
  ['the ridge along the front mudguard, at its highest', 'flare_fl', [0.430, 0.916, 0.575]],
  ['the lowest of the nose, at the arch', 'frontPanel', [0.432, 0.747, 0.848]],
  ["the outer corner of the lamp's opening", 'frontPanel', [0.373, 0.834, 0.861]],
  ["the inner end of the lamp's opening", 'frontPanel', [0.190, 0.735, 0.950]],
  ["the cowl's top edge", 'frontPanel', [0.045, 0.994, 0.536]],
  ["the bonnet's lip over the grille", 'frontPanel', [0.147, 0.815, 0.905]],
  ['the bolt at the foot of the rear mudguard', 'flare_rl', [0.545, 0.604, -0.276]],
  ['the crown of the rear mudguard', 'flare_rl', [0.482, 0.876, -0.465]],
  ['the widest of the rear mudguard', 'flare_rl', [0.565, 0.804, -0.600]],
  ["the tail's tip", 'flare_rl', [0.550, 0.810, -0.945]],
  ["the tail's lower edge", 'rearPanel', [0.205, 0.720, -0.948]],
  ["the tank's top", 'tank', [0, 1.029, 0.085]],
  ["the tank's lower edge at your knee", 'tank', [0.210, 0.833, 0.142]],
  ["the tank's back, where the seat runs up it", 'tank', [0, 0.950, -0.075]],
  ['the lowest of the seat', 'seat', [0, 0.898, -0.290]],
  ['the highest of the seat, at the back', 'pillionSeat', [0, 0.971, -0.630]],
  ['the side cover, its lower back corner', 'sidePanel', [0.242, 0.672, -0.155]],
  ['the footwell, its outer corner at the back', 'footwellLeft', [0.553, 0.377, -0.262]],
  ['the footwell, its outer corner at the front', 'footwellLeft', [0.506, 0.375, 0.250]],
];

let model;
let layout;
const part = (name) => model.getObjectByName(name);
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['bruin']);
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

describe("the Bruin's shape", () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, [x, y, z]) => {
    const root = part('bodyRoot');
    for (const s of [1, -1]) {
      const mesh = name.startsWith('footwell') ? part(s > 0 ? 'footwellLeft' : 'footwellRight') : name.startsWith('flare') ? part(name.slice(0, -1) + (s > 0 ? 'l' : 'r')) : name === 'sidePanel' ? model.getObjectsByProperty('name', name)[s > 0 ? 0 : 1] : part(name);
      expect(distance(mesh, root.localToWorld(new THREE.Vector3(s * x, y, z))), `${s > 0 ? 'left' : 'right'}`).toBeLessThan(NEAR);
    }
  });

  it('is as long and as wide as it was published, within 2 cm, and its bars and wheels no further from it than your hands and its handling put them', () => {
    const size = (names, axis) => {
      const box = new THREE.Box3();
      for (const n of names) box.union(new THREE.Box3().setFromObject(part(n)));
      return [box.min[axis], box.max[axis]];
    };
    const long = size(['bumperBlocks', 'bumperBar'], 'z')[1] - size(['racks'], 'z')[0]; // from the bumper to the rear rack's rail
    const [left, right] = size(['flare_fl', 'flare_fr', 'flare_rl', 'flare_rr'], 'x');
    for (const [is, was] of [[long, 2.085], [right - left, 1.150]]) expect(Math.abs(is - was), `${is} for ${was}`).toBeLessThanOrEqual(NEAR);
    // 1.210 m high to the top of the bars and 1.275 m between the axles, as published: the dials and the grips are at their fixed points, and the wheels
    // are the handling's, so neither moved when it was built again. Held where they are, not let drift.
    expect(1.210 - size(['handlebars', 'dash'], 'y')[1]).toBeGreaterThan(-NEAR);
    expect(1.210 - size(['handlebars', 'dash'], 'y')[1]).toBeLessThan(0.055);
    expect(1.275 - (layout.wheels[0].z - layout.wheels[2].z)).toBeCloseTo(0.035, 6);
  });

  it('has its lamps where the real ones are, as big', () => {
    for (const [name, s] of [['headlightLeft', 1], ['headlightRight', -1]]) {
      const box = new THREE.Box3().setFromObject(part(name));
      const at = part('bodyRoot').worldToLocal(box.getCenter(new THREE.Vector3()));
      expect(at.distanceTo(new THREE.Vector3(s * LAMP.x, LAMP.y, LAMP.z))).toBeLessThan(0.01);
      expect(box.max.y - box.min.y).toBeCloseTo(0.092, 2);
    }
  });

  it('has its filler cap standing out of the top of its tank, where a hand can reach it', () => {
    const top = new THREE.Box3().setFromObject(part('tankCap')).getCenter(new THREE.Vector3()).setY(3);
    const hits = new THREE.Raycaster(top, new THREE.Vector3(0, -1, 0)).intersectObjects([part('tankCap'), part('tank')], false);
    expect(hits[0].object.name).toBe('tankCap');
    expect(hits[0].point.y - hits.find((h) => h.object.name === 'tank').point.y).toBeGreaterThan(0.01);
  });

  it('throws its light from ahead of its bumper, whose bright bar would shine white in it', () => {
    const lamp = part('headlightBeam').getWorldPosition(new THREE.Vector3());
    expect(lamp.z + model.userData.lightAhead).toBeGreaterThan(new THREE.Box3().setFromObject(part('bumperBar')).max.z + 0.01);
  });

  it('has a mark for each of a driver\'s boots on the blocks in its footwells', () => {
    const ray = new THREE.Raycaster();
    for (const side of ['L', 'R']) {
      const at = part(footMarkName('riderAnchor', side)).getWorldPosition(new THREE.Vector3());
      ray.set(at.clone().add(new THREE.Vector3(0, 0.1, 0)), new THREE.Vector3(0, -1, 0));
      const under = ray.intersectObject(part(side === 'L' ? 'footwellLeft' : 'footwellRight'), false)[0];
      expect(under, side).toBeDefined();
      expect(at.y - under.point.y, side).toBeGreaterThan(-0.002);
      expect(at.y - under.point.y, side).toBeLessThan(0.012);
    }
  });

  it('has its racks at the height the plastics leave room for, on feet that stand on them', () => {
    for (const [y, z, x] of [[FRONT_RACK.rear, 0.545, 0.330], [REAR_RACK.y, -0.690, 0.440], [REAR_RACK.y, -0.900, 0.480]]) {
      const from = part('bodyRoot').localToWorld(new THREE.Vector3(x, y - 0.02, z));
      const hit = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0), 0, 0.2).intersectObjects([part('flare_fl'), part('flare_rl'), part('frontPanel'), part('rearPanel')], false)[0];
      expect(hit?.distance).toBeGreaterThan(0);
      expect(hit?.distance).toBeLessThan(0.04);
    }
  });

  it('has no way through behind the seat, or down between the covers, the engine and the footboards, on either side', () => {
    const root = part('bodyRoot');
    const solid = [];
    model.traverse((o) => { if (o.isMesh && o.visible) solid.push(o); });
    const ray = new THREE.Raycaster();
    const world = (p) => root.localToWorld(new THREE.Vector3(...p));
    const open = [];
    // Straight down behind the seat: the first thing met is the panel, not the frame or the ground under it.
    for (let x = -0.10; x <= 0.101; x += 0.02) for (let z = -0.77; z <= -0.70; z += 0.01) {
      ray.set(world([x, 1.3, z]), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(solid, false).find((h) => !/racks|rackWelds/.test(h.object.name));
      if (!hit || root.worldToLocal(hit.point.clone()).y < 0.83) open.push(`behind the seat at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
    // And from where you stand or sit over the footwells, at the corners the covers leave.
    for (const s of [1, -1]) for (const eye of [[0.6, 1.3, 0.5], [0.7, 0.95, 0.35], [0.7, 0.95, -0.35], [0.9, 1.0, 0]]) {
      const from = world([s * eye[0], eye[1], eye[2]]);
      for (const [z0, z1] of [[0.19, 0.27], [-0.26, -0.15]]) for (let z = z0; z <= z1; z += 0.01) for (let y = 0.40; y <= 0.75; y += 0.025) {
        const p = world([s * 0.232, y, z]);
        ray.set(from, p.clone().sub(from).normalize());
        const hit = ray.intersectObjects(solid, false)[0];
        if (!hit || hit.distance > from.distanceTo(p) + 0.12) open.push(`${s > 0 ? 'left' : 'right'} (${y.toFixed(3)}, ${z.toFixed(2)}) from ${eye}: ${hit?.object.name}`);
      }
    }
    expect(open.slice(0, 12)).toEqual([]);
  });

  it('has nothing held by one end alone: the bumper\'s stays and rods and the arms\' bosses all reach what carries them', () => {
    const root = part('bodyRoot');
    const near = (name, p) => Math.min(...model.getObjectsByProperty('name', name).map((m) => distance(m, root.localToWorld(new THREE.Vector3(...p)))));
    const frame = [];
    model.traverse((o) => { if (o.isMesh && o.visible && o.material === part('armBrackets').material && o !== part('armBrackets')) frame.push(o); });
    const toFrame = (p) => Math.min(...frame.map((m) => distance(m, root.localToWorld(new THREE.Vector3(...p)))));
    for (const s of [1, -1]) {
      expect(near('bumperBlocks', [s * 0.253, 0.690, 0.776]), 'the stay to the arch\'s wall').toBeLessThan(0.013);
      expect(near('innerWings', [s * 0.253, 0.690, 0.776]), 'the wall it ends in').toBeLessThan(0.005);
      expect(near('bumperBlocks', [s * 0.1725, 0.449, 0.842]), 'the rod to the frame').toBeLessThan(0.013);
      expect(toFrame([s * 0.1725, 0.449, 0.842]), 'the frame it ends in').toBeLessThan(0.021);
      for (const z of [0.62, -0.62]) for (const d of [0.11, -0.11]) {
        for (const y of [0.24, 0.38]) expect(near('armBrackets', [s * 0.134, y, z + d]), `the boss at ${y}, ${z + d}`).toBeLessThan(0.013);
        expect(near('armBrackets', [s * 0.199, z + d > 0.7 ? 0.318 : 0.302, z + d]), 'its web').toBeLessThan(0.008);
        expect(toFrame([s * 0.199, z + d > 0.7 ? 0.318 : 0.302, z + d]), 'the rail the web ends in').toBeLessThan(0.021);
      }
    }
  });

  it('shows no slit where two mouldings meet, from the side, from above and from your seat', () => {
    // Each seam as [its points, the way out of the skin at each].
    const column = (net, k) => { const n = netNormals(net); return [net.map((row) => row.at(k)), n.map((row) => row.at(k))]; };
    const front = (net, from) => { const fine = fairNet(net, { along: 2, across: 6 }); return [fine.at(-1).slice(from, 30), netNormals(fine).at(-1).slice(from, 30)]; };
    const fine = (net) => fairNet(net, { along: 6, across: 1 });
    const seams = {
      'the front mudguard and its shield': [fairNet(FRONT, { along: 2, across: 6 })[0], netNormals(fairNet(FRONT, { along: 2, across: 6 }))[0]],
      'the rear mudguard and its shield': [fairNet(REAR, { along: 2, across: 6 }).at(-1), netNormals(fairNet(REAR, { along: 2, across: 6 })).at(-1)],
      'the front mudguard and the bonnet': column(fine(FRONT.slice(7)), 3),
      'the rear mudguard and the panel': column(fine(REAR.slice(0, 7)), 2),
      'the tank and the seat': front(SEAT, 6),
      'the seat and the side cover': column(fine(SIDE.slice(1, -1)), 0),
    };
    const root = part('bodyRoot');
    const names = new Set(); // (not the bolts, whose heads stand past an edge with air between)
    model.traverse((o) => { if (o.isMesh && o.visible && !/headlight|plasticBolts|Decal/.test(o.name)) names.add(o); });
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
