import * as THREE from 'three';
import { doorGroup, extrudeZY, rbox } from './carShell.ts';
import { numberPlate } from '../world/kits/numberPlates.ts';
import { add, fitText, label, tube } from './cabModel.ts';
import { VAUCLAIR_BODY, VAUCLAIR_DENTS, VAUCLAIR_DOOR, VAUCLAIR_LINES, VAUCLAIR_TRIM } from './vauclairBody.ts';
import { VAUCLAIR_SURFACE, vauclairPanels } from './vauclairPanels.ts';
import { buildWiper } from './detail/fittings.ts';
import { fluteLens } from './detail/lamps.ts';
import { bevelBox, mergeTrim, paddedSlab } from './detail/moulded.ts';
import { BAY, buildCarBay, buildCarBonnet } from './engineBay.ts';
import { partMark } from './partMarks.ts';
import { mergeStatic } from './quadGeometry.ts';
import { layOn, putPair, putPanel } from './skinFit.ts';
import { joined, mirrored, onSkin, panelGeometry, ribbon, sweep } from './skinPanels.ts';
import type { Panel } from './skinPanels.ts';
import { addRainGlassBetween, markWiper } from './wiperModel.ts';

// The outside of your Vauclair (#2319): the panels of vauclairPanels.ts and what is fitted to them. A long crisp three-door hatchback: a flat bonnet down to
// a grille of thin slats in the paint between wide lamps, a rear screen that wraps round into the sides in a black band, a short deck and lip under it, a
// ribbed panel between the tail lamps, deep grey bumpers and a rubbing strip along the doors. It has the knocks you have given it.

/** The model's own materials, made where it is built. */
export interface VauclairMats {
  paint: THREE.MeshStandardMaterial;
  lens: THREE.MeshStandardMaterial; tail: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; reverse: THREE.MeshStandardMaterial;
  black: THREE.Material; bumper: THREE.Material; under: THREE.Material; chrome: THREE.Material; steel: THREE.Material; rust: THREE.Material; glass: THREE.Material;
}

const c = VAUCLAIR_BODY;
const ON = VAUCLAIR_SURFACE;
const L = VAUCLAIR_LINES;
const T = VAUCLAIR_TRIM;
const lie = layOn(ON);
const zF = c.wheelbase / 2;
const [zr, yr] = c.roofRear;
const HINGE = [0, yr, zr] as const; // the hatch's
export const VAUCLAIR_INNER_WING = 0.542; // the inner wings' inside face, either side of the engine bay

/** How far out from the middle you can go inside the wing, a panel's thickness and a little clear of it, with the nose's rounding taken in. */
const inWing = (y: number, z: number): number => {
  let [a, b] = [0, 0.8];
  for (let i = 0; i < 12; i++) {
    const x = (a + b) / 2;
    if (ON.f(x, y, z) < -0.012) a = x;
    else b = x;
  }
  return a;
};

/** The bonnet's top line, for the engine bay under it: the lower of its middle and its edges at z, its front edge's rounding with it. */
export const vauclairBonnetAt = (z: number): number => Math.min(...[0, 0.5].map((x) => ON.onto([x, ON.top(x, z), Math.min(z, 1.84)], [0, 1, 0])[1]));

/** Whether a dent is on a door's panel (between its edges) rather than the wing or the quarter. */
export const onDoor = (d: { z: number }): boolean => d.z < VAUCLAIR_DOOR.hinge && d.z > VAUCLAIR_DOOR.rear;

/**
 * A dent: a disc of paint lying on the panel whose normals bow in as a pushed-in bowl's would, so the light catches it as a dent without cutting the
 * panel. Faces +x; `depth` 0 to 1 is how far the normals tip (and so how deep it reads). Pure geometry, exported for the test.
 */
