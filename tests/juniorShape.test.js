import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildAllModels } from './helpers/vehicleModels.js';
import { quickRays } from './helpers/rays.js';
import { openTubeEnds, tubeEnds } from './helpers/tubeEnds.js';
import { footMarkName } from '../src/vehicle/footMarks.ts';
import { JUNIOR_CAP, JUNIOR_NETS, JUNIOR_SCALE, JUNIOR_WHEELS } from '../src/vehicle/juniorBody.ts';
import { JUNIOR_ENDS } from '../src/vehicle/juniorChassis.ts';
import { carcassProfile } from '../src/vehicle/detail/tread.ts';
import { fairNet } from '../src/vehicle/detail/plastics.ts';
import { poseSuspension } from '../src/vehicle/quadModel.ts';
import { isSmallPart } from '../src/world/farDetail.ts';

// The kids' quad held to the real machine it was measured off (#2336), as the Adder is (tests/adderShape.test.js): points marked in the photos of one
// refurbished machine of 1984 and met in space (x out from its middle, y up from the ground, z forward), on whatever is built there, and the maker's
// own sizes. Its rule is the wheelbase: the game's 1.24 m (before its 0.65) to the published 0.765, so every length here is the real one's times 1.621.
// The top quarter of the ridge isn't here: it is brought forward to our steering column, which stands where the hands are (juniorBody.ts).

const NEAR = 0.02;

/** [what, the part it is on, the measured point]. */
const MEASURED = [
  ["the top of the ridge, under the bars", 'frontBody', [0, 0.886, 0.398]],
  ['the ridge, half way down', 'frontBody', [0, 0.739, 0.596]],
  ["the ridge's foot", 'frontBody', [0, 0.678, 0.680]],
  ["the ridge's edge, at its foot", 'frontBody', [0.047, 0.675, 0.648]],
  ['the screw in the hollow beside it', 'fender_fl', [0.068, 0.648, 0.656]],
  ["the front mudguard's lip ahead", 'fender_fl', [0.354, 0.633, 0.738]],
  ["the lip's drop beside the bumper", 'fender_fl', [0.144, 0.568, 0.747]],
  ["the front mudguard's crest", 'fender_fl', [0.221, 0.679, 0.486]],
  ['the bolt in the tongue under the tank', 'fender_fl', [0.113, 0.599, 0.191]],
  ["the tank's top, by the seat", 'tank', [0, 0.847, 0.089]],
  ["the seat's nose", 'seat', [0, 0.877, 0.017]],
  ['the seat, half way down into its dip', 'seat', [0, 0.833, -0.165]],
  ["the bottom of the seat's dip", 'seat', [0, 0.788, -0.329]],
  ["the seat's rise at the back", 'seat', [0, 0.824, -0.611]],
  ["the seat's end", 'seat', [0, 0.796, -0.714]],
  ["the seat's widest, at the side", 'seat', [0.182, 0.690, -0.324]],
  ["the rear mudguard's back corner", 'fender_rl', [0.372, 0.653, -0.866]],
  ['the deck behind the seat', 'tail', [0.113, 0.699, -0.796]],
  ["the bumper's top", 'bumper', [0, 0.621, 0.836]],
  ['the bottom tube, under the engine', 'frameTubes', [0.120, 0.225, 0.122]],
];

let model;
let layout;
beforeAll(async () => {
  [{ model, layout }] = await buildAllModels(['asp']);
  model.updateMatrixWorld(true);
  quickRays(model);
}, 60000);

const part = (name) => model.getObjectByName(name);
const at = (p) => part('bodyRoot').localToWorld(new THREE.Vector3(...p));
/** How big it stands beside the numbers here: the game scales the whole of it down. */
const size = () => part('bodyRoot').getWorldScale(new THREE.Vector3()).x;

