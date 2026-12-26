import { part } from './part.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { partMark } from './partMarks.ts';
import { buildDash } from './dash.ts';
import type { DashState } from './dash.ts';
import { addHeadlightBeams, addSignalLamps, addSignalStalk } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { buildSeatBelt, webbingMaterial } from './detail/belts.ts';
import { cabMats } from './detail/parts.ts';
import { addWiperStalk } from './wiperModel.ts';
import { buildGlovebox } from './detail/switchgear.ts';
import { buildRadio } from './detail/radios.ts';
import { buildEngineBay, bayMaterials } from './engineBay.ts';
import {
  MAT, add, tube, axleCyl, label, badge, trimMaterials, addPedals, tyre, passingTyre, cached,
  CAB_SEATS, CRAG_REAR_SEATS, SEAT_BACK, HANDBRAKE_OFF, TIPPING_SEATS, CRAG_LAYOUT, R,
} from './cabModel.ts';
import {
  DEF_WHEELBASE, DEF_TRACK, DEF_END, DEF_DOOR, DEF_CAB, DEF_SCREEN, DEF_BACK_DOOR, DEF_HITCH, DEF_DASH, DEF_ARCH, DEF_LOAD_FLOOR, DEF_LOAD_SPOTS, DEF_LOAD_PROXY,
} from './cragBody.ts';
import { addCragOutside, addSteelWheel } from './cragOutside.ts';

// The 200TDi: a 90 station wagon at its real size (TODO 100, #2329): its outside is cragOutside.ts's, cut from panels measured off photos, and what
// is under and in it is here. Driven by Quad
// through the same named parts as the Tor's (torModel.js: steeringColumn > handlebars, dash, gearLever, transferKnob, diffLockKnob,
// parkBrakeLever, riderAnchor, seatMid, seatLeft, the cameras, towHitch, exhaustTip, belt_<seat>, the back bench's seat<Name> and camera<Name>,
// seatBack_driver and seatBack_left that tip), plus:
//
//   doorLeft, doorRight     groups hinged on their front edges: poseTorDoors swings them (the dirt on them goes with them: `mudRest`)
//   bedCargo0, bedCargo1, bedProxy  where things stand on the load floor and a box to look at to put something in (game.ts addCabCargo)
//   backDoor                a group hinged on the offside edge of the back, carrying the spare: poseCragBackDoor swings it out on T

/**
 * A box with its edges rounded, or, for the panels and small parts whose rounding (a centimetre or so) you could not see, a plain one: a third of
 * the triangles each, and, more to the point, watertight. Panels of rounded boxes butted edge to edge leave a notch where two rounded corners meet,
 * and where three do it goes right through: pinholes at the corners of every door, post and panel. Plain boxes butted together leave none.
 */
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string) {
  const m = add(r > 0.012 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2, h / 2, d / 2) * 0.999) : new THREE.BoxGeometry(w, h, d), mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

/** The 200TDi's registration (an H, 1990). */
const PLATE_200 = 'H471 DKP';

type Seat = { x: number; y: number; z: number };
/** A seat by name, for the loops that look one up by a name they were given (read when building: cabModel.ts imports this file). */
function seatOf(seats: Record<string, Seat | undefined>, name: string): Seat {
  const s = seats[name];
  if (!s) throw new TypeError(`no seat ${name}`);
  return s;
}

/** The 90 station wagon. `reg` is the number plate (a visiting one has its own); `passing` leaves out what nobody sees of one that isn't the farm's:
 * `true` for one that only drives by, 'visits' for one whose driver gets out beside you, with the driver's door open. */
