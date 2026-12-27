import { addGaiterAndHandbrake, addCarAnchors, addCarFloor, addGrips, addStandIns, addSteeringColumn, finishCar, carWheels, poseCarHatch, rbox, wheelBack } from './carShell.ts';
import type { CarWheel } from './carShell.ts';
import * as THREE from 'three';
import { PEDAL_REACH, CAR_FLOOR_TOP } from './footMarks.ts';
import { buildDash } from './dash.ts';
import type { DashState } from './dash.ts';
import { addHazardSwitch } from './quadModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { add, label, fitText, canvasTexture, seeded, tube, axleCyl, addPedals } from './cabModel.ts';
import { treadTyre } from './detail/tread.ts';
import { buildRoadWheel } from './detail/roadWheels.ts';
import { buildSeatBelt, webbingMaterial } from './detail/belts.ts';
import { markGlass } from './wiperModel.ts';
import { buildRadio } from './detail/radios.ts';
import { bayMaterials } from './engineBay.ts';
import { addGriffinOutside } from './griffinOutside.ts';
import { GRIFFIN_SURFACE as ON } from './griffinPanels.ts';
import { GRIFFIN_BODY, GRIFFIN_HATCH, GRIFFIN_BOOT, GRIFFIN_TYRE_W, GRIFFIN_RIDE_LIFT } from './griffinBody.ts';

type Seat = { x: number; y: number; z: number };

/** Whether a texture's image is a canvas to draw on (a label's is: cabModel.ts canvasTexture). */
function isCanvas(x: unknown): x is HTMLCanvasElement {
  return typeof x === 'object' && x !== null && 'getContext' in x && typeof x.getContext === 'function';
}

// The Griffin B at its real size (TODO 103), built from griffinBody.js's numbers after the photos. Driven by Quad through the same named parts as the
// the Tor's and Crag's and the Finch's (carModel.js: steeringColumn > handlebars, dash, gearLever, parkBrakeLever, chokeKnob (hidden: it is injected),
// seatBack_driver and seatBack_left that tip, riderAnchor, seatLeft, seatRearLeft, seatRearRight, the cameras, exhaustTip, belt_<seat>), plus:
//
//   doorLeft, doorRight    groups hinged on their front edges: poseTorDoors swings them (the dirt on them goes with them: `mudRest`)
//   hatch                  a group hinged along the roof's rear edge, with the glass, the spoiler, the deck, the tail lamps and the plate: poseGriffinHatch lifts it on T
//   hatchStrutLeft/Right   the gas struts, stretched and aimed by poseGriffinHatch between the body and the hatch
//   pedalClutch, pedalBrake, pedalAccel   swung by poseCarControls

const c = GRIFFIN_BODY;
const W = c.width;
const zF = c.wheelbase / 2;
const [zs, ys] = c.screenBase;
const [zt, yt] = c.screenTop;
const [zr, yr] = c.roofRear;
const [zh, yh] = c.hatchBottom;
// The front seats' frames stand on the floor's top (0.275), a few mm into it: they reached 9 cm through it and showed under the car (#612).
const SEAT_FOOT = 0.265;

// Materials, made once --------------------------------------------------------------------

