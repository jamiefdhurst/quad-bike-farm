import * as THREE from 'three';
import { doorGroup, rbox } from './carShell.ts';
import { numberPlate } from '../world/kits/numberPlates.ts';
import { add, fitText, label, tube } from './cabModel.ts';
import { GRIFFIN_BODY, GRIFFIN_DOOR, GRIFFIN_LINES } from './griffinBody.ts';
import { GRIFFIN_SURFACE, griffinPanels } from './griffinPanels.ts';
import { decalMesh } from './detail/decals.ts';
import { buildWiper } from './detail/fittings.ts';
import { fluteLens } from './detail/lamps.ts';
import { bevelBox, mergeTrim, paddedSlab, skinRings, capRing, type Vec3 } from './detail/moulded.ts';
import { BAY, buildCarBay, buildCarBonnet } from './engineBay.ts';
import { partMark } from './partMarks.ts';
import { mergeStatic } from './quadGeometry.ts';
import { layOn, putPair, putPanel } from './skinFit.ts';
import { joined, mirrored, onSkin, panelGeometry, ribbon, sweep } from './skinPanels.ts';
import type { Panel } from './skinPanels.ts';
import { addRainGlassBetween, markWiper } from './wiperModel.ts';

// The outside of the Griffin (#2318): the panels of griffinPanels.ts and what is fitted to them. A small round three-door hatchback: oval lamps let in to the
// nose either side of a slot of a grille, grey plastic bumpers running on into the trim round its wheels, black round the screen, and tall lamps up the
// tail beside the hatch. On Jess's own (`own`) the roof and the bonnet have faded, one wing is in primer, and her spoiler, sticker and exhaust are on it.

/** The model's own materials, made where it is built. */
export interface GriffinMats {
  paint: THREE.MeshStandardMaterial;
  /** The roof and the bonnet's, and the left wing's. */
  faded: THREE.MeshStandardMaterial; wing: THREE.Material;
  lens: THREE.MeshStandardMaterial; tail: THREE.MeshStandardMaterial; smoked: THREE.Material; amber: THREE.Material; reverse: THREE.Material;
  black: THREE.Material; plastic: THREE.Material; under: THREE.Material; chrome: THREE.MeshStandardMaterial; steel: THREE.Material; rust: THREE.Material; glass: THREE.Material;
}

const c = GRIFFIN_BODY;
const ON = GRIFFIN_SURFACE;
const L = GRIFFIN_LINES;
const lie = layOn(ON);
const zF = c.wheelbase / 2;
const [zr, yr] = c.roofRear;
const HINGE = [0, yr, zr] as const; // the hatch's
export const GRIFFIN_INNER_WING = 0.552; // the inner wings' inside face, either side of the engine bay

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
export const griffinBonnetAt = (z: number): number => Math.min(...[0, 0.5].map((x) => ON.onto([x, ON.top(x, z), Math.min(z, 1.78)], [0, 1, 0])[1]));

/** A rounded lump, `w` by `h` by `d`, squarer the smaller `e` is, cut off flat behind at `cut` (a share of half its depth). */
function moulded(w: number, h: number, d: number, e: number, cut: number, fine = true): THREE.BufferGeometry {
  const g = fine ? new THREE.SphereGeometry(1, 20, 14) : new THREE.SphereGeometry(1, 12, 8);
  const p = g.attributes.position;
  const on = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, (on(p.getX(i)) * w) / 2, (on(p.getY(i)) * h) / 2, (Math.max(-cut, on(p.getZ(i))) * d) / 2);
  g.computeVertexNormals();
  return g;
}

/** A panel the other way about: seen from inside the car and not from outside. */
const turned = ({ position, normal, index }: Panel): Panel => ({ position, normal: normal.map((v) => -v), index: [...index].reverse() });

