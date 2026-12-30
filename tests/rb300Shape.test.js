import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { openTubeEnds, tubeEnds } from './helpers/tubeEnds.js';
import { RB300_CAGE, FRONT_RACK, REAR_RACK, RB300_FACE } from '../src/vehicle/rb300Body.ts';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import { findPieces } from '../src/vehicle/plasticMarks.ts';
import { fairNet, netNormals } from '../src/vehicle/detail/plastics.ts';
import { FRONT, REAR, SEAT, SIDE, MIDDLE, TANK } from '../src/vehicle/rb300Deck.ts';

// The RB300 held to the real machine it was measured off (#2333), the way the Farm 300 and the Bruin are (tests/bruinShape.test.js): points marked in
// two or more photos and met in space (x out from its middle, y up from the ground, z forward), on whatever is built there, and the published sizes.

const NEAR = 0.02;
/** What counts as the body behind a seam, seen from round it. */
const BODY = /^(frontPanel|rearPanel|sidePanel|tank|seat|pillionSeat|flare_|innerWings|darkParts|pillionBase|engineCovers|tankDecal|racks)/;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ["the front mudguard's outer edge over the wheel", 'frontPanel', [0.464, 0.780, 0.590]],
  ['its front corner', 'frontPanel', [0.379, 0.767, 0.739]],
  ['its front edge, by the middle', 'frontPanel', [0.012, 0.757, 0.760]],
  ['the ridge along it', 'frontPanel', [0.400, 0.809, 0.470]],
  ['its foot, at the outer corner', 'frontPanel', [0.411, 0.538, 0.301]],
  ["the front extension's lip over the wheel", 'flare_fl', [0.558, 0.751, 0.576]],
  ["the front extension's bolt on the shield", 'flare_fl', [0.509, 0.524, 0.304]],
  ["the front extension's tip", 'flare_fl', [0.481, 0.729, 0.845]],
  ["the front shield's lower corner", 'flare_fl', [0.500, 0.187, 0.228]],
  ['the bolt at the foot of the rear mudguard', 'flare_rl', [0.477, 0.557, -0.271]],
  ['the bolt over the wheel', 'flare_rl', [0.482, 0.759, -0.588]],
  ['the bolt at its back', 'flare_rl', [0.475, 0.667, -0.834]],
  ["the rear extension's lip, at its highest", 'flare_rl', [0.560, 0.769, -0.712]],
  ["the flap's lower corner", 'flare_rl', [0.504, 0.446, -0.975]],
  ['the ridge along the rear mudguard', 'rearPanel', [0.400, 0.832, -0.694]],
  ['the lower corner of the back', 'rearPanel', [0.450, 0.695, -0.854]],
  ['the side panel, where its number is', 'sidePanel', [0.220, 0.648, -0.181]],
  ['the side panel, its lower front corner', 'sidePanel', [0.234, 0.567, -0.090]],
  ["the tank cover's face, at the top", 'tank', [0.103, 0.907, 0.446]],
  ["the seat's front, up the back of the tank cover", 'seat', [0, 0.920, 0.019]],
  ["the seat's lower edge", 'seat', [0.180, 0.714, -0.200]],
  ["the front rack's corner", 'racks', [0.319, 0.816, 0.869]],
  ["the rear rack's outer front corner", 'racks', [0.420, 0.858, -0.520]],
  ["the rear rack's back corner", 'racks', [0.442, 0.877, -0.940]],
  ["the guard's lower corner, beside the lamp", 'cageLoop', [0.280, 0.610, 0.880]],
  ["the guard's post", 'cageLoop', [0.117, 0.660, 0.888]],
  ["the guard's lowest bar", 'cageLoop', [0.008, 0.322, 0.800]],
];

let model;
let layout;
const part = (name) => model.getObjectByName(name);
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['rb300']);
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

