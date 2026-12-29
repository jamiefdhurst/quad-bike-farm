import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cableGeometry, hoseGeometry } from '../world/kits/cables.ts';
import type { HoseOpts } from '../world/kits/cables.ts';
import { paintSurface } from './detail/paintSurface.ts';

// What is under a quad's seat, and the seat coming off (#922). After a utility quad with its seat off (a big-bore four-wheeled farm
// quad's): the seat a moulded pan with foam and cover, a latch hook at its back and two rubber-bushed tongues at its front; underneath, in a
// gritty tray between the frame tubes, the back of the fuel tank, the air box's lid with its clips and the snorkel, the top of the engine
// and its loom, the battery in its rubber-strapped box with booted terminals, and the tool kit pouch on the utility quads. One builder fits
// every four-wheeled quad from its own seat's size, so the race quads' long seats and the kids' quad's thick one get the same parts.
// What is under it is built the first time the seat lifts, as most seats never do, so it costs no quad its triangles or a frame until then.

const std = (color: THREE.ColorRepresentation, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

type Xyz = [number, number, number];

/** What `prepareSeat` keeps on the model for the seat coming off: its parts, where it hinges and where it rests, and what is under it once built. */
export interface SeatLift {
  seat: THREE.Mesh;
  under: THREE.Group;
  arm: THREE.Group;
  root: THREE.Object3D;
  centre: THREE.Vector3;
  pivot: THREE.Vector3;
  restPos: THREE.Vector3;
  restQ: THREE.Quaternion;
  box: THREE.Box3;
  /** Made to a seat its own box doesn't fit (`opts.fit`). */
  fitted: boolean;
  trayBack: number;
  tail: number;
  utility: boolean;
  frame: THREE.Material;
  built: THREE.Group | null;
  posed?: boolean;
}

/**
 * For a seat its own box doesn't fit (the Farm 300's runs up the back of the tank, and its edge dips in the middle): half the pan's width, its
 * height and how far forward it goes, and where the tray starts, under the tank's cover.
 */
export interface SeatFit { half: number; y: number; front: number; trayFront: number }

/** A mesh's own box. Every part measured here is a mesh; the JavaScript threw on one that wasn't, and this throws the same, naming it. */
function meshBox(o: THREE.Object3D): THREE.Box3 {
  if (!(o instanceof THREE.Mesh)) throw new TypeError(`underSeat: ${o.name} is not a mesh`);
  o.geometry.computeBoundingBox();
  const box: THREE.Box3 | null = o.geometry.boundingBox;
  if (!box) throw new TypeError(`underSeat: ${o.name} has no bounds`);
  return box;
}

let shared: Record<string, THREE.MeshStandardMaterial> | null = null;
/** The materials, made once and shared by every quad (lit like the world: looks.md). */
function mats(): Record<string, THREE.MeshStandardMaterial> {
  shared ??= {
    // (the grime texture is the dark plastic and its mud: these near-white colours only tint it, so the mud shows on black parts)
    tray: std(0xe6e3de, 0.85, 0, { map: paintSurface('grime') }), // black moulded plastic, mud in its corners
    tank: std(0xffffff, 0.65, 0, { map: paintSurface('grime') }), // the tank's back, a shade lighter
    airbox: std(0xbdbcba, 0.75, 0, { map: paintSurface('grime') }),
    lid: std(0xd4d6d8, 0.55, 0, { map: paintSurface('grime') }),
    clip: std(0x9b9d98, 0.4, 0.6),
    rubber: std(0x121212, 0.9),
    engine: std(0x8c8f8c, 0.5, 0.35, { map: paintSurface('engine') }), // the head's bare alloy fins, oily
    battery: std(0x9a9a9a, 0.55, 0, { map: paintSurface('grime') }),
    batteryTop: std(0x8d8a80, 0.6),
    post: std(0x9a8f70, 0.35, 0.7), // lead terminals, gone dull
    red: std(0xb0261c, 0.55),
    black: std(0x151515, 0.6),
    loom: std(0x161616, 0.75),
    plug: std(0xd4cfc2, 0.6),
    pouch: std(0xa8a8a8, 0.8, 0, { map: paintSurface('grime') }),
    pan: std(0xcfcfcf, 0.8, 0, { map: paintSurface('grime') }),
    steel: std(0x8c8e8a, 0.4, 0.7, { map: paintSurface('steel') }),
  };
  return shared;
}

/** A rounded box that keeps its UVs (the grime rides on them). */
function tbox(w: number, h: number, d: number, r = 0.006, seg = 1) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.max(1e-4, Math.min(r, Math.min(w, h, d) / 2 - 1e-4)));
}

