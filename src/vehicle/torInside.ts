import * as THREE from 'three';
import { boltsMesh } from '../world/kits/fixings.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { MAT, add, addPedals, badge, seatRip, tube, CAB_SEATS, HANDBRAKE_OFF, SEAT_BACK } from './cabModel.ts';
import { buildDash } from './dash.ts';
import type { DashState } from './dash.ts';
import { buildSeatBelt } from './detail/belts.ts';
import { bellowsGeometry, buildHandbrake, buildLever } from './detail/cabControls.ts';
import { buildBoxSeat, mergeUpholstery, pleat } from './detail/carSeats.ts';
import { boxUv } from './detail/doorCards.ts';
import { bevelBox, buildDashMoulding, mergeTrim, paddedSlab, skinRings, type Vec3 } from './detail/moulded.ts';
import { buildRadio } from './detail/radios.ts';
import { buildLampLens, buildPullKnob, buildToggle } from './detail/switchgear.ts';
import { trimMaterial, trimScale } from './detail/trim.ts';
import { addFloorMarks, addPedalMarks } from './footMarks.ts';
import { mergeStatic } from './quadGeometry.ts';
import { addHazardSwitch, addSignalStalk } from './quadModel.ts';
import { TOR_CABIN, TOR_DASH, TOR_DOOR, TOR_FEET, TOR_FLOOR_TOP, TOR_SCUTTLE, cabX } from './torBody.ts';

// The Tor's inside (#2345), after a 1971 truck's (its controls moved to the other side) and a 1975 one's: a black padded shelf over an open parcel tray, a
// panel with two big dials ahead of the driver and its switches at the door's end, a thin three-spoked wheel, three flat vinyl seats on a painted box, tall
// levers with coloured knobs out of the gearbox's painted cover, and rubber on the floor. The parts the game moves keep the names torModel.ts lists.

/** The inside's own trim, made with each truck (they need a page). */
export interface TorTrim { plastic: THREE.MeshStandardMaterial; vinyl: THREE.MeshStandardMaterial; ribbed: THREE.MeshStandardMaterial; rubber: THREE.MeshStandardMaterial; black: THREE.MeshStandardMaterial }
export function torTrim(): TorTrim {
  const trim = {
    plastic: trimMaterial('plastic', 0x3b3a38, { roughness: 0.62 }), // the dash's grained covering
    vinyl: trimMaterial('vinyl', 0x3d3b39, { roughness: 0.44 }), // the seats' borders and sides
    ribbed: trimMaterial('pleats', 0x454340, { roughness: 0.44 }), // and their middles, stitched across
    rubber: trimMaterial('rubberMat', 0x333332, { roughness: 0.9 }), // the floor
    black: paletteMaterial('plastic', { colour: 0x1b1c1d }).clone(), // the small parts (its own copy, as it is marked below)
  };
  for (const m of Object.values(trim)) m.userData.wearsAs = 'rubber'; // out of the sun it dulls: no chips along its edges, as the body's paint has
  return trim;
}

export interface TorInsideOpts {
  quad: THREE.Group; root: THREE.Group; paint: THREE.Material; trim: TorTrim; webbing: THREE.Material; dashStyle: string;
  /** One that isn't the farm's: no belts, no bolts, plainer pads. */
  passing: boolean;
}

const group = (name: string, x: number, y: number, z: number) => {
  const g = new THREE.Group();
  g.name = name;
  g.userData.keep = true;
  g.position.set(x, y, z);
  return g;
};
/** A made piece's own part names taken off, so the merge joins it to its neighbours. */
const plain = <T extends THREE.Object3D>(o: T): T => { o.traverse((c) => { c.name = ''; }); return o; };

