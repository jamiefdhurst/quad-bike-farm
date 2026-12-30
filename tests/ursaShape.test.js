import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildUnderSeat } from '../src/vehicle/underSeat.ts';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { fairNet, netNormals } from '../src/vehicle/detail/plastics.ts';
import { FRONT, LAMP, REAR, SEAT, SIDE } from '../src/vehicle/ursaDeck.ts';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import { carcassProfile } from '../src/vehicle/detail/tread.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { POST } from '../src/vehicle/ursaBody.ts';

// The loan quad held to the real machine it was measured off (#2337), the way the Bruin is (tests/bruinShape.test.js): points marked in two or more
// photos and met in space (x out from its middle, y up from the ground, z forward), on whatever is built there, and the published sizes.

const NEAR = 0.02;
/** The body's own pieces and what is stuck on them, which shut a join. */
const BODY = /^(frontPanel|rearPanel|sidePanel|tank|seat|pillionSeat|flare_|innerWings|darkParts|pillionBase|footwell|engineCovers|tankDecal)/;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ["the outer corner of the lamp's opening", 'flare_fl', [0.376, 0.812, 0.828]],
  ["the inner end of the lamp's opening", 'frontPanel', [0.180, 0.750, 0.938]],
  ['the lowest of the paint under the lamp', 'frontPanel', [0.250, 0.704, 0.940]],
  ["the corner of the front mudguard's lip", 'flare_fl', [0.486, 0.771, 0.825]],
  ['the ridge along the front of the nose', 'flare_fl', [0.386, 0.860, 0.798]],
  ['the foot of the rear mudguard, its outer corner', 'flare_rl', [0.497, 0.591, -0.283]],
  ['the crown of the rear mudguard', 'flare_rl', [0.440, 0.871, -0.665]],
  ['the widest of the rear mudguard', 'flare_rl', [0.535, 0.818, -0.538]],
  ["the tail's tip", 'flare_rl', [0.472, 0.823, -0.850]],
  ["the point of the rear moulding over the engine's cover", 'rearPanel', [0.217, 0.677, -0.062]],
  ["the tank's top", 'tank', [0, 0.992, 0.200]],
  ["the tank's lower edge at your knee", 'tank', [0.209, 0.752, 0.270]],
  ["the tank's back, where the seat runs up it", 'tank', [0, 0.948, 0.050]],
  ['the lowest of the seat', 'seat', [0, 0.893, -0.200]],
  ['the highest of the seat, at the back', 'pillionSeat', [0, 0.969, -0.520]],
  ['the side cover, its lower front corner', 'sidePanel', [0.218, 0.648, 0.236]],
  ['the footwell, its outer corner at the back', 'footwellLeft', [0.482, 0.388, -0.226]],
  ['the footwell, its outer corner at the front', 'footwellLeft', [0.482, 0.388, 0.206]],
];

let model;
let layout;
const part = (name) => model.getObjectByName(name);
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['ursa']);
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