/** How far a mesh's surface is from a point in the world, in the body's own metres. */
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
/** Everything drawn, for a ray to meet. */
const solid = () => { const all = []; model.traverseVisible((o) => { if (o.isMesh && !/Beam|Halo|Underside/.test(o.name)) all.push(o); }); return all; };
const box = (...names) => names.reduce((b, n) => b.union(new THREE.Box3().setFromObject(part(n))), new THREE.Box3());

describe('the kids\u2019 quad\u2019s shape', () => {
  it.each(MEASURED)('has %s where the photos have it', (_what, name, [x, y, z]) => {
    for (const s of x ? [1, -1] : [1]) {
      const mesh = part(name.startsWith('fender') && s < 0 ? `${name.slice(0, -1)}r` : name);
      expect(mesh, name).toBeTruthy();
      expect(distance(mesh, at([s * x, y, z])), s > 0 ? 'left' : 'right').toBeLessThan(NEAR);
    }
  });

  it('is the published length and wheelbase, and as wide and high as its fixed wheels and grips make it', () => {
    expect(layout.wheels[0].z - layout.wheels[2].z).toBeCloseTo(0.765 * JUNIOR_SCALE, 6);
    // From the front of the bumper to the back of the loop at the tail.
    const [front, back] = [box('bumper').max.z, box('frameTubes').min.z].map((z) => part('bodyRoot').worldToLocal(new THREE.Vector3(0, 0, z)).z);
    expect(front).toBeCloseTo(JUNIOR_ENDS.front, 2);
    expect(Math.abs(front - back - 1.045 * JUNIOR_SCALE), 'length').toBeLessThan(NEAR);
    // Its plastics are inside the published width, 0.640 m, which is over the real one's tyres; ours stand further out, and the handling has them there.
    const wide = 2 * part('bodyRoot').worldToLocal(new THREE.Vector3(box('fender_rl', 'fender_fl').max.x, 0, 0)).x;
    expect(wide).toBeLessThan(0.640 * JUNIOR_SCALE);
    expect(wide).toBeGreaterThan(0.640 * JUNIOR_SCALE - 0.15);
    // The grips are where the riders' hands are. Over the ground the real one's body would stand on, 0.355 m tyres under the same axles, they are 2 cm higher than the published 0.680 m comes to.
    const top = part('bodyRoot').worldToLocal(new THREE.Vector3(0, box('gripLeft').max.y, 0)).y - (JUNIOR_WHEELS.y - (0.355 / 2) * JUNIOR_SCALE);
    expect(Math.abs(top - 0.680 * JUNIOR_SCALE), 'height').toBeLessThan(NEAR + 0.005);
  });

  it('is open round its engine and nowhere else: no light through where its mouldings meet', () => {
    const all = solid();
    const open = [];
    const look = (what, eye, p, reach) => {
      const [from, to] = [at(eye), at(p)];
      const hit = new THREE.Raycaster(from, to.clone().sub(from).normalize()).intersectObjects(all, false)[0];
      if (!hit || hit.distance > from.distanceTo(to) + reach * size()) open.push(`${what} at ${p.map((v) => v.toFixed(3))} from ${eye.map((v) => v.toFixed(2))}: ${hit?.object.name}`);
    };
    const along = (line, n) => line.slice(1).flatMap((b, i) => Array.from({ length: n }, (_, k) => line[i].map((v, j) => v + (b[j] - v) * (k / n))));
    const seams = {
      'the ridge and the mudguard': fairNet(JUNIOR_NETS.FRONT, { along: 2, across: 1 }).slice(3, 11).map((row) => row[0]).reverse(), // (ahead of that it falls away from these eyes)
      'the seat and the tank': [[0, 0.838, 0.086], [0.049, 0.832, 0.085], [0.089, 0.814, 0.076]],
      'the seat and the side': [[0.160, 0.640, -0.207], [0.166, 0.634, -0.279], [0.172, 0.648, -0.344], [0.178, 0.662, -0.410], [0.182, 0.684, -0.481], [0.180, 0.712, -0.554], [0.172, 0.736, -0.618]],
      'the seat and the deck': [[0, 0.780, -0.722], [0.073, 0.780, -0.721], [0.120, 0.770, -0.720]],
      'the deck and the mudguard': [[0.133, 0.752, -0.740], [0.131, 0.716, -0.772], [0.126, 0.684, -0.805]],
    };
    for (const s of [1, -1]) {
      for (const eye of [[1.2, 1.35, 0.1], [0.9, 1.4, 0.6], [1.0, 1.3, -0.8], [0.15, 2.2, 0]].map(([x, y, z]) => [s * x, y, z])) {
        for (const [what, line] of Object.entries(seams)) if (!(eye[2] < -0.5 && /ridge|tank/.test(what)) && !(eye[2] > 0.05 && /deck/.test(what))) for (const p of along(line, 12)) for (const d of [-0.004, 0, 0.004]) look(what, eye, [s * p[0], p[1] + d * 0.5, p[2] + d], 0.06);
      }
    }
    // From low ahead, under the seat's front edge and across the tank (it once stood clear of it there).
    for (const s of [1, -1]) for (let x = 0; x <= 0.05; x += 0.01) for (let y = 0.836; y <= 0.846; y += 0.002) look("the seat's front edge", [s * 1.3, 0.93, 0.95], [s * x, y, 0.076], 0.06);
    // From the seat, all of the well between the ridge and the tank.
    for (const eye of [[0, 1.69, -0.22], [0.3, 1.8, -0.1], [-0.3, 1.8, 0.1]]) for (let x = -0.05; x <= 0.051; x += 0.01) for (let z = 0.20; z <= 0.38; z += 0.005) look('the well', eye, [x, 0.84, z], 0.10);
    expect(open.slice(0, 20)).toEqual([]);
  });

  it('has its cap standing on the tank, and a mark for each boot on the pegs\u2019 rubbers', () => {
    const mid = part('tankCap').getWorldPosition(new THREE.Vector3());
    const drop = (dx) => new THREE.Raycaster(mid.clone().add(new THREE.Vector3(dx * size(), 1, 0)), new THREE.Vector3(0, -1, 0)).intersectObjects(solid().filter((o) => o.material !== part('fuelTank')), false)[0].object.name;
    expect(drop(0.030)).toBe('tankCap');
    expect(drop(JUNIOR_CAP.r + 0.012)).toBe('tank');
    for (const [side, peg] of [['L', 'pegLeft'], ['R', 'pegRight']]) {
      const foot = part(footMarkName('riderAnchor', side)).getWorldPosition(new THREE.Vector3());
      const under = new THREE.Raycaster(foot.clone().add(new THREE.Vector3(0, 0.1, 0)), new THREE.Vector3(0, -1, 0)).intersectObject(part(peg), false)[0].point.y;
      expect(Math.abs(foot.y - under), side).toBeLessThan(0.006);
    }
  });

  it('hides the steering column and takes in both cables: nothing of them shows from ahead below the clamp, and neither ends in the open', () => {
    const top = new THREE.Raycaster(at([0, 1.5, 0.452]), new THREE.Vector3(0, -1, 0)).intersectObject(part('frontBody'), false)[0].point;
    expect(part('bodyRoot').worldToLocal(top).y).toBeGreaterThan(0.86);
    for (const y of [0.55, 0.65, 0.75, 0.84]) for (const x of [-0.012, 0, 0.012]) {
      const hit = new THREE.Raycaster(at([x, y, 1.6]), new THREE.Vector3(0, 0, -1)).intersectObjects(solid().filter((o) => !/bumper|noseSlots|decals/.test(o.name)), false)[0];
      if (y > 0.6) expect(hit.object.name, `${x}, ${y}`).toBe('frontBody');
    }
    for (const n of ['brakeCable', 'throttleCable']) expect(part('bodyRoot').worldToLocal(new THREE.Vector3(0, box(n).min.y, 0)).y, n).toBeLessThan(0.85);
  });

  it('steers from lock to lock with nothing on its beam in the tyres', () => {
    const R = JUNIOR_WHEELS;
    const rig = model.userData.suspension;
    const p = new THREE.Vector3();
    const section = carcassProfile('farm', { radius: R.radius, width: R.front, rimR: 0.14 }); // the tyre's own, from the rim out
    const deep = [];
    for (const y of [0.26, 0.30, 0.36, 0.40]) {
      poseSuspension(model, [y, y, y, y]);
      model.updateMatrixWorld(true);
      for (const l of rig.links.filter((k) => k.kind === 'arm')) for (const m of l.group.children) for (let i = 0; m.isMesh && i < m.geometry.attributes.position.count; i++) {
        part('bodyRoot').worldToLocal(m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position, i)));
        for (const deg of [-33, -20, 0, 20, 33]) {
          const [dx, dz, turn] = [p.x - l.s * R.x, p.z - R.zFront, (deg * Math.PI) / 180];
          const across = Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn));
          const out = Math.hypot(p.y - y, dx * Math.sin(turn) + dz * Math.cos(turn));
          const k = section.findIndex(([r]) => r > out);
          if (k < 1) continue;
          const [[r0, x0], [r1, x1]] = [section[k - 1], section[k]];
          const into = Math.abs(x0 + ((x1 - x0) * (out - r0)) / (r1 - r0)) - across;
          if (into > 0.002) deep.push(`${y} ${deg} ${into.toFixed(3)} at ${p.toArray().map((v) => v.toFixed(2))}`);
        }
      }
    }
    poseSuspension(model, [0.3, 0.3, 0.3, 0.3]);
    model.updateMatrixWorld(true);
    expect([...new Set(deep.sort().reverse())].slice(0, 12)).toEqual([]);
  });

  it('shows no cut end of a tube: each of the frame\u2019s and the bumper\u2019s is inside what holds it', () => {
    const tubes = ['frameTubes', 'bumper'].map(part);
    for (const m of tubes) expect(tubeEnds(m).length, m.name).toBeGreaterThan(1);
    const holds = solid().filter((o) => !Array.isArray(o.material) && !/^(fender|frontBody|tail|tank$|decals|seat)/.test(o.name));
    expect(openTubeEnds(tubes, holds)).toEqual([]);
  });

  it('has a drum closed on its inner face, and its oil\u2019s lines clear of the air box and ending on something at both ends', () => {
    // Along the axle from the middle: the first thing met on the right is the drum's backing plate, not the ground through it.
    const axle = at([0, 0.3, JUNIOR_WHEELS.zRear]);
    const right = at([-1, 0.3, JUNIOR_WHEELS.zRear]).sub(axle).normalize();
    for (const [up, back] of [[0.055, 0], [0, 0.055], [-0.055, 0], [0.04, -0.04]]) {
      const from = axle.clone().add(new THREE.Vector3(0, up * size(), back * size()));
      const hit = new THREE.Raycaster(from, right).intersectObjects(solid(), false)[0];
      expect(hit.distance / size(), `the drum at ${up}, ${back}`).toBeLessThan(0.12);
    }
    const lines = part('oilLines');
    const airbox = box('airbox');
    const [mid, r] = [airbox.getCenter(new THREE.Vector3()), (airbox.max.y - airbox.min.y) / 2];
    const p = new THREE.Vector3();
    for (let i = 0; i < lines.geometry.attributes.position.count; i++) {
      lines.localToWorld(p.fromBufferAttribute(lines.geometry.attributes.position, i));
      if (p.z > airbox.min.z && p.z < airbox.max.z) expect(Math.hypot(p.x - mid.x, p.y - mid.y), 'an oil line in the air box').toBeGreaterThan(r);
    }
    for (const [what, end] of [['the pump', [-0.062, 0.460, -0.190]], ['the pump\u2019s spout', [-0.024, 0.440, -0.177]], ['the inlet\u2019s union', [-0.050, 0.509, 0.0645]]]) {
      const near = Math.min(...solid().filter((o) => o !== lines).map((o) => distance(o, at(end))));
      expect(near, `${what} has the end of its line`).toBeLessThan(0.007);
    }
  });

  it('has nothing held by one end alone: what is bolted on touches what carries it', () => {
    for (const [what, name] of [['the silencer', 'silencer'], ['the tap', 'fuelTapBody'], ['the pull start', 'recoilCover'], ['the air box', 'airbox'], ['the crankcase', 'crankcase'], ['the carb', 'carb'], ['the bumper', 'bumper'], ['the throttle', 'thumbHousing'], ['the stop knob', 'killKnob'], ['the key', 'dashHousing'], ['the pad', 'barPad'], ['the lever', 'parkBrakeLever'], ['the stop cord', 'stopCord']]) {
      const mine = [];
      part(name).traverse((o) => { if (o.isMesh) mine.push(o); });
      const others = solid().filter((o) => !mine.includes(o));
      const p = new THREE.Vector3();
      let best = Infinity;
      for (const m of mine) for (let i = 0; i < m.geometry.attributes.position.count && best > 0.004; i += 3) {
        m.localToWorld(p.fromBufferAttribute(m.geometry.attributes.position, i));
        for (const o of others) best = Math.min(best, distance(o, p));
      }
      expect(best, `${what} touches something`).toBeLessThan(0.006);
    }
  });

  it('works its chain and its axle over a bump and at full travel, with no springs, as the real one has none', () => {
    const rig = model.userData.suspension;
    expect(rig.shocks).toEqual([]);
    for (const y of [0.22, 0.30, 0.38]) {
      poseSuspension(model, [y, y, y, y]);
      model.updateMatrixWorld(true);
      for (const l of rig.links.filter((k) => k.kind === 'arm')) expect(part('bodyRoot').worldToLocal(l.group.localToWorld(new THREE.Vector3(l.s * l.len, 0, 0))).y, 'the beam is at its wheel').toBeCloseTo(y, 3);
      const axle = part('bodyRoot').worldToLocal(new THREE.Box3().setFromObject(part('chainRearSprocket')).getCenter(new THREE.Vector3()));
      expect(Math.abs(axle.y - y), `the axle at ${y}`).toBeLessThan(0.02);
    }
    poseSuspension(model, [0.3, 0.3, 0.3, 0.3]);
    model.updateMatrixWorld(true);
  });

  it('keeps its tyres clear of the mudguards, the silencer, the frame and the bumper as it stands', () => {
    const R = JUNIOR_WHEELS;
    for (const name of ['fender_rl', 'fender_rr', 'mudFlap', 'silencer', 'frameTubes', 'fender_fl', 'fender_fr', 'bumper']) {
      const m = part(name);
      const { position } = m.geometry.attributes;
      const p = new THREE.Vector3();
      let near = Infinity;
      for (let i = 0; i < position.count; i++) {
        part('bodyRoot').worldToLocal(m.localToWorld(p.fromBufferAttribute(position, i)));
        for (const [z, w] of [[R.zFront, R.front], [R.zRear, R.rear]]) if (Math.abs(Math.abs(p.x) - R.x) < w / 2) near = Math.min(near, Math.hypot(p.y - R.y, p.z - z) - R.radius);
      }
      expect(near, name).toBeGreaterThan(0.01);
    }
  });

  it('keeps its shape from far off: its plastics, seat, tank and bars stay when its small parts are left out', () => {
    for (const name of ['frontBody', 'tank', 'seat', 'tail', 'fender_fl', 'fender_rr', 'bumper', 'frameTubes']) expect(isSmallPart(part(name)) || !!part(name).userData.farOff, name).toBe(false);
    // Its wheels are small enough to be taken for bolts, which left four empty tyres.
    for (const w of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) {
      const kept = [];
      part(w).traverse((o) => { if (o.isMesh && !isSmallPart(o)) kept.push(o); });
      expect(kept.length, `${w}'s tyre and its rim`).toBeGreaterThanOrEqual(2);
    }
  });
});
