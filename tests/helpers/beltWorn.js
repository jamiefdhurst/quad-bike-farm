import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { buildAllModels } from './vehicleModels.js';
import { buildAllGirls } from './girlModels.js';
import { quickRays } from './rays.js';
import { dress, clothOn, GROUPS } from './clothesThrough.js';
import * as FIT from '../../src/vehicle/detail/beltFit.ts';
import { footMarksFor, placeFeet } from '../../src/npc/carFeet.ts';

// The girls' worn seat belts in the cars (#305): each girl, dressed in each of the clothes test's outfits, sat in each belted seat of the
// Finch and the Griffin as the game sits her (the sitting clip, her legs together, the bench's pose, her hips on the seat's anchor raised
// as the companion's params say), her belt laid over her as the game lays it, and every point of the webbing checked against her skin
// and clothes, measured in node.
//
// Inside: a point of webbing is inside her when, looking out from it forward, up and forward-and-up, the first surface met is each time
// one seen from behind (her skin, or a layer of cloth, from inside it). Over her: the webbing touches her (within OVER) on top of her
// shoulder, across her chest and across her lap, and nowhere stands more than FAR off her where it bridges a hollow, pulled taut.

export const CARS = ['finch', 'griffin', 'vauclair'];
export const SEATS = { driver: 'riderAnchor', left: 'seatLeft', rearLeft: 'seatRearLeft', rearRight: 'seatRearRight' };
export const OVER = 0.015; // metres a laid point may stand off what it lies on: the fit's 6 mm, and the give of her mesh's spacing
const ON = 0.001; // metres in that is on her surface, not through it: the measure's own rounding
const LOOKS = [[0, 0, 1], [0, 1, 0], [0, 0.7, 0.7]].map((d) => new THREE.Vector3(...d).normalize());

const SETTLE = 2; // seconds she sits before her belt goes on (seatBelts.js girlSeconds)
export const STEP = 1 / 60;

let built = null;
/** The two cars' models, built once for every file. */
export async function cars() {
  built ??= (await buildAllModels()).filter((m) => CARS.includes(m.id));
  return built;
}

/** Sits her in `seat` of `model` as the game does (companionHayRide.js haySeatOffset; the driver's seat as `seatOffset(true)`). */
export async function sit(rig, model, seat) {
  const { SEAT_POSES } = await import('../../src/npc/poseMoves.ts');
  const { DEFAULT_COMPANION_PARAMS } = await import('../../src/npc/companionParams.ts');
  const { DEFAULT_HAYSEAT_PARAMS } = await import('../../src/npc/companionHayRide.ts');
  const anchor = model.getObjectByName(SEATS[seat] ?? seat); // a truck's seat by its anchor's name
  const hips = rig.measureHips('SitIdle', 0);
  const driver = seat === 'driver';
  anchor.add(rig.root);
  rig.root.position.set(-hips.x, -hips.y + (driver ? DEFAULT_COMPANION_PARAMS.driveSeatRaise : DEFAULT_HAYSEAT_PARAMS.seatRaise), -hips.z + (driver ? DEFAULT_COMPANION_PARAMS.driveSeatForward : 0));
  rig.root.quaternion.identity();
  rig.mixer.stopAllAction();
  rig.currentAction = null;
  rig.play('SitIdle', { fade: 0 });
  rig.mixer.update(0);
  rig.legSpread = 0;
  rig.pose = SEAT_POSES.bench;
  // Settled as the game has her when the belt goes on, a couple of seconds after she sits: the clip played on a frame at a time.
  for (let t = 0; t < SETTLE; t += STEP) {
    rig.mixer.update(STEP);
    rig.applyProcedural(STEP);
    placeFeet(rig, footMarksFor(anchor)); // her feet on the floor or the pedals, as the game's poser puts them (carFeet.js, #610)
  }
  model.updateMatrixWorld(true);
  return () => anchor.remove(rig.root);
}