export function buildCragModel(
  { bodyColor = 0x4f6f86, dashStyle = 'crag', reg = null, passing = false }: { bodyColor?: THREE.ColorRepresentation; dashStyle?: string; reg?: string | null; passing?: boolean | 'visits' } = {},
): THREE.Group {
  const regText = reg ?? PLATE_200;
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.5, side: THREE.DoubleSide });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xc3cccb, roughness: 0.14, metalness: 0.55, emissive: 0x000000 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x6e0f0a, roughness: 0.2, emissive: 0x000000 }); // dark red until lit
  const amber = new THREE.MeshStandardMaterial({ color: 0xa8480c, roughness: 0.25 }); // the indicators: orange, dull until they flash
  const smoke = new THREE.MeshStandardMaterial({ color: 0xaab0b0, roughness: 0.16 }); // the reversing lamp's: clear
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xa4abab, roughness: 0.16, metalness: 0.25, emissive: 0x000000 }); // the sidelamps: lit with the headlights
  const fogMat = new THREE.MeshStandardMaterial({ color: 0x6a1410, roughness: 0.2 }); // the rear fog lamp, red
  const trim = trimMaterials(true);
  const webbing = webbingMaterial();
  const plastic = new THREE.MeshStandardMaterial({ color: 0x3a3d41, roughness: 0.72 }); // the dash's moulding
  const plastic2 = new THREE.MeshStandardMaterial({ color: 0x2d3033, roughness: 0.75 }); // its darker parts
  const console_ = new THREE.MeshStandardMaterial({ color: 0x474b4f, roughness: 0.7 }); // the centre stack's panel
  const lining = new THREE.MeshStandardMaterial({ color: 0x6d6c66, roughness: 0.95 }); // the headlining

  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = trim.seat;
  quad.userData.cleanMaterials = [trim.seat, trim.dash, trim.floor, MAT.belt, plastic, plastic2, console_, lining, ...bayMaterials()]; // the cab's inside and the engine bay never get muddy (effects/mudCoat.ts)
  quad.userData.cabin = { min: [-0.9, 0.4, DEF_CAB.rear - 0.04], max: [0.9, DEF_CAB.top + 0.05, DEF_SCREEN.baseZ + 0.02] }; // the paint inside it stays clean too (cabinMud.js)
  quad.userData.steerGain = 7; // a big wheel, a lot of turns lock to lock
  quad.userData.liveMaterials = [sideMat]; // what the game lights directly (the sidelamps, a radio's display): the mud coat leaves them be
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  body.add(root);
  const zF = DEF_WHEELBASE / 2;
  const zR = -DEF_WHEELBASE / 2;
  const door = DEF_DOOR;
  const bulkhead = 0.54; // the inside face of the wall behind the engine

  // Chassis: two box-section rails and cross members, the engine and gearbox, live axles with their diffs, coil springs and dampers (not
  // leaf springs), and the radius arms.
  for (const s of [-1, 1]) {
    rbox(0.08, 0.15, 2.95, 0.01, MAT.chassis, s * 0.43, 0.5, 0.275, root);
    rbox(0.066, 0.08, 0.66, 0.01, MAT.chassis, s * 0.43, 0.548, -1.515, root); // shallower at the back, up behind the crossmember
  }
  for (const z of [1.62, 0.6, -0.5, -1.55]) rbox(0.86, z < -1 ? 0.07 : 0.1, 0.08, 0.01, MAT.chassis, 0, z < -1 ? 0.55 : 0.5, z, root);
  buildEngineBay(root, 'crag'); // the engine under the bonnet, seen when it's up (#920)
  rbox(0.3, 0.3, 0.6, 0.04, MAT.steel, 0, 0.6, 0.3, root); // gearbox and transfer box under the seat
  tube([0, 0.48, 0.05], [0, 0.4, zR + 0.25], 0.03, MAT.steel, root); // the propshafts
  tube([0, 0.48, 0.55], [0, 0.4, zF - 0.25], 0.03, MAT.steel, root);
  for (const [z, off] of [[zF, 0.18], [zR, -0.12]]) {
    axleCyl(0.05, DEF_TRACK, MAT.chassis, 0, R, z, root);
    add(new THREE.SphereGeometry(0.15, 12, 8), MAT.chassis, root).position.set(off, R, z); // the diff casing
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 12), MAT.steel, root).position.set(s * 0.58, 0.58, z); // the coil spring
      tube([s * 0.5, 0.42, z + 0.1], [s * 0.5, 0.7, z + 0.14], 0.022, MAT.steel, root); // the damper
      tube([s * 0.43, 0.46, z - Math.sign(z) * 0.7], [s * 0.4, R + 0.05, z], 0.018, MAT.chassis, root); // the radius arm, from the chassis to the axle
    }
  }

  const unseen = new THREE.Group(); // for what is left out: never put on the truck
  const inside = passing ? unseen : root; // the belts and the switches, which only the farm's own has
  const reach = passing === true ? unseen : root; // the levers and the pedals, which show when a visitor gets out
  addCragOutside(root, { paint, lens: lensMat, tail: tailMat, amber, reverse: smoke, side: sideMat, fog: fogMat, card: trim.dash, dark: plastic2, lining, tint: cabMats().tintedGlass }, { reg: regText, passing });
  addInterior();
  addControls();
  addTail();

  // The trim over a rear wheel inside: a block from the floor up to y 1.12 with a round hole for the tyre in it (a plain box would cut the tyre's
  // top half, which stands in it), 7 cm of plastic over the hole. It spans x 0.56 to 0.765 on the side `s`.
  function archBlock(s: number, zc: number) {
    const yb = 0.62;
    const yt = 1.12;
    const r = DEF_ARCH.r;
    const dy = DEF_ARCH.y - yb;
    const half = Math.sqrt(r * r - dy * dy);
    const a = Math.asin(dy / r);
    const shape = new THREE.Shape();
    shape.moveTo(zc - 0.6, yb); // (to the inside of the back's corner)
    shape.lineTo(zc - half, yb);
    shape.absarc(zc, DEF_ARCH.y, r, Math.PI + a, -a, true);
    shape.lineTo(zc + 0.62, yb);
    shape.lineTo(zc + 0.62, yt);
    shape.lineTo(zc - 0.6, yt);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.205, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); // runs along -x from 0 to -0.205
    g.translate(s > 0 ? 0.765 : -0.56, 0, 0);
    add(g, trim.dash, root);
    add(new THREE.ShapeGeometry(shape).rotateY((s * Math.PI) / 2).scale(1, 1, s > 0 ? -1 : 1), MAT.chassis, root).position.x = s * 0.77; // black on the wheel's side
    // The inner wall: the hole is a cavity round the tyre, and without a wall on its inner face you looked into it sideways from the boot and from the
    // seats, down behind them to the ground and across to the sky above the tyre. A thin plate across the whole inner face, floor to top, 1.3 m
    // long, closes it, as the box over a real wheel is closed.
    // (Its faces are all clear of the block's and the load floor's: 4 mm under the block's top and 3 mm short of the post's rear face, 2 mm inside the
    // block's inner face, so it shares no plane with them.)
    rbox(0.01, yt - yb - 0.008, 1.2, 0.004, trim.dash, s * 0.553, (yb + yt) / 2, zc + 0.012, root);
  }

  // Inside: the floor and seat box, the front seats (the outer two tip forward), the console between them, the back bench with the load space
  // behind it, the belts.
  function addInterior() {
    const fz = bulkhead;
    rbox(1.56, 0.03, fz - -0.55, 0.01, trim.floor, 0, 0.62, (fz - 0.55) / 2, root); // the floor, from the bulkhead back to the seat box
    rbox(1.56, 0.26, 0.5, 0.02, paint, 0, 0.76, -0.3, root, 'seatBox');
    rbox(1.56, 0.03, 0.2, 0.002, trim.floor, 0, 0.62, -0.6, root); // the footwell behind the front seats, narrower from the rear arches back
    rbox(1.1, 0.03, 0.08, 0.002, trim.floor, 0, 0.62, -0.74, root);
    rbox(0.4, 0.26, 0.9, 0.04, console_, 0, 0.75, 0.1, root); // the tunnel, a moulded console between the seats
    for (const [name, seat] of Object.entries(CAB_SEATS)) {
      rbox(0.44, 0.1, 0.46, 0.04, trim.seat, seat.x, 0.9, seat.z - SEAT_BACK, root); // the cushion runs forward from the backrest
      for (const sx of [-1, 1]) rbox(0.03, 0.06, 0.4, 0.015, trim.seat, seat.x + sx * 0.2, 0.96, seat.z - SEAT_BACK, root); // its side bolsters
      // The outer two backrests tip forward to let people into the back: each is its own part, hinged at its foot (`seatBack_<seat>`, posed by
      // poseSeatTips). The middle one is fixed.
      const tips = TIPPING_SEATS.includes(name);
      let holder: THREE.Object3D = root;
      let at = (x: number, y: number, z: number): [number, number, number] => [x, y, z];
      if (tips) {
        holder = new THREE.Group();
        holder.name = `seatBack_${name}`;
        holder.userData.keep = true;
        holder.position.set(seat.x, 0.94, -0.5);
        root.add(holder);
        at = (x, y, z) => [x - seat.x, y - 0.94, z + 0.5];
      }
      rbox(0.44, 0.5, 0.08, 0.04, trim.seat, ...at(seat.x, 1.19, -0.5), holder).rotation.x = -0.08;
      for (const sx of [-1, 1]) rbox(0.04, 0.46, 0.1, 0.016, trim.seat, ...at(seat.x + sx * 0.21, 1.17, -0.48), holder).rotation.x = -0.08; // the backrest's bolsters
      if (name !== 'mid') {
        // A headrest built into the top of the backrest (the middle seat has none): wide and tall enough to read from behind, its bottom sunk into
        // the backrest so it is one piece with it.
        rbox(0.3, 0.2, 0.09, 0.04, trim.seat, ...at(seat.x, 1.49, -0.52), holder).rotation.x = -0.08;
      }
    }
    // The back bench (CRAG_REAR_SEATS): a seat box with three seats facing forward on it, the wheel boxes beside the outer two, and the load
    // floor behind. Its belts are posed by name.
    rbox(1.1, 0.26, 0.5, 0.02, paint, 0, 0.75, -1.04, root); // the seat box (to the back panel at -1.29, with no slot between)
    rbox(1.1, 0.4, 0.03, 0.01, paint, 0, 0.82, -1.29, root); // its back, up to the load floor behind
    for (const seat of Object.values(CRAG_REAR_SEATS)) {
      rbox(0.36, 0.1, 0.42, 0.04, trim.seat, seat.x, 0.94, seat.z - SEAT_BACK, root);
      rbox(0.36, 0.5, 0.08, 0.04, trim.seat, seat.x, 1.24, -1.26, root).rotation.x = -0.1; // (no headrests on the back bench)
    }
    // The load floor behind the bench: carpet on a solid block down to the chassis (so nothing underneath shows through the back or the windows),
    // level with the bench's cushions, with the wheel boxes beside it.
    const loadL = -1.32 - (DEF_END + 0.02);
    const loadZ = (-1.32 + DEF_END + 0.02) / 2;
    rbox(1.12, 0.32, loadL, 0.01, plastic2, 0, 0.74, loadZ, root); // the block under it
    rbox(1.12, 0.012, loadL - 0.02, 0.004, trim.floor, 0, 0.906, loadZ, root); // the carpet on top
    DEF_LOAD_SPOTS.forEach((c, i) => {
      const a = new THREE.Object3D();
      a.name = `bedCargo${i}`;
      a.position.set(c.x, DEF_LOAD_FLOOR, c.z);
      root.add(a);
    });
    const loadProxy = new THREE.Mesh(new THREE.BoxGeometry(DEF_LOAD_PROXY.w, DEF_LOAD_PROXY.h, DEF_LOAD_PROXY.d), new THREE.MeshBasicMaterial({ visible: false }));
    loadProxy.name = 'bedProxy';
    loadProxy.position.set(0, DEF_LOAD_PROXY.y, DEF_LOAD_PROXY.z);
    root.add(loadProxy);
    for (const s of [-1, 1]) {
      archBlock(s, zR); // the wheel box beside the bench, over the tyre, in the trim's plastic, with a round hole for it
    }
    // The seat belts (detail/belts.ts buildSeatBelt): a diagonal and lap belt for the outer seats, hanging on the body at the B pillar or the
    // rear quarter from the loop at the top to the reel at the bottom, and a lap belt for each middle seat. Stowed they hang there; worn they run
    // across whoever sits (poseUtvBelts poses the same names).
    for (const [seat, belt] of Object.entries({ driver: { anchor: -0.672, buckle: -0.23 }, mid: { anchor: -0.19, buckle: 0.19 }, left: { anchor: 0.672, buckle: 0.23 } })) {
      const s = seatOf(CAB_SEATS, seat);
      const lapOnly = seat === 'mid';
      const hip = [s.x, s.y - 0.05, s.z + SEAT_BACK];
      const top = lapOnly ? [belt.anchor, 0.98, -0.44] : [belt.anchor, 1.5, door.rear - 0.04];
      const low = lapOnly ? [belt.anchor, 0.98, -0.44] : [belt.anchor, 0.9, door.rear - 0.12];
      inside.add(buildSeatBelt(seat, { top, low, buckle: [belt.buckle, 0.99, -0.42], hip, lapOnly, mats: { webbing } }));
    }
    // The back bench's: a diagonal and lap belt for the outer two from a loop on the C pillar (the solid panel across the side window behind them)
    // down to a reel on top of the wheel box, and a lap belt for the middle one, each with its buckle in the crease between cushion and backrest.
    for (const [seat, belt] of Object.entries({ rearLeft: { anchor: 0.69, buckle: 0.2 }, rearMid: { anchor: -0.16, buckle: 0.16 }, rearRight: { anchor: -0.69, buckle: -0.2 } })) {
      const s = seatOf(CRAG_REAR_SEATS, seat);
      const lapOnly = seat === 'rearMid';
      const hip = [s.x, s.y - 0.05, s.z + SEAT_BACK];
      const top = lapOnly ? [belt.anchor, 0.99, -1.2] : [belt.anchor, 1.5, -1.43];
      const low = lapOnly ? [belt.anchor, 0.99, -1.2] : [belt.anchor, 1.12, -1.42];
      inside.add(buildSeatBelt(seat, { top, low, buckle: [belt.buckle, 0.99, -1.18], hip, lapOnly, mats: { webbing } }));
    }
  }

  // The steering wheel, the dash and the controls. The wheel and its raked column stay where they were (about 0.45 m ahead of the hips); the dash
  // is a moulded slab with a binnacle, the centre stack with the radio, and the closeout panel under it.
  function addControls() {
    const column = new THREE.Group();
    column.name = 'steeringColumn';
    column.userData.keep = true;
    column.position.set(-0.42, 0.9, 0.5);
    column.rotation.x = -1.05;
    tube([0, 0, 0], [0, 0.42, 0], 0.026, MAT.black, column);
    root.add(column);
    addSignalStalk(column, 0.34, MAT.black, { modern: true });
    addWiperStalk(column, 0.34, MAT.black, { modern: true }); // and the wipers' on the right
    const wheel = new THREE.Group();
    wheel.name = 'handlebars';
    wheel.userData.keep = true;
    wheel.position.set(0, 0.42, 0);
    column.add(wheel);
    // A thick soft rim on two spokes with a big padded hub (the horn pad) carrying the badge, as in the photos.
    add(new THREE.TorusGeometry(0.2, 0.02, 8, 32).rotateX(Math.PI / 2), MAT.black, wheel);
    rbox(0.18, 0.05, 0.13, 0.03, MAT.black, 0, 0, 0, wheel); // the hub
    for (const sx of [-1, 1]) rbox(0.13, 0.022, 0.05, 0.01, MAT.black, sx * 0.115, -0.002, 0.005, wheel); // the two spokes, left and right, a little low
    badge(wheel, { x: 0, y: 0.0265, z: 0, facing: 1, w: 0.09, h: 0.04, px: 1200 }).rotation.set(-Math.PI / 2, 0, Math.PI);
    for (const side of [1, -1]) {
      const grip = new THREE.Object3D();
      grip.name = side > 0 ? 'gripLeft' : 'gripRight';
      grip.userData.keep = true;
      grip.position.set(side * 0.21, 0, 0);
      wheel.add(grip);
    }
    const hands = new THREE.Group(); // your own arms aren't drawn: Quad just expects the group
    hands.name = 'riderHands';
    hands.userData.keep = true;
    hands.visible = false;
    wheel.add(hands);

    const D = DEF_DASH;
    // The slab: a shallow top pad (0.28 m from the screen's foot to its front edge, with the demister grilles in it), a straight face down to
    // `face`, and nothing under it at the driver's end: the knees and feet go there, in front of the pedals. The passenger's end comes down to a
    // glovebox and the centre stack down to the console.
    rbox(D.half * 2, 0.07, D.z0 - D.z1, 0.012, plastic, 0, D.top - 0.035, (D.z0 + D.z1) / 2, root, 'dashTop');
    rbox(D.half * 2, D.top - 0.07 - D.face, 0.05, 0.012, plastic, 0, (D.top - 0.07 + D.face) / 2, D.z1 + 0.025, root, 'dashFace'); // the face, straight down from the shelf's edge
    rbox(D.half * 2 - 0.04, D.top - D.face - 0.04, D.z0 - D.z1 - 0.06, 0.012, plastic2, 0, (D.top + D.face) / 2 - 0.02, (D.z0 + D.z1) / 2 + 0.03, root); // the body of it, solid behind the face
    rbox(0.9, 0.3, 0.03, 0.01, plastic2, -0.32, 0.77, D.z0 - 0.035, root); // the plastic lining on the bulkhead under the driver's end of the shelf, behind the pedals: none on the passenger's side, where it is open for legs
    for (const s of [-1, 1]) {
      rbox(0.2, 0.004, 0.05, 0.002, MAT.black, s * 0.32, D.top + 0.002, 0.4, inside); // a demister grille: a black plate with slots across it
      for (let i = 0; i < 5; i++) rbox(0.19, 0.003, 0.004, 0.001, plastic, s * 0.32, D.top + 0.004, 0.378 + i * 0.011, inside);
    }
    rbox(1.4, 0.004, 0.025, 0.002, MAT.black, 0, D.top + 0.002, D.z0 - 0.04, inside); // the demister slot along the screen's foot
    // The binnacle: the pod (the old fixed point) in the top of the slab, with an eyebrow over it.
    const dash = buildDash(dashStyle);
    dash.group.position.set(D.pod.x, D.pod.y, D.pod.z);
    dash.group.rotation.x = D.pod.tilt;
    dash.group.scale.set(1.5, 1.5, 0.56); // the binnacle's about 0.36 m wide, and shallow, as the screen's foot is right behind it
    const housing = dash.group.getObjectByName('dashHousing');
    if (housing instanceof THREE.Mesh && housing.geometry instanceof THREE.BufferGeometry) { // its back cut off flat, clear of the screen's vents
      housing.geometry = housing.geometry.clone();
      const at = housing.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) at.setZ(i, Math.min(at.getZ(i), 0.008));
    }
    dash.group.userData.keep = true;
    inside.add(dash.group);
    quad.userData.dash = dash;
    quad.userData.metalBody = true;
    quad.userData.podMount = null;
    let radioUnit: THREE.Group | null = null; // (made below with the stack)
    const rockers: Record<string, THREE.Group | undefined> = {}; // (the wired rockers, made below)
    const podUpdate = dash.update;
    dash.update = (st: DashState) => { // the pod's own update, then the centre stack's switches follow the vehicle: down while the hazards, the lights or the radio are on
      podUpdate(st);
      const tip = (name: string, on: unknown) => {
        const g = rockers[name];
        if (g) g.rotation.x += ((on ? 0.15 : -0.15) - g.rotation.x) * 0.5;
      };
      tip('rockerHazard', st.hazardOn);
      tip('rockerLights', !!st.lightLamps?.lights || !!st.lightLamps?.main);
      tip('rockerRadio', st.radioOn);
      radioUnit?.userData.setPower(!!st.radioOn && !!st.ignition);
    };
    rbox(0.44, 0.02, 0.034, 0.008, plastic, D.pod.x, D.pod.y + 0.096, D.pod.z, root); // the eyebrow over the pod
    rbox(D.half * 2, 0.1, 0.03, 0.01, plastic, 0, 1.2, D.z0 - 0.034, root); // the padded roll along the back of the shelf, under the screen
    // The centre stack: a deep box from the shelf down to the console, its face a little proud of the shelf's, with a row of rockers over the radio
    // (a head unit with a display and a row of preset buttons) and the heater's two knobs under it. The `radio` is the game's one.
    const st = D.stack;
    const front = D.z1 - 0.02; // the stack's face
    rbox(st.w, 0.28, 0.26, 0.01, console_, st.x, 1.0, front + 0.13, inside);
    const fit = (g: THREE.Object3D, x: number, y: number, z: number, rot = Math.PI) => {
      g.position.set(x, y, z);
      g.rotation.y = rot;
      inside.add(g);
    };
    const rocker = (x: number, y: number, on: boolean, z = front, name: string | null = null) => { // a rocker: a bezel with a cap tipped one way or the other, on a face at z
      rbox(0.03, 0.04, 0.006, 0.002, MAT.black, x, y, z - 0.003, inside);
      const rest = on ? 0.15 : -0.15;
      if (!name) {
        const cap = rbox(0.022, 0.032, 0.01, 0.002, console_, x, y, z - 0.009, inside);
        cap.rotation.x = rest;
        rbox(0.012, 0.004, 0.004, 0.001, on ? MAT.amber : MAT.chassis, x, y + 0.008, z - 0.015, inside);
        return;
      }
      const g = new THREE.Group(); // a wired one is its own group, pivoting at its middle, so it can be tipped
      g.name = name;
      g.userData.keep = true;
      g.position.set(x, y, z - 0.009);
      g.rotation.x = rest;
      add(new THREE.BoxGeometry(0.022, 0.032, 0.01), console_, g);
      add(new THREE.BoxGeometry(0.012, 0.004, 0.004), MAT.amber, g).position.set(0, 0.008, -0.006);
      inside.add(g);
      rockers[name] = g;
    };
    // The top row, left to right: hazards, lights, radio (wired), and two that do nothing yet (the fog lamps).
    ([[-2, 'rockerHazard'], [-1, 'rockerLights'], [0, 'rockerRadio'], [1, null], [2, null]] as const).forEach(([i, name]) => rocker(st.x + i * 0.05, 1.085, false, front, name));
    radioUnit = buildRadio('dab', { w: 0.3, h: 0.07 }); // the shared head unit (detail/radios.ts), the same as the Tor's
    radioUnit.position.set(st.x, 0.995, front - 0.0015);
    radioUnit.rotation.y = Math.PI;
    inside.add(radioUnit);
    quad.userData.liveMaterials.push(radioUnit.userData.faceMaterial); // its display lights with the radio, so the mud coat leaves its material alone
    for (const x of [-0.1, 0.1]) add(new THREE.CylinderGeometry(0.018, 0.02, 0.014, 12).rotateX(Math.PI / 2), MAT.knob, inside).position.set(st.x + x, 0.915, front - 0.007); // the heater's rotary knobs
    // The heater's two sliders at the driver's end of the face (red-to-blue strips), and a row of three rockers on the face between the column and
    // the stack.
    const strips = label(0.1, 0.14, 400, (g, W, H) => {
      g.fillStyle = '#1b1c1e';
      g.fillRect(0, 0, W, H);
      for (const [x, from, to] of [[0.3, '#3b6fd8', '#d8402e'], [0.7, '#3b6fd8', '#d8402e']] as const) {
        const grad = g.createLinearGradient(0, H * 0.1, 0, H * 0.9);
        grad.addColorStop(0, from);
        grad.addColorStop(1, to);
        g.fillStyle = grad;
        g.fillRect(W * (x - 0.07), H * 0.1, W * 0.14, H * 0.8);
      }
    }, inside);
    strips.position.set(-0.72, 1.0, D.z1 - 0.002);
    strips.rotation.y = Math.PI;
    for (const x of [-0.7, -0.74]) rbox(0.016, 0.03, 0.018, 0.004, MAT.black, x, 0.99, D.z1 - 0.011, inside); // the sliders
    for (const [i, on] of [[0, false], [1, false], [2, true]] as const) rocker(-0.28 + i * 0.05, 1.0, on, D.z1);
    // The passenger's glovebox: a lid in the dash face on that side, as on the real one, and nothing under it: the dash stops at the face, so there is
    // room for a passenger's knees (it was a box hanging under the face, a black panel in the way).
    fit(buildGlovebox({ w: 0.4, h: 0.12 }), (D.glove.x0 + D.glove.x1) / 2, D.face + 0.02, D.z1 - 0.003);
    // A diesel with glow plugs has no choke and no hand throttle; the pose code still looks the knobs up by name.
    for (const name of ['chokeKnob', 'handThrottleKnob']) {
      const g = new THREE.Group();
      g.name = name;
      g.userData.keep = true;
      g.visible = false;
      reach.add(g);
    }
    // The levers on the console: the gear lever (a long bent stalk out of a big black gaiter, a ball knob), the high and low transfer lever and the
    // yellow-knobbed diff lock lever, through a plate. Short, so none reaches the dash.
    const lever = (name: string, x: number, mat: THREE.Material, len: number, r: number) => {
      const g = new THREE.Group();
      g.name = name;
      g.userData.keep = true;
      g.position.set(x, 0.84, 0.04);
      tube([0, 0, 0], [0, len, 0], 0.009, MAT.galv, g, 5);
      add(new THREE.SphereGeometry(r, 12, 10), mat, g).position.set(0, len, 0);
      reach.add(g);
    };
    lever('gearLever', -0.08, MAT.knob, 0.3, 0.03);
    lever('transferKnob', 0.06, MAT.knob, 0.2, 0.018);
    lever('diffLockKnob', 0.14, MAT.yellow, 0.14, 0.016);
    add(new THREE.CylinderGeometry(0.04, 0.075, 0.08, 14), MAT.rubber, reach).position.set(-0.08, 0.88, 0.04); // the gear lever's big gaiter
    for (const x of [0.06, 0.14]) add(new THREE.CylinderGeometry(0.024, 0.04, 0.05, 12), MAT.rubber, reach).position.set(x, 0.865, 0.04);
    rbox(0.24, 0.012, 0.18, 0.005, MAT.steel, 0.1, 0.88, 0.04, reach); // the plate round the transfer and diff lock levers
    addPedals(reach, { pivot: [0.93, 0.53], foot: [0.66, 0.32] }); // the pedals: clutch, brake and accelerator, black pads on arms from the bulkhead's lining; your feet work them (poseCabControls)
    // The handbrake: a ratchet lever on the right of the console, by the driver's left knee. Down and forward when off; pulled up and back when on.
    const hb = new THREE.Group();
    hb.name = 'parkBrakeLever';
    hb.userData.keep = true;
    hb.position.set(-0.22, 0.8, -0.05);
    tube([0, 0, 0], [0, 0.2, 0], 0.01, MAT.galv, hb, 6);
    add(new THREE.CylinderGeometry(0.019, 0.022, 0.1, 10), MAT.knob, hb).position.set(0, 0.24, 0);
    rbox(0.014, 0.014, 0.02, 0.004, MAT.red, 0, 0.295, 0, hb); // the release button
    hb.rotation.x = HANDBRAKE_OFF;
    reach.add(hb);
    rbox(0.012, 0.1, 0.1, 0.004, MAT.steel, -0.22, 0.84, -0.07, reach); // the ratchet quadrant it moves against
    add(new THREE.CylinderGeometry(0.03, 0.045, 0.05, 10), MAT.rubber, reach).position.set(-0.22, 0.84, -0.05); // and its gaiter
    for (const name of ['fuelTap', 'chokeLever']) { // Quad poses these two on a quad; the 200TDi has neither
      const g = new THREE.Group();
      g.name = name;
      g.userData.keep = true;
      g.visible = false;
      reach.add(g);
    }
  }

  // The tow jaw (a pin through a jaw, where the trailer's ring goes) behind the crossmember, the exhaust, and the anchors people hang from.
  function addTail() {
    rbox(0.24, 0.12, 0.1, 0.01, MAT.chassis, 0, 0.56, DEF_END - 0.12, root); // the tow mount behind the crossmember, narrow so the plate beside it is not hidden
    rbox(0.08, 0.08, 0.1, 0.01, MAT.steel, DEF_HITCH.x, DEF_HITCH.y, DEF_HITCH.z + 0.02, root);
    tube([DEF_HITCH.x, DEF_HITCH.y + 0.06, DEF_HITCH.z - 0.01], [DEF_HITCH.x, DEF_HITCH.y - 0.06, DEF_HITCH.z - 0.01], 0.01, MAT.galv, root, 6);
    rbox(0.1, 0.05, 0.4, 0.01, MAT.steel, 0, 0.56, DEF_HITCH.z + 0.2 - 0.0, root); // the tow plate, out from the crossmember to the jaw
    const hitch = new THREE.Object3D();
    hitch.name = 'towHitch';
    hitch.position.set(DEF_HITCH.x, DEF_HITCH.y, DEF_HITCH.z);
    root.add(hitch);
    // The exhaust: a silencer under the right side, inboard of the rail, and a tailpipe running under the back.
    const tail = DEF_END - 0.1;
    const silencer = add(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 14).rotateX(Math.PI / 2), MAT.rust, root);
    silencer.position.set(-0.34, 0.38, -0.7);
    silencer.name = 'silencer'; // the exhaust jobs by hand (#1463): the silencer, and the joint where the tailpipe goes into its back
    partMark(root, 'exhaustJoint', -0.34, 0.38, -1.0);
    tube([-0.34, 0.38, -1.0], [-0.36, 0.34, tail], 0.022, MAT.rust, root, 6);
    add(new THREE.CircleGeometry(0.017, 8).rotateY(Math.PI), MAT.chassis, root).position.set(-0.36, 0.34, tail - 0.002); // its open end
    const tip = new THREE.Object3D();
    tip.name = 'exhaustTip';
    tip.position.set(-0.36, 0.34, tail);
    root.add(tip);
    // The seats' anchors: hips on the cushions. The driver's is yours; the others are where the girls sit; the back bench's too.
    for (const [name, seat] of [['riderAnchor', CAB_SEATS.driver], ['seatMid', CAB_SEATS.mid], ['seatLeft', CAB_SEATS.left]] as const) {
      const a = new THREE.Object3D();
      a.name = name;
      a.position.set(seat.x, seat.y, seat.z);
      root.add(a);
    }
    const cap = (n: string) => n[0].toUpperCase() + n.slice(1);
    for (const [name, seat] of Object.entries(CRAG_REAR_SEATS)) {
      const a = new THREE.Object3D();
      a.name = `seat${cap(name)}`;
      a.position.set(seat.x, seat.y, seat.z);
      const eyes = new THREE.Object3D();
      eyes.name = `camera${cap(name)}`;
      eyes.position.set(seat.x, seat.y + 0.69, seat.z + 0.02);
      root.add(a, eyes);
    }
    const cameraAnchor = new THREE.Object3D();
    cameraAnchor.name = 'cameraAnchor';
    cameraAnchor.position.set(CAB_SEATS.driver.x, CAB_SEATS.driver.y + 0.69, CAB_SEATS.driver.z + 0.02);
    root.add(cameraAnchor);
    for (const [name, seat] of [['cameraMid', CAB_SEATS.mid], ['cameraLeft', CAB_SEATS.left]] as const) {
      const a = new THREE.Object3D();
      a.name = name;
      a.position.set(seat.x, seat.y + 0.69, seat.z + 0.02);
      root.add(a);
    }
  }

  for (const w of CRAG_LAYOUT.wheels) {
    const wheelModel = new THREE.Group();
    wheelModel.name = w.name;
    const spin = new THREE.Group();
    spin.name = 'spin';
    spin.userData.keep = true;
    add(passing ? cached('tyrePassing', passingTyre) : cached('tyre', tyre), MAT.rubber, spin);
    addSteelWheel(spin, MAT.rim, new THREE.Matrix4().makeRotationY((Math.sign(w.x) * Math.PI) / 2), passing ? 22 : 28);
    wheelModel.add(spin);
    quad.add(wheelModel);
  }
  addHeadlightBeams(quad);
  addSignalLamps(quad, amber, smoke);
  quad.userData.sideMaterial = sideMat; // lit with the headlights
  quad.userData.tailMaterial = tailMat;
  quad.userData.tailHaloMaterial = new THREE.SpriteMaterial({ transparent: true, opacity: 0 });
  quad.userData.tailHalos = [];
  mergeStatic(root);
  // Its panels are aluminium, which doesn't rust, and lie flush, so they get a light, patchy grime all over and never a wide brown band along each
  // shut line (detail/wear.ts, `nookMax`). Their edges still rub bare.
  quad.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || (o.material !== paint && o.material !== MAT.roof && o.material !== MAT.black)) return;
    o.userData.wearNookMin = 0.2;
    o.userData.wearNookMax = 0.3;
  });
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return quad;
}

/** Swings the back door out on its offside hinge: 0 (shut) to 1 (swung right out behind, a little past square). */
export function poseCragBackDoor(model: THREE.Object3D, open: number): void {
  const door = part(model, 'backDoor');
  if (!door || !door.userData.keep) return;
  door.rotation.y = DEF_BACK_DOOR.open * open;
}
