import { addGaiterAndHandbrake, doorCard, doorGroup, addCarAnchors, addCarFloor, addGrips, addStandIns, addSteeringColumn, finishCar, carWheels, poseCarHatch, rbox, wheelBack } from './carShell.ts';
import * as THREE from 'three';
import { partMark } from './partMarks.ts';
import { PEDAL_REACH, CAR_FLOOR_TOP } from './footMarks.ts';
import { buildDash } from './dash.ts';
import type { DashState } from './dash.ts';
import type { CarWheel } from './carShell.ts';
import { addHazardSwitch } from './quadModel.ts';

type Seat = { x: number; y: number; z: number };
import { mergeStatic } from './quadGeometry.ts';
import { add, label, plate, fitText, canvasTexture, seeded, tube, axleCyl, addPedals } from './cabModel.ts';
import { buildLPlate } from './lPlateModel.ts';
import { treadTyre } from './detail/tread.ts';
import { buildRoadWheel } from './detail/roadWheels.ts';
import { fluteLens } from './detail/lamps.ts';
import { buildSeatBelt, webbingMaterial } from './detail/belts.ts';
import { buildWiper } from './detail/fittings.ts';
import { addRainGlassBetween, markGlass, markWiper } from './wiperModel.ts';
import { buildRadio } from './detail/radios.ts';
import { BAY, buildCarBonnet, buildCarBay, bayMaterials } from './engineBay.ts';
import { FINCH_BODY, FINCH_DOOR, FINCH_HATCH, FINCH_BOOT, FINCH_TYRE_W, FINCH_RIDE_LIFT, FINCH_ARCH, FINCH_TRIM, FINCH_VENT_Z } from './finchBody.ts';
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
const DASH_W = 1.31; // and the dash between the doors
const EXHAUST_END = -1.7;

// The front seats' frames stand on the floor's top (0.275), a few mm into it: they reached 9 cm through it and showed under the car (#612).
const SEAT_FOOT = 0.265;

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

/** The inside: brown vinyl with check cloth, the 70s way (Jamie), made when a Finch is built (they need a canvas). */
function trimMaterials() {
  const grain = (g: CanvasRenderingContext2D, w: number, h: number, rand: () => number, n = 900) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,230,200,0.07)' : 'rgba(20,8,2,0.2)';
      g.fillRect(rand() * w, rand() * h, 1.6, 1.6);
    }
  };
  // Brown vinyl: a pebbled grain with a horizontal pleat seam across it every 16 pixels.
  const vinylTex = canvasTexture(128, 128, (g, w, h) => {
    const rand = seeded(5);
    g.fillStyle = '#4a2a1a';
    g.fillRect(0, 0, w, h);
    grain(g, w, h, rand, 1400);
    g.strokeStyle = 'rgba(15,6,2,0.55)';
    g.lineWidth = 2.2;
    for (let y = 0; y < h; y += 32) {
      g.beginPath();
      g.moveTo(0, y + 2);
      g.lineTo(w, y + 2);
      g.stroke();
      g.strokeStyle = 'rgba(210,170,130,0.22)'; // the highlight under each seam
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, y + 5);
      g.lineTo(w, y + 5);
      g.stroke();
      g.strokeStyle = 'rgba(15,6,2,0.55)';
      g.lineWidth = 2.2;
    }
  });
  // Check cloth: a tan and brown dogtooth check, as the centre panels of the seats.
  const checkTex = canvasTexture(128, 128, (g, w, h) => {
    const rand = seeded(9);
    g.fillStyle = '#7c5a3a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#a58a62';
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) if (((x + y) / 16) % 2 === 0) g.fillRect(x, y, 16, 16);
    g.fillStyle = 'rgba(40,24,12,0.35)';
    for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 1, h);
    grain(g, w, h, rand, 1200);
  }, { repeat: [2, 2] });
  const carpetTex = canvasTexture(64, 64, (g, w, h) => {
    const rand = seeded(3);
    g.fillStyle = '#5a4128';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,230,190,0.08)' : 'rgba(0,0,0,0.28)';
      g.fillRect(rand() * w, rand() * h, 1, 1);
    }
  }, { repeat: [4, 4] });
  return {
    vinyl: new THREE.MeshStandardMaterial({ map: vinylTex, roughness: 0.5 }),
    cloth: new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.95 }),
    floor: new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 1 }),
    dash: new THREE.MeshStandardMaterial({ color: 0x1f1c1a, roughness: 0.75 }), // the black PVC moulding
    card: new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.7 }), // the door cards, brown to match
    lining: new THREE.MeshStandardMaterial({ color: 0xcdbf9f, roughness: 0.95, side: THREE.DoubleSide }), // the headlining
    shelf: new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.95 }), // the parcel shelf's hardboard, brown felt
    trim: new THREE.MeshStandardMaterial({ color: 0x2b2522, roughness: 0.8 }), // the boot's side trim
  };
}