/** A hose and its clamps, as two meshes in rubber and steel. */
function hose(parent: THREE.Object3D, anchors: readonly (readonly number[])[], r: number, opts?: HoseOpts & { clamps?: true }) {
  const { hose: h, clamps } = hoseGeometry(anchors, r, opts);
  parent.add(new THREE.Mesh(h, mats().rubber));
  if (clamps) parent.add(new THREE.Mesh(clamps, mats().clip));
}

/** An empty marker named for a part a job by hand works on (#222): the job specs find it by name, and you point at it. */
function mark(parent: THREE.Object3D, name: string, x: number, y: number, z: number) {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(x, y, z);
  parent.add(o);
}

function put(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, name?: string) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/** A tube from a to b. */
function tube(parent: THREE.Object3D, a: Xyz, b: Xyz, r: number, mat: THREE.Material, radial = 8) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), radial, 1);
  const m = put(parent, g, mat, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

/**
 * Readies a quad model's seat to come off: called at the end of buildQuadModel, before its static parts are merged. The seat (and the
 * Farm 300's tape on it) becomes a moving part, with its underside (the pan, the latch hook, the tongues) on it, shown only once it lifts;
 * the catch lever goes on at the back; and where it lies upside down on the ground beside the quad is worked out from the quad's own size.
 * `opts.fit`: a seat its box doesn't fit; `opts.utility`: a utility quad (a tool kit pouch under the seat); `opts.frame`: the frame's material, for the tubes either side.
 */
export function prepareSeat(
  quad: THREE.Object3D,
  root: THREE.Object3D,
  { utility = false, frame = null, fit = null }: { utility?: boolean; frame?: THREE.Material | null; fit?: SeatFit | null } = {},
): void {
  const seat = root.getObjectByName('seat');
  if (!seat) return;
  // Every quad's seat is one mesh; the JavaScript threw at its geometry on one that wasn't, and this throws the same, naming it.
  if (!(seat instanceof THREE.Mesh)) throw new TypeError('prepareSeat: the seat is not a mesh');
  const m = mats();
  quad.updateMatrixWorld(true);
  seat.userData.keep = true;
  // What lies on the seat comes off with it: the Farm 300's tape, and on the sport quads the pillion pad on its tail with its strap and
  // grips. All are drawn in the body's frame, as the seat is, so nothing moves as they go onto it.
  const riders = [root.getObjectByName('seatTape'), ...(utility ? [] : ['pillionSeat', 'grabStrap', 'pillionGripLeft', 'pillionGripRight'].map((n) => root.getObjectByName(n)))];
  for (const o of riders) if (o) seat.attach(o);
  const tilt: THREE.Matrix4 = seat.userData.tilt ?? new THREE.Matrix4(); // the Farm 300's seat falls away to the back (quadModel.ts)
  const flat = seat.geometry.clone().applyMatrix4(tilt.clone().invert());
  flat.computeBoundingBox();
  const flatBox: THREE.Box3 | null = flat.boundingBox;
  if (!flatBox) throw new TypeError('prepareSeat: the seat has no bounds');
  const b = flatBox.clone();
  if (fit) b.set(new THREE.Vector3(-fit.half, fit.y, b.min.z), new THREE.Vector3(fit.half, b.max.y, fit.front));
  const hw = b.max.x;
  const len = b.max.z - b.min.z;

  // The seat's underside, upside down on the ground: the moulded pan, the latch hook at the back and the two tongues at the front.
  const under = new THREE.Group();
  under.name = 'seatUnderside';
  under.visible = false;
  under.applyMatrix4(tilt);
  seat.add(under);
  put(under, tbox(hw * 1.8, 0.014, len * 0.92, 0.006), m.pan, 0, b.min.y - 0.004, (b.min.z + b.max.z) / 2);
  for (const s of [-1, 1]) put(under, tbox(0.012, 0.02, len * 0.8, 0.004), m.pan, s * hw * 0.62, b.min.y - 0.014, (b.min.z + b.max.z) / 2); // ribs moulded into the pan
  const hookZ = b.min.z + Math.min(0.1, len * 0.15);
  const hook = new THREE.Group();
  hook.position.set(0, b.min.y - 0.011, hookZ);
  under.add(hook);
  for (const s of [-1, 1]) tube(hook, [s * 0.02, 0, 0], [s * 0.02, -0.045, 0], 0.005, m.steel, 6); // a U of steel rod, down from the pan
  tube(hook, [-0.02, -0.045, 0], [0.02, -0.045, 0], 0.005, m.steel, 6);
  put(hook, new THREE.BoxGeometry(0.06, 0.006, 0.03), m.steel, 0, -0.004, 0); // its plate, screwed to the pan
  for (const s of [-1, 1]) {
    const tongue = put(under, new THREE.BoxGeometry(0.028, 0.008, 0.07), m.steel, s * hw * 0.45, b.min.y - 0.012, b.max.z - 0.01); // sticking out forward
    tongue.name = 'seatTongue';
    put(under, new THREE.CylinderGeometry(0.012, 0.012, 0.038, 8).rotateZ(Math.PI / 2), m.rubber, s * hw * 0.45, b.min.y - 0.012, b.max.z + 0.025); // its rubber bush
  }

  // The catch lever at the back: under the rear rack, behind the pillion pad's base, on the utility quads; under the seat's tail on the rest.
  const base = root.getObjectByName('pillionBase');
  let at;
  let trayBack = b.min.z + Math.max(0, len - 0.62); // a sport quad's long seat: the tray under its front, over the engine
  if (base) {
    const bb = meshBox(base).clone().applyMatrix4(base.matrixWorld.clone().premultiply(root.matrixWorld.clone().invert()));
    at = new THREE.Vector3(0, bb.min.y + 0.03, bb.min.z);
    trayBack = Math.max(b.min.z, bb.max.z + 0.01); // the tray stops at the pillion pad's base, which the seat's tail sits on
  } else {
    at = new THREE.Vector3(0, b.min.y - 0.012, b.min.z + 0.05);
  }
  const catchLever = new THREE.Group();
  catchLever.name = 'seatCatch';
  catchLever.userData.keep = true;
  catchLever.position.copy(at);
  root.add(catchLever);
  put(catchLever, new THREE.BoxGeometry(0.07, 0.04, 0.012), m.black, 0, 0, 0.002); // its mounting plate
  const arm = new THREE.Group();
  arm.name = 'seatCatchArm';
  catchLever.add(arm);
  tube(arm, [0, -0.012, -0.004], [0, -0.03, -0.05], 0.006, m.steel, 6);
  put(arm, tbox(0.06, 0.014, 0.024, 0.005), m.black, 0, -0.032, -0.06); // the tab you pull, black plastic over the steel

  // Upside down on the ground beside the quad's left side (+x), its long axis along the quad's: where the seat comes to rest. Worked out
  // in the quad's own frame (the wheels' and the ground's), which is the body's only as it is built: in play the body rides on its
  // springs, so poseSeat carries this into the body's frame each time.
  const box = new THREE.Box3().setFromObject(quad);
  const toRoot = root.matrixWorld.clone().invert();
  const ground = new THREE.Vector3(0, box.min.y, 0).applyMatrix4(toRoot).y;
  const side = new THREE.Vector3(box.max.x, 0, 0).applyMatrix4(toRoot).x;
  const restQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(tilt)).invert());
  // The lowest point of the seat turned over, so it rests on its crown on the ground rather than in it.
  // (the seat and what lies on it, the Farm 300's tape, which is then underneath; not its underside, which is then on top)
  const v = new THREE.Vector3();
  let low = Infinity;
  seat.updateMatrixWorld(true);
  const toSeat = seat.matrixWorld.clone().invert();
  seat.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.parent === under || o.parent?.parent === under) return;
    const pos = o.geometry.attributes.position;
    const into = toSeat.clone().multiply(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) low = Math.min(low, v.fromBufferAttribute(pos, i).applyMatrix4(into).applyQuaternion(restQ).y);
  });
  const centre = new THREE.Vector3();
  meshBox(seat).getCenter(centre);
  const restCentre = centre.clone().applyQuaternion(restQ);
  const restPos = new THREE.Vector3(side + 0.2 + hw - restCentre.x, ground + 0.004 - low, centre.z - restCentre.z); // beside the quad, its middle level with where it sat

  const lift: SeatLift = {
    seat,
    under,
    arm,
    root,
    centre,
    pivot: new THREE.Vector3(0, b.min.y, b.max.z).applyMatrix4(tilt), // the tongues: it hinges up about them before it comes away
    restPos, // in the quad's own frame
    restQ,
    box: fit ? new THREE.Box3(b.min, b.max.clone().setZ(fit.trayFront)) : b,
    fitted: !!fit,
    trayBack,
    tail: box.min.z, // the quad's back end, in its own frame: you stand behind it to take the seat off
    utility,
    frame: frame ?? m.steel,
    built: null,
  };
  quad.userData.seatLift = lift;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const X = new THREE.Vector3(1, 0, 0);