const PAL = {
  rubber: new THREE.MeshStandardMaterial({ color: 0x1a1a19, roughness: 0.95 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1b1c1d, roughness: 0.7 }),
  plastic: new THREE.MeshStandardMaterial({ color: 0x2a2b2d, roughness: 0.75 }), // the bumpers, the arch trim, the sills: black plastic gone grey
  chrome: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.22, metalness: 0.9 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.5, metalness: 0.6 }),
  under: new THREE.MeshStandardMaterial({ color: 0x18191a, roughness: 0.9 }),
  glass: markGlass(new THREE.MeshStandardMaterial({ color: 0x9fb3b8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })),
  amber: new THREE.MeshStandardMaterial({ color: 0xb8700f, roughness: 0.25 }), // an amber lens, brighter when it flashes (addSignalLamps)
  smoke: new THREE.MeshStandardMaterial({ color: 0x4d5254, roughness: 0.2 }), // the reverse lens, smoked until it lights
  smoked: new THREE.MeshStandardMaterial({ color: 0x35100e, roughness: 0.2 }), // the dark band across the tail lamps
  rust: new THREE.MeshStandardMaterial({ color: 0x4b3a2e, roughness: 0.7, metalness: 0.5 }),
  primer: new THREE.MeshStandardMaterial({ color: 0x8d9092, roughness: 0.85, side: THREE.DoubleSide }), // the grey wing, never painted
  grille: new THREE.MeshStandardMaterial({ color: 0x1d1e20, roughness: 0.5 }),
  red: new THREE.MeshStandardMaterial({ color: 0xb02018, roughness: 0.35 }),
  wheelTrim: new THREE.MeshStandardMaterial({ color: 0xb4b8bb, roughness: 0.4, metalness: 0.5 }), // the full wheel trim's silver
  bare: new THREE.MeshStandardMaterial({ color: 0x1e1f21, roughness: 0.6, metalness: 0.4 }), // the bare black steel wheel where the trim has gone
};

/** The inside: grey fleck cloth and a charcoal dash, Jess's lurid buckets in front. Made when a Griffin is built (they need a canvas). */
function trimMaterials() {
  const grain = (g: CanvasRenderingContext2D, w: number, h: number, rand: () => number, n = 900) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.2)';
      g.fillRect(rand() * w, rand() * h, 1.5, 1.5);
    }
  };
  // The rear bench's cloth: grey with small flecks of blue, red and green, as the photo's.
  const fleck = canvasTexture(128, 128, (g, w, h) => {
    const rand = seeded(33);
    g.fillStyle = '#4d5056';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = ['#c0463c', '#3c78c0', '#40a46a'][i % 3];
      g.fillRect(rand() * w, rand() * h, 4, 2);
    }
    grain(g, w, h, rand, 1200);
  }, { repeat: [2, 2] });
  const plainTex = canvasTexture(64, 64, (g, w, h) => {
    const rand = seeded(8);
    g.fillStyle = '#3a3c40';
    g.fillRect(0, 0, w, h);
    grain(g, w, h, rand, 700);
  }, { repeat: [2, 2] });
  const carpetTex = canvasTexture(64, 64, (g, w, h) => {
    const rand = seeded(5);
    g.fillStyle = '#2c2d2f';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.25)';
      g.fillRect(rand() * w, rand() * h, 1, 1);
    }
  }, { repeat: [4, 4] });
  // Jess's sports seats, after a mid-2000s Recaro: a dark charcoal cloth with a fine weave and a few red threads in it between black bolsters.
  const loud = canvasTexture(128, 128, (g, w, h) => {
    const rand = seeded(47);
    g.fillStyle = '#24252a';
    g.fillRect(0, 0, w, h);
    g.lineWidth = 1;
    for (let i = -h; i < w; i += 6) { // the weave: crossed fine diagonals
      g.strokeStyle = 'rgba(120,124,134,0.22)';
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + h, h);
      g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.3)';
      g.beginPath();
      g.moveTo(i + h, 0);
      g.lineTo(i, h);
      g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(168,40,34,0.7)';
      g.fillRect(rand() * w, rand() * h, 3, 1);
    }
  }, { repeat: [2, 2] });
  return {
    bucket: new THREE.MeshStandardMaterial({ map: loud, roughness: 0.95 }),
    bolster: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.7 }), // the seats' black bolsters, in vinyl
    seat: new THREE.MeshStandardMaterial({ map: fleck, roughness: 0.95 }),
    band: new THREE.MeshStandardMaterial({ map: plainTex, roughness: 0.95 }), // the plain centre band of the rear bench
    floor: new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 1 }),
    dash: new THREE.MeshStandardMaterial({ color: 0x2f3032, roughness: 0.8 }), // the dash's moulding, charcoal
    card: new THREE.MeshStandardMaterial({ color: 0x3a3b3e, roughness: 0.75 }), // the door cards
    lining: new THREE.MeshStandardMaterial({ color: 0x9a9b98, roughness: 0.95, side: THREE.DoubleSide }), // the headlining
    trim: new THREE.MeshStandardMaterial({ color: 0x232426, roughness: 0.85 }), // the boot's side trim
  };
}

