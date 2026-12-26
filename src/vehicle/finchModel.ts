import { doorGroup, addCarAnchors, addGrips, addStandIns, addSteeringColumn, finishCar, carWheels, poseCarHatch, rbox, wheelBack } from './carShell.ts';
import * as THREE from 'three';
import { partMark } from './partMarks.ts';
import { PEDAL_REACH, CAR_FLOOR_TOP } from './footMarks.ts';
import { buildDash } from './dash.ts';
import type { DashState } from './dash.ts';
import type { CarWheel } from './carShell.ts';
import { addHazardSwitch } from './quadModel.ts';

type Seat = { x: number; y: number; z: number };
import { mergeStatic, sweepGeometry } from './quadGeometry.ts';
import { add, label, plate, fitText, tube, axleCyl, addPedals } from './cabModel.ts';
import { buildLPlate } from './lPlateModel.ts';
import { treadTyre } from './detail/tread.ts';
import { buildRoadWheel } from './detail/roadWheels.ts';
import { fluteLens } from './detail/lamps.ts';
import { buildSeatBelt, webbingMaterial } from './detail/belts.ts';
import { buildWiper } from './detail/fittings.ts';
import { addRainGlassBetween, markGlass, markWiper } from './wiperModel.ts';
import { buildFrontSeat, buildRearBench, mergeUpholstery } from './detail/carSeats.ts';
import { boxUv, buildDoorCard, mirrorX } from './detail/doorCards.ts';
import { buildDashBlock, buildDashHood, buildDashMoulding, capRing, mergeTrim, paddedSlab, skinRings, type Vec3 } from './detail/moulded.ts';
import { mesh } from './detail/parts.ts';
import { buildHandbrake } from './detail/cabControls.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { buildSteeringWheel } from './detail/steeringWheel.ts';
import { trimMaterial, trimScale } from './detail/trim.ts';
import { buildRadio } from './detail/radios.ts';
import { BAY, buildCarBonnet, buildCarBay, bayMaterials } from './engineBay.ts';
import { FINCH_BODY, FINCH_CABIN, FINCH_DOOR, FINCH_HATCH, FINCH_BOOT, FINCH_TYRE_W, FINCH_RIDE_LIFT, FINCH_ARCH, FINCH_LINES, FINCH_TRIM, FINCH_VENT_Z } from './finchBody.ts';
import { FINCH_SURFACE, finchPanels } from './finchPanels.ts';
import { mirrored, onSkin, panelGeometry, sweep } from './skinPanels.ts';
import type { Panel } from './skinPanels.ts';

// The Finch at its real size (TODO 102). Its outside is cut from one skin measured off the photos (#2311: finchBody.ts's numbers, finchPanels.ts's
// pieces), and what goes on it is fitted to that skin here. Driven by Quad through the same named parts as the Tor's and Crag's (carModel.js: steeringColumn > handlebars, dash, gearLever, parkBrakeLever, chokeKnob, seatBack_driver and seatBack_left that tip,
// riderAnchor, seatLeft, seatRearLeft, seatRearRight, the cameras, exhaustTip, belt_<seat>), plus:
//
//   doorLeft, doorRight    groups hinged on their front edges: poseTorDoors swings them (the dirt on them goes with them: `mudRest`)
//   hatch                  a group hinged along the roof's rear edge, with the glass, the deck and the tail panel: poseFinchHatch lifts it on T
//   hatchStrutLeft/Right   the gas struts, stretched and aimed by poseFinchHatch between the body and the hatch
//   pedalClutch, pedalBrake, pedalAccel   swung by poseCarControls
//   bonnet, bonnetStay     the bonnet on its hinge ahead of the scuttle, and its stay: poseBonnet lifts it (engineBay.js, #921)
//   engineBay              what's under it, drawn only while it's up

const c = FINCH_BODY;
const W = c.width;
const zF = c.wheelbase / 2;
const [zs, ys] = c.screenBase;
const [zr, yr] = c.roofRear;
const ON = FINCH_SURFACE;
const INNER_WING = c.track / 2 - FINCH_TYRE_W / 2 - 0.065; // the inner wings' inside face, either side of the engine bay
const FLOOR_W = 1.42; // the floor and the bulkhead, inside the sills, which tuck in
const CAB = FINCH_CABIN;
const BENCH_Y = c.rear.rearLeft.y - 0.036; // the back cushion's top, under where a sitter's weight is
const EXHAUST_END = -1.7;

/** The bonnet's top line for the engine bay under it: the lower of its middle and its edges at z, its front edge's rounding with it. */
const bonnetAt = (z: number) => Math.min(...[0, 0.5].map((x) => ON.onto([x, ON.top(x, z), Math.min(z, 1.7)], [0, 1, 0])[1]));

/** How a flat thing lies on the skin at `at`: turned to its way out (about y, then x). */
const lie = (o: THREE.Object3D, at: readonly number[], off = 0) => {
  const n = ON.normal([Math.abs(at[0]), at[1], at[2]]);
  const nx = at[0] < 0 ? -n[0] : n[0];
  o.position.set(at[0] + nx * off, at[1] + n[1] * off, at[2] + n[2] * off);
  o.rotation.order = 'YXZ';
  o.rotation.set(-Math.asin(n[1]), Math.atan2(nx, n[2]), 0);
};

// Materials, made once --------------------------------------------------------------------

const PAL = {
  rubber: new THREE.MeshStandardMaterial({ color: 0x1a1a19, roughness: 0.95 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1b1c1d, roughness: 0.7 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.22, metalness: 0.9 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.5, metalness: 0.6 }),
  under: new THREE.MeshStandardMaterial({ color: 0x18191a, roughness: 0.9 }),
  glass: markGlass(new THREE.MeshStandardMaterial({ color: 0x9fb3b8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })),
  amber: new THREE.MeshStandardMaterial({ color: 0xa8480c, roughness: 0.25 }), // dark until it flashes (addSignalLamps)
  smoke: new THREE.MeshStandardMaterial({ color: 0x4d5254, roughness: 0.2 }), // the reverse lens, smoked until it lights
  rust: new THREE.MeshStandardMaterial({ color: 0x4b3a2e, roughness: 0.7, metalness: 0.5 }),
  grille: new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.5 }),
  strap: new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.9 }),
};
/** The inside's black plastic, apart from the outside's, which the road's mud dries on. */
const INNER = paletteMaterial('plastic', { colour: 0x1d1e1f });
/** The front seats' steel, which stays as clean as they do. */
const SEAT_STEEL = paletteMaterial('paintedSteel', { colour: 0x3a3c3e });

/**
 * Lights a part of the roof's inside as the light that comes in at the windows does, from the side: facing straight down, all that reached it was
 * the light off the ground, and in a field that is green.
 */
const LIT = new THREE.Vector3(0, 0.3, -0.954);
const LIT_FACING = LIT.clone().negate(); // for a face seen from its front: the lining is seen from behind, which turns what lights it round
function litFromWindows(o: THREE.Mesh, by = LIT, own = 0): THREE.Mesh {
  const n = o.geometry.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i).multiplyScalar(own).add(by).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return o;
}

/** Has a flat piece show only the part of its picture from `u0` to `u1` across. */
function uvAcross(g: THREE.BufferGeometry, u0: number, u1: number): THREE.BufferGeometry {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + (u1 - u0) * uv.getX(i));
  return g;
}

