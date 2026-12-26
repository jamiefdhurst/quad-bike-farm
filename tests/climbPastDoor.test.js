import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { loadCompanionGltf } from './helpers/girlModels.js';

// Bev and the rolling road's tuner step out of their Crag and back in past its open driver's door, never through it (#1707): every point
// along her arms and legs, at every step of getting out (`cabOut`: climbOut, then stepBack as the door shuts) and in (`cabIn`: stepUp as it
// opens, then climbIn), with the door where it is at that step, kept clear of the door's slab and of the B pillar and side behind it.

const LIMBS = [
  ['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'],
  ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot'], ['Hips', 'Spine1'],
];
const LIMB_R = 0.05; // m round a bone's line that her sleeve or leg fills

let world;
beforeAll(async () => {
  const gltf = await loadCompanionGltf();
  const { buildVehicleBody } = await import('../src/vehicle/vehicleBodies.ts');
  const { PostieFigure } = await import('../src/visitors/postieView.ts');
  const { TunerFigure } = await import('../src/visitors/tunerView.ts');
  const round = await import('../src/world/postRound.ts');
  const { DEF_DOOR } = await import('../src/vehicle/cragBody.ts');
  world = { gltf, DEF_DOOR, buildVehicleBody, PostieFigure, TunerFigure, ...round };
}, 60000);