/** A posed mesh as a plain one in `frame`'s coordinates, hit from both sides, without the triangles `skip(tri)` leaves out. */
function surface(mesh, frame, skip = null) {
  const pos = mesh.geometry.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const toFrame = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  for (let i = 0; i < pos.count; i++) {
    if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, v);
    else v.fromBufferAttribute(pos, i);
    v.applyMatrix4(mesh.matrixWorld).applyMatrix4(toFrame).toArray(out, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(out, 3));
  const index = mesh.geometry.index ? [...mesh.geometry.index.array] : [...Array(pos.count).keys()];
  const kept = [];
  for (let t = 0; t < index.length; t += 3) if (!skip?.(index.slice(t, t + 3))) kept.push(...index.slice(t, t + 3));
  geo.setIndex(kept);
  geo.computeVertexNormals();
  const copy = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  copy.name = mesh.name;
  copy.updateMatrixWorld(true);
  return quickRays(copy);
}

/**
 * Her skin and everything she has on and shows, as surfaces in `frame`'s coordinates: { solid } without her hair, as the clothes test
 * leaves it out (clothesThrough.js: the belt may pass through a strand, as her collar does), her forearms and hands (resting on the belt,
 * and moved about by her ways of sitting) or the soft things the belt presses flat (her hood, her tie where it hangs over the lap belt:
 * beltSurface.js PRESSED); and { all } with them, for what the belt lies on.
 */
export async function herSurfaces(rig, frame) {
  const { bodyMesh, bodyData } = await import('../../src/npc/outfit.ts');
  const body = bodyMesh(rig);
  const hair = (rig.userData ??= {}).hairPaint ??= ((paint) => (k) => paint(k) === 'hair')(bodyData(rig, body).paint);
  const { PRESSED, OFF_BELT, LAP_TOP, boneOf, hipsIn } = await import('../../src/npc/beltSurface.ts');
  const resting = (mesh) => (tri) => tri.some((k) => OFF_BELT.test(boneOf(mesh, k) ?? ''));
  const cloth = clothOn(rig);
  const firm = cloth.filter((m) => !PRESSED.lap.test(m.name));
  // What of her clothes hangs from over LAP_TOP (a coat's front, a placket) hangs over the lap belt, as her tie does: not there for it.
  const top = hipsIn(rig, frame)[1] + LAP_TOP;
  const y = new THREE.Vector3();
  const over = (m) => (tri) => {
    m.updateMatrixWorld(true);
    return resting(m)(tri) || tri.some((k) => frame.worldToLocal(m.getVertexPosition(k, y).applyMatrix4(m.matrixWorld)).y > top);
  };
  const skin = surface(body, frame, (tri) => tri.some(hair) || resting(body)(tri));
  return {
    solid: [skin, ...firm.map((m) => surface(m, frame, resting(m)))],
    lap: [skin, ...firm.map((m) => surface(m, frame, over(m)))],
    all: [surface(body, frame), ...cloth.map((m) => surface(m, frame))],
  };
}

const caster = new THREE.Raycaster();

/**
 * The webbing's points inside her: [{ at, depth }], depth the least distance out along the three looks. `surfs`: herSurfaces' { solid,
 * lap }, the lap belt's points looked at against `lap` (a laid belt draws its lap belt first), or one list for all of it.
 */
export function inside(belt, surfs) {
  const web = belt.getObjectByName('beltWorn');
  const pos = web.geometry.attributes.position;
  const lapRun = belt.userData.follow?.lap;
  const lapPoints = Array.isArray(surfs) || !lapRun ? 0 : ((lapRun.length - 1) * FIT.BELT_FIT.steps + 1) * 4; // four corners a point (belts.js ribbonGeometry)
  const p = new THREE.Vector3();
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const against = Array.isArray(surfs) ? surfs : i < lapPoints ? surfs.lap : surfs.solid;
    let depth = Infinity;
    for (const d of LOOKS) {
      caster.set(p, d);
      caster.far = 0.4;
      const hit = caster.intersectObjects(against, false)[0];
      if (!hit || hit.face.normal.dot(d) <= 0) {
        depth = 0;
        break;
      }
      depth = Math.min(depth, hit.distance);
    }
    if (depth > ON) out.push({ at: p.toArray().map((x) => Math.round(x * 1000) / 1000), depth });
  }
  return out;
}