/** Five white symbols in a row, each in a fifth of the width: a fog lamp, a heated rear window, a fan, a headlamp and the indicators' arrows. */
function drawSwitchMarks(g: CanvasRenderingContext2D, w: number, h: number): void {
  const [q, r] = [w / 5, h * 0.3];
  g.strokeStyle = '#e9e9e4';
  g.fillStyle = '#e9e9e4';
  g.lineWidth = Math.max(1, h * 0.06);
  g.lineCap = 'round';
  const line = (...at: number[]) => { g.beginPath(); g.moveTo(at[0], at[1]); for (let i = 2; i < at.length; i += 2) g.lineTo(at[i], at[i + 1]); g.stroke(); };
  const lamp = (x: number, drop: number) => { // a lamp's half round, and its beams
    g.beginPath();
    g.arc(x, h / 2, r * 0.85, -Math.PI / 2, Math.PI / 2);
    g.closePath();
    g.stroke();
    for (const k of [-1, -0.33, 0.33, 1]) line(x - r * 0.35, h / 2 + k * r * 0.7, x - r * 1.25, h / 2 + k * r * 0.7 + drop);
  };
  lamp(q * 0.5 + r * 0.2, h * 0.09);
  line(q * 0.5 - r * 0.7, h * 0.22, q * 0.5 - r * 0.7, h * 0.86);
  g.strokeRect(q * 1.5 - r * 1.1, h / 2 - r * 0.8, r * 2.2, r * 1.6);
  for (const k of [-0.6, 0, 0.6]) line(q * 1.5 + k * r, h / 2 + r * 0.5, q * 1.5 + k * r - r * 0.15, h / 2, q * 1.5 + k * r, h / 2 - r * 0.5);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    g.beginPath();
    g.ellipse(q * 2.5 + Math.cos(a) * r * 0.55, h / 2 + Math.sin(a) * r * 0.55, r * 0.5, r * 0.24, a + 0.35, 0, Math.PI * 2);
    g.fill();
  }
  lamp(q * 3.5 + r * 0.2, 0);
  for (const s of [-1, 1]) {
    const x = q * 4.5 + s * r;
    line(x - s * r * 0.6, h / 2, x + s * r * 0.8, h / 2);
    line(x + s * r * 0.3, h / 2 - r * 0.5, x + s * r * 0.8, h / 2, x + s * r * 0.3, h / 2 + r * 0.5);
  }
}

/** The inside's trim, the 70s way (Jamie): tan and black houndstooth in plain tan borders, red-brown vinyl, black carpet and a black dash (detail/trim.ts), made when a Finch is built (they need a canvas). */
function trimMaterials() {
  return {
    cloth: trimMaterial('houndstooth', 0xb87440, { roughness: 0.95 }),
    plain: trimMaterial('cloth', 0xb5702f, { roughness: 0.95 }),
    vinyl: trimMaterial('vinyl', 0xa85a46, { roughness: 0.5 }),
    floor: trimMaterial('carpet', 0x45403b, { roughness: 1 }),
    dash: trimMaterial('plastic', 0x5c5852, { roughness: 0.62 }),
    lining: Object.assign(trimMaterial('vinyl', 0xe9e3d6, { roughness: 0.95 }), { side: THREE.DoubleSide, bumpMap: null }), // the headlining and the visors: a warm white, as all that lights it is the green of the ground
    pale: paletteMaterial('plastic', { colour: 0xb9ae98 }), // the strip across the dash and the seats' piping
  };
}

function buildWheel(w: CarWheel, rimMat: THREE.Material, segments: number) {
  const side = Math.sign(w.x);
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  const rimR = 0.152;
  spin.add(new THREE.Mesh(treadTyre('road', { radius: c.R, width: FINCH_TYRE_W, rimR, segments }), PAL.rubber));
  // The Finch's pressed steel wheel: silver, with its slots round the face and a small cap in the middle (detail/roadWheels.ts).
  // The kit's wheel is built for the +x side (its lathed face faces the wrong way mirrored: the driver's wheels showed their dished faces black), so the
  // driver's side is the same wheel turned half a turn about the vertical.
  const face = buildRoadWheel('slots', { rimR: rimR - 0.004, width: FINCH_TYRE_W - 0.02, side: 1, nuts: 4, mats: { rim: rimMat, steel: PAL.chrome } });
  if (side < 0) face.rotation.y = Math.PI;
  spin.add(face);
  // The hub: a raised boss in the middle of the face (a ring of darker steel) with a small domed chrome cap on it, inside the ring of nuts, as the Finch's.
  axleCyl(0.056, 0.022, PAL.steel, side * (FINCH_TYRE_W / 2 + 0.003), 0, 0, spin);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1), PAL.chrome);
  dome.rotation.z = -side * Math.PI / 2;
  dome.position.x = side * (FINCH_TYRE_W / 2 + 0.014);
  spin.add(dome);
  wheelBack(axleCyl, PAL.steel, rimR, FINCH_TYRE_W, side, spin);
  wheel.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  mergeStatic(wheel);
  return wheel;
}

// The car -------------------------------------------------------------------------------

