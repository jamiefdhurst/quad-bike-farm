import * as THREE from 'three';
import { floorPlan, insideKit, lineAt, onDashFace, upright } from './carInside.ts';
import { addGrips, addStandIns, addSteeringColumn, rbox } from './carShell.ts';
import { add, addPedals, fitText, label, tube } from './cabModel.ts';
import { buildDash } from './dash.ts';
import type { DashState } from './dash.ts';
import { buildHandbrake } from './detail/cabControls.ts';
import { addPad, buildFrontSeat, buildRearBench, mergeUpholstery } from './detail/carSeats.ts';
import { boxUv, buildDoorCard, mirrorX } from './detail/doorCards.ts';
import { bevelBox, buildDashBlock, buildDashHood, buildDashMoulding, mergeTrim, paddedSlab, roundedLoop, skinRings, type Vec3 } from './detail/moulded.ts';
import { mesh } from './detail/parts.ts';
import { buildRadio } from './detail/radios.ts';
import { buildSteeringWheel } from './detail/steeringWheel.ts';
import { trimScale } from './detail/trim.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { CAR_FLOOR_TOP, PEDAL_REACH } from './footMarks.ts';
import { mergeStatic, sweepGeometry } from './quadGeometry.ts';
import { addHazardSwitch } from './quadModel.ts';
import { litFromWindows, putPanel } from './skinFit.ts';
import { VAUCLAIR_BODY, VAUCLAIR_BOOT, VAUCLAIR_CABIN as CAB, VAUCLAIR_DOOR, VAUCLAIR_LINES, VAUCLAIR_SHELF } from './vauclairBody.ts';
import { VAUCLAIR_SURFACE as ON, vauclairPanels } from './vauclairPanels.ts';

// The Vauclair's inside (#2319), after the photos: a basic one's, all greys. A square-shouldered box stands out of the dash over the dials and the middle
// vents, the heater's three round knobs and the radio are under it, a tray is let in to the top over the glovebox, and the seats and the door cards have a
// panel of the same small check. It has what you leave in it: pop in the door's pocket and CD cases in the tray.

export interface VauclairTrim {
  /** The seats' small check, the plain cloth round it, the seats' vinyl sides and the door cards. */
  check: THREE.MeshStandardMaterial; plain: THREE.MeshStandardMaterial; vinyl: THREE.MeshStandardMaterial; card: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial; dash: THREE.MeshStandardMaterial; lining: THREE.MeshStandardMaterial;
  /** The small black parts, the slots and hollows in them, and the seats' steel. */
  inner: THREE.Material; dark: THREE.Material; metal: THREE.Material;
}

export interface VauclairInsideOpts {
  quad: THREE.Group; root: THREE.Group; trim: VauclairTrim; webbing: THREE.Material; glass: THREE.Material; chrome: THREE.Material;
}

const c = VAUCLAIR_BODY;
const [zs, ys] = c.screenBase;
const FACE = zs - 0.32; // where the column comes out of the dash, as it always has
const BENCH_Y = c.rear.rearLeft.y - 0.036; // the back cushion's top, under where a sitter's weight is
const DRIVER = c.seats.driver;
const D = CAB.door;

/** The heater's panel: three knobs, each in a white ring of marks, the last one's red round to blue. */
function drawHeater(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#1a1b1c';
  g.fillRect(0, 0, w, h);
  const ring = (x: number, inks: readonly string[]) => {
    g.lineWidth = h * 0.05;
    const each = 5.2 / inks.length;
    for (const [i, ink] of inks.entries()) {
      g.strokeStyle = ink;
      g.beginPath();
      g.arc(x, h / 2, h * 0.36, Math.PI / 2 + 0.54 + i * each, Math.PI / 2 + 0.54 + (i + 0.8) * each);
      g.stroke();
      g.fillStyle = ink;
      g.beginPath();
      g.arc(x + Math.cos(Math.PI / 2 + 0.54 + (i + 0.4) * each) * h * 0.445, h / 2 + Math.sin(Math.PI / 2 + 0.54 + (i + 0.4) * each) * h * 0.445, h * 0.028, 0, Math.PI * 2);
      g.fill();
    }
  };
  ring(w * 0.18, ['#dededa', '#dededa', '#dededa', '#dededa', '#dededa']);
  ring(w * 0.5, ['#dededa', '#dededa', '#dededa', '#dededa']);
  ring(w * 0.82, ['#3f7fc0', '#3f7fc0', '#c8473a', '#c8473a']);
}

