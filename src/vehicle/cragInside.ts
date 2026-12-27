import * as THREE from 'three';
import { buildDash } from './dash.ts';
import type { DashState } from './dash.ts';
import { addSignalStalk } from './quadModel.ts';
import { addWiperStalk } from './wiperModel.ts';
import { mergeStatic } from './quadGeometry.ts';
import { buildSeatBelt } from './detail/belts.ts';
import { buildGlovebox, buildRocker } from './detail/switchgear.ts';
import { buildRadio } from './detail/radios.ts';
import { bellowsGeometry, buildHandbrake, buildLever } from './detail/cabControls.ts';
import { buildGrabHandle } from './detail/fittings.ts';
import { boltsMesh } from '../world/kits/fixings.ts';
import { buildSteeringWheel } from './detail/steeringWheel.ts';
import { buildBoxSeat, buildRearBench, mergeUpholstery, pleat } from './detail/carSeats.ts';
import { boxUv } from './detail/doorCards.ts';
import { bevelBox, buildDashHood, buildDashMoulding, paddedSlab, skinRings, type Vec3 } from './detail/moulded.ts';
import { trimMaterial, trimScale } from './detail/trim.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { MAT, add, tube, label, badge, addPedals, CAB_SEATS, CRAG_REAR_SEATS, HANDBRAKE_OFF, TIPPING_SEATS } from './cabModel.ts';
import {
  CRAG_CABIN as CAB, DEF_ARCH, DEF_DASH, DEF_END, DEF_LOAD_FLOOR, DEF_LOAD_SPOTS, DEF_SCREEN, DEF_SCREEN_TOP_Z, DEF_WHEELBASE,
} from './cragBody.ts';
import { CRAG_SURFACE as ON } from './cragPanels.ts';
import { LIT_FACING, litFromWindows } from './skinFit.ts';

// The Crag's inside (#2330), after the photo of a 1991 truck's dash and a later one's seats and floor: the numbers are CRAG_CABIN's in cragBody.ts. A
// padded roll and an open shelf across the front with the instrument box standing out of it, three vinyl seats on square boxes, a bench behind them, black
// cards on the doors and ribbed rubber on the floor. The parts the game moves and looks up keep the names and places cragModel.ts lists.

/** The inside's own trim, made with each truck (they need a page). */
export interface CragTrim { plastic: THREE.MeshStandardMaterial; vinyl: THREE.MeshStandardMaterial; ribbed: THREE.MeshStandardMaterial; rubber: THREE.MeshStandardMaterial; black: THREE.MeshStandardMaterial }
export function cragTrim(): CragTrim {
  const trim = {
    plastic: trimMaterial('plastic', 0x55534f, { roughness: 0.58 }), // the dash's grained moulding, the door cards and the wheel
    vinyl: trimMaterial('vinyl', 0x4c4a47, { roughness: 0.46 }), // the seats' borders and sides
    ribbed: trimMaterial('pleats', 0x5a5754, { roughness: 0.46 }), // and their middles, stitched across
    rubber: trimMaterial('rubberMat', 0x3a3a39, { roughness: 0.9 }), // the floor
    black: paletteMaterial('plastic', { colour: 0x1b1c1d }).clone(), // the small parts: knobs, boots, piping, handles (its own copy, as it is marked below)
  };
  for (const m of Object.values(trim)) m.userData.wearsAs = 'rubber'; // out of the sun it dulls: no chips along its edges, as the body's paint has
  return trim;
}

export interface CragInsideOpts {
  quad: THREE.Group; root: THREE.Group; lining: THREE.Material; trim: CragTrim; webbing: THREE.Material; dashStyle: string;
  /** What a visitor's truck leaves out goes in `unseen`, never put on it. */
  passing: boolean | 'visits'; unseen: THREE.Group; bulkhead: number; paint: THREE.Material;
}

type Seat = { x: number; y: number; z: number };
function seatOf(seats: Record<string, Seat | undefined>, name: string): Seat {
  const s = seats[name];
  if (!s) throw new TypeError(`no seat ${name}`);
  return s;
}

const group = (name: string, x: number, y: number, z: number) => {
  const g = new THREE.Group();
  g.name = name;
  g.userData.keep = true;
  g.position.set(x, y, z);
  return g;
};