/**
 * How far each laid point of a run stands off what is under it, back along the way it faces (and tipped either way along the run): the
 * nearest of its middle and its two edges, as the fit lays it by whichever of them meets her first. Infinity where nothing is within 20 cm.
 */
export function standOffs(run, surfs) {
  const w = FIT.BELT_FIT.width;
  const gaps = [];
  // The ends are the D-loop, the reel and the buckle, on the car: only the points laid over her.
  for (let i = 1; i < run.points.length - 1; i++) {
    const d = new THREE.Vector3(...run.faces[i]).normalize().negate();
    const along = new THREE.Vector3(...run.points[i + 1]).sub(new THREE.Vector3(...run.points[i - 1])).normalize();
    const across = new THREE.Vector3().crossVectors(along, d).normalize();
    let gap = Infinity;
    // Back along the way it faces, and tipped 45 degrees either way along the run: where it rests on an overhang (the lower curve of her
    // bust), straight back looks past it to her belly.
    const tipped = [d, d.clone().add(along).normalize(), d.clone().sub(along).normalize()];
    for (const e of [-w / 2, 0, w / 2]) {
      for (const look of tipped) {
        caster.set(new THREE.Vector3(...run.points[i]).addScaledVector(across, e), look);
        caster.far = 0.2;
        const hit = caster.intersectObjects(surfs, false)[0];
        if (hit) gap = Math.min(gap, hit.distance);
      }
    }
    gaps.push(gap);
  }
  return gaps;
}

// Where a run has to touch her, as ranges of its laid points (the guides doubled: FIT.denser): the sash on top of her shoulder and
// across her chest, the lap belt across her lap. In between, pulled taut, it may bridge a hollow, but never by more than FAR.
const TOUCH = { diagonal: { 'her shoulder': [2, 8], 'her chest': [9, 22] }, lap: { 'her lap': [0, 24] } };
export const FAR = 0.08; // metres any laid point may stand off her, bridging a hollow: under Jess's bust, the sash pulled taut to her hip

/**
 * Her at the wheel as `poseDriving` (companionDriving.js) has her once she has hold of it: leant forward 0.18 rad and each hand on its grip
 * of the wheel, the elbows out.
 */
export async function drivePose(rig, model) {
  const { solveTwoBone } = await import('../../src/npc/armIK.ts');
  const b = rig.bones;
  rig.rotateAboutRootAxis(b.Spine1, new THREE.Vector3(1, 0, 0), 0.18);
  rig.root.updateMatrixWorld(true);
  for (const [side, arm, fore, hand, grip] of [[1, 'LeftArm', 'LeftForeArm', 'LeftHand', 'gripLeft'], [-1, 'RightArm', 'RightForeArm', 'RightHand', 'gripRight']]) {
    const g = model.getObjectByName(grip);
    if (!g) continue;
    const target = g.localToWorld(new THREE.Vector3(0, 0.055, 0));
    const pole = model.localToWorld(model.worldToLocal(b[arm].getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(side * 0.35, -0.25, -0.1)));
    solveTwoBone(b[arm], b[fore], b[hand], target, pole, 1);
  }
  rig.root.updateMatrixWorld(true);
}

/**
 * Moves her on from where the belt was laid, the belt following her as the game moves it each frame: `seconds` of the sitting clip with
 * `pose` (the bench's, or one of her ways of sitting on top of it) eased in over the first half second. Calls `look()` at each of `at`.
 */
export async function moveOn(rig, model, belt, { seconds, pose = null, drive = false, at = [], look }) {
  const { SEAT_POSES, addPose } = await import('../../src/npc/poseMoves.ts');
  const { followBelt } = await import('../../src/npc/beltSurface.ts');
  let next = 0;
  for (let t = 0, i = 0; t < seconds; t += STEP, i++) {
    rig.pose = pose ? addPose(SEAT_POSES.bench, pose, Math.min(1, t / 0.5)) : SEAT_POSES.bench;
    rig.mixer.update(STEP);
    rig.applyProcedural(STEP);
    if (drive) await drivePose(rig, model);
    model.updateMatrixWorld(true);
    followBelt(belt);
    if (next < at.length && t >= at[next]) await look(at[next++]);
  }
  rig.pose = SEAT_POSES.bench;
}