// Wheels -------------------------------------------------------------------------------

function buildWheel(w: CarWheel, bareWheel: boolean) {
  const side = Math.sign(w.x);
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  const rimR = 0.165;
  spin.add(new THREE.Mesh(treadTyre('road', { radius: c.R, width: GRIFFIN_TYRE_W, rimR, segments: 36 }), PAL.rubber));
  // A silver full wheel trim over the steel wheel, as in the photos; the bare black wheel with its nuts where the trim has come off (Jess's back right).
  // The kit's wheel is built for the +x side (mirrored, its lathed face shows black), so the driver's side is the same wheel turned half a turn about y.
  const kit = bareWheel
    ? buildRoadWheel('steel', { rimR: rimR - 0.004, width: GRIFFIN_TYRE_W - 0.02, side: 1, nuts: 4, mats: { rim: PAL.bare, steel: PAL.chrome } })
    : buildRoadWheel('trim', { rimR: rimR - 0.004, width: GRIFFIN_TYRE_W - 0.02, side: 1, nuts: 4, mats: { rim: PAL.wheelTrim, cap: PAL.wheelTrim } });
  if (side < 0) kit.rotation.y = Math.PI;
  spin.add(kit);
  wheelBack(axleCyl, PAL.steel, rimR, GRIFFIN_TYRE_W, side, spin);
  wheel.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  mergeStatic(wheel);
  return wheel;
}

// The car -------------------------------------------------------------------------------

/**
 * `own` is Jess's car, with her additions: the pink-faded roof and bonnet, the primer wing, her sticker and name, the spoiler, the dice and the bass
 * box. One that isn't hers (bought off the small ads, in an ad's photo, passing on the road) is `own: false`: every panel in `bodyColor` and none
 * of hers (#1574). Its even ageing comes from the body's wear, as every other vehicle's does.
 */