export function dentGeometry(r: number, depth: number, rings = 6, segments = 20): THREE.BufferGeometry {
  const pos = [0, 0, 0];
  const nrm = [1, 0, 0];
  const idx = [];
  for (let i = 1; i <= rings; i++) {
    const t = i / rings;
    // The bowl's slope: steepest two thirds of the way out, flat at the bottom and at the lip.
    const tip = depth * 0.7 * Math.sin(Math.PI * Math.min(1, t * 1.15));
    for (let j = 0; j < segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const y = Math.cos(a) * r * t;
      const z = Math.sin(a) * r * t;
      pos.push(0, y, z);
      const n = new THREE.Vector3(1, -Math.cos(a) * tip, -Math.sin(a) * tip).normalize(); // tipped towards the middle, as a pushed-in bowl's sides face: lit as a hollow is (outwards it read as a bump)
      nrm.push(n.x, n.y, n.z);
    }
  }
  for (let j = 0; j < segments; j++) idx.push(0, 1 + j, 1 + ((j + 1) % segments));
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const a = 1 + (i - 1) * segments + j;
      const b = 1 + (i - 1) * segments + ((j + 1) % segments);
      idx.push(a, a + segments, b, b, a + segments, b + segments);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

/** That dent laid on the car's side at (z, y), 1 mm off it all over, on the left; `from` is the frame it goes in. */
function dentOn(d: (typeof VAUCLAIR_DENTS)[number]): Panel {
  const g = dentGeometry(d.r, d.depth);
  const [p, n] = [g.attributes.position, g.attributes.normal];
  const out: Panel = { position: [], normal: [], index: Array.from(g.index?.array ?? []) };
  const [way, y] = [new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];
  for (let i = 0; i < p.count; i++) {
    const at = ON.onto([ON.side(d.y + p.getY(i), d.z + p.getZ(i)), d.y + p.getY(i), d.z + p.getZ(i)]);
    const face = new THREE.Vector3(...ON.normal(at));
    const across = new THREE.Vector3().crossVectors(face, y).normalize(); // backwards along the side
    const upward = new THREE.Vector3().crossVectors(across, face);
    way.copy(face).multiplyScalar(n.getX(i)).addScaledVector(upward, n.getY(i)).addScaledVector(across, -n.getZ(i));
    out.position.push(at[0] + face.x * 0.001, at[1] + face.y * 0.001, at[2] + face.z * 0.001);
    out.normal.push(way.x, way.y, way.z);
  }
  return out;
}

/** A panel the other way about: seen from inside the car and not from outside. */
const turned = ({ position, normal, index }: Panel): Panel => ({ position, normal: normal.map((v) => -v), index: [...index].reverse() });

/** Adds the outside to `root`. `reg` is the number plates' text. */
export function addVauclairOutside(root: THREE.Group, mats: VauclairMats, { reg }: { reg: string }): void {
  const P = vauclairPanels();
  const M = mats;
  body();
  for (const s of [-1, 1]) door(s);
  glasshouse();
  hatch();
  nose();
  tail();

  /** Lays a thing on the tail at x, y, `off` from the skin, in the frame whose origin is `from`. */
  function onTail<O extends THREE.Object3D>(o: O, x: number, y: number, off: number, from: readonly number[] = [0, 0, 0]): O {
    lie(o, [x, y, ON.onto([Math.abs(x), y, ON.end(x, y, -1)], [0, 0, -1])[2]], off);
    o.position.y -= from[1];
    o.position.z -= from[2];
    return o;
  }

  // The sides and the roof, the strips along them, the sills, the arches' liners and the inner wings so you cannot see through them, the mudflaps, the
  // filler and the dents.
  function body() {
    putPair(root, P.wing, M.paint, 'wing');
    putPair(root, P.quarter, M.paint, 'quarter');
    putPair(root, P.cPillar, M.paint, 'cPillar');
    for (const piece of [P.jamb, P.rail]) putPair(root, piece, M.paint);
    for (const piece of [P.seal, P.bodyPost, P.wingStrip, P.quarterStrip, P.shutLines]) putPair(root, piece, M.black);
    putPanel(root, P.roof, M.paint, 'roof');
    putPair(root, P.pillarJoin, M.paint);
    for (const piece of [P.bonnetShut, P.hatchShut]) putPanel(root, piece, M.black);
    const flaps: THREE.BufferGeometry[] = [];
    // The sill's black underside, tucked in below the paint.
    const foot = onSkin(ON, 'side', L.sillFoot.map(([z, y]): [number, number] => [z, y]));
    putPair(root, ribbon(ON, foot, foot.map(([x, y, z]) => [x - 0.03, y - 0.03, z]), { rows: 1, depth: -0.002 }), M.under, 'sill');
    for (const s of [-1, 1]) {
      for (const [arch, end, zc] of [[L.archFront, L.bumperFrontSide, zF], [L.archRear, L.bumperRearSide, -zF]] as const) {
        const line = zc > 0 ? [...arch].reverse() : [...arch];
        const out = (k: number, last = k) => [...line, ...end.slice(1)].map(([z, y], i): [number, number] => { // the arch's edge, `k` bigger, and `last` down the bumper's end
          const by = i < line.length - 2 ? k : last;
          return [zc + (z - zc) * (1 + by), y + (y - 0.27) * by + 0.002];
        });
        const over = onSkin(ON, 'side', out(0.013)); // its edge a few millimetres behind the paint's, all round
        const liner = sweep(ON, over, [[0, -0.008], [0, zc < 0 ? -0.236 : -0.26], [0, -0.008]], { out: () => [1, 0, 0], caps: false }); // both its faces: the wheel's, and the one you'd see from the cabin
        putPanel(root, s > 0 ? liner : mirrored(liner), M.under);
        if (zc > 0) rbox(0.2, 0.09, 0.7, 0.01, M.under, s * 0.6, 0.68, zc, root); // the front arch's roof, down past the top of the inner wing
        else { // the back one's inner wall
          const wall = new THREE.Shape([...out(0.035, 0.016), [end[end.length - 1][0], 0.235], [line[0][0], 0.235]].map(([z, y]) => new THREE.Vector2(z, y + 0.004)));
          extrudeZY(wall, 0.02, s * 0.572, M.under, root);
          rbox(0.16, 0.075, 0.012, 0, M.under, s * 0.655, 0.2675, line[0][0] + 0.012, root); // the sill's end, down to its underside
        }
        flaps.push(bevelBox(0.17, 0.2, 0.014, 0.004).translate(s * 0.68, 0.237, zc - 0.345));
      }
      rbox(0.03, 0.4, 0.95, 0.01, M.under, s * 0.5575, 0.45, 1.3, root); // the inner wing, up to under the engine bay's own (engineBay.ts, #921)
    }
    add(mergeTrim(flaps), M.black, root, 'mudflap'); // one behind each wheel, ending well clear of the road (#612)
    rbox(0.44, 0.16, 0.24, 0.03, M.steel, -0.06, 0.36, BAY.vauclair.hingeZ + 0.38, root); // the diesel's sump and the gearbox's foot, across the car: the rest is drawn with the bonnet up (#921)
    putPanel(root, mirrored(P.filler), M.paint, 'fuelFlap'); // beside the glass on the right, in the paint
    putPanel(root, mirrored(P.fillerRing), M.black);
    for (const s of [-1, 1]) { // the orange repeater on each wing, ahead of the door
      const { z, y } = T.repeater;
      const at = [s * ON.side(y, z), y, z];
      lie(add(bevelBox(0.031, 0.046, 0.006, 0.002), M.black, root), at, 0.002);
      lie(add(bevelBox(0.024, 0.038, 0.012, 0.004), M.amber, root), at, 0.006);
    }
    // The aerial, at the front of the roof over the mirror, raked back.
    const at = ON.onto([0, ON.top(0, 0.13), 0.13], [0, 1, 0]);
    const aerial = new THREE.Group(); // its own group, so the size check leaves it out as the published heights do
    aerial.name = 'aerial';
    aerial.userData.keep = true;
    const base = add(bevelBox(0.02, 0.026, 0.05, 0.006), M.black, aerial);
    base.position.set(0, at[1] + 0.01, at[2]);
    base.rotation.x = -0.25;
    tube([0, at[1] + 0.02, at[2] - 0.01], [0, at[1] + 0.32, at[2] - 0.4], 0.0022, M.black, aerial, 5);
    root.add(aerial);
    for (const d of VAUCLAIR_DENTS.filter((x) => !onDoor(x))) putPanel(root, d.side > 0 ? dentOn(d) : mirrored(dentOn(d)), M.paint, 'dent');
  }

  // Each door: a group on its hinge, the skin's own panel with its window frame in one, the glass, the black over its back post, the strip along it, the flush
  // handle with the lock under it, and the mirror on the black corner of the window. Local z runs back from the hinge, so a door opens by turning about y.
  function door(s: number) {
    const D = VAUCLAIR_DOOR;
    const d = doorGroup(s, D, D.x);
    const hinge = [s * D.x, 0, D.hinge];
    const on = (piece: Panel, mat: THREE.Material, name?: string) => putPanel(d, s > 0 ? piece : mirrored(piece), mat, name, hinge);
    on(P.door, M.paint, 'doorPanel');
    on(P.doorEdge, M.paint);
    on(P.doorGlass, M.glass);
    for (const piece of [P.doorRubber, P.doorPost, P.doorStrip, P.sail]) on(piece, M.black);
    for (const dent of VAUCLAIR_DENTS.filter((x) => x.side === s && onDoor(x))) on(dentOn(dent), M.paint, 'dent'); // its dents, so they swing with it
    const fit = <O extends THREE.Object3D>(o: O, y: number, z: number, off: number) => {
      lie(o, [s * ON.side(y, z), y, z], off);
      o.position.x -= hinge[0];
      o.position.z -= hinge[2];
      return o;
    };
    const { z: hz, y: hy, lock } = T.handle;
    fit(add(paddedSlab(0.152, 0.064, 0.016, 0.006, false), M.paint, d), hy - 0.006, hz, 0.0012); // the pressing round it
    fit(add(bevelBox(0.13, 0.044, 0.004, 0.001), M.under, d), hy - 0.007, hz, 0.0076);
    fit(add(bevelBox(0.13, 0.027, 0.013, 0.004), M.black, d, 'doorHandle'), hy + 0.008, hz, 0.011);
    fit(add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.006, 16).rotateX(Math.PI / 2), M.black, d), lock[1], lock[0], 0.002);
    fit(add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 12).rotateX(Math.PI / 2), M.chrome, d), lock[1], lock[0], 0.006);
    // The mirror: a square black housing on a ribbed rubber stalk out of the corner, on the door (so it swings with it).
    const mirror = new THREE.Group();
    mirror.name = 'mirror';
    mirror.userData.keep = true;
    mirror.position.set(s * 0.872 - hinge[0], 0.985, 0.5 - hinge[2]);
    const shell = add(paddedSlab(0.186, 0.124, 0.022, 0.075), M.black, mirror);
    shell.position.z = -0.005;
    add(paddedSlab(0.17, 0.108, 0.03, 0.05), M.black, mirror).position.z = 0.05; // its rounded front
    add(paddedSlab(0.15, 0.09, 0.016, 0.003, false), M.glass, mirror, 'mirrorGlass').position.set(0, 0, -0.0422); // and its glass, facing back
    const bellows = Array.from({ length: 11 }, (_, i) => new THREE.Vector2(i === 0 || i === 10 ? 0.001 : 0.031 - (i / 10) * 0.004 + (i % 2 ? 0.005 : -0.002), (i / 10) * 0.1));
    const arm = add(new THREE.LatheGeometry(bellows, 12).rotateZ(-Math.PI / 2 * s), M.black, mirror);
    arm.position.set(-s * 0.166, -0.032, 0.02);
    arm.rotation.z = s * 0.14;
    mergeStatic(d);
    d.add(mirror);
    root.add(d);
  }

  // The windscreen in its black, the wipers, the rain on the glass, and the side windows behind the doors.
  function glasshouse() {
    putPanel(root, P.screenGlass, M.glass);
    putPanel(root, P.screenRubber, M.black);
    putPanel(root, P.scuttle, M.black);
    putPanel(root, P.cowl, M.black);
    putPair(root, P.quarterGlass, M.glass, 'quarterGlass');
    putPair(root, P.quarterRubber, M.black);
    for (const s of [-1, 1]) { // the catch each of them is hung out by
      const at = [s * ON.side(1.04, -1.12), 1.04, -1.158];
      lie(add(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12).rotateX(Math.PI / 2), M.black, root), at, 0);
    }
    // The wipers, their spindles at the foot of the screen, each lying on the glass where it sweeps.
    for (const [x, z, turn, sweeps] of [[-0.52, 0.888, 0.05, 1.43], [-0.02, 0.998, 0.03, 1.85]]) {
      const wiper = buildWiper({ len: 0.545, mats: { arm: M.black } });
      const n = ON.normal(ON.onto([0.2, 1.12, 0.6]));
      const at = ON.onto([Math.abs(x), ON.top(Math.abs(x), z), z], [0, 1, 0]);
      wiper.position.set(x, at[1], at[2]).addScaledVector(new THREE.Vector3(...n), 0.004);
      wiper.rotation.order = 'YXZ';
      wiper.rotation.set(-Math.asin(n[1]), (x < -0.2 ? -1 : 0.2) * 0.12, turn);
      root.add(markWiper(wiper, sweeps)); // sweeping up from the foot of the screen (#103): the driver's to along the pillar beside it, the other past upright
    }
    // Where the rain lands: one flat pane, laid through the bow of the glass.
    const at = (y: number) => ON.onto([0.27, y, 0.8], [0, 0, 1]);
    const [foot, top] = [at(0.965), at(1.32)];
    addRainGlassBetween(root, { foot: [foot[2], foot[1]], top: [top[2], top[1]], halfFoot: 0.62, halfTop: 0.5 });
  }

  // The hatch: a group hinged along the roof's rear edge (the origin is the hinge): the glass in its black band, the bustle's deck with the lip you lift it by,
  // the tail down to the lamps with the badges, and the rear wiper; two gas struts join it to the body. The lamps and the panel between them stay on the
  // body, as the early car's do.
  function hatch() {
    const H = new THREE.Group();
    H.name = 'hatch';
    H.userData.keep = true;
    H.position.set(...HINGE);
    H.userData.mudRest = [...HINGE];
    const on = (piece: Panel, mat: THREE.Material, name?: string) => putPanel(H, piece, mat, name, HINGE);
    on(P.hatch, M.paint);
    on(P.lip, M.paint, 'hatchHandle');
    on(turned(P.hatchInner), M.black); // its trim inside, under the glass
    on(P.hatchJoin, M.black);
    on(P.hatchGlass, M.glass);
    for (const piece of [P.hatchBand, P.hatchRubber]) on(piece, M.black);
    on(turned({ ...P.hatchBand, position: P.hatchBand.position.map((v, i) => v - P.hatchBand.normal[i] * 0.004) }), M.black); // and its inside, round the glass
    for (const s of [-1, 1]) { // the two hinges, over the top of the glass
      const at = ON.onto([T.hinge, ON.top(T.hinge, -1.142), -1.142], [0, 1, 0]);
      const h = add(bevelBox(0.052, 0.012, 0.06, 0.004), M.black, H);
      lie(h, [s * at[0], at[1], at[2]], 0.007);
      h.rotation.x += Math.PI / 2;
      h.position.y -= yr;
      h.position.z -= zr;
    }
    const badge = (text: string, w: number, h: number, x: number, y: number) => {
      const name = label(w, h, 1200, (g, Wd, Hd) => {
        g.fillStyle = '#17181a';
        fitText(g, text, Wd / 2 + Hd * 0.06, Hd / 2 + Hd * 0.1, Hd * 0.86, Wd * 0.97);
        g.fillStyle = '#d9dadb';
        fitText(g, text, Wd / 2, Hd / 2 + Hd * 0.04, Hd * 0.8, Wd * 0.95);
      }, H);
      name.name = `badge_${text}`;
      onTail(name, x, y, 0.0015, HINGE);
    };
    badge('VAUCLAIR', 0.19, 0.03, 0.5, 0.838); // the maker's name on the left and the model's on the right, seen from behind
    badge('39D', 0.085, 0.032, -0.52, 0.838);
    // The rear wiper, its spindle at the foot of the glass.
    const at = ON.onto([0.03, ON.top(0.03, -1.872), -1.872], [0, 1, 0]);
    const n = ON.normal(at);
    const rw = buildWiper({ len: 0.42, mats: { arm: M.black } });
    rw.rotation.order = 'YXZ';
    rw.rotation.set(-Math.asin(n[1]), Math.PI, 0.1);
    rw.position.set(at[0], at[1] - yr + n[1] * 0.005, at[2] - zr + n[2] * 0.005);
    H.add(rw);
    rbox(0.09, 0.05, 0.03, 0.008, M.black, 0, 0.83 - yr, ON.end(0, 0.83, -1) + 0.035 - zr, H); // its catch, in the middle of its inner foot
    root.add(H);
    for (const s of [-1, 1]) { // the struts: a body end low beside the boot, aimed at a hatch end beside its glass (stretched and turned by poseVauclairHatch)
      const strut = new THREE.Group();
      strut.name = s > 0 ? 'hatchStrutLeft' : 'hatchStrutRight';
      strut.userData.keep = true;
      strut.position.set(s * 0.57, 0.955, -1.5);
      const end = ON.onto([0.575, 1.225, -1.25], [0, 0, -1]);
      strut.userData.hatchEnd = [s * 0.529, end[1] - yr, end[2] + 0.027 - zr];
      rbox(0.066, 0.026, 0.02, 0.005, M.black, s * 0.561, end[1] - yr, end[2] + 0.044 - zr, H).rotation.y = -s * 0.52; // the arm it is pinned to, slanted out to the frame of the glass, and the bracket on the body
      rbox(0.09, 0.03, 0.03, 0.006, M.black, s * 0.622, 0.955, -1.5, root);
      add(new THREE.CylinderGeometry(0.0042, 0.0042, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), M.chrome, strut);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.56, 12).rotateX(Math.PI / 2).translate(0, 0, 0.28), M.steel, strut); // the cylinder, the rod running out of it
      root.add(strut);
    }
    mergeStatic(H);
  }

  // The nose: the bonnet, the grille in the paint with its dark slots and the maker's badge over the slats, the lamps with the indicators round the corners, the
  // panel under them and the bumper.
  function nose() {
    // The bonnet lifts from a hinge a hand's width ahead of the screen (engineBay.ts, #921): the scuttle behind it stays put.
    buildCarBonnet(root, 'vauclair', {
      skin: (on) => { putPanel(on, P.bonnet, M.paint, 'bonnetSkin'); },
      upperAt: vauclairBonnetAt, t: 0.035, paint: M.paint, rail: VAUCLAIR_INNER_WING - 0.03, nose: 1.86, slam: { y: 0.7, z: 1.8 }, spine: true,
    });
    buildCarBay(root, 'vauclair', {
      upperAt: vauclairBonnetAt, t: 0.035, paint: M.paint, grime: 0.45, inner: VAUCLAIR_INNER_WING, wing: 0.66, slam: 1.79, strut: zF, slamPanel: true, wingAt: inWing,
    });
    for (const piece of [P.grille, P.slats, P.apron, P.frontFold]) putPanel(root, piece, M.paint);
    putPanel(root, P.grilleBack, M.under);
    for (const piece of [P.headlamp, mirrored(P.headlamp)]) add(fluteLens(panelGeometry(piece), M.lens), M.lens, root);
    for (const piece of [P.indicator, mirrored(P.indicator)]) add(fluteLens(panelGeometry(piece), M.amber, 'tail'), M.amber, root);
    putPair(root, P.lampRim, M.black);
    putPanel(root, joined(P.frontBumper, P.frontCheek, mirrored(P.frontBumper), mirrored(P.frontCheek)), M.bumper, 'bumperFront');
    // The black behind the joins and the ribs along the bumpers: nothing you could tell from across the farm, so meshes of their own that the far detail leaves out.
    putPanel(root, joined(P.hatchBack, ...[P.bumperShut, P.lampShut].flatMap((piece) => [piece, mirrored(piece)])), M.under, 'joinBacking').userData.farOff = true;
    putPanel(root, joined(P.ridges, mirrored(P.ridges)), M.bumper, 'bumperRibs').userData.farOff = true;
    // The badge: a black square over the slats with the maker's shield on it.
    const mid = T.slots.y[1];
    const z = ON.end(0, mid, 1);
    const lean = Math.atan2(ON.end(0, mid - 0.04, 1) - ON.end(0, mid + 0.04, 1), 0.08);
    const plaque = add(bevelBox(0.078, 0.098, 0.012, 0.003), M.black, root);
    plaque.position.set(0, mid, z + 0.002);
    plaque.rotation.x = -lean;
    const shield = label(0.062, 0.08, 1000, (g, Wd, Hd) => {
      g.strokeStyle = '#cfd2d4';
      g.lineWidth = Wd * 0.06;
      g.beginPath();
      g.moveTo(Wd * 0.1, Hd * 0.06);
      g.lineTo(Wd * 0.9, Hd * 0.06);
      g.lineTo(Wd * 0.9, Hd * 0.6);
      g.quadraticCurveTo(Wd * 0.9, Hd * 0.9, Wd / 2, Hd * 0.96);
      g.quadraticCurveTo(Wd * 0.1, Hd * 0.9, Wd * 0.1, Hd * 0.6);
      g.closePath();
      g.stroke();
      g.fillStyle = '#cfd2d4';
      fitText(g, 'V', Wd / 2, Hd * 0.48, Hd * 0.56, Wd * 0.66);
    }, root);
    shield.name = 'badge_grille';
    shield.position.set(0, mid + 0.0095 * Math.sin(lean), z + 0.002 + 0.0073);
    shield.rotation.x = -lean;
    for (const s of [-1, 1]) lie(rbox(0.026, 0.012, 0.02, 0.003, M.black, 0, 0, 0, root), ON.onto([s * 0.176, 0.93, 0.985]), 0.004); // the washers' jets
    // The slots under the plate that the radiator breathes through.
    const slots: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      for (const y of [0.41, 0.394, 0.378]) {
        const slot = new THREE.PlaneGeometry(0.17, 0.007, 4, 1);
        const p = slot.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = s * 0.375 + p.getX(i);
          p.setXYZ(i, x, y + p.getY(i), ON.end(Math.abs(x), y + p.getY(i), 1) + 0.0066);
        }
        slot.computeVertexNormals();
        slots.push(slot);
      }
    }
    add(mergeTrim(slots), M.under, root);
    // The plate, bent to the bumper as it is screwed on.
    const reach = (x: number): number => Math.max(...[0.3845, 0.44, 0.4955].map((y) => ON.end(Math.abs(x), y, 1))); // the furthest out the bumper is behind it there
    const front = numberPlate(reg, { end: 'front', bend: (x) => reach(x) + 0.0105 });
    front.position.y = 0.44;
    root.add(front);
  }

  // The tail: the lamps in their three bands, the ribbed panel between them with the boot's lock in it, the panel under them, the bumper with the plate let in
  // to it, and the exhaust.
  function tail() {
    for (const piece of [P.tailRed, mirrored(P.tailRed)]) add(fluteLens(panelGeometry(piece), M.tail, 'tail'), M.tail, root); // its prisms, which set it apart from red paint
    for (const [piece, mat] of [[P.tailAmber, M.amber], [P.tailClear, M.reverse]] as const) for (const g of [piece, mirrored(piece)]) add(fluteLens(panelGeometry(g), mat, 'tail'), mat, root);
    putPair(root, P.tailRim, M.black, 'tailLampBody');
    // and the back of each, which you see from inside
    const { position, normal, index } = P.tailRim;
    putPair(root, turned({ position: position.map((v, i) => v - normal[i] * 0.014), normal, index }), M.under);
    putPanel(root, turned({ position: P.tailPanel.position.map((v, i) => v - P.tailPanel.normal[i] * 0.01), normal: P.tailPanel.normal, index: P.tailPanel.index }), M.under);
    putPanel(root, P.tailPanel, M.under);
    for (const piece of [P.tailRibs, P.valance, P.rearFold]) putPanel(root, piece, M.paint);
    onTail(add(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 20).rotateX(Math.PI / 2), M.paint, root), -0.297, 0.724, 0.004); // the lock, in a ring in the paint
    onTail(add(new THREE.CylinderGeometry(0.0145, 0.0145, 0.004, 16).rotateX(Math.PI / 2), M.black, root), -0.297, 0.724, 0.0105);
    putPanel(root, joined(P.rearBumper, P.rearCheek, mirrored(P.rearBumper), mirrored(P.rearCheek)), M.bumper, 'bumperRear');
    putPanel(root, P.recess, M.bumper);
    onTail(rbox(0.6, 0.02, 0.05, 0.002, M.under, 0, 0, 0, root), 0, 0.378, -0.045); // a black shelf in behind the hollow's foot, or the ground shows along it
    root.add(onTail(numberPlate(reg, { end: 'rear' }), 0, 0.452, -0.009));
    const end = c.tail + 0.03;
    tube([-0.35, 0.2, -0.6], [-0.42, 0.2, end], 0.022, M.rust, root, 14); // the exhaust, a plain pipe back from the engine and out on the right
    tube([-0.12, 0.2, 0.95], [-0.35, 0.2, -0.6], 0.02, M.rust, root, 10);
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.003, 14).rotateX(Math.PI / 2), M.under, root).position.set(-0.42, 0.2, end - 0.0008); // and its black mouth
    add(new THREE.CylinderGeometry(0.052, 0.052, 0.42, 18).rotateZ(Math.PI / 2).scale(1, 0.85, 1.2), M.rust, root).position.set(-0.22, 0.225, -1.76); // its box, across under the boot
    // The exhaust jobs by hand (#1463): the joint where it comes out from under the floor, and the back box's place along it.
    partMark(root, 'exhaustJoint', -0.35, 0.2, -0.6);
    partMark(root, 'silencer', -0.39, 0.2, (-0.6 + end) / 2);
  }
}