describe("the RB300's shape", () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, [x, y, z]) => {
    const root = part('bodyRoot');
    for (const s of [1, -1]) {
      const mesh = name.startsWith('flare') ? part(name.slice(0, -1) + (s > 0 ? 'l' : 'r')) : name === 'sidePanel' ? model.getObjectsByProperty('name', name)[s > 0 ? 0 : 1] : part(name);
      expect(mesh, name).toBeTruthy();
      expect(distance(mesh, root.localToWorld(new THREE.Vector3(s * x, y, z))), `${s > 0 ? 'left' : 'right'}`).toBeLessThan(NEAR);
    }
  });

  it('is as long and as wide as it was published, within 2 cm, its bars within 3 of the published height and its wheels 4 further apart, where the hands and the handling have them', () => {
    const size = (names, axis) => {
      const box = new THREE.Box3();
      for (const n of names) box.union(new THREE.Box3().setFromObject(part(n)));
      return [box.min[axis], box.max[axis]];
    };
    const flares = ['flare_fl', 'flare_fr', 'flare_rl', 'flare_rr'];
    const from = RB300_CAGE.z + RB300_CAGE.r; // the guard's front (the arms the farm's winch stands on reach on past it)
    expect(distance(part('cageLoop'), part('bodyRoot').localToWorld(new THREE.Vector3(0.05, RB300_CAGE.topY, from)))).toBeLessThan(0.003);
    expect(Math.abs(from - size(flares, 'z')[0] - 1.860), 'length').toBeLessThanOrEqual(NEAR);
    const [left, right] = size(flares, 'x');
    expect(Math.abs(right - left - 1.120), 'width').toBeLessThanOrEqual(NEAR);
    expect(Math.abs(size(['handlebars'], 'y')[1] - 1.105), 'height').toBeLessThanOrEqual(0.03);
    expect(layout.wheels[0].z - layout.wheels[2].z - 1.200).toBeCloseTo(0.040, 6); // the handling's, 4 cm longer than published, so not moved
  });

  it('has its lamps in the guard, where the real ones are, as big', () => {
    for (const [name, s] of [['headlightLeft', 1], ['headlightRight', -1]]) {
      const box = new THREE.Box3().setFromObject(part(name));
      const at = part('bodyRoot').worldToLocal(box.getCenter(new THREE.Vector3()));
      expect(at.distanceTo(new THREE.Vector3(s * 0.204, 0.656, RB300_FACE.z))).toBeLessThan(0.015);
      expect(box.max.x - box.min.x).toBeCloseTo(0.106, 2);
      expect(box.max.y - box.min.y).toBeCloseTo(0.072, 2);
      expect(box.min.y).toBeGreaterThan(RB300_CAGE.midY + RB300_CAGE.r - 0.001);
      expect(box.max.y).toBeLessThan(RB300_CAGE.topY - RB300_CAGE.r);
    }
  });

  it('has its filler cap standing out of the top of its tank, where a hand can reach it', () => {
    const top = new THREE.Box3().setFromObject(part('tankCap')).getCenter(new THREE.Vector3()).setY(3);
    const hits = new THREE.Raycaster(top, new THREE.Vector3(0, -1, 0)).intersectObjects([part('tankCap'), part('tank')], false);
    expect(hits[0].object.name).toBe('tankCap');
    expect(hits[0].point.y - hits.find((h) => h.object.name === 'tank').point.y).toBeGreaterThan(0.01);
  });

  it('throws its light from ahead of the guard, whose posts would shine white in it', () => {
    const lamp = part('headlightBeam').getWorldPosition(new THREE.Vector3());
    expect(lamp.z + model.userData.lightAhead).toBeGreaterThan(part('bodyRoot').localToWorld(new THREE.Vector3(0, 0, RB300_CAGE.z + RB300_CAGE.r)).z + 0.01);
  });

  it('has a mark for each of a driver\'s boots on the teeth of her pegs, and for a passenger\'s on the mudguards', () => {
    const ray = new THREE.Raycaster();
    for (const [anchor, names] of [['riderAnchor', ['pegs']], ['pillionAnchor', ['rearPanel', 'racks']]]) for (const side of ['L', 'R']) {
      const at = part(footMarkName(anchor, side)).getWorldPosition(new THREE.Vector3());
      const under = [];
      for (const dx of [0, 0.004, 0.008, 0.012]) for (const dz of [-0.022, 0, 0.022]) { // between two teeth is a millimetre or two down
        ray.set(at.clone().add(new THREE.Vector3(dx, 0.1, dz)), new THREE.Vector3(0, -1, 0));
        under.push(...ray.intersectObjects(names.map(part), false).slice(0, 1).map((h) => h.point.y));
      }
      expect(under.length, `${anchor} ${side}`).toBeGreaterThan(0);
      expect(at.y - Math.max(...under), `${anchor} ${side}`).toBeGreaterThan(-0.006);
      expect(at.y - Math.max(...under), `${anchor} ${side}`).toBeLessThan(0.012);
    }
  });

  it('has its racks on feet that stand on the mudguards', () => {
    const y = (names, x, z, from) => new THREE.Raycaster(part('bodyRoot').localToWorld(new THREE.Vector3(x, from, z)), new THREE.Vector3(0, -1, 0)).intersectObjects(names.map(part), false)[0]?.point.y;
    for (const s of [1, -1]) for (const [x, z, panel] of [[0.300, 0.692, 'frontPanel'], [0.350, -0.690, 'rearPanel'], [0.350, -0.755, 'rearPanel']]) {
      const skin = y([panel], s * x, z, 0.90);
      expect(distance(part('racks'), part('bodyRoot').localToWorld(new THREE.Vector3(s * x, skin, z))), `${x}, ${z}`).toBeLessThan(0.006);
    }
    expect(REAR_RACK.y - FRONT_RACK.rear).toBeLessThan(0.05); // both low over the plastic, as the photos have them
  });

  it('has no way through behind the seat, or past the side panels and the feet of the mudguards, on either side', () => {
    const root = part('bodyRoot');
    const solid = [];
    model.traverse((o) => { if (o.isMesh && o.visible) solid.push(o); });
    const ray = new THREE.Raycaster();
    const world = (p) => root.localToWorld(new THREE.Vector3(...p));
    const open = [];
    for (let x = -0.18; x <= 0.181; x += 0.02) for (let z = -0.80; z <= -0.56; z += 0.01) {
      ray.set(world([x, 1.3, z]), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(solid, false).find((h) => !/racks|rackWelds/.test(h.object.name));
      if (!hit || root.worldToLocal(hit.point.clone()).y < 0.70) open.push(`behind the seat at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
    for (const s of [1, -1]) for (const eye of [[0.6, 1.3, 0.5], [0.7, 0.95, 0.35], [0.7, 0.95, -0.35], [0.9, 1.0, 0]]) {
      const from = world([s * eye[0], eye[1], eye[2]]);
      for (const [z0, z1, y0] of [[0.25, 0.32, 0.50], [-0.26, -0.13, 0.42]]) for (let z = z0; z <= z1; z += 0.01) for (let y = y0; y <= 0.80; y += 0.02) {
        const p = world([s * 0.225, y, z]);
        ray.set(from, p.clone().sub(from).normalize());
        const hit = ray.intersectObjects(solid, false)[0];
        if (!hit || hit.distance > from.distanceTo(p) + 0.14) open.push(`${s > 0 ? 'left' : 'right'} (${y.toFixed(3)}, ${z.toFixed(2)}) from ${eye}: ${hit?.object.name}`);
      }
    }
    expect(open.slice(0, 20)).toEqual([]);
  });

  it('has nothing held by one end alone: the guard, the lamps, the hoop round the toolbox and the arms\' bosses all reach what carries them', () => {
    const root = part('bodyRoot');
    const near = (name, p) => Math.min(...model.getObjectsByProperty('name', name).map((m) => distance(m, root.localToWorld(new THREE.Vector3(...p)))));
    const frame = [];
    model.traverse((o) => { if (o.isMesh && o.visible && o.material === part('armBrackets').material && !/armBrackets|hitchPlate|footwell|grabRails|rackBlock/.test(o.name)) frame.push(o); });
    const toFrame = (p) => Math.min(...frame.map((m) => distance(m, root.localToWorld(new THREE.Vector3(...p)))));
    for (const s of [1, -1]) {
      for (const [name, p, r] of [
        ['cageLoop', [s * 0.113, 0.575, 0.7135], 0.013], // the guard's strut back to the frame
        ['cageLoop', [0, RB300_CAGE.lowY, RB300_CAGE.lowZ], 0.015], // its foot, welded to the cross-tube
        ['hitchPlate', [s * 0.190, 0.660, -0.840], 0.013], // the hoop
        ['footwellLeft', [0.195, 0.302, -0.030], 0.013], ['footwellRight', [-0.195, 0.302, -0.030], 0.013], ['footwellLeft', [0.200, 0.302, -0.205], 0.013], ['footwellRight', [-0.200, 0.302, -0.205], 0.013], // the pegs and steps
        ['armBrackets', [s * 0.165, 0.305, 0.73], 0.012], ['armBrackets', [s * 0.165, 0.305, 0.51], 0.012],
      ]) {
        expect(near(name, p), `${name} at ${p}`).toBeLessThan(r);
        expect(toFrame(p), `the frame it ends in, ${name} at ${p}`).toBeLessThan(0.032);
      }
      for (const d of [0.11, -0.11]) for (const y of [0.24, 0.38]) expect(near('armBrackets', [s * 0.134, y, 0.62 + d]), `the boss at ${y}`).toBeLessThan(0.013);
      expect(near('grabRails', [s * 0.2265, REAR_RACK.y - 0.010, -0.682]), 'a grab rail').toBeLessThan(0.013);
      expect(near('racks', [s * 0.2265, REAR_RACK.y - 0.010, -0.682]), 'the rack it stands on').toBeLessThan(0.013);
      for (const dx of [-0.036, 0.036]) {
        expect(near('grilleSlats', [s * (RB300_FACE.lampX + dx), RB300_CAGE.midY, RB300_CAGE.z - 0.004]), 'a lamp\'s bracket').toBeLessThan(0.008);
        expect(near('cageLoop', [s * (RB300_FACE.lampX + dx), RB300_CAGE.midY, RB300_CAGE.z - 0.004]), 'the guard it stands on').toBeLessThan(0.013);
      }
    }
  });

  it('shows no cut end of a tube: each of the racks\', the guard\'s, the grab rails\', the hitch\'s and the pegs\' is inside the rail that holds it', () => {
    const metal = [];
    model.traverseVisible((o) => { if (o.isMesh && !Array.isArray(o.material) && !/Panel|flare|innerWings|darkParts|^tank$|decal|badge|halo|beam/i.test(o.name)) metal.push(o); });
    const tubes = ['racks', 'cageLoop', 'grabRails', 'hitchPlate', 'footwellLeft', 'footwellRight', 'grilleSlats'].map(part);
    for (const m of tubes) expect(tubeEnds(m).length, m.name).toBeGreaterThan(1); // there are ends to look at
    expect(openTubeEnds(tubes, metal)).toEqual([]);
    // And it does find one: the front rack's bars alone, with no rail round their ends.
    expect(openTubeEnds([part('racks')], [part('cageLoop')]).length).toBeGreaterThan(20);
  });

  it("shows only the dark under the cowl's foot, from ahead of it, not the insides", () => {
    const root = part('bodyRoot');
    const solid = [];
    model.traverse((o) => { if (o.isMesh && o.visible) solid.push(o); });
    for (const eye of [[0, 1.15, 1.1], [0.35, 1.25, 1.05], [-0.35, 1.25, 1.05]].map((p) => root.localToWorld(new THREE.Vector3(...p)))) for (let x = -0.10; x <= 0.101; x += 0.02) for (const y of [0.830, 0.834, 0.838]) {
      const p = root.localToWorld(new THREE.Vector3(x, y, 0.553));
      const hit = new THREE.Raycaster(eye, p.clone().sub(eye).normalize()).intersectObjects(solid, false).find((h) => !/racks|decal/i.test(h.object.name));
      expect(hit?.object.name, `${x.toFixed(2)}, ${y}`).toMatch(/tank$|frontPanel|darkParts|engineCovers/);
    }
  });

  it('keeps the dark behind the grooves behind them, the frame inside the seat and the corner by each rear flap shut', () => {
    const root = part('bodyRoot');
    const solid = [];
    model.traverse((o) => { if (o.isMesh && o.visible) solid.push(o); });
    const at = (p) => root.localToWorld(new THREE.Vector3(...p));
    const hits = (eye, p) => new THREE.Raycaster(at(eye), at(p).sub(at(eye)).normalize()).intersectObjects(solid, false);
    const proud = [];
    for (const eye of [[0, 1.55, -0.45], [1.3, 0.9, 0.1], [1.4, 1, -0.1], [0.9, 1.25, 1], [0.3, 1.9, -0.3]]) for (let y = 0.70; y < 0.94; y += 0.01) for (let z = -0.3; z < 0.3; z += 0.01) {
      const [first, ...rest] = hits(eye, [0.16, y, z]);
      if (first?.object.name !== 'darkParts') continue;
      const skin = rest.find((h) => h.object.name !== 'darkParts');
      if (skin && /^tank$|seat/i.test(skin.object.name) && skin.distance - first.distance > 0.025) proud.push(`${eye}: ${root.worldToLocal(first.point).toArray().map((v) => v.toFixed(3))}`);
    }
    expect(proud).toEqual([]);
    for (const s of [1, -1]) for (let z = -0.32; z <= -0.17; z += 0.01) for (let y = 0.725; y < 0.80; y += 0.01) {
      expect(hits([s * 1.4, y + 0.1, z], [s * 0.18, y, z])[0].object.name, `${s} ${y.toFixed(3)} ${z.toFixed(2)}`).toMatch(/seat|sidePanel|darkParts|decal/i); // (the frame's tubes have no name)
    }
    for (const s of [1, -1]) for (let x = 0.44; x < 0.50; x += 0.005) for (let y = 0.675; y < 0.70; y += 0.004) {
      const p = [s * x, y, -0.846];
      expect(hits([s * 1.2, 1.2, -2.2], p)[0]?.distance, `${x.toFixed(3)}, ${y.toFixed(3)}`).toBeLessThan(at([s * 1.2, 1.2, -2.2]).distanceTo(at(p)) + 0.06);
    }
  });

  it('cracks its flat mudguard extensions across, out to the edge, the outer end the side that drops', () => {
    const sites = findPieces(model);
    for (const [i, side, end] of [[0, 1, 1], [1, -1, 1], [2, 1, -1], [3, -1, -1]]) {
      expect(sites[i].along.x * side, `${i} along`).toBeGreaterThan(0.9);
      expect(sites[i].across.z * end, `${i} across`).toBeGreaterThan(0.8);
    }
  });

  it('shows no slit where two mouldings meet, from the side, from above and from your seat', () => {
    // Each seam as [its points, the way out of the skin at each].
    const column = (net, k) => { const n = netNormals(net); return [net.map((row) => row.at(k)), n.map((row) => row.at(k))]; };
    const front = (net, from) => { const fine = fairNet(net, { along: 2, across: 6 }); return [fine.at(-1).slice(from, 34), netNormals(fine).at(-1).slice(from, 34)]; };
    const fine = (net) => fairNet(net, { along: 6, across: 1 });
    const across = (net, i) => { const f = fairNet(net, { along: 1, across: 6 }); return [f.at(i), netNormals(f).at(i)]; };
    const seams = {
      'the front mudguard and its shield': across(FRONT, 0),
      'the rear mudguard and its shield': across(REAR, -1),
      'the front mudguard and the side': column(fine(FRONT.slice(0, 6)), 0),
      'the rear mudguard and the side panel': column(fine(REAR.slice(-6)), 0),
      'the tank and the seat': front(SEAT, 0),
      'the seat and the side panel': column(fine(SIDE), 0),
      'the tank cover and the side': column(fine(MIDDLE), 0),
      'the tank cover and the front mudguard': column(fine(TANK.slice(5)), 5),
      'the side panel and the piece over the engine': across(MIDDLE, 0),
      "the tank cover's foot and the front mudguard": [across(TANK, -1)[0].slice(0, 14), across(TANK, -1)[1].slice(0, 14)],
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
          // (A skin seen nearly edge-on is met a good way past the seam, so the body anywhere within 0.3 m shuts it, and the dark frame rail right behind it within 4 cm; a peg or a pipe beyond does not.)
          const over = new THREE.Vector3().subVectors(world(line[i + 1]), world(line[i - 1])).cross(p.clone().sub(eye)).normalize();
          const row = [];
          for (let mm = -10; mm <= 10; mm++) {
            ray.set(eye, p.clone().addScaledVector(over, mm / 1000).sub(eye).normalize());
            const hit = ray.intersectObjects([...names], false)[0];
            row.push(!!hit && (hit.distance < far + 0.04 || (BODY.test(hit.object.name) && hit.distance < far + 0.3)));
            shot++;
          }
          if (row.slice(row.indexOf(true), row.lastIndexOf(true) + 1).includes(false)) holes.push(`${name} at ${line[i].map((v) => v.toFixed(3))} from ${at}: ${row.map((h) => (h ? '#' : '.')).join('')}`);
        }
      }
    }
    expect(shot).toBeGreaterThan(1000);
    expect(holes.slice(0, 30)).toEqual([]);
  }, 60000);
});