export function addCragInside({ quad, root, lining, trim, webbing, dashStyle, passing, unseen, bulkhead, paint }: CragInsideOpts): void {
  const inside = passing ? unseen : root; // the belts and the switches, which only the farm's own has
  const reach = passing === true ? unseen : root; // the levers and the pedals, which show when a visitor gets out
  const fine = !passing;
  const D = DEF_DASH;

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

  floor();
  seats();
  bench();
  boot();
  for (const s of [-1, 1]) wheelBox(s);
  belts();
  dash();
  overhead();
  column();
  levers();

  /** Ribbed rubber over the footwells and up the bulkhead, and the gearbox's cover between them. */
  function floor() {
    box(1.56, 0.03, bulkhead + 0.55, trim.rubber, 0, 0.62, (bulkhead - 0.55) / 2); // from the bulkhead back to the seat box
    box(1.56, 0.03, 0.2, trim.rubber, 0, 0.62, -0.6); // the footwell behind the front seats, narrower from the rear arches back
    box(1.1, 0.03, 0.25, trim.rubber, 0, 0.62, -0.825); // and on back under the bench's front
    box(1.48, 0.44, 0.02, trim.plastic, 0, 0.85, bulkhead - 0.024);
    if (fine) for (const s of [-1, 1]) box(0.012, 0.46, 0.08, trim.plastic, s * 0.737, 0.85, 0.4915); // the footwell's outer side, ahead of the door
    const T = CAB.tunnel;
    const across = Array.from({ length: 17 }, (_, i) => Math.PI * (1 - i / 16));
    const hump = (z: number, up: number, wide: number) => across.map((a): Vec3 => { // a square with its corners well rounded
      const [c, n] = [Math.cos(a), Math.sin(a)];
      return [Math.sign(c) * Math.abs(c) ** 0.55 * wide, 0.633 + (up - 0.633) * n ** 0.42, z];
    });
    const cover = skinRings([hump(T.from, T.top + 0.075, T.half + 0.02), hump(0.36, T.top + 0.055, T.half + 0.012), hump(0.25, T.top + 0.022, T.half + 0.004), hump(0.17, T.top + 0.003, T.half), hump(T.to, T.top - 0.004, T.half - 0.004)], { crease: 0.9 });
    add(trimScale(cover, 'plastic'), trim.plastic, root);
  }

  /** The front seats: the outer two's backs tip forward to let people into the back (`seatBack_<seat>`, posed by poseSeatTips); the middle one is fixed. */
  function seats() {
    box(1.5, 0.2, 0.5, trim.plastic, 0, 0.75, -0.3, root, 'seatBox');
    const mats = { cloth: trim.ribbed, plain: trim.vinyl, side: trim.vinyl, piping: trim.black, metal: MAT.galv };
    for (const [name, seat] of Object.entries(CAB_SEATS)) {
      const n = name === 'mid' ? CAB.middle : CAB.seat;
      const { cushion, back } = buildBoxSeat(n, { mats, fine });
      cushion.position.set(seat.x, seat.y - n.hinge[0], -0.5 - n.hinge[1]);
      back.position.set(seat.x, seat.y, -0.5);
      if (TIPPING_SEATS.includes(name)) back.name = `seatBack_${name}`;
      else back.userData.keep = false;
      for (const g of [cushion, back]) pleat(g, trim.ribbed, CAB.pleat);
      mergeUpholstery(back, [trim.vinyl]);
      root.add(cushion, back);
    }
  }

  /** The bench across the back, for three, on a tube frame with its feet on the floor, and the board behind it. */
  function bench() {
    const b = buildRearBench(CAB.bench, { mats: { cloth: trim.ribbed, plain: trim.vinyl, side: trim.vinyl, piping: trim.black }, fine });
    pleat(b, trim.ribbed, CAB.pleat);
    b.position.set(0, 0.99, -1.215);
    root.add(b);
    box(1.1, 0.25, 0.36, trim.plastic, 0, 0.755, -1.11); // the box under it, back to the load floor's
    box(1.1, 0.4, 0.03, trim.plastic, 0, 0.82, -1.29); // up behind it to the load
    const board = box(1.04, 0.44, 0.008, trim.plastic, 0, 1.25, -1.31);
    board.rotation.x = -CAB.bench.lean;
    if (passing) return;
    for (const s of [-1, 1]) {
      tube([s * 0.5, 0.892, -1.0], [s * 0.5, 0.892, -0.83], 0.013, trim.black, root, 7);
      tube([s * 0.5, 0.892, -0.83], [s * 0.5, 0.64, -0.83], 0.013, trim.black, root, 7);
      box(0.06, 0.008, 0.07, trim.black, s * 0.5, 0.638, -0.83);
    }
    tube([-0.5, 0.892, -0.83], [0.5, 0.892, -0.83], 0.013, trim.black, root, 7);
  }

  /** The load floor behind the bench: ribbed rubber on a solid block down to the chassis, so nothing underneath shows through the back or the windows. */
  function boot() {
    const loadL = -1.32 - (DEF_END + 0.02);
    const loadZ = (-1.32 + DEF_END + 0.02) / 2;
    box(1.12, 0.32, loadL, trim.black, 0, 0.74, loadZ);
    box(1.12, 0.012, loadL - 0.02, trim.rubber, 0, 0.906, loadZ);
    box(1.12, 0.3, 0.008, paint, 0, 0.745, DEF_END + 0.018); // its end, painted, with a bright strip along the edge things slide over
    box(1.12, 0.022, 0.03, MAT.galv, 0, 0.9025, DEF_END + 0.028);
    DEF_LOAD_SPOTS.forEach((c, i) => {
      const a = new THREE.Object3D();
      a.name = `bedCargo${i}`;
      a.position.set(c.x, DEF_LOAD_FLOOR, c.z);
      root.add(a);
    });
  }

  // The trim over a rear wheel inside: a block from the floor up to y 1.12 with a round hole for the tyre in it (a plain box would cut the tyre's
  // top half, which stands in it), 7 cm of plastic over the hole. It spans x 0.56 to 0.77 on the side `s`, close up to the body: any less and you saw down past it and out by the fuel filler.
  function wheelBox(s: number) {
    const zc = -DEF_WHEELBASE / 2;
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
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.21, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); // runs along -x from 0 to -0.21
    g.translate(s > 0 ? 0.77 : -0.56, 0, 0);
    grained(g);
    add(new THREE.ShapeGeometry(shape).rotateY((s * Math.PI) / 2).scale(1, 1, s > 0 ? -1 : 1), MAT.chassis, root).position.x = s * 0.773; // black on the wheel's side
    // The inner wall: the hole is a cavity round the tyre, and without a wall on its inner face you looked into it sideways from the boot and from the
    // seats, down behind them to the ground and across to the sky above the tyre. A thin plate across the whole inner face, floor to top, 1.3 m
    // long, closes it, as the box over a real wheel is closed.
    // (Its faces are all clear of the block's and the load floor's: 4 mm under the block's top and 3 mm short of the post's rear face, 2 mm inside the
    // block's inner face, so it shares no plane with them.)
    box(0.01, yt - yb - 0.008, 1.2, trim.plastic, s * 0.553, (yb + yt) / 2, zc + 0.012);
    box(0.035, 0.012, 1.17, trim.plastic, s * 0.762, yt - 0.007, zc - 0.005); // and out to the body's side along its top
  }

  // The seat belts (detail/belts.ts buildSeatBelt): a diagonal and lap belt for the outer seats, hanging on the body at the B pillar or the
  // rear quarter from the loop at the top to the reel at the bottom, and a lap belt for each middle seat. Stowed they hang there; worn they run
  // across whoever sits (poseUtvBelts poses the same names).
  function belts() {
    const on = (y: number, z: number, off: number) => ON.side(y, z) - 0.071 - off; // off the pillar's inner face (cragOutside.ts `sides`)
    const hipOf = (s: Seat) => [s.x, s.y - 0.05, s.z - 0.12];
    for (const [seat, belt] of Object.entries({ driver: { side: -1, buckle: -0.228 }, mid: { side: -1, buckle: 0.195 }, left: { side: 1, buckle: 0.228 } })) {
      const lapOnly = seat === 'mid';
      const [zTop, zLow] = [-0.432, -0.44];
      const top = lapOnly ? [-0.195, 0.98, -0.43] : [belt.side * on(1.5, zTop, 0.007), 1.5, zTop];
      const low = lapOnly ? top : [belt.side * on(0.9, zLow, 0.022), 0.9, zLow];
      inside.add(buildSeatBelt(seat, { top, low, buckle: [belt.buckle, 0.985, lapOnly ? -0.43 : -0.475], hip: hipOf(seatOf(CAB_SEATS, seat)), lapOnly, mats: { webbing } }));
    }
    // The back bench's: a diagonal and lap belt for the outer two from a loop on the pillar behind the side window
    // down to a reel on top of the wheel box, and a lap belt for the middle one, each with its buckle in the crease between cushion and backrest.
    for (const [seat, belt] of Object.entries({ rearLeft: { side: 1, buckle: 0.168 }, rearMid: { side: -1, buckle: 0.197 }, rearRight: { side: -1, buckle: -0.168 } })) {
      const lapOnly = seat === 'rearMid';
      const z = -1.71;
      const top = lapOnly ? [-0.197, 1.02, -1.212] : [belt.side * on(1.5, z, 0.007), 1.5, z];
      const low = lapOnly ? top : [belt.side * on(1.17, z, 0.03), 1.17, z];
      inside.add(buildSeatBelt(seat, { top, low, buckle: [belt.buckle, 1.02, lapOnly ? -1.212 : -1.17], hip: hipOf(seatOf(CRAG_REAR_SEATS, seat)), lapOnly, mats: { webbing } }));
    }
  }

  function dash() {
    const pad = buildDashMoulding([{ x: D.half, section: CAB.pad }, { x: -D.half, section: CAB.pad }], trim.plastic);
    pad.name = 'dashTop';
    const shelf = buildDashMoulding([{ x: D.half, section: CAB.shelf }, { x: CAB.shelfEnd, section: CAB.shelf }], trim.plastic);
    shelf.name = 'dashFace';
    for (const m of [pad, shelf]) {
      trimScale(m.geometry, 'plastic');
      root.add(m);
    }
    if (fine) for (const s of [-1, 1]) box(0.1, 0.022, 0.062, trim.black, s * 0.664, 1.342, 0.437); // where it is cut round the foot of the screen's pillar
    // The painted rail under the pad, over the open shelf, and what stands on the shelf behind it: the ducts up to the screen.
    const [railTo, railFrom] = [CAB.box.x + 0.225, 0.717];
    box(railFrom - railTo, 0.026, 0.01, MAT.galv, (railFrom + railTo) / 2, 1.287, 0.374);
    box(0.92, 0.14, 0.006, trim.black, 0.25, 1.23, 0.498); // the bulkhead behind the shelf, its vent's painted slats over the dark
    if (fine) for (const y of [1.186, 1.208, 1.23, 1.252, 1.274]) box(0.9, 0.013, 0.006, MAT.galv, 0.25, y, 0.492);
    if (fine) {
      for (const x of [0.27, 0.68]) box(0.024, 0.13, 0.012, MAT.galv, x, 1.226, 0.379);
      for (const x of [0.4, 0.55]) tube([x, 1.16, 0.46], [x, 1.3, 0.47], 0.024, trim.black, root, 12);
    }
    grained(bevelBox(0.024, 0.25, 0.16, 0.006).translate(0.724, 1.172, 0.43)); // the shelf's closed end, which you see with the door open
    box(0.25, 0.26, 0.1, trim.plastic, 0.0, 0.94, 0.45); // the panel in the middle under the shelf, down to the gearbox's cover
    grained(new THREE.BoxGeometry(0.13, 0.3, 0.1).translate(-0.672, 1.19, 0.42)); // and the one between the instrument box and the door post
    // The instrument box, screwed on, with a pillar down its outer edge for the heater.
    const B = CAB.box;
    const hood = buildDashHood(B.rings, trim.plastic);
    trimScale(hood.geometry, 'plastic');
    hood.position.x = B.x;
    root.add(hood);
    box(0.44, 0.215, 0.008, trim.black, B.x, 1.252, 0.374); // behind the dials
    box(0.462, 0.232, 0.006, trim.black, B.x, 1.2525, 0.45); // and its back, seen in through the screen
    const post = grained(new THREE.BoxGeometry(CAB.heater.w, 0.215, 0.04));
    post.position.set(CAB.heater.x, 1.25, 0.352);
    post.rotation.x = -0.07;

    const dials = buildDash(dashStyle);
    dials.group.position.set(D.pod.x, D.pod.y, D.pod.z);
    dials.group.rotation.x = D.pod.tilt;
    dials.group.scale.set(CAB.dials, CAB.dials, 0.56); // as wide as its opening, and shallow
    dials.group.userData.keep = true;
    const behind = dials.group.getObjectByName('dashHousing');
    if (behind instanceof THREE.Mesh) quad.userData.liveMaterials.push(behind.material); // the dials' panel keeps clean, as the glass over a real one does
    inside.add(dials.group);
    quad.userData.dash = dials;
    quad.userData.metalBody = true;
    quad.userData.podMount = null;

    // The heater's strip, blue to red, and its two sliders on the box's end.
    const strip = label(0.03, 0.18, 1000, drawHeater, inside);
    quad.userData.liveMaterials.push(strip.material);
    strip.position.set(CAB.heater.x, 1.25, 0.3305);
    strip.rotation.set(0.07, Math.PI, 0, 'YXZ');
    box(0.006, 0.13, 0.012, trim.black, -0.632, 1.24, 0.38, inside);
    for (const [y, z] of [[1.292, 0.374], [1.284, 0.39]]) box(0.03, 0.018, 0.012, trim.black, -0.646, y, z, inside);
    if (fine) root.add(Object.assign(boltsMesh([[-0.612, 1.352], [-0.612, 1.148], [-0.172, 1.352], [-0.172, 1.148]].map(([x, y]) => [x, y, 0.3255 + (1.352 - y) * 0.08]), [0, 0, -1], MAT.galv, { size: 0.009, kind: 'rivet', washer: false }), { name: '' }));

    // The row of switches low under the box: hazards, lights and radio (wired), and two that do nothing yet.
    box(0.4, 0.056, 0.03, trim.plastic, -0.42, 1.09, 0.372);
    const rockers: Record<string, THREE.Group | undefined> = {};
    ([[-0.3, 'rockerHazard'], [-0.35, 'rockerLights'], [-0.4, 'rockerRadio'], [-0.45, null], [-0.5, null]] as const).forEach(([x, name]) => {
      const made = buildRocker({ plain: true, w: 0.022, h: 0.03, mats: { plastic: trim.black, cap: trim.black, symbol: name ? MAT.amber : trim.black } });
      made.position.set(x, 1.09, 0.357);
      made.rotation.y = Math.PI;
      made.traverse((o) => { o.name = ''; });
      inside.add(made);
      const cap = made.children[1];
      if (!name || !(cap instanceof THREE.Group)) return;
      cap.name = name;
      rockers[name] = cap;
    });
    // The radio, in a case of its own on the open shelf.
    grained(new THREE.BoxGeometry(0.27, 0.09, 0.13).translate(0.05, 1.21, 0.43), inside);
    const radio = buildRadio('dab', { w: 0.235, h: 0.064 }); // the shared head unit (detail/radios.ts), the same as the Tor's
    radio.position.set(0.05, 1.211, 0.3635);
    radio.rotation.y = Math.PI;
    inside.add(radio);
    quad.userData.liveMaterials.push(radio.userData.faceMaterial); // its display lights with the radio, so the mud coat leaves its material alone
    const glovebox = buildGlovebox({ w: D.glove.x1 - D.glove.x0, h: D.glove.h, mats: { lid: trim.black, dark: trim.black, chrome: MAT.galv } }); // a lid let in to the shelf's face
    glovebox.position.set((D.glove.x0 + D.glove.x1) / 2, D.glove.y0, 0.337);
    glovebox.rotation.y = Math.PI;
    inside.add(glovebox);

    const podUpdate = dials.update;
    dials.update = (st: DashState) => { // the pod's own update, then the switches follow the vehicle: down while the hazards, the lights or the radio are on
      podUpdate(st);
      const tip = (name: string, on: unknown) => {
        const g = rockers[name];
        if (g) g.rotation.x += ((on ? 0.12 : -0.12) - g.rotation.x) * 0.5;
      };
      tip('rockerHazard', st.hazardOn);
      tip('rockerLights', !!st.lightLamps?.lights || !!st.lightLamps?.main);
      tip('rockerRadio', st.radioOn);
      radio.userData.setPower(!!st.radioOn && !!st.ignition);
    };
    // A diesel with glow plugs has no choke and no hand throttle; the pose code still looks the knobs up by name.
    for (const name of ['chokeKnob', 'handThrottleKnob', 'fuelTap', 'chokeLever']) {
      const g = group(name, 0, 0, 0);
      g.visible = false;
      reach.add(g);
    }
  }

  /** The sun visors folded up under the roof, and a handle over each front door. */
  function overhead() {
    if (passing) return;
    const lampY = ON.top(0, -0.57) - 0.021; // the lamp in the middle of the roof
    add(bevelBox(0.15, 0.016, 0.07, 0.005), trim.black, root).position.set(0, lampY - 0.006, -0.57);
    litFromWindows(add(bevelBox(0.115, 0.014, 0.046, 0.005), lining, root), LIT_FACING, 0.4).position.set(0, lampY - 0.013, -0.57);
    // The headlining's seams, a welt across it from gutter to gutter, or to the lights let into the roof's sides.
    for (const [z, down] of [[-0.3, 1.5], [-0.84, 0.84], [-1.34, 0.84]]) {
      const half = [0, 0.18, 0.36, 0.5].map((x): [number, number, number] => [x, ON.top(x, z), z]);
      for (const a of [0.4, 0.75, 0.84, 1.1, 1.5]) if (a <= down) half.push(ON.onto([0.52, ON.top(0.5, z) - 0.1, z], [Math.sin(a), Math.cos(a), 0]));
      if (down > 1) half.push([ON.side(1.765, z), 1.765, z]);
      const under = half.map((at) => new THREE.Vector3(...at).addScaledVector(new THREE.Vector3(...ON.normal(at)), -0.021));
      const across = [...under.slice(1).reverse().map((v) => new THREE.Vector3(-v.x, v.y, v.z)), ...under];
      litFromWindows(add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(across), 22, 0.0045, 4), lining, root), LIT_FACING, 0.4);
    }
    for (const s of [-1, 1]) {
      box(0.006, 0.052, 1.34, lining, s * (ON.side(1.76, -1.07) - 0.022), 1.759, -1.07).rotation.y = -s * 0.007; // the strip its edge is tucked behind, along over the back windows
      const visor = litFromWindows(add(bevelBox(0.4, 0.13, 0.016, 0.006).rotateX(1.25), lining, root), LIT_FACING, 0.4);
      visor.position.set(s * 0.36, DEF_SCREEN.topY - 0.012, DEF_SCREEN_TOP_Z - 0.1);
      for (const x of [0.21, 0.51]) box(0.02, 0.014, 0.075, trim.black, s * x, DEF_SCREEN.topY + 0.004, DEF_SCREEN_TOP_Z - 0.062); // the arms it turns on
      const handle = buildGrabHandle({ len: 0.18, stand: 0.038, r: 0.0085, mats: { handle: trim.black } });
      handle.position.set(s * (ON.side(1.79, -0.09) - 0.013), 1.785, -0.09);
      handle.rotation.y = -s * Math.PI / 2;
      handle.traverse((o) => { o.name = ''; });
      root.add(handle);
    }
  }

  /** The column in its square shroud, a stalk each side, and the big four-spoked wheel. */
  function column() {
    const W = CAB.wheel;
    const c = group('steeringColumn', D.pod.x - 0.045, W.foot[0], W.foot[1]);
    c.position.x = CAB_SEATS.driver.x;
    c.rotation.x = -W.rake;
    tube([0, 0, 0], [0, W.out, 0], 0.026, trim.black, c);
    grained(paddedSlab(0.09, 0.24, 0.014, 0.075).translate(0, W.out - 0.175, -0.012), c);
    root.add(c);
    addSignalStalk(c, W.out - 0.08, trim.black, { modern: true });
    addWiperStalk(c, W.out - 0.08, trim.black, { modern: true }); // and the wipers' on the right
    const wheel = group('handlebars', 0, W.out, 0);
    c.add(wheel);
    const made = buildSteeringWheel({ r: W.r, style: 'square', mats: { rim: trim.black, boss: trim.plastic } });
    made.traverse((o) => {
      if (o instanceof THREE.Mesh) boxUv(o.geometry, 'plastic');
      o.name = ''; // one piece with the badge's wheel, not parts of their own
    });
    wheel.add(made);
    // The maker's oval, on the pad's upper half.
    badge(wheel, { x: 0, y: 0.0452, z: 0.03, facing: 1, w: 0.07, h: 0.03, px: 1200 }).rotation.set(-Math.PI / 2, 0, Math.PI);
    for (const side of [1, -1]) wheel.add(group(side > 0 ? 'gripLeft' : 'gripRight', side * 0.21, 0, 0));
    const hands = group('riderHands', 0, 0, 0); // your own arms aren't drawn: Quad just expects the group
    hands.visible = false;
    wheel.add(hands);
  }

  /** The levers on the gearbox's cover, the pedals, and the handbrake by the driver's knee. */
  function levers() {
    const top = CAB.tunnel.top;
    const lever = (name: string, x: number, z: number, mat: THREE.Material, len: number, r: number, boot: readonly [number, number, number, number], sunk = 0.002) => {
      const [foot, neck, high, folds] = boot;
      const g = buildLever({ length: len, knobSize: r * 2, gaiter: 0, round: fine ? (r > 0.02 ? 14 : 10) : 8, mats: { rod: trim.black, knob: mat } }).group;
      g.traverse((o) => { o.name = ''; });
      g.name = name;
      g.position.set(x, 0.84, z);
      reach.add(g);
      if (!fine && name !== 'gearLever') return; // a visitor's little ones come straight out of the cover
      add(fine ? bellowsGeometry(foot, neck, high, folds, { around: 15 }) : bellowsGeometry(foot, neck, high, 2, { around: 8 }), trim.black, reach).position.set(x, top - sunk, z);
    };
    lever('gearLever', -0.05, 0.13, MAT.knob, 0.35, 0.027, [0.062, 0.017, 0.115, 5]); // tall, a round knob on it, out of a deep ribbed boot
    lever('transferKnob', 0.045, 0.04, MAT.knob, 0.155, 0.019, [0.034, 0.012, 0.045, 3], 0.004); // the short one for high and low
    lever('diffLockKnob', 0.105, 0.04, MAT.yellow, 0.13, 0.013, [0.024, 0.01, 0.05, 3], 0.024); // set down over the cover's rounded edge
    addPedals(reach, { pivot: [0.93, 0.53], foot: [0.72, 0.4], armMat: trim.black, padMat: trim.black, ribMat: trim.black }); // clutch, brake and accelerator; your feet work them (poseCabControls)
    box(0.4, 0.075, 0.06, trim.black, -0.4, 0.945, 0.51, reach); // the box they hang from on the bulkhead
    // The handbrake: a long flat lever lying forward beside the driver's knee, in a stepped square boot. Pulled up and back when on.
    const hb = buildHandbrake('flat', { mats: { lever: trim.black, button: MAT.red } });
    hb.traverse((o) => { o.name = ''; });
    hb.name = 'parkBrakeLever';
    hb.position.set(-0.2, 0.845, 0.01);
    hb.rotation.x = HANDBRAKE_OFF;
    reach.add(hb);
    if (fine) add(bellowsGeometry(0.02, 0.012, 0.07, 3, { square: 2 }), trim.black, reach).position.set(-0.2, 0.79, 0.02);
    box(0.052, 0.17, 0.12, trim.plastic, -0.196, 0.71, 0.02, reach); // the box it stands on
  }
  mergeTrimmed(root, [trim.plastic, trim.rubber, trim.vinyl, trim.ribbed]);
}