/** The deepest any limb of hers gets into the driver's door's slab or the side behind it over getting out or in, in m (0 is clear), and where. */
function worstOverlap(Figure, model, way) {
  const { buildVehicleBody, doorAt, actSpot, cabOut, cabIn, DEF_DOOR, DEFAULT_POST_PARAMS } = world;
  const scene = new THREE.Scene();
  const { object, spec, bodyRoot } = buildVehicleBody(model, 0x2f3b45);
  const seat = new THREE.Group();
  seat.position.set(spec.seat.x, spec.seat.y - 0.02, spec.seat.z);
  (bodyRoot ?? object).add(seat);
  scene.add(object);
  const body = { object, spec, seat };
  const fig = new Figure(world.gltf, scene);
  const van = { x: 0, z: 0, yaw: 0 };
  const steps = way === 'out' ? cabOut(van) : cabIn(van);
  const door = object.getObjectByName('doorRight');
  // The door's slab in its own frame (z back from the hinge): its panel, capping and window frame, and the trim card inside.
  // Taken every 10 cm of its height, as the real door leans in at the top (#2329): one box round all of it would fill the cab beside her elbow.
  const slab = new THREE.Box3();
  door.updateWorldMatrix(true, true);
  const inv = door.matrixWorld.clone().invert();
  const BAND = 0.1;
  const bands = new Map();
  const [e0, e1, at] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  door.traverse((o) => {
    if (!o.isMesh) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const pos = o.geometry.getAttribute('position');
    const n = o.geometry.index ? o.geometry.index.count : pos.count;
    const read = (i, to) => to.fromBufferAttribute(pos, o.geometry.index ? o.geometry.index.getX(i) : i).applyMatrix4(m);
    for (let i = 0; i < n; i++) { // along every edge of every triangle
      read(i, e0);
      read(i % 3 === 2 ? i - 2 : i + 1, e1);
      const cuts = Math.ceil(e0.distanceTo(e1) / 0.05) || 1;
      for (let c = 0; c <= cuts; c++) {
        at.lerpVectors(e0, e1, c / cuts);
        slab.expandByPoint(at);
        const k = Math.floor(at.y / BAND);
        if (!bands.has(k)) bands.set(k, new THREE.Box3());
        bands.get(k).expandByPoint(at);
      }
    }
  });
  // The body's side behind the door, in the body's frame: the B pillar and the rear side panel (cragBody.js DEF_DOOR, cragModel.js), the window over it
  // counted as solid. Her limbs go past the pillar into the cab, not through it.
  const side = new THREE.Box3(new THREE.Vector3(-0.845, DEF_DOOR.y0, -2.5), new THREE.Vector3(-0.795, DEF_DOOR.glassTop, DEF_DOOR.rear));
  const frame = bodyRoot ?? object;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const p = new THREE.Vector3();
  let worst = { depth: 0, k: 0, limb: null, act: null };
  for (const step of steps) for (let k = 0; k <= 1.0001; k += 0.02) {
    // As traffic.ts `act` places her: by the cab facing it to climb, else walking between the act's spots facing the way she goes.
    const spot = actSpot(step, k);
    const climbing = step.act === 'climbOut' || step.act === 'climbIn';
    const walked = spot.walking || (step.from && k >= step.move[1]); // she keeps the heading she walked with once there, as `act` leaves it
    const heading = climbing ? Math.PI / 2 : walked ? Math.atan2(step.at.x - step.from.x, step.at.z - step.from.z) : 0;
    const visit = {
      drive: { yaw: 0 }, waving: 0, postParams: { waveSeconds: 1 },
      doors: { driver: doorAt(step.doors.driver, k), back: 0 },
      driver: { mode: 'foot', x: spot.x, z: spot.z, heading, walking: spot.walking, action: { kind: step.act, k } },
    };
    fig.place(visit, body, () => 0);
    fig.rig.update(DEFAULT_POST_PARAMS[step.seconds] * 0.02); // the time a 0.02 step of the act takes, so a clip fading out (the walk into the climb) fades as in the game
    scene.updateMatrixWorld(true);
    const inside = new THREE.Matrix4().copy(door.matrixWorld).invert();
    const inBody = new THREE.Matrix4().copy(frame.matrixWorld).invert();
    for (const [from, to] of LIMBS) {
      const bf = fig.rig.bones[from];
      const bt = fig.rig.bones[to];
      if (!bf || !bt) continue;
      bf.getWorldPosition(a).applyMatrix4(inside);
      bt.getWorldPosition(b).applyMatrix4(inside);
      for (let i = 0; i <= 10; i++) {
        p.lerpVectors(a, b, i / 10);
        if (p.y < slab.min.y - LIMB_R || p.y > slab.max.y + LIMB_R || p.z < slab.min.z - LIMB_R || p.z > slab.max.z + LIMB_R) continue;
        const here = new THREE.Box3();
        for (let b = Math.floor((p.y - LIMB_R) / BAND); b <= Math.floor((p.y + LIMB_R) / BAND); b++) if (bands.has(b)) here.union(bands.get(b));
        const depth = here.isEmpty() ? 0 : Math.min(p.x + LIMB_R - here.min.x, here.max.x - (p.x - LIMB_R));
        if (depth > worst.depth) worst = { depth, k: +k.toFixed(2), limb: `${from}-${to} in the door`, act: step.act };
      }
      bf.getWorldPosition(a).applyMatrix4(inBody);
      bt.getWorldPosition(b).applyMatrix4(inBody);
      for (let i = 0; i <= 10; i++) {
        p.lerpVectors(a, b, i / 10);
        if (p.y < side.min.y - LIMB_R || p.y > side.max.y + LIMB_R || p.z < side.min.z - LIMB_R || p.z > side.max.z + LIMB_R) continue;
        const depth = Math.min(p.x + LIMB_R - side.min.x, side.max.x - (p.x - LIMB_R));
        if (depth > worst.depth) worst = { depth, k: +k.toFixed(2), limb: `${from}-${to} in the B pillar`, act: step.act };
      }
    }
  }
  return worst;
}

describe('climbing past the Crag\'s driver\'s door (#1707)', () => {
  for (const [who, fig, model] of [['Bev', 'PostieFigure', 'postCrag'], ['the tuner', 'TunerFigure', 'crag']]) {
    for (const way of ['out', 'in']) {
      it(`${who} keeps her arms and legs out of the door and the B pillar getting ${way}`, () => {
        const worst = worstOverlap(world[fig], model, way);
        expect(worst.depth, `${worst.limb} ${(worst.depth * 100).toFixed(1)} cm into it at ${worst.act} k ${worst.k}`).toBe(0);
      });
    }
  }
});