const _q = new THREE.Quaternion();
const _c = new THREE.Vector3();
const _c2 = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _rq = new THREE.Quaternion();
const _s = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const _fq = new THREE.Quaternion();
const _mid = new THREE.Vector3();

/**
 * Poses a quad's seat from `lift` (Seat.lift, 0 clipped on to 1 on the ground): the catch is pulled, the back of the seat swings up about
 * the tongues, then it comes away, turns over and is set down beside the quad. What is under it is built the first time it lifts, and
 * shown only while it is off its seat.
 */
export function poseSeat(model: THREE.Object3D, lift: number): void {
  const L: SeatLift | undefined = model.userData.seatLift;
  if (!L) return;
  const { seat } = L;
  L.arm.rotation.x = -0.6 * Math.sin(Math.PI * Math.min(1, lift / 0.3)); // pulled back while the seat lifts, then it springs home
  if (lift <= 0) {
    if (L.posed) {
      seat.position.set(0, 0, 0);
      seat.quaternion.identity();
      L.under.visible = false;
      if (L.built) L.built.visible = false;
      L.posed = false;
    }
    return;
  }
  L.posed = true;
  if (!L.built) {
    L.built = buildUnderSeat(L);
    L.root.add(L.built);
  }
  L.built.visible = true;
  L.under.visible = lift > 0.25; // its underside, once it is up off the tray
  const up = 0.55; // radians: how far the back swings up about the tongues
  const tiltQ = _q.setFromAxisAngle(X, up * smooth(Math.min(1, lift / 0.3)));
  if (lift <= 0.3) {
    seat.quaternion.copy(tiltQ);
    seat.position.copy(L.pivot).sub(_c.copy(L.pivot).applyQuaternion(tiltQ));
    return;
  }
  const t = smooth((lift - 0.3) / 0.7);
  const fromQ = _fq.setFromAxisAngle(X, up);
  const from = _c.copy(L.centre).sub(L.pivot).applyQuaternion(fromQ).add(L.pivot); // where its middle is, swung up
  // Where it rests, from the quad's frame into the body's, as the body sits on its springs now.
  L.root.updateWorldMatrix(true, false);
  _m.copy(L.root.matrixWorld).invert().multiply(model.matrixWorld).multiply(_m2.compose(L.restPos, L.restQ, ONE));
  _m.decompose(_p, _rq, _s);
  const restQ = _rq;
  const to = _c2.copy(L.centre).applyQuaternion(restQ).add(_p);
  const mid = _mid.copy(from).lerp(to, t);
  mid.y += Math.sin(Math.PI * t) * 0.18; // carried up and over, not slid
  seat.quaternion.slerpQuaternions(fromQ, restQ, t);
  seat.position.copy(mid).sub(_c.copy(L.centre).applyQuaternion(seat.quaternion));
}