describe("the loan quad's shape", () => {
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
    const long = size(['armBrackets', 'bumperBar'], 'z')[1] - size(['racks'], 'z')[0]; // from the bumper to the rear rack's rail
    const [left, right] = size(['flare_fl', 'flare_fr', 'flare_rl', 'flare_rr'], 'x');
    for (const [is, was] of [[long, 1.984], [right - left, 1.085]]) expect(Math.abs(is - was), `${is} for ${was}`).toBeLessThanOrEqual(NEAR);
    // 1.120 m high to the top of the bars and 1.233 m between the axles, as published: the dials and the grips are at their fixed points, and the wheels
    // are the handling's, so neither moved when it was built again. Held where they are, not let drift.
    expect(Math.abs(1.120 - size(['handlebars', 'dash'], 'y')[1])).toBeLessThanOrEqual(NEAR);
    expect(layout.wheels[0].z - layout.wheels[2].z).toBeCloseTo(1.24, 6);
  });

  it('has its lamps where the real ones are, as big', () => {
    for (const [name, s] of [['headlightLeft', 1], ['headlightRight', -1]]) {
      const box = new THREE.Box3().setFromObject(part(name));
      const at = part('bodyRoot').worldToLocal(box.getCenter(new THREE.Vector3()));
      expect(at.distanceTo(new THREE.Vector3(s * LAMP.x, LAMP.y, LAMP.z))).toBeLessThan(0.01);
      expect(box.max.y - box.min.y).toBeCloseTo(0.098, 2);
    }
  });

  it('has its filler cap standing out of the top of its tank, where a hand can reach it', () => {
    const top = new THREE.Box3().setFromObject(part('tankCap')).getCenter(new THREE.Vector3()).setY(3);
    const hits = new THREE.Raycaster(top, new THREE.Vector3(0, -1, 0)).intersectObjects([part('tankCap'), part('tank')], false);
    expect(hits[0].object.name).toBe('tankCap');
    expect(hits[0].point.y - hits.find((h) => h.object.name === 'tank').point.y).toBeGreaterThan(0.01);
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
    for (const [y, z, x] of [[0.876, 0.620, 0.330], [0.876, 0.800, 0.330], [0.862, -0.590, 0.330], [0.868, -0.830, 0.330]]) {
      const from = part('bodyRoot').localToWorld(new THREE.Vector3(x, y, z)); // the top of the foot's own pad
      const hit = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0), 0, 0.2).intersectObjects([part('flare_fl'), part('flare_rl'), part('frontPanel'), part('rearPanel')], false)[0];
      expect(hit?.distance).toBeGreaterThan(0);
      expect(hit?.distance).toBeLessThan(0.016);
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
    model.traverse((o) => { if (o.isMesh && o.visible && o.material === part('armBrackets').material && !/armBrackets|bumperBar|grabRails/.test(o.name)) frame.push(o); });
    const toFrame = (p) => Math.min(...frame.map((m) => distance(m, root.localToWorld(new THREE.Vector3(...p)))));
    for (const s of [1, -1]) {
      for (const end of [[0.300, 0.9225, -0.540], [0.264, 0.9225, -0.660]]) {
        expect(near('racks', [s * end[0], end[1], end[2]]), 'the rack to the end of the grab rail').toBeLessThan(0.013);
        expect(near('grabRails', [s * end[0], end[1], end[2]]), 'the end of the grab rail').toBeLessThan(0.013);
      }
      expect(near('noseCover', [s * POST.x, POST.top[0], POST.top[1] - 0.030]), 'the post into the nose').toBeLessThan(0.022);
      expect(near('armBrackets', [s * POST.x, 0.640, 0.984]), 'the bar between the posts').toBeLessThan(0.022);
      expect(near('racks', [s * 0.147, 0.880, 0.901]), 'the front rack to the post').toBeLessThan(0.013);
      expect(near('armBrackets', [s * 0.147, 0.874, 0.900]), 'the post under it').toBeLessThan(0.022);
      expect(near('racks', [s * 0.190, 0.590, -0.817]), 'the rear stay').toBeLessThan(0.013);
      expect(toFrame([s * 0.190, 0.590, -0.817]), 'the frame it ends in').toBeLessThan(0.021);
      expect(near('armBrackets', [s * 0.133, 0.420, 0.800]), 'the bumper\'s stay').toBeLessThan(0.015);
      expect(toFrame([s * 0.133, 0.420, 0.800]), 'the rail it ends in').toBeLessThan(0.021);
      for (const z of [0.62, -0.62]) for (const d of [0.11, -0.11]) {
        const rail = z + d > 0.7 ? 0.318 : 0.302;
        for (const y of [0.24, 0.38]) expect(near('armBrackets', [s * 0.134, y, z + d]), `the boss at ${y}, ${z + d}`).toBeLessThan(0.013);
        expect(near('armBrackets', [s * 0.199, rail, z + d]), 'its web').toBeLessThan(0.008);
        expect(toFrame([s * 0.199, rail, z + d]), 'the rail the web ends in').toBeLessThan(0.021);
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
      'the front mudguard and the bonnet': column(fine(FRONT.slice(7, -1)), 3),
      'the rear mudguard and the panel': column(fine(REAR.slice(0, 7)), 3),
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
          // (A skin seen nearly edge-on is met a good way past the seam, so the body anywhere within 0.35 m, as far as the engine is in from the foot's corner, shuts it; a peg or a pipe beyond does not.)
          const over = new THREE.Vector3().subVectors(world(line[i + 1]), world(line[i - 1])).cross(p.clone().sub(eye)).normalize();
          const row = [];
          for (let mm = -10; mm <= 10; mm++) {
            ray.set(eye, p.clone().addScaledVector(over, mm / 1000).sub(eye).normalize());
            const hit = ray.intersectObjects([...names], false)[0];
            row.push(!!hit && (hit.distance < far || (BODY.test(hit.object.name) && hit.distance < far + 0.35)));
            shot++;
          }
          if (row.slice(row.indexOf(true), row.lastIndexOf(true) + 1).includes(false)) holes.push(`${name} at ${line[i].map((v) => v.toFixed(3))} from ${at}: ${row.map((h) => (h ? '#' : '.')).join('')}`);
        }
      }
    }
    expect(shot).toBeGreaterThan(1000);
    expect(holes.slice(0, 12)).toEqual([]);
  }, 60000);

  it('has every word printed on its controls lying on its housing, and its key in its lock, not standing off in the air', () => {
    const sheet = part('controlLettering').material;
    const prints = [];
    const others = [];
    model.traverse((o) => { if (o.isMesh && o.visible) (o.material === sheet ? prints : others).push(o); });
    expect(prints.length).toBeGreaterThanOrEqual(4); // the switches', the key's, the range lever's knob and its label
    const p = new THREE.Vector3();
    for (const m of prints) {
      const box = new THREE.Box3().setFromObject(m).expandByScalar(0.02);
      const by = others.filter((o) => box.intersectsBox(new THREE.Box3().setFromObject(o)));
      let off = 0;
      for (let i = 0; i < m.geometry.attributes.position.count; i++) {
        m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position, i));
        off = Math.max(off, Math.min(...by.map((o) => distance(o, p))));
      }
      expect(off, m.name || m.parent.name).toBeLessThan(0.0025);
    }
    const key = new THREE.Box3().setFromObject(part('ignitionKey'));
    expect(key.intersectsBox(new THREE.Box3().setFromObject(part('keySwitch')))).toBe(true);
  });

  it('swings its range lever from H to L clear of the tank, the mudguard, the rack and the bars turned right over', () => {
    const lever = part('rangeLever');
    const was = lever.rotation.x;
    const knob = [];
    lever.traverse((o) => { if (o.isMesh && /rangeGrip|rangeLetters/.test(o.name)) knob.push(o); });
    expect(knob.length).toBeGreaterThan(0);
    const bars = [];
    part('handlebars').traverse((o) => { if (o.isMesh) bars.push(o); });
    const round = [...['tank', 'flare_fl', 'frontPanel', 'racks'].map(part), ...bars];
    const p = new THREE.Vector3();
    for (const turn of [0, 0.52, -0.52]) for (const lean of [-0.3, -0.15, 0, 0.15, 0.3]) {
      part('handlebars').rotation.y = turn;
      lever.rotation.x = lean;
      model.updateMatrixWorld(true);
      let near = Infinity;
      for (const m of knob) for (let i = 0; i < m.geometry.attributes.position.count; i += 4) {
        m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position, i));
        for (const o of round) near = Math.min(near, distance(o, p));
      }
      expect(near, `leant ${lean}, the bars at ${turn}`).toBeGreaterThan(0.005);
    }
    part('handlebars').rotation.y = 0;
    lever.rotation.x = was;
    model.updateMatrixWorld(true);
  }, 60000);

  it('has a dark opening either side of its badge, behind the mesh, from in front', () => {
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
    const seen = [part('nose'), part('grilleHoles')];
    for (const s of [1, -1]) for (const y of [0.70, 0.75]) {
      ray.ray.origin.copy(part('bodyRoot').localToWorld(new THREE.Vector3(s * 0.070, y, 2)));
      expect(ray.intersectObjects(seen, false)[0]?.object.name).toBe('grilleHoles');
    }
  });

  it('keeps everything under its seat below the half that stays on when the seat comes off', () => {
    const lift = model.userData.seatLift;
    const kit = buildUnderSeat(lift);
    lift.root.add(kit);
    model.updateMatrixWorld(true);
    const stays = model.getObjectByName('pillionSeat');
    const [v, down, out] = [new THREE.Vector3(), new THREE.Raycaster(), []];
    kit.traverse((o) => {
      if (!o.isMesh) return;
      for (let i = 0; i < o.geometry.attributes.position.count; i++) {
        v.fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld);
        down.set(new THREE.Vector3(v.x, 2, v.z), new THREE.Vector3(0, -1, 0));
        const top = down.intersectObject(stays)[0];
        if (top && v.y > top.point.y) out.push(o.name);
      }
    });
    kit.removeFromParent();
    expect(out).toEqual([]);
  });

  it('steers from lock to lock with nothing on its front arms, brackets or bumper in the tyres', () => {
    const { x, z } = layout.wheels[0];
    const section = carcassProfile('atv', { radius: 0.3, width: 0.22, rimR: 0.15 }); // the tyre's own, from the rim out
    const rig = model.userData.suspension;
    const p = new THREE.Vector3();
    const deep = [];
    const still = ['armBrackets', 'bumper', 'innerWings', 'footwellLeft', 'flare_fl'].map(part);
    for (const y of [0.26, 0.30, 0.36, 0.40]) {
      poseSuspension(model, [y, y, y, y]);
      model.updateMatrixWorld(true);
      const arms = rig.links.filter((k) => k.kind === 'arm' && k.s > 0).flatMap((l) => l.group.children.filter((m) => m.isMesh));
      for (const m of [...arms, ...still]) for (let i = 0; i < m.geometry.attributes.position.count; i++) {
        part('bodyRoot').worldToLocal(m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position, i)));
        for (const deg of [-30, -15, 0, 15, 30]) {
          const [dx, dz, turn] = [p.x - Math.abs(x), p.z - z, (deg * Math.PI) / 180];
          const across = Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn));
          const out = Math.hypot(p.y - y, dx * Math.sin(turn) + dz * Math.cos(turn));
          const k = section.findIndex(([r]) => r > out);
          if (k < 1) continue;
          const [[r0, x0], [r1, x1]] = [section[k - 1], section[k]];
          const into = Math.abs(x0 + ((x1 - x0) * (out - r0)) / (r1 - r0)) - across;
          if (into > 0.002) deep.push(`${m.name || 'arm'} ${y} ${deg} ${into.toFixed(3)} at ${p.toArray().map((v) => v.toFixed(2))}`);
        }
      }
    }
    poseSuspension(model, [0.3, 0.3, 0.3, 0.3]);
    model.updateMatrixWorld(true);
    expect([...new Set(deep.sort().reverse())].slice(0, 12)).toEqual([]);
  });
});