/** Sits her in every seat of the cars in turn (or of `models`, each seat a belt's name and where she sits for it), lays her belt and measures it: what breaks, as strings. */
export async function measureBelts(rig, outfit, { models = null, seats = Object.keys(SEATS).map((s) => [s, s]) } = {}) {
  const { fitBeltTo, hipsIn, beltShape } = await import('../../src/npc/beltSurface.ts');
  const { fitWornBelt } = await import('../../src/vehicle/detail/beltFit.ts');
  const fails = [];
  for (const { id, model } of models ?? await cars()) {
    for (const [seat, anchor] of seats) {
      const belt = model.getObjectByName(`belt_${seat}`);
      const stand = await sit(rig, model, anchor);
      belt.userData.fittedTo = null;
      fitBeltTo(belt, rig, outfit);
      const surfs = await herSurfaces(rig, belt);
      const where = `${id} ${seat}`;
      // Places said from her hips, x towards the belt's outer side: the same place in every seat.
      const hips = hipsIn(rig, belt);
      const out = belt.userData.beltRun.out;
      const from = (p) => [out * (p[0] - hips[0]), p[1] - hips[1], p[2] - hips[2]].map((x) => Math.round(x * 1000) / 1000).join(', ');
      const deep = inside(belt, surfs);
      if (deep.length) {
        const worst = deep.reduce((a, b) => (b.depth > a.depth ? b : a));
        fails.push(`${where}: ${deep.length} points of the belt inside her, the deepest ${Math.round(worst.depth * 1000)} mm at (${from(worst.at)}) from her hips`);
      }
      const neck = belt.worldToLocal(rig.bones.Neck.getWorldPosition(new THREE.Vector3())).toArray();
      const runs = fitWornBelt(belt.userData.beltRun, hips, out, beltShape(rig, belt), undefined, neck);
      for (const [name, run] of Object.entries(runs)) {
        if (!run) continue;
        const gaps = standOffs(run, surfs.all);
        const belt = name === 'lap' ? 'lap belt' : 'sash';
        for (const [part, [from, to]] of Object.entries(TOUCH[name])) {
          const near = Math.min(...gaps.slice(from, to + 1));
          if (near > OVER) fails.push(`${where}: the ${belt} doesn't touch ${part}, ${Number.isFinite(near) ? Math.round(near * 1000) + ' mm' : 'clear'} off it at the nearest`);
        }
        // The sash's first four come from the D-loop behind her shoulder; the lap's first and last two from the reel and to the buckle, round her hips.
        const over = name === 'lap' ? gaps.slice(2, -2) : gaps.slice(4);
        const far = Math.max(...over);
        if (far > FAR) fails.push(`${where}: the ${belt} stands ${Number.isFinite(far) ? Math.round(far * 1000) + ' mm' : 'clear'} off her at (${from(run.points[gaps.lastIndexOf(far) + 1])}) from her hips`);
      }
      stand();
    }
  }
  return fails;
}

// The girls' worn belts as they sit on (#305): laid when the belt goes on, then the sitting clip sways her and her own ways of sitting a
// while in a bench seat (slouching, hands behind her head, on her knees) move her. The belt follows her bones, so it stays out of her.
// And at the wheel driving it, leant to it with her hands on it. In a polo and in a wax jacket, in the Finch's passenger and driver's seats.
// A file for each girl (tests/beltWornMoving.test.js, Amy, and tests/beltWornMovingJess.test.js), so each runs in a few seconds (#2022).

const OUTFITS_MOVING = ['polo', 'coat'];
// Metres her moving may press into the webbing: an arm swung out under the sash where it comes off her shoulder. The clothes test lets each
// pose push a garment 37 to 44 mm further in than as made (clothesThrough.js LIMITS.posed); a belt is held to far less.
const PRESSED_IN = 0.012;