/**
 * What is under a quad's seat, fitted to it (`L` from prepareSeat): a group in the body's frame. Measured from the front of the seat
 * back: the tank's back, the air box, the top of the engine, then the battery (and the pouch beside it on a utility quad); a long race
 * seat has the tray running on behind them over the rear mudguard.
 */
export function buildUnderSeat(L: SeatLift): THREE.Group {
  const m = mats();
  const b = L.box;
  const g = new THREE.Group();
  g.name = 'underSeat';
  g.userData.keep = true;
  const hw = b.max.x + 0.012; // the tray's half width: just inside the seat's edge
  const front = b.max.z;
  const back = L.trayBack;
  const len = front - back;
  const y0 = b.min.y; // the seat's underside
  // The tray stands on the plastics the seat sat on, just over the body's top and the model's own intake (a utility quad's crowns at
  // 0.80 m, its seat's underside at 0.76), so nothing of the body shows through it. Its skirt runs down to the body on a utility quad, and
  // on a sport quad, whose frame is open under the seat, down to the engine, so it never floats.
  const floor = y0 + 0.045;
  const skirt = L.utility ? 0.05 : 0.14;
  const at = (d: number) => front - d; // z, `d` metres back from the seat's front
  const mz = (front + back) / 2;

  // The tray: a floor and four walls of moulded plastic, mud packed in its corners (the grime texture).
  put(g, new THREE.BoxGeometry(hw * 2 - 0.012, 0.01, len - 0.012), m.tray, 0, floor - 0.005, mz); // inside the walls, not flush with their faces
  for (const s of [-1, 1]) {
    // (the ends stand between the sides and a little lower, and the floor inside them all, so no two faces lie flush)
    put(g, new THREE.BoxGeometry(0.01, skirt + 0.025, len), m.tray, s * (hw - 0.005), floor + (0.025 - skirt) / 2, mz);
    put(g, new THREE.BoxGeometry(hw * 2 - 0.02, skirt + 0.017, 0.01), m.tray, 0, floor + (0.021 - skirt + 0.004) / 2, s > 0 ? front - 0.005 : back + 0.005);
  }
  // The frame tubes either side, along the tray's edges and on into the body at each end.
  for (const s of [-1, 1]) tube(g, [s * (hw - 0.025), floor + 0.02, front + 0.04], [s * (hw - 0.025), floor + 0.02, back - 0.04], 0.013, L.frame, 8);
  tube(g, [-(hw - 0.025), floor + 0.02, at(0.43)], [hw - 0.025, floor + 0.02, at(0.43)], 0.011, L.frame, 8); // a cross tube under the battery's front

  // The back of the fuel tank, rounded, with its breather and the fuel pipe running back to the engine.
  const tankD = 0.12;
  put(g, tbox(hw * 2 - 0.05, 0.1, tankD, 0.03), m.tank, 0, floor + 0.05, at(tankD / 2 + 0.012), 'seatTankBack'); // inside the tray's front wall
  g.add(new THREE.Mesh(cableGeometry([[0.06, floor + 0.1, at(0.04)], [0.08, floor + 0.12, at(0.1)], [0.1, floor + 0.07, at(0.14)]], 0.004, { steps: 4 }), m.rubber)); // breather
  g.add(new THREE.Mesh(cableGeometry([[-0.05, floor + 0.02, at(0.11)], [-0.07, floor + 0.015, at(0.25)], [-0.04, floor + 0.01, at(0.4)]], 0.004, { steps: 4 }), m.rubber)); // fuel pipe

  // The air box, its lid with two clips each side, and the snorkel forward out of it.
  const abD = 0.2; // (over the model's own intake boot, which rises to it)
  const abZ = at((L.fitted ? 0.212 : 0.19) + abD / 2); // a hand's width behind the tank, for the snorkel
  const abW = L.fitted ? 0.186 : Math.min(0.24, hw * 2 - 0.08); // (clear of the Farm 300's tank, which comes back round it)
  const abX = L.fitted ? 0 : 0.015;
  put(g, tbox(abW, 0.07, abD, 0.012), m.airbox, abX, floor + 0.035, abZ, 'seatAirBox');
  put(g, tbox(abW + 0.012, 0.018, abD + 0.012, 0.007), m.lid, abX, floor + 0.075, abZ, 'seatAirBoxLid');
  for (const s of [-1, 1]) {
    for (const k of [-0.3, 0.3]) {
      const clip = put(g, new THREE.BoxGeometry(0.006, 0.035, 0.022), m.clip, abX + s * (abW / 2 + 0.006), floor + 0.07, abZ + k * abD);
      clip.rotation.z = s * 0.12;
    }
  }
  mark(g, 'airBoxClips', abX + abW / 2 + 0.006, floor + 0.07, abZ); // the right-hand pair's middle, where your fingers go
  mark(g, 'airFilter', abX, floor + 0.086, abZ); // the foam filter under the lid's middle (#1462)
  hose(g, [[0.075, floor + 0.04, at(0.2)], [0.075, floor + 0.045, at(0.16)], [0.075, floor + 0.05, at(0.12)]], 0.022, { ribbed: true, steps: 4, radial: 8 }); // the snorkel, forward out of the air box into the tank's back, under which it runs on

  // The top of the engine, between the air box and the battery, and the carb boot down to it.
  const engZ = at(0.415);
  put(g, tbox(0.15, 0.04, 0.05, 0.008), m.engine, -0.03, floor + 0.016, engZ, 'seatEngineTop'); // up through a hole in the tray's floor
  for (let i = -2; i <= 2; i++) put(g, new THREE.BoxGeometry(0.16, 0.006, 0.006), m.engine, -0.03, floor + 0.037, engZ + i * 0.009); // its fins
  hose(g, [[0.015, floor + 0.02, abZ - abD / 2 + 0.01], [0.0, floor + 0.0, engZ + 0.02]], 0.02, { steps: 4, radial: 8 });
  mark(g, 'intakeBoot', 0.008, floor + 0.01, (abZ - abD / 2 + engZ) / 2); // the carb boot's middle, for renewing it by hand (#1462)

  // The battery in its rubber box, held by a rubber strap over its top, the terminals in their red and black boots, and their leads.
  const batD = 0.11;
  const batW = 0.09;
  const batZ = at(0.46 + batD / 2); // its rubber box clear of the engine's fins
  const batX = L.utility ? -0.045 : 0;
  const relayX = L.fitted ? -(hw - 0.027) : -0.13;
  put(g, tbox(batW + 0.02, 0.035, batD + 0.02, 0.006), m.rubber, batX, floor + 0.0175, batZ); // the box it stands in
  put(g, tbox(batW, 0.1, batD, 0.005), m.battery, batX, floor + 0.06, batZ, 'seatBattery'); // stood a centimetre into its box
  put(g, new THREE.BoxGeometry(batW - 0.01, 0.004, batD - 0.04), m.batteryTop, batX, floor + 0.112, batZ); // its cap strip
  put(g, new THREE.BoxGeometry(batW + 0.02, 0.012, 0.025), m.rubber, batX, floor + 0.115, batZ - 0.01, 'seatStrap'); // the strap over the top
  for (const s of [-1, 1]) {
    put(g, new THREE.BoxGeometry(0.004, 0.104, 0.025), m.rubber, batX + s * (batW / 2 + 0.004), floor + 0.062, batZ - 0.01); // down the sides
    put(g, new THREE.BoxGeometry(0.01, 0.01, 0.03), m.steel, batX + s * (batW / 2 + 0.008), floor + 0.008, batZ - 0.01); // to its hooks
  }
  const termZ = batZ + batD / 2 - 0.02;
  const terminals: [number, THREE.Material][] = [[1, m.red], [-1, m.black]];
  for (const [s, mat] of terminals) {
    const tx = batX + s * (batW / 2 - 0.016);
    put(g, new THREE.CylinderGeometry(0.006, 0.006, 0.012, 8), m.post, tx, floor + 0.116, termZ);
    put(g, new THREE.CylinderGeometry(0.008, 0.014, 0.024, 10), mat, tx, floor + 0.124, termZ, s > 0 ? 'seatBootRed' : 'seatBootBlack'); // its boot
  }
  mark(g, 'batteryTerminals', batX, floor + 0.124, termZ); // between the two
  // The battery out and in by hand (#1468): its middle, and each terminal's boot; the strap comes off with it, so no hold-down.
  mark(g, 'battery', batX, floor + 0.07, batZ);
  mark(g, 'batteryRed', batX + (batW / 2 - 0.016), floor + 0.124, termZ);
  mark(g, 'batteryBlack', batX - (batW / 2 - 0.016), floor + 0.124, termZ);
  g.add(new THREE.Mesh(cableGeometry([[batX + batW / 2 - 0.016, floor + 0.128, termZ], [batX + 0.05, floor + 0.11, at(0.42)], [relayX, floor + 0.03, at(0.44)]], 0.0055, { steps: 4 }), m.red)); // to the starter relay
  put(g, new THREE.BoxGeometry(0.03, 0.025, 0.04), m.black, relayX, floor + 0.02, at(0.44)); // the starter relay, on the tray's side
  g.add(new THREE.Mesh(cableGeometry([[batX - batW / 2 + 0.016, floor + 0.128, termZ], [-(hw - 0.04), floor + 0.06, termZ + 0.03], [-(hw - 0.025), floor + 0.035, at(0.46)]], 0.0055, { steps: 4 }), m.black)); // the earth, to the frame
  put(g, new THREE.CylinderGeometry(0.009, 0.009, 0.008, 6), m.steel, -(hw - 0.025), floor + 0.036, at(0.46)); // the earth's bolt on the tube

  // The loom along the left frame tube, from the battery's end forward to the front, with its plugs.
  g.add(new THREE.Mesh(cableGeometry([[hw - 0.04, floor + 0.04, back + 0.03], [hw - 0.045, floor + 0.045, at(0.4)], [hw - 0.045, floor + 0.05, at(0.15)], [hw - 0.035, floor + 0.04, front + 0.03]], 0.008, { steps: 4 }), m.loom));
  put(g, new THREE.BoxGeometry(0.022, 0.018, 0.035), m.plug, hw - 0.045, floor + 0.052, at(0.3));
  put(g, new THREE.BoxGeometry(0.024, 0.02, 0.03), m.plug, hw - 0.04, floor + 0.04, back + 0.03); // its back end, plugged into the rear lights' loom
  put(g, new THREE.BoxGeometry(0.018, 0.016, 0.028), m.plug, hw - 0.048, floor + 0.05, at(0.12));

  // The tool kit pouch on the utility quads, beside the battery: a black vinyl roll held by a strap.
  if (L.utility) {
    put(g, tbox(0.075, 0.05, 0.16, 0.02), m.pouch, 0.07, floor + 0.025, batZ, 'seatToolPouch');
    put(g, new THREE.BoxGeometry(0.079, 0.062, 0.012), m.rubber, 0.07, floor + 0.025, batZ + 0.03);
  }
  return g;
}