// Wheels -------------------------------------------------------------------------------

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
        const liner = sweep(ON, over, [[0, -0.009], [0, -0.26], [0, -0.009]], { out: () => [1, 0, 0], caps: false }); // both its faces: the wheel's, and the one you'd see from the cabin
        put(s > 0 ? liner : mirrored(liner), PAL.under);
        rbox(0.2, 0.04, 0.7, 0.01, PAL.under, s * 0.57, FINCH_ARCH.y + FINCH_ARCH.r + 0.025, zc, root); // the arch's roof
        rbox(0.13, zc < 0 ? 0.28 : 0.18, 0.018, 0.005, PAL.rubber, s * 0.612, zc < 0 ? 0.28 : 0.23, zc - 0.36, root); // a mudflap behind each wheel, ending well clear of the road (#612)
      }
      rbox(0.03, 0.4, 0.88, 0.01, PAL.under, s * (c.track / 2 - FINCH_TYRE_W / 2 - 0.05), 0.43, 1.07, root); // the inner wing, up to under the engine bay's own (engineBay.js, #921), stopping short of the valance
      rbox(0.05, 0.042, 1.4, 0.008, trim.trim, s * 0.644, 0.281, -0.08, root); // the sill's inside, from the carpet's edge out to the skin
      rbox(0.11, 0.03, 0.1, 0.005, PAL.under, s * 0.605, 0.27, -0.75, root); // and the corner behind it, ahead of the wheel
      rbox(0.03, 0.4, 0.75, 0.01, PAL.under, s * (c.track / 2 - FINCH_TYRE_W / 2 - 0.05), 0.5, -zF, root);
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
      d.add(mirror);
      // The card on the inside: brown vinyl with the arm rest and its pull, a map pocket under, the winder and the lock button, and the sill over it.
      doorCard(d, s, c, D, () => 0.885, { card: trim.card, black: PAL.black, chrome: PAL.chrome });
      rbox(0.04, 0.025, D.hinge - D.rear - 0.18, 0.008, PAL.black, -s * 0.034, 0.877, (D.rear - D.hinge) / 2 - 0.03, d);
      root.add(d);
    }
  }

  // The windscreen in its rubber, the roof and its lining, the rear quarter windows. The side glass in front of the B pillar is the doors'.
  function addGlasshouse() {
    const P = finchPanels();
    put(P.roof, paint, root, 'roof');
    put(P.lining, trim.lining); // the headlining
    put(P.screenGlass, PAL.glass);
    put(P.screenRubber, PAL.black);
    put(P.cowl, PAL.black);
    pair(P.quarterGlass, PAL.glass, 'quarterGlass');
    pair(P.quarterRubber, PAL.black);
    for (const x of [-0.29, 0.29]) rbox(0.36, 0.015, 0.16, 0.006, trim.lining, x, 1.283, 0.05, root); // the sun visors, pale boards against the headlining over the screen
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
    rbox(0.2, 0.06, 0.02, 0.01, PAL.black, 0, 1.205, 0.17, root, 'mirrorGlass'); // the rear-view mirror on its stem from the header
    tube([0, 1.3, 0.16], [0, 1.22, 0.17], 0.008, PAL.black, root, 5);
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
    // The lining inside it: a brown board.
    rbox(1.1, 0.16, 0.012, 0.005, trim.trim, 0, 0.68 - yr, -1.735 - zr, hatch);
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
      strut.userData.hatchEnd = [s * 0.51, 1.13 - yr, -1.345 - zr];
      add(new THREE.CylinderGeometry(0.009, 0.009, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), PAL.chrome, strut);
      add(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6).rotateX(Math.PI / 2).translate(0, 0, 0.06), PAL.steel, strut); // the cylinder end, a fixed length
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
    for (const s of [-1, 1]) rbox(0.06, L.top - L.foot - 0.004, 0.04, 0.008, PAL.black, s * 0.632, (L.top + L.foot) / 2, -1.69, root, 'tailLampBody'); // its back, in the boot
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

  function frontSeat(name: string, seat: Seat) {
    // The cushion: a vinyl base with a check-cloth cover on its top, vinyl bolsters, a frame and runners; the back: a high vinyl shell with a check inset,
    // a pivot at the base so it tips forward (seatBack_<name>).
    rbox(0.46, 0.1, 0.46, 0.04, trim.vinyl, seat.x, seat.y - 0.08, seat.z + 0.12, root); // the cushion's vinyl base
    rbox(0.3, 0.02, 0.4, 0.008, trim.cloth, seat.x, seat.y - 0.025, seat.z + 0.12, root); // its check cover, proud of the top
    for (const sx of [-1, 1]) rbox(0.07, 0.07, 0.44, 0.03, trim.vinyl, seat.x + sx * 0.2, seat.y - 0.04, seat.z + 0.12, root); // the bolsters
    rbox(0.4, seat.y - 0.13 - SEAT_FOOT, 0.36, 0.02, PAL.under, seat.x, (seat.y - 0.13 + SEAT_FOOT) / 2, seat.z + 0.1, root); // its frame and runners, on the floor
    const pivot = new THREE.Group();
    pivot.name = `seatBack_${name}`;
    pivot.userData.keep = true;
    pivot.position.set(seat.x, seat.y - 0.04, seat.z - 0.13);
    const lean = new THREE.Group();
    lean.rotation.x = -0.22; // reclined a little
    rbox(0.46, 0.5, 0.1, 0.04, trim.vinyl, 0, 0.25, -0.03, lean); // the shell: 0.5 tall (it was 0.68, too high against the roof)
    rbox(0.3, 0.36, 0.08, 0.01, trim.cloth, 0, 0.24, -0.01, lean); // the check inset, on the front
    for (const sx of [-1, 1]) rbox(0.07, 0.36, 0.13, 0.03, trim.vinyl, sx * 0.2, 0.22, 0.0, lean); // the side bolsters
    pivot.add(lean);
    root.add(pivot);
  }

  // The floor, the bulkhead, the arch humps, the door cards' place, the dash with its cluster, the console with its radio, the seats and the boot.
  function addInterior() {
    addCarFloor(root, { ...c, width: FLOOR_W }, { floor: trim.floor, under: PAL.under, arch: trim.trim, quarter: trim.card, back: -1.42, quarterX: 0.664, quarterTo: -1.5 });
    // The dash: the black moulding across under the screen with its long shallow tray on the passenger's half, the binnacle's hood in front of
    // the driver, the face down to the console, vents at its ends.
    const dashTop = ys - 0.02;
    const face = zs - 0.32;
    rbox(DASH_W, 0.08, 0.32, 0.03, trim.dash, 0, dashTop, zs - 0.17, root);
    rbox(DASH_W, 0.3, 0.04, 0.02, trim.dash, 0, dashTop - 0.17, face, root); // its face
    rbox(0.62, 0.012, 0.18, 0.005, PAL.black, 0.26, dashTop + 0.046, zs - 0.15, root); // the tray's floor, a dark recess along the top
    rbox(0.62, 0.015, 0.012, 0.005, trim.dash, 0.26, dashTop + 0.052, zs - 0.06, root); // its front lip
    rbox(0.42, 0.04, 0.12, 0.02, trim.dash, c.seats.driver.x, dashTop + 0.07, face - 0.05, root); // the binnacle's hood
    rbox(0.42, 0.2, 0.04, 0.02, trim.dash, c.seats.driver.x, dashTop - 0.03, face - 0.01, root); // its back, round the dials
    rbox(1.24, 0.02, 0.13, 0.006, PAL.black, 0, 0.872, 0.705, root); // the cowl from the dash's back edge to the foot of the screen
    const dash = buildDash('finch');
    dash.group.position.set(c.seats.driver.x, dashTop - 0.03, face - 0.04);
    dash.group.rotation.x = 0.3;
    dash.group.scale.setScalar(1.5); // the cluster's about 0.36 m wide
    dash.group.userData.keep = true;
    inside.add(dash.group);
    quad.userData.dash = dash;
    quad.userData.metalBody = true;
    quad.userData.podMount = null;
    // The centre stack: the console (a black moulding from the dash face down to the tunnel), the cassette radio (the shared piece, in a new style)
    // with the bank of rocker switches under it, two heater sliders under those.
    rbox(0.24, 0.26, 0.1, 0.02, trim.dash, 0, 0.43, face - 0.04, root); // the centre stack under the face, a slim panel running down to the tunnel (it was a big block 26 cm deep behind the gear lever)
    const radio = buildRadio('cassette', { w: 0.18, h: 0.05 });
    radio.position.set(0, dashTop - 0.12, face - 0.0225);
    radio.rotation.y = Math.PI;
    inside.add(radio);
    quad.userData.liveMaterials.push(radio.userData.faceMaterial);
    const rockers: Record<string, THREE.Group | undefined> = {};
    const rocker = (x: number, y: number, name: string | null = null) => {
      rbox(0.04, 0.03, 0.006, 0.002, PAL.black, x, y, face - 0.022, inside);
      if (!name) {
        rbox(0.03, 0.024, 0.012, 0.003, PAL.steel, x, y, face - 0.03, inside).rotation.x = -0.12;
        return;
      }
      const g = new THREE.Group();
      g.name = name;
      g.userData.keep = true;
      g.position.set(x, y, face - 0.03);
      add(new THREE.BoxGeometry(0.03, 0.024, 0.012), PAL.steel, g);
      inside.add(g);
      rockers[name] = g;
    };
    const rockY = dashTop - 0.2;
    [-0.075, -0.025, 0.025, 0.075].forEach((x, i) => rocker(x, rockY, i === 3 ? 'rockerRadio' : null)); // fog, heated rear screen, fan: for show; the last is the radio's
    const hz = addHazardSwitch(inside, -0.125, rockY, face - 0.026, { plate: false, w: 0.03, h: 0.024 }); // the hazard rocker, first on the bank
    hz.rotation.y = Math.PI;
    for (const x of [-0.07, 0.0, 0.07]) rbox(0.012, 0.03, 0.01, 0.003, PAL.steel, x, dashTop - 0.255, face - 0.025, inside); // the heater's sliders
    for (const s of [-1, 1]) {
      rbox(0.12, 0.05, 0.02, 0.01, PAL.black, s * 0.55, dashTop - 0.06, face - 0.025, inside); // the vents at the ends
      for (let i = 0; i < 4; i++) rbox(0.1, 0.004, 0.006, 0.002, PAL.under, s * 0.55, dashTop - 0.075 + i * 0.012, face - 0.036, inside);
    }
    const podUpdate = dash.update;
    dash.update = (state: DashState) => { // the pod's own update, then the radio and its rocker follow the radio
      podUpdate(state);
      radio.userData.setPower(!!state.radioOn && !!state.ignition);
      const g = rockers.rockerRadio;
      if (g) g.rotation.x += ((state.radioOn ? 0.15 : -0.15) - g.rotation.x) * 0.5;
    };
    // Amy's road atlas, on the rear seat.
    // The atlas: a thin book lying on the shelf with a cover (blue, with its title and a map's lines), its back edge short of the glass.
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
    const seatTop = c.rear.rearLeft.y - 0.08 + 0.05 + 0.0; // the rear cushion's top (its check cover stands 1 cm on it)
    atlas.position.set(0.3, seatTop + 0.01 + 0.015 + 0.004, -0.98);
    rbox(0.22, 0.015, 0.28, 0.003, PAL.black, 0.3, seatTop + 0.01 + 0.0075, -0.98, inside).rotation.y = -0.2; // its pages, lying on the rear seat
    quad.userData.liveMaterials.push(atlas.material); // (the cover is left to the mud coat alone: it stays as drawn)

    for (const [name, seat] of Object.entries(c.seats)) frontSeat(name, seat);
    // The back seat: one bench with a vinyl shell and two check panels in it, and the boot behind it: the carpeted floor, the side trim round the
    // arch humps, the parcel shelf in hardboard.
    const rz = c.rear.rearLeft.z;
    rbox(1.1, 0.1, 0.46, 0.04, trim.vinyl, 0, c.rear.rearLeft.y - 0.08, rz + 0.12, root);
    for (const x of [-0.27, 0.27]) rbox(0.34, 0.02, 0.4, 0.008, trim.cloth, x, c.rear.rearLeft.y - 0.025, rz + 0.12, root);
    rbox(1.1, 0.26, 0.4, 0.02, PAL.under, 0, 0.37, rz + 0.1, root);
    const back = new THREE.Group();
    back.position.set(0, c.rear.rearLeft.y + 0.18, rz - 0.2); // a low back, its top just under the parcel shelf (it was 0.55 tall and went up through it)
    back.rotation.x = -0.18;
    rbox(1.1, 0.4, 0.1, 0.04, trim.vinyl, 0, 0, 0, back);
    for (const x of [-0.27, 0.27]) rbox(0.34, 0.28, 0.08, 0.01, trim.cloth, x, 0.0, 0.012, back);
    root.add(back);
    // (no parcel shelf: it sat above the seat backs; the boot is open to the cabin under the glass)
    const UNDER = 0.44; // no lower than the skirt under the bumper
    const back0 = -1.72; // the boot's floor ends at the tail panel's inside
    rbox(1.34, 0.03, -1.42 - back0, 0.01, trim.floor, 0, FINCH_BOOT.floor, (back0 - 1.42) / 2, root); // the boot floor, carpet, the width of the boot behind the tyres (their rear edge is at z -1.415): there was a gap either side of it
    rbox(1.3, FINCH_BOOT.floor - UNDER, -1.42 + 1.69, 0.01, PAL.under, 0, (FINCH_BOOT.floor + UNDER) / 2, (-1.69 - 1.42) / 2, root); // the solid block under it, so nothing underneath shows
    rbox(1.1, FINCH_BOOT.floor - CAR_FLOOR_TOP + 0.02, 0.03, 0.005, PAL.under, 0, (FINCH_BOOT.floor + CAR_FLOOR_TOP - 0.03) / 2, -1.411, root); // the step up from the cabin's floor to the boot's
    for (const s of [-1, 1]) {
      rbox(0.12, 0.2, 0.6, 0.03, trim.trim, s * 0.49, FINCH_BOOT.floor + 0.1, -1.18, root); // the arch hump in the boot, inboard of the tyre
      rbox(0.03, 0.3, 0.38, 0.01, trim.trim, s * 0.655, FINCH_BOOT.floor + 0.17, -1.49, root); // the boot's side trim, a panel from the seat back to the tail (the length was a slip that made it a 4 cm post)
    }
    // The belts: the kit's, hanging from the B pillar (front) and the quarter (back) and tucked to a buckle by each seat.
    const outer = W / 2 - 0.1;
    const belt = (name: string, seat: Seat, out: number, inn: number, postZ: number, outTop: number, topY = seat.y + 0.68, lowOut = out, lowY = seat.y + 0.12, lowZ = postZ) => {
      const lapOnly = false;
      const hip = [seat.x, seat.y - 0.05, seat.z - 0.12];
      inside.add(buildSeatBelt(name, { top: [outTop, topY, postZ], low: [lowOut, lowY, lowZ], buckle: [inn, seat.y + 0.03, seat.z - 0.08], hip, lapOnly, mats: { webbing } }));
    };
    // The front belts: the loop on the inside of the B pillar (the pillar leans in as it goes up, so x is the glasshouse's half width at the loop's height less
    // the pillar's radius), the reel low on the quarter panel's inner face just behind the door.
    // The D-loops a few centimetres over a sitter's shoulder (her shoulder is about 0.52 m over the seat's point), so a worn belt lies
    // on it from the loop rather than passing over it (#305: they were 0.72 m up at the front, 0.6 m at the back).
    const LOOP_UP = 0.58;
    const POST = -0.525; // the B pillar's middle at the loops' height
    const at = (y: number, z: number, off: number) => ON.onto([1, y, z], [1, 0, 0])[0] - off;
    const frontTop = (seat: Seat) => at(seat.y + LOOP_UP, POST, 0.05);
    const reelX = 0.715;
    const REEL = -0.58; // the front reels, clear of the door's thickness as it shuts
    belt('driver', c.seats.driver, -outer, -0.12, POST, -frontTop(c.seats.driver), c.seats.driver.y + LOOP_UP, -reelX, 0.62, REEL);
    belt('left', c.seats.left, outer, 0.12, POST, frontTop(c.seats.left), c.seats.left.y + LOOP_UP, reelX, 0.62, REEL);
    // The back belts: the loop on the C pillar's inner face (the panel is about z -1.25 at that height), the reel on the quarter's inner face above the arch.
    const rearTop = (seat: Seat) => at(seat.y + LOOP_UP, -1.25, 0.05);
    belt('rearLeft', c.rear.rearLeft, outer, 0.1, -1.25, rearTop(c.rear.rearLeft), c.rear.rearLeft.y + LOOP_UP, reelX - 0.03, 0.74);
    belt('rearRight', c.rear.rearRight, -outer, -0.1, -1.25, -rearTop(c.rear.rearRight), c.rear.rearRight.y + LOOP_UP, -reelX + 0.03, 0.74);
  }

  // The steering wheel and its column, the gear lever, the handbrake, the pedals and the choke.
  function addControls() {
    const face = zs - 0.32;
    const wheel = addSteeringColumn({ quad, root, c, face, black: PAL.black, shroud: { size: [0.08, 0.06, 0.1], mat: PAL.black }, modern: false, key: { at: [-0.045, 0.045, 0.03], turn: Math.PI / 2 } }); // on the driver's right, the door's side
    // The Finch's: a thin black rim on two spokes, low, with a big flat hub (the horn pad) carrying the maker's oval.
    const rimR = 0.19;
    add(new THREE.TorusGeometry(rimR, 0.014, 8, 32).rotateX(Math.PI / 2), PAL.black, wheel);
    rbox(0.12, 0.045, 0.07, 0.02, PAL.black, 0, 0, 0.0, wheel); // the boss
    for (const a of [Math.PI / 2 + 0.25, -Math.PI / 2 - 0.25]) tube([0, 0, 0], [Math.sin(a) * rimR, 0, Math.cos(a) * rimR], 0.013, PAL.black, wheel, 5);
    const hub = label(0.07, 0.035, 900, (g, Wd, H) => {
      g.fillStyle = '#16346a';
      g.beginPath();
      g.ellipse(Wd / 2, H / 2, Wd / 2, H / 2, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f4f4f4';
      fitText(g, 'Thorne', Wd / 2, H / 2 + H * 0.04, H * 0.45, Wd * 0.8);
    }, wheel);
    hub.position.set(0, 0.0235, 0);
    hub.rotation.set(-Math.PI / 2, 0, Math.PI);
    addGrips(wheel, rimR);
    // The gear lever on the floor between the seats, with its gaiter; the handbrake behind it.
    const gear = new THREE.Group();
    gear.name = 'gearLever';
    gear.userData.keep = true;
    gear.position.set(0, 0.36, zs - 0.62);
    tube([0, 0, 0], [0, 0.26, 0], 0.008, PAL.steel, gear, 5);
    add(new THREE.SphereGeometry(0.026, 12, 10), PAL.black, gear).position.set(0, 0.27, 0);
    inside.add(gear);
    addGaiterAndHandbrake(inside, c, { rubber: PAL.rubber, black: PAL.black, chrome: PAL.chrome });
    // The pedals, right-hand drive: the clutch next to the tunnel, the brake, the accelerator by the door; each on an arm from the bulkhead.
    addPedals(inside, { pivot: [0.62, 0.58], foot: [0.36, c.seats.driver.z + PEDAL_REACH], xs: [c.seats.driver.x + 0.17, c.seats.driver.x, c.seats.driver.x - 0.15], widths: [0.07, 0.07, 0.04] });
    // The choke: a pull knob in the dash face on the inside of the column, out on its cable towards you.
    const choke = new THREE.Group();
    choke.name = 'chokeKnob';
    choke.userData.keep = true;
    choke.position.set(c.seats.driver.x - 0.3, ys - 0.02 - 0.1, face - 0.02); // just outboard of the wheel's rim as seen from the seat // on the driver's right of the column, clear of the radio (it was inboard, over it)
    choke.userData.baseZ = choke.position.z;
    tube([0, 0, 0.1], [0, 0, -0.03], 0.004, PAL.steel, choke, 6);
    add(new THREE.CylinderGeometry(0.024, 0.024, 0.026, 14).rotateX(Math.PI / 2), PAL.black, choke).position.set(0, 0, -0.04);
    add(new THREE.CylinderGeometry(0.017, 0.017, 0.004, 14).rotateX(Math.PI / 2), PAL.chrome, choke).position.set(0, 0, -0.0545); // its pale face, so it shows on the black dash
    inside.add(choke);
    addStandIns(root, ['fuelTap', 'chokeLever']); // Quad poses these on a quad; a car has neither
  }

  function addAnchors() {
    addCarAnchors(root, c, [-0.45, 0.22, EXHAUST_END], CAR_FLOOR_TOP); // where the girls' feet go (#610, the back seats #1608): the floor and the pedals
  }

  return finishCar(quad, root, c, {
    wheels: layoutWheels,
    wheelFor: (w) => buildWheel(w, rimMat, passing ? 28 : 36),
    amber: PAL.amber,
    smoke: PAL.smoke,
    tailMat,
    clean: [trim.vinyl, trim.cloth, trim.floor, trim.dash, trim.card, trim.lining, trim.shelf, trim.trim, PAL.strap, ...bayMaterials()],
    casts: [paint, PAL.rubber, PAL.black, PAL.under, PAL.chrome],
    glass: PAL.glass,
  });
}

/** Lifts the hatch, 0 (shut) to 1 (swung up and back on its hinge), and stretches the two gas struts between the body and it. */
export const poseFinchHatch = (model: THREE.Object3D, open: number): void => poseCarHatch(model, open, FINCH_HATCH.open);