/** Adds the outside to `root`. `reg` is the number plates' text; a `passing` one, which nobody gets in, leaves out what is inside it. */
export function addGriffinOutside(root: THREE.Group, mats: GriffinMats, { reg, own, passing = false }: { reg: string; own: boolean; passing?: boolean }): void {
  const P = griffinPanels();
  const M = mats;
  body();
  for (const s of [-1, 1]) door(s);
  glasshouse();
  hatch();
  nose();
  tail();

  /** Lays a thing on the hatch, in its own frame: at x, y on the tail, `off` from the skin. */
  function onHatch<O extends THREE.Object3D>(o: O, x: number, y: number, off: number): O {
    lie(o, [x, y, ON.onto([Math.abs(x), y, ON.end(x, y, -1)], [0, 0, -1])[2]], off);
    o.position.y -= yr;
    o.position.z -= zr;
    return o;
  }

  // The sides and the roof, the black trim round the wheels and down the roof, the sills, the arches' liners and the inner wings so you cannot see
  // through them, the mudflaps and the filler.
  function body() {
    putPanel(root, P.wing, M.wing, own ? 'primerWing' : 'wing');
    putPanel(root, mirrored(P.wing), M.paint, 'wing');
    putPair(root, P.quarter, M.paint, 'quarter');
    putPair(root, P.cPillar, M.paint, 'cPillar');
    putPair(root, P.jamb, M.paint);
    putPair(root, P.seal, M.black);
    putPanel(root, P.roof, M.faded, 'roof');
    putPanel(root, joined(...[P.archFront, P.archRear].flatMap((p) => [p, mirrored(p)])), M.plastic, 'archTrim');
    putPair(root, P.quarterStrip, M.plastic);
    for (const piece of [P.shutLines, P.gutter]) putPair(root, piece, M.black);
    for (const piece of [P.bonnetShut, P.hatchShut]) putPanel(root, piece, M.black);
    const flaps: THREE.BufferGeometry[] = [];
    // The sill's black underside, tucked in below the paint.
    const foot = onSkin(ON, 'side', L.sillFoot.map(([z, y]): [number, number] => [z, y]));
    putPair(root, ribbon(ON, foot, foot.map(([x, y, z]) => [x - 0.03, y - 0.03, z]), { rows: 1, depth: -0.002 }), M.under, 'sill');
    for (const s of [-1, 1]) {
      for (const [arch, zc] of [[L.archFrontIn, zF], [L.archRearIn, -zF]] as const) {
        const over = onSkin(ON, 'side', [...arch, ...(zc > 0 ? L.bumperFrontSide : L.bumperRearSide).slice(1)].map(([z, y]): [number, number] => [zc + (z - zc) * 1.004, y + 0.002]));
        const liner = sweep(ON, over, [[0, -0.02], [0, zc < 0 ? -0.2 : -0.26], [0, -0.02]], { out: () => [1, 0, 0], caps: false }); // both its faces: the wheel's, and the one you'd see from the cabin
        putPanel(root, s > 0 ? liner : mirrored(liner), M.under);
        if (zc > 0) rbox(0.2, 0.04, 0.7, 0.01, M.under, s * 0.6, 0.66, zc, root); // the front arch's roof
        flaps.push(bevelBox(0.15, zc < 0 ? 0.24 : 0.2, 0.014, 0.004).translate(s * 0.668, zc < 0 ? 0.26 : 0.24, zc - 0.33));
      }
      rbox(0.03, 0.4, 0.85, 0.01, M.under, s * 0.568, 0.45, 1.205, root); // the inner wing, up to under the engine bay's own (engineBay.ts, #921)
      add(new THREE.CylinderGeometry(0.381, 0.381, 0.02, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), M.under, root).position.set(s * 0.562, 0.25, -zF); // the back arch's inner wall, no higher than the arch in the cabin
      rbox(0.13, 0.17, 0.008, 0.002, M.under, s * 0.608, 0.345, -zF - 0.33, root); // and behind it, so the boot's carpet doesn't show under the bumper
    }
    add(mergeTrim(flaps), M.black, root, 'mudflap'); // one behind each wheel, ending well clear of the road (#612)
    rbox(0.4, 0.16, 0.2, 0.03, M.steel, -0.06, 0.36, BAY.griffin.hingeZ + 0.36, root); // the engine's sump and the gearbox's foot, across the car: the rest is drawn with the bonnet up (#921)
    putPanel(root, mirrored(P.filler), M.paint, 'fuelFlap'); // on the right quarter, a round flap in the paint
    putPanel(root, mirrored(P.fillerRing), M.black);
    // The orange repeater on each wing, ahead of the door.
    for (const s of [-1, 1]) lie(add(new THREE.SphereGeometry(1, 14, 8).scale(0.029, 0.017, 0.011), M.amber, root), [s * ON.side(0.602, 0.866), 0.602, 0.866], 0.001);
    // The aerial, off the back of the roof.
    const at = ON.onto([0, ON.top(0, -0.97), -0.97], [0, 1, 0]);
    const aerial = new THREE.Group(); // its own group, so the size check leaves it out as the published heights do
    aerial.name = 'aerial';
    add(new THREE.CylinderGeometry(0.009, 0.015, 0.026, 10), M.black, aerial).position.set(0, at[1] + 0.012, at[2]);
    tube([0, at[1] + 0.02, at[2]], [0, at[1] + 0.36, at[2] - 0.17], 0.0022, M.black, aerial, 5);
    aerial.userData.keep = true;
    root.add(aerial);
  }

  // Each door: a group on its hinge, the skin's own panel with its window frame in one, the glass, the strip along it, the handle in its recess and the mirror
  // on the black corner of the window. Local z runs back from the hinge, so a door opens by turning about y.
  function door(s: number) {
    const D = GRIFFIN_DOOR;
    const d = doorGroup(s, D, D.x);
    const hinge = [s * D.x, 0, D.hinge];
    const on = (piece: Panel, mat: THREE.Material, name?: string) => putPanel(d, s > 0 ? piece : mirrored(piece), mat, name, hinge);
    on(P.door, M.paint, 'doorPanel');
    on(P.doorEdge, M.paint);
    on(P.doorGlass, M.glass);
    on(P.doorRubber, M.black);
    on(P.doorStrip, M.plastic);
    on(P.sail, M.plastic);
    const fit = <O extends THREE.Object3D>(o: O, y: number, z: number, off: number) => {
      lie(o, [s * ON.side(y, z), y, z], off);
      o.position.x -= hinge[0];
      o.position.z -= hinge[2];
      return o;
    };
    // The handle: a black cup let in to the door, the pull across the top of it and the lock at its back end.
    fit(add(paddedSlab(0.162, 0.082, 0.02, 0.008), M.plastic, d), 0.772, -0.265, 0.002);
    fit(add(bevelBox(0.132, 0.054, 0.003, 0.001), M.black, d), 0.77, -0.262, 0.0062);
    fit(add(bevelBox(0.128, 0.026, 0.012, 0.004), M.plastic, d, 'doorHandle'), 0.785, -0.258, 0.011);
    fit(add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 12).rotateX(Math.PI / 2), M.chrome, d), 0.757, -0.323, 0.0085);
    // The mirror: a big rounded black housing standing out from the corner on a thick arm, on the door (so it swings with it).
    const mirror = new THREE.Group();
    mirror.name = 'mirror';
    mirror.userData.keep = true;
    mirror.position.set(s * 0.81 - hinge[0], 0.955, 0.545 - hinge[2]);
    add(moulded(0.2, 0.128, 0.17, 0.62, 0.72), M.plastic, mirror);
    add(paddedSlab(0.166, 0.096, 0.03, 0.004), M.glass, mirror, 'mirrorGlass').position.set(0, 0, -0.0625); // and its glass, facing back
    const arm = add(moulded(0.13, 0.07, 0.12, 0.7, 1, false), M.plastic, mirror);
    arm.position.set(-s * 0.092, -0.03, 0.04);
    arm.rotation.set(0, s * 0.35, s * 0.2);
    mergeStatic(d);
    d.add(mirror);
    root.add(d);
  }

  // The windscreen in its black, the wipers, the rain on the glass, and the side windows behind the doors.
  function glasshouse() {
    putPanel(root, P.screenGlass, M.glass);
    putPanel(root, P.screenRubber, M.black);
    putPanel(root, P.scuttle, M.plastic, 'scuttle');
    putPanel(root, P.cowl, M.black);
    putPair(root, P.corner, M.black);
    putPair(root, P.quarterGlass, M.glass, 'quarterGlass');
    for (const piece of [P.quarterRubber, P.quarterFrit]) putPair(root, piece, M.black);
    // The slots in the scuttle that the heater breathes through.
    const slots = [-0.42, -0.3, -0.18, 0.18, 0.3, 0.42].flatMap((x0) => [0, 1, 2, 3, 4].map((i) => {
      const x = x0 + (i - 2) * 0.017;
      const slot = new THREE.Object3D();
      const z = 0.965 - x * x * 0.55;
      lie(slot, ON.onto([x, ON.top(x, z), z], [0, 1, 0]), -0.0028);
      slot.updateMatrix();
      return new THREE.PlaneGeometry(0.008, 0.05).applyMatrix4(slot.matrix);
    }));
    add(mergeTrim(slots), M.under, root);
    // The wipers, their spindles in the scuttle, each lying on the glass where it sweeps.
    for (const [x, z, turn, sweeps] of [[-0.55, 0.872, 0.05, 1.34], [0.0, 0.93, 0.02, 1.85]]) {
      const wiper = buildWiper({ len: 0.52, mats: { arm: M.black } });
      const n = ON.normal(ON.onto([0.2, 1.12, 0.52]));
      const at = ON.onto([Math.abs(x), ON.top(Math.abs(x), z), z], [0, 1, 0]);
      wiper.position.set(x, at[1], at[2]).addScaledVector(new THREE.Vector3(...n), 0.004);
      wiper.rotation.order = 'YXZ';
      wiper.rotation.set(-Math.asin(n[1]), (x < -0.2 ? -1 : 0.2) * 0.12, turn);
      root.add(markWiper(wiper, sweeps)); // sweeping up from the foot of the screen (#103): the driver's to along the pillar beside it, the other past upright
    }
    // Where the rain lands: one flat pane, laid through the bow of the glass.
    const at = (y: number) => ON.onto([0.27, y, 0.8], [0, 0, 1]);
    const [foot, top] = [at(0.965), at(1.315)];
    addRainGlassBetween(root, { foot: [foot[2], foot[1]], top: [top[2], top[1]], halfFoot: 0.6, halfTop: 0.48 });
  }

  // The hatch: a group hinged along the roof's rear edge (the origin is the hinge): the skin's panel pressed in round the plate, its glass, the black lock with the
  // maker's badge, the rear wiper, and on hers the spoiler and the sticker; two gas struts join it to the body. The lamps stay on the body, as the real one's do.
  function hatch() {
    const H = new THREE.Group();
    H.name = 'hatch';
    H.userData.keep = true;
    H.position.set(...HINGE);
    H.userData.mudRest = [...HINGE];
    const on = (piece: Panel, mat: THREE.Material) => putPanel(H, piece, mat, undefined, HINGE);
    for (const piece of [P.hatch, P.recess]) on(piece, M.paint);
    on(turned(P.hatchInner), M.black); // its trim inside, under the glass
    on(P.hatchGlass, M.glass);
    for (const piece of [P.hatchRubber, P.hatchFrit]) on(piece, M.black);
    const half = new THREE.SplineCurve(([[0, 0.055], [0.022, 0.051], [0.037, 0.036], [0.044, 0.008], [0.048, -0.04], [0.042, -0.052], [0, -0.055]] as const).map(([x, y]) => new THREE.Vector2(x, y))).getPoints(24);
    const pod = new THREE.Shape([...half, ...half.slice(1, -1).reverse().map((q) => new THREE.Vector2(-q.x, q.y))]);
    const lock = new THREE.ExtrudeGeometry(pod, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
    const lp = lock.attributes.position;
    const under = (x: number, y: number) => ON.onto([Math.abs(x), y, ON.end(x, y, -1)], [0, 0, -1]);
    // Its face is flat, from close to the hatch under the glass to clear of the ledge over the plate, and its back is let in to the paint all the way down.
    const [high, low] = [0.934, 0.832];
    const [hz, fz] = [under(0, high)[2] - 0.013, under(0, low)[2] - 0.014];
    const face = (y: number) => hz + ((fz - hz) * (high - y)) / (high - low);
    const lean = Math.atan2(hz - fz, high - low);
    for (let i = 0; i < lp.count; i++) {
      const y = (high + low) / 2 + (lp.getY(i) / 0.114) * (high - low);
      const back = lp.getZ(i) < 0.006;
      const out = back ? 0 : lp.getZ(i) - 0.016;
      lp.setXYZ(i, -lp.getX(i), y + out * Math.sin(lean) - 0.88, (back ? under(lp.getX(i), y)[2] + 0.006 : face(y) - out * Math.cos(lean)) - hz);
    }
    lock.computeVertexNormals();
    add(lock, M.plastic, H, 'hatchHandle').position.set(0, 0.88 - yr, hz - zr);
    /** Stands a flat thing on that face, at y. */
    const onFace = <O extends THREE.Object3D>(o: O, y: number, out: number): O => {
      o.position.set(0, y + out * Math.sin(lean) - yr, face(y) - out * Math.cos(lean) - zr);
      o.rotation.set(-lean, Math.PI, 0, 'YXZ');
      return o;
    };
    onFace(add(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 14).rotateX(Math.PI / 2), M.chrome, H), 0.862, 0.0015);
    H.add(onFace(decalMesh('badge', { maker: 'ashby' }, { width: 0.062 }), 0.91, 0.0012));
    // The rear wiper, its spindle under the glass.
    const rw = buildWiper({ len: 0.42, mats: { arm: M.black } });
    onHatch(rw, 0.1, 0.925, 0.004);
    rw.rotation.z = 0.13;
    H.add(rw);
    if (!passing) rbox(0.09, 0.05, 0.03, 0.008, M.black, 0, 0.67 - yr, -1.685 - zr, H); // its catch, in the middle of its inner foot
    H.add(onHatch(numberPlate(reg, { plain: passing, end: 'rear' }), 0, 0.725, -0.009));
    if (own) { // Jess's black spoiler, off the hatch's top edge and out over the glass, and her sticker in it
      const wing = Array.from({ length: 13 }, (_, i): Vec3[] => {
        const x = 0.47 - (0.94 * i) / 12;
        const y = ON.top(Math.abs(x), -1.165) - 0.004;
        const e = Math.sqrt(Math.max(0, 1 - Math.abs(x / 0.47) ** 6)) * 0.5 + 0.5; // drawn in at its ends
        return [[x, y, -1.165], [x, y + 0.016, -1.185], [x, y + 0.026, -1.24], [x, y + 0.03 * e, -1.165 - 0.155 * e], [x, y + 0.02 * e, -1.165 - 0.155 * e], [x, y + 0.004, -1.25], [x, y - 0.03, -1.2]].map(([a, b, z]): Vec3 => [a, b - yr, z - zr]);
      });
      add(mergeTrim([skinRings(wing, { crease: 0.8 }), capRing(wing[0], [1, 0, 0]), capRing(wing[12], [-1, 0, 0])]), M.black, H, 'jessSpoiler');
      onHatch(label(0.3, 0.07, 800, (g, w, h) => {
        g.fillStyle = '#f2f2f2';
        g.fillRect(0, h * 0.7, w, h * 0.18);
        g.fillStyle = '#ff6a1a';
        fitText(g, 'BRAP', w / 2, h * 0.38, h * 0.6, w * 0.6);
      }, H), 0, 1.1, 0.006).name = 'jessSticker';
    }
    root.add(H);
    for (const s of [-1, 1]) { // the struts: a body end low on each pillar's inside, aimed at a hatch end beside its glass (stretched and turned by poseGriffinHatch)
      const strut = new THREE.Group();
      strut.name = s > 0 ? 'hatchStrutLeft' : 'hatchStrutRight';
      strut.userData.keep = true;
      strut.position.set(s * 0.6, 1.0, -1.37);
      const end = ON.onto([0.53, 1.16, -1.35], [0, 0, -1]);
      strut.userData.hatchEnd = [s * 0.53, end[1] - yr, end[2] + 0.036 - zr];
      rbox(0.022, 0.036, 0.034, 0.006, M.black, s * 0.53, end[1] - yr, end[2] + 0.021 - zr, H); // the bracket it is pinned to, and the one on the pillar
      rbox(0.05, 0.03, 0.03, 0.006, M.black, s * 0.622, 1.0, -1.37, root);
      add(new THREE.CylinderGeometry(0.0042, 0.0042, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), M.chrome, strut);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.56, 12).rotateX(Math.PI / 2).translate(0, 0, 0.28), M.steel, strut); // the cylinder, the rod running out of it
      root.add(strut);
    }
  }

  // The nose: the bonnet, the grille's slot with a slat across it and the maker's badge, the lamps with the indicators in their outer ends, the bumper.
  function nose() {
    // The bonnet lifts from a hinge a hand's width ahead of the screen (engineBay.ts, #921): the scuttle behind it stays put.
    buildCarBonnet(root, 'griffin', {
      skin: (on) => { putPanel(on, P.bonnet, M.faded, 'bonnetSkin'); },
      upperAt: griffinBonnetAt, t: 0.035, paint: M.faded, rail: GRIFFIN_INNER_WING - 0.03, nose: 1.86, slam: { y: 0.6, z: 1.755 },
    });
    if (!passing) buildCarBay(root, 'griffin', { upperAt: griffinBonnetAt, t: 0.035, paint: M.paint, grime: 0.6, inner: GRIFFIN_INNER_WING, wing: 0.66, slam: 1.735, strut: zF, slamPanel: true, wingAt: inWing });
    putPanel(root, P.grille, M.under, 'grille');
    putPanel(root, P.grilleWall, M.black);
    putPanel(root, P.slat, M.black);
    for (const piece of [P.headlamp, mirrored(P.headlamp)]) add(fluteLens(panelGeometry(piece), M.lens), M.lens, root);
    putPair(root, P.indicator, M.amber);
    putPair(root, P.lampRim, M.black);
    putPanel(root, joined(P.frontBumper, P.frontCheek, mirrored(P.frontBumper), mirrored(P.frontCheek)), M.plastic, 'bumper');
    putPanel(root, P.grooves, M.under);
    putPair(root, P.bumperShut, M.under);
    putPanel(root, joined(P.joinBacking, mirrored(P.joinBacking)), M.under, 'joinBacking').userData.farOff = true;
    const badge = decalMesh('badge', { maker: 'ashby' }, { width: 0.075 });
    badge.position.set(0, 0.572, ON.end(0, 0.572, 1) - 0.0105);
    rbox(0.084, 0.034, 0.014, 0.006, M.black, 0, 0.572, ON.end(0, 0.572, 1) - 0.0185, root); // set back on the slat, no further out than the grille's own edge
    root.add(badge);
    for (const s of [-1, 1]) lie(rbox(0.024, 0.01, 0.018, 0.003, M.black, 0, 0, 0, root), ON.onto([s * 0.24, 0.89, 1.207]), 0.004); // the washers' jets
    // The plate, bent to the bumper as it is screwed on.
    const front = numberPlate(reg, { plain: passing, end: 'front', bend: (x) => ON.end(Math.abs(x), 0.442, 1) + 0.0105 });
    front.position.y = 0.442;
    root.add(front);
  }

  // The tail: the tall lamps with their smoked band, the bumper, the exhaust: hers is a big chrome can, and any other's the plain pipe it left the factory with (#2301).
  function tail() {
    for (const piece of [P.tailRed, mirrored(P.tailRed)]) add(fluteLens(panelGeometry(piece), M.tail, 'tail'), M.tail, root); // its prisms, which set it apart from red paint
    putPair(root, P.tailSmoke, M.smoked);
    putPair(root, P.tailAmber, M.amber);
    putPair(root, P.tailReverse, M.reverse);
    putPair(root, P.tailRim, M.black);
    if (!passing) putPair(root, turned(P.tailBack), M.under);
    putPanel(root, joined(P.rearBumper, P.rearCheek, P.rearCorner, mirrored(P.rearBumper), mirrored(P.rearCheek), mirrored(P.rearCorner)), M.plastic, 'bumper');
    const [NX, ez] = [-0.5, c.tail - 0.04]; // the can's middle, on the driver's side, and its mouth
    tube([-0.4, 0.22, -0.6], [NX, 0.22, ez + 0.2], 0.03, M.rust, root, 6);
    partMark(root, 'exhaustJoint', NX, 0.22, ez + 0.21); // the exhaust jobs by hand (#1463): the can, and the joint where the pipe goes into its front
    // A double-skinned chrome tube you can look into: the outer wall, a dark liner, a rolled lip and a baffle deep inside, each named, so it comes off with it (#1615).
    const can = (g: THREE.BufferGeometry, mat: THREE.Material, name: string, z: number) => add(g, mat, root, name).position.set(NX, 0.22, ez + z);
    const k = own ? 1 : 0.58; // how thick it is, against hers
    const steel = own ? M.chrome : M.rust;
    const wall = (r: number, inner: number, long: number, sides = 20) => new THREE.LatheGeometry([[inner, long / 2], [inner, -long / 2], [r, -long / 2], [r, long / 2]].map(([a, h]) => new THREE.Vector2(a * k, h)), sides).rotateX(Math.PI / 2);
    can(wall(0.055, 0.0535, 0.22), steel, 'silencer', 0.1);
    can(wall(0.053, 0.047, 0.2), M.black, 'silencerLiner', 0.105);
    can(new THREE.TorusGeometry(0.0525 * k, 0.007 * k, 6, 20), steel, 'silencerLip', 0);
    can(new THREE.CircleGeometry(0.048 * k, 20).rotateY(Math.PI), M.black, 'silencerBaffle', 0.14);
    can(wall(0.022, 0.018, 0.04, 12), M.black, 'silencerMouth', 0.12); // small, black and deep inside
  }
}