/** The checks for one girl's belt as she sits on and moves, in each of OUTFITS_MOVING. */
export function beltMovingSuite(id) {
  describe(`${id}'s belt as she sits on`, () => {
    let girl;
    let base;
    let idles;
    beforeAll(async () => {
      await cars();
      const { OUTFITS } = await import('../../src/npc/outfit.ts');
      const { CHARACTERS } = await import('../../src/npc/characters.ts');
      const { SEATED_IDLES, seatedIdlesFor } = await import('../../src/npc/poseMoves.ts');
      [girl] = await buildAllGirls({ paint: true, only: id });
      const character = CHARACTERS.find((c) => c.id === id);
      base = OUTFITS[character.params.outfit];
      idles = seatedIdlesFor(character.seatedIdles ?? [], 'bench', true).map((name) => [name, SEATED_IDLES[name].hold]);
    }, 60000);

    for (const outfit of OUTFITS_MOVING) {
      it(`in ${outfit}, through the sitting clip, each of her ways of sitting and driving, in the Finch`, async () => {
        const { fitBeltTo } = await import('../../src/npc/beltSurface.ts');
        const [{ model }] = await cars();
        await dress(girl.rig, base, outfit);
        expect(idles.length).toBeGreaterThan(2);
        const fails = [];
        // Each of her ways of sitting in both front seats, and at the wheel driving it: leant to it with her hands on it (poseDriving).
        const cases = [
          ...['left', 'driver'].flatMap((seat) => [['the clip', null], ...idles].map(([name, pose]) => ({ seat, name, pose, drive: false }))),
          { seat: 'driver', name: 'driving', pose: null, drive: true },
        ];
        for (const { seat, name, pose, drive } of cases) {
          const stand = await sit(girl.rig, model, seat);
          const belt = model.getObjectByName(`belt_${seat}`);
          belt.userData.fittedTo = null;
          belt.userData.follow = null;
          if (drive) await moveOn(girl.rig, model, belt, { seconds: 1, drive }); // hold of the wheel before the belt goes on
          fitBeltTo(belt, girl.rig, {});
          await moveOn(girl.rig, model, belt, {
            seconds: 2.6,
            pose,
            drive,
            at: [1, 2.5],
            look: async (t) => {
              const deep = inside(belt, await herSurfaces(girl.rig, belt)).filter((d) => d.depth > PRESSED_IN);
              if (!deep.length) return;
              const worst = deep.reduce((a, b) => (b.depth > a.depth ? b : a));
              const { hipsIn } = await import('../../src/npc/beltSurface.ts');
              const h = hipsIn(girl.rig, belt);
              const out = belt.userData.beltRun.out;
              const where = [out * (worst.at[0] - h[0]), worst.at[1] - h[1], worst.at[2] - h[2]].map((x) => x.toFixed(3)).join(', ');
              fails.push(`${seat}, ${name} at ${t} s: ${deep.length} points inside her, ${Math.round(worst.depth * 1000)} mm at (${where}) from her hips`);
            },
          });
          stand();
        }
        expect(fails, fails.join('\n')).toEqual([]);
      }, 120000);
    }
  });
}

/** The checks for one girl in one group of the clothes test's outfits, a file each so each runs in a few seconds. */
export function beltSuite(girlId, group) {
  const names = GROUPS[group - 1];
  describe(`${girlId}'s worn belts lie over her in the cars`, () => {
    let girl;
    let base;
    beforeAll(async () => {
      const { OUTFITS } = await import('../../src/npc/outfit.ts');
      const { CHARACTERS } = await import('../../src/npc/characters.ts');
      await cars(); // first: the vehicles' builder stands in a canvas for `document` that the girls' painting then replaces
      [girl] = await buildAllGirls({ paint: true, only: girlId });
      base = OUTFITS[CHARACTERS.find((c) => c.id === girlId).params.outfit];
    }, 60000);

    for (const name of names) {
      it(`in ${name}, in every belted seat of the Finch and the Griffin`, async () => {
        await dress(girl.rig, base, name);
        const fails = await measureBelts(girl.rig, {});
        expect(fails, fails.join('\n')).toEqual([]);
      }, 60000);
    }
  });
}