/** Every still piece in each of `mats`, as one mesh to a material. */
function mergeTrimmed(root: THREE.Object3D, mats: readonly THREE.Material[]): void {
  mergeUpholstery(root, mats);
  root.traverse((o) => { if (o.name === 'steeringColumn' || o.name === 'handlebars') mergeStatic(o); });
}

/** The heater's strip: the screen's mark at its top, a blue arrow over a red one, and a white one beside them. */
function drawHeater(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#161718';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e8e8e4';
  g.lineWidth = Math.max(1, w * 0.05);
  g.beginPath();
  g.arc(w / 2, h * 0.13, w * 0.36, Math.PI * 1.2, Math.PI * 1.8);
  g.stroke();
  for (const x of [0.32, 0.5, 0.68]) {
    g.beginPath();
    g.moveTo(w * x, h * 0.075);
    g.lineTo(w * x, h * 0.125);
    g.stroke();
  }
  const wedge = (x: number, from: number, to: number, colour: string, wide = 0.13) => { // a long arrow, its point at `to`
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(w * x, h * to);
    g.lineTo(w * (x + wide), h * from);
    g.lineTo(w * (x - wide), h * from);
    g.closePath();
    g.fill();
  };
  wedge(0.3, 0.56, 0.17, '#2f62c8');
  wedge(0.3, 0.56, 0.95, '#cf2f22');
  wedge(0.72, 0.52, 0.17, '#dcdcd6', 0.08);
  wedge(0.72, 0.6, 0.95, '#dcdcd6', 0.08);
}