export function addTorInside({ quad, root, paint, trim, webbing, dashStyle, passing }: TorInsideOpts): void {
  const fine = !passing;
  const D = TOR_DASH;
  const wall = TOR_SCUTTLE.face - 0.028; // the bulkhead's inside face

  /** A plain box in `mat`; one in the trim has its grain laid on in metres. */
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = root, name?: string) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const kind = mat === trim.plastic ? 'plastic' : mat === trim.rubber ? 'rubberMat' : null;
    if (kind) boxUv(g.translate(x, y, z), kind).translate(-x, -y, -z);
    const m = add(g, mat, parent, name);
    m.position.set(x, y, z);
    return m;
  };
  const grained = (g: THREE.BufferGeometry, parent: THREE.Object3D = root) => add(boxUv(g, 'plastic'), trim.plastic, parent);
  const bolts = (pts: number[][], n: number[], mat: THREE.Material, size = 0.012) => { if (fine) root.add(Object.assign(boltsMesh(pts, n, mat, { size, kind: 'rivet', washer: false }), { name: '' })); };

  floor();
  seats();
  if (fine) belts();
  dash();
  column();
  if (fine) levers();

  /** Rubber over the footwells, the painted bulkhead with its pressed toe boards, the seat box and the gearbox's cover, bolted down. */
  function floor() {
    const T = TOR_CABIN.tunnel;
    box(1.6, 0.03, wall + 0.55, trim.rubber, 0, TOR_FLOOR_TOP - 0.015, (wall - 0.55) / 2);
    for (const s of [-1, 1]) { // the toe boards, sloping up to the bulkhead
      const toe = box(0.53, 0.012, 0.13, paint, s * 0.47, 0.668, wall - 0.04);
      toe.rotation.x = -0.75;
      if (fine) for (const x of [0.3, 0.42, 0.54, 0.66]) { const rib = box(0.02, 0.008, 0.1, paint, s * x, 0.6755, wall - 0.047); rib.rotation.x = -0.75; }
      box(0.02, 0.64, 0.07, paint, s * 0.772, 0.93, wall - 0.021); // the footwell's outer side, ahead of the door
      box(0.036, 0.27, 0.235, paint, s * 0.762, 1.09, -0.648);
      box(0.036, 0.05, 0.19, paint, s * 0.7588, 1.2335, -0.627); // and over the capping, where it runs on outside
      box(0.022, 0.1, 0.05, paint, s * 0.7555, 1.245, -0.552); // the foot of the door's pillar, over the capping's end, boxed in behind the door: the filler's dish is behind the right one, and the belts' reels are on them
      box(0.05, 0.026, TOR_DOOR.hinge - TOR_DOOR.rear - 0.02, MAT.galv, s * 0.782, 0.629, (TOR_DOOR.hinge + TOR_DOOR.rear) / 2); // the sill's tread
    }
    const across = Array.from({ length: fine ? 15 : 9 }, (_, i) => Math.PI * (1 - i / (fine ? 14 : 8)));
    const hump = (z: number, up: number, wide: number) => across.map((a): Vec3 => { // a square with its corners well rounded
      const [c, n] = [Math.cos(a), Math.sin(a)];
      return [Math.sign(c) * Math.abs(c) ** 0.5 * wide, TOR_FLOOR_TOP + (up - TOR_FLOOR_TOP) * n ** 0.4, z];
    });
    add(skinRings([hump(T.from, T.top + 0.085, T.half + 0.05), hump(0.33, T.top + 0.07, T.half + 0.03), hump(0.25, T.top + 0.03, T.half + 0.008), hump(0.19, T.top, T.half), hump(T.to, T.top - 0.004, T.half)], { crease: 0.9 }), paint, root);
    bolts([0.0, 0.1, 0.2, 0.3].flatMap((z) => [-1, 1].map((s) => [s * (T.half + (z > 0.2 ? 0.022 : 0.003)), 0.672, z])), [0, 1, 0], MAT.galv, 0.014);
  }

  /** Three flat seats side by side on the painted box, its lids' edges showing, and the shelf behind them. */
  function seats() {
    box(1.6, 0.225, 0.5, paint, 0, 0.7475, -0.3, root, 'seatBox');
    for (const x of [-0.42, 0.42]) box(0.4, 0.008, 0.012, MAT.galv, x, 0.852, -0.046); // the lids' front edges
    box(1.6, 0.03, 0.18, trim.plastic, 0, 0.905, -0.632);
    box(1.6, 0.27, 0.01, paint, 0, 0.76, -0.553);
    const mats = { cloth: fine ? trim.ribbed : trim.vinyl, plain: trim.vinyl, side: trim.vinyl, piping: trim.black, metal: MAT.galv };
    const n = TOR_CABIN.seat;
    for (const seat of Object.values(CAB_SEATS)) {
      const { cushion, back } = buildBoxSeat(n, { mats, fine });
      cushion.position.set(seat.x, seat.y - n.hinge[0], -0.5 - n.hinge[1]);
      back.position.set(seat.x, seat.y, -0.5);
      back.userData.keep = false;
      for (const g of [cushion, back]) if (fine) pleat(g, trim.ribbed, TOR_CABIN.pleat);
      root.add(cushion, back);
    }
    // The driver's cushion is split: the foam showing, with a strip of tape over one end.
    if (!fine) return;
    const rip = seatRip(root);
    rip.position.set(CAB_SEATS.driver.x - 0.03, 0.956, CAB_SEATS.driver.z - SEAT_BACK + 0.06);
    rip.rotation.x = -Math.PI / 2;
    rip.rotation.z = 0.25;
  }

  // The seat belts (detail/belts.ts): a diagonal and lap belt for the driver's and the left seat, hanging behind the door from the loop at the top to the
  // reel at the bottom, and a lap belt for the middle. Stowed they hang there; worn they run across whoever sits (poseUtvBelts poses the same names).
  function belts() {
    const belts: ['driver' | 'mid' | 'left', { anchor: number; buckle: number }][] = [['driver', { anchor: -1, buckle: -0.21 }], ['mid', { anchor: -0.19, buckle: 0.19 }], ['left', { anchor: 1, buckle: 0.21 }]];
    for (const [seat, belt] of belts) {
      const s = CAB_SEATS[seat];
      const lapOnly = seat === 'mid';
      const top = lapOnly ? [belt.anchor, 0.98, -0.44] : [belt.anchor * (cabX(1.5) - 0.016), 1.5, TOR_DOOR.rear - 0.05];
      const low = lapOnly ? top : [belt.anchor * 0.722, 0.985, TOR_DOOR.rear - 0.09];
      root.add(buildSeatBelt(seat, { top, low, buckle: [belt.buckle, 0.99, -0.42], hip: [s.x, s.y - 0.05, s.z + SEAT_BACK], lapOnly, mats: { webbing } }));
    }
  }

  function dash() {
    // The padded shelf's top across the cab, and under it on the passengers' side the open tray with its rolled front.
    const pad = D.pad;
    const roll = [[pad.z1, pad.y], [pad.z0 + 0.02, pad.y], [pad.z0 + 0.006, pad.y - 0.005], [pad.z0, pad.y - 0.015], [pad.z0 + 0.006, pad.y - 0.026], [pad.z0 + 0.02, pad.y - 0.03], [pad.z0 + 0.12, pad.y - 0.045], [pad.z1, pad.y - 0.05]].map(([z, y]): [number, number] => [z, y]);
    const S = D.shelf;
    const tray = [[S.z1, S.floor], [S.z0 + 0.05, S.floor], [S.z0 + 0.036, S.floor + 0.02], [S.z0 + 0.03, S.lip - 0.012], [S.z0 + 0.02, S.lip], [S.z0 + 0.008, S.lip - 0.006], [S.z0, S.lip - 0.03], [S.z0 + 0.004, S.floor - 0.01], [S.z0 + 0.03, S.floor - 0.04], [S.z1, S.floor - 0.045]]
      .map(([z, y]): [number, number] => [z, y]);
    const across = (section: [number, number][], x0: number, x1: number, name: string) => {
      const m = buildDashMoulding([{ x: x1, section }, { x: x0, section }], trim.plastic);
      m.name = name;
      trimScale(m.geometry, 'plastic');
      root.add(m);
    };
    across(roll, -pad.half, pad.half, 'dashTop');
    across(tray, S.x0, S.x1, 'dashFace');
    if (fine) { // its two ends, solid, so the rolled lip doesn't stop as a cut edge beside the dials or by the door
      const cheek = [[S.z1, S.lip], [S.z0 + 0.02, S.lip], [S.z0 + 0.008, S.lip - 0.006], [S.z0, S.lip - 0.03], [S.z0 + 0.004, S.floor - 0.01], [S.z0 + 0.03, S.floor - 0.04], [S.z1, S.floor - 0.045]].map(([z, y]): [number, number] => [z, y]);
      across(cheek, S.x0 - 0.014, S.x0, 'dashEnd');
      across(cheek, S.x1, S.x1 + 0.012, 'dashEnd');
    }
    for (const x of [0.27, 0.65]) tube([x, S.lip - 0.06, S.z0 + 0.03], [x, S.lip - 0.04, S.z0 - 0.034], 0.007, trim.black, root, 7); // the grab rail across it
    tube([0.255, S.lip - 0.04, S.z0 - 0.034], [0.665, S.lip - 0.04, S.z0 - 0.034], 0.0095, trim.black, root, 8);
    box(0.02, 0.29, 0.13, trim.plastic, S.x1 - 0.018, 1.19, 0.345); // the tray's closed end, inside the door's inner sheet
    box(0.02, 0.28, 0.11, trim.plastic, S.x0 + 0.006, 1.205, 0.352); // and its end by the dials
    box(S.x1 - S.x0, 0.24, 0.006, MAT.chassis, (S.x0 + S.x1) / 2, 1.2, wall - 0.004); // the bulkhead behind it, with the vents' levers and the duct up to the screen
    if (fine) {
      for (const x of [0.12, 0.6]) { box(0.05, 0.075, 0.012, MAT.galv, x, 1.26, wall - 0.012); box(0.012, 0.055, 0.035, trim.black, x, 1.235, wall - 0.03).rotation.x = 0.5; }
      add(bellowsGeometry(0.036, 0.034, 0.12, 6, { around: 10 }), trim.black, root).position.set(0.4, S.floor, 0.35);
      add(new THREE.CylinderGeometry(0.027, 0.027, 0.17, 14), trim.black, root).position.set(0.4, S.floor + 0.17, 0.35); // up into the shelf's top
      box(0.13, 0.026, 0.02, MAT.galv, 0.01, 1.328, 0.3); // the panel's lamp, under the shelf's top
    }

    quad.userData.metalBody = true; // aluminium panels, not plastic: they chip rather than fade (effects/wearLayer.ts)
    if (passing) return; // through the glass of one going by you see the shelf and the wheel, and no further in
    // The instrument panel under it in front of the driver, leaning back, and what closes it down to the bulkhead.
    const fascia = new THREE.Group();
    fascia.position.set(0, D.y, D.z);
    fascia.rotation.x = D.tilt;
    root.add(fascia);
    const Q = D.panel;
    const [px, py] = [(Q.x0 + Q.x1) / 2, (Q.y0 + Q.y1) / 2];
    grained(bevelBox(Q.x1 - Q.x0, Q.y1 - Q.y0 + 0.02, 0.03, 0.008), fascia).position.set(px, py, 0.016);
    if (fine) { // fluted along its foot and its head, as the real one's face is
      for (const y of [0.004, 0.014, 0.236, 0.246]) add(new THREE.BoxGeometry(Q.x1 - Q.x0 - 0.03, 0.004, 0.004), trim.black, fascia).position.set(px, y, -0.0005);
      root.updateMatrixWorld(true);
    }
    grained(bevelBox(Q.x1 - Q.x0, 0.05, 0.12, 0.012).translate(px, 0.99, 0.345)); // the roll under it, over the column
    const plate = add(new THREE.BoxGeometry(0.155, 0.215, 0.004), trim.black, fascia);
    plate.position.set(-0.668, 0.127, -0.001);
    box(Q.x1 - Q.x0 + 0.02, 0.14, 0.012, trim.plastic, px, 1.285, wall - 0.008); // black on up to the shelf's top, behind it
    /** Each faces you (the panel's face is its +z side, so they are turned half round). */
    const fit = (g: THREE.Object3D, x: number, y: number) => {
      g.position.set(x, y, -0.003);
      g.rotation.y = Math.PI;
      fascia.add(g);
    };
    const black = { chrome: trim.black };
    if (fine) {
      fit(plain(buildToggle({ on: true, mats: black })), -0.7, 0.2);
      fit(plain(buildToggle({ on: false, mats: black })), -0.665, 0.2);
      fit(plain(buildLampLens({ r: 0.006, colour: 'Red' })), -0.7, 0.155);
      fit(plain(buildLampLens({ r: 0.006, colour: 'Amber' })), -0.665, 0.155);
      const cover = add(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 14).rotateX(Math.PI / 2), trim.black, fascia); // the socket for a lead lamp
      cover.position.set(-0.63, 0.1, -0.006);
      fascia.add(Object.assign(boltsMesh([[-0.735, 0.225], [-0.602, 0.225], [-0.735, 0.03], [-0.602, 0.03]].map(([x, y]) => [x, y, -0.003]), [0, 0, -1], MAT.galv, { size: 0.007, kind: 'rivet', washer: false }), { name: '' }));
    }
    const wiperSwitch = buildToggle({ on: false }); // the wipers' switch: down off, then up through slow and fast (#103)
    wiperSwitch.name = 'wiperSwitch';
    fit(wiperSwitch, -0.7, 0.1);
    const lightsKnob = buildPullKnob({ out: 0 }); // the lights' pull knob: out one notch for the lights, two for main beam (the dash's update moves it)
    fit(lightsKnob, -0.7, 0.05);
    const hazard = addHazardSwitch(fascia, 0, 0, 0, { plate: false }); // the hazards' red switch, in the panel's corner where you can reach round the wheel
    fit(hazard, -0.63, 0.185);
    const dials = buildDash(dashStyle);
    dials.group.position.set(-0.42, 0.12, -0.02);
    dials.group.scale.setScalar(1.5); // about 0.3 m wide, as on the real one
    dials.group.userData.keep = true;
    fascia.add(dials.group);
    const pull = lightsKnob.getObjectByName('pullKnob');
    // buildPullKnob always has its knob; without one the dash's first update would fail, and this fails as it is built, naming it.
    if (!pull) throw new TypeError('torInside: the lights pull knob has no pullKnob');

    // The radio, in a bracket hung under the tray, and the heater's box beside the gearbox with its two louvres and its slide.
    const R = D.radio;
    grained(bevelBox(R.w + 0.03, R.h + 0.025, R.z1 - R.z0, 0.006).translate(R.x, R.y, (R.z0 + R.z1) / 2));
    const radio = buildRadio('dab', { w: R.w, h: R.h * 0.85 }); // the shared head unit (detail/radios.ts), the same as the Crag's
    radio.position.set(R.x, R.y, R.z0 - 0.0005);
    radio.rotation.y = Math.PI; // facing you
    root.add(radio);
    quad.userData.liveMaterials.push(radio.userData.faceMaterial); // its display lights with the radio, so the mud coat leaves its material alone
    grained(bevelBox(0.3, 0.1, 0.1, 0.008).translate(0.27, 0.9, 0.355));
    if (fine) for (const x of [0.2, 0.31]) {
      box(0.09, 0.06, 0.004, MAT.chassis, x, 0.9, 0.304);
      for (let i = 0; i < 5; i++) box(0.09, 0.003, 0.008, trim.black, x, 0.876 + i * 0.012, 0.302);
    }
    if (fine) box(0.022, 0.012, 0.012, MAT.red, 0.39, 0.905, 0.301);
    const podUpdate = dials.update;
    dials.update = (st: DashState) => {
      podUpdate(st);
      radio.userData.setPower(!!st.radioOn && !!st.ignition); // its display is lit while the radio is on, with the key
      const want = st.lightLamps?.main ? 0.024 : st.lightLamps?.lights ? 0.012 : 0;
      pull.position.z += (want - pull.position.z) * 0.4;
    };
    quad.userData.dash = dials;
    quad.userData.podMount = null;

    // Knobs, each pulled out towards you on a shaft through its bracket and back into the bulkhead's thickness, long enough never to come out of the bracket (the pose moves the
    // group by up to KNOB_TRAVEL) nor through into the engine bay: the choke's black mushroom by the door and the hand throttle's by the radio.
    for (const [name, x, ring] of [['chokeKnob', D.knobX[0], MAT.yellow], ['handThrottleKnob', D.knobX[1], MAT.galv]] as const) {
      const knob = group(name, x, D.knobY, D.knobZ);
      tube([0, 0, 0.151], [0, 0, -0.05], 0.0045, MAT.galv, knob, 6);
      add(new THREE.LatheGeometry([[0.004, 0], [0.012, 0.002], [0.019, 0.012], [0.02, 0.018], [0.016, 0.026], [0, 0.029]].map(([r, h]) => new THREE.Vector2(r, h)), 14).rotateX(-Math.PI / 2), trim.black, knob).position.z = -0.044;
      add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.003, 14).rotateX(Math.PI / 2), ring, knob).position.z = -0.0725;
      root.add(knob);
      box(0.045, 0.05, 0.012, trim.black, x, D.knobY, D.knobZ + 0.004); // the bracket it slides in, hung from the panel
      box(0.03, 0.05, 0.036, trim.black, x, D.knobY + 0.035, D.knobZ + 0.02);
    }
  }

  /** The column in its cowl with the signal stalk, and the big thin wheel: a black rim on three flat spokes and a deep round boss with a bright ring. */
  function column() {
    const c = group('steeringColumn', -0.42, 0.9, 0.5);
    c.rotation.x = -1.05;
    tube([0, 0.09, 0], [0, 0.42, 0], 0.022, trim.black, c, 10);
    grained(paddedSlab(0.085, 0.2, 0.016, 0.08).translate(0, 0.27, -0.006), c);
    root.add(c);
    addSignalStalk(c, 0.34, trim.black, { modern: false });
    if (fine) add(new THREE.CylinderGeometry(0.0095, 0.012, 0.012, 12).rotateZ(-Math.PI / 2), trim.black, c).position.set(0.047, 0.34, 0); // the collar it comes out of the cowl through
    const wheel = group('handlebars', 0, 0.42, 0);
    c.add(wheel);
    const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.21, 0.0115, fine ? 10 : 4, fine ? 44 : 18).rotateX(Math.PI / 2)];
    if (fine) for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; parts.push(new THREE.SphereGeometry(0.0068, 5, 2).translate(Math.cos(a) * 0.2015, -0.0065, Math.sin(a) * 0.2015)); } // the grips for your fingers, under the rim
    for (const a of [Math.PI / 2 + 0.2, -Math.PI / 2 - 0.2, Math.PI]) { // left, right and down, the top open so you see the dials; each dished down to the boss
      const [n, w] = [6, [0.017, 0.0145, 0.0125, 0.012, 0.0125, 0.0145]];
      const ring = (i: number): Vec3[] => {
        const r = 0.035 + ((0.205 - 0.035) * i) / (n - 1);
        const y = -0.024 + 0.022 * (i / (n - 1)) ** 1.5;
        return [[-w[i], y + 0.003], [-w[i] * 0.5, y + 0.0065], [w[i] * 0.5, y + 0.0065], [w[i], y + 0.003], [w[i], y - 0.003], [-w[i], y - 0.003]].map(([x, yy]): Vec3 => [Math.sin(a) * r + Math.cos(a) * x, yy, Math.cos(a) * r - Math.sin(a) * x]);
      };
      parts.push(skinRings(Array.from({ length: n }, (_, i) => ring(i)), { closed: true, crease: 0.9 }));
    }
    parts.push(new THREE.LatheGeometry([[0.03, -0.05], [0.046, -0.045], [0.05, -0.02], [0.048, 0.008], [0.043, 0.014]].map(([r, y]) => new THREE.Vector2(r, y)), 22));
    add(mergeTrim(parts), trim.black, wheel);
    add(new THREE.LatheGeometry([[0.043, 0.014], [0.0415, 0.0165], [0.036, 0.017], [0.035, 0.0155]].map(([r, y]) => new THREE.Vector2(r, y)), 22), MAT.galv, wheel); // the bright ring
    add(new THREE.LatheGeometry([[0.0355, 0.014], [0.03, 0.0175], [0, 0.0185]].map(([r, y]) => new THREE.Vector2(r, y)), 22), trim.black, wheel);
    badge(wheel, { x: 0, y: 0.0192, z: 0, facing: 1, w: 0.044, h: 0.026, px: 1200 }).rotation.set(-Math.PI / 2, 0, Math.PI); // the maker's oval in its middle
    for (const side of [1, -1]) wheel.add(group(side > 0 ? 'gripLeft' : 'gripRight', side * 0.21, 0, 0));
    const hands = group('riderHands', 0, 0, 0); // your own arms aren't drawn: Quad just expects the group
    hands.visible = false;
    wheel.add(hands);
  }

  /** The levers out of the gearbox's cover, the pedals and the handbrake by the driver's knee. */
  function levers() {
    const top = TOR_CABIN.tunnel.top;
    const lever = (name: string, x: number, z: number, mat: THREE.Material, len: number, knob: string, size: number, boot: readonly [number, number, number, number]) => {
      const g = plain(buildLever({ length: len, knob, knobSize: size, gaiter: 0, round: fine ? 14 : 8, mats: { rod: trim.black, knob: mat } }).group);
      g.name = name;
      g.position.set(x, 0.84, z);
      root.add(g);
      const [foot, neck, high, folds] = boot;
      if (fine) add(bellowsGeometry(foot, neck, high, folds, { around: 10 }), trim.black, root).position.set(x, top - 0.004, z);
    };
    lever('gearLever', -0.09, 0.13, trim.black, 0.34, 'ball', 0.056, [0.062, 0.006, 0.085, 3]); // tall, a round black knob on it, out of a rubber cone
    lever('transferKnob', 0.035, 0.12, MAT.yellow, 0.17, 'mushroom', 0.04, [0.024, 0.006, 0.03, 2]); // the yellow one, pushed down for four-wheel drive
    lever('diffLockKnob', 0.115, 0.12, MAT.red, 0.21, 'mushroom', 0.04, [0.03, 0.006, 0.045, 2]); // the red one
    if (fine) box(0.15, 0.004, 0.09, MAT.galv, 0.08, top + 0.0005, 0.12); // the plate they come up through
    addPedals(root, { pivot: [0.98, wall - 0.014], foot: [0.7, 0.3], armMat: trim.black, padMat: trim.black, ribMat: trim.black }); // clutch, brake, accelerator, on arms from under the dash; your feet work them (poseCabControls)
    box(0.42, 0.05, 0.05, trim.black, -0.4, 0.99, wall - 0.022); // the box they hang from
    // The handbrake: a long bare lever with a black grip beside the driver's knee. Down and forward when off; pulled up and back when on.
    const hb = plain(buildHandbrake('flat', { mats: { lever: trim.black, grip: trim.black, button: MAT.galv } }));
    hb.name = 'parkBrakeLever';
    hb.position.set(-0.225, 0.8, -0.05);
    hb.rotation.x = HANDBRAKE_OFF;
    root.add(hb);
    box(0.012, 0.1, 0.1, MAT.chassis, -0.212, 0.83, -0.065); // the ratchet it moves against
    addPedalMarks(root);
    for (const [anchor, feet] of Object.entries(TOR_FEET)) addFloorMarks(root, anchor, feet, TOR_FLOOR_TOP);
    // Quad poses these two on a quad; the Tor's choke is the dash knob and it has no fuel tap.
    for (const name of ['fuelTap', 'chokeLever']) {
      const g = group(name, 0, 0, 0);
      g.visible = false;
      root.add(g);
    }
  }
  mergeUpholstery(root, [trim.plastic, trim.rubber, trim.vinyl, trim.ribbed]);
  root.traverse((o) => { if (o.name === 'steeringColumn' || o.name === 'handlebars') mergeStatic(o); });
}
