import * as THREE from 'three';
import { addGrips, addSteeringColumn, addStandIns, rbox } from './carShell.ts';
import { add, addPedals, fitText, label, tube } from './cabModel.ts';
import { buildDash } from './dash.ts';
import type { DashState } from './dash.ts';
import { buildSeatBelt } from './detail/belts.ts';
import { buildHandbrake } from './detail/cabControls.ts';
import { buildFrontSeat, buildRearBench, mergeUpholstery, padHeight } from './detail/carSeats.ts';
import { decalMesh } from './detail/decals.ts';
import { boxUv, buildDoorCard, mirrorX } from './detail/doorCards.ts';
import { mergeStatic } from './quadGeometry.ts';
import { buildDashBlock, buildDashHood, buildDashMoulding, capRing, mergeTrim, paddedSlab, roundedLoop, skinRings, type Vec3 } from './detail/moulded.ts';
import { mesh } from './detail/parts.ts';
import { buildRadio } from './detail/radios.ts';
import { buildSteeringWheel } from './detail/steeringWheel.ts';
import { trimScale } from './detail/trim.ts';
import { CAR_FLOOR_TOP, PEDAL_REACH } from './footMarks.ts';
import { GRIFFIN_BODY, GRIFFIN_BOOT, GRIFFIN_CABIN as CAB, GRIFFIN_DOOR, GRIFFIN_LINES } from './griffinBody.ts';
import { GRIFFIN_SURFACE as ON, griffinPanels } from './griffinPanels.ts';
import { sweepGeometry } from './quadGeometry.ts';
import { addHazardSwitch } from './quadModel.ts';
import { LIT_FACING, litFromWindows, putPanel } from './skinFit.ts';

// The Griffin's inside (#2318), after the photos of the same car as its outside: a grey dash with a fat roll along its front and a round hood over the
// dials, cloth-covered cards on the doors, a print of pinks and purples on the seats, and a console down the tunnel. Jess's own has her bucket seats, her small
// wheel, her billet knob and her drilled pedals; one that isn't hers has what it left the factory with. A `passing` one has none of the small things.

export interface GriffinTrim {
  /** Jess's buckets' cloth, the factory seats' print, the plain cloth on the cards and round the seats, and the seats' vinyl. */
  bucket: THREE.MeshStandardMaterial; print: THREE.MeshStandardMaterial; card: THREE.MeshStandardMaterial; vinyl: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial; dash: THREE.MeshStandardMaterial; lining: THREE.MeshStandardMaterial;
  /** The small black parts, and the seats' steel. */
  inner: THREE.Material; metal: THREE.Material;
}

export interface GriffinInsideOpts {
  quad: THREE.Group; root: THREE.Group; trim: GriffinTrim; webbing: THREE.Material;
  dark: THREE.Material; glass: THREE.Material; chrome: THREE.Material; red: THREE.Material; rubber: THREE.Material; own: boolean; passing: boolean;
}

type Seat = { x: number; y: number; z: number };
const c = GRIFFIN_BODY;
const [zs, ys] = c.screenBase;
const FACE = zs - 0.32; // where the column comes out of the dash, as it always has
const BENCH_Y = c.rear.rearLeft.y - 0.036; // the back cushion's top, under where a sitter's weight is
const DRIVER = c.seats.driver;

/** The height of a line of [forward, up] points at z, running on straight past its ends. */
function lineAt(line: readonly (readonly [number, number])[], z: number): number {
  const found = line.findIndex(([at]) => at <= z);
  const k = found < 0 ? line.length - 1 : Math.max(1, found);
  const [[z0, y0], [z1, y1]] = [line[k - 1], line[k]];
  return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
}