export function buildGriffinModel(
  { bodyColor = 0xb8322e, reg = null, own = true }: { bodyColor?: THREE.ColorRepresentation; reg?: string | null; own?: boolean } = {},
): THREE.Group {
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.6, side: THREE.DoubleSide });
  // On hers the roof, the bonnet and the nose have faded in the sun: a paler, chalkier red.
  const faded = own ? new THREE.MeshStandardMaterial({ color: new THREE.Color(bodyColor).lerp(new THREE.Color(0xe8b0a8), 0.35), roughness: 0.8, side: THREE.DoubleSide }) : paint;
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x1b1f20, roughness: 0.1, metalness: 0.2, emissive: 0x000000 }); // black glass when off, as every other vehicle's lamps
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x9a1812, roughness: 0.25, emissive: 0x000000 });
  const trim = trimMaterials();
  const webbing = webbingMaterial();
  const layoutWheels = carWheels(c);
  const reg_ = reg ?? c.plate;

  const quad = new THREE.Group();
  quad.name = 'quad';
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = trim.bucket;
  quad.userData.carKind = 'griffin';
  quad.userData.steerGain = 6; // about three and a half turns lock to lock
  quad.userData.liveMaterials = [];
  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'bodyRoot';
  body.add(bodyRoot);
  const root = new THREE.Group(); // everything but the wheels, raised on them (GRIFFIN_RIDE_LIFT)
  root.position.y = GRIFFIN_RIDE_LIFT;
  bodyRoot.add(root);

  addGriffinOutside(root, {
    paint, faded, wing: own ? PAL.primer : paint, lens: lensMat, tail: tailMat, smoked: PAL.smoked, amber: PAL.amber, reverse: PAL.smoke, black: PAL.black, plastic: PAL.plastic, under: PAL.under,
    chrome: PAL.chrome, steel: PAL.steel, rust: PAL.rust, glass: PAL.glass, lining: trim.lining,
  }, { reg: reg_, own });
  addInterior();
  addControls();
  if (own) addJess();
  addAnchors();

  // The front seats: Jess's aftermarket buckets, tall with the headrest built in and a slot through it for a harness, big bolsters on the back and the
  // cushion, in a loud zigzag cloth.
  function frontSeat(name: string, seat: Seat) {
    const mat = trim.bucket;
    const bol = trim.bolster;
    rbox(0.46, 0.1, 0.46, 0.04, bol, seat.x, seat.y - 0.08, seat.z + 0.12, root); // the cushion, black
    rbox(0.26, 0.012, 0.36, 0.005, mat, seat.x, seat.y - 0.0245, seat.z + 0.12, root); // with a cloth inset
    for (const sx of [-1, 1]) rbox(0.08, 0.12, 0.42, 0.03, bol, seat.x + sx * 0.23, seat.y - 0.04, seat.z + 0.12, root); // and tall bolsters either side
    rbox(0.4, seat.y - 0.13 - SEAT_FOOT, 0.36, 0.02, PAL.under, seat.x, (seat.y - 0.13 + SEAT_FOOT) / 2, seat.z + 0.1, root); // its frame and runners, on the floor
    const pivot = new THREE.Group();
    pivot.name = `seatBack_${name}`;
    pivot.userData.keep = true;
    pivot.position.set(seat.x, seat.y - 0.04, seat.z - 0.13);
    const lean = new THREE.Group();
    lean.rotation.x = -0.22; // reclined a little
    rbox(0.46, 0.7, 0.1, 0.05, bol, 0, 0.35, -0.03, lean); // the shell, black, the headrest built in at the top
    rbox(0.26, 0.4, 0.012, 0.005, mat, 0, 0.3, 0.026, lean); // the cloth inset down the middle
    for (const sx of [-1, 1]) {
      const wing = rbox(0.08, 0.42, 0.16, 0.04, bol, sx * 0.24, 0.26, 0.03, lean); // the big side bolster, standing forward
      wing.rotation.y = sx * -0.25;
    }
    rbox(0.2, 0.12, 0.012, 0.005, mat, 0, 0.6, 0.026, lean); // a cloth panel on the headrest
    pivot.add(lean);
    root.add(pivot);
  }

  // The floor, the bulkhead, the dash with its cluster, the console with the stereo, the seats and the boot (the bass box in it).
  function addInterior() {
    addCarFloor(root, c, { floor: trim.floor, under: PAL.under, arch: trim.trim, quarter: trim.card });
    // The dash: the rounded moulding across under the screen, the binnacle's deep hood in front of the driver, vents at each end, the centre stack.
    const dashTop = ys - 0.02;
    const face = zs - 0.32;
    rbox(W - 0.12, 0.08, 0.32, 0.03, trim.dash, 0, dashTop, zs - 0.17, root);
    rbox(W - 0.12, 0.3, 0.04, 0.02, trim.dash, 0, dashTop - 0.17, face, root); // its face
    rbox(0.5, 0.05, 0.14, 0.025, trim.dash, c.seats.driver.x, dashTop + 0.075, face - 0.06, root); // the binnacle's hood
    for (const sx of [-1, 1]) rbox(0.03, 0.17, 0.1, 0.01, trim.dash, c.seats.driver.x + sx * 0.235, dashTop + 0.0, face - 0.05, root); // its cheeks, so the dials sit in a pocket under it
    rbox(0.5, 0.2, 0.04, 0.02, trim.dash, c.seats.driver.x, dashTop - 0.03, face - 0.01, root); // its back, round the dials
    const dash = buildDash('griffin');
    dash.group.position.set(c.seats.driver.x, dashTop - 0.03, face - 0.04); // a fixed point
    dash.group.rotation.x = 0.3;
    for (const ch of dash.group.children) ch.position.y -= 0.018; // the cluster's drawn lower inside its group (the group's own place is the fixed point), down in the pocket under the hood
    dash.group.scale.setScalar(1.35); // the cluster's about 0.32 m wide
    dash.group.userData.keep = true;
    root.add(dash.group);
    quad.userData.dash = dash;
    quad.userData.metalBody = true;
    quad.userData.podMount = null;
    for (const s of [-1, 1]) { // the vents at the ends: a big louvred rectangle each, the photos'
      rbox(0.15, 0.07, 0.02, 0.01, PAL.black, s * 0.65, dashTop - 0.05, face - 0.025, root);
      for (let i = 0; i < 5; i++) rbox(0.13, 0.004, 0.006, 0.002, PAL.under, s * 0.65, dashTop - 0.077 + i * 0.013, face - 0.036, root);
    }
    // The centre stack: a panel from the dash face down to the tunnel with the clock's display on top, the hazard button between two vents, the three heater
    // knobs, and Jess's head unit (the shared radio piece, in its loud style) in the slot under them.
    rbox(0.3, 0.5, 0.1, 0.02, trim.dash, 0, 0.6, face - 0.04, root);
    const zf = face - 0.095; // the stack's face
    const drawClock = (g: CanvasRenderingContext2D, Wd: number, Ht: number, text: string, lit: boolean) => { // the clock in the display above the vents: orange digits, dark with no power
      g.fillStyle = '#0a0a0a';
      g.fillRect(0, 0, Wd, Ht);
      if (!lit) return;
      g.fillStyle = '#ff8a2a';
      fitText(g, text, Wd / 2, Ht / 2 + Ht * 0.04, Ht * 0.7, Wd * 0.6);
    };
    const clock = label(0.12, 0.03, 900, (g, Wd, Ht) => drawClock(g, Wd, Ht, '12:45', true), root);
    clock.position.set(0, 0.83, zf - 0.001);
    clock.rotation.y = Math.PI;
    quad.userData.liveMaterials.push(clock.material);
    for (const s of [-1, 1]) {
      rbox(0.07, 0.04, 0.012, 0.004, PAL.black, s * 0.095, 0.77, zf - 0.006, root); // the two small vents
      for (let i = 0; i < 3; i++) rbox(0.06, 0.003, 0.006, 0.002, PAL.under, s * 0.095, 0.762 + i * 0.01, zf - 0.013, root);
    }
    const hazard = addHazardSwitch(root, 0, 0.77, zf - 0.006, { plate: false, w: 0.034, h: 0.026 });
    hazard.rotation.y = Math.PI;
    for (const x of [-0.095, 0, 0.095]) {
      add(new THREE.CylinderGeometry(0.022, 0.024, 0.018, 14).rotateX(Math.PI / 2), PAL.black, root).position.set(x, 0.69, zf - 0.009); // the heater's knobs
      rbox(0.004, 0.026, 0.006, 0.002, PAL.chrome, x, 0.69, zf - 0.02, root); // each with a pointer
    }
    const radio = buildRadio('headunit', { w: 0.2, h: 0.06 });
    radio.position.set(0, 0.6, zf - 0.0015);
    radio.rotation.y = Math.PI;
    root.add(radio);
    quad.userData.liveMaterials.push(radio.userData.faceMaterial);
    // The lights' knob and two rockers at the driver's right under the binnacle, the photos': the knob turns with the light switch.
    const lights = new THREE.Group();
    lights.position.set(c.seats.driver.x - 0.3, dashTop - 0.165, face - 0.025);
    root.add(lights);
    rbox(0.21, 0.085, 0.01, 0.004, PAL.under, 0.035, 0, 0.002, lights); // the little pod's black plate, under the end vent: all the lights' controls are here, as the photo's
    const knob = new THREE.Group();
    knob.name = 'lightsKnob';
    knob.userData.keep = true;
    knob.position.set(0.0, 0.0, -0.005);
    add(new THREE.CylinderGeometry(0.026, 0.028, 0.02, 16).rotateX(Math.PI / 2), PAL.black, knob);
    rbox(0.005, 0.034, 0.008, 0.002, PAL.chrome, 0, 0.0, -0.014, knob);
    lights.add(knob);
    for (const x of [0.06, 0.105]) rbox(0.03, 0.036, 0.014, 0.004, PAL.plastic, x, 0.0, -0.006, lights); // the two fog lamp rockers
    const podUpdate = dash.update;
    dash.update = (state: DashState) => { // the pod's own update, then the radio's display and the lights' knob follow the radio and the switch
      podUpdate(state);
      const clockKey = `${state.ignition ? state.clock : ''}`; // the clock follows the game's time of day, and is dark with a flat battery
      if (clockKey !== clock.userData.shown) {
        clock.userData.shown = clockKey;
        const tex = clock.material instanceof THREE.MeshStandardMaterial ? clock.material.map : null;
        const canvas: unknown = tex?.image;
        const g = tex && isCanvas(canvas) ? canvas.getContext('2d') : null;
        if (!tex || !isCanvas(canvas) || !g) throw new TypeError('the Griffin clock has no canvas to draw on');
        drawClock(g, canvas.width, canvas.height, state.clock ?? '', !!state.ignition);
        tex.needsUpdate = true;
      }
      radio.userData.setPower(!!state.radioOn && !!state.ignition);
      const to = state.lightLamps?.main ? -1.1 : state.lightLamps?.lights ? -0.55 : 0;
      knob.rotation.z += (to - knob.rotation.z) * 0.4;
    };

    for (const [name, seat] of Object.entries(c.seats)) frontSeat(name, seat);
    // The back bench: grey fleck cloth with a plain band down the middle, as the photo's, no headrests, and the boot behind it: the carpeted floor, the side
    // trim round the arch humps, the bass box Jess fitted with its speaker facing out of the hatch.
    const rz = c.rear.rearLeft.z;
    rbox(1.1, 0.1, 0.46, 0.04, trim.seat, 0, c.rear.rearLeft.y - 0.08, rz + 0.12, root);
    rbox(0.3, 0.02, 0.4, 0.008, trim.band, 0, c.rear.rearLeft.y - 0.025, rz + 0.12, root);
    rbox(1.1, 0.26, 0.4, 0.02, PAL.under, 0, 0.37, rz + 0.1, root);
    const back = new THREE.Group();
    back.position.set(0, c.rear.rearLeft.y + 0.18, rz - 0.2);
    back.rotation.x = -0.18;
    rbox(1.1, 0.4, 0.1, 0.04, trim.seat, 0, 0, 0, back);
    rbox(0.3, 0.38, 0.08, 0.01, trim.band, 0, 0, 0.012, back);
    root.add(back);
    rbox(1.2, 0.03, -1.42 - (c.tail + 0.07), 0.01, trim.floor, 0, GRIFFIN_BOOT.floor, (c.tail + 0.07 - 1.42) / 2, root); // the boot floor, carpet: between the rear tyres (their inner faces are at 0.62)
    rbox(1.46, 0.03, -1.53 - (c.tail + 0.07), 0.01, trim.floor, 0, GRIFFIN_BOOT.floor + 0.004, (c.tail + 0.07 - 1.53) / 2, root); // and the full width behind them
    rbox(1.18, GRIFFIN_BOOT.floor - 0.29, -1.42 - (c.tail + 0.07), 0.01, PAL.under, 0, (GRIFFIN_BOOT.floor + 0.29) / 2, (c.tail + 0.07 - 1.42) / 2, root); // the solid block under it
    rbox(1.42, GRIFFIN_BOOT.floor - 0.29, -1.53 - (c.tail + 0.07), 0.01, PAL.under, 0, (GRIFFIN_BOOT.floor + 0.29) / 2, (c.tail + 0.07 - 1.53) / 2, root);
    for (const s of [-1, 1]) {
      rbox(0.12, 0.2, 0.6, 0.03, trim.trim, s * 0.49, GRIFFIN_BOOT.floor + 0.1, -1.18, root); // the arch hump in the boot, inboard of the tyre
      rbox(0.03, 0.3, -1.3 - (c.tail + 0.14), 0.01, trim.trim, s * (W / 2 - 0.1), GRIFFIN_BOOT.floor + 0.17, (-1.3 + c.tail + 0.14) / 2, root); // the boot's side trim
    }
    // The belts: the kit's, hanging from the B pillar (front) and the C pillar (back) and tucked to a buckle by each seat.
    const outer = W / 2 - 0.1;
    const post_ = c.bPillar + 0.005;
    const belt = (name: string, seat: Seat, out: number, inn: number, postZ: number, outTop: number, topY: number, lowOut: number, lowY: number) => {
      const hip = [seat.x, seat.y - 0.05, seat.z - 0.12];
      root.add(buildSeatBelt(name, { top: [outTop, topY, postZ], low: [lowOut, lowY, postZ], buckle: [inn, seat.y + 0.07, seat.z - 0.02], hip, lapOnly: false, mats: { webbing } }));
    };
    // The D-loops a few centimetres over a sitter's shoulder (her shoulder is about 0.52 m over the seat's point), so a worn belt lies
    // on it from the loop rather than passing over it (#305: they were 0.72 m up at the front, 0.6 m at the back).
    const LOOP_UP = 0.58;
    const frontTop = (seat: Seat) => ON.side(seat.y + LOOP_UP, post_) - 0.075;
    const innerAt = (y: number) => ON.side(y, -0.6) - 0.09; // inside the quarters' trim
    belt('driver', c.seats.driver, -outer, -0.08, post_, -frontTop(c.seats.driver), c.seats.driver.y + LOOP_UP, -innerAt(0.62), 0.62);
    belt('left', c.seats.left, outer, 0.08, post_, frontTop(c.seats.left), c.seats.left.y + LOOP_UP, innerAt(0.62), 0.62);
    const rearTop = (seat: Seat) => ON.side(seat.y + LOOP_UP, -1.25) - 0.075;
    belt('rearLeft', c.rear.rearLeft, outer, 0.1, -1.25, rearTop(c.rear.rearLeft), c.rear.rearLeft.y + LOOP_UP, innerAt(0.74), 0.74);
    belt('rearRight', c.rear.rearRight, -outer, -0.1, -1.25, -rearTop(c.rear.rearRight), c.rear.rearRight.y + LOOP_UP, -innerAt(0.74), 0.74);
  }

  // The steering wheel and its column, the gear lever, the handbrake, the pedals (the choke is only a hidden stand-in: it is injected).
  function addControls() {
    const face = zs - 0.32;
    const wheel = addSteeringColumn({ quad, root, c, face, black: PAL.black, shroud: { size: [0.1, 0.07, 0.11], mat: PAL.plastic }, modern: true, key: { at: [0.05, 0.045, 0.03], turn: -Math.PI / 2 } }); // on the column's centre side, as the photo of the real one's dash shows its barrel
    // Jess's small sports wheel: a thick rim on three spokes (left, right and down, the top open so you see the dials) with a red mark at the top.
    const rimR = 0.17;
    add(new THREE.TorusGeometry(rimR, 0.02, 8, 32).rotateX(Math.PI / 2), PAL.black, wheel);
    rbox(0.03, 0.044, 0.044, 0.01, PAL.red, 0, 0, rimR, wheel);
    rbox(0.09, 0.04, 0.07, 0.02, PAL.black, 0, 0, 0, wheel); // the boss
    for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) tube([0, 0, 0], [Math.sin(a) * rimR, 0, Math.cos(a) * rimR], 0.012, PAL.black, wheel, 5);
    addGrips(wheel, rimR);
    // The gear lever on the floor between the seats, with its gaiter: Jess's billet knob, a polished alloy barrel with a red top.
    const gear = new THREE.Group();
    gear.name = 'gearLever';
    gear.userData.keep = true;
    gear.position.set(0, 0.36, zs - 0.62);
    tube([0, 0, 0], [0, 0.26, 0], 0.008, PAL.steel, gear, 5);
    add(new THREE.CylinderGeometry(0.022, 0.02, 0.06, 16), PAL.chrome, gear).position.set(0, 0.28, 0);
    add(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 16), PAL.red, gear).position.set(0, 0.314, 0);
    root.add(gear);
    addGaiterAndHandbrake(root, c, { rubber: PAL.rubber, black: PAL.black, chrome: PAL.chrome });
    // The pedals, right-hand drive: Jess's are drilled alloy; each on an arm from the bulkhead.
    addPedals(root, { pivot: [0.62, 0.58], foot: [0.36, c.seats.driver.z + PEDAL_REACH], xs: [c.seats.driver.x + 0.17, c.seats.driver.x, c.seats.driver.x - 0.15], widths: [0.07, 0.07, 0.04], padMat: PAL.chrome });
    const choke = new THREE.Group(); // injected: no choke, but the pose code looks the knob up by name
    choke.name = 'chokeKnob';
    choke.userData.keep = true;
    choke.userData.baseZ = 0;
    choke.visible = false;
    root.add(choke);
    addStandIns(root, ['fuelTap', 'chokeLever']); // Quad poses these on a quad; a car has neither
  }

  // Jess's additions that are not on the car's shell: fluffy dice and an air freshener off the mirror, a sun strip with her name across the top of the
  // screen, the bass box in the boot (the hatch's own are on it: the spoiler and the sticker).
  function addJess() {
    tube([0, yt - 0.13, zt - 0.07], [0, yt - 0.26, zt - 0.08], 0.002, PAL.black, root, 3);
    const fluff = new THREE.MeshStandardMaterial({ color: 0xff7ac8, roughness: 1 });
    for (const [x, dy, r] of [[-0.025, 0.28, 0.3], [0.03, 0.3, -0.4]]) {
      const die = rbox(0.045, 0.045, 0.045, 0.012, fluff, x, yt - dy, zt - 0.08, root);
      die.rotation.set(r, r * 0.7, 0.2);
    }
    add(new THREE.ConeGeometry(0.03, 0.07, 3).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: 0x3fae4a, roughness: 0.8 }), root).position.set(0.06, yt - 0.22, zt - 0.075);
    const strip = label(1.2, 0.1, 600, (g, Wd, H) => {
      g.fillStyle = 'rgba(20,40,110,0.82)';
      g.fillRect(0, 0, Wd, H);
      g.fillStyle = '#f4f4f4';
      fitText(g, 'JESS', Wd / 2, H * 0.55, H * 0.7, Wd * 0.3);
    }, root);
    strip.name = 'jessStrip';
    // Lying on the outside of the glass, read from in front, as a sun strip is.
    const out = new THREE.Vector3(0, zs - zt, yt - ys).normalize(); // square to the glass, outwards (forward and up)
    const along = new THREE.Vector3(0, yt - ys, zt - zs).normalize();
    strip.position.set(0, ys + (yt - ys) * 0.88, zs + (zt - zs) * 0.88).addScaledVector(out, 0.006);
    const z = out.clone();
    const x = new THREE.Vector3().crossVectors(along, z).normalize();
    const y = new THREE.Vector3().crossVectors(z, x);
    strip.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    // The bass box in the boot, its speaker facing back out of the hatch.
    rbox(0.7, 0.32, 0.2, 0.02, new THREE.MeshStandardMaterial({ color: 0x232426, roughness: 0.9 }), 0.1, GRIFFIN_BOOT.floor + 0.175, -1.5, root);
    for (const [r, m, dz] of [[0.12, PAL.black, 0.101], [0.035, PAL.chrome, 0.102]] as const) {
      const cone = add(new THREE.CircleGeometry(r, 18), m, root);
      cone.position.set(0.1, GRIFFIN_BOOT.floor + 0.18, -1.5 - dz);
      cone.rotation.y = Math.PI;
    }
  }

  function addAnchors() {
    addCarAnchors(root, c, [-0.5, 0.22, c.tail - 0.14], CAR_FLOOR_TOP); // where the girls' feet go (#610, the back seats #1608): the floor and the pedals
  }

  return finishCar(quad, root, c, {
    wheels: layoutWheels,
    wheelFor: (w) => buildWheel(w, w.name === 'wheel_rr'),
    amber: PAL.amber,
    smoke: PAL.smoke,
    tailMat,
    clean: [trim.bucket, trim.bolster, trim.seat, trim.band, trim.floor, trim.dash, trim.card, trim.lining, trim.trim, ...bayMaterials()],
    casts: [paint, faded, PAL.rubber, PAL.black, PAL.plastic, PAL.primer, PAL.under, PAL.chrome],
    glass: PAL.glass,
  });
}

/** Lifts the hatch, 0 (shut) to 1 (swung up and back on its hinge), and stretches the two gas struts between the body and it. */
export const poseGriffinHatch = (model: THREE.Object3D, open: number): void => poseCarHatch(model, open, GRIFFIN_HATCH.open);