export function addVauclairInside({ quad, root, trim, webbing, glass, chrome }: VauclairInsideOpts): void {
  const { inner: INNER, dark } = trim;
  const kit = insideKit({ on: ON, root, inside: root, passing: false, mats: { card: trim.card, floor: trim.floor, dash: trim.dash, lining: trim.lining, inner: INNER, dark, glass, chrome, webbing } });
  const { grained, block, carpet } = kit;

  floor();
  sides();
  dash();
  seats();
  boot();
  belts();
  overhead();
  controls();
  for (const s of [-1, 1]) doorCard(s);
  mergeUpholstery(root, [trim.check, trim.plain, trim.card, trim.vinyl, trim.floor, trim.dash, trim.lining]);
  litter();

  // The carpet, up over the tunnel and the bulkhead, and the console along the tunnel with a tray in it ahead of the lever.
  function floor() {
    const front = zs - 0.09;
    carpet(1.34, 0.03, front + 0.835, 0, CAR_FLOOR_TOP - 0.015, (front - 0.835) / 2);
    carpet(1.12, 0.03, 0.605, 0, CAR_FLOOR_TOP - 0.015, -1.1375); // no further than the step up to the boot, or its end shows from behind, under the bumper
    for (const s of [-1, 1]) carpet(0.05, 0.035, 0.38, s * 0.69, CAR_FLOOR_TOP - 0.0125, -0.645); // out to the sills beside the back seat's feet
    carpet(1.366, 0.46, 0.04, 0, 0.54, zs - 0.085);
    carpet(1.32, 0.07, 0.04, 0, 0.285, zs - 0.085); // its foot inside the sills' paint, which come in there
    kit.tunnel([[front, 0.13], [0.3, 0.09], [0, 0.07], [-0.5, 0.075], [-0.72, 0.03], [-0.78, 0]]);
    kit.console(CAB.console, 0.092);
    const z = 0.315;
    mesh(paddedSlab(0.12, 0.075, 0.012, 0.004, false).rotateX(-Math.PI / 2 - 0.17).translate(0, lineAt(CAB.console, z) + 0.0005, z), dark, root); // the tray
    for (const x of [DRIVER.x, c.seats.left.x]) kit.floorMat(x, 0.17);
  }

  // The painted side behind each card and the card itself beside the back seat, and the arches over the back wheels.
  function sides() {
    const { r: ar, z: az, y: ay } = CAB.arch;
    kit.wheelArches(CAB.arch, { floor: VAUCLAIR_BOOT.floor, front: -1.61 }); // down to the floor all the way back, behind the tyres
    for (const s of [-1, 1]) {
      const over = (z: number) => Math.max(CAR_FLOOR_TOP - 0.01, ay + Math.sqrt(Math.max(0, (ar - 0.004) ** 2 - (z - az) ** 2))); // no lower than the arch, or it would show in it
      const [board, ledge] = kit.innerBoard(-1.37, -0.5, over, CAB.quarter.x, 0.905, VAUCLAIR_LINES.quarterGlass);
      mesh(boxUv(s > 0 ? board : mirrorX(board), 'vinyl'), trim.card, root);
      mesh(s > 0 ? ledge : mirrorX(ledge), trim.card, root);
      for (const card of [CAB.quarter, CAB.quarterLow]) root.add(buildDoorCard(card, { mats: { card: trim.card, black: INNER, bright: INNER }, side: s > 0 ? 1 : -1 }));
      // The panel of the check in it, as the doors have.
      const insert = boxUv(paddedSlab(0.6, 0.17, 0.04, 0.014, false).rotateY(-Math.PI / 2).translate(CAB.quarter.x - 0.003, 0.775, -0.9), 'houndstooth');
      mesh(s > 0 ? insert : mirrorX(insert), trim.check, root);
      // The rubber the door shuts on, down behind it and along the sill, which covers the painted edge round its card.
      const seal = [[0.681, 0.925, -0.4635], [0.681, 0.385, -0.4635], [0.679, 0.362, -0.45], ...[-0.42, -0.1, 0.2, 0.5, 0.7].map((z) => [Math.min(0.678, ON.side(0.352, z) - 0.02), 0.355, z])];
      mesh(sweepGeometry(seal.map(([x, y, z]) => new THREE.Vector3(s * x, y, z)), 0.0105, { radial: 6 }), INNER, root);
      block(0.012, 0.55, 0.08, 0.004, s * 0.689, 0.605, 0.7); // the footwell's outer side, across to the pillar ahead of the door along its back edge
      const out = ON.side(0.8, 0.74) - 0.03;
      block(0.026, 0.075, 1.2, 0.004, s * 0.673, 0.3105, 0.15); // the plastic tread along the sill
      block(out - 0.689, 0.5, 0.012, 0.003, (s * (out + 0.689)) / 2, 0.63, 0.666);
      const topOut = ON.side(0.885, 0.74) - 0.03; // (the side has leant in by there)
      block(topOut - 0.683, 0.012, 0.08, 0.003, (s * (topOut + 0.683)) / 2, 0.878, 0.7); // and its top
    }
  }

  // A door's card: grey vinyl with the panel of check in it, the pull along that, the catch let in to it, the winder, the speaker and the long pocket at its foot.
  function doorCard(s: number) {
    const d = root.getObjectByName(s > 0 ? 'doorLeft' : 'doorRight');
    if (!d) throw new TypeError('the Vauclair has no door to trim');
    const g = new THREE.Group();
    g.position.set(-s * VAUCLAIR_DOOR.x, 0, -VAUCLAIR_DOOR.hinge);
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material) => mesh(s > 0 ? geo : mirrorX(geo), mat, g);
    const [board, ledge] = kit.innerBoard(D.from - 0.003, 0.7, () => 0.348, D.x, 0.885, VAUCLAIR_LINES.doorGlass);
    put(boxUv(board, 'vinyl'), trim.card);
    put(ledge, trim.card);
    g.add(buildDoorCard(D, { mats: { card: trim.card, black: INNER, bright: INNER }, side: s > 0 ? 1 : -1 }));
    const flat = (from: number, to: number, foot: number, top: number, r: number, thick: number, out: number, fine = false) => paddedSlab(to - from, top - foot, r, thick, fine).rotateY(-Math.PI / 2).translate(D.x - out, (foot + top) / 2, (from + to) / 2);
    const I = CAB.insert;
    put(boxUv(flat(I.from, I.to, I.foot, I.top, 0.045, 0.016, 0.003, true), 'houndstooth'), trim.check);
    const P = CAB.pocket;
    const edge = roundedLoop(I.to - I.from + 0.008, I.top - I.foot + 0.008, 0.049, 5).map(([z, y]) => new THREE.Vector3(D.x - 0.002, (I.foot + I.top) / 2 + y, (I.from + I.to) / 2 + z));
    put(sweepGeometry([...edge, edge[0]], 0.0045, { radial: 5, caps: false }), INNER); // the bead round the cloth
    const pocket = flat(P.from, P.to, P.foot, P.top, 0.03, P.out, P.out / 2 - 0.004);
    const at = pocket.attributes.position;
    for (let i = 0; i < at.count; i++) if (at.getX(i) < D.x - 0.02) at.setX(i, at.getX(i) + (P.top - at.getY(i)) * 0.04); // it leans out towards its mouth
    pocket.computeVertexNormals();
    put(boxUv(pocket, 'plastic'), trim.dash);
    put(new THREE.BoxGeometry(P.out - 0.02, 0.003, P.to - P.from - 0.08).translate(D.x - P.out / 2 + 0.006, P.top + 0.0005, (P.from + P.to) / 2), dark); // its dark mouth
    // The pull: a thick rail along the cloth, turned up at its front end, with a slot under your fingers.
    for (const b of [flat(-0.33, 0.075, 0.635, 0.69, 0.022, 0.05, 0.024, true), flat(0.03, 0.078, 0.645, 0.752, 0.02, 0.046, 0.022, true)]) put(boxUv(b, 'plastic'), trim.dash);
    put(flat(-0.26, 0.0, 0.654, 0.672, 0.008, 0.004, 0.0485), dark);
    // The catch: a square frame let in to the cloth, and the lever across it.
    put(flat(0.265, 0.385, 0.735, 0.81, 0.012, 0.016, 0.011), INNER);
    put(flat(0.28, 0.37, 0.75, 0.795, 0.008, 0.004, 0.0185), dark);
    put(flat(0.287, 0.352, 0.761, 0.784, 0.008, 0.014, 0.022), INNER);
    // The speaker, let in to the front of the card: fine slats.
    put(flat(0.5, 0.63, 0.59, 0.83, 0.02, 0.012, 0.003), INNER);
    const slats: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 17; i++) slats.push(new THREE.BoxGeometry(0.004, 0.005, 0.1).translate(D.x - 0.0095, 0.61 + i * 0.0125, 0.565));
    put(mergeTrim(slats), dark);
    put(new THREE.CylinderGeometry(0.0045, 0.0045, 0.034, 8).translate(0.7, 0.9, -0.4), INNER); // the lock button, at the back of the sill
    d.userData.pocket = [s * (D.x - 0.032 - VAUCLAIR_DOOR.x), P.foot + 0.035, (P.from + P.to) / 2 - VAUCLAIR_DOOR.hinge]; // where the bottles stand (litter)
    d.add(g);
    mergeUpholstery(d, [trim.card, trim.dash, trim.check]);
    mergeStatic(d);
  }

  // The dash: one moulding across with the tray let in to its top, the box over the dials and the vents, and the middle on down to the console.
  function dash() {
    const scaled = (m: THREE.Mesh) => { trimScale(m.geometry, 'plastic'); return m; };
    const S = CAB.stack;
    root.add(scaled(buildDashMoulding(CAB.dash, trim.dash)), scaled(buildDashBlock({ x0: -S.half, x1: S.half, section: S.section, ease: 0.008 }, trim.dash)));
    pod();
    const well = scaled(buildDashHood(CAB.well, trim.dash));
    well.position.x = DRIVER.x;
    root.add(well);
    add(new THREE.BoxGeometry(0.38, 0.17, 0.008), dark, root).position.set(DRIVER.x, 0.845, 0.488); // behind the dials
    for (const s of [-1, 1]) rbox(0.4, 0.004, 0.014, 0.001, dark, s * 0.27, 0.9185, 0.8, root); // the slots that clear the screen
    const fixed = buildDash('vauclair');
    fixed.group.position.set(DRIVER.x, ys - 0.05, FACE - 0.04); // a fixed point
    fixed.group.rotation.x = 0.3;
    fixed.group.scale.setScalar(1.32); // the cluster's about a third of a metre wide
    fixed.group.userData.keep = true;
    root.add(fixed.group);
    quad.userData.dash = fixed;
    quad.userData.metalBody = true;
    quad.userData.podMount = null;
    for (const s of [-1, 1]) kit.vent(s * 0.645, 0.068, 0.076, 0.463, 0.822, 'vent');
    for (const s of [-1, 1]) kit.vent(s * 0.066, 0.118, 0.07, 0.4095, 0.868, 'vent');
    const onPod = onDashFace(CAB.pod.face, root);
    const onStack = onDashFace(S.face, root);
    // The square switches under the vents, on the driver's side: the hazards and the radio's work; and the plate with the car's name beside them.
    const push = (x: number, y: number, name?: string) => {
      const g = new THREE.Group();
      if (name) {
        g.name = name;
        g.userData.keep = true;
      }
      add(bevelBox(0.031, 0.022, 0.012, 0.002), INNER, g);
      rbox(0.012, 0.0022, 0.001, 0.0002, chrome, 0, 0.004, 0.0061, g);
      return onPod(g, x, y, 0.002);
    };
    push(-0.112, 0.789);
    push(-0.112, 0.764);
    const radioSwitch = push(-0.078, 0.764, 'pushRadio');
    const rest = radioSwitch.position.z;
    const hazard = addHazardSwitch(root, 0, 0, 0, { plate: false, w: 0.031, h: 0.022 });
    onPod(hazard, -0.078, 0.789, 0.002);
    push(-0.579, 0.857);
    push(-0.579, 0.832);
    onPod(add(paddedSlab(0.112, 0.036, 0.006, 0.004, false), INNER, root), 0.052, 0.7765, 0);
    const name = label(0.09, 0.026, 900, (g, w, h) => {
      g.fillStyle = '#8b8e92';
      fitText(g, '39D', w / 2, h * 0.54, h * 0.95, w * 0.9);
    }, root);
    onPod(name, 0.052, 0.7765, 0.0024);
    // The heater's panel with its three knobs, then the radio in its slot, and the ashtray's lid.
    const heater = label(0.268, 0.086, 1500, drawHeater, root);
    onStack(heater, 0, 0.678, 0.0012);
    if (heater.material instanceof THREE.Material) quad.userData.switchMarks = heater.material;
    for (const x of [-0.0858, 0, 0.0858]) onStack(kit.heaterKnob(0), x, 0.678, 0.001).rotateZ(x * 6 - 0.3);
    onStack(add(paddedSlab(0.25, 0.076, 0.008, 0.006, false), dark, root), 0, 0.587, 0.0005);
    const radio = buildRadio('cassette', { w: 0.2, h: 0.056 });
    onStack(radio, 0, 0.587, 0.0036);
    quad.userData.liveMaterials.push(radio.userData.faceMaterial);
    onStack(add(paddedSlab(0.15, 0.03, 0.006, 0.008, false), INNER, root), 0.02, 0.527, 0.0005);
    onStack(add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.012, 18).rotateX(Math.PI / 2), INNER, root), -0.095, 0.527, 0.003); // the lighter
    // The glovebox's lid, its edge, and the pull let in to its top corner.
    const lid = CAB.dash[0].section.slice(13).map(([z, y]): [number, number] => [y, z]);
    const front = (y: number) => lineAt(lid.slice(0, 5), y);
    const loop = roundedLoop(0.35, 0.108, 0.012, 4).map(([x, y]) => new THREE.Vector3(0.392 + x, 0.662 + y, front(0.662 + y) - 0.0016));
    mesh(sweepGeometry([...loop, loop[0]], 0.0016, { radial: 5, caps: false }), dark, root);
    const pull = add(paddedSlab(0.1, 0.03, 0.007, 0.01, false), INNER, root, 'glovebox');
    pull.position.set(0.29, 0.694, front(0.694) - 0.0015);
    add(new THREE.BoxGeometry(0.084, 0.016, 0.004), dark, root).position.set(0.29, 0.691, front(0.691) - 0.0086);
    const T = CAB.tray;
    add(paddedSlab(T.half * 2 - 0.02, 0.125, 0.016, 0.004, false).rotateX(-Math.PI / 2), INNER, root, 'dashTray').position.set(T.x, T.y - 0.003, T.z); // a rubber mat in the tray, so nothing slides
    quad.userData.tray = { x: T.x, y: T.y, z: T.z, half: T.half }; // where the CD cases lie (litter)
    const podUpdate = fixed.update;
    fixed.update = (state: DashState) => {
      podUpdate(state);
      radio.userData.setPower(!!state.radioOn && !!state.ignition);
      radioSwitch.position.z += (rest + (state.radioOn ? 0.0055 : 0) - radioSwitch.position.z) * 0.5; // pushed in while the radio's on
    };
  }

  /** The square-shouldered box over the dials and the vents: its front with the hole the dials look through, and its top running back down into the dash. */
  function pod() {
    const P = CAB.pod;
    const mid = (P.from + P.to) / 2;
    const half = (P.to - P.from) / 2;
    const arch = (x: number) => P.mid - P.drop * ((x - mid) / half) ** 2;
    // Its outline from the foot of its left side up, over and down the right, the corners rounded.
    const outline: [number, number][] = [[P.to, P.foot]];
    const corner = (s: number) => Array.from({ length: 7 }, (_, i): [number, number] => {
      const a = (i / 6) * (Math.PI / 2);
      const x = (s > 0 ? P.to : P.from) - s * P.r * (1 - Math.cos(a));
      return [x, arch((s > 0 ? P.to : P.from) - s * P.r) - P.r * (1 - Math.sin(a))];
    });
    outline.push(...corner(1));
    for (let i = 1; i < 14; i++) { const x = P.to - P.r + ((P.from - P.to + 2 * P.r) * i) / 14; outline.push([x, arch(x)]); }
    outline.push(...corner(-1).reverse(), [P.from, P.foot]);
    const ease = 0.006;
    const inset = (x: number, y: number): THREE.Vector2 => new THREE.Vector2(x + (mid - x) * (ease / half), y > 0.86 ? y - ease : Math.max(y, P.foot + ease));
    const shape = new THREE.Shape(outline.map(([x, y]) => inset(x, y)));
    const H = P.hole;
    shape.holes.push(new THREE.Path(roundedLoop(H.w + ease * 2, H.h + ease * 2, H.r + ease, 5).map(([x, y]) => new THREE.Vector2(DRIVER.x + x, H.y + y))));
    const [[z1, y1], [z0, y0]] = P.face;
    const lean = Math.atan2(z1 - z0, y1 - y0);
    const front = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: true, bevelSize: ease, bevelThickness: ease, bevelSegments: 3, curveSegments: 1 }).translate(0, -y0, ease).rotateX(lean).translate(0, y0, z0);
    grained(front);
    const base = 0.9;
    const back = ([[0.434, 1], [0.5, 1], [0.58, 0.97], [0.66, 0.83], [0.74, 0.52], [0.81, 0.08]] as const).map(([z, t]) => outline.map(([x, y]): Vec3 => [x, y > base ? base + (y - base) * t : y, y > base ? z : Math.min(z, 0.5)]));
    mesh(boxUv(skinRings(back, { crease: 0.9 }), 'plastic'), trim.dash, root);
  }

  // The front seats, their backs on the hinges the game tips them by, each with a fat headrest on two posts, and the bench behind them on its box.
  function seats() {
    const mats = { cloth: trim.check, plain: trim.plain, side: trim.vinyl, piping: INNER, metal: trim.metal, black: INNER };
    const n = CAB.seat;
    const { gap, ...pillow } = CAB.headrest;
    for (const [name, seat] of Object.entries(c.seats)) {
      const { cushion, back } = buildFrontSeat(n, { mats, door: seat.x > 0 ? 1 : -1 });
      const hinge = [seat.x, seat.y - 0.04, seat.z - 0.13];
      cushion.position.set(hinge[0], hinge[1] - n.hinge[0], hinge[2] - n.hinge[1]);
      back.name = `seatBack_${name}`;
      back.position.set(hinge[0], hinge[1], hinge[2]);
      const lean = new THREE.Matrix4().makeRotationX(-n.lean).multiply(new THREE.Matrix4().makeTranslation(0, n.back.len - n.below, 0));
      addPad(back, pillow, { ...mats, cloth: trim.plain, side: trim.plain }, lean.clone().multiply(new THREE.Matrix4().makeTranslation(0, gap, 0.012)), { up: true });
      mesh(mergeTrim([-1, 1].map((s) => new THREE.CylinderGeometry(0.0055, 0.0055, gap + 0.08, 8).translate(s * 0.065, gap / 2, -0.045))).applyMatrix4(lean), trim.metal, back);
      root.add(cushion, back);
    }
    const bench = buildRearBench(CAB.bench, { mats });
    bench.position.set(0, BENCH_Y, c.rear.rearLeft.z - 0.11);
    root.add(bench);
    mesh(boxUv(new THREE.BoxGeometry(1.0, BENCH_Y - 0.1 - CAR_FLOOR_TOP, 0.38).translate(0, (BENCH_Y - 0.1 + CAR_FLOOR_TOP) / 2, c.rear.rearLeft.z + 0.11), 'carpet'), trim.floor, root);
    const board = new THREE.Matrix4().makeTranslation(0, BENCH_Y + 0.22, c.rear.rearLeft.z - 0.11).multiply(new THREE.Matrix4().makeRotationX(-CAB.bench.lean)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -CAB.bench.back.thick[1] - 0.036));
    mesh(boxUv(new THREE.BoxGeometry(1.066, 0.42, 0.01), 'carpet').applyMatrix4(board), trim.floor, root); // carpet on its back
  }

  // The boot: a carpeted floor drawn in with the tail, plastic up its sides to the windows, the shelf over it, and the high sill the hatch shuts on.
  function boot() {
    const F = VAUCLAIR_BOOT.floor;
    const { x: ax, r: ar, z: az, y: ay } = CAB.arch;
    const arch = (z: number) => ay + Math.sqrt(Math.max(0, ar * ar - (z - az) ** 2)); // the wheel arches' tops
    const side = (z: number) => Math.min(ON.side(0.6, z), ON.side(0.9, z)) - 0.055;
    const tail = (x: number) => Math.max(ON.end(Math.min(x, 0.6), 0.6, -1), ON.end(Math.min(x, 0.6), 0.74, -1));
    mesh(boxUv(floorPlan([[ax, -1.42], [ax, -1.535], [side(-1.545), -1.545], [side(-1.75), -1.75], [side(-1.88), -1.88], [0.6, tail(0.6) + 0.05]], 0.03, F - 0.015), 'carpet'), trim.floor, root);
    mesh(floorPlan([[ax, -1.42], [ax, -1.535], [side(-1.545), -1.545], [side(-1.75), -1.75], [side(-1.88), -1.88], [0.6, tail(0.6) + 0.05]], 0.006, F - 0.033), dark, root); // and its underside
    mesh(floorPlan([[ax - 0.02, -1.42], [ax - 0.02, -1.8], [0.44, -1.88]], F - 0.41, 0.395), dark, root); // the solid block under it, so nothing underneath shows
    for (const s of [-1, 1]) rbox(0.2, 0.24, 0.008, 0.002, dark, s * 0.585, 0.385, -1.622, root); // behind the foot of each wheel's arch, whose carpet showed under the bumper
    rbox(1.08, F - CAR_FLOOR_TOP + 0.02, 0.03, 0.005, dark, 0, (F + CAR_FLOOR_TOP - 0.03) / 2, -1.45, root); // the step up from the cabin's floor to the boot's
    const wall = boxUv(skinRings([-1.345, -1.4, -1.47, -1.55, -1.65, -1.75, -1.85, -1.93, -1.985].map((z): Vec3[] => {
      const x = Math.min(0.67, side(z)) - (z < -1.9 ? (-1.9 - z) * 0.5 : 0);
      const out = Math.min(0.03, Math.max(0.004, ON.side(0.9, z) - 0.014 - x));
      return [[x, Math.max(F - 0.01, arch(z)), z], [x - 0.004, 0.7, z], [x - 0.002, 0.88, z], [x + 0.004, 0.898, z], [x + out, 0.905, z]];
    }), { crease: 0.9 }), 'plastic');
    for (const g of [wall, mirrorX(wall.clone())]) mesh(g, trim.dash, root);
    const { y, front, back, half } = VAUCLAIR_SHELF;
    mesh(boxUv(paddedSlab(half * 2, front - back, 0.03, 0.014).rotateX(-Math.PI / 2).translate(0, y - 0.001, (front + back) / 2), 'carpet'), trim.floor, root, 'parcelShelf');
    // The ledges it lies between, out from each side to it.
    const ledge = boxUv(skinRings([front + 0.01, -1.5, -1.62, -1.72, back - 0.02].map((z): Vec3[] => [[half + 0.006, y - 0.03, z], [half + 0.006, y + 0.002, z], [Math.min(0.672, side(z) + 0.004), y + 0.002, z]]), { crease: 0.9 }), 'plastic');
    for (const g of [ledge, mirrorX(ledge.clone())]) mesh(g, trim.dash, root);
    // The inside of the tail, up from the floor behind the lamps, over the sill at the foot of the hatch and out to it, bowed as the tail is.
    const sill = Array.from({ length: 17 }, (_, i) => 0.64 - (1.28 * i) / 16).map((x): Vec3[] => {
      const z = tail(Math.abs(x));
      return [[x, F, z + 0.062], [x, 0.76, z + 0.06], [x, 0.7695, z + 0.054], [x, 0.7695, z + 0.02], [x, 0.75, z + 0.016]];
    });
    grained(skinRings(sill, { crease: 0.7 }));
    rbox(0.07, 0.016, 0.022, 0.003, trim.metal, 0, 0.7765, tail(0) + 0.04, root); // the loop its catch shuts on
  }

  // The belts: the kit's, hanging from the pillar behind the door (front) and the back pillar (back), down to a reel on the card, and tucked to a buckle by each seat.
  function belts() {
    const reel = CAB.quarter.x - 0.015;
    kit.belt('driver', DRIVER, 0.12, -0.515, [reel, 0.62, -0.58]);
    kit.belt('left', c.seats.left, 0.12, -0.515, [reel, 0.62, -0.58]);
    kit.belt('rearLeft', c.rear.rearLeft, 0.1, -1.27, [reel - 0.012, 0.74, -1.27]);
    kit.belt('rearRight', c.rear.rearRight, 0.1, -1.27, [reel - 0.012, 0.74, -1.27]);
  }

  // The headlining, down over its edge each side to the tops of the doors and the windows, the pillars' trim, the visors, the lamp, the handles and the mirror.
  function overhead() {
    const lining = putPanel(root, vauclairPanels().lining, trim.lining, 'lining');
    boxUv(lining.geometry, 'vinyl');
    litFromWindows(lining);
    const L = VAUCLAIR_LINES;
    const tops: [number, number][] = [...L.doorTop.filter(([z]) => z < 0.2).map(([z, y]): [number, number] => [z, y]), [-0.53, 1.328], [-0.56, 1.321], [-0.71, 1.328], [-0.87, 1.32], [-0.95, 1.283], [-1.1, 1.25]];
    kit.roofEdge({ x: 0.56, tops, from: 0.17, to: -1.1 });
    kit.screenPillars([[0.5, 1.337, 0.17], ...L.screenSide], L.doorTop); // from a little way in along the roof, over the corner
    kit.doorPosts(L.doorRear, [0.9, 1.0, 1.1, 1.2, 1.28, 1.335], (y) => lineAt([[0.908, -0.53], [1.12, -0.538], [1.318, -0.554]], y));
    kit.backPosts(upright(L.quarterGlass.slice(5, 10)), L.hatchSide.slice(0, 6).map(([, y, z]): [number, number] => [y, z]), [0.915, 1.0, 1.07, 1.14, 1.2, 1.268, 1.312]);
    kit.visors(0.29, 0.1);
    kit.roofFittings(-0.05, 0.535, [[1, -0.2], [1, -0.78], [-1, -0.78]]); // a handle over every window but the driver's
    kit.mirror(1.258, 0.165);
  }

  // The steering wheel and its column, the gear lever, the handbrake and the pedals. No choke: a diesel has glow plugs, on the key.
  function controls() {
    const wheel = addSteeringColumn({ quad, root, c, face: FACE, black: INNER, shroud: { size: [0.1, 0.15, 0.115], mat: INNER }, modern: true, key: { at: [-0.0515, 0.05, 0.02], turn: Math.PI / 2 } }); // the key on its right side, the door's
    wheel.add(buildSteeringWheel({ r: c.rim, style: 'gable', mats: { rim: trim.dash, boss: INNER } }));
    wheel.traverse((o) => { if (o instanceof THREE.Mesh && o.material === trim.dash) boxUv(o.geometry, 'plastic'); });
    const shield = label(0.03, 0.036, 1000, (g, w, h) => {
      g.strokeStyle = '#b9bcbf';
      g.lineWidth = w * 0.07;
      g.strokeRect(w * 0.06, h * 0.05, w * 0.88, h * 0.9);
      g.fillStyle = '#b9bcbf';
      fitText(g, 'V', w / 2, h * 0.52, h * 0.62, w * 0.7);
    }, wheel);
    shield.name = 'badge_wheel';
    shield.position.set(0, 0.0186, c.rim * 0.01);
    shield.rotation.set(-Math.PI / 2, 0, Math.PI);
    addGrips(wheel, c.rim);
    const gear = new THREE.Group();
    gear.name = 'gearLever';
    gear.userData.keep = true;
    gear.position.set(0, 0.36, zs - 0.62);
    tube([0, 0, 0], [0, 0.25, 0], 0.0075, INNER, gear, 8);
    add(new THREE.LatheGeometry([[0, -0.036], [0.013, -0.036], [0.0155, -0.022], [0.0225, -0.002], [0.0245, 0.014], [0.0205, 0.028], [0.012, 0.0335], [0, 0.034]].map(([r, y]) => new THREE.Vector2(r, y)), 18), INNER, gear).position.set(0, 0.275, 0);
    root.add(gear);
    kit.gaiter(lineAt(CAB.console, zs - 0.62), zs - 0.62);
    const brake = buildHandbrake('slim', { mats: { plastic: INNER, greyPlastic: INNER } });
    brake.name = 'parkBrakeLever';
    brake.position.set(0, 0.405, DRIVER.z - 0.1);
    root.add(brake);
    rbox(0.046, 0.07, 0.075, 0.012, INNER, 0, 0.382, DRIVER.z - 0.1, root); // its foot on the tunnel, which it pivots in
    addPedals(root, { pivot: [0.62, 0.58], foot: [0.36, DRIVER.z + PEDAL_REACH], xs: [DRIVER.x + 0.17, DRIVER.x, DRIVER.x - 0.15], widths: [0.07, 0.07, 0.04], armMat: INNER, padMat: dark, ribMat: INNER });
    addStandIns(root, ['fuelTap', 'chokeLever', 'chokeKnob'], { baseZ: 0 }); // Quad poses these on a quad; a diesel car has none
  }

  // What lives in it (Jamie): two bottles of pop in the driver's door pocket and a few CD cases in the dash's tray.
  function litter() {
    const live = quad.userData.liveMaterials; // its own look: no mud, no wear
    const door = root.getObjectByName('doorRight');
    const at = door?.userData.pocket;
    const bottle = (dz: number, liquid: THREE.Material, cap: THREE.Material, print: THREE.Material, tall: number) => {
      const g = new THREE.Group();
      g.name = 'bottle';
      g.position.set(at[0], at[1], at[2] + dz);
      const body = [[0, 0], [0.024, 0], [0.0272, 0.01], [0.0272, 0.6], [0.025, 0.72], [0.0175, 0.88], [0.0125, 0.95], [0.0125, 1]].map(([r, t]) => new THREE.Vector2(r, t < 0.02 ? t : t * tall));
      add(new THREE.LatheGeometry(body, 16), liquid, g);
      add(new THREE.CylinderGeometry(0.0145, 0.0145, 0.02, 14), cap, g).position.y = tall + 0.006;
      add(new THREE.CylinderGeometry(0.0278, 0.0278, tall * 0.26, 16, 1, true), print, g).position.y = tall * 0.44;
      live.push(liquid, cap, print);
      door?.add(g);
    };
    const pop = (colour: number, roughness: number, opacity = 1) => Object.assign(paletteMaterial('plastic', { colour }).clone(), { roughness, transparent: opacity < 1, opacity });
    if (at) {
      bottle(-0.17, pop(0x3a1c0e, 0.15, 0.85), pop(0xb02020, 0.5), pop(0xc8302a, 0.6), 0.24); // cola, half drunk
      bottle(0.13, pop(0xaecbd6, 0.1, 0.6), pop(0x2a62b8, 0.5), pop(0x3f78b4, 0.6), 0.22); // water
    }
    const tray = quad.userData.tray;
    const plastic = pop(0x202224, 0.3);
    live.push(plastic);
    const cdCase = (dx: number, dz: number, yaw: number, colour: string, title: string, layer: number) => {
      const g = new THREE.Group();
      g.position.set(tray.x + dx, tray.y + 0.006 + layer * 0.0105, tray.z + dz);
      g.rotation.y = yaw;
      rbox(0.142, 0.01, 0.125, 0.002, plastic, 0, 0, 0, g);
      const cover = label(0.12, 0.12, 900, (cx, w, h) => {
        cx.fillStyle = colour;
        cx.fillRect(0, 0, w, h);
        cx.fillStyle = 'rgba(255,255,255,0.85)';
        fitText(cx, title, w / 2, h * 0.2, h * 0.12, w * 0.8);
      }, g);
      if (cover.material instanceof THREE.Material) cover.material.transparent = false; // (a label is always one material)
      cover.rotation.set(-Math.PI / 2, 0, Math.PI); // lying flat, the top of its cover away from you, so it reads from the driver's seat
      live.push(cover.material);
      cover.position.y = 0.0055;
      root.add(g);
    };
    cdCase(-0.079, 0.0, 0.05, '#3b5f8a', 'NOW 37', 0); // two side by side across the tray...
    cdCase(0.08, 0.0, -0.05, '#c2a23a', 'HITS 98', 0);
    cdCase(-0.02, 0.0, 0.3, '#2d2d2d', 'DRIVING', 1); // ...and one dropped on top of them
  }
}