/** `passing` is one going by on the road (vehicleBodies.ts), which nobody gets in: it has its seats and its steering wheel, and none of the small things inside it. */
export function buildFinchModel({ bodyColor = 0x7a4f30, reg = null, passing = false }: { bodyColor?: THREE.ColorRepresentation; reg?: string | null; passing?: boolean } = {}): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, side: THREE.DoubleSide });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xc3cccb, roughness: 0.14, metalness: 0.55, emissive: 0x000000 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x6e0f0a, roughness: 0.2, emissive: 0x000000 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xb4b8bb, roughness: 0.4, metalness: 0.5 });
  const trim = trimMaterials();
  const seatMats = { cloth: trim.cloth, plain: trim.plain, side: trim.vinyl, piping: trim.pale };
  const webbing = webbingMaterial();
  const layoutWheels = carWheels(c);

  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = trim.vinyl;
  quad.userData.steerGain = 6; // about three and a half turns lock to lock
  quad.userData.liveMaterials = [];
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'bodyRoot';
  body.add(bodyRoot);
  const root = new THREE.Group(); // everything but the wheels, raised on them (FINCH_RIDE_LIFT)
  root.position.y = FINCH_RIDE_LIFT;
  bodyRoot.add(root);
  const inside = passing ? new THREE.Group() : root; // where the small things inside go: on a car going by, nowhere

  addBody();
  addDoors();
  addGlasshouse();
  addHatch();
  addFrontEnd();
  addRear();
  addInterior();
  addControls();
  addAnchors();

  /** Puts one of the skin's pieces in `parent`, in the frame of a hinge at `from` where it has one. */
  function put(piece: Panel, mat: THREE.Material, parent: THREE.Object3D = root, name?: string, from: readonly number[] = [0, 0, 0]) {
    return add(panelGeometry(piece, from), mat, parent, name);
  }

  /** One side's piece on both sides. */
  function pair(piece: Panel, mat: THREE.Material, name?: string) {
    put(piece, mat, root, name);
    put(mirrored(piece), mat, root, name);
  }

  // What the skin's fixed pieces are: the wings, the quarters and the pillars, the roof, the nose and the tail, the black sills and lips, the arches'
  // liners and the inner wings so you cannot see through them, the engine, mudflaps and the fuel filler.
  function addBody() {
    const P = finchPanels();
    pair(P.wing, paint, 'wing');
    pair(P.quarter, paint, 'quarter');
    pair(P.cPillar, paint, 'cPillar');
    pair(P.sill, PAL.black, 'sill');
    for (const piece of [P.pillar, P.jamb, P.gutter]) pair(piece, paint);
    for (const piece of [P.shutLines, P.wingStripe, P.quarterStripe, P.tailRim]) pair(piece, PAL.black);
    for (const piece of [P.scuttle, P.nose, P.valance]) put(piece, paint);
    for (const piece of [P.bonnetShut, P.frontLip, P.rearSkirt]) put(piece, PAL.black);
    pair(P.quarterBelt, PAL.chrome);
    for (const s of [-1, 1]) {
      for (const [zc, za] of [[zF, FINCH_ARCH.front], [-zF, FINCH_ARCH.rear]]) {
        const over = onSkin(ON, 'side', Array.from({ length: 17 }, (_, i): [number, number] => {
          const a = zc < 0 ? 0.4 + ((Math.PI - 0.5) * i) / 16 : 0.12 + ((Math.PI - 0.24) * i) / 16; // (the rear one's back end starts where the tail's corner does)
          return [za - Math.cos(a) * (FINCH_ARCH.r + 0.004), FINCH_ARCH.y + Math.sin(a) * (FINCH_ARCH.r + 0.004)]; // (behind the arch's turned-in edge, a hair outside it: its own pieces are longer, and cut across the edge)
        }));
        const liner = sweep(ON, over, [[0, -0.009], [0, zc < 0 ? -0.19 : -0.26], [0, -0.009]], { out: () => [1, 0, 0], caps: false }); // both its faces: the wheel's, and the one you'd see from the cabin
        put(s > 0 ? liner : mirrored(liner), PAL.under);
        if (zc > 0) rbox(0.2, 0.04, 0.7, 0.01, PAL.under, s * 0.57, FINCH_ARCH.y + FINCH_ARCH.r + 0.025, zc, root); // the front arch's roof (the back ones are trimmed round, addInterior)
        rbox(0.13, zc < 0 ? 0.28 : 0.18, 0.018, 0.005, PAL.rubber, s * 0.612, zc < 0 ? 0.28 : 0.23, zc - 0.36, root); // a mudflap behind each wheel, ending well clear of the road (#612)
      }
      rbox(0.03, 0.4, 0.88, 0.01, PAL.under, s * (c.track / 2 - FINCH_TYRE_W / 2 - 0.05), 0.43, 1.07, root); // the inner wing, up to under the engine bay's own (engineBay.js, #921), stopping short of the valance
      rbox(0.05, 0.042, 1.4, 0.008, trim.dash, s * 0.644, 0.281, -0.08, root); // the sill's inside, from the carpet's edge out to the skin
      rbox(0.11, 0.03, 0.1, 0.005, PAL.under, s * 0.605, 0.27, -0.75, root); // and the corner behind it, ahead of the wheel
    }
    rbox(0.4, 0.16, 0.2, 0.03, PAL.steel, -0.06, 0.36, BAY.finch.hingeZ + 0.36, root); // the engine's sump and the gearbox's foot, across the car: the rest is drawn with the bonnet up (#921)
    buildCarBay(inside, 'finch', { upperAt: bonnetAt, t: 0.035, paint, grime: 0.3, inner: INNER_WING, wing: 0.65, slam: 1.585, strut: zF });
    rbox(1.3, 0.02, 0.09, 0.006, PAL.under, 0, 0.74, 1.645, root); // the slam panel over the radiator, under the bonnet's front edge
    // The fuel filler, a round black cap let into the right quarter just behind the door, with its lock: named for pumping the tank out by hand (#1613).
    put(mirrored(P.filler), PAL.black, root, 'fuelFlap');
    const F = FINCH_TRIM.filler;
    lie(add(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12).rotateX(Math.PI / 2), PAL.chrome, root), [-ON.side(F.y, F.z), F.y, F.z], 0.004);
  }

  // Each door: a group on its hinge, the skin's own panel with its window frame in one, the glass in its rubber, the handle, the mirror, the card inside.
  // Local z runs back from the hinge, so a door opens by turning about y.
  function addDoors() {
    const D = FINCH_DOOR;
    const P = finchPanels();
    for (const s of [-1, 1]) {
      const d = doorGroup(s, D, D.x);
      const hinge = [s * D.x, 0, D.hinge];
      const on = (piece: Panel, mat: THREE.Material, name?: string) => put(s > 0 ? piece : mirrored(piece), mat, d, name, hinge);
      on(P.door, paint, 'doorPanel');
      on(P.doorEdge, paint);
      on(P.doorGlass, PAL.glass);
      on(P.doorRubber, PAL.black);
      on(P.doorBelt, PAL.chrome); // the chrome strip along the window's sill
      on(P.doorStripe, PAL.black);
      const fit = (o: THREE.Object3D, y: number, z: number, off: number) => {
        lie(o, [s * ON.side(y, z), y, z], off);
        o.position.x -= hinge[0];
        o.position.z -= hinge[2];
      };
      fit(rbox(0.13, 0.034, 0.016, 0.006, PAL.chrome, 0, 0, 0, d, 'doorHandle'), 0.809, -0.378, 0.006); // the pull handle at the back
      fit(rbox(0.11, 0.016, 0.004, 0.002, PAL.black, 0, 0, 0, d), 0.804, -0.378, 0.0145); // the slot your fingers go in
      fit(add(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12).rotateX(Math.PI / 2), PAL.chrome, d), 0.779, -0.481, 0.0045); // the lock
      // The mirror: a square chrome housing on a short stalk at the front of the door, on the door (so it swings with it).
      const mirror = new THREE.Group();
      mirror.name = 'mirror';
      mirror.userData.keep = true;
      mirror.position.set(s * (0.752 - D.x), 0.945, 0.47 - D.hinge);
      rbox(0.145, 0.1, 0.045, 0.016, PAL.chrome, 0, 0, 0, mirror); // the housing
      rbox(0.128, 0.084, 0.004, 0.003, PAL.glass, 0, 0, -0.0245, mirror, 'mirrorGlass'); // and its glass, facing back
      tube([-s * 0.02, -0.04, 0], [-s * 0.045, -0.085, 0.01], 0.012, PAL.chrome, mirror, 8); // the stalk
      const foot = add(new THREE.CylinderGeometry(0.026, 0.03, 0.012, 14).rotateX(Math.PI / 2), PAL.chrome, mirror); // and its foot on the door
      lie(foot, [s * ON.side(0.857, 0.48), 0.857, 0.48], 0.0075);
      foot.position.sub(new THREE.Vector3(s * 0.752, 0.945, 0.47));
      // Inside: the painted door up to its window, and the vinyl card on it, the paint showing all round.
      const board = innerBoard(CAB.door.from - 0.004, D.hinge - 0.03, 0.326);
      const card = buildDoorCard(CAB.door, { mats: { card: trim.vinyl, black: INNER, bright: PAL.chrome }, side: s > 0 ? 1 : -1, fine: !passing });
      for (const o of [new THREE.Mesh(s > 0 ? board : mirrorX(board), paint), card]) {
        o.position.set(-hinge[0], 0, -hinge[2]);
        d.add(o);
      }
      add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.034, 8), PAL.black, d).position.set(s * 0.69 - hinge[0], 0.9, -0.4 - hinge[2]); // the lock button, at the back of the sill
      mergeStatic(d);
      mergeUpholstery(d, [trim.vinyl]);
      d.add(mirror);
      root.add(d);
    }
  }

  /** The painted inside of a side of the car below its window, from z to z: up from `foot` in the cards' plane and over to the glass. The left's. */
  function innerBoard(z0: number, z1: number, foot: number) {
    const face = CAB.door.x + 0.0135; // behind the card, clear of the door's own turned-in edge
    return skinRings(Array.from({ length: 9 }, (_, i) => z0 + ((z1 - z0) * i) / 8).map((z) => {
      const x = Math.min(face, ON.side(0.862, z) - 0.02, ON.side(Math.max(foot, 0.5), z) - 0.02); // drawn in with the tail at the back
      const row: Vec3[] = [[x, foot, z], [x, 0.862, z], [x + 0.001, 0.877, z], [x + 0.004, 0.885, z], [Math.max(x + 0.005, ON.side(0.888, z) - 0.012), 0.888, z]];
      return row.map(([px, y]): Vec3 => [px, y, Math.max(z, -1.685 + (y - 0.8) * 0.45)]); // its back end leant with the hatch's edge, so it never shows past it
    }), { crease: 0.9, flip: true });
  }

  // The windscreen in its rubber, the roof and its lining, the rear quarter windows. The side glass in front of the B pillar is the doors'.
  function addGlasshouse() {
    const P = finchPanels();
    put(P.roof, paint, root, 'roof');
    // The headlining: under the roof, and down over its edge each side to the window rubbers.
    const lining = put(P.lining, trim.lining);
    boxUv(lining.geometry, 'vinyl');
    litFromWindows(lining);
    const rubberTop: readonly (readonly [number, number])[] = [[0.16, 1.262], [-0.499, 1.28], [-0.553, 1.283], [-1.2, 1.273]]; // the top of the windows, run on straight past their corners
    const between = (line: readonly (readonly [number, number])[], z: number) => {
      const k = Math.min(line.length - 1, Math.max(1, line.findIndex(([at]) => at <= z)));
      const [[z0, y0], [z1, y1]] = [line[k - 1], line[k]];
      return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
    };
    const [CANT_FROM, CANT_TO] = [0.135, -1.148];
    const IN = 0.494; // where it leaves the roof's lining
    const edge: Vec3[] = []; // its lower edge, which the black seal runs along
    const cant = skinRings(Array.from({ length: 27 }, (_, i) => (CANT_FROM + CANT_TO) / 2 + ((CANT_FROM - CANT_TO) / 2) * Math.cos((i * Math.PI) / 26)).map((z): Vec3[] => {
      const eave = between(FINCH_LINES.gutter, z);
      const t = Math.min(1, Math.min(CANT_FROM - z, z - CANT_TO) / 0.2); // 0 at each end, where it runs out at the roof's own edge, to 1
      const low = eave - 0.013 + (between(rubberTop, z) + 0.0085 - (eave - 0.013)) * t * t * (3 - 2 * t);
      const k = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t * 4)) ** 2)); // and curves in at each end to the lining's own corner, over the post
      const out = (p: Vec3): Vec3 => [IN + (p[0] - IN) * k, ON.top(IN, z) - 0.021 + (p[1] - ON.top(IN, z) + 0.021) * k, z];
      edge.push(out([ON.side(low, z) - 0.024, low, z]));
      return [[IN, ON.top(IN, z) - 0.021, z], out([ON.side(eave, z) - 0.018, eave - 0.004, z]), edge[edge.length - 1]];
    }), { crease: 1.2 });
    for (const g of [cant, mirrorX(cant.clone())]) litFromWindows(mesh(boxUv(g, 'vinyl'), trim.lining, root));
    for (const s of [-1, 1]) mesh(sweepGeometry(edge.map(([x, y, z]) => new THREE.Vector3(s * x, y, z)), 0.0055, { radial: 6 }), INNER, root);
    put(P.screenGlass, PAL.glass);
    put(P.screenRubber, PAL.black);
    put(P.cowl, INNER);
    pair(P.quarterGlass, PAL.glass, 'quarterGlass');
    pair(P.quarterRubber, PAL.black);
    for (const x of [-0.27, 0.27]) { // the sun visors, padded, folded up against the lining over the screen, each on its black pivot
      const visor = add(boxUv(paddedSlab(0.36, 0.14, 0.032, 0.015).rotateX(Math.PI / 2 + 0.13), 'vinyl'), trim.lining, root);
      visor.position.set(x, 1.276, 0.08);
      litFromWindows(visor, LIT_FACING, 0.4); // with some of its own shape in it, or it would not show against the lining
      rbox(0.03, 0.02, 0.018, 0.006, INNER, x + Math.sign(x) * 0.17, 1.272, 0.146, root);
    }
    if (!passing) for (const [s, z] of [[1, -0.13], [1, -0.78], [-1, -0.78]]) { // the grab handles over the windows, all but the driver's
      const bar = [[0.506, 1.314, -0.095], [0.49, 1.297, -0.088], [0.479, 1.29, -0.066], [0.479, 1.29, 0.066], [0.49, 1.297, 0.088], [0.506, 1.314, 0.095]];
      mesh(sweepGeometry(bar.map(([x, y, dz]) => new THREE.Vector3(s * x, y, z + dz)), 0.0075, { radial: 8 }), INNER, root);
      for (const dz of [-0.092, 0.092]) rbox(0.022, 0.01, 0.026, 0.004, INNER, s * 0.502, 1.312, z + dz, root); // its feet on the lining
    }
    // The wipers, their spindles in the scuttle, each lying on the glass where it sweeps.
    for (const [x, y, z, tilt, turn] of [[-0.464, 0.913, 0.734, -0.95, -0.16], [0.09, 0.927, 0.756, -0.93, 0.14]]) {
      const wiper = buildWiper({ len: 0.5, mats: { arm: PAL.black } });
      wiper.position.set(x, y, z);
      wiper.rotation.order = 'YXZ';
      wiper.rotation.set(tilt, turn, 0.06); // the way that keeps the whole blade 5 to 36 mm off the bowed glass right through its sweep
      root.add(markWiper(wiper, 1.85)); // sweeping up from the foot of the screen, past upright (#103)
    }
    // Where the rain lands: one flat pane, laid through the bow of the glass: a centimetre or two in front of it before the
    // front seats and as much behind it in the middle.
    const at = (y: number) => ON.onto([0.27, y, 0.8], [0, 0, 1]);
    const [foot, top] = [at(0.935), at(1.285)];
    addRainGlassBetween(root, { foot: [foot[2], foot[1]], top: [top[2], top[1]], halfFoot: 0.6, halfTop: 0.47 });
    // The rear-view mirror: silvered glass (mirrorView.ts draws what it sees on its back face) let in to a rounded black shell, on a cranked stalk up to its foot over the screen.
    add(paddedSlab(0.194, 0.045, 0.015, 0.004), PAL.chrome, root, 'mirrorGlass').position.set(0, 1.2, 0.1632);
    add(paddedSlab(0.22, 0.068, 0.024, 0.024), INNER, root).position.set(0, 1.2, 0.1765);
    tube([0, 1.205, 0.186], [0, 1.262, 0.212], 0.007, INNER, root, 8);
    tube([0, 1.26, 0.212], [0, 1.284, 0.188], 0.007, INNER, root, 8);
    rbox(0.05, 0.012, 0.04, 0.005, INNER, 0, 1.283, 0.183, root);
  }

  // The hatch: a group hinged along the roof's rear edge (the origin is the hinge): the skin's panel, its glass in the rubber, the lock, the rear wiper,
  // the maker's oval and the plate; two gas struts joining it to the body. The tail lamps stay on the body's corners, as the real one's do.
  function addHatch() {
    const P = finchPanels();
    const hatch = new THREE.Group();
    hatch.name = 'hatch';
    hatch.userData.keep = true;
    hatch.position.set(0, yr, zr);
    hatch.userData.mudRest = [0, yr, zr];
    const hinge = [0, yr, zr];
    const fit = (o: THREE.Object3D, x: number, y: number, off: number) => {
      lie(o, [x, y, ON.onto([Math.abs(x), y, ON.end(x, y, -1)], [0, 0, -1])[2]], off);
      o.position.y -= yr;
      o.position.z -= zr;
    };
    put(P.hatch, paint, hatch, undefined, hinge);
    put(P.hatchInner, paint, hatch, undefined, hinge);
    put(P.hatchGlass, PAL.glass, hatch, undefined, hinge);
    put(P.hatchRubber, PAL.black, hatch, undefined, hinge);
    fit(add(new THREE.CylinderGeometry(0.02, 0.023, 0.016, 16).rotateX(Math.PI / 2), PAL.chrome, hatch, 'hatchHandle'), 0, 0.805, 0.005); // the lock you press to lift it
    fit(rbox(0.004, 0.018, 0.004, 0.001, PAL.black, 0, 0, 0, hatch), 0, 0.805, 0.0135);
    rbox(0.09, 0.05, 0.03, 0.008, PAL.black, 0, 0.6 - yr, -1.715 - zr, hatch); // its catch, in the middle of its inner foot
    // The rear wiper on the glass, spindle at its foot in the middle.
    const rw = buildWiper({ len: 0.34, mats: { arm: PAL.black } });
    lie(rw, ON.onto([0, 0.93, -1.67]), 0.004);
    rw.rotation.z = 0.08;
    rw.position.y -= yr;
    rw.position.z -= zr;
    hatch.add(rw);
    // The number plate below the lock (white at the front, yellow at the back: a 1979 car) and the maker's oval on the right.
    fit(plate(reg ?? c.plate, '#e8c51c', hatch, { x: 0, y: 0, z: 0, facing: 1 }), 0, 0.678, 0.006);
    fit(makersOval(hatch, 0.08, 0.034), -0.486, 0.706, 0.004);
    root.add(hatch);
    // The struts: a body end low on each C pillar's inside, aimed at a hatch end beside its glass (stretched and turned by poseFinchHatch).
    for (const s of [-1, 1]) {
      const strut = new THREE.Group();
      strut.name = s > 0 ? 'hatchStrutLeft' : 'hatchStrutRight';
      strut.userData.keep = true;
      strut.position.set(s * 0.585, 0.98, -1.42);
      const end = ON.onto([0.523, 1.13, -1.38], [0, 0, -1]); // on the frame down the side of the hatch's glass
      strut.userData.hatchEnd = [s * 0.523, end[1] - yr, end[2] + 0.034 - zr];
      rbox(0.022, 0.036, 0.034, 0.006, PAL.black, s * 0.523, end[1] - yr, end[2] + 0.02 - zr, hatch); // the bracket it is pinned to, and the one on the pillar
      rbox(0.05, 0.03, 0.03, 0.006, PAL.black, s * 0.606, 0.98, -1.42, root);
      add(new THREE.CylinderGeometry(0.0042, 0.0042, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), PAL.chrome, strut);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.56, 12).rotateX(Math.PI / 2).translate(0, 0, 0.28), PAL.steel, strut); // the cylinder, the rod running out of it
      root.add(strut);
    }
    poseFinchHatch(quad, 0);
  }

  /** The maker's blue oval (Thorne, not a real maker's), `w` by `h`. */
  function makersOval(parent: THREE.Object3D, w: number, h: number) {
    return label(w, h, 800, (g, Wd, H) => {
      g.fillStyle = '#c9ccd0';
      g.beginPath();
      g.ellipse(Wd / 2, H / 2, Wd / 2, H / 2, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#16346a';
      g.beginPath();
      g.ellipse(Wd / 2, H / 2, Wd * 0.46, H * 0.41, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f4f4f4';
      fitText(g, 'Thorne', Wd / 2, H / 2 + H * 0.04, H * 0.46, Wd * 0.72);
    }, parent);
  }

  // The nose: the bonnet, the slot vents in the scuttle behind it, a black slatted grille between two square headlamps with their indicators under, the
  // chrome bumper with its black strip, the plate on the valance and Amy's L plate.
  function addFrontEnd() {
    const P = finchPanels();
    // The bonnet lifts from a hinge a hand's width ahead of the screen (engineBay.js, #921): the scuttle behind it, with the vents, stays put.
    buildCarBonnet(root, 'finch', {
      skin: (on) => { put(P.bonnet, paint, on, 'bonnetSkin'); },
      upperAt: bonnetAt, t: 0.035, paint, rail: INNER_WING - 0.03, nose: c.nose, slam: { y: 0.745, z: 1.63 },
    });
    // The vents: two rows of slots either side of the middle, dark, each across the slope of the scuttle.
    for (const s of [-1, 1]) {
      for (const [x0, n] of [[0.05, 9], [0.27, 8]]) {
        for (let i = 0; i < n; i++) {
          const x = x0 + i * 0.02;
          lie(add(new THREE.PlaneGeometry(0.009, 0.034), PAL.black, root), [s * x, ON.onto([x, 0.95, FINCH_VENT_Z], [0, 1, 0])[1], FINCH_VENT_Z], 0.0015);
        }
      }
    }
    put(P.face, PAL.grille); // the dark behind the grille and the lamps
    put(P.faceWall, PAL.black);
    put(P.slats, PAL.black);
    put(P.slatEdges, PAL.chrome);
    makersOval(root, 0.088, 0.038).position.set(0, 0.64, ON.end(0, 0.64, 1) + 0.006);
    for (const piece of [P.headlamp, mirrored(P.headlamp)]) add(fluteLens(panelGeometry(piece), lensMat), lensMat, root);
    pair(P.indicator, PAL.amber);
    put(P.frontBumper, PAL.chrome);
    put(P.frontInsert, PAL.black);
    const front = plate(reg ?? c.plate, '#ece9de', root, { x: 0, y: 0, z: 0, facing: 1 });
    lie(front, [0, 0.4, ON.end(0, 0.4, 1)], 0.008);
    // Amy's L plate, taped on the bumper beside the number plate.
    const lp = buildLPlate();
    lp.visible = true;
    lp.position.set(-0.42, 0.44, FINCH_TRIM.bumper.front + 0.004);
    lp.userData.keep = true;
    lp.name = 'finchLPlate'; // hidden once Amy has passed her test (npc/drivingTestFeature.ts)
    root.add(lp);
  }

  // The tail: the lamps in the body's corners either side of the hatch, the reversing lamp in the valance, the bumper, the cargo sill with its seal,
  // the L plate, the exhaust.
  function addRear() {
    const P = finchPanels();
    pair(P.tailRed, tailMat);
    pair(P.tailAmber, PAL.amber);
    const L = FINCH_TRIM.tailLamp;
    for (const s of [-1, 1]) boxUv(rbox(0.066, L.top - L.foot - 0.004, 0.044, 0.018, trim.dash, s * 0.629, (L.top + L.foot) / 2, -1.688, root, 'tailLampBody').geometry, 'plastic'); // its back, in the boot
    lie(rbox(0.13, 0.056, 0.016, 0.004, PAL.smoke, 0, 0, 0, root), [0, 0.413, ON.end(0, 0.413, -1)], 0.003);
    put(P.rearBumper, PAL.chrome);
    put(P.rearInsert, PAL.black);
    rbox(1.25, 0.03, 0.05, 0.01, PAL.black, 0, FINCH_HATCH.foot - 0.022, c.tail + 0.072, root); // the cargo sill's rubber seal
    const lp = buildLPlate();
    lp.visible = true;
    lp.position.set(0.42, 0.44, FINCH_TRIM.bumper.rear - 0.004);
    lp.rotation.y = Math.PI;
    lp.userData.keep = true;
    lp.name = 'finchLPlate'; // hidden once Amy has passed her test (npc/drivingTestFeature.ts)
    root.add(lp);
    tube([-0.4, 0.22, -0.6], [-0.45, 0.22, EXHAUST_END], 0.022, PAL.rust, root, 6); // the exhaust, a plain pipe under the back
    // The exhaust jobs by hand (#1463): the joint where it comes out from under the floor, and the back box's place along it.
    partMark(root, 'exhaustJoint', -0.4, 0.22, -0.6);
    partMark(root, 'silencer', -0.43, 0.22, -1.12);
  }

  // A front seat (detail/carSeats.ts), its cushion where you sit and its back on the hinge the game tips it by.
  function frontSeat(name: string, seat: Seat) {
    const { cushion, back } = buildFrontSeat(CAB.seat, { mats: { ...seatMats, metal: SEAT_STEEL, black: INNER }, door: seat.x > 0 ? 1 : -1, fine: !passing });
    const hinge = [seat.x, seat.y - 0.04, seat.z - 0.13];
    cushion.position.set(hinge[0], hinge[1] - CAB.seat.hinge[0], hinge[2] - CAB.seat.hinge[1]);
    back.name = `seatBack_${name}`;
    back.position.set(hinge[0], hinge[1], hinge[2]);
    root.add(cushion, back);
  }

  // The floor and the bulkhead, the wheel arches, the dash with its cluster and its middle, the trim at the sides, the seats and the boot.
  function addInterior() {
    const carpet = (w: number, h: number, d: number, x: number, y: number, z: number) => mesh(boxUv(new THREE.BoxGeometry(w, h, d).translate(x, y, z), 'carpet'), trim.floor, root);
    const front = zs - 0.1;
    carpet(FLOOR_W - 0.1, 0.03, front + 0.75, 0, CAR_FLOOR_TOP - 0.015, (front - 0.75) / 2);
    carpet(1.12, 0.03, -0.75 + 1.42, 0, CAR_FLOOR_TOP - 0.015, (-0.75 - 1.42) / 2);
    carpet(FLOOR_W - 0.1, 0.5, 0.04, 0, 0.5, zs - 0.06); // the bulkhead, carpeted like the floor
    // The carpet up over the tunnel, with a bound seam down each side of it, and the heel mat let in to it for the driver.
    const hump = (z: number, h: number) => [[-0.14, 0], [-0.112, 0.14], [-0.096, 0.6], [-0.074, 0.93], [0, 1], [0.074, 0.93], [0.096, 0.6], [0.112, 0.14], [0.14, 0]].map(([x, t]): Vec3 => [x, CAR_FLOOR_TOP - 0.002 + h * t, z]);
    mesh(trimScale(skinRings([hump(front, 0.15), hump(0.3, 0.125), hump(0, 0.092), hump(-0.5, 0.088), hump(-0.72, 0.03), hump(-0.78, 0)], { crease: 1 }), 'carpet'), trim.floor, root);
    if (!passing) {
      for (const s of [-1, 1]) boxUv(tube([s * 0.142, CAR_FLOOR_TOP + 0.001, front], [s * 0.142, CAR_FLOOR_TOP + 0.001, -0.74], 0.0045, trim.dash, root, 6).geometry, 'plastic');
      rbox(0.36, 0.006, 0.36, 0.003, trim.dash, c.seats.driver.x, CAR_FLOOR_TOP + 0.002, 0.16, root);
      for (let i = 0; i < 9; i++) rbox(0.3, 0.016, 0.008, 0.001, trim.dash, c.seats.driver.x, CAR_FLOOR_TOP + 0.001, 0.02 + i * 0.035, root);
    }
    // The wheel arches, round over the back tyres, black, beside the bench and on in to the boot.
    const { x: ax, r: ar } = CAB.arch;
    for (const s of [-1, 1]) {
      const ring = (x: number, r: number) => Array.from({ length: 25 }, (_, i): Vec3 => [x, Math.max(CAR_FLOOR_TOP, FINCH_ARCH.y + r * Math.sin((i * Math.PI) / 24)), FINCH_ARCH.rear + r * Math.cos((i * Math.PI) / 24)]);
      const lip = ring(ax, ar - 0.016);
      const arch = mergeTrim([skinRings([ring(0.668, ar), ring(ax + 0.014, ar), ring(ax + 0.004, ar - 0.005), lip], { crease: 0.9 }), capRing(lip, [-1, 0, 0])]);
      mesh(trimScale(s > 0 ? arch : mirrorX(arch), 'plastic'), trim.dash, root);
      const board = innerBoard(-1.685, -0.565, 0.5);
      mesh(s > 0 ? board : mirrorX(board), paint, root);
      root.add(buildDoorCard(CAB.quarter, { mats: { card: trim.vinyl, black: INNER, bright: PAL.chrome }, side: s > 0 ? 1 : -1, fine: !passing }));
    }
    // The dash: one black moulding across, with its open tray, the shelf under it on the passenger's side, and the hood standing out of it round the dials.
    const FACE = 0.36; // the dash's face, which what is on it is let in to
    const moulding = buildDashMoulding(CAB.dash, trim.dash);
    trimScale(moulding.geometry, 'plastic');
    root.add(moulding);
    for (const n of CAB.blocks) {
      const block = buildDashBlock(n, trim.dash);
      trimScale(block.geometry, 'plastic');
      root.add(block);
    }
    const hood = buildDashHood(CAB.hood, trim.dash);
    trimScale(hood.geometry, 'plastic');
    hood.position.x = c.seats.driver.x;
    root.add(hood);
    const { y: sy, h: sh, z: sz } = CAB.strip; // the pale strip, along the passenger's side to the hood and again in the driver's corner
    for (const [x0, x1] of [[-0.128, 0.648], [-0.648, -0.578]]) {
      rbox(x1 - x0, sh, 0.006, 0.001, trim.pale, (x0 + x1) / 2, sy, sz - 0.0052, root);
      rbox(x1 - x0 + 0.006, sh + 0.008, 0.006, 0.001, INNER, (x0 + x1) / 2, sy, sz - 0.0014, root); // in its thin black edge
    }
    for (const s of [-1, 1]) boxUv(rbox(0.075, 0.52, 0.012, 0.004, trim.dash, s * 0.665, 0.61, 0.606, root).geometry, 'plastic'); // from the dash's end out to the door post, seen with the door open
    if (!passing) {
      for (const s of [-1, 1]) { // the square vents at the ends, slatted, and the slots along the top for the screen
        const vent = new THREE.Group();
        vent.position.set(s * 0.614, 0.81, 0.3825);
        vent.rotation.x = 0.31;
        rbox(0.066, 0.108, 0.012, 0.004, INNER, 0, 0, 0, vent);
        rbox(0.052, 0.082, 0.004, 0.001, PAL.under, 0, 0.007, -0.0055, vent);
        for (let i = 0; i < 6; i++) rbox(0.052, 0.003, 0.012, 0.001, INNER, 0, -0.026 + i * 0.0132, -0.0085, vent).rotation.x = 0.5;
        rbox(0.004, 0.08, 0.008, 0.001, INNER, 0, 0.007, -0.0105, vent);
        rbox(0.008, 0.016, 0.01, 0.002, PAL.steel, 0, 0.007, -0.0145, vent); // the tab in the middle
        rbox(0.05, 0.011, 0.008, 0.003, PAL.steel, 0, -0.044, -0.0055, vent); // and the wheel that shuts it
        root.add(vent);
        rbox(0.3, 0.004, 0.02, 0.001, PAL.under, s * 0.36, 0.888, 0.628, root);
        for (let i = 0; i < 9; i++) rbox(0.003, 0.005, 0.02, 0.001, INNER, s * (0.23 + i * 0.0325), 0.8885, 0.628, root);
      }
    }
    const dash = buildDash('finch');
    dash.group.position.set(c.seats.driver.x, ys - 0.05, zs - 0.36);
    dash.group.rotation.x = 0.3;
    dash.group.scale.setScalar(CAB.dials);
    dash.group.userData.keep = true;
    inside.add(dash.group);
    quad.userData.dash = dash;
    quad.userData.metalBody = true;
    quad.userData.podMount = null;
    // The middle of the dash, under the strip: the cassette radio (the shared piece), a bank of rockers and the heater's sliders with their red line, all let in to it.
    if (!passing) rbox(0.236, 0.062, 0.004, 0.002, PAL.under, 0, 0.653, FACE + 0.0085, root).rotation.x = -0.12;
    const radio = buildRadio('cassette', { w: 0.18, h: 0.05 });
    radio.position.set(0, 0.653, FACE + 0.005);
    radio.rotation.y = Math.PI;
    inside.add(radio);
    quad.userData.liveMaterials.push(radio.userData.faceMaterial);
    const ROCK_Z = FACE + 0.0155;
    const rockers: Record<string, THREE.Group | undefined> = {};
    const rocker = (x: number, y: number, name: string | null = null) => {
      rbox(0.04, 0.03, 0.006, 0.002, INNER, x, y, ROCK_Z, inside);
      if (!name) {
        const cap = rbox(0.03, 0.024, 0.012, 0.003, trim.dash, x, y, ROCK_Z - 0.006, inside);
        boxUv(cap.geometry, 'plastic');
        cap.rotation.x = -0.12;
        return;
      }
      const g = new THREE.Group();
      g.name = name;
      g.userData.keep = true;
      g.position.set(x, y, ROCK_Z - 0.006);
      add(boxUv(new THREE.BoxGeometry(0.03, 0.024, 0.012), 'plastic'), trim.dash, g);
      inside.add(g);
      rockers[name] = g;
    };
    const rockY = 0.604;
    [-0.052, -0.006, 0.04, 0.086].forEach((x, i) => rocker(x, rockY, i === 3 ? 'rockerRadio' : null)); // fog, heated rear screen, fan: for show; the last is the radio's
    const hz = addHazardSwitch(inside, -0.1, rockY, ROCK_Z - 0.003, { plate: false, w: 0.03, h: 0.024 }); // the hazard rocker, first on the bank
    hz.rotation.y = Math.PI;
    // What the rockers and the stalks are for, white on one sheet: the fog lamp, the heated rear window, the fan, the headlamp and the arrows.
    const marks = label(0.23, 0.018, 3000, drawSwitchMarks, inside);
    uvAcross(marks.geometry, 0, 0.6);
    marks.position.set(-0.006, rockY, ROCK_Z - 0.0136);
    marks.rotation.set(-0.12, Math.PI, 0);
    marks.scale.x = 0.6;
    quad.userData.switchMarks = marks.material;
    rbox(0.2, 0.034, 0.004, 0.002, PAL.under, 0, 0.564, FACE + 0.0235, inside); // the heater's panel: two slots, their sliders, and its red line
    for (const [y, x] of [[0.577, 0.05], [0.5665, -0.03]]) {
      rbox(0.17, 0.003, 0.002, 0.001, INNER, 0, y, FACE + 0.021, inside);
      boxUv(rbox(0.014, 0.01, 0.012, 0.003, trim.dash, x, y, FACE + 0.016, inside).geometry, 'plastic');
    }
    rbox(0.08, 0.0022, 0.002, 0.0005, tailMat, 0.045, 0.583, FACE + 0.021, inside);
    const podUpdate = dash.update;
    dash.update = (state: DashState) => { // the pod's own update, then the radio and its rocker follow the radio
      podUpdate(state);
      radio.userData.setPower(!!state.radioOn && !!state.ignition);
      const g = rockers.rockerRadio;
      if (g) g.rotation.x += ((state.radioOn ? 0.15 : -0.15) - g.rotation.x) * 0.5;
    };
    // Amy's road atlas, on the rear seat.
    // The atlas: a thin book lying on the rear seat with a cover (blue, with its title and a map's lines), its back edge short of the glass.
    const atlas = label(0.22, 0.28, 700, (g, Wd, H) => {
      g.fillStyle = '#1f4f98';
      g.fillRect(0, 0, Wd, H);
      g.fillStyle = '#f2e9b8';
      g.fillRect(Wd * 0.08, H * 0.1, Wd * 0.84, H * 0.3);
      g.fillStyle = '#17306a';
      fitText(g, 'ROAD ATLAS', Wd / 2, H * 0.2, H * 0.1, Wd * 0.74);
      fitText(g, 'OF BRITAIN', Wd / 2, H * 0.31, H * 0.09, Wd * 0.66);
      g.strokeStyle = '#e8d16a';
      g.lineWidth = Math.max(1, Wd * 0.012);
      g.beginPath();
      g.moveTo(Wd * 0.08, H * 0.9);
      g.lineTo(Wd * 0.4, H * 0.62);
      g.lineTo(Wd * 0.62, H * 0.74);
      g.lineTo(Wd * 0.92, H * 0.5);
      g.moveTo(Wd * 0.3, H * 0.95);
      g.lineTo(Wd * 0.55, H * 0.6);
      g.stroke();
    }, inside);
    if (atlas.material instanceof THREE.Material) atlas.material.transparent = false; // opaque, and 4 mm above its book's top, so it never fights it or drops out
    atlas.rotation.x = -Math.PI / 2;
    atlas.rotation.z = 0.2;
    const seatTop = BENCH_Y + 0.004; // the rear cushion's top, a little over it where it bows
    atlas.position.set(0.3, seatTop + 0.01 + 0.015 + 0.004, -0.98);
    rbox(0.22, 0.015, 0.28, 0.003, INNER, 0.3, seatTop + 0.01 + 0.0075, -0.98, inside).rotation.y = -0.2; // its pages, lying on the rear seat
    quad.userData.liveMaterials.push(atlas.material); // (the cover is left to the mud coat alone: it stays as drawn)

    for (const [name, seat] of Object.entries(c.seats)) frontSeat(name, seat);
    // The back seat: one bench shaped for two, in the same cloth, on its black box.
    const bench = buildRearBench(CAB.bench, { mats: seatMats, fine: !passing });
    bench.position.set(0, BENCH_Y, c.rear.rearLeft.z - 0.11);
    root.add(bench);
    boxUv(rbox(1.02, BENCH_Y - 0.1 - CAR_FLOOR_TOP, 0.38, 0.01, trim.dash, 0, (BENCH_Y - 0.1 + CAR_FLOOR_TOP) / 2, c.rear.rearLeft.z + 0.11, root).geometry, 'plastic');
    // What you see of it from the boot: a black board on the back of the backrest.
    const seatBoard = new THREE.Group();
    seatBoard.position.set(0, 0.205, -CAB.bench.back.thick[1] - 0.034).applyAxisAngle(new THREE.Vector3(1, 0, 0), -CAB.bench.lean);
    seatBoard.rotation.x = -CAB.bench.lean;
    bench.add(seatBoard);
    for (const o of [rbox(1.02, 0.4, 0.008, 0.003, trim.dash, 0, 0, 0, seatBoard), ...Array.from({ length: passing ? 0 : 13 }, (_, i) => rbox(0.03, 0.34, 0.008, 0.003, trim.dash, -0.45 + i * 0.075, 0, -0.005, seatBoard))]) boxUv(o.geometry, 'plastic'); // its ribs pressed in it
    // (no parcel shelf: it sat above the seat backs; the boot is open to the cabin under the glass)
    const UNDER = 0.44; // no lower than the skirt under the bumper
    const back0 = -1.72; // the boot's floor ends at the tail panel's inside
    carpet(1.34, 0.03, -1.42 - back0, 0, FINCH_BOOT.floor, (back0 - 1.42) / 2); // the boot floor, the width of the boot behind the tyres (their rear edge is at z -1.415): there was a gap either side of it
    rbox(1.3, FINCH_BOOT.floor - UNDER, -1.42 + 1.69, 0.01, PAL.under, 0, (FINCH_BOOT.floor + UNDER) / 2, (-1.69 - 1.42) / 2, root); // the solid block under it, so nothing underneath shows
    rbox(1.1, FINCH_BOOT.floor - CAR_FLOOR_TOP + 0.02, 0.03, 0.005, PAL.under, 0, (FINCH_BOOT.floor + CAR_FLOOR_TOP - 0.03) / 2, -1.411, root); // the step up from the cabin's floor to the boot's
    // The boot's side trim, from the arch back to the lamp, its top edge turned over to the painted side.
    const bootSide = boxUv(skinRings([-1.66, -1.6, -1.5, -1.394].map((z): Vec3[] => {
      const x = Math.min(0.655, ON.side(0.862, z) - 0.026); // 3 to 6 mm in front of the painted board right to its end
      return [[x, FINCH_BOOT.floor - 0.01, z], [x, 0.81, z], [x + 0.004, 0.817, z], [x + 0.012, 0.82, z]];
    }), { crease: 0.9, flip: true }), 'plastic');
    for (const g of [bootSide, mirrorX(bootSide.clone())]) mesh(g, trim.dash, root);
    // The belts: the kit's, hanging from the B pillar (front) and the quarter (back) and tucked to a buckle by each seat.
    const outer = W / 2 - 0.1;
    const belt = (name: string, seat: Seat, out: number, inn: number, postZ: number, outTop: number, topY = seat.y + 0.68, lowOut = out, lowY = seat.y + 0.12, lowZ = postZ) => {
      const lapOnly = false;
      const hip = [seat.x, seat.y - 0.05, seat.z - 0.12];
      inside.add(buildSeatBelt(name, { top: [outTop, topY, postZ], low: [lowOut, lowY, lowZ], buckle: [inn, seat.y + 0.03, seat.z - 0.08], hip, lapOnly, mats: { webbing, plastic: INNER } }));
    };
    // The front belts: the loop on the inside of the B pillar (the pillar leans in as it goes up, so x is the glasshouse's half width at the loop's height less
    // the pillar's radius), the reel low on the quarter panel's inner face just behind the door.
    // The D-loops a few centimetres over a sitter's shoulder (her shoulder is about 0.52 m over the seat's point), so a worn belt lies
    // on it from the loop rather than passing over it (#305: they were 0.72 m up at the front, 0.6 m at the back).
    const LOOP_UP = 0.58;
    const POST = -0.525; // the B pillar's middle at the loops' height
    const at = (y: number, z: number, off: number) => ON.onto([1, y, z], [1, 0, 0])[0] - off;
    const frontTop = (seat: Seat) => at(seat.y + LOOP_UP, POST, 0.05);
    const reelX = 0.65; // on the face of the trim, so the strap runs down to it in one piece
    const REEL = -0.58; // the front reels, clear of the door's thickness as it shuts
    belt('driver', c.seats.driver, -outer, -0.12, POST, -frontTop(c.seats.driver), c.seats.driver.y + LOOP_UP, -reelX, 0.62, REEL);
    belt('left', c.seats.left, outer, 0.12, POST, frontTop(c.seats.left), c.seats.left.y + LOOP_UP, reelX, 0.62, REEL);
    // The back belts: the loop on the C pillar's inner face (the panel is about z -1.25 at that height), the reel on the quarter's inner face above the arch.
    const rearTop = (seat: Seat) => at(seat.y + LOOP_UP, -1.25, 0.05);
    belt('rearLeft', c.rear.rearLeft, outer, 0.1, -1.25, rearTop(c.rear.rearLeft), c.rear.rearLeft.y + LOOP_UP, reelX - 0.012, 0.74);
    belt('rearRight', c.rear.rearRight, -outer, -0.1, -1.25, -rearTop(c.rear.rearRight), c.rear.rearRight.y + LOOP_UP, -reelX + 0.012, 0.74);
  }

  // The steering wheel and its column, the gear lever, the handbrake, the pedals and the choke.
  function addControls() {
    const face = zs - 0.32;
    // The column in its deep black shroud, a stalk to its left and two to its right: the wipers', and the lights' over it.
    const wheel = addSteeringColumn({ quad, root, c, face, black: INNER, shroud: { size: [0.1, 0.3, 0.1], mat: INNER }, modern: true, key: { at: [-0.0515, 0.105, 0.0], turn: Math.PI / 2 } }); // the key on the driver's right, the door's side
    const column = wheel.parent;
    if (column && !passing) {
      const lights = new THREE.Group();
      lights.position.set(0, c.wheelOut - 0.088, 0.016); // far enough down the column for the wipers' to pass over it as it is turned up
      lights.rotation.y = 0.15;
      tube([0, 0, 0], [-0.13, 0, 0], 0.0062, INNER, lights, 8);
      add(paddedSlab(0.056, 0.027, 0.012, 0.018).rotateX(Math.PI / 2), INNER, lights).position.set(-0.15, 0, 0);
      const mark = new THREE.Mesh(uvAcross(new THREE.PlaneGeometry(0.046, 0.018), 0.6, 0.8), quad.userData.switchMarks);
      mark.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
      mark.position.set(-0.15, 0.0096, 0);
      lights.add(mark);
      column.getObjectByName('signalStalk')?.traverse((o) => { // the arrows off the same sheet: the shared ones are unlit, and shone at night
        if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshBasicMaterial)) return;
        o.geometry = uvAcross(new THREE.PlaneGeometry(0.046, 0.018).rotateX(-Math.PI / 2), 0.8, 1);
        o.material = quad.userData.switchMarks;
      });
      column.add(lights);
      mergeStatic(column);
    }
    // The wheel (detail/steeringWheel.ts): a fat rim, one broad moulding drooping to each side of a round middle, and the maker's oval on it.
    const rimR = 0.19;
    wheel.add(buildSteeringWheel({ r: rimR, style: 'broad', mats: { rim: trim.dash, boss: trim.dash, dark: PAL.under } }));
    wheel.traverse((o) => { if (o instanceof THREE.Mesh && o.material === trim.dash) boxUv(o.geometry, 'plastic'); }); // grained, as the dash is
    const hub = makersOval(wheel, 0.036, 0.0155);
    hub.position.set(0, 0.0152, 0);
    hub.rotation.set(-Math.PI / 2, 0, Math.PI);
    addGrips(wheel, rimR);
    // The gear lever on the floor between the seats, with its gaiter; the handbrake behind it.
    const gear = new THREE.Group();
    gear.name = 'gearLever';
    gear.userData.keep = true;
    gear.position.set(0, 0.36, zs - 0.62);
    tube([0, 0, 0], [0, 0.25, 0], 0.0065, INNER, gear, 8);
    add(new THREE.SphereGeometry(0.0235, 18, 12), PAL.grille, gear).position.set(0, 0.268, 0);
    inside.add(gear);
    // Its ribbed rubber gaiter: a wide foot on the carpet, four rings, and a collar round the lever.
    const rings = [[0.078, -0.024], [0.078, 0.001], [0.074, 0.005], [0.064, 0.006], [0.058, 0.009], [0.0645, 0.014], [0.0635, 0.02], [0.051, 0.022], [0.048, 0.025], [0.054, 0.03], [0.053, 0.036], [0.041, 0.038], [0.038, 0.041], [0.0435, 0.046], [0.042, 0.052], [0.031, 0.054], [0.028, 0.057], [0.032, 0.062], [0.03, 0.068], [0.02, 0.071], [0.0175, 0.09], [0.014, 0.094], [0.006, 0.095]];
    const gaiter = add(boxUv(new THREE.LatheGeometry(rings.map(([r, y]) => new THREE.Vector2(r * 0.87, y)), 28), 'plastic'), trim.dash, inside);
    gaiter.position.set(0, 0.3655 + Math.max(0, zs - 0.62) * 0.11, zs - 0.61); // stood square on the tunnel's carpet, which climbs to the front: level, its foot was half buried (and a centimetre on, so the lever comes up through its collar)
    gaiter.rotation.x = -0.11;
    const brake = buildHandbrake('slim', { mats: { plastic: INNER, greyPlastic: PAL.chrome } });
    brake.name = 'parkBrakeLever';
    brake.position.set(0, 0.405, c.seats.driver.z - 0.1);
    inside.add(brake);
    rbox(0.046, 0.05, 0.075, 0.012, INNER, 0, 0.392, c.seats.driver.z - 0.1, inside); // its foot on the tunnel, which it pivots in
    // The pedals, right-hand drive: the clutch next to the tunnel, the brake, the accelerator by the door; each on an arm from the bulkhead.
    addPedals(inside, { pivot: [0.62, 0.58], foot: [0.36, c.seats.driver.z + PEDAL_REACH], xs: [c.seats.driver.x + 0.17, c.seats.driver.x, c.seats.driver.x - 0.15], widths: [0.07, 0.07, 0.04], armMat: INNER, padMat: PAL.rubber, ribMat: INNER });
    // The choke: a pull knob in the dash face on the inside of the column, out on its cable towards you.
    const choke = new THREE.Group();
    choke.name = 'chokeKnob';
    choke.userData.keep = true;
    choke.position.set(-0.604, 0.688, 0.352); // low on the driver's right of the column, under the strip, where you see it past the rim
    choke.userData.baseZ = choke.position.z;
    tube([0, 0, 0.1], [0, 0, -0.03], 0.004, PAL.steel, choke, 6);
    add(new THREE.CylinderGeometry(0.0175, 0.0165, 0.024, 16).rotateX(Math.PI / 2), PAL.grille, choke).position.set(0, 0, -0.04);
    add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.002, 14).rotateX(Math.PI / 2), PAL.chrome, choke).position.set(0, 0, -0.0522); // its pale mark, so it shows on the black dash
    inside.add(choke);
    addStandIns(root, ['fuelTap', 'chokeLever']); // Quad poses these on a quad; a car has neither
  }

  mergeUpholstery(root, [trim.cloth, trim.plain, trim.vinyl, trim.floor, trim.dash, trim.lining]);

  function addAnchors() {
    addCarAnchors(root, c, [-0.45, 0.22, EXHAUST_END], CAR_FLOOR_TOP); // where the girls' feet go (#610, the back seats #1608): the floor and the pedals
  }

  return finishCar(quad, root, c, {
    wheels: layoutWheels,
    wheelFor: (w) => buildWheel(w, rimMat, passing ? 28 : 36),
    amber: PAL.amber,
    smoke: PAL.smoke,
    tailMat,
    clean: [trim.vinyl, trim.cloth, trim.plain, trim.floor, trim.dash, trim.lining, trim.pale, PAL.strap, INNER, SEAT_STEEL, webbing, ...bayMaterials()],
    casts: [paint, PAL.rubber, PAL.black, PAL.under, PAL.chrome],
    glass: PAL.glass,
  });
}

/** Lifts the hatch, 0 (shut) to 1 (swung up and back on its hinge), and stretches the two gas struts between the body and it. */
export const poseFinchHatch = (model: THREE.Object3D, open: number): void => poseCarHatch(model, open, FINCH_HATCH.open);