/** The heater's panel, white on black: three knobs' marks with the fan's speeds over the middle one, and the slot that shuts the outside air. */
function drawHeater(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#161718';
  g.fillRect(0, 0, w, h);
  g.lineCap = 'round';
  g.lineWidth = h * 0.028;
  const [y, r] = [h * 0.4, h * 0.27];
  const arc = (x: number, a: number, b: number, ink: string) => { g.strokeStyle = ink; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
  for (const x of [w * 0.17, w * 0.83]) for (const [a, b] of [[2.6, 3.7], [3.95, 4.6], [-1.3, -0.5], [-0.2, 0.7], [1, 1.9]]) arc(x, a, b, '#e8e8e4');
  arc(w * 0.17, -1.25, -0.95, '#d8261c');
  arc(w * 0.17, 0.75, 1.05, '#2f7fd0');
  g.fillStyle = '#e8e8e4';
  for (const [i, t] of ['1', '2', '3', '4'].entries()) {
    const a = -2.6 + i * 0.6;
    fitText(g, t, w / 2 + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12, h * 0.1, h * 0.12);
  }
  g.fillStyle = '#0a0a0b';
  g.beginPath();
  g.roundRect(w * 0.06, h * 0.78, w * 0.88, h * 0.17, h * 0.08);
  g.fill();
  g.strokeStyle = '#e8e8e4';
  g.lineWidth = h * 0.016;
  for (const x of [w * 0.2, w * 0.8]) { // a car from the side, with the air's way in to it or round in it
    g.beginPath();
    g.moveTo(x - h * 0.09, h * 0.89);
    g.lineTo(x - h * 0.05, h * 0.83);
    g.lineTo(x + h * 0.03, h * 0.83);
    g.lineTo(x + h * 0.09, h * 0.89);
    g.closePath();
    g.stroke();
  }
}

/** Whether a texture's image is a canvas to draw on (a label's is: cabModel.ts canvasTexture). */
function isCanvas(x: unknown): x is HTMLCanvasElement {
  return typeof x === 'object' && x !== null && 'getContext' in x && typeof x.getContext === 'function';
}

/** How far down a window's edge comes at z: the lowest its outline is there. */
function footOf(loop: readonly (readonly [number, number])[], z: number): number {
  let low = Infinity;
  loop.forEach(([z0, y0], i) => {
    const [z1, y1] = loop[(i + 1) % loop.length];
    if ((z - z0) * (z - z1) <= 0 && z0 !== z1) low = Math.min(low, y0 + ((y1 - y0) * (z - z0)) / (z1 - z0));
  });
  return Number.isFinite(low) ? low : 0;
}

export function addGriffinInside({ quad, root, trim, webbing, dark, glass, chrome, red, rubber, own, passing }: GriffinInsideOpts): void {
  const inside = passing ? new THREE.Group() : root; // where the small things go: on a car going by, nowhere
  const INNER = trim.inner;
  /** A part in the dash's grained plastic. */
  const grained = (g: THREE.BufferGeometry, parent: THREE.Object3D = root) => mesh(boxUv(g, 'plastic'), trim.dash, parent);
  const block = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, parent: THREE.Object3D = root) => boxUv(rbox(w, h, d, r, trim.dash, x, y, z, parent).geometry, 'plastic');

  floor();
  sides();
  dash();
  seats();
  boot();
  belts();
  overhead();
  controls();
  for (const s of [-1, 1]) doorCard(s);
  mergeUpholstery(root, [trim.bucket, trim.print, trim.card, trim.vinyl, trim.floor, trim.dash, trim.lining]);

  // The carpet, up over the tunnel and the bulkhead, and the console along the tunnel with the lever's hole and a cup's.
  function floor() {
    const carpet = (w: number, h: number, d: number, x: number, y: number, z: number) => mesh(boxUv(new THREE.BoxGeometry(w, h, d).translate(x, y, z), 'carpet'), trim.floor, root);
    const front = zs - 0.09;
    carpet(1.34, 0.03, front + 0.86, 0, CAR_FLOOR_TOP - 0.015, (front - 0.86) / 2);
    carpet(1.12, 0.03, 0.56, 0, CAR_FLOOR_TOP - 0.015, -1.14);
    carpet(1.366, 0.46, 0.04, 0, 0.54, zs - 0.085);
    carpet(1.32, 0.07, 0.04, 0, 0.285, zs - 0.085); // its foot inside the sills' paint, which come in there
    const hump = (z: number, h: number) => [[-0.14, 0], [-0.112, 0.14], [-0.096, 0.6], [-0.074, 0.93], [0, 1], [0.074, 0.93], [0.096, 0.6], [0.112, 0.14], [0.14, 0]].map(([x, t]): Vec3 => [x, CAR_FLOOR_TOP - 0.002 + h * t, z]);
    mesh(trimScale(skinRings([hump(front, 0.13), hump(0.3, 0.09), hump(0, 0.07), hump(-0.5, 0.075), hump(-0.72, 0.03), hump(-0.78, 0)], { crease: 1 }), 'carpet'), trim.floor, root);
    const side = 0.088;
    const rings = CAB.console.map(([z, top]): Vec3[] => [[-side, CAR_FLOOR_TOP, z], [-side * 0.97, top - 0.014, z], [-side * 0.9, top - 0.003, z], [-side * 0.8, top, z], [side * 0.8, top, z], [side * 0.9, top - 0.003, z], [side * 0.97, top - 0.014, z], [side, CAR_FLOOR_TOP, z]]);
    grained(mergeTrim([skinRings(rings, { crease: 0.9 }), capRing(rings[rings.length - 1], [0, 0, -1])]));
    if (passing) return;
    for (const [z, r] of [[-0.02, 0.036]]) { // the cup's place, a dished ring behind the lever
      add(new THREE.TorusGeometry(r, 0.004, 6, 24).rotateX(Math.PI / 2), INNER, root).position.set(0, lineAt(CAB.console, z) + 0.001, z);
      add(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), dark, root).position.set(0, lineAt(CAB.console, z) + 0.0015, z);
    }
    for (const x of [DRIVER.x, c.seats.left.x]) { // a mat in front of each seat, bound round its edge
      mesh(boxUv(paddedSlab(0.4, 0.42, 0.05, 0.008).rotateX(-Math.PI / 2).translate(x, CAR_FLOOR_TOP + 0.003, 0.2), 'carpet'), trim.floor, root);
      const edge = roundedLoop(0.4, 0.42, 0.05, 5).map(([a, b]) => new THREE.Vector3(x + a, CAR_FLOOR_TOP + 0.005, 0.2 + b));
      mesh(sweepGeometry([...edge, edge[0]], 0.0035, { radial: 5, caps: false }), INNER, root);
    }
  }

  // The painted side behind each card and the card itself beside the back seat, and the arches over the back wheels.
  function sides() {
    const { x: ax, r: ar, z: az, y: ay } = CAB.arch;
    for (const s of [-1, 1]) {
      const ring = (x: number, r: number) => Array.from({ length: 25 }, (_, i): Vec3 => { // its back upright, inside the bumper's corner, and down only to the boot's floor there, or it hangs in view under the bumper
        const z = Math.max(CAB.arch.back, az + r * Math.cos((i * Math.PI) / 24));
        return [x, Math.max(z < GRIFFIN_BOOT.front ? GRIFFIN_BOOT.floor - 0.02 : CAR_FLOOR_TOP, ay + r * Math.sin((i * Math.PI) / 24)), z];
      });
      const lip = ring(ax, ar - 0.016);
      const arch = boxUv(mergeTrim([skinRings([ring(0.676, ar), ring(ax + 0.014, ar), ring(ax + 0.004, ar - 0.005), lip], { crease: 0.9 }), capRing(lip, [-1, 0, 0])]), 'carpet');
      mesh(s > 0 ? arch : mirrorX(arch), trim.floor, root);
      const over = (z: number) => Math.max(CAR_FLOOR_TOP - 0.01, ay + Math.sqrt(Math.max(0, (ar - 0.004) ** 2 - (z - az) ** 2))); // no lower than the arch, or it would show in it
      const [board, ledge] = innerBoard(-1.37, -0.445, over, CAB.quarter.x, 0.915, GRIFFIN_LINES.quarterGlass);
      mesh(boxUv(s > 0 ? board : mirrorX(board), 'cloth'), trim.card, root); // the cloth runs on to the wheel arch, so no paint shows round the card
      mesh(s > 0 ? ledge : mirrorX(ledge), trim.card, root);
      for (const card of [CAB.quarter, CAB.quarterLow]) root.add(buildDoorCard(card, { mats: { card: trim.card, black: INNER, bright: INNER }, side: s > 0 ? 1 : -1, fine: !passing }));
      // The rubber the door shuts on, down behind it and along the sill, which covers the painted edge round its card.
      if (!passing) mesh(sweepGeometry([[0.681, 0.925, -0.4035], [0.681, 0.345, -0.4035], [0.679, 0.322, -0.39], ...[-0.36, 0, 0.25, 0.5, 0.735].map((z) => [Math.min(0.678, ON.side(0.316, z) - 0.02), 0.318, z])].map(([x, y, z]) => new THREE.Vector3(s * x, y, z)), 0.0105, { radial: 6 }), INNER, root);
      block(0.012, 0.55, 0.08, 0.004, s * 0.689, 0.605, 0.7); // the footwell's outer side, across to the pillar ahead of the door along its back edge
      const out = ON.side(0.8, 0.76) - 0.03;
      block(0.026, 0.044, 1.06, 0.004, s * 0.673, 0.2905, 0.17); // the plastic tread along the sill
      block(out - 0.689, 0.5, 0.012, 0.003, (s * (out + 0.689)) / 2, 0.63, 0.666);
      block(out - 0.683, 0.012, 0.08, 0.003, (s * (out + 0.683)) / 2, 0.878, 0.7); // and its top
    }
  }

  /** The inside of a side below its window, from z to z: up from `foot` just behind the card at `x`, and the cloth's edge turned over from its top to the glass at `top`. The left's. */
  function innerBoard(z0: number, z1: number, foot: (z: number) => number, x: number, top: number, glass: readonly (readonly [number, number])[]): [THREE.BufferGeometry, THREE.BufferGeometry] {
    const zs_ = Array.from({ length: 41 }, (_, i) => z0 + ((z1 - z0) * i) / 40); // close enough to follow the wheel arch
    const at = (z: number) => Math.max(x + 0.004, Math.min(x + 0.0135, ON.side(top, z) - 0.02, ON.side(Math.max(foot(z), 0.5), z) - 0.02)); // never level with the card on it
    return [
      skinRings(zs_.map((z): Vec3[] => [[at(z), foot(z), z], [at(z), top - 0.012, z]]), { flip: true }),
      boxUv(skinRings(zs_.map((z): Vec3[] => [[x - 0.001, top - 0.022, z], [x, top - 0.008, z], [x + 0.005, top - 0.001, z], [Math.max(x + 0.007, ON.side(top, z) - 0.01), top + 0.002, z], [ON.side(top + 0.02, z) - 0.0115, Math.min(top + 0.03, Math.max(top + 0.003, footOf(glass, z) - 0.004)), z]]), { crease: 0.9, flip: true }), 'cloth'),
    ];
  }

  // A door's card: cloth down to a moulded plastic foot with the speaker's slats in it, the black catch with the handle hooked down from it, and the winder.
  function doorCard(s: number) {
    const d = root.getObjectByName(s > 0 ? 'doorLeft' : 'doorRight');
    if (!d) throw new TypeError('the Griffin has no door to trim');
    const g = new THREE.Group();
    g.position.set(-s * GRIFFIN_DOOR.x, 0, -GRIFFIN_DOOR.hinge);
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material) => mesh(s > 0 ? geo : mirrorX(geo), mat, g);
    const D = CAB.door;
    const [board, ledge] = innerBoard(D.from - 0.003, 0.72, () => 0.312, D.x, 0.868, GRIFFIN_LINES.doorGlass);
    put(boxUv(board, 'cloth'), trim.card);
    put(ledge, trim.card);
    g.add(buildDoorCard(D, { mats: { card: trim.card, black: INNER, bright: INNER }, side: s > 0 ? 1 : -1, fine: !passing }));
    const K = CAB.kick;
    const flat = (w: number, h: number, r: number, thick: number, z: number, y: number, out: number) => paddedSlab(w, h, r, thick).rotateY(-Math.PI / 2).translate(D.x - out, y, z);
    put(boxUv(flat(K.to - K.from, K.top - K.foot, 0.035, 0.018, (K.from + K.to) / 2, (K.foot + K.top) / 2, 0.005), 'plastic'), trim.dash);
    if (!passing) {
      const slats: THREE.BufferGeometry[] = [];
      const [g0, g1] = K.grille;
      for (let i = 0; i < 9; i++) { // the slats, their back ends cut on a curve
        const y = K.foot + 0.022 + i * 0.0145;
        const from = g0 + 0.09 * (i / 8) ** 2;
        slats.push(new THREE.BoxGeometry(0.006, 0.0075, g1 - from).translate(D.x - 0.015, y, (from + g1) / 2));
      }
      put(boxUv(mergeTrim(slats), 'plastic'), trim.dash);
      put(boxUv(flat(0.56, 0.105, 0.05, 0.034, -0.06, 0.428, 0.02), 'plastic'), trim.dash); // the pocket, standing out behind them
      put(new THREE.BoxGeometry(0.012, 0.006, 0.5).translate(D.x - 0.021, 0.4785, -0.06), dark); // and its mouth
      const H = CAB.pull;
      const black = [
        flat(0.2, 0.086, 0.034, 0.036, H.z, H.y, 0.008), flat(0.094, 0.042, 0.016, 0.01, H.z + 0.008, H.y - 0.002, 0.0265),
        // The pull, as thick as three fingers, swelling out of the housing's back end and flattening on to the card at its foot.
        skinRings(([[0.014, H.z - 0.056, H.y - 0.008, 0.034, 0.02], [0.026, H.z - 0.082, H.y - 0.034, 0.025, 0.018], [0.036, H.z - 0.104, H.y - 0.068, 0.0185, 0.015], [0.035, H.foot[0] + 0.012, H.foot[1] + 0.034, 0.0175, 0.013], [0.02, H.foot[0], H.foot[1] + 0.006, 0.0195, 0.014], [0.004, H.foot[0] - 0.003, H.foot[1] - 0.008, 0.017, 0.01]] as const)
          .map(([out, z, y, wide, thick]) => Array.from({ length: 12 }, (_, i): Vec3 => { const a = (i * Math.PI) / 6; return [D.x - out + Math.sin(a) * thick, y + Math.cos(a) * wide * 0.35, z + Math.cos(a) * wide * 0.94]; })), { closed: true }),
      ];
      for (const b of black) put(b, INNER);
      put(flat(0.078, 0.026, 0.011, 0.012, H.z + 0.008, H.y - 0.004, 0.0335), dark); // the catch you pull, in its hollow
      for (let i = 0; i < 5; i++) put(new THREE.BoxGeometry(0.006, 0.0022, [0.018, 0.026, 0.029, 0.026, 0.018][i]).translate(D.x - 0.0265, H.y - 0.011 + i * 0.0055, H.z + 0.077), dark); // the tweeter's slots
      put(new THREE.CylinderGeometry(0.0045, 0.0045, 0.034, 8).translate(0.7, 0.885, -0.35), INNER); // the lock button, at the back of the sill
    }
    d.add(g);
    mergeUpholstery(d, [trim.card, trim.dash]);
    mergeStatic(d);
  }

  // The dash: one moulding with the roll along its front, the middle standing out of it, the hood over the dials and the little one over the clock.
  function dash() {
    const moulding = buildDashMoulding(CAB.dash, trim.dash);
    trimScale(moulding.geometry, 'plastic');
    const S = CAB.stack;
    const stack = buildDashBlock({ x0: -S.half, x1: S.half, section: S.section, ease: 0.008 }, trim.dash);
    trimScale(stack.geometry, 'plastic');
    const hood = buildDashHood(CAB.hood, trim.dash);
    trimScale(hood.geometry, 'plastic');
    hood.position.x = DRIVER.x;
    const over = buildDashHood(CAB.clock, trim.dash);
    trimScale(over.geometry, 'plastic');
    root.add(moulding, stack, hood, over);
    const R = CAB.roll;
    if (!passing) for (const s of [-1, 1]) for (const x of R.collars) if (s > 0 || x > 0.5) grained(new THREE.CylinderGeometry(R.r + 0.005, R.r + 0.005, 0.02, 28).rotateZ(Math.PI / 2).translate(s * x, R.y, R.z)); // the bands round the roll beside each vent
    add(paddedSlab(0.372, 0.18, 0.086, 0.01), dark, root).position.set(DRIVER.x, 0.86, 0.474); // behind the dials, the shape of the hood's mouth
    rbox(0.224, 0.044, 0.004, 0.002, dark, 0, 0.9, 0.544, root); // and the clock
    if (!passing) for (const s of [-1, 1]) rbox(0.42, 0.004, 0.016, 0.001, dark, s * 0.3, 0.9205, 0.765, root); // the slot that clears the screen
    const fixed = buildDash('griffin');
    fixed.group.position.set(DRIVER.x, ys - 0.05, FACE - 0.04); // a fixed point
    fixed.group.rotation.x = 0.3;
    for (const ch of fixed.group.children) ch.position.y -= 0.018; // the cluster's drawn lower inside its group, down in the pocket under the hood
    fixed.group.scale.setScalar(1.35); // the cluster's about 0.32 m wide
    fixed.group.userData.keep = true;
    inside.add(fixed.group);
    quad.userData.dash = fixed;
    quad.userData.metalBody = true;
    quad.userData.podMount = null;
    // A vent let in to the roll: a black surround, its slats and the tab that turns them.
    const vent = (x: number, w: number, h: number, z: number, y: number) => {
      const v = new THREE.Group();
      v.position.set(x, y, z);
      v.rotation.x = 0.12;
      rbox(w, h, 0.02, 0.006, INNER, 0, 0, 0.006, v);
      rbox(w - 0.012, h - 0.014, 0.004, 0.001, dark, 0, 0, -0.0035, v);
      const n = Math.round(h / 0.0118);
      for (let i = 0; i < n; i++) rbox(w - 0.012, 0.003, 0.012, 0.001, INNER, 0, (i - (n - 1) / 2) * 0.0105, -0.0065, v).rotation.x = 0.4;
      rbox(0.03, 0.008, 0.01, 0.002, INNER, 0, 0, -0.012, v);
      inside.add(v);
    };
    for (const s of [-1, 1]) vent(s * 0.605, 0.118, 0.096, R.z - R.r - 0.002, R.y + 0.004);
    for (const s of [-1, 1]) vent(s * 0.082, 0.104, 0.078, 0.408, 0.807);
    const zAt = (y: number) => { const [[z0, y0], [z1, y1]] = S.face; return z0 + ((z1 - z0) * (y - y0)) / (y1 - y0); };
    const TILT = -Math.atan2(S.face[1][0] - S.face[0][0], S.face[0][1] - S.face[1][1]);
    /** Stands a thing drawn to face +z on the middle's front, at x and y, `out` from it. */
    const onStack = <O extends THREE.Object3D>(o: O, x: number, y: number, out: number): O => {
      o.position.set(x, y, zAt(y) - out);
      o.rotation.set(TILT, Math.PI, 0, 'YXZ');
      inside.add(o);
      return o;
    };
    // The clock in the hood over the vents: orange digits, dark with no power.
    const drawClock = (g: CanvasRenderingContext2D, w: number, h: number, text: string, lit: boolean) => {
      g.fillStyle = '#0a0a0a';
      g.fillRect(0, 0, w, h);
      if (!lit) return;
      g.fillStyle = '#ff8a2a';
      fitText(g, text, w / 2, h / 2 + h * 0.04, h * 0.7, w * 0.6);
    };
    const clock = label(0.12, 0.03, 900, (g, w, h) => drawClock(g, w, h, '12:45', true), inside);
    clock.position.set(0, 0.9, 0.5405);
    clock.rotation.y = Math.PI;
    quad.userData.liveMaterials.push(clock.material);
    const hazard = addHazardSwitch(inside, 0, 0.8, 0.406, { plate: false, w: 0.034, h: 0.026 });
    hazard.rotation.y = Math.PI;
    // The heater's panel with its three knobs and the slide under them, and the radio.
    const heater = label(0.262, 0.118, 1500, drawHeater, inside);
    onStack(heater, 0, 0.696, 0.0012);
    if (heater.material instanceof THREE.Material) quad.userData.switchMarks = heater.material;
    for (const x of [-0.0865, 0, 0.0865]) {
      const knob = new THREE.Group();
      add(new THREE.CylinderGeometry(0.0215, 0.0235, 0.012, 24).rotateX(Math.PI / 2).translate(0, 0, 0.006), INNER, knob);
      rbox(0.012, 0.04, 0.012, 0.004, INNER, 0, 0, 0.016, knob);
      rbox(0.0022, 0.013, 0.001, 0.0002, chrome, 0, 0.0125, 0.0223, knob);
      knob.rotation.z = x * 4;
      onStack(knob, x, 0.7075, 0.001).rotateZ(x * 4);
    }
    onStack(add(paddedSlab(0.017, 0.026, 0.005, 0.016), INNER, inside), 0.02, 0.6485, 0.008);
    onStack(add(paddedSlab(0.262, 0.078, 0.006, 0.006), INNER, inside), 0, 0.592, 0.0005);
    const radio = buildRadio('headunit', { w: 0.2, h: 0.06 });
    onStack(radio, 0, 0.592, 0.0036);
    quad.userData.liveMaterials.push(radio.userData.faceMaterial);
    // The glovebox's lid on the passenger's side: the line round it and the oval its lock is in.
    if (!passing) {
      const lid = CAB.dash[0].section.slice(12);
      const face = (y: number) => lineAt(lid.slice(0, 5).map(([z, up]): [number, number] => [up, z]), y) - 0.0004;
      const loop = roundedLoop(0.4, 0.13, 0.022, 5).map(([x, y]) => new THREE.Vector3(0.36 + x, 0.672 + y, face(0.672 + y)));
      mesh(sweepGeometry([...loop, loop[0]], 0.0016, { radial: 5, caps: false }), dark, root);
      add(paddedSlab(0.1, 0.044, 0.0215, 0.008), trim.dash, root).position.set(0.36, 0.69, face(0.69) - 0.001);
      add(new THREE.CylinderGeometry(0.009, 0.009, 0.004, 16).rotateX(Math.PI / 2), chrome, root).position.set(0.36, 0.69, face(0.69) - 0.0062);
    }
    // The lights' knob and two rockers at the driver's right, under the end vent: the knob turns with the light switch.
    const lights = new THREE.Group();
    lights.position.set(DRIVER.x - 0.225, 0.69, 0.4885);
    lights.rotation.x = -0.18;
    inside.add(lights);
    rbox(0.15, 0.07, 0.01, 0.004, INNER, 0, 0, 0, lights);
    const knob = new THREE.Group();
    knob.name = 'lightsKnob';
    knob.userData.keep = true;
    knob.position.set(-0.036, 0, -0.006);
    add(new THREE.CylinderGeometry(0.0235, 0.025, 0.012, 24).rotateX(Math.PI / 2), INNER, knob);
    rbox(0.011, 0.04, 0.012, 0.004, INNER, 0, 0, -0.01, knob);
    rbox(0.0022, 0.013, 0.001, 0.0002, chrome, 0, 0.0125, -0.0163, knob);
    lights.add(knob);
    for (const x of [0.018, 0.05]) rbox(0.026, 0.034, 0.012, 0.004, INNER, x, 0, -0.007, lights);
    const podUpdate = fixed.update;
    fixed.update = (state: DashState) => { // the pod's own update, then the clock, the radio's display and the lights' knob follow the time, the radio and the switch
      podUpdate(state);
      const clockKey = `${state.ignition ? state.clock : ''}`;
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
  }

  // The front seats, their backs on the hinges the game tips them by, and the bench behind them on its box.
  function seats() {
    const mats = { cloth: own ? trim.bucket : trim.print, plain: own ? trim.vinyl : trim.card, side: trim.vinyl, piping: own ? red : INNER, metal: trim.metal, black: INNER };
    const n = own ? CAB.bucket : CAB.seat;
    for (const [name, seat] of Object.entries(c.seats)) {
      const { cushion, back } = buildFrontSeat(n, { mats, door: seat.x > 0 ? 1 : -1, fine: !passing });
      const hinge = [seat.x, seat.y - 0.04, seat.z - 0.13];
      cushion.position.set(hinge[0], hinge[1] - n.hinge[0], hinge[2] - n.hinge[1]);
      back.name = `seatBack_${name}`;
      back.position.set(hinge[0], hinge[1], hinge[2]);
      if (own) { // the two slots through the top of a bucket, for a harness it hasn't got
        const lean = new THREE.Matrix4().makeRotationX(-n.lean).multiply(new THREE.Matrix4().makeTranslation(0, -n.below, 0));
        for (const s of [-1, 1]) mesh(paddedSlab(0.075, 0.036, 0.016, 0.008).rotateZ(s * 0.25).translate(s * 0.058, 0.6, padHeight(n.back, s * 0.058, 0.6)).applyMatrix4(lean), dark, back);
      }
      else { // its headrest, a padded loop you can see through, on two posts
        const lean = new THREE.Matrix4().makeRotationX(-n.lean).multiply(new THREE.Matrix4().makeTranslation(0, n.back.len - n.below + 0.12, -0.046));
        const loop = roundedLoop(0.19, 0.12, 0.05, 5).map(([x, y]) => new THREE.Vector3(x * (1 - y * 0.8), y, 0));
        mesh(boxUv(sweepGeometry([...loop, loop[0], loop[1]], 0.031, { radial: 10, caps: false }), 'cloth').applyMatrix4(lean), trim.card, back);
        mesh(mergeTrim([-1, 1].map((s) => new THREE.CylinderGeometry(0.0055, 0.0055, 0.14, 8).translate(s * 0.06, -0.1, 0))).applyMatrix4(lean), trim.metal, back);
      }
      root.add(cushion, back);
    }
    const bench = buildRearBench(CAB.bench, { mats: { cloth: trim.print, plain: trim.print, side: trim.vinyl, piping: trim.card }, fine: !passing });
    bench.position.set(0, BENCH_Y, c.rear.rearLeft.z - 0.11);
    root.add(bench);
    mesh(boxUv(new THREE.BoxGeometry(1.0, BENCH_Y - 0.1 - CAR_FLOOR_TOP, 0.38).translate(0, (BENCH_Y - 0.1 + CAR_FLOOR_TOP) / 2, c.rear.rearLeft.z + 0.11), 'carpet'), trim.floor, root);
    const board = new THREE.Matrix4().makeTranslation(0, BENCH_Y + 0.22, c.rear.rearLeft.z - 0.11).multiply(new THREE.Matrix4().makeRotationX(-CAB.bench.lean)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -CAB.bench.back.thick[1] - 0.036));
    for (const s of [-1, 1]) mesh(boxUv(new THREE.BoxGeometry(s > 0 ? 0.4 : 0.61, 0.42, 0.01).translate(s > 0 ? 0.313 : -0.2, 0, 0), 'carpet').applyMatrix4(board), trim.floor, root); // carpet on its back, split two to one
  }

  // The boot: a carpeted floor drawn in with the tail, plastic up its sides to the windows, and the ribbed plate you slide things in over.
  function boot() {
    const F = GRIFFIN_BOOT.floor;
    const { x: ax, r: ar, z: az, y: ay } = CAB.arch;
    const arch = (z: number) => ay + Math.sqrt(Math.max(0, ar * ar - (z - az) ** 2)); // the wheel arches' tops
    const flat = (plan: readonly (readonly [number, number])[], thick: number, y: number) => new THREE.ExtrudeGeometry(new THREE.Shape([...plan, ...[...plan].reverse().map(([x, z]) => [-x, z])].map(([x, z]) => new THREE.Vector2(x, -z))), { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0);
    mesh(boxUv(flat([[ax, -1.38], [ax, -1.48], [0.655, -1.5], [0.6, -1.6], [0.555, -1.65]], 0.03, F - 0.015), 'carpet'), trim.floor, root);
    mesh(flat([[ax - 0.02, -1.38], [ax - 0.02, -1.6], [0.48, -1.65]], F - 0.38, 0.365), dark, root); // the solid block under it, so nothing underneath shows
    rbox(1.08, F - CAR_FLOOR_TOP + 0.02, 0.03, 0.005, dark, 0, (F + CAR_FLOOR_TOP - 0.03) / 2, -1.411, root); // the step up from the cabin's floor to the boot's
    const wall = boxUv(skinRings(([[0.67, -1.345], [0.668, -1.39], [0.662, -1.44], [0.655, -1.49], [0.64, -1.53], [0.6, -1.59], [0.55, -1.63]] as const).map(([x, back]): Vec3[] => {
      const z = Math.max(back, ON.end(x, 0.9, -1) + 0.03, ON.end(x, F, -1) + 0.02);
      const out = Math.min(0.02, Math.max(0.004, ON.side(0.9, z) - 0.012 - x));
      return [[x, Math.max(F - 0.01, arch(z)), z], [x - 0.004, 0.7, z], [x - 0.002, 0.885, z], [x + 0.004, 0.903, z], [x + out, 0.91, z]];
    }), { crease: 0.9 }), 'plastic');
    for (const g of [wall, mirrorX(wall.clone())]) mesh(g, trim.dash, root);
    // The sill the hatch shuts on: up from the floor behind it, over, and out to the bumper's top, bowed as the tail is.
    const sill = Array.from({ length: 15 }, (_, i) => 0.58 - (1.16 * i) / 14).map((x): Vec3[] => {
      const z = ON.end(Math.abs(x), 0.625, -1);
      return [[x, F, z + 0.062], [x, 0.614, z + 0.06], [x, 0.62, z + 0.054], [x, 0.62, z + 0.014], [x, 0.6, z + 0.01]];
    });
    grained(skinRings(sill, { crease: 0.7 }));
    if (!passing) grained(mergeTrim(Array.from({ length: 23 }, (_, i) => (i - 11) * 0.043).filter((x) => Math.abs(x) > 0.05).map((x) => new THREE.BoxGeometry(0.006, 0.005, 0.036).translate(x, 0.6205, ON.end(Math.abs(x), 0.625, -1) + 0.034))));
    if (!passing) rbox(0.07, 0.016, 0.022, 0.003, trim.metal, 0, 0.627, ON.end(0, 0.625, -1) + 0.034, root); // the loop its catch shuts on
  }

  // The belts: the kit's, hanging from the B pillar (front) and the back pillar (back), down to a reel on the card, and tucked to a buckle by each seat.
  function belts() {
    const belt = (name: string, seat: Seat, inn: number, topZ: number, low: number, lowY: number, lowZ: number) => {
      const s = Math.sign(seat.x);
      const topY = seat.y + 0.58; // a few centimetres over a sitter's shoulder, so a worn belt lies on it from the loop (#305)
      const hip = [seat.x, seat.y - 0.05, seat.z - 0.12];
      inside.add(buildSeatBelt(name, { top: [s * (ON.onto([1, topY, topZ], [1, 0, 0])[0] - 0.05), topY, topZ], low: [s * low, lowY, lowZ], buckle: [s * inn, seat.y + 0.03, seat.z - 0.08], hip, lapOnly: false, mats: { webbing, plastic: INNER } }));
    };
    const reel = CAB.quarter.x - 0.015;
    belt('driver', DRIVER, 0.12, -0.46, reel, 0.62, -0.53);
    belt('left', c.seats.left, 0.12, -0.46, reel, 0.62, -0.53);
    belt('rearLeft', c.rear.rearLeft, 0.1, -1.25, reel - 0.012, 0.74, -1.25);
    belt('rearRight', c.rear.rearRight, 0.1, -1.25, reel - 0.012, 0.74, -1.25);
  }

  // The headlining, down over its edge each side to the tops of the doors and the windows, the visors, the lamp, the handles and the mirror.
  function overhead() {
    const P = griffinPanels();
    const lining = putPanel(root, P.lining, trim.lining, 'lining');
    boxUv(lining.geometry, 'vinyl');
    litFromWindows(lining);
    const IN = 0.486; // where it leaves the roof's lining
    const tops: [number, number][] = [...GRIFFIN_LINES.doorTop.filter(([z]) => z < 0.2).map(([z, y]): [number, number] => [z, y]), [-0.42, 1.352], [-0.5, 1.352], [-0.63, 1.352], [-0.742, 1.341], [-0.854, 1.316], [-0.947, 1.281], [-1.12, 1.26]];
    const [FROM, TO] = [0.13, -1.11];
    const edge: Vec3[] = [];
    /** The point of the skin level with a height, `by` in from it. */
    const within = (y: number, z: number, by: number): Vec3 => {
      const on = ON.onto([1, y, z], [1, 0, 0]);
      const n = ON.normal(on);
      return [on[0] - n[0] * by, on[1] - n[1] * by, on[2] - n[2] * by];
    };
    const line = (g: THREE.BufferGeometry, by?: THREE.Vector3) => { for (const o of [g, mirrorX(g.clone())]) litFromWindows(mesh(boxUv(o, 'vinyl'), trim.lining, root), by, by ? 0.4 : 0); };
    line(skinRings(Array.from({ length: 27 }, (_, i) => (FROM + TO) / 2 + ((FROM - TO) / 2) * Math.cos((i * Math.PI) / 26)).map((z): Vec3[] => {
      const eave = ON.top(IN + 0.02, z) - 0.02;
      const t = Math.min(1, Math.min(FROM - z, z - TO) / 0.2);
      const low = eave - 0.01 + (Math.min(eave - 0.01, lineAt(tops, z)) - (eave - 0.01)) * t * t * (3 - 2 * t);
      const k = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t * 4)) ** 2)); // curves in at each end to the lining's own corner
      const out = (p: Vec3): Vec3 => [IN + (p[0] - IN) * k, ON.top(IN, z) - 0.022 + (p[1] - ON.top(IN, z) + 0.022) * k, z];
      edge.push(out(within(low, z, 0.026)));
      return [[IN - 0.03, ON.top(IN - 0.03, z) - 0.032, z], out(within(eave - 0.012, z, 0.024)), edge[edge.length - 1]];
    }), { crease: 1.2 }));
    // The pillars' trim, pale as the lining: down each side of the screen, behind the door, and back from the side window to the hatch.
    const along = (pts: readonly (readonly number[])[], t: number): number[] => {
      const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      const f = t * (pts.length - 1) - k;
      return pts[k].map((v, i) => v + (pts[k + 1][i] - v) * f);
    };
    const screen = [[0.462, 1.336, 0.14], ...GRIFFIN_LINES.screenSide]; // from a little way in along the roof, over the corner
    line(skinRings(Array.from({ length: 13 }, (_, i): Vec3[] => {
      const [ax, ay, az] = along(screen, i / 12);
      const n = ON.normal([ax, ay, az]);
      const a: Vec3 = [ax - n[0] * 0.03 - 0.012, ay - n[1] * 0.03, az - n[2] * 0.03 - 0.012];
      const y = ay - 0.004;
      const door = GRIFFIN_LINES.doorTop.map(([z, up]): [number, number] => [up, z]).sort((p, q) => q[0] - p[0]);
      const b = within(y, Math.min(az, lineAt(door, y)) + 0.004, 0.022);
      return [a, [(a[0] + b[0]) / 2 - 0.012, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 - 0.006], b];
    }), { crease: 1.2 }), LIT_FACING);
    const shut = GRIFFIN_LINES.doorRear.map(([z, y]): [number, number] => [y, z]).sort((p, q) => q[0] - p[0]);
    line(skinRings([0.915, 1.0, 1.1, 1.2, 1.28, 1.33].map((y): Vec3[] => { // over the inner edge of the door's jamb
      const z = lineAt(shut, y);
      return [[z + 0.003, 0.022], [z + 0.002, 0.034], [z - 0.012, 0.038], [-0.446, 0.034], [-0.458, 0.02]].map(([at, by]) => within(y, at, by));
    }), { crease: 1.2, flip: true }), LIT_FACING);
    const back = GRIFFIN_LINES.quarterGlass.slice(6, 11).map(([z, y]): [number, number] => [y, z]).sort((p, q) => q[0] - p[0]);
    const hatch = GRIFFIN_LINES.hatchSide.map(([, y, z]): [number, number] => [y, z]);
    line(skinRings([0.925, 1.0, 1.07, 1.14, 1.2, 1.255].map((y): Vec3[] => {
      const [a, b] = [lineAt(back, y) - 0.014, lineAt(hatch, y) + 0.03];
      return [within(y, a, 0.018), within(y, a - 0.012, 0.03), within(y, (a + b) / 2, 0.034), within(y, b, 0.03)];
    }), { crease: 1.2, flip: true }), LIT_FACING);
    for (const s of [-1, 1]) mesh(sweepGeometry(edge.filter((q) => q[2] < -0.4).map(([x, y, z]) => new THREE.Vector3(s * x, y, z)), 0.0055, { radial: 6 }), INNER, root);
    const under = (x: number, z: number) => ON.top(Math.abs(x), z) - 0.024;
    for (const x of [-0.27, 0.27]) {
      const visor = add(boxUv(paddedSlab(0.36, 0.145, 0.032, 0.016).rotateX(Math.PI / 2 + 0.2), 'vinyl'), trim.lining, root);
      visor.position.set(x, under(x, 0.055) - 0.013, 0.055);
      litFromWindows(visor, LIT_FACING, 0.4); // with some of its own shape in it, or it would not show against the lining
      rbox(0.03, 0.02, 0.018, 0.006, INNER, x + Math.sign(x) * 0.17, under(0.44, 0.115) - 0.008, 0.115, root);
    }
    if (!passing) {
      const lamp = add(paddedSlab(0.09, 0.05, 0.01, 0.012).rotateX(Math.PI / 2), INNER, root);
      lamp.position.set(0, under(0, -0.05) - 0.003, -0.05);
      add(paddedSlab(0.074, 0.036, 0.007, 0.012).rotateX(Math.PI / 2), glass, root).position.set(0, under(0, -0.05) - 0.0065, -0.05);
      for (const [s, z] of [[1, -0.18], [1, -0.76], [-1, -0.76]]) { // the grab handles over the windows, all but the driver's
        const y = under(0.49, z);
        const bar = [[0.5, 0, -0.095], [0.484, -0.017, -0.088], [0.474, -0.024, -0.066], [0.474, -0.024, 0.066], [0.484, -0.017, 0.088], [0.5, 0, 0.095]];
        mesh(sweepGeometry(bar.map(([x, dy, dz]) => new THREE.Vector3(s * x, y + dy, z + dz)), 0.0075, { radial: 8 }), INNER, root);
        for (const dz of [-0.092, 0.092]) rbox(0.022, 0.01, 0.026, 0.004, INNER, s * 0.496, y - 0.002, z + dz, root);
      }
    }
    // The rear-view mirror: silvered glass (mirrorView.ts draws what it sees on its back face) let in to a rounded black shell, on a stalk up to its foot over the screen.
    add(paddedSlab(0.2, 0.05, 0.018, 0.004), chrome, root, 'mirrorGlass').position.set(0, 1.225, 0.1232);
    add(paddedSlab(0.226, 0.072, 0.028, 0.026), INNER, root).position.set(0, 1.225, 0.1375);
    tube([0, 1.23, 0.146], [0, 1.29, 0.168], 0.008, INNER, root, 8);
    add(paddedSlab(0.05, 0.04, 0.012, 0.012).rotateX(1.0), INNER, root).position.set(0, 1.297, 0.172);
  }

  // The steering wheel and its column, the gear lever, the handbrake and the pedals (the choke is only a hidden stand-in: it is injected).
  function controls() {
    // The key's on the column's centre side, as the photo of the real one's dash shows its barrel.
    const wheel = addSteeringColumn({ quad, root, c, face: FACE, black: INNER, shroud: { size: [0.1, 0.17, 0.105], mat: INNER }, modern: true, key: { at: [0.0515, 0.06, 0.0], turn: -Math.PI / 2 } });
    const rimR = 0.17;
    if (own) wheel.add(buildSteeringWheel({ r: rimR, style: 'sport', mats: { boss: INNER, mark: red } })); // Jess's: small, on three spokes, its top open so you see the dials
    else { // the one it left the factory with, its maker's badge in the middle
      wheel.add(buildSteeringWheel({ r: rimR, style: 'hatch', mats: { rim: trim.dash, boss: trim.dash } }));
      const badge = decalMesh('badge', { maker: 'ashby' }, { width: 0.05 });
      badge.position.set(0, 0.037, -0.004);
      badge.rotation.set(-Math.PI / 2, Math.PI, 0, 'YXZ');
      wheel.add(badge);
    }
    wheel.traverse((o) => { if (o instanceof THREE.Mesh && o.material === trim.dash) boxUv(o.geometry, 'plastic'); });
    addGrips(wheel, rimR);
    const gear = new THREE.Group();
    gear.name = 'gearLever';
    gear.userData.keep = true;
    gear.position.set(0, 0.36, zs - 0.62);
    if (own) { // Jess's billet knob, a polished alloy barrel with a red top
      tube([0, 0, 0], [0, 0.26, 0], 0.008, trim.metal, gear, 8);
      add(new THREE.LatheGeometry([[0, -0.03], [0.018, -0.03], [0.021, -0.026], [0.019, -0.012], [0.0225, 0.006], [0.0225, 0.026], [0.02, 0.03]].map(([r, y]) => new THREE.Vector2(r, y)), 24), chrome, gear).position.set(0, 0.28, 0);
      add(new THREE.CylinderGeometry(0.0195, 0.02, 0.006, 24), red, gear).position.set(0, 0.312, 0);
    } else {
      tube([0, 0, 0], [0, 0.25, 0], 0.008, INNER, gear, 8);
      add(paddedSlab(0.046, 0.062, 0.02, 0.05).rotateX(-1.1), INNER, gear).position.set(0, 0.275, 0);
    }
    inside.add(gear);
    // Its gaiter: soft black stuff gathered up from a square frame to the lever.
    const top = lineAt(CAB.console, zs - 0.62);
    const rings = [[0.15, 0], [0.15, 0.006], [0.138, 0.01], [0.126, 0.013], [0.1, 0.02], [0.106, 0.03], [0.072, 0.038], [0.078, 0.048], [0.044, 0.058], [0.03, 0.074], [0.02, 0.08]].map(([w, y]): Vec3[] => roundedLoop(w, w, w * 0.3, 4).map(([x, z]): Vec3 => [x, top + y, zs - 0.62 - z]));
    mesh(skinRings(rings, { closed: true, crease: 1.1 }), INNER, inside);
    const brake = buildHandbrake('slim', { mats: { plastic: INNER, greyPlastic: INNER } });
    brake.name = 'parkBrakeLever';
    brake.position.set(0, 0.405, DRIVER.z - 0.1);
    inside.add(brake);
    rbox(0.046, 0.07, 0.075, 0.012, INNER, 0, 0.382, DRIVER.z - 0.1, inside); // its foot on the tunnel, which it pivots in
    addPedals(inside, { pivot: [0.62, 0.58], foot: [0.36, DRIVER.z + PEDAL_REACH], xs: [DRIVER.x + 0.17, DRIVER.x, DRIVER.x - 0.15], widths: [0.07, 0.07, 0.04], armMat: INNER, padMat: own ? chrome : rubber, ribMat: INNER }); // Jess's are drilled alloy
    addStandIns(root, ['chokeKnob'], { baseZ: 0 }); // injected: no choke, but the pose code looks the knob up by name
    addStandIns(root, ['fuelTap', 'chokeLever']); // Quad poses these on a quad; a car has neither
  }
}
