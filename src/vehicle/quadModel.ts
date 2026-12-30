import { part } from './part.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prepareSeat } from './underSeat.ts';
import { WHEELS, quadLayout, type SHARED_WHEELS } from './quadPhysics.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import {
  bentTube,
  bootGeometry,
  gripGeometry,
  lathe,
  loftGeometry,
  mergeStatic,
  rimGeometry,
  rod,
  shellGeometry,
  springGeometry,
  sweepGeometry,
  type Point,
} from './quadGeometry.ts';
import { treadTyre } from './detail/tread.ts';
import { buildWinchUnit, addWinchHook } from './detail/winches.ts';
import { buildLeftPod, buildBrakeLever, buildDriveSwitch, buildThumbThrottle } from './farm300Controls.ts';
import { addRackDetail, addShiftLever, addBarCables, addDrumBrake, seatTape } from './farm300Detail.ts';
import {
  addFarm300Bumper, addFarm300Dark, addFarm300Decals, addFarm300Engine, addFarm300Exhaust, addFarm300Nose, addFarm300Pegs, addFarm300Plastics, addFarm300Racks, addFarm300Tail, FARM300_KIT, farm300Rim, onSeat, farm300Seat, hubFace, REAR_RACK, RIDER_FOOT,
} from './farm300Body.ts';
import { L_PLATE_AT } from './kitFit.ts';
import { deckGeometry, flareGeometry, bulkheadGeometry, topCoverGeometry, bodyTopY, type Deck } from './quadDeck.ts';
import {
  addBruinBumper, addBruinDecals, addBruinEngine, addBruinExhaust, addBruinFootwells, addBruinNose, addBruinPlastics, addBruinRacks, addBruinTail, BRUIN_KIT, bruinHubFace, bruinRim, bruinSeat, grabRails, RACK_PERCH, PILLION_FOOT, RIDER_FOOT as BRUIN_FOOT,
} from './bruinBody.ts';
import { TANK_CAP } from './bruinDeck.ts';
import { URSA_DECK, URSA_LAMP, URSA_FACE, URSA_RACKS, ursaLampOutline } from './ursaBody.ts';
import { addUrsaDecals, addUrsaFront, addUrsaRackBlocks, addUrsaRear } from './ursaDetail.ts';
import { buildBruinPod, buildRangeLever } from './bruinControls.ts';
import {
  addRb300Decals, addRb300Engine, addRb300Front, addRb300Pegs, addRb300Plastics, addRb300Racks, addRb300Rear, PILLION_FOOT as RB300_PILLION, RB300_KIT, rb300GrabRails, rb300Seat, RIDER_FOOT as RB300_FOOT,
} from './rb300Body.ts';
import { TANK_CAP as RB300_CAP } from './rb300Deck.ts';
import { buildRb300Pod } from './rb300Controls.ts';
import { addRb300Wear, addRb300BarParts, addWinchHousing, cageMaterial } from './rb300Detail.ts';
import { HORNET_CARB, HORNET_TAP, HORNET_VBARS, barAt, hornetBarHalf, hornetCross } from './hornetBody.ts';
import { addHornetPlastics, addHornetTrim } from './hornetPlastics.ts';
import { HORNET_CAP, seatGeometry as hornetSeat } from './hornetDeck.ts';
import { addHornetBay, addHornetEnds, addHornetExhaust, addHornetFeet, addHornetFrame, addHornetSwingarm, buildHornetEngine, hornetArm, HORNET_ARMS, HORNET_BAY, HORNET_FOOT, HORNET_KIT, HORNET_PILLION, HORNET_PIVOT, HORNET_TAP_AT } from './hornetChassis.ts';
import { addHornetControls, hornetBar, hornetBarAt, hornetCapGeometry, HORNET_PAD, HORNET_PERCH } from './hornetBars.ts';
import { spunFace, spunRim } from './detail/sports.ts';
import { addHornetFootrests, addHornetEngine, addHornetBars, chokeSymbol } from './hornetDetail.ts';
import { addAdderDecals, addAdderPlastics, adderSeatBlue } from './adderPlastics.ts';
import { strapGeometry, ADDER_CAP, seatGeometry as adderSeat } from './adderDeck.ts';
import { addAdderBay, addAdderEnds, addAdderExhaust, addAdderFeet, addAdderFrame, addAdderSwingarm, ADDER_ARMS, ADDER_FOOT, ADDER_KIT, ADDER_PILLION, ADDER_PIVOT, ADDER_REAR_SHOCK, ADDER_SHOCK, ADDER_TAP_AT, adderArm, adderArmHose, adderFrameBlue, adderHub, buildAdderEngine } from './adderChassis.ts';
import { addAdderControls, adderBar, adderBarAt, adderCapGeometry, ADDER_CHOKE_AT, ADDER_CROSS, ADDER_PERCH, ADDER_THUMB } from './adderBars.ts';
import { JUNIOR_FENDERS, JUNIOR_SECTION, JUNIOR_SEAT, JUNIOR_EXHAUST, JUNIOR_TYRES, juniorTop } from './juniorBody.ts';
import { addJuniorBody, addJuniorDecals, juniorSeatMaterial } from './juniorDetail.ts';
import { buildChainDrive } from './detail/chainDrive.ts';
import { addFrontBrake } from './bruinDetail.ts';
import { addFootPair, addPillionFootMarks, addQuadPillionMarks, addQuadRackMarks } from './footMarks.ts';

// Farm quad built from procedural parts. One group with named parts so it can
// be replaced by a real model later without touching the code that drives it:
//
//   quad
//   ├── body                  rocked by vibration
//   │   └── bodyRoot          ground-referenced parts (y = 0 is the ground at rest)
//   │       ├── seat, pillionSeat, engine, fenders, racks …
//   │       ├── suspension arms, swingarm and shocks, posed by poseSuspension()
//   │       ├── handlebars    steering pivot; holds dash, rpmNeedle, tempLight,
//   │       │                 ignitionLight, chokeLever, riderHands
//   │       └── riderAnchor, pillionAnchor, cameraAnchor
//   └── wheel_fl / wheel_fr / wheel_rl / wheel_rr  (each with a 'spin' child)
//
// +Z is forward and +X is the rider's left. Wheel centres sit at y = 0.3 in
// bodyRoot space at rest, matching the physics.

const WHEEL_RADIUS = 0.3;
const REST_WHEEL_Y = 0.3;
const barsY = (style: string) => (style === 'utility' || style === 'ursa' ? 0.96 : 1.0); // the handlebars' height: the Farm 300's sit lower (photos of the real one), and so do the loan quad's (Jamie: too high against the others)

// Choke knobs are black rubber with a small white mark, as on the real machines (they were yellow, which only the lights rocker is).
const CHOKE_KNOB = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
const CHOKE_MARK = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.6 });

// Shared materials. Paint, lenses, rims and springs are made per quad in buildQuadModel.
const MAT = {
  plastic: new THREE.MeshStandardMaterial({ color: 0x1d1e1f, roughness: 0.78 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.93 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.48 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x1f2123, roughness: 0.42, metalness: 0.45 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.45, metalness: 0.6 }),
  engine: new THREE.MeshStandardMaterial({ color: 0x9a9da0, roughness: 0.42, metalness: 0.75 }),
  engineDark: new THREE.MeshStandardMaterial({ color: 0x45484b, roughness: 0.5, metalness: 0.55 }),
  alloy: new THREE.MeshStandardMaterial({ color: 0xb8bbbe, roughness: 0.32, metalness: 0.85 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dadc, roughness: 0.14, metalness: 1.0 }),
  exhaust: new THREE.MeshStandardMaterial({ color: 0x3b3631, roughness: 0.62, metalness: 0.55 }),
  hole: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 }),
  reflector: new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.08, metalness: 1.0 }),
  tail: new THREE.MeshStandardMaterial({ color: 0x9a120c, roughness: 0.2, emissive: 0x2a0000 }),
};

/** A body style's running gear: its wheels' rims and tyres, its springs, its bars, and what holds the back wheels. */
interface StyleCfg {
  rim: THREE.MeshStandardMaterial;
  rimOpts: { holes?: number; holeR?: number; spokes?: boolean };
  rimR: number;
  /** The back wheels' where they are smaller, and the shocks' springs where they are fatter than the others'. */
  rimRear?: number;
  coil?: { r: number; wire: number; turns: number };
  tyre?: { kind?: string; square?: boolean; lugs?: number; segments?: number; open?: boolean };
  spring: THREE.MeshStandardMaterial;
  bars: THREE.MeshStandardMaterial;
  rear: string;
  fwd: boolean;
}

// Per-style details. Body shapes live in the builders below.
const STYLE: Record<string, StyleCfg> = {
  utility: {
    rim: new THREE.MeshStandardMaterial({ color: 0xa9acaf, roughness: 0.35, metalness: 0.7, side: THREE.DoubleSide }),
    rimOpts: {}, // its own pressed-steel wheels (farm300Rim)
    rimR: 0.14,
    spring: new THREE.MeshStandardMaterial({ color: 0x232527, roughness: 0.4, metalness: 0.5 }),
    bars: MAT.frame,
    rear: 'swingarm',
    fwd: true,
    tyre: { kind: 'chunky' },
  },
  utility2: {
    rim: new THREE.MeshStandardMaterial({ color: 0x74787d, roughness: 0.38, metalness: 0.65, side: THREE.DoubleSide }),
    rimOpts: { spokes: true },
    rimR: 0.15,
    spring: new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.4, metalness: 0.5 }),
    bars: MAT.frame,
    rear: 'arms',
    fwd: true,
  },
  // The Bruin's: independent at both ends, silver steel wheels with five slots, black springs, black steel bars.
  bruin: {
    rim: new THREE.MeshStandardMaterial({ color: 0xbfc2c5, roughness: 0.33, metalness: 0.75, side: THREE.DoubleSide }),
    rimOpts: {}, // its own pressed-steel wheels (bruinRim)
    rimR: 0.15,
    spring: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.4, metalness: 0.5 }),
    bars: MAT.frame,
    rear: 'arms',
    fwd: true,
  },
  // The Ursa's (the loan quad, TODO 96): the Bruin's independent suspension, five-spoke black alloy wheels, black bars and springs.
  ursa: {
    rim: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }),
    rimOpts: { holes: 5 },
    rimR: 0.15,
    spring: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.4, metalness: 0.5 }),
    bars: MAT.frame,
    rear: 'arms',
    fwd: true,
  },
  // The RB300's: a swingarm and a single shock at the back, grey steel wheels with a hub cap, ATV tyres on tall sidewalls, black bars.
  rb300: {
    rim: new THREE.MeshStandardMaterial({ color: 0xaeb2b4, roughness: 0.5, metalness: 0.55, side: THREE.DoubleSide }),
    rimOpts: {}, // its own pressed-steel wheels (farm300Rim, without the holes)
    rimR: 0.14,
    tyre: { kind: 'atv' },
    spring: new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.45, metalness: 0.5 }),
    bars: MAT.frame,
    rear: 'swingarm',
    fwd: true,
  },
  // The Hornet's: spun silver wheels, 10 inch at the front and 8 at the back, white springs on the shocks, alloy bars, a swingarm and chain.
  hornet: {
    rim: new THREE.MeshStandardMaterial({ color: 0xbcc0c3, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }), // and its frame's: metal enough to shine, not so much that wear turns it brown
    rimOpts: {}, // its own (spunRim)
    rimR: 0.143,
    rimRear: 0.115,
    tyre: { kind: 'sport' },
    spring: new THREE.MeshStandardMaterial({ color: 0xe4e2da, roughness: 0.4, metalness: 0.1 }),
    coil: { r: 0.036, wire: 0.0068, turns: 9 },
    bars: MAT.alloy,
    rear: 'swingarm',
    fwd: false,
  },
  sport: {
    rim: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.25, metalness: 0.9, side: THREE.DoubleSide }),
    rimOpts: { holes: 8, holeR: 0.014 },
    rimR: 0.14,
    spring: new THREE.MeshStandardMaterial({ color: 0xc8211a, roughness: 0.35, metalness: 0.4 }),
    bars: MAT.alloy,
    rear: 'swingarm',
    fwd: false,
  },
  utility3: {
    rim: new THREE.MeshStandardMaterial({ color: 0x8e9194, roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide }),
    rimOpts: { holes: 5 },
    rimR: 0.13,
    tyre: { square: true, lugs: 16 },
    spring: new THREE.MeshStandardMaterial({ color: 0x55585b, roughness: 0.5, metalness: 0.5 }),
    bars: MAT.frame,
    rear: 'swingarm',
    fwd: true,
  },
  // The kids' quad's (an LT50's): small silver steel wheels with four slots, fat balloon tyres with square blocks, alloy bars, a swingarm and chain.
  junior: {
    rim: new THREE.MeshStandardMaterial({ color: 0xc6c9cd, roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }),
    rimOpts: { holes: 4, holeR: 0.024 },
    rimR: 0.14,
    tyre: { kind: 'farm' },
    spring: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.4, metalness: 0.5 }),
    bars: MAT.alloy,
    rear: 'swingarm',
    fwd: false,
  },
  // The Adder's: silver painted 10 inch wheels front and back, fat yellow springs, black bars, a swingarm and chain at the back.
  racer: {
    rim: new THREE.MeshStandardMaterial({ color: 0xc3c6c8, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide }),
    rimOpts: {}, // its own (spunRim), with a hub of its own over it
    rimR: 0.143,
    tyre: { kind: 'sport', segments: 22, open: true, lugs: 14 },
    spring: new THREE.MeshStandardMaterial({ color: 0xe8b800, roughness: 0.38, metalness: 0.1 }),
    coil: { r: 0.0315, wire: 0.0062, turns: 8 },
    bars: MAT.frame,
    rear: 'swingarm',
    fwd: false,
  },
  sport2: {
    rim: new THREE.MeshStandardMaterial({ color: 0xeceae4, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide }),
    rimOpts: { holes: 6 },
    rimR: 0.14,
    spring: new THREE.MeshStandardMaterial({ color: 0xd9a21c, roughness: 0.3, metalness: 0.5 }),
    bars: MAT.alloy,
    rear: 'swingarm',
    fwd: false,
  },
};

function add(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], parent: THREE.Object3D, name?: string | null): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/** Rounded box. */
function rbox(
  w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string | null, segments = 2,
): THREE.Mesh {
  const m = add(new RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

/** Plain box, for flat steel and strips. */
function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) {
  const m = add(new THREE.BoxGeometry(w, h, d), mat, parent);
  m.position.set(x, y, z);
  return m;
}

/** Straight tube between two points. */
function tube(a: Point, b: Point, r: number | ((t: number, i: number) => number), mat: THREE.Material, parent: THREE.Object3D, radial = 8): THREE.Mesh {
  return add(rod(a, b, r, radial), mat, parent);
}

/** Bent tube through corner points. */
function pipe(corners: readonly Point[], r: number | ((t: number, i: number) => number), mat: THREE.Material, parent: THREE.Object3D, opts?: Parameters<typeof bentTube>[2]): THREE.Mesh {
  return add(bentTube(corners, r, opts), mat, parent);
}

/** Lathe part (made around +Y) turned to face along +Z, at a position. */
function latheZ(points: readonly (readonly number[])[], mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, segments = 20) {
  const g = lathe(points, segments);
  g.rotateX(Math.PI / 2);
  const m = add(g, mat, parent);
  m.position.set(x, y, z);
  return m;
}

/** Points left/right mirrored: [x, y, z] → [s * x, y, z]. */
const mx = (s: number, pts: readonly (readonly number[])[]): number[][] => pts.map(([x, y, z]) => [s * x, y, z]);

// Wheels ---------------------------------------------------------------------

const wheelCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let geo = wheelCache.get(key);
  if (!geo) wheelCache.set(key, (geo = make()));
  return geo;
}
/** The rims, kept as `cached` keeps the tyres (their keys never met: a rim's begins 'rim'). */
const rimCache = new Map<string, ReturnType<typeof rimGeometry>>();

/** A wheel of a layout, as the model reads it. */
interface ModelWheel { name: string; x: number; z: number; front?: boolean; radius?: number; width?: number; tyre?: { radius?: number; width?: number } }

function buildWheel(w: ModelWheel, width: number, style: string, cfg: StyleCfg, radius = WHEEL_RADIUS) {
  const s = Math.sign(w.x);
  const wheel = new THREE.Group();
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  wheel.add(spin);
  const t = cfg.tyre ?? {};
  // The kit's tread (detail/tread.ts): an ATV chevron, or square farm blocks on the older ones; a spec's style may name its own kind.
  const kind = t.kind ?? (t.square ? 'farm' : 'atv');
  const rimR = w.front ? cfg.rimR : cfg.rimRear ?? cfg.rimR;
  const segments = t.segments ?? (kind === 'sport' ? 34 : 40);
  const tyre = cached(`tyre${width}|${radius}|${rimR}|${kind}|${t.lugs}|${segments}|${!!t.open}`, () => treadTyre(kind, { radius, width, rimR, count: t.lugs, segments, open: t.open }));
  add(tyre, MAT.rubber, spin);
  const farm300 = style === 'utility'; // the red's are its own
  const dished = farm300 || style === 'rb300'; // set just inside the lip at the front and deep in at the back
  const spun = style === 'hornet' || style === 'racer'; // the two sports quads' own (detail/sports.ts)
  const rimKey = `rim${style}|${width}|${s}|${(dished || spun) && w.front}`;
  let rim = rimCache.get(rimKey);
  if (!rim) rimCache.set(rimKey, (rim = dished ? farm300Rim(cfg.rimR, width, s, !!w.front, farm300 ? 14 : 0) : style === 'bruin' ? bruinRim(cfg.rimR, width, s) : spun ? spunRim(rimR, width, s, !!w.front, style === 'racer' ? 24 : 30) : rimGeometry(cfg.rimR, width, s, cfg.rimOpts)));
  add(rim.rim, cfg.rim, spin);
  add(rim.dark, MAT.hole, spin);
  add(rim.nuts, MAT.chrome, spin);

  if (spun) wheel.userData.hubOut = spunFace(width, !!w.front) + 0.014;
  if (style === 'racer') add(cached(`adderHub${width}|${s}|${!!w.front}`, () => adderHub(s, spunFace(width, !!w.front) + 0.002, !!w.front)), adderFrameBlue(), spin);
  if (dished || style === 'bruin') wheel.userData.hubOut = dished ? hubFace(width, !!w.front) : bruinHubFace(width) + 0.02; // where its nuts are, for the jobs on it (handJobHost.ts)
  if (farm300 && !w.front) addDrumBrake(wheel, spin, s, MAT); // the Farm 300's rear drum brakes, with the axle's inside showing
  if ((style === 'bruin' || style === 'ursa') && w.front) addFrontBrake(wheel, spin, s); // the Bruin's and Ursa's front discs and calipers
  // Hub and brake drum, inboard, turning with the steering but not the wheel.
  const hub = add(cached('hub', () => new THREE.CylinderGeometry(0.07, 0.07, 0.07, 16).rotateZ(Math.PI / 2)), MAT.engineDark, wheel);
  hub.position.x = -s * (width / 2 - 0.05);
  const independent = w.front || cfg.rear === 'arms';
  if (independent) {
    // Knuckle joining the upper and lower ball joints.
    tube([-s * 0.08, -0.075, 0], [-s * 0.08, 0.09, 0], 0.016, MAT.frame, wheel);
    tube([-s * 0.08, -0.06, 0], [-s * 0.08, -0.06, w.front ? -0.09 : 0.09], 0.01, MAT.frame, wheel);
  }
  mergeStatic(wheel);
  return wheel;
}

// Suspension -----------------------------------------------------------------

/** A wishbone or drive shaft swung about z by its wheel's height, or the swingarm swung about x by the back two's. */
interface ArmLink { kind: 'arm'; group: THREE.Group; wheel: number; s: number; len: number; angle: number }
interface SwingLink { kind: 'swing'; group: THREE.Group; wheels: [number, number]; len: number; rest: number; pivot: [number, number, number]; angle: number }
type Link = ArmLink | SwingLink;
/** A coil-over from its fixed top to a point (a, b) on a link: its spring and lower half are made just after it (addShock). */
interface Shock {
  group: THREE.Group; top: THREE.Vector3; link: Link; a: number; b: number; bottom: THREE.Vector3; rest: number;
  spring: THREE.Mesh | null; lower: THREE.Group | null;
}
/** The quad's suspension, kept on its model's userData for poseSuspension. */
interface Rig { links: Link[]; shocks: Shock[] }

/**
 * Double wishbones and a coil-over for one wheel. The arms pivot on the frame
 * and are swung by poseSuspension to follow the wheel.
 */
function buildArms(root: THREE.Object3D, w: ModelWheel, i: number, cfg: StyleCfg, rig: Rig, hornet = false, adder = false) {
  const s = Math.sign(w.x);
  if (hornet) return buildHornetArms(root, w, i, cfg, rig);
  if (adder) return buildAdderArms(root, w, i, cfg, rig);
  const inner = 0.15;
  const L = Math.abs(w.x) - 0.08 - inner; // out to the knuckle, 8 cm inside the wheel's centre: 0.25 on the shared track
  const levels = [
    { y: REST_WHEEL_Y - 0.06, lower: true },
    { y: REST_WHEEL_Y + 0.08, lower: false },
  ];
  let lowerArm: Link | null = null;
  for (const lv of levels) {
    const g = new THREE.Group();
    g.position.set(s * inner, lv.y, w.z);
    g.userData.keep = true;
    root.add(g);
    // A-shape: two legs from the frame bushes to the ball joint.
    const spread = lv.lower ? 0.12 : 0.1;
    tube([0, 0, spread], [s * L, 0, 0], 0.013, MAT.frame, g);
    tube([0, 0, -spread], [s * L, 0, 0], 0.013, MAT.frame, g);
    tube([s * L * 0.35, 0, spread * 0.65], [s * L * 0.35, 0, -spread * 0.65], 0.01, MAT.frame, g);
    for (const z of [spread, -spread]) {
      const bush = add(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 10), MAT.rubber, g);
      bush.rotation.x = Math.PI / 2;
      bush.position.z = z;
    }
    const ball = add(new THREE.SphereGeometry(0.018, 10, 8), MAT.steel, g);
    ball.position.x = s * L;
    mergeStatic(g);
    rig.links.push({ kind: 'arm', group: g, wheel: i, s, len: L, angle: 0 });
    if (lv.lower) lowerArm = rig.links[rig.links.length - 1];
  }

  // Drive shaft with its CV boots, on four-wheel-drive axles.
  if (w.front ? cfg.fwd : cfg.rear === 'arms') {
    const g = new THREE.Group();
    g.position.set(s * 0.1, REST_WHEEL_Y, w.z);
    g.userData.keep = true;
    root.add(g);
    const len = 0.3;
    tube([0, 0, 0], [s * len, 0, 0], 0.012, MAT.steel, g);
    const boots: [number, number, number][] = [[0.01, 0.03, 0.02], [len - 0.1, 0.02, 0.03]];
    for (const [x0, r0, r1] of boots) {
      const boot = bootGeometry(0.09, r0, r1, 4);
      boot.rotateZ(-s * (Math.PI / 2));
      boot.translate(s * x0, 0, 0);
      add(boot, MAT.rubber, g);
    }
    mergeStatic(g);
    rig.links.push({ kind: 'arm', group: g, wheel: i, s, len, angle: 0 });
  }

  // Coil-over from a frame bracket down to the lower arm (there always is one: `levels` has it).
  if (!lowerArm) throw new TypeError('quadModel: a wheel has no lower arm for its shock');
  addShock(root, rig, [s * 0.15, 0.68, w.z + (w.front ? -0.04 : 0.04)], lowerArm, s * 0.15, 0, cfg);
}

/** The Hornet's front arms: its own shape (hornetChassis.ts), swung the same way, their inner ends nearer the middle and the shock leaning in to the frame. */
function buildHornetArms(root: THREE.Object3D, w: ModelWheel, i: number, cfg: StyleCfg, rig: Rig) {
  const s = Math.sign(w.x);
  const len = Math.abs(w.x) - 0.08 - HORNET_ARMS.inner;
  const arm = (lower: boolean): ArmLink => {
    const g = new THREE.Group();
    g.position.set(s * HORNET_ARMS.inner, lower ? HORNET_ARMS.lower : HORNET_ARMS.upper, w.z);
    g.userData.keep = true;
    root.add(g);
    const made = hornetArm(s, len, lower);
    add(made.tubes, MAT.frame, g);
    if (made.steel) add(made.steel, MAT.steel, g);
    const link: ArmLink = { kind: 'arm', group: g, wheel: i, s, len, angle: 0 };
    rig.links.push(link);
    return link;
  };
  const lower = arm(true);
  arm(false);
  addShock(root, rig, [s * 0.117, 0.700, 0.573], lower, s * len * 0.52, 0.020, cfg);
}

/** The Adder's front arms (adderChassis.ts), in the silver of its wheels, with the brake's hose down the upper one. */
function buildAdderArms(root: THREE.Object3D, w: ModelWheel, i: number, cfg: StyleCfg, rig: Rig) {
  const s = Math.sign(w.x);
  const A = ADDER_ARMS;
  const len = Math.abs(w.x) - 0.08 - A.inner;
  const arm = (lower: boolean): ArmLink => {
    const g = new THREE.Group();
    g.position.set(s * A.inner, lower ? A.lower : A.upper, w.z);
    g.userData.keep = true;
    root.add(g);
    const made = adderArm(s, len, lower);
    add(made.tubes, cfg.rim, g);
    if (made.steel) add(made.steel, MAT.steel, g);
    else add(adderArmHose(s, len), MAT.rubber, g);
    const link: ArmLink = { kind: 'arm', group: g, wheel: i, s, len, angle: 0 };
    rig.links.push(link);
    return link;
  };
  const lower = arm(true);
  arm(false);
  const [x, y, z] = ADDER_SHOCK.top;
  addShock(root, rig, [s * x, y, z], lower, s * ADDER_SHOCK.out, ADDER_SHOCK.down, cfg);
}

/** Swingarm with a solid rear axle and a single shock. */
function buildSwingarm(root: THREE.Object3D, cfg: StyleCfg, sport: boolean, rig: Rig, farm300 = false, hornet = false, adder = false) {
  const inner = farm300 ? 0.07 : 0.12; // the red's goes in behind its engine cases
  const g = new THREE.Group();
  const pivot: [number, number, number] = hornet ? [...HORNET_PIVOT] : adder ? [...ADDER_PIVOT] : [0, 0.36, -0.1];
  g.position.set(...pivot);
  g.userData.keep = true;
  root.add(g);
  const axle = [0, REST_WHEEL_Y - pivot[1], WHEELS[2].z - pivot[2]];
  if (hornet) addHornetSwingarm(g, MAT, axle[1], axle[2]);
  else if (adder) addAdderSwingarm(g, MAT, cfg.rim, axle[1], axle[2]);
  else for (const s of [-1, 1]) {
    pipe([[s * inner, 0, 0.02], [s * 0.15, axle[1] * 0.5, axle[2] * 0.35], [s * 0.15, axle[1], axle[2] + 0.04]], 0.02, MAT.frame, g, { bend: 0.08 });
  }
  if (!hornet && !adder) {
    tube([-inner - 0.03, 0, -0.05], [inner + 0.03, 0, -0.05], 0.02, MAT.frame, g);
    tube([-0.15, axle[1] * 0.6, axle[2] * 0.55], [0.15, axle[1] * 0.6, axle[2] * 0.55], 0.016, MAT.frame, g);
    // Axle carrier, axle and brake disc.
    rbox(0.34, 0.11, 0.12, 0.03, MAT.engineDark, 0, axle[1], axle[2], g);
    tube([-0.36, axle[1], axle[2]], [0.36, axle[1], axle[2]], 0.022, MAT.steel, g, 10);
    const disc = add(new THREE.CylinderGeometry(0.09, 0.09, 0.008, 20).rotateZ(Math.PI / 2), MAT.alloy, g);
    disc.position.set(-0.22, axle[1], axle[2]);
  }
  if (sport) {
    // Chain drive on the left: a toothed sprocket each end and a chain that hangs as it stretches (detail/chainDrive.ts).
    buildChainDrive(g, { x: hornet ? 0.111 : adder ? 0.091 : 0.21, front: { y: hornet ? 0.02 : adder ? 0.026 : 0, z: hornet ? 0.085 : adder ? 0.078 : 0.06, r: 0.035 }, rear: { y: axle[1], z: axle[2], r: 0.09 } });
    // (its chainguard, rear axle nuts and chain adjuster are marked by the chain drive, for the jobs by hand: #222, #1466)
  } else {
    // Shaft drive: final drive housing on the right.
    rbox(0.1, 0.16, 0.16, 0.04, MAT.engine, -0.24, axle[1], axle[2], g);
  }
  mergeStatic(g);
  const yz = [axle[1], axle[2]];
  const link: SwingLink = { kind: 'swing', group: g, wheels: [2, 3], len: Math.hypot(yz[0], yz[1]), rest: Math.atan2(yz[0], -yz[1]), pivot, angle: 0 };
  rig.links.push(link);
  if (hornet) addShock(root, rig, [0, 0.610, -0.222], link, -0.046, -0.285, cfg);
  else if (adder) addShock(root, rig, [...ADDER_REAR_SHOCK.top], link, ADDER_REAR_SHOCK.y, ADDER_REAR_SHOCK.z, cfg);
  else addShock(root, rig, [0, 0.72, -0.48], link, axle[1] * 0.6 + 0.02, axle[2] * 0.55, cfg);
}

/** Coil-over shock from a fixed top mount to a point on a moving link. */
function addShock(root: THREE.Object3D, rig: Rig, top: [number, number, number], link: Link, a: number, b: number, cfg: StyleCfg) {
  const g = new THREE.Group();
  g.position.set(...top);
  g.userData.keep = true;
  root.add(g);
  const bottom = new THREE.Vector3();
  const shock: Shock = { group: g, top: new THREE.Vector3(...top), link, a, b, bottom, rest: 0, spring: null, lower: null };
  shockBottom(shock);
  shock.rest = bottom.distanceTo(shock.top);
  const rest = shock.rest;
  // Body and reservoir at the top, spring around it, shaft and eye at the bottom.
  const body = new THREE.Group();
  body.userData.keep = true;
  g.add(body);
  add(new THREE.CylinderGeometry(0.022, 0.022, rest * 0.55, 10).translate(0, -rest * 0.3, 0), MAT.engineDark, body);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 12).translate(0, -0.035, 0), MAT.steel, body);
  add(new THREE.SphereGeometry(0.018, 8, 6), MAT.steel, body);
  mergeStatic(body);
  const spring = add(springGeometry(rest - 0.07, cfg.coil?.r ?? 0.03, cfg.coil?.wire ?? 0.0055, cfg.coil?.turns ?? 7), cfg.spring, g);
  spring.position.y = -0.035;
  const lower = new THREE.Group();
  g.add(lower);
  add(new THREE.CylinderGeometry(0.008, 0.008, rest * 0.5, 8).translate(0, rest * 0.25, 0), MAT.chrome, lower);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 12).translate(0, 0.035, 0), MAT.steel, lower);
  add(new THREE.SphereGeometry(0.016, 8, 6), MAT.steel, lower);
  mergeStatic(lower);
  shock.spring = spring;
  shock.lower = lower;
  rig.shocks.push(shock);
}

/** Where the bottom of a shock is now, in bodyRoot space. */
function shockBottom(sh: Shock) {
  const l = sh.link;
  const p = l.group.position;
  if (l.kind === 'arm') {
    // Rotation about Z of the point (a, b) in the arm's XY plane.
    const c = Math.cos(l.angle);
    const s = Math.sin(l.angle);
    sh.bottom.set(p.x + sh.a * c - sh.b * s, p.y + sh.a * s + sh.b * c, p.z);
  } else {
    // Rotation about X of the point (y = a, z = b).
    const c = Math.cos(l.angle);
    const s = Math.sin(l.angle);
    sh.bottom.set(p.x, p.y + sh.a * c - sh.b * s, p.z + sh.a * s + sh.b * c);
  }
  return sh.bottom;
}

const DOWN = new THREE.Vector3(0, -1, 0);
const tmpDir = new THREE.Vector3();

/**
 * Swings the arms, swingarm and shocks to follow the wheels. `wheelY` holds
 * each wheel centre's height in bodyRoot space, in WHEELS order.
 */
export function poseSuspension(quad: THREE.Object3D, wheelY: readonly number[]): void {
  const rig: Rig = quad.userData.suspension;
  for (const l of rig.links) {
    if (l.kind === 'arm') {
      const dy = THREE.MathUtils.clamp(wheelY[l.wheel] - REST_WHEEL_Y, -0.8 * l.len, 0.8 * l.len);
      l.angle = l.s * Math.asin(dy / l.len);
      l.group.rotation.z = l.angle;
    } else {
      const y = (wheelY[l.wheels[0]] + wheelY[l.wheels[1]]) / 2 - l.pivot[1];
      const dy = THREE.MathUtils.clamp(y, -0.8 * l.len, 0.8 * l.len);
      l.angle = Math.asin(dy / l.len) - l.rest;
      l.group.rotation.x = l.angle;
    }
  }
  for (const sh of rig.shocks) {
    shockBottom(sh);
    tmpDir.subVectors(sh.bottom, sh.top);
    const len = tmpDir.length();
    sh.group.quaternion.setFromUnitVectors(DOWN, tmpDir.multiplyScalar(1 / len));
    // addShock gives every shock its spring and lower half as it makes it; the JavaScript threw here without them, as this does.
    if (!sh.spring || !sh.lower) throw new TypeError('quadModel: a shock has no spring or lower half');
    sh.spring.scale.y = (len - 0.07) / (sh.rest - 0.07);
    sh.lower.position.y = -len;
  }
}

// Handlebars -----------------------------------------------------------------

function buildHandlebars(dashStyle: string, cfg: StyleCfg, chokeStyle = 'thumb', driveSwitch: { lock?: boolean } | null = null, podStyle: string | null = null): THREE.Group {
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  const kit = chokeStyle === 'slide' || podStyle === 'bruin'; // (the Ursa takes the Bruin's pod, without its choke lever) // the red's and blue's levers, drive switch and thumb throttle (farm300Controls.ts)
  const rb300 = podStyle === 'rb300'; // the green's bars rise from a low middle in a V, and its speedo stands on a bracket over the clamp
  const adder = podStyle === 'racer'; // the Adder's own (adderBars.ts)
  const junior = podStyle === 'junior'; // the kids' quad's: the yellow's V bars, without a lamp or a lights switch
  const hornet = podStyle === 'hornet' || adder || junior; // the sport quads' bars rise in a V with a level crossbar (hornetBody.ts `HORNET_VBARS`)
  const yellow = podStyle === 'hornet'; // the Hornet's own (hornetBars.ts)
  const ownBarAt = yellow ? hornetBarAt : adder ? adderBarAt : null; // how high those two's are, along them
  const vBars = rb300 || hornet;
  const perchX = yellow ? HORNET_PERCH : adder ? ADDER_PERCH : hornet ? HORNET_VBARS.perchX : 0.262; // the lever perch's and throttle housing's place along the bar
  const perchY = ownBarAt ? ownBarAt(perchX).y + 0.002 : hornet ? barAt(perchX).y + 0.002 : rb300 ? 0.046 : 0.066; // they sit on the bar, which is lower out along a V
  const leverK = hornet && !ownBarAt ? HORNET_VBARS.leverScale : 1;

  // Bar with a slight sweep back towards the rider, in a clamp on a riser. The RB300's rise straight from a low middle at about 20 degrees,
  // through the lever perch and the grip's fixed point (so the grips stay where they were), as the real one's do.
  if (yellow) {
    add(hornetBar(), cfg.bars, bars);
    tube([0, -0.115, 0.018], [0, -0.056, -0.022], 0.0165, MAT.steel, bars);
  } else if (adder) {
    add(adderBar(), cfg.bars, bars);
  } else if (vBars) {
    const half = rb300 ? [[0.433, 0.1084, -0.055], [0.318, 0.0655, -0.042], [0.262, 0.0446, -0.03], [0.05, -0.0345, -0.012]] : hornetBarHalf();
    pipe([...half, ...half.slice().reverse().map(([x, y, z]) => [-x, y, z])], 0.011, cfg.bars, bars, { bend: 0.02, steps: 4 });
    tube([0, -0.12, 0.0], [0, rb300 ? -0.0345 : HORNET_VBARS.centreY, -0.01], 0.02, MAT.steel, bars);
  } else if (dashStyle === 'farm300') {
    // The Farm 300's: up out of its grey cover on each side of a low clamp, then level out to the levers and the grips.
    const half = [[0.43, 0.072, -0.07], [0.262, 0.066, -0.018], [0.150, 0.061, -0.012], [0.058, -0.010, -0.018]];
    pipe([...half, ...half.slice().reverse().map(([x, y, z]) => [-x, y, z])], 0.011, cfg.bars, bars, { bend: 0.035, steps: 4 });
    rbox(0.115, 0.028, 0.04, 0.006, MAT.engineDark, 0, -0.012, -0.018, bars, null, 1);
    // The front brake's reservoir, square with a lid, on the right lever's perch.
    rbox(0.056, 0.046, 0.040, 0.004, MAT.plastic, -0.236, 0.096, 0.006, bars, null, 1);
    rbox(0.061, 0.006, 0.045, 0.002, MAT.plastic, -0.236, 0.121, 0.006, bars, null, 1);
  } else {
    pipe([[0.43, 0.072, -0.07], [0.2, 0.06, -0.012], [-0.2, 0.06, -0.012], [-0.43, 0.072, -0.07]], 0.011, cfg.bars, bars, { bend: 0.07, steps: 5 });
    tube([0, 0, 0], [0, 0.05, -0.01], 0.02, MAT.steel, bars);
    rbox(0.09, 0.03, 0.045, 0.01, MAT.engineDark, 0, 0.06, -0.012, bars);
  }
  for (const s of [-1, 1]) {
    const grip = add(gripGeometry(0.115, 0.016), MAT.rubber, bars, s > 0 ? 'gripLeft' : 'gripRight');
    const a = new THREE.Vector3(s * 0.318, 0.0675, -0.042);
    const b = vBars ? new THREE.Vector3(s * 0.433, 0.1075, -0.055) : new THREE.Vector3(s * 0.433, 0.0725, -0.07);
    grip.position.copy(a);
    grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    if (kit) {
      buildBrakeLever(bars, s, MAT); // the Farm 300's: a tapered lever with a ball end, and a latch on the left one for the parking brake
      continue;
    }
    // Brake lever on a perch, curving out ahead of the grip.
    if (!(hornet && s < 0)) rbox(0.03, 0.026, 0.03, 0.008, MAT.engineDark, s * perchX, perchY, -0.018, bars); // (the V-bar quads' right perch is the thumb throttle's housing)
    const leverMat = adder ? MAT.frame : MAT.alloy; // the Adder's are black, with a ball on the end
    const lever = [[0, 0.004, 0.006], [s * 0.028 * leverK, 0.01, 0.012], [s * 0.138 * leverK, 0.01, -0.016], [s * 0.156 * leverK, 0.006, -0.028]];
    if (s > 0) {
      // The left lever is also the parking brake: squeezed in and held by a red catch on the perch (poseParkBrake).
      const pivot = new THREE.Group();
      pivot.name = 'parkBrakeLever';
      pivot.position.set(perchX, perchY, -0.018);
      bars.add(pivot);
      pipe(lever, adder ? 0.0065 : 0.0055, leverMat, pivot, { bend: 0.02 });
      if (adder) add(new THREE.SphereGeometry(0.0105, 12, 8), leverMat, pivot).position.set(lever[3][0], lever[3][1], lever[3][2]);
      const catchBar = rbox(0.012, 0.008, 0.026, 0.003, new THREE.MeshStandardMaterial({ color: 0xc01818, roughness: 0.5 }), 0.03, 0.02, 0.0, bars, 'parkBrakeCatch');
      catchBar.position.set(perchX + 0.03, perchY + 0.022, -0.012);
      catchBar.visible = false;
    } else {
      const g = new THREE.Group();
      g.position.set(s * perchX, perchY, -0.018);
      bars.add(g);
      pipe(lever, adder ? 0.0065 : 0.0055, leverMat, g, { bend: 0.02 });
      if (adder) add(new THREE.SphereGeometry(0.0105, 12, 8), leverMat, g).position.set(lever[3][0], lever[3][1], lever[3][2]);
    }
  }

  // Dash pod in the middle, face tilted towards the rider.
  const dash = buildDash(dashStyle);
  const place = DASH_PLACE[dashStyle] ?? DASH_PLACE.farm300;
  dash.group.position.set(...place.pos);
  dash.group.rotation.x = place.tilt;
  dash.group.userData.keep = true;
  bars.add(dash.group);
  bars.userData.dash = dash;
  // Where an accessory pod stands: on top of the dash, or (set by the model, for the bare bars) on the crossbar pad or bar clamp.
  bars.userData.podMount = dash.mount ?? null;

  // The choke, by style (controls.ts): a thumb lever on the left bar that rotates about X, or a pull knob under the dash that slides
  // towards the rider. The plunger style lives on the carb under the tank (buildChokePlunger), not here.
  let choke: THREE.Object3D | null | undefined = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  if (chokeStyle === 'none') {
    choke = null; // fuel injected: there is no choke to fit
  } else if (chokeStyle === 'slide') {
    // The Farm 300's switch pod (farm300Controls.ts): lights, HI / LO, engine stop, start and the choke slider, on the left, face to the rider.
    // The RB300's (rb300Controls.ts) is the same slider on its own pod, sitting lower where the bar does at that distance out.
    const pod = rb300 ? buildRb300Pod(MAT) : buildLeftPod(MAT);
    pod.position.set(0.176, rb300 ? 0.0005 : 0.048, -0.05);
    pod.rotation.set(0.6, Math.PI, 0);
    bars.add(pod);
    choke = pod.getObjectByName('chokeLever');
  } else if (chokeStyle === 'knob') {
    rbox(0.034, 0.03, 0.04, 0.008, MAT.plastic, 0.13, 0.036, 0.045, bars, 'chokeHousing');
    choke.position.set(0.13, 0.036, -0.02);
    choke.userData.baseZ = choke.position.z;
    bars.add(choke);
    tube([0, 0, 0], [0, 0, 0.1], 0.005, MAT.chrome, choke);
    add(new THREE.SphereGeometry(0.019, 12, 8), CHOKE_KNOB, choke, 'chokeKnob').position.set(0, 0, -0.012);
    add(new THREE.CircleGeometry(0.0065, 10).rotateY(Math.PI), CHOKE_MARK, choke).position.set(0, 0, -0.0312); // the mark, on the end facing you
  } else if (podStyle === 'bruin' && chokeStyle === 'thumb') {
    // the Bruin's choke is the lever hanging from its pod, found below
  } else if (chokeStyle === 'thumb') {
    if (adder) {
      choke.position.set(...ADDER_CHOKE_AT); // on the pod's top, which addAdderControls makes
    } else {
      const chokeHousing = rbox(0.03, 0.026, 0.032, 0.008, MAT.plastic, 0.29, 0.07, -0.03, bars, 'chokeHousing');
      chokeHousing.rotation.y = 0.2;
      choke.position.set(0.29, 0.085, -0.03);
    }
    bars.add(choke);
    rbox(0.01, 0.055, 0.012, 0.004, MAT.chrome, 0, 0.026, 0, choke, 'chokeLeverArm', 1);
    rbox(0.018, 0.012, 0.016, 0.005, CHOKE_KNOB, 0, 0.055, 0, choke, 'chokeLeverKnob', 1);
    rbox(0.012, 0.0015, 0.0035, 0.0005, CHOKE_MARK, 0, 0.0612, 0, choke, undefined, 1);
  } else {
    bars.userData.chokeElsewhere = true; // buildQuadModel fits it under the tank and parents this empty group there
  }
  if (podStyle === 'bruin') {
    // The Bruin's pod (bruinControls.ts): lights, engine stop and start, face to the rider; its choke stays on the tank.
    const pod = buildBruinPod(MAT, { choke: chokeStyle !== 'none' });
    pod.position.set(0.176, 0.048, -0.05);
    pod.rotation.set(0.6, Math.PI, 0);
    bars.add(pod);
    if (chokeStyle === 'thumb') choke = pod.getObjectByName('chokeLever');
  }
  bars.userData.chokeGroup = choke;

  // The 2WD / 4WD rocker on a little housing inboard of the right grip (driveMode.js), and on the blue a red diff lock button beside it.
  if (driveSwitch && kit) {
    buildDriveSwitch(bars, MAT, rb300 ? [-0.19, 0.03, -0.03] : undefined);
    if (driveSwitch.lock) {
      // The blue's red diff lock button, in the gap between the drive switch and the thumb throttle.
      rbox(0.03, 0.02, 0.03, 0.006, MAT.plastic, -0.245, 0.064, -0.03, bars, 'diffLockHousing');
      const button = add(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 12), new THREE.MeshStandardMaterial({ color: 0xc8261e, roughness: 0.5 }), bars, 'diffLockButton');
      button.position.set(-0.245, 0.078, -0.03);
      button.userData.baseY = button.position.y;
      button.userData.keep = true;
    }
  } else if (driveSwitch) {
    rbox(0.04, 0.026, 0.044, 0.008, MAT.plastic, -0.19, 0.068, -0.03, bars, 'driveSwitchHousing');
    const rocker = new THREE.Group();
    rocker.name = 'driveSwitchRocker';
    rocker.position.set(-0.19, 0.084, -0.03);
    bars.add(rocker);
    rbox(0.028, 0.008, 0.032, 0.003, new THREE.MeshStandardMaterial({ color: 0x25272a, roughness: 0.6 }), 0, 0.002, 0, rocker, 'driveSwitchRockerCap', 1);
    if (driveSwitch.lock) {
      rbox(0.03, 0.02, 0.03, 0.006, MAT.plastic, -0.245, 0.064, -0.03, bars, 'diffLockHousing');
      const button = add(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 12), new THREE.MeshStandardMaterial({ color: 0xc8261e, roughness: 0.5 }), bars, 'diffLockButton');
      button.position.set(-0.245, 0.078, -0.03);
      button.userData.baseY = button.position.y;
      button.userData.keep = true;
    }
    rocker.userData.keep = true;
  }

  // Thumb throttle and its housing on the right.
  if (kit) buildThumbThrottle(bars, MAT);
  else if (yellow) buildThumbThrottle(bars, MAT, hornetBarAt(0.296).y - 0.064, -0.296);
  else if (adder) buildThumbThrottle(bars, MAT, adderBarAt(ADDER_THUMB).y - 0.064, -ADDER_THUMB);
  else if (hornet) buildThumbThrottle(bars, MAT, perchY - 0.066, -perchX); // it moves (poseThumbThrottle), on the rise
  else {
    const ty = hornet ? barAt(0.3).y : vBars ? 0.062 - 0.004 : 0.066; // on the bar, whose height out along a V is not the straight bar's
    rbox(0.04, 0.036, 0.042, 0.01, MAT.plastic, -0.3, ty, -0.032, bars);
    const thumb = rbox(0.012, 0.032, 0.022, 0.005, MAT.plastic, -0.32, ty - 0.006, -0.06, bars, 'thumbThrottle', 1);
    thumb.rotation.y = -0.3;
  }

  // Your hands are never drawn (#201, docs/decisions/ideas-turned-down.md): the group stays empty, as Quad still shows and hides it.
  const hands = new THREE.Group();
  hands.name = 'riderHands';
  hands.userData.keep = true;
  hands.visible = false;
  bars.add(hands);

  return bars;
}

function numberPlateTexture(text: string, { width = 128, height = 128, font = 'bold 96px sans-serif' } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  // A new canvas always gives a 2D context; the JavaScript threw on the next line without one, as this does, naming it.
  if (!ctx) throw new TypeError('quadModel: no 2D context for the number plate');
  ctx.fillStyle = '#f4f2ea';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#151515';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height * 0.55);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Lights ---------------------------------------------------------------------

/** Round headlamp facing +Z: bezel cup, reflector and a domed lens. */
function roundLamp(
  parent: THREE.Object3D, x: number, y: number, z: number, r: number, lensMat: THREE.Material, bezelMat: THREE.Material, name?: string | null, bare = false,
) {
  if (!bare) latheZ([[r * 0.7, -0.05], [r * 1.05, -0.035], [r * 1.2, -0.005], [r * 1.24, 0.004], [r * 1.12, 0.01], [r * 1.0, 0.006]], bezelMat, x, y, z, parent, 20);
  latheZ([[r * 0.95, 0.0], [r * 0.5, -0.022], [0.01, -0.03]], MAT.reflector, x, y, z, parent, 16);
  const R = r / Math.sin(0.55);
  const lens = new THREE.SphereGeometry(R, 20, 4, 0, Math.PI * 2, 0, 0.55);
  lens.translate(0, -R * Math.cos(0.55), 0);
  lens.rotateX(Math.PI / 2);
  const m = add(lens, lensMat, parent, name);
  m.position.set(x, y, z + 0.004);
  return m;
}

/** Rectangular headlamp facing +Z, in a rounded bezel. */
function squareLamp(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, lensMat: THREE.Material, name?: string) {
  rbox(w + 0.03, h + 0.03, 0.04, 0.014, MAT.plastic, x, y, z - 0.012, parent);
  rbox(w, h, 0.012, 0.008, MAT.reflector, x, y, z + 0.006, parent, undefined, 1);
  const lens = rbox(w, h, 0.012, 0.01, lensMat, x, y, z + 0.012, parent, name, 2);
  lens.scale.z = 0.8;
  return lens;
}

// Racks ----------------------------------------------------------------------

/**
 * Tubular rack: a rounded hoop with cross slats, on legs down to the body.
 * `raised` adds a second hoop above, joined by uprights.
 */
/**
 * On a front rack, where a girl can leave her wax jacket (#186, items/slungCoat.ts): an empty on the middle of its front rail's top, with the
 * rack's depth and how high the rail stands over the slats it lies on.
 */
function markFrontRack(root: THREE.Object3D, z0: number, z1: number, top: number, lip: number) {
  if (z0 <= 0) return;
  const mark = new THREE.Object3D();
  mark.name = 'frontRackTop';
  mark.position.set(0, top, Math.max(z0, z1));
  mark.userData = { depth: Math.abs(z1 - z0), lip };
  root.add(mark);
}

/** A rack's slats lost to rust (`skip`) and the one left hanging (`hang`), by index: the barn find's (rustyDamage.ts planDamage). */
interface RackDecay { skip?: readonly number[]; hang?: number | null }

function rack(
  root: THREE.Object3D, z0: number, z1: number, y: number, slats: number, legY: number, raised = 0, noLegs = false, mat: THREE.Material = MAT.frame,
  decay: RackDecay | null | undefined = null,
) {
  const W = 0.41;
  const dir = Math.sign(z1 - z0);
  markFrontRack(root, z0, z1, y + raised + 0.013, 0); // a raised hoop goes all round: a coat lies across its top
  const hoop = [[W, y, z0], [W, y, z1], [-W, y, z1], [-W, y, z0]];
  pipe(hoop, 0.013, mat, root, { bend: 0.06, closed: true, steps: 5 });
  for (let i = 1; i < slats; i++) {
    const z = z0 + ((z1 - z0) * i) / slats;
    if (decay?.skip?.includes(i)) continue; // rusted through and gone (the barn find's)
    if (decay?.hang === i) {
      // Rusted off at the middle: the left half still on its rail, the broken end hanging down.
      tube([-W, y, z], [-0.02, y, z], 0.0095, mat, root, 6);
      tube([-0.02, y, z], [0.07, y - 0.1, z + dir * 0.012], 0.0095, mat, root, 6);
      continue;
    }
    tube([-W, y, z], [W, y, z], 0.0095, mat, root, 6);
  }
  for (const x of [-0.16, 0.16]) tube([x, y - 0.004, z0], [x, y - 0.004, z1], 0.009, mat, root, 6);
  // Points on the side rails just clear of the corner bends.
  const ends = [z0 + dir * 0.07, z1 - dir * 0.07];
  if (raised) {
    pipe(hoop.map(([x, , z]) => [x, y + raised, z]), 0.011, mat, root, { bend: 0.06, closed: true, steps: 5 });
    for (const s of [-1, 1]) {
      for (const z of [...ends, (z0 + z1) / 2]) tube([s * W, y, z], [s * W, y + raised, z], 0.009, mat, root, 6);
    }
  }
  // Legs from the side rails down into the plastics.
  for (const s of noLegs ? [] : [-1, 1]) {
    for (const z of ends) tube([s * W, y, z], [s * 0.26, legY, z], 0.011, mat, root, 6);
  }
}

// Bodywork -------------------------------------------------------------------

type Path2 = readonly (readonly number[])[];

// Fender cross-sections: [t across the width, drop towards the wheel].
const SECTION: Record<string, Path2> = {
  // Rounded crown, a short skirt inboard and a rolled lip outboard.
  utility: [[0, 0.07], [0.02, 0.022], [0.07, 0.004], [0.3, -0.01], [0.6, -0.012], [0.82, -0.004], [0.92, 0.01], [0.97, 0.032], [1.0, 0.06], [0.985, 0.088]],
  // Flatter top with a squarer, deeper flare.
  utility2: [[0, 0.07], [0.02, 0.02], [0.06, 0.0], [0.5, -0.008], [0.86, -0.002], [0.93, 0.006], [0.965, 0.028], [0.975, 0.06], [0.962, 0.075]],
  // The Bruin's fenders are skins of measured nets (bruinDeck.ts); these are only here so it names a body style that exists.
  bruin: [[0, 0.07], [0.5, -0.008], [0.96, 0.03]],
  ursa: [[0, 0.07], [0.5, -0.008], [0.96, 0.03]], // (the same: made with the decks)
  // The RB300's fenders are made with the decks too (rb300Body.ts).
  rb300: [[0, 0.07], [0.5, -0.008], [0.96, 0.03]],
  // The Hornet's plastics are made whole (hornetPlastics.ts); this names a body style that exists.
  hornet: [[0, 0.05], [0.5, -0.012], [1, 0.1]],
  // The Adder's plastics are made whole (adderPlastics.ts); this names a body style that exists.
  racer: [[0, 0.04], [0.5, 0], [1, 0.045]],
  // The kids' quad's fenders are made by hornetFenders with juniorBody.ts's numbers; this names a body style that exists.
  junior: [[0, 0.07], [0.5, -0.015], [1, 0.075]],
  // Thin, crowned race fenders with a small lip.
  sport: [[0, 0.05], [0.03, 0.012], [0.1, 0.0], [0.45, -0.014], [0.8, -0.006], [0.93, 0.01], [0.98, 0.03], [0.97, 0.05]],
  // Flat top with a square edge and a deep upright skirt outboard, like pressed steel.
  utility3: [[0, 0.06], [0.012, 0.012], [0.04, 0.0], [0.5, 0.0], [0.93, 0.0], [0.955, 0.006], [0.968, 0.03], [0.97, 0.1], [0.962, 0.108]],
  // Dead flat race plastic with a crisp turned-down edge.
  sport2: [[0, 0.035], [0.015, 0.006], [0.05, 0.0], [0.5, -0.002], [0.92, 0.0], [0.955, 0.012], [0.968, 0.042], [0.962, 0.05]],
};

// Side profiles round each wheel, [z, y] from the wheel centre, front to back.
const PROFILE: Record<string, { front: Path2; rear: Path2; width: readonly number[]; shell?: { taper: number; taperTo: number } }> = {
  utility: {
    front: [[0.43, 0.12], [0.4, 0.24], [0.31, 0.34], [0.16, 0.405], [-0.02, 0.418], [-0.18, 0.39], [-0.3, 0.31], [-0.36, 0.18], [-0.37, 0.05]],
    rear: [[0.37, 0.05], [0.36, 0.2], [0.29, 0.32], [0.15, 0.405], [-0.04, 0.42], [-0.2, 0.395], [-0.32, 0.32], [-0.39, 0.2], [-0.41, 0.1]],
    width: [0.25, 0.655],
  },
  utility2: {
    front: [[0.44, 0.1], [0.42, 0.24], [0.36, 0.33], [0.22, 0.4], [0.0, 0.412], [-0.2, 0.405], [-0.32, 0.36], [-0.37, 0.22], [-0.38, 0.05]],
    rear: [[0.38, 0.05], [0.37, 0.22], [0.32, 0.35], [0.18, 0.41], [-0.05, 0.42], [-0.24, 0.41], [-0.36, 0.34], [-0.41, 0.22], [-0.42, 0.1]],
    width: [0.25, 0.67],
  },
  bruin: { front: [[0.44, 0.1], [0.0, 0.412], [-0.38, 0.05]], rear: [[0.38, 0.05], [-0.05, 0.42], [-0.42, 0.1]], width: [0.25, 0.67] },
  ursa: { front: [[0.44, 0.1], [0.0, 0.412], [-0.38, 0.05]], rear: [[0.38, 0.05], [-0.05, 0.42], [-0.42, 0.1]], width: [0.25, 0.67] },
  rb300: { front: [[0.44, 0.1], [0.0, 0.412], [-0.38, 0.05]], rear: [[0.38, 0.05], [-0.05, 0.42], [-0.42, 0.1]], width: [0.25, 0.67] },
  hornet: { front: [[0.27, 0.26], [0.0, 0.43], [-0.27, 0.28]], rear: [[0.24, 0.3], [0.0, 0.44], [-0.31, 0.35]], width: [0.22, 0.54] },
  junior: { front: JUNIOR_FENDERS.front.profile, rear: JUNIOR_FENDERS.rear.profile, width: JUNIOR_FENDERS.front.width },
  racer: { front: [[0.05, 0.38], [-0.27, 0.36], [-0.39, 0.21]], rear: [[0.30, 0.24], [0.06, 0.55], [-0.03, 0.55]], width: [0.16, 0.48] }, // read off the Adder's own nets (adderDeck.ts)
  sport: {
    front: [[0.42, 0.33], [0.35, 0.35], [0.2, 0.38], [0.03, 0.39], [-0.13, 0.37], [-0.25, 0.3], [-0.32, 0.18], [-0.34, 0.08]],
    rear: [[0.32, 0.16], [0.24, 0.3], [0.1, 0.375], [-0.08, 0.385], [-0.26, 0.36], [-0.4, 0.33], [-0.5, 0.34]],
    width: [0.2, 0.64],
  },
  // Square-shouldered and flat on top.
  utility3: {
    front: [[0.44, 0.08], [0.435, 0.22], [0.42, 0.31], [0.36, 0.37], [0.22, 0.395], [0.0, 0.4], [-0.18, 0.395], [-0.3, 0.36], [-0.35, 0.27], [-0.365, 0.15], [-0.37, 0.05]],
    rear: [[0.37, 0.05], [0.365, 0.18], [0.35, 0.3], [0.28, 0.375], [0.12, 0.4], [-0.08, 0.405], [-0.28, 0.4], [-0.38, 0.36], [-0.41, 0.25], [-0.42, 0.1]],
    width: [0.25, 0.66],
    shell: { taper: 0.08, taperTo: 0.85 }, // square ends
  },
  // Long, low and straight: a pointed front blade and a rear that runs on past the tyre.
  sport2: {
    front: [[0.54, 0.29], [0.44, 0.33], [0.26, 0.36], [0.08, 0.372], [-0.08, 0.368], [-0.2, 0.34], [-0.28, 0.27], [-0.33, 0.17], [-0.345, 0.08]],
    rear: [[0.33, 0.12], [0.27, 0.26], [0.15, 0.345], [0.0, 0.37], [-0.2, 0.37], [-0.38, 0.355], [-0.5, 0.34], [-0.55, 0.33]],
    width: [0.2, 0.645],
  },
};

/** Body styles the builder knows: every quad spec must name one of these. */
export const BODY_STYLES = Object.keys(PROFILE).filter((k) => k in SECTION);

/** The Farm 300's filler cap, and the Bruin's: black, with finger grips round its edge. */
function tankCapGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [lathe([[0.034, -0.012], [0.041, -0.004], [0.041, 0.010], [0.036, 0.016], [0.018, 0.017], [0.001, 0.015]], 20)];
  for (let i = 0; i < 10; i++) parts.push(new THREE.CylinderGeometry(0.0065, 0.0065, 0.018, 6).translate(Math.cos((i / 5) * Math.PI) * 0.041, 0.004, Math.sin((i / 5) * Math.PI) * 0.041));
  parts.push(new THREE.BoxGeometry(0.044, 0.008, 0.010).translate(0, 0.019, 0));
  return mergeGeometries(parts.map((g) => (g.deleteAttribute('uv'), g)));
}

function fenders(root: THREE.Object3D, style: string, paint: THREE.Material) {
  if (style === 'utility') return addFarm300Plastics(root, MAT, paint);
  if (style === 'bruin') return addBruinPlastics(root, MAT, paint);
  if (style === 'ursa') return deckFenders(root, paint, URSA_DECK); // black flares along painted decks
  if (style === 'rb300') return addRb300Plastics(root, MAT, paint);
  if (style === 'hornet') return addHornetPlastics(root, MAT, paint);
  if (style === 'racer') return addAdderPlastics(root, MAT, paint);
  if (style === 'junior') return hornetFenders(root, paint, JUNIOR_FENDERS, JUNIOR_SECTION);
  const P = PROFILE[style];
  for (const w of WHEELS) {
    const s = Math.sign(w.x);
    const outer = P.width[1] + (style.startsWith('sport') && !w.front ? 0.03 : 0);
    const geo = shellGeometry(w.front ? P.front : P.rear, SECTION[style], s * P.width[0], s * outer, { samples: 36, ...P.shell });
    const f = add(geo, paint, root, `fender_${w.name.slice(-2)}`);
    f.position.set(0, REST_WHEEL_Y, w.z);
  }
}


/** A sport quad's fenders' numbers: each end's side profile and its width either side. */
interface FenderSet { front: { profile: Path2; width: readonly number[] }; rear: { profile: Path2; width: readonly number[] } }

/** The kids' quad's: small caps over the front tyres and broad wings over the rear ones, all inside the tyres' outer edges (juniorBody.ts has their numbers). */
function hornetFenders(root: THREE.Object3D, paint: THREE.Material, FENDERS: FenderSet, SECTION_: Path2) {
  for (const w of WHEELS) {
    const s = Math.sign(w.x);
    const F = w.front ? FENDERS.front : FENDERS.rear;
    const geo = shellGeometry(F.profile, SECTION_, s * F.width[0], s * F.width[1], { samples: 36 });
    const f = add(geo, paint, root, `fender_${w.name.slice(-2)}`);
    f.position.set(0, REST_WHEEL_Y, w.z);
  }
}

/** Points up an arch of radius r about (cz, cy), z from za to zb, as [z, y]. */
function archPoints(cz: number, cy: number, r: number, za: number, zb: number, n: number) {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const z = za + ((zb - za) * i) / n;
    out.push([z, cy + Math.sqrt(Math.max(0, r * r - (z - cz) * (z - cz)))]);
  }
  return out;
}

/** A flat shape in (z, y) extruded `t` thick across x and centred on x = 0; place it at x = s * outer. */
function sideSlab(points: readonly (readonly number[])[], t: number, bevel = 0.004) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -t / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

/**
 * The rolled decks and flares (quadDeck.ts), the wheel arches' inner walls and the raised lip round each arch: the Ursa's,
 * which has its own deck numbers.
 */
function deckFenders(root: THREE.Object3D, paint: THREE.Material, D: Deck, flareColour: THREE.Material | null = null) {
  const F = { archR: D.archR, front: { top: D.front.top, from: D.front.z0, to: D.front.zf }, rear: { top: D.rear.top, from: D.rear.z0, to: D.rear.zf }, outer: D.half };
  const flareMat = flareColour ?? MAT.plastic.clone();
  flareMat.side = THREE.DoubleSide;
  add(deckGeometry('front', D), paint, root, 'frontPanel');
  add(deckGeometry('rear', D), paint, root, 'rearPanel');
  for (const w of WHEELS) {
    const s = Math.sign(w.x);
    const which = w.front ? 'front' : 'rear';
    const W = F[which];
    const tag = w.name.slice(-2);
    if (D.paintedSkirt) {
      // The Ursa's: a black strip along the top of the edge, the wall below it painted (the black is the arch's trim, below).
      add(flareGeometry(which, w.z, s, D, 'strip'), flareMat, root, `flare_${tag}`);
      add(flareGeometry(which, w.z, s, D, 'skirt'), paint, root, `skirt_${tag}`);
    } else {
      add(flareGeometry(which, w.z, s, D), flareMat, root, `flare_${tag}`);
    }
    add(bulkheadGeometry(which, s, D), D.blackWalls ? flareMat : paint, root, `bulkhead_${tag}`);
    // The wing's inner wall, red, just inboard of the tyre: the wheel arch is a closed tunnel from the deck down to the arch, so nothing
    // under the deck shows from the middle of the quad (the real one's inner wings are body-coloured).
    const d = Math.sign(W.to - W.from);
    const wall = add(sideSlab([...archPoints(w.z, 0.3, F.archR + 0.01, W.from + d * 0.05, W.to - d * 0.1, 16), [W.to - d * 0.1, W.top - 0.06], [W.from + d * 0.05, W.top - 0.06]], 0.014, 0.003), D.blackWalls ? flareMat : paint, root, `innerWing_${tag}`); // (the Ursa's inner wings are black plastic, as the real one's)
    wall.position.set(s * 0.335, 0, 0);
    // A raised lip round the arch, 12 mm proud of the skirt, clipped to it.
    const inner = archPoints(w.z, 0.3, F.archR, W.from + d * 0.12, W.to - d * 0.02, 14);
    const strip: number[][] = [];
    const edge: number[][] = [];
    for (const [z, y] of inner) {
      const a = Math.atan2(y - 0.3, z - w.z);
      strip.push([z, y]);
      edge.push([w.z + (F.archR + 0.04) * Math.cos(a), Math.min(0.3 + (F.archR + 0.04) * Math.sin(a), W.top - 0.07)]);
    }
    const trim = add(sideSlab([...strip, ...edge.reverse()], 0.012, 0.002), MAT.plastic, root, `archTrim_${tag}`);
    trim.position.set(s * (F.outer + 0.016), 0, 0); // its inner face 5 mm inside the skirt's outer one: not a hair off it, which z-fights
  }
}

/**
 * Where a passenger holds on with nobody in front: pillionGripLeft and
 * pillionGripRight, on the rails or either end of a grab strap.
 */
function pillionGrips(root: THREE.Object3D, x: number, y: number, z: number, strap: boolean) {
  for (const s of [-1, 1]) {
    const grip = new THREE.Object3D();
    grip.name = s > 0 ? 'pillionGripLeft' : 'pillionGripRight';
    grip.position.set(s * x, y, z);
    grip.userData.strap = strap;
    root.add(grip);
  }
}

/** Footboards with a raised outer lip, grip ribs and a heel guard. */
function footwells(root: THREE.Object3D) {
  for (const s of [-1, 1]) {
    rbox(0.27, 0.024, 0.6, 0.008, MAT.plastic, s * 0.445, 0.325, -0.01, root, s > 0 ? 'footwellLeft' : 'footwellRight');
    rbox(0.024, 0.085, 0.6, 0.01, MAT.plastic, s * 0.574, 0.36, -0.01, root);
    for (let i = 0; i < 7; i++) rbox(0.2, 0.01, 0.016, 0.004, MAT.plastic, s * 0.44, 0.34, -0.25 + i * 0.075, root, undefined, 1);
    rbox(0.24, 0.1, 0.024, 0.01, MAT.plastic, s * 0.45, 0.38, -0.3, root);
  }
}

/** Sport nerf bars: tube loops either side with a footpeg inboard. */
function nerfBars(root: THREE.Object3D, loops = true) {
  for (const s of [-1, 1]) {
    if (loops) pipe(mx(s, [[0.2, 0.33, 0.44], [0.5, 0.36, 0.36], [0.56, 0.37, 0.12], [0.56, 0.37, -0.22], [0.5, 0.36, -0.38], [0.2, 0.33, -0.44]]), 0.016, MAT.frame, root, { bend: 0.09, steps: 5 });
    if (loops) {
      pipe(mx(s, [[0.21, 0.33, 0.26], [0.42, 0.345, 0.22], [0.5, 0.36, 0.08]]), 0.011, MAT.frame, root, { bend: 0.06 });
      pipe(mx(s, [[0.21, 0.33, -0.28], [0.42, 0.345, -0.24], [0.5, 0.36, -0.12]]), 0.011, MAT.frame, root, { bend: 0.06 });
    }
    // Toothed peg.
    const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.016, 0.016, 0.11, 10).rotateZ(Math.PI / 2)];
    for (let k = 0; k < 4; k++) parts.push(new THREE.BoxGeometry(0.006, 0.012, 0.04).translate(-0.04 + k * 0.027, 0.016, 0));
    const peg = add(mergeGeometries(parts), MAT.steel, root, s > 0 ? 'pegLeft' : 'pegRight');
    peg.position.set(s * 0.29, 0.33, -0.06);
  }
}

/** Race nerf bars: wide loops out past the tyres with heel nets at the back, and pegs. */
function raceNerfBars(root: THREE.Object3D, dx = 0) {
  // dx: how much nearer the middle its wheels stand than the shared track's (the Adder's, #235), so the loops stay as far past the tyres
  for (const s of [-1, 1]) {
    pipe(mx(s, [[0.2, 0.33, 0.3], [0.5 + dx, 0.35, 0.25], [0.62 + dx, 0.37, 0.14], [0.62 + dx, 0.37, -0.16], [0.5 + dx, 0.35, -0.26], [0.2, 0.33, -0.3]]), 0.017, MAT.frame, root, { bend: 0.08, steps: 5 });
    tube([s * 0.2, 0.33, 0.06], [s * (0.6 + dx), 0.37, 0.06], 0.011, MAT.frame, root);
    // Heel net between the loop and the frame behind the peg.
    for (const x of [0.3, 0.4, 0.5 + dx]) tube([s * x, 0.345, 0.04], [s * x, 0.355, -0.27], 0.005, MAT.frame, root, 4);
    for (const z of [-0.06, -0.14, -0.22]) tube([s * 0.21, 0.335, z], [s * (0.6 + dx), 0.365, z], 0.005, MAT.frame, root, 4);
    const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.016, 0.016, 0.11, 10).rotateZ(Math.PI / 2)];
    for (let k = 0; k < 4; k++) parts.push(new THREE.BoxGeometry(0.006, 0.012, 0.04).translate(-0.04 + k * 0.027, 0.016, 0));
    const peg = add(mergeGeometries(parts), MAT.steel, root, s > 0 ? 'pegLeft' : 'pegRight');
    peg.position.set(s * 0.29, 0.34, 0.0);
  }
}

/**
 * Flat steel rack: a square-tube frame round a mesh deck, with a raised stop
 * along the far end and legs down to the body.
 */
function flatRack(root: THREE.Object3D, z0: number, z1: number, y: number, legY: number) {
  const W = 0.42;
  const len = Math.abs(z1 - z0);
  const zc = (z0 + z1) / 2;
  const dir = Math.sign(z1 - z0);
  markFrontRack(root, z0, z1, y + 0.07 + 0.012, 0.07); // its front lip, a hoop 7 cm up
  for (const s of [-1, 1]) box(0.026, 0.026, len + 0.026, MAT.frame, s * W, y, zc, root);
  for (const z of [z0, z1]) box(2 * W, 0.026, 0.026, MAT.frame, 0, y, z, root);
  const nx = 14;
  for (let i = 1; i < nx; i++) box(0.008, 0.006, len, MAT.frame, -W + (2 * W * i) / nx, y + 0.004, zc, root);
  const nz = Math.round(len / 0.06);
  for (let i = 1; i < nz; i++) box(2 * W, 0.006, 0.008, MAT.frame, 0, y + 0.002, z0 + ((z1 - z0) * i) / nz, root);
  pipe([[W, y, z1 - dir * 0.08], [W, y + 0.07, z1], [-W, y + 0.07, z1], [-W, y, z1 - dir * 0.08]], 0.012, MAT.frame, root, { bend: 0.03 });
  for (const s of [-1, 1]) {
    for (const z of [z0 + dir * 0.05, z1 - dir * 0.08]) tube([s * W, y - 0.01, z], [s * 0.26, legY, z], 0.012, MAT.frame, root, 6);
  }
}

/**
 * Front winch (the shared piece in detail/winches.ts): the drum wound with rope between flanges, the gearbox and its lever, the motor with its terminals,
 * the solenoid, the rope out through the fairlead to a hook stop and a hook. The hook and the fairlead keep their fixed points.
 */
function winch(root: THREE.Object3D, x: number, y: number, z: number, fairleadZ: number) {
  const unit = buildWinchUnit({ mats: { steel: MAT.steel, dark: MAT.frame, plate: MAT.frame, rubber: MAT.plastic, brass: MAT.chrome } });
  unit.position.set(x, y, z);
  root.add(unit);
  const lead: [number, number, number] = [x, y - 0.01, fairleadZ + 0.03]; // where the rope comes out, for the working winch (src/items/winch.ts)
  addWinchHook(root, [x, y - 0.02 + 0.0, z + 0.04], [x, y - 0.01, fairleadZ + 0.03], { steel: MAT.steel }, 'winchHook'); // the rope from the drum's front, down and out to the hook
  const hook = root.getObjectByName('winchHook');
  // addWinchHook has just named it; the JavaScript threw on the next line without it, as this does.
  if (!hook) throw new TypeError('quadModel: the winch has no winchHook');
  hook.position.set(x, y - 0.035, fairleadZ + 0.03);
  const o = new THREE.Object3D();
  o.name = 'winchFairlead';
  o.position.set(...lead);
  root.add(o);
}

/**
 * Older farm quad bodywork: a boxy flat-topped hood with an upright grilled face and no lamps
 * (the headlight's on the bars), black steel bumpers with a winch, one square tail light and mudflaps.
 */
function farmBody(root: THREE.Object3D, paint: THREE.Material) {
  add(
    loftGeometry([
      { z: 0.3, w: 0.42, y0: 0.62, y1: 0.75 },
      { z: 0.42, w: 0.56, y0: 0.6, y1: 0.765 },
      { z: 0.96, w: 0.58, y0: 0.56, y1: 0.775 },
      { z: 1.045, w: 0.58, y0: 0.54, y1: 0.772 },
      { z: 1.065, w: 0.54, y0: 0.56, y1: 0.752 },
    ], { exponent: 9 }),
    paint,
    root,
    'frontPanel',
  );
  add(
    loftGeometry([
      { z: -0.3, w: 0.42, y0: 0.6, y1: 0.77 },
      { z: -0.46, w: 0.56, y0: 0.6, y1: 0.785 },
      { z: -1.02, w: 0.58, y0: 0.6, y1: 0.785 },
      { z: -1.065, w: 0.54, y0: 0.62, y1: 0.765 },
    ], { exponent: 9 }),
    paint,
    root,
    'rearPanel',
  );
  // Slatted black grille on the face of the hood.
  rbox(0.4, 0.13, 0.02, 0.012, MAT.plastic, 0, 0.655, 1.06, root);
  for (let k = 0; k < 5; k++) box(0.35, 0.009, 0.006, MAT.hole, 0, 0.61 + k * 0.023, 1.071, root);
  rbox(0.11, 0.05, 0.016, 0.01, MAT.tail, 0, 0.71, -1.065, root, undefined, 1);

  // Black steel front bumper: uprights off the frame, a heavy lower bar and a top bar across the grille.
  for (const s of [-1, 1]) {
    pipe(mx(s, [[0.16, 0.34, 0.88], [0.27, 0.39, 1.15], [0.27, 0.56, 1.14], [0.22, 0.57, 1.06]]), 0.021, MAT.frame, root, { bend: 0.05 });
  }
  rbox(0.62, 0.06, 0.04, 0.012, MAT.frame, 0, 0.41, 1.16, root);
  tube([-0.27, 0.56, 1.14], [0.27, 0.56, 1.14], 0.018, MAT.frame, root);
  winch(root, 0, 0.47, 1.07, 1.16);
  // Rear bumper round the hitch.
  pipe([[0.2, 0.5, -0.96], [0.27, 0.5, -1.12], [-0.27, 0.5, -1.12], [-0.2, 0.5, -0.96]], 0.02, MAT.frame, root, { bend: 0.07 });
  mudflaps(root, -1.04, 0.42, 0.18);
}

/**
 * Race quad bodywork: a low, sharp nose with a big front number plate over one square lamp,
 * a radiator behind, black side plates, a long tail, and a wide hoop bumper.
 */
function raceBody(root: THREE.Object3D, paint: THREE.Material, lensMat: THREE.Material) {
  add(
    loftGeometry([
      { z: 0.3, w: 0.26, y0: 0.7, y1: 0.79 },
      { z: 0.5, w: 0.36, y0: 0.64, y1: 0.775 },
      { z: 0.86, w: 0.38, y0: 0.58, y1: 0.735 },
      { z: 1.02, w: 0.32, y0: 0.56, y1: 0.69 },
      { z: 1.07, w: 0.22, y0: 0.58, y1: 0.65 },
    ], { exponent: 8 }),
    paint,
    root,
    'nose',
  );
  add(
    loftGeometry([
      { z: -0.28, w: 0.24, y0: 0.7, y1: 0.78 },
      { z: -0.5, w: 0.34, y0: 0.69, y1: 0.795 },
      { z: -0.98, w: 0.3, y0: 0.71, y1: 0.815 },
      { z: -1.14, w: 0.22, y0: 0.73, y1: 0.8 },
      { z: -1.18, w: 0.12, y0: 0.75, y1: 0.79 },
    ], { exponent: 8 }),
    MAT.plastic,
    root,
    'tail',
  );
  // Big front plate, leaning back over the lamp.
  const plateTex = numberPlateTexture('22', { width: 256, height: 160, font: 'bold 128px sans-serif' });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.21), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.6 }));
  plate.rotation.x = -0.8;
  plate.position.set(0, 0.69, 1.04).addScaledVector(new THREE.Vector3(0, Math.sin(0.8), Math.cos(0.8)), 0.011);
  root.add(plate);
  const backing = rbox(0.37, 0.24, 0.02, 0.03, MAT.plastic, 0, 0.69, 1.04, root);
  backing.rotation.x = -0.8;
  // Black lower cowl with one square lamp, the radiator behind it.
  rbox(0.32, 0.09, 0.12, 0.03, MAT.plastic, 0, 0.55, 1.0, root);
  squareLamp(root, 0, 0.552, 1.06, 0.12, 0.045, lensMat);
  rbox(0.32, 0.17, 0.05, 0.012, MAT.plastic, 0, 0.6, 0.84, root);
  for (let k = 0; k < 6; k++) box(0.28, 0.006, 0.006, MAT.hole, 0, 0.54 + k * 0.024, 0.867, root);
  // Black side plates under the seat with the number on.
  const sideTex = numberPlateTexture('22', { width: 256, height: 128, font: 'bold 100px sans-serif' });
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.6 });
  for (const s of [-1, 1]) {
    const side = rbox(0.03, 0.17, 0.42, 0.014, MAT.plastic, s * 0.165, 0.71, -0.4, root);
    side.rotation.z = s * 0.1;
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.12), sideMat);
    num.position.set(s * 0.183, 0.712, -0.4);
    num.rotation.set(0, s * (Math.PI / 2), s * 0.1, 'ZYX');
    root.add(num);
  }
  // Black shrouds either side of the tank, sweeping down and out towards the front fenders.
  for (const s of [-1, 1]) {
    add(
      loftGeometry([
        { z: 0.24, w: 0.016, y0: 0.78, y1: 0.87, x: s * 0.16 },
        { z: 0.34, w: 0.018, y0: 0.7, y1: 0.86, x: s * 0.185 },
        { z: 0.52, w: 0.018, y0: 0.66, y1: 0.8, x: s * 0.215 },
        { z: 0.64, w: 0.016, y0: 0.68, y1: 0.72, x: s * 0.22 },
      ], { exponent: 8, segments: 16 }),
      MAT.plastic,
      root,
    );
  }
  // Wide hoop bumper at the front, a grab loop and a tail light at the back.
  pipe([[0.17, 0.36, 0.9], [0.36, 0.42, 1.12], [0.32, 0.46, 1.21], [-0.32, 0.46, 1.21], [-0.36, 0.42, 1.12], [-0.17, 0.36, 0.9]], 0.018, MAT.frame, root, { bend: 0.08, steps: 5 });
  for (const s of [-1, 1]) tube([s * 0.12, 0.46, 1.205], [s * 0.1, 0.38, 0.95], 0.013, MAT.frame, root);
  pipe([[0.15, 0.76, -0.95], [0.18, 0.79, -1.15], [-0.18, 0.79, -1.15], [-0.15, 0.76, -0.95]], 0.015, MAT.frame, root, { bend: 0.07 });
  rbox(0.1, 0.03, 0.015, 0.008, MAT.tail, 0, 0.775, -1.183, root, undefined, 1);
}

/** Black rubber mudflaps hanging behind the rear wheels. */
function mudflaps(root: THREE.Object3D, z: number, top: number, bottom: number) {
  for (const s of [-1, 1]) {
    const flap = rbox(0.2, top - bottom, 0.01, 0.004, MAT.rubber, s * 0.49, (top + bottom) / 2, z, root, undefined, 1);
    flap.rotation.x = -0.08;
  }
}

// Engine and exhaust ---------------------------------------------------------

/**
 * The plug cap on an air-cooled head, and where the plug under it sits (#220): `plugSeat` is an empty marker on the head at the cap's foot,
 * its +y out of the head along the plug, so a job done by hand (workshop/handJob.ts) can put a plug and the plug spanner there.
 */
function plugCap(cyl: THREE.Object3D, up = 0, face = 0.245) {
  const a: [number, number, number] = [0.04, 0.26 + up, 0.04];
  const b = [0.06, 0.31 + up, 0.07];
  tube(a, b, 0.009, MAT.rubber, cyl, 6).name = 'plugCap';
  const along = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const seat = new THREE.Object3D();
  seat.name = 'plugSeat';
  seat.position.set(...a).addScaledVector(along, -(a[1] - face) / along.y); // down the plug's line to the head's top face (y 0.245, 0.27 water-cooled)
  seat.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
  cyl.add(seat);
}

/**
 * An empty marker named for a part a job by hand works on (#222), where it really is on the model: the job specs (workshop/handJob.ts
 * PARTS) find it by name, and you point at it. Nothing is drawn: the part is modelled with the job that turns it.
 */
function partMark(parent: THREE.Object3D, name: string, x: number, y: number, z: number) {
  const mark = new THREE.Object3D();
  mark.name = name;
  mark.position.set(x, y, z);
  parent.add(mark);
  return mark;
}

function buildEngine(root: THREE.Object3D, sport: boolean, liquid = false, junior = false, farm300 = false, bruin = false, rb300 = false) {
  const engine = new THREE.Group();
  engine.name = 'engine';
  root.add(engine);
  const crankcase = sport
    ? [
        { z: 0.19, w: 0.16, y0: 0.37, y1: 0.52 },
        { z: 0.16, w: 0.25, y0: 0.33, y1: 0.56 },
        { z: -0.12, w: 0.26, y0: 0.32, y1: 0.55 },
        { z: -0.16, w: 0.16, y0: 0.36, y1: 0.5 },
      ]
    : [
        { z: 0.23, w: 0.2, y0: 0.36, y1: 0.52 },
        { z: 0.2, w: 0.28, y0: 0.32, y1: 0.56 },
        { z: -0.12, w: 0.3, y0: 0.31, y1: 0.56 },
        { z: -0.18, w: 0.26, y0: 0.33, y1: 0.52 },
        { z: -0.2, w: 0.18, y0: 0.36, y1: 0.48 },
      ];
  if (farm300 || rb300) for (const st of crankcase) st.w -= farm300 ? 0.09 : 0.05; // inside its own cast cases (farm300Body.ts, rb300Body.ts), and dark
  add(loftGeometry(crankcase, { exponent: 3 }), farm300 || rb300 ? MAT.engineDark : MAT.engine, engine, 'crankcase');
  partMark(engine, 'drainPlug', 0, sport ? 0.325 : 0.315, 0.02); // the drain plug, in the crankcase's underside
  // The engine out and in by hand (#1465): the sump the jack goes under, the engine mounts' bolts, low on the crankcase's side.
  partMark(engine, 'sump', 0, sport ? 0.335 : 0.325, 0.12); // clear of the drain plug's, so each is pointed at alone
  partMark(engine, 'engineMounts', sport ? 0.13 : 0.15, 0.4, -0.06);
  // Side covers: clutch and flywheel on the two-stroke, the CVT case and pull starter on the four-strokes.
  if (sport) {
    for (const s of [-1, 1]) {
      const cover = add(lathe([[0.105, 0.0], [0.1, 0.015], [0.08, 0.03], [0.001, 0.03]], 20), MAT.engine, engine);
      cover.rotation.z = -s * (Math.PI / 2);
      cover.position.set(s * 0.12, 0.44, s > 0 ? -0.02 : 0.05);
    }
  } else if (!farm300 && !bruin && !rb300) {
    add(
      loftGeometry([
        { z: 0.27, w: 0.06, y0: 0.4, y1: 0.5, x: 0.19 },
        { z: 0.22, w: 0.09, y0: 0.33, y1: 0.57, x: 0.19 },
        { z: 0.1, w: 0.09, y0: 0.32, y1: 0.58, x: 0.19 },
        { z: -0.08, w: 0.09, y0: 0.35, y1: 0.54, x: 0.19 },
        { z: -0.18, w: 0.08, y0: 0.39, y1: 0.5, x: 0.19 },
        { z: -0.21, w: 0.05, y0: 0.42, y1: 0.47, x: 0.19 },
      ], { exponent: 2.6 }),
      MAT.engineDark,
      engine,
    );
    const pull = add(lathe([[0.08, 0.0], [0.075, 0.02], [0.06, 0.035], [0.001, 0.035]], 18), MAT.engineDark, engine);
    pull.rotation.z = Math.PI / 2;
    pull.position.set(-0.15, 0.45, 0.1);
  }
  // The drive by hand (#1466): the belt cover on the left over the CVT case (the flywheel side's cover on a two-stroke) with the belt
  // under it, and the clutch cover on the right with its plates under it. Each quad's spec uses those it has.
  partMark(engine, 'beltCover', sport ? 0.15 : 0.235, sport ? 0.44 : 0.45, sport ? -0.02 : 0.05);
  partMark(engine, 'driveBelt', sport ? 0.12 : 0.2, sport ? 0.44 : 0.45, sport ? -0.02 : 0.05);
  partMark(engine, 'clutchCover', sport ? -0.15 : -0.16, sport ? 0.44 : 0.42, sport ? 0.05 : -0.08); // clear of the crank nut behind the pull starter
  partMark(engine, 'clutchPlates', sport ? -0.12 : -0.135, sport ? 0.44 : 0.42, sport ? 0.05 : -0.08);

  // Air-cooled cylinder, tilted forward on the four-strokes.
  const tilt = sport ? 0.12 : 0.35;
  const cyl = new THREE.Group();
  cyl.position.set(0, 0.56, sport ? 0.1 : 0.12);
  cyl.rotation.x = tilt;
  engine.add(cyl);
  rbox(0.16, 0.24, 0.16, 0.03, farm300 ? MAT.engineDark : MAT.engine, 0, 0.1, 0, cyl, 'cylinder');
  partMark(cyl, 'engineTop', 0, farm300 || bruin || rb300 ? 0.25 : 0.28, 0); // where the hoist hooks on to take the engine out (#1465)
  partMark(cyl, 'piston', 0, 0.03, 0.085); // the jobs inside the engine by hand (#1464): the piston, low in the barrel's front
  if (!sport) partMark(engine, 'crankNut', -0.16, 0.45, 0.1); // a four-stroke's crank nut, on the right behind the pull starter, turned to set its valves
  if (liquid) {
    // Water-cooled: a smooth barrel with a few shallow ribs, a squat head and the top hose.
    for (let i = 0; i < 3; i++) rbox(0.19, 0.012, 0.19, 0.005, MAT.engine, 0, 0.04 + i * 0.05, 0, cyl, undefined, 1);
    rbox(0.21, 0.07, 0.2, 0.03, MAT.engine, 0, 0.235, 0, cyl);
    rbox(0.07, 0.03, 0.05, 0.012, MAT.engineDark, 0, 0.26, 0.09, cyl);
    pipe([[0, 0.26, 0.11], [0, 0.27, 0.22], [0.0, 0.16, 0.5]], 0.016, MAT.rubber, cyl, { bend: 0.08 });
    plugCap(cyl, 0.01, 0.27); // on the squat head's top (#222)
    partMark(cyl, 'headNuts', 0.07, 0.27, 0.07); // the head nuts on the squat head's corners (#1464)
    // Named for the coolant job by hand (#1461): the thermostat's housing where the top hose leaves the head, the hose's clip at the radiator
    // in the shroud's nose, and the radiator's cap on its top.
    partMark(cyl, 'thermostatHousing', 0, 0.26, 0.09);
    partMark(cyl, 'hoseClip', 0, 0.16, 0.5);
    partMark(cyl, 'radiatorCap', 0, 0.2, 0.55);
    const carb = tube([0, 0.1, -0.08], [0, 0.12, -0.17], 0.026, MAT.engine, cyl, 10); // named, with its float bowl, for the carb jobs by hand (#1460)
    carb.name = 'carb';
    partMark(carb, 'floatBowl', 0, 0.084, -0.125);
    pipe([[0, 0.12, -0.17], [0, 0.16, -0.26], [0, 0.17, -0.4]], 0.03, MAT.rubber, cyl, { bend: 0.06 });
    rbox(0.2, 0.14, 0.22, 0.03, MAT.plastic, 0, 0.66, -0.36, engine);
    return engine;
  }
  if (farm300) addFarm300Engine(engine, cyl, MAT);
  const fins = farm300 ? 0 : sport ? 9 : 6;
  // The kids' quad's barrel is slimmer, so the engine shows round it and the tap and carb have room beside it.
  for (let i = 0; i < fins; i++) {
    const fw = junior ? 0.22 - Math.abs(i - 4) * 0.004 : sport ? 0.29 - Math.abs(i - 4) * 0.006 : 0.25;
    rbox(fw, 0.009, junior ? 0.2 : sport ? 0.27 : 0.23, 0.004, MAT.engine, 0, 0.02 + i * (sport ? 0.024 : 0.03), 0, cyl, undefined, 1);
  }
  rbox(junior ? 0.16 : 0.2, 0.06, junior ? 0.16 : sport ? 0.2 : 0.19, 0.025, sport ? MAT.engine : MAT.engineDark, 0, sport ? 0.24 : 0.215, 0, cyl, 'cylinderHead'); // named: a job by hand shows it with the plug in it (#220)
  if (!sport) partMark(cyl, 'tappetCovers', 0, 0.195, 0.1); // the four-stroke's round valve caps, on the head's front; a two-stroke has none
  if (!sport) partMark(cyl, 'valveAdjusters', 0.05, 0.245, -0.03); // the adjusters on the rockers under them (#1464)
  partMark(cyl, 'headNuts', 0.06, sport ? 0.27 : 0.245, 0.06); // the head nuts on the head's corners, for the top end and the big-bore kit (#1464)
  if (!sport) partMark(engine, 'dipstickLoop', 0.1, 0.56, -0.1); // the oil filler's cap with its dipstick, on top of the crankcase behind the barrel, on the left (#1461)
  if (junior) {
    plugCap(cyl);
    return engine; // its carb, intake and airbox are in the open, made by addHornetEngine
  }
  plugCap(cyl);
  // Carb and intake boot running back to the airbox under the seat. The carb is named, with its float bowl's screws under it, for the
  // carb jobs by hand (#1460).
  const carb = tube([0, 0.1, -0.08], [0, 0.12, -0.17], 0.026, MAT.engine, cyl, 10);
  carb.name = 'carb';
  partMark(carb, 'floatBowl', 0, 0.084, -0.125);
  pipe(farm300 ? [[0, 0.12, -0.17], [0, 0.06, -0.25], [0, -0.02, -0.33]] : [[0, 0.12, -0.17], [0, 0.16, -0.26], [0, 0.17, -0.4]], 0.03, MAT.rubber, cyl, { bend: 0.06 }); // (the red's stays under its lower air box)
  rbox(0.2, 0.14, 0.22, 0.03, MAT.plastic, 0, 0.66, -0.36, engine);
  return engine;
}

/** Swept tube along a smooth curve with radius varying through the control points. */
function swept(points: readonly (readonly number[])[], radii: readonly number[], mat: THREE.Material, parent: THREE.Object3D, samples = 40) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
  const n = radii.length - 1;
  const r = (t: number) => {
    const f = t * n;
    const i = Math.min(n - 1, Math.floor(f));
    const k = f - i;
    const e = k * k * (3 - 2 * k);
    return radii[i] + (radii[i + 1] - radii[i]) * e;
  };
  return add(sweepGeometry(curve.getPoints(samples), r, { radial: 14 }), mat, parent);
}

/**
 * The exhaust jobs by hand (#1463): the can named `silencer`, so it glows when a job is on it, and a marker for the exhaust joint at its
 * front end (`front` along the can's own z), where the pipe slides into it under its clamp.
 */
function exhaustMarks(can: THREE.Object3D, front: number) {
  can.name = 'silencer';
  partMark(can, 'exhaustJoint', 0, 0, front);
  return can;
}

function buildExhaust(engine: THREE.Object3D, sport: boolean, race = false, hornet = false, racer = false, junior = false, bright = false, farm300 = false, bruin = false) {
  const exhaustTip = new THREE.Object3D();
  exhaustTip.name = 'exhaustTip';
  engine.add(exhaustTip);
  if (farm300) {
    addFarm300Exhaust(engine, MAT);
  } else if (bruin) {
    exhaustTip.position.copy(addBruinExhaust(engine, MAT));
  } else if (junior) {
    // The kids' quad's: a small pipe round the right of the engine to a small can under the rear fender, two-sided with a dark baffle.
    const E = JUNIOR_EXHAUST;
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x8e939b, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide });
    swept(E.path, [0.016, 0.022, 0.03, 0.03, 0.022], pipeMat, engine, 40);
    const canMat = MAT.alloy.clone();
    canMat.side = THREE.DoubleSide;
    const h = E.can.length / 2;
    const can = latheZ([[0.02, -h], [0.036, -h + 0.015], [0.04, -h + 0.04], [0.036, h - 0.012], [0.03, h], [0.016, h + 0.004]], canMat, E.can.x, E.can.y, E.can.z, engine, 14);
    can.rotation.x = E.can.tilt;
    exhaustMarks(can, h);
    const baffle = add(new THREE.CircleGeometry(0.022, 12), MAT.hole, engine);
    baffle.name = 'silencerBaffle'; // named, so it is kept apart and comes off with the can (#1615)
    baffle.position.set(E.can.x, E.can.y + Math.sin(E.can.tilt) * h * 0.7, E.can.z - h * 0.7);
    baffle.rotation.set(E.can.tilt, Math.PI, 0);
    exhaustTip.position.set(E.tip[0], E.tip[1] + 0.003, E.tip[2] - 0.005);
  } else if (racer) {
    exhaustTip.position.copy(addAdderExhaust(engine, MAT));
  } else if (race) {
    // A big race chamber: out of the front of the barrel, round to the right and back
    // as a fat heat-browned belly under the seat, then up into a long black can.
    const browned = new THREE.MeshStandardMaterial({ color: 0x6e5a4a, roughness: 0.4, metalness: 0.85 });
    swept(
      [
        [-0.02, 0.66, 0.22],
        [-0.1, 0.6, 0.42],
        [-0.25, 0.54, 0.36],
        [-0.33, 0.56, 0.1],
        [-0.34, 0.6, -0.16],
        [-0.3, 0.68, -0.4],
        [-0.25, 0.74, -0.52],
      ],
      [0.026, 0.036, 0.07, 0.1, 0.088, 0.036, 0.026],
      browned,
      engine,
      60,
    );
    const can = latheZ([[0.028, -0.2], [0.05, -0.17], [0.054, -0.1], [0.052, 0.17], [0.044, 0.2], [0.022, 0.205]], MAT.frame, -0.24, 0.79, -0.7, engine, 18);
    can.rotation.x = 0.28;
    exhaustMarks(can, 0.2);
    for (const z of [-0.14, 0.14]) latheZ([[0.057, -0.01], [0.057, 0.01]], MAT.alloy, 0, 0, z, can, 18).name = 'silencerBand';
    const tip = latheZ([[0.022, -0.02], [0.022, 0.03], [0.016, 0.03]], MAT.alloy, -0.24, 0.85, -0.9, engine, 12);
    tip.name = 'silencerTip';
    tip.rotation.x = 0.28;
    exhaustTip.position.set(-0.24, 0.86, -0.93);
  } else if (hornet) {
    exhaustTip.position.copy(addHornetExhaust(engine, MAT));
  } else if (sport) {
    // Two-stroke expansion chamber: swelling belly down the right, tapering up to a high silencer.
    const blued = new THREE.MeshStandardMaterial({ color: 0x9aa0ab, roughness: 0.28, metalness: 0.9 });
    swept(
      [
        [-0.03, 0.66, 0.2],
        [-0.12, 0.55, 0.4],
        [-0.27, 0.46, 0.32],
        [-0.34, 0.47, 0.04],
        [-0.33, 0.53, -0.28],
        [-0.28, 0.66, -0.5],
        [-0.265, 0.71, -0.58],
      ],
      [0.024, 0.03, 0.05, 0.068, 0.05, 0.026, 0.024],
      blued,
      engine,
      56,
    );
    // Silencer can with a chrome end cap.
    const can = latheZ([[0.03, -0.17], [0.046, -0.15], [0.05, -0.1], [0.046, 0.15], [0.038, 0.17], [0.02, 0.175]], MAT.alloy, -0.26, 0.74, -0.73, engine, 16);
    can.rotation.x = 0.33;
    exhaustMarks(can, 0.17);
    const tip = latheZ([[0.022, -0.02], [0.022, 0.02], [0.016, 0.02]], MAT.chrome, -0.26, 0.795, -0.89, engine, 12);
    tip.name = 'silencerTip';
    tip.rotation.x = 0.33;
    exhaustTip.position.set(-0.26, 0.81, -0.9);
  } else if (bright) {
    // The Ursa's: the header and pipe run hidden inside the black covers (a long pipe at the panels' x went through them and the frame), so
    // all that shows is a short pipe out of the frame behind the rear arch and a bright silver can, clear of the rails and the cross beam.
    pipe([[-0.27, 0.52, -0.42], [-0.27, 0.52, -0.66]], 0.024, MAT.exhaust, engine, { bend: 0.05, steps: 3 });
    const canMat = MAT.alloy.clone();
    canMat.side = THREE.DoubleSide;
    exhaustMarks(latheZ([[0.03, -0.14], [0.05, -0.12], [0.056, -0.09], [0.056, 0.1], [0.05, 0.13], [0.03, 0.15], [0.018, 0.15]], canMat, -0.27, 0.52, -0.8, engine, 18), 0.15);
    const baffle = add(new THREE.CircleGeometry(0.03, 14), MAT.hole, engine);
    baffle.name = 'silencerBaffle';
    baffle.position.set(-0.27, 0.52, -0.9505);
    baffle.rotation.y = Math.PI;
    const tipMat = MAT.chrome.clone();
    tipMat.side = THREE.DoubleSide;
    latheZ([[0.02, -0.02], [0.02, 0.02], [0.014, 0.02]], tipMat, -0.27, 0.52, -0.96, engine, 12).name = 'silencerTip';
    exhaustTip.position.set(-0.27, 0.52, -0.99);
  } else {
    pipe([[-0.03, 0.67, 0.25], [-0.1, 0.6, 0.42], [-0.24, 0.48, 0.36], [-0.27, 0.46, 0.0], [-0.27, 0.5, -0.5]], 0.025, MAT.exhaust, engine, { bend: 0.1, steps: 6 });
    // Silencer with a heat shield and a chrome tip.
    // Both sides of every surface drawn, so looking into the can or under the shield shows the inside, and a dark baffle in the can.
    const canMat = MAT.exhaust.clone();
    canMat.side = THREE.DoubleSide;
    const shieldMat = MAT.engineDark.clone();
    shieldMat.side = THREE.DoubleSide;
    exhaustMarks(latheZ([[0.035, -0.22], [0.058, -0.2], [0.064, -0.16], [0.064, 0.16], [0.058, 0.2], [0.035, 0.22], [0.02, 0.22]], canMat, -0.27, 0.53, -0.74, engine, 18), 0.22);
    const baffle = add(new THREE.CircleGeometry(0.03, 14), MAT.hole, engine);
    baffle.name = 'silencerBaffle';
    baffle.position.set(-0.27, 0.53, -0.8);
    baffle.rotation.y = Math.PI; // faces the way the can opens
    const shield = add(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 16, 1, true, -0.4, 2.2), shieldMat, engine);
    shield.name = 'silencerShield';
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-0.27, 0.53, -0.72);
    const tipMat = MAT.chrome.clone();
    tipMat.side = THREE.DoubleSide;
    latheZ([[0.02, -0.03], [0.02, 0.03], [0.014, 0.03]], tipMat, -0.27, 0.53, -0.98, engine, 12).name = 'silencerTip';
    exhaustTip.position.set(-0.27, 0.53, -1.01);
  }
}

// Frame ----------------------------------------------------------------------

function buildFrame(root: THREE.Object3D, sport: boolean, barsY = 1.0, tail = -0.98, farm300 = false, rb300 = false) {
  const rail = farm300 ? 0.722 : 0.74;
  const upper = farm300 || rb300 ? [0.13, 0.14] : [0.15, 0.17]; // the upper rails, inside the red's and the green's narrower tanks and seats
  const nose = farm300 ? [0.11, 0.10, 0.13, 0.87] : rb300 ? [0.11, 0.115, 0.15, 0.80] : [0.14, 0.19, 0.2, 0.92]; // the cradle's front: the red's draws in behind its skid plate, the RB300's to the foot of its guard
  for (const s of [-1, 1]) {
    // Lower cradle rail, up to the steering head at the front and the rear sub-frame at the back.
    pipe(mx(s, [[nose[0], 0.62, 0.7], [nose[1], 0.36, nose[3]], [nose[2], 0.3, 0.6], ...(farm300 ? [[0.2, 0.3, 0.3]] : []), [0.2, 0.3, -0.72], [0.19, 0.66, tail]]), 0.02, MAT.frame, root, { bend: 0.12, steps: 6 });
    // Upper rail under the tank and seat.
    pipe(mx(s, [[0.05, 0.78, 0.52], [upper[0], rail, 0.22], [upper[1], rail, tail]]), 0.017, MAT.frame, root, { bend: 0.1 });
    tube([s * upper[1], rail, -0.25], [s * 0.2, 0.3, -0.2], 0.016, MAT.frame, root);
  }
  for (const [x, z] of [[nose[1] + 0.01, nose[3] - 0.02], [nose[2], 0.58], [0.2, -0.7]]) tube([-x, 0.31, z], [x, 0.31, z], 0.016, MAT.frame, root);
  // The upper rails' cross-tube at their ends: under the rear deck, not out at -0.9 where the Bruin's and RB300's rolled decks (tail -0.84) leave it poking through their faces.
  const crossZ = Math.max(-0.9, tail);
  tube([-upper[1], rail, crossZ], [upper[1], rail, crossZ], 0.016, MAT.frame, root);
  if (tail > -0.95) tube([-0.19, 0.66, tail], [0.19, 0.66, tail], 0.016, MAT.frame, root); // the lower rails end on a cross-tube too, not in the air
  // Skid plate under the engine.
  rbox(0.4, 0.012, 0.86, 0.006, sport ? MAT.alloy : MAT.engineDark, 0, 0.285, 0.12, root, undefined, 1);
  // Steering column.
  tube([0, 0.55, 0.62], [0, barsY, 0.46], 0.022, MAT.steel, root, 10);
}

/** A rack's own black, powder-coated and not bare steel: the wear layer fades it and grimes it, where bare steel would rust in every weld. */
function rackBlack(): THREE.MeshStandardMaterial {
  const mat = MAT.frame.clone();
  mat.metalness = 0.2;
  mat.roughness = 0.55;
  return mat;
}

// Model ----------------------------------------------------------------------

/** What buildQuadModel builds: a quad spec's look (vehicle/quadSpecs), all of it optional. */
export interface QuadModelOpts {
  /** Paint colour for the plastics. */
  bodyColor?: THREE.ColorRepresentation;
  /** One of DASH_STYLES (dash.ts). */
  dashStyle?: string;
  /**
   * Body style, one of BODY_STYLES:
   *   'utility'  Kestrel-style farm quad: racks front and back, open sides with a peg each, two square headlamps in the nose, raised pillion;
   *   'utility2' Tamura-style farm quad: brush guard, square headlights, deeper railed racks, a grey seat, independent rear;
   *   'sport'    two-stroke sport quad: number plate, no racks, nerf bars, expansion chamber, chain drive, a slim pillion pad;
   *   'utility3' older Ridgeback-style farm quad: headlight in a nacelle on the bars, flat-topped fenders, flat mesh
   *              racks, steel bumpers and a winch, mudflaps, a tan seat, square-shouldered tyres;
   *   'sport2'   Viper-style two-stroke race quad: lower and longer, big front plate, angular plastics, water-cooled,
   *              wide nerf bars, a big chamber on the right, white rims, one long race seat with a slim pillion pad.
   */
  style?: string;
  /** No racks, pillion seat or anchors for her: a one-person quad (the kids' quad). */
  solo?: boolean;
  plateNumber?: string;
  /** One of the choke styles (controls.ts). */
  chokeStyle?: string;
  /** Where the fuel tap is and what it looks like (TAP_PLACE), or 'none' for fuel injection. */
  tapStyle?: string;
  /** The red's and blue's drive switch, `lock` for the diff lock's third position. */
  driveSwitch?: { lock?: boolean } | null;
  /** The barn find's racks with slats rusted through (rustyDamage.ts planDamage). */
  decay?: { rack?: { front?: RackDecay | null; rear?: RackDecay | null } | null } | null;
  /** A quad's own track and tyres (its spec's `wheels`, #235), or null for the shared layout. */
  wheels?: Partial<typeof SHARED_WHEELS> | null;
}

// Where each fuel tap sits (x is mirrored for the right-hand ones) and what its handle looks like, by tapStyle (controls.ts). All of them
// turn about X, the handle pointing forward for ON, down for RES and back for OFF.
const TAP_PLACE: Record<string, { pos: readonly number[]; handle: string; colour: string | number }> = {
  left: { pos: [0.146, 0.640, 0.112], handle: 'lever', colour: 'chrome' }, // under the Farm 300's tank cover, over the barrel (#2331)
  right: { pos: [-0.224, 0.795, 0.225], handle: 'lever', colour: 'black' },
  rearLeft: { pos: [0.17, 0.79, 0.17], handle: 'knob', colour: 0xb03020 }, // on the side of the tank towards the rider, in plain view
  lowLeft: { pos: [0.185, 0.74, 0.2], handle: 'tee', colour: 'chrome' },
  lowRight: { pos: [-0.185, 0.74, 0.2], handle: 'knob', colour: 0x2a6fb0 },
  carbLeft: { pos: HORNET_TAP.pos, handle: 'knob', colour: 0x26282a }, // the kids' quad's, and the Hornet's at its own place (HORNET_TAP_AT), on a plate under the tank: a black knob, a hose back to the carb
};

/**
 * The little glass sediment bowl under the fuel tap: water settles in it (fuelWater.ts), brown and cloudy, and the quad scales `sedimentWater`
 * with how full it is. It hangs under the tap body at (x, y, z).
 */
export function buildSedimentBowl(root: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const bowl = new THREE.Group();
  bowl.name = 'sedimentBowl';
  bowl.userData.keep = true;
  bowl.position.set(x, y - 0.034, z);
  root.add(bowl);
  add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.002, 12), MAT.chrome, bowl).position.y = 0.019; // the collar it screws into
  add(new THREE.CylinderGeometry(0.0125, 0.0125, 0.034, 12), new THREE.MeshStandardMaterial({ color: 0xcfe0e6, roughness: 0.1, transparent: true, opacity: 0.35 }), bowl);
  const water = add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x6f6a52, roughness: 0.3, transparent: true, opacity: 0.85 }), bowl, 'sedimentWater');
  water.userData.bottom = -0.016;
  water.userData.full = 0.03;
  water.position.y = water.userData.bottom;
  water.scale.y = 0.001;
  water.visible = false;
  return bowl;
}

function buildFuelTap(root: THREE.Object3D, tapStyle: string, at: readonly number[] | null = null) {
  if (tapStyle === 'none') return; // fuel injected: no tap to fit
  const place = TAP_PLACE[tapStyle] ?? TAP_PLACE.left;
  const [x, y, z] = at ?? place.pos;
  const side = Math.sign(x);
  rbox(0.06, 0.03, 0.035, 0.008, MAT.plastic, x, y, z, root, 'fuelTapBody', 1);
  buildSedimentBowl(root, x, y, z);
  const tap = new THREE.Group();
  tap.name = 'fuelTap';
  tap.userData.keep = true;
  tap.position.set(x + side * 0.033, y, z);
  root.add(tap);
  const mat = place.colour === 'chrome' ? MAT.chrome : place.colour === 'black' ? MAT.plastic : new THREE.MeshStandardMaterial({ color: place.colour, roughness: 0.5 });
  if (place.handle === 'knob') {
    // A round knob with a pointer, so you can see which way it is turned.
    add(new THREE.CylinderGeometry(0.017, 0.017, 0.01, 14).rotateZ(Math.PI / 2), mat, tap);
    add(new RoundedBoxGeometry(0.012, 0.007, 0.032, 1, 0.002), mat, tap).position.z = 0.02;
  } else if (place.handle === 'tee') {
    add(new RoundedBoxGeometry(0.008, 0.012, 0.045, 1, 0.003), mat, tap).position.z = 0.02;
    add(new RoundedBoxGeometry(0.03, 0.008, 0.008, 1, 0.002), mat, tap).position.z = 0.043;
  } else {
    add(new RoundedBoxGeometry(0.008, 0.012, 0.045, 1, 0.003), mat, tap).position.z = 0.02;
  }
}

// The Hornet's choke, and the kids' quad's: the plunger comes out of the carb's left side at `p` (the housing is made with the carb) and pulls outwards, towards +x, with a
// black knob carrying the choke's symbol. It hangs from a group turned a quarter so the plunger's own pull (down its y, quad.ts) goes out.
function buildCarbPlunger(root: THREE.Object3D, choke: THREE.Object3D, p: { x: number; y: number; z: number }) {
  const mount = new THREE.Group();
  mount.userData.keep = true;
  mount.position.set(p.x + 0.012, p.y, p.z);
  mount.rotation.z = Math.PI / 2; // its +y is now towards the carb, so pulling down is pulling out
  root.add(mount);
  choke.position.set(0, 0, 0);
  choke.userData.baseY = 0;
  mount.add(choke);
  // It pulls out well clear of its barrel so you can see it is on: a long bright shaft that stays inside the housing when pushed in.
  choke.userData.travel = 0.09;
  tube([0, 0, 0], [0, 0.09, 0], 0.005, MAT.chrome, choke);
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.018, 14), CHOKE_KNOB, choke, 'chokeKnob').position.set(0, -0.008, 0);
  const symbol = chokeSymbol(CHOKE_MARK);
  symbol.rotation.x = Math.PI / 2; // the ring faces out of the knob's end (-y)
  symbol.position.set(0, -0.0172, 0);
  choke.add(symbol);
}

// The carb choke plunger, on a bracket out to the left of the tank where you can see it looking down: a bright knob on a shaft you pull
// down out of a housing on the carb.
function buildChokePlunger(root: THREE.Object3D, choke: THREE.Object3D) {
  const x = 0.235;
  tube([0.18, 0.66, 0.2], [x, 0.66, 0.2], 0.008, MAT.frame, root);
  rbox(0.036, 0.04, 0.036, 0.008, MAT.engineDark, x, 0.675, 0.2, root, 'chokeHousing', 1);
  choke.position.set(x, 0.65, 0.2);
  choke.userData.baseY = choke.position.y;
  root.add(choke);
  tube([0, 0, 0], [0, 0.04, 0], 0.006, MAT.chrome, choke);
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.016, 14), CHOKE_KNOB, choke, 'chokeKnob').position.set(0, -0.008, 0);
  add(new THREE.CircleGeometry(0.008, 10).rotateX(Math.PI / 2), CHOKE_MARK, choke).position.set(0, -0.0162, 0); // the mark, on the face you pull by
}

export function buildQuadModel({
  bodyColor = 0xa8271f, dashStyle = 'farm300', style = 'utility', solo = false, plateNumber = '7', chokeStyle = 'thumb', tapStyle = 'left', driveSwitch = null, decay = null, wheels = null,
}: QuadModelOpts = {}): THREE.Group {
  // wheels: a quad's own track and tyres (its spec's `wheels`, #235), or null for the shared layout (quadPhysics.js WHEELS)
  const layoutWheels = wheels ? quadLayout(wheels).wheels : WHEELS;
  const racer = style === 'racer'; // the orange (#2335): the Adder's own plastics, blue frame and engine and bars, measured off photos (adderDeck.ts, adderChassis.ts)
  const junior = style === 'junior'; // the kids' quad (TODO 93): the Viper Asp 50's bulky plastics, thick seat and open engine, built full size and scaled
  const race = style === 'sport2' || racer;
  const farm = style === 'utility3';
  const farm300 = style === 'utility'; // the red (#2331): its own plastics, racks, tail, pegs and engine cases, measured off photos (farm300Deck.ts, farm300Body.ts)
  const rb300 = style === 'rb300'; // the green (TODO 90): the RB300's decks, grey nose cage, round speedo and V bars
  const ursa = style === 'ursa'; // the loan quad (TODO 96): the Ursa 450's, the Bruin's machinery with its own deck numbers, black flares, wheels and bumper
  const bruin = style === 'bruin'; // the blue (#2332): its own plastics, racks, nose, tail and engine cases, measured off photos (bruinDeck.ts, bruinBody.ts)
  const gz = bruin || ursa; // the two Tamura utility quads, with the same controls
  const hornet = style === 'hornet'; // the yellow (#2334): its own plastics, frame, engine and bars
  const sport = style === 'sport' || style === 'hornet' || junior || race; // two-stroke chassis
  const cfg = STYLE[style] ?? STYLE.utility;
  const quad = new THREE.Group();
  quad.name = 'quad';
  const paint = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.3, metalness: 0.0, side: THREE.DoubleSide });
  const rb300Grey = rb300 ? cageMaterial() : null;
  const silver = hornet ? cfg.rim : null;
  const blue = racer ? adderFrameBlue() : null;
  /** One of those three, where its own quad uses it (made just above for that quad, so never null there). */
  const made = (m: THREE.Material | null, what: string): THREE.Material => {
    if (!m) throw new TypeError(`quadModel: no ${what} for the ${style}`);
    return m;
  };
  const lensMat = new THREE.MeshStandardMaterial({ color: farm300 ? 0xa9b2b6 : bruin ? 0xdde4e8 : ursa ? 0x93a6b0 : rb300 ? 0xb4b08c : hornet || racer ? 0xd2dade : 0x2c302c, roughness: 0.08, metalness: bruin || hornet || racer ? 0.8 : 0.2, emissive: 0x000000 }); // the Bruin's, the Hornet's and the Adder's are a clear lens over a bright reflector
  const seatMat =
    farm300
      ? new THREE.MeshStandardMaterial({ color: 0x747a81, roughness: 0.62 }) // the red's is grey
      : style === 'utility2' || ursa
      ? new THREE.MeshStandardMaterial({ color: 0x3b3e42, roughness: 0.55 })
      : farm
        ? new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.62 })
        : racer
          ? adderSeatBlue()
          : junior
            ? juniorSeatMaterial()
            : MAT.seat.clone(); // its own, so frost on one quad's seat is not on them all
  quad.userData.lensMaterial = lensMat;
  quad.userData.seatMaterial = seatMat;
  const rig = { links: [], shocks: [] };
  quad.userData.suspension = rig;

  const body = new THREE.Group();
  body.name = 'body';
  quad.add(body);
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  root.userData.kitFit = { ...(farm300 ? FARM300_KIT : bruin ? BRUIN_KIT : rb300 ? RB300_KIT : hornet ? HORNET_KIT : racer ? ADDER_KIT : {}), lPlate: L_PLATE_AT[style] }; // where what is fitted to it goes (kitFit.ts)
  body.add(root);

  if (hornet) addHornetFrame(root, MAT);
  else if (racer) addAdderFrame(root, MAT);
  else buildFrame(root, sport, barsY(style), style === 'utility' || gz || rb300 ? -0.84 : junior ? -0.93 : -0.98, farm300, rb300); // the Farm 300's rails end under its rear deck and the Bruin's inside its own, not out behind the tail lamp
  const engine = hornet ? buildHornetEngine(root, MAT) : racer ? buildAdderEngine(root, MAT, adderFrameBlue()) : buildEngine(root, sport, race, junior, farm300, bruin, rb300);
  if (rb300) addRb300Engine(engine, MAT);
  if (bruin) {
    addBruinEngine(engine, MAT);
    // The Bruin is water-cooled under its air-cooled-looking barrel: named for the coolant job by hand (#1461), the thermostat's housing on
    // the head's front, the top hose's clip at the radiator behind the nose, and the radiator's cap under the front rack.
    partMark(engine, 'thermostatHousing', 0, 0.77, 0.24);
    partMark(root, 'hoseClip', 0, 0.66, 0.74);
    partMark(root, 'radiatorCap', 0, 0.74, 0.8);
  }
  buildExhaust(engine, sport, race, hornet, racer, junior, ursa, farm300 || rb300, bruin); // (the RB300's runs where the red's does, to a can beside its toolbox)

  // Suspension: wishbones at the front, a swingarm or more wishbones at the back.
  for (let i = 0; i < layoutWheels.length; i++) {
    const w = layoutWheels[i];
    if (w.front || cfg.rear === 'arms') buildArms(root, w, i, cfg, rig, hornet, racer);
  }
  if (cfg.rear === 'swingarm') buildSwingarm(root, cfg, sport, rig, farm300, hornet, racer);
  // Differentials for the shaft-driven axles.
  if (cfg.fwd) rbox(0.16, 0.15, 0.16, 0.04, farm300 ? MAT.engineDark : MAT.engine, 0, REST_WHEEL_Y, WHEELS[0].z, root);
  if (cfg.rear === 'arms') rbox(0.16, 0.15, 0.16, 0.04, MAT.engine, 0, REST_WHEEL_Y, WHEELS[2].z, root);

  fenders(root, style, paint);

  // Body panels, nose and lights.
  if (junior) {
    // The bulky front body, the tail, the plates under the fenders and the mud flaps (juniorBody.js); the bars and the engine bay are the yellow's.
    addJuniorBody(root, MAT, paint);
    addHornetEngine(root, MAT);
  } else if (racer) {
    // Its plastics are made with the mudguards (adderPlastics.ts): these are the radiator, the open engine bay, the bumper, and what is at the tail.
    addAdderBay(root, MAT);
    addAdderEnds(root, MAT);
  } else if (race) {
    raceBody(root, paint, lensMat);
  } else if (farm) {
    farmBody(root, paint);
  } else if (hornet) {
    // Its plastics are made with the mudguards (hornetPlastics.ts): these are the open engine bay, the bumper, and what is at the tail.
    addHornetBay(root, MAT);
    addHornetEnds(root, MAT, cfg.spring ?? MAT.alloy);
  } else if (sport) {
    // Narrow nose cowl carrying the number plate, lamps in a black pod below.
    add(
      loftGeometry([
        { z: 0.3, w: 0.28, y0: 0.7, y1: 0.8 },
        { z: 0.5, w: 0.4, y0: 0.64, y1: 0.785 },
        { z: 0.78, w: 0.42, y0: 0.6, y1: 0.745 },
        { z: 0.9, w: 0.38, y0: 0.58, y1: 0.72 },
        { z: 0.94, w: 0.32, y0: 0.6, y1: 0.69 },
        { z: 0.955, w: 0.22, y0: 0.62, y1: 0.67 },
      ], { exponent: 3.5 }),
      paint,
      root,
      'nose',
    );
    add(
      loftGeometry([
        { z: -0.28, w: 0.26, y0: 0.7, y1: 0.8 },
        { z: -0.5, w: 0.38, y0: 0.69, y1: 0.815 },
        { z: -0.88, w: 0.36, y0: 0.72, y1: 0.835 },
        { z: -0.98, w: 0.3, y0: 0.73, y1: 0.83 },
        { z: -1.02, w: 0.18, y0: 0.75, y1: 0.81 },
      ], { exponent: 3.5 }),
      paint,
      root,
      'tail',
    );
    // Side panels under the seat.
    for (const s of [-1, 1]) {
      const side = rbox(0.03, 0.15, 0.42, 0.014, paint, s * 0.16, 0.71, -0.2, root);
      side.rotation.z = s * 0.12;
    }
    const plate = new THREE.Mesh(new THREE.CircleGeometry(0.11, 28), new THREE.MeshStandardMaterial({ map: numberPlateTexture(plateNumber), roughness: 0.6 }));
    plate.scale.set(1.25, 1, 1);
    plate.position.set(0, 0.7, 0.985);
    plate.rotation.x = -0.25;
    root.add(plate);
    const backing = add(new THREE.CylinderGeometry(0.118, 0.118, 0.012, 28).rotateX(Math.PI / 2), MAT.plastic, root);
    backing.scale.set(1.25, 1, 1);
    backing.position.set(0, 0.699, 0.977);
    backing.rotation.x = -0.25;
    rbox(0.38, 0.09, 0.1, 0.035, MAT.plastic, 0, 0.545, 0.98, root);
    for (const s of [-1, 1]) roundLamp(root, s * 0.12, 0.548, 1.034, 0.032, lensMat, MAT.plastic);
    // Small front bumper and a rear grab bar.
    pipe([[0.18, 0.38, 0.9], [0.26, 0.42, 1.1], [-0.26, 0.42, 1.1], [-0.18, 0.38, 0.9]], 0.016, MAT.frame, root, { bend: 0.07 });
    pipe([[0.16, 0.74, -0.92], [0.2, 0.77, -1.07], [-0.2, 0.77, -1.07], [-0.16, 0.74, -0.92]], 0.015, MAT.frame, root, { bend: 0.07 });
    rbox(0.1, 0.035, 0.015, 0.008, MAT.tail, 0, 0.78, -1.025, root, undefined, 1);
  } else if (bruin) {
    addBruinNose(root, MAT, lensMat);
    addBruinBumper(root, MAT);
    addBruinTail(root, MAT);
    const collar = tube([0, 0.945, 0.478], [0, 0.985, 0.4625], 0.034, MAT.plastic, root, 14); // round the column, up out of its cover
    collar.name = 'columnShroud';
  } else if (ursa) {
    // The loan quad: the painted decks are made with the fenders; here are the round lamps in black pods at the face's corners, the grille
    // between them with the steel bumper below (ursaDetail.ts), the black dome round the steering column, and the tail lamp panel on the
    // rear deck's face. The face leans, so its lamps and grille stand further forward than its top.
    const FACE = URSA_FACE;
    for (const s of [-1, 1]) {
      // A black almond-shaped surround on the face, pointing out and down towards the fender's corner, and a bare round lens in it with
      // no bezel of its own, slim and sharp, with a pale daytime strip along the top of it.
      const ctrl = ursaLampOutline().map(([u, v]) => new THREE.Vector3(s * (FACE.lampX + u), FACE.lampY + v, 0));
      if (s < 0) ctrl.reverse();
      const lampZ = URSA_FACE.lampZ;
      const outline = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal').getPoints(48).slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y));
      const surround = add(new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.014, bevelEnabled: false }).translate(0, 0, lampZ - 0.006), MAT.plastic, root, 'headlightSurround');
      surround.geometry.computeVertexNormals();
      roundLamp(root, s * FACE.lampX, FACE.lampY, lampZ + 0.014, URSA_LAMP.r, lensMat, MAT.plastic, s > 0 ? 'headlightLeft' : 'headlightRight', true);
      const strip = rbox(0.1, 0.009, 0.006, 0.003, new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.3 }), s * (FACE.lampX + 0.115), FACE.lampY + 0.04, lampZ + 0.0125, root, 'daytimeStrip', 1);
      strip.rotation.z = s * 0.1;
    }
    // A black sill along each side from the front arch's trim to the rear one's, under the black side panel, so the black is all one piece.
    for (const s of [-1, 1]) rbox(0.05, 0.07, 0.66, 0.014, MAT.plastic, s * 0.285, 0.39, 0, root, 'sill');
    addUrsaFront(root, MAT); // a black steel bumper under the leaning face
    addUrsaRear(root, MAT);
    add(
      loftGeometry([
        { z: 0.42, w: 0.26, y0: 0.71, y1: 0.8 },
        { z: 0.52, w: 0.34, y0: 0.7, y1: 0.87 },
        { z: 0.66, w: 0.32, y0: 0.7, y1: 0.86 },
        { z: 0.78, w: 0.24, y0: 0.7, y1: 0.75 },
      ], { exponent: 3.5 }),
      MAT.plastic,
      root,
      'columnDome',
    );
    const shroud = add(new THREE.CylinderGeometry(0.036, 0.062, 0.2, 16, 1, true), MAT.plastic, root, 'columnShroud');
    shroud.position.set(0, 0.55 + (barsY(style) - 0.55) * 0.72, 0.62 - 0.16 * 0.72);
    shroud.rotation.x = -Math.atan2(0.16, barsY(style) - 0.55);
  } else if (rb300) {
    // The RB300 (#2333): its plastics are made with the fenders; here are the grey guard with its two lamps, the winch out ahead of it with its
    // housing, and the leaning back with its lamps, toolbox and hitch (rb300Body.ts).
    addRb300Front(root, MAT, lensMat, made(rb300Grey, 'grey'));
    winch(root, 0, 0.47, 1.07, 1.16);
    addWinchHousing(root, MAT, 0, 0.47, 1.07, 1.16);
    addRb300Rear(root, MAT, paint);
  } else if (style === 'utility2') {
    // Squarer bodywork: square lamps in the fascia, a black lower apron and a tubular brush guard.
    add(
      loftGeometry([
        { z: 0.3, w: 0.42, y0: 0.62, y1: 0.75 },
        { z: 0.45, w: 0.58, y0: 0.6, y1: 0.77 },
        { z: 0.9, w: 0.62, y0: 0.58, y1: 0.775 },
        { z: 1.0, w: 0.62, y0: 0.6, y1: 0.77 },
        { z: 1.025, w: 0.56, y0: 0.62, y1: 0.75 },
      ], { exponent: 7 }),
      paint,
      root,
      'frontPanel',
    );
    add(
      loftGeometry([
        { z: -0.3, w: 0.42, y0: 0.6, y1: 0.77 },
        { z: -0.5, w: 0.58, y0: 0.6, y1: 0.79 },
        { z: -0.98, w: 0.6, y0: 0.6, y1: 0.79 },
        { z: -1.06, w: 0.56, y0: 0.62, y1: 0.77 },
      ], { exponent: 7 }),
      paint,
      root,
      'rearPanel',
    );
    rbox(0.5, 0.12, 0.1, 0.03, MAT.plastic, 0, 0.53, 0.96, root);
    for (const s of [-1, 1]) {
      squareLamp(root, s * 0.19, 0.69, 1.02, 0.13, 0.065, lensMat);
      // Brush guard.
      tube([s * 0.24, 0.45, 1.13], [s * 0.18, 0.4, 0.92], 0.015, MAT.frame, root);
      rbox(0.06, 0.03, 0.012, 0.008, MAT.tail, s * 0.22, 0.7, -1.065, root, undefined, 1);
    }
    pipe([[0.24, 0.4, 1.14], [0.24, 0.8, 1.1], [-0.24, 0.8, 1.1], [-0.24, 0.4, 1.14]], 0.018, MAT.frame, root, { bend: 0.08, steps: 6 });
    tube([-0.24, 0.55, 1.128], [0.24, 0.55, 1.128], 0.015, MAT.frame, root);
    for (const s of [-1, 1]) tube([s * 0.1, 0.55, 1.128], [s * 0.1, 0.8, 1.1], 0.012, MAT.frame, root);
    const skid = rbox(0.44, 0.012, 0.24, 0.006, MAT.frame, 0, 0.38, 1.03, root, undefined, 1);
    skid.rotation.x = -0.25;
    // Rear bumper under the tail lights.
    pipe([[0.2, 0.5, -0.96], [0.25, 0.5, -1.11], [-0.25, 0.5, -1.11], [-0.2, 0.5, -0.96]], 0.017, MAT.frame, root, { bend: 0.07 });
  } else {
    addFarm300Nose(root, MAT, paint, lensMat);
    addFarm300Bumper(root, MAT);
    addFarm300Dark(root, MAT);
    addFarm300Tail(root, MAT, paint);
    addShiftLever(root, MAT);
  }
  if (!sport && !farm300 && !bruin && !rb300) {
    if (ursa) {
      // Black side panels under the seat, from the tank down the sides to the rear deck, and a ledge over the frame between them, so
      // the body is closed from the front deck to the rear one. Each panel's ends are the height of the deck beside it (so the deck runs
      // up into the panel with no step), go down to the footboard where the wing walls meet them and run 25 mm into the painted walls at the
      // decks' ends, so no crack shows between them.
      for (const s of [-1, 1]) {
        const top = [0.225, 0.17, 0.12, 0.05, -0.05, -0.12, -0.17, -0.225].map((z) => [z, bodyTopY(z)]);
        const panel = add(sideSlab([...top, [-0.225, 0.41], [0.225, 0.41]], 0.022, 0.006), MAT.plastic, root, 'sidePanel');
        panel.position.set(s * 0.255, 0, 0);
      }
      add(topCoverGeometry(URSA_DECK), MAT.plastic, root, 'bodyTop'); // closes the top of the body between the decks, over the frame and the wing walls' fillets
    } else {
      // Black side covers under the seat.
      for (const s of [-1, 1]) rbox(0.03, 0.14, 0.5, 0.014, MAT.plastic, s * 0.185, 0.69, -0.12, root);
    }
    // Tow hitch: a drawbar out of the frame with a ball on a plate.
    if (ursa) {
      // A steel plate bolted to the rear cross-tube and the cradle rails, a drawbar back from its foot, and gussets.
      rbox(0.14, 0.22, 0.016, 0.004, MAT.frame, 0, 0.5, -0.985, root); // stops below the tail lamp, so the lamp shows
      rbox(0.08, 0.02, 0.12, 0.004, MAT.frame, 0, 0.405, -1.04, root, undefined, 1);
      for (const s of [-1, 1]) tube([s * 0.19, 0.66, -0.9], [s * 0.065, 0.52, -0.985], 0.011, MAT.frame, root, 6); // braces from the rail ends to the plate
      for (const s of [-1, 1]) tube([s * 0.045, 0.4, -0.99], [s * 0.045, 0.4, -1.04], 0.008, MAT.frame, root, 6);
      tube([0, 0.4, -1.075], [0, 0.435, -1.075], 0.012, MAT.chrome, root);
      add(new THREE.SphereGeometry(0.024, 14, 10), MAT.chrome, root).position.set(0, 0.46, -1.075);
    } else {
      rbox(0.05, 0.05, 0.3, 0.01, MAT.frame, 0, 0.37, -1.0, root);
      rbox(0.1, 0.012, 0.09, 0.004, MAT.frame, 0, 0.4, -1.12, root, undefined, 1);
      tube([0, 0.4, -1.13], [0, 0.43, -1.13], 0.012, MAT.chrome, root);
      const ball = add(new THREE.SphereGeometry(0.024, 14, 10), MAT.chrome, root);
      ball.position.set(0, 0.445, -1.13);
    }
  }

  // Tank cover, with the fuel tap on its left: lever forward for ON, down for RES, back for OFF.
  const tankStations = race
    ? [
        { z: 0.1, w: 0.2, y0: 0.74, y1: 0.84 },
        { z: 0.18, w: 0.3, y0: 0.72, y1: 0.89 },
        { z: 0.4, w: 0.32, y0: 0.71, y1: 0.9 },
        { z: 0.53, w: 0.24, y0: 0.72, y1: 0.86 },
        { z: 0.57, w: 0.1, y0: 0.74, y1: 0.82 },
      ]
    : sport
    ? [
        { z: 0.12, w: 0.2, y0: 0.74, y1: 0.85 },
        { z: 0.2, w: 0.31, y0: 0.72, y1: 0.905 },
        { z: 0.38, w: 0.32, y0: 0.71, y1: 0.92 },
        { z: 0.5, w: 0.24, y0: 0.72, y1: 0.88 },
        { z: 0.54, w: 0.12, y0: 0.74, y1: 0.84 },
      ]
    : [
        { z: 0.13, w: 0.26, y0: 0.72, y1: 0.85 },
        { z: 0.2, w: 0.37, y0: 0.7, y1: 0.9 },
        { z: 0.36, w: 0.38, y0: 0.7, y1: 0.918 },
        { z: 0.46, w: 0.32, y0: 0.7, y1: 0.885 },
        { z: 0.5, w: 0.2, y0: 0.72, y1: 0.84 },
      ];
  if (!racer && !junior && !farm300 && !bruin && !rb300 && !hornet) add(loftGeometry(tankStations, { exponent: style === 'utility2' || ursa || farm ? 5 : race ? 6 : 3.2 }), paint, root, 'tank');
  buildFuelTap(root, tapStyle, hornet ? HORNET_TAP_AT : racer ? ADDER_TAP_AT : null);
  const tankCap = add(farm300 || bruin || rb300 ? tankCapGeometry() : hornet ? hornetCapGeometry() : racer ? adderCapGeometry() : lathe([[0.036, -0.012], [0.036, 0.004], [0.03, 0.012], [0.001, 0.012]], 18), farm300 || bruin || rb300 || hornet || racer ? MAT.plastic : MAT.chrome, root, 'tankCap'); // named for the two-stroke oil by hand (#1461)
  // (`?? 0` is what the JavaScript's null + 0.001 did, were 0.2 ever off the body's ends; it is not)
  tankCap.position.set(0, junior ? (juniorTop(0.2) ?? 0) + 0.001 : race ? 0.908 : farm300 ? 0.901 : 0.928, junior ? 0.2 : race ? 0.38 : farm300 ? 0.219 : 0.36);
  const cap = bruin ? TANK_CAP : rb300 ? RB300_CAP : hornet ? HORNET_CAP : racer ? { ...ADDER_CAP, lean: 0 } : null; // on the crown of its tank cover
  if (cap) {
    tankCap.position.set(0, cap.y, cap.z);
    tankCap.rotation.x = cap.lean;
  }

  // Racks (utility quads only, and not the one-seat kids' quad).
  if (solo) {
    // nothing to carry
  } else if (style === 'utility') {
    addFarm300Racks(root, MAT, decay?.rack);
  } else if (bruin) {
    addBruinRacks(root, MAT, rackBlack(), decay?.rack);
  } else if (ursa) {
    // The Ursa's racks: flat grids with a raised lip, standing on the decks at their outer edges, the front one hung off the
    // bumper's mounts and the rear one braced down to the deck's back edge.
    const F = URSA_RACKS.front;
    const R = URSA_RACKS.rear;
    const rackMat = rackBlack();
    rack(root, F.z0, F.z1, F.y, F.slats, 0.73, F.raised, true, rackMat, decay?.rack?.front);
    rack(root, R.z0, R.z1, R.y, R.slats, 0.79, R.raised, true, rackMat, decay?.rack?.rear);
    addRackDetail(root, { z0: F.z0, z1: F.z1, y: F.y, slats: F.slats }, { ...MAT, frame: rackMat });
    addRackDetail(root, { z0: R.z0, z1: R.z1, y: R.y, slats: R.slats }, { ...MAT, frame: rackMat });
    addUrsaRackBlocks(root, MAT);
    for (const s of [-1, 1]) {
      for (const z of [0.55, 0.78]) tube([s * 0.41, F.y, z], [s * 0.41, 0.7, z], 0.011, rackMat, root, 6);
      tube([s * 0.41, R.y, -0.84], [s * 0.41, 0.75, -0.84], 0.011, rackMat, root, 6);
      tube([s * 0.41, R.y, -1.0], [s * 0.41, 0.76, -0.86], 0.011, rackMat, root, 6);
    }
  } else if (rb300) {
    addRb300Racks(root, MAT, made(rb300Grey, 'grey'), decay?.rack);
  } else if (style === 'utility2') {
    rack(root, 0.48, 0.98, 0.84, 6, 0.77, 0.06);
    rack(root, -0.8, -1.06, 0.93, 4, 0.79, 0.07);
  } else if (farm) {
    flatRack(root, 0.5, 0.98, 0.84, 0.75);
    flatRack(root, -0.84, -1.06, 0.92, 0.775);
  }

  // Seats. Utility quads carry a raised pillion seat; the sport quad's long seat
  // squeezes a passenger onto a slim pad at the back, with a grab strap. The race
  // quad's long thin seat gets a pad too.
  if (race) {
    add(
      racer ? adderSeat() : loftGeometry([
        { z: 0.17, w: 0.1, y0: 0.79, y1: 0.83 },
        { z: 0.11, w: 0.2, y0: 0.78, y1: 0.86 },
        { z: -0.04, w: 0.245, y0: 0.77, y1: 0.875, e: 3 },
        { z: -0.6, w: 0.255, y0: 0.775, y1: 0.875, e: 3 },
        { z: -0.98, w: 0.24, y0: 0.79, y1: 0.872, e: 3 },
        { z: -1.07, w: 0.18, y0: 0.8, y1: 0.856 },
        { z: -1.1, w: 0.1, y0: 0.81, y1: 0.84 },
      ], { exponent: 3.4, segments: 28 }),
      seatMat,
      root,
      'seat',
    );
    // A slim pad on the long seat's tail with a grab strap, a tighter squeeze than the yellow's as the seat is lower and thinner.
    add(
      loftGeometry(racer ? [ // on the broad back of the Adder's seat, and no longer than it
        { z: -0.495, w: 0.18, y0: 0.866, y1: 0.898 },
        { z: -0.515, w: 0.25, y0: 0.866, y1: 0.914 },
        { z: -0.625, w: 0.25, y0: 0.862, y1: 0.914 },
        { z: -0.650, w: 0.18, y0: 0.858, y1: 0.896 },
      ] : [
        { z: -0.55, w: 0.17, y0: 0.862, y1: 0.9 },
        { z: -0.58, w: 0.24, y0: 0.858, y1: 0.915 },
        { z: -0.76, w: 0.24, y0: 0.858, y1: 0.915 },
        { z: -0.79, w: 0.17, y0: 0.862, y1: 0.9 },
      ], { exponent: 3, segments: 24 }),
      seatMat,
      root,
      'pillionSeat',
    );
    if (racer) add(strapGeometry(), MAT.plastic, root, 'grabStrap');
    else rbox(0.29, 0.012, 0.03, 0.005, MAT.plastic, 0, 0.87, -0.47, root, 'grabStrap', 1);
    pillionGrips(root, 0.08, 0.87, -0.47, true);
  } else if (junior) {
    // A thick, flat, wide seat on its own (a solo quad: no pad, strap or grips for a passenger).
    add(loftGeometry(JUNIOR_SEAT, { exponent: 3, segments: 28 }), seatMat, root, 'seat');
  } else if (sport) {
    add(
      hornet ? hornetSeat() : loftGeometry([
        { z: 0.14, w: 0.14, y0: 0.8, y1: 0.85 },
        { z: 0.08, w: 0.25, y0: 0.79, y1: 0.885 },
        { z: -0.08, w: 0.29, y0: 0.78, y1: 0.905, e: 3 },
        { z: -0.5, w: 0.3, y0: 0.78, y1: 0.91, e: 3 },
        { z: -0.8, w: 0.29, y0: 0.79, y1: 0.905, e: 3 },
        { z: -0.87, w: 0.24, y0: 0.8, y1: 0.89 },
        { z: -0.9, w: 0.14, y0: 0.81, y1: 0.87 },
      ], { exponent: 3, segments: 28 }),
      seatMat,
      root,
      'seat',
    );
    add(
      loftGeometry([
        { z: -0.55, w: 0.18, y0: 0.9, y1: 0.94 },
        { z: -0.58, w: 0.26, y0: 0.895, y1: 0.958 },
        { z: -0.74, w: 0.26, y0: 0.895, y1: 0.96 },
        { z: -0.77, w: 0.18, y0: 0.9, y1: 0.945 },
      ], { exponent: 3, segments: 24 }),
      seatMat,
      root,
      'pillionSeat',
    );
    rbox(0.31, 0.012, 0.03, 0.005, MAT.plastic, 0, 0.912, -0.47, root, 'grabStrap', 1);
    pillionGrips(root, 0.09, 0.912, -0.47, true);
  } else {
    add(
      farm300 ? farm300Seat() : bruin ? bruinSeat(false) : rb300 ? rb300Seat() : loftGeometry([
        { z: 0.19, w: 0.14, y0: 0.8, y1: 0.85 },
        { z: 0.13, w: 0.26, y0: 0.78, y1: 0.878 },
        { z: 0.02, w: 0.32, y0: 0.76, y1: 0.892, e: 3 },
        { z: -0.2, w: 0.35, y0: 0.76, y1: 0.9, e: 3 },
        { z: -0.4, w: 0.36, y0: 0.76, y1: 0.9, e: 3 },
        { z: -0.46, w: 0.33, y0: 0.77, y1: 0.89 },
        { z: -0.49, w: 0.24, y0: 0.78, y1: 0.87 },
      ], { exponent: 3, bottom: 8, segments: 28 }),
      seatMat,
      root,
      'seat',
    );
    add(
      bruin ? bruinSeat(true) : loftGeometry([
        { z: -0.38, w: 0.26, y0: 0.88, y1: 0.96 },
        { z: -0.42, w: 0.35, y0: 0.865, y1: 0.998 },
        { z: -0.6, w: 0.38, y0: 0.86, y1: 1.01, e: 3 },
        { z: -0.78, w: 0.36, y0: 0.865, y1: 1.0 },
        { z: -0.82, w: 0.26, y0: 0.88, y1: 0.97 },
      ], { exponent: 3.2, segments: 28 }),
      seatMat,
      root,
      'pillionSeat',
    );
    if (bruin) rbox(0.3, 0.09, 0.225, 0.03, MAT.plastic, 0, 0.805, -0.565, root, 'pillionBase');
    else rbox(farm300 ? 0.29 : 0.34, 0.1, farm300 ? 0.33 : 0.38, 0.03, MAT.plastic, 0, 0.82, farm300 ? -0.625 : -0.6, root, 'pillionBase'); // (the red's behind its rider's seat)
    if (bruin || rb300) add(bruin ? grabRails() : rb300GrabRails(), MAT.frame, root, 'grabRails');
    else for (const s of [-1, 1]) {
      pipe(mx(s, [farm300 ? [0.196, 0.735, -0.500] : [0.14, 0.84, -0.4], [0.25, 0.99, -0.44], [0.25, 0.99, -0.78], [0.14, farm300 ? 0.735 : 0.84, -0.82]]), 0.013, MAT.frame, root, { bend: 0.05, steps: 5 });
    }
    pillionGrips(root, 0.25, 0.99, -0.55, false);
  }
  if (racer) addAdderDecals(root);
  if (junior) addJuniorDecals(root);
  if (rb300) {
    quad.userData.touchWear = [-1, 1].map((s) => ({ at: [s * 0.27, 0.42, -0.19], r: 0.13, amount: 0.8 })); // boots rub the black shields behind the pegs
    addRb300Decals(root);
    addRb300Wear(root);
  }
  if (gz) {
    const range = root.add(buildRangeLever(MAT)).children.at(-1); // the range lever by your left knee, H and L (#919)
    if (bruin && range) { // against the blue's tank and side cover, where the real one's comes up beside them
      range.position.set(0.2320, 0.782, 0.205);
      range.rotation.set(0, 0.08, 0.20);
    }
    quad.userData.touchWear = [-1, 1].map((s) => ({ at: [s * 0.3, 0.52, 0.0], r: 0.16, amount: ursa ? 0.1 : 0.5 })); // boots rub the panels' lower edges (hardly, on the loan quad)
    if (ursa) addUrsaDecals(root);
    else addBruinDecals(root);
  }
  if (style === 'utility') {
    quad.userData.touchWear = [-1, 1].map((s) => ({ at: [s * 0.36, 0.44, -0.26], r: 0.13, amount: 0.8 })); // boots rub the rear legs' feet and the heel guards
    // The pillion seat falls away towards the back, about the rider's hips.
    const tilt = new THREE.Matrix4().makeTranslation(0, 0.9, -0.18).multiply(new THREE.Matrix4().makeRotationX(-0.07)).multiply(new THREE.Matrix4().makeTranslation(0, -0.9, 0.18));
    for (const n of ['pillionSeat', 'pillionBase']) {
      const o = root.getObjectByName(n);
      if (o instanceof THREE.Mesh) o.geometry.applyMatrix4(tilt);
    }
    // The pillion seat was made above for the Farm 300; the JavaScript threw without it, as this does, naming it.
    const pillion = root.getObjectByName('pillionSeat');
    if (!pillion) throw new TypeError('quadModel: the Farm 300 has no pillion seat');
    const rider = root.getObjectByName('seat');
    if (rider) root.add(seatTape(MAT, onSeat(rider)));
    addFarm300Decals(root);
    pillion.userData.wearNookMin = 0.45; // the rider's seat is marked where it meets the pillion's; hers is marked like it
  }

  // Where the rider's feet go: footwells on the utilities, nerf bars and pegs on the sport quad.
  if (racer) addAdderFeet(root, engine, MAT, cfg.rim);
  else if (race) raceNerfBars(root, wheels ? Math.abs(layoutWheels[0].x) - WHEELS[0].x : 0);
  else if (junior) {
    nerfBars(root, false); // the pegs, on plates on the frame as the yellow's
    addHornetFootrests(root, MAT, MAT.frame);
  } else if (hornet) {
    addHornetFeet(root, engine, MAT);
  } else if (sport) nerfBars(root);
  else if (farm300) addFarm300Pegs(root, MAT);
  else if (bruin) addBruinFootwells(root, MAT);
  else if (rb300) addRb300Pegs(root, MAT);
  else footwells(root);

  // Handlebars.
  if (hornet && silver) {
    // Its frame is bare silver tube, not the others' black (the same silver as its wheels).
    root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material === MAT.frame) o.material = silver;
    });
  }
  const bars = buildHandlebars(dashStyle, cfg, chokeStyle, driveSwitch, gz ? 'bruin' : rb300 ? 'rb300' : hornet ? 'hornet' : racer ? 'racer' : junior ? 'junior' : null);
  if (chokeStyle === 'plunger' && (hornet || junior)) buildCarbPlunger(root, bars.userData.chokeGroup, hornet ? HORNET_BAY.plunger : HORNET_CARB.plunger);
  else if (chokeStyle === 'plunger') buildChokePlunger(root, bars.userData.chokeGroup);
  if (sport) {
    // Motocross bars with a padded crossbar, ahead of the dash so it doesn't block the display. (The Hornet's pad and hoop are made with its bars: hornetBars.ts.)
    if (!hornet && !racer && !junior) {
      for (const s of [-1, 1]) tube([s * 0.2, 0.065, -0.01], [s * 0.17, 0.18, 0.08], 0.01, MAT.alloy, bars);
      tube([-0.17, 0.18, 0.08], [0.17, 0.18, 0.08], 0.011, MAT.alloy, bars);
      const pad = add(new THREE.CapsuleGeometry(0.02, 0.13, 4, 10).rotateZ(Math.PI / 2), MAT.plastic, bars, 'barPad');
      pad.position.set(0, 0.18, 0.08);
    }
    // A pod stands on the crossbar pad, leaning back towards the rider.
    const mount = new THREE.Object3D();
    mount.name = 'podMount';
    mount.position.set(0, hornet ? HORNET_PAD.y + HORNET_PAD.r : racer ? ADDER_CROSS.y + ADDER_CROSS.r : junior ? hornetCross().y + 0.02 : 0.2, hornet ? HORNET_PAD.z : racer ? ADDER_CROSS.z : junior ? hornetCross().z : 0.08);
    mount.rotation.x = 0.35;
    bars.add(mount);
    bars.userData.podMount = mount;
    // On the kids' quad it stands on the bar clamp instead, where the key switch is.
    if (dashStyle === 'kidsKey') mount.position.set(0, 0.095, 0.0);
  }
  if (farm) {
    // Headlight in a nacelle on the bars, carrying the dash on its top.
    add(
      loftGeometry([
        { z: 0.0, w: 0.16, y0: -0.03, y1: 0.08 },
        { z: 0.06, w: 0.2, y0: -0.06, y1: 0.1 },
        { z: 0.15, w: 0.2, y0: -0.06, y1: 0.105 },
        { z: 0.17, w: 0.18, y0: -0.05, y1: 0.095 },
      ], { exponent: 4 }),
      paint,
      bars,
    );
    roundLamp(bars, 0, 0.02, 0.17, 0.06, lensMat, MAT.chrome, 'headlight');
  }
  if (farm300 || gz) addBarCables(bars, MAT, { cover: farm300 });
  const stand = bars.userData.dash?.stand;
  if (stand) root.add(stand); // the red's speedo is on its cowl, not its bars
  if (rb300) addRb300BarParts(bars, MAT);
  if (hornet) {
    const trim = addHornetTrim(root);
    addHornetControls(bars, MAT, lensMat, trim);
  }
  if (racer) addAdderControls(bars, MAT, lensMat);
  if (junior) addHornetBars(bars, MAT);
  // The throttle cable is drawn on the bars (the details' `throttleCable`), which the job by hand points at (#1466); a marker where it isn't.
  if (!bars.getObjectByName('throttleCable')) partMark(bars, 'throttleCable', -0.275, 0.08, -0.02);
  quad.userData.dash = bars.userData.dash;
  quad.userData.podMount = bars.userData.podMount;
  bars.position.set(0, barsY(style), 0.46);
  root.add(bars);

  // Anchors for people and the camera.
  const riderAnchor = new THREE.Object3D();
  riderAnchor.name = 'riderAnchor';
  // The race seat is lower, so the rider sits lower, and so does the pillion pad.
  const seatDrop = race ? 0.025 : 0;
  riderAnchor.position.set(0, 0.9 - seatDrop, -0.18);
  root.add(riderAnchor);
  const drives = farm300 ? RIDER_FOOT : bruin ? BRUIN_FOOT : rb300 ? RB300_FOOT : hornet ? HORNET_FOOT : racer ? ADDER_FOOT : null; // a driver's boots on the red's and the green's pegs, with no long board under them to hang over, and on the blue's floor, 5 cm above the others'
  if (drives) addFootPair(root, 'riderAnchor', drives, [-drives[0], drives[1], drives[2]]);
  const pillionAnchor = new THREE.Object3D();
  pillionAnchor.name = 'pillionAnchor';
  pillionAnchor.position.set(0, race ? 0.94 : sport ? 0.98 : 1.0, sport ? -0.66 : -0.6);
  if (!solo) root.add(pillionAnchor);
  if (farm300 || hornet || racer) pillionAnchor.userData.perch = { drop: 0.02 }; // down on to its pad
  if (bruin) pillionAnchor.userData.perch = { drop: 0.03 }; // and on to the back of the blue's one long seat
  if (farm300) addPillionFootMarks(root, 'pillionAnchor', [0.385, REAR_RACK.y + 0.0125, -0.46], 0.36); // her feet flat on the rear rack's side bars
  else if (bruin) addPillionFootMarks(root, 'pillionAnchor', PILLION_FOOT, 0.448); // hers flat on the crowns of its rear mudguards, ahead of the rack
  else if (rb300) addPillionFootMarks(root, 'pillionAnchor', RB300_PILLION, 0.385); // and on the green's
  else if (hornet) addPillionFootMarks(root, 'pillionAnchor', HORNET_PILLION, 0.385); // and on the yellow's
  else if (racer) addPillionFootMarks(root, 'pillionAnchor', ADDER_PILLION, 0.385); // and on the orange's
  else if (!solo) addQuadPillionMarks(root); // where her feet go on the back (#611)
  // Quads with a front rack have a spot on it to sit, hips towards the back of the deck so her legs hang over the nose.
  if (!solo && (style === 'utility' || style === 'utility2' || gz || rb300 || farm)) {
    const rackAnchor = new THREE.Object3D();
    rackAnchor.name = 'rackAnchor';
    rackAnchor.position.set(0, 0.84, 0.66);
    if (bruin) rackAnchor.userData.perch = RACK_PERCH;
    root.add(rackAnchor);
  }
  if (!solo) addQuadRackMarks(root); // and on the front rack (#611)
  // Somewhere to leave a mug of tea: the middle of the rear rack, on the deck (items/mug.ts).
  if (!solo && (style === 'utility' || style === 'utility2' || gz || rb300 || farm)) {
    const mugAnchor = new THREE.Object3D();
    mugAnchor.name = 'mugAnchor';
    mugAnchor.position.set(0, style === 'utility' ? 0.925 : 0.935, style === 'utility' ? -0.93 : -0.93);
    root.add(mugAnchor);
  }
  // Your eyes riding on the back while she drives.
  const pillionCameraAnchor = new THREE.Object3D();
  pillionCameraAnchor.name = 'pillionCameraAnchor';
  pillionCameraAnchor.position.set(0, pillionAnchor.position.y + 0.79, pillionAnchor.position.z - 0.02);
  root.add(pillionCameraAnchor);
  const cameraAnchor = new THREE.Object3D();
  cameraAnchor.name = 'cameraAnchor';
  // The rider's eyes: 0.79 m above the seat, as for someone of the player's standing
  // eye height (1.62 m). Any lower and you sit shorter than she does behind you.
  cameraAnchor.position.set(0, 1.69 - seatDrop, -0.22);
  root.add(cameraAnchor);

  // Wheels sit outside the body so they don't rock with it.
  for (const w of layoutWheels) {
    const own = wheels && (w.front ? wheels.front : wheels.rear);
    const width = own ?? (junior ? (w.front ? JUNIOR_TYRES.front : JUNIOR_TYRES.rear) : w.front ? 0.22 : sport ? 0.29 : style === 'utility' ? 0.23 : 0.25); // the Farm 300's rears are not much wider than its fronts
    const wheel = buildWheel(w, width, style, cfg, wheels?.radius ?? WHEEL_RADIUS);
    wheel.name = w.name;
    quad.add(wheel);
  }

  if (solo) {
    for (const name of ['pillionSeat', 'pillionBase', 'grabStrap', 'pillionGripLeft', 'pillionGripRight']) {
      for (let o = root.getObjectByName(name); o; o = root.getObjectByName(name)) o.removeFromParent();
    }
  }
  if (racer && blue) {
    // (blue is made for the Adder alone, so this is every Adder.) The frame is blue tube, not the others' black: every tube the shared
    // builders made in the black frame material (the nerf bars too, so this is after them).
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.material !== MAT.frame) return;
      for (let a = o.parent; a; a = a.parent) if (a === bars) return; // the bars' own black parts (the thumb paddle) stay black
      o.material = blue;
    });
  }
  prepareSeat(quad, root, { utility: !sport, frame: silver ?? blue ?? MAT.frame, fit: farm300 ? { half: 0.131, y: 0.705, front: -0.110, trayFront: 0.190 } : bruin ? { half: 0.170, y: 0.775, front: -0.200, trayFront: 0.120 } : rb300 ? { half: 0.140, y: 0.745, front: -0.120, trayFront: 0.110 } : hornet ? { half: 0.142, y: 0.785, front: -0.070, trayFront: -0.030 } : racer ? { half: 0.120, y: 0.785, front: -0.070, trayFront: -0.030 } : null }); // the seat comes off to get at the battery and the air box (underSeat.ts, #922)
  addHeadlightBeams(quad);
  if (rb300) quad.userData.lightAhead = 0.06; // its guard's posts stand just ahead of its lamps
  if (bruin) quad.userData.lightAhead = 0.16; // its bumper's bright bar crosses in front of its lamps (effects/vehicleLights.ts)
  addTailLights(quad);
  if (hornet || racer) quad.userData.tailMaterial.color.setHex(0x8c1410); // their lens is a clear red one, bright with the lamp off
  mergeStatic(root);
  mergeStatic(bars);
  // The Adder's hoses, bolts, column and chain: nothing a pixel could show from where the far detail starts, though each merged mesh is too long to count as small (#2335).
  if (racer) for (const o of root.children) if (o instanceof THREE.Mesh && !o.name && [MAT.rubber, MAT.chrome, MAT.steel].includes(o.material)) o.userData.farOff = true;
  if (racer) for (const o of quad.getObjectsByProperty('name', 'chain')) o.userData.farOff = true;
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return quad;
}

let haloTexture: THREE.CanvasTexture | null = null;
/** A soft round glow, drawn once: the bloom round a lit lamp. */
export function glowTexture(): THREE.CanvasTexture {
  if (haloTexture) return haloTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  // A new canvas always gives a 2D context; the JavaScript threw on the next line without one, as this does, naming it.
  if (!g) throw new TypeError('quadModel: no 2D context for the lamp glow');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  haloTexture = new THREE.CanvasTexture(c);
  return haloTexture;
}

export const LENS_GLOW = 2.4; // emissive intensity of a lit lens at full level, bright against the dark one it has when off
const BEAM_LENGTH = 7; // metres the faked beam reaches
const BEAM_SPREAD = 0.9; // metres across at the far end, from each lamp

/**
 * Gives each front lamp a faked beam (a cone that fades with distance) and a halo, both additive and unlit, so a lit lamp is
 * obvious even in daylight and throws a visible shaft in the barn, fog and cloud. No real light: a light per quad would cost every
 * frame and recompile the shaders whenever the count changed. Call before the model is merged (merging would lose the lamps' positions).
 */
export function addHeadlightBeams(quad: THREE.Object3D): void {
  const lensMat: THREE.Material | undefined = quad.userData.lensMaterial;
  const cone = new THREE.ConeGeometry(BEAM_SPREAD / 2, BEAM_LENGTH, 16, 1, true);
  cone.rotateX(-Math.PI / 2);
  cone.translate(0, 0, BEAM_LENGTH / 2);
  const pos = cone.attributes.position;
  const fade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) fade.fill(1 - pos.getZ(i) / BEAM_LENGTH, i * 3, i * 3 + 3);
  cone.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xfff2cc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff2cc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  quad.updateMatrixWorld(true);
  const lamps: THREE.Mesh[] = [];
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === lensMat) lamps.push(o);
  });
  const lights: THREE.Object3D[] = [];
  for (const lamp of lamps) {
    lamp.geometry.computeBoundingBox();
    const box = lamp.geometry.boundingBox;
    const parent = lamp.parent;
    // computeBoundingBox has just made the box, and a lamp found by traversing the quad has a parent; the JavaScript threw without either.
    if (!box || !parent) throw new TypeError('quadModel: a headlamp with no bounding box or parent');
    const at = new THREE.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.max.z).applyMatrix4(lamp.matrix);
    if (quad.worldToLocal(parent.localToWorld(at.clone())).z < 0.3) continue; // a tail light
    const beam = new THREE.Mesh(cone, beamMat);
    beam.name = 'headlightBeam';
    beam.userData.keep = true;
    beam.position.copy(at);
    beam.rotation.x = 0.05; // dips a little towards the ground
    beam.renderOrder = 2;
    Object.defineProperty(beam, 'castShadow', { get: () => false, set: () => {} }); // the shadow pass would otherwise be given a cone
    Object.defineProperty(beam, 'receiveShadow', { get: () => false, set: () => {} });
    const halo = new THREE.Sprite(haloMat);
    halo.name = 'headlightHalo';
    halo.userData.keep = true;
    halo.position.copy(at);
    halo.position.z += 0.03;
    halo.scale.setScalar(0.5);
    parent.add(beam, halo);
    lights.push(beam, halo);
  }
  quad.userData.beamMaterial = beamMat;
  quad.userData.haloMaterial = haloMat;
  quad.userData.beams = lights;
}

/**
 * Gives the quad its own tail light material (the shared one can't differ between quads) and a red halo on each lamp. Dark red when off.
 * Call with addHeadlightBeams, before the model is merged. A quad whose model has no tail light is left alone.
 */
export function addTailLights(quad: THREE.Object3D, tailMaterial: THREE.Material = MAT.tail): void {
  const mat = new THREE.MeshStandardMaterial({ color: 0x3c0b08, roughness: 0.25, emissive: 0x000000 });
  const haloMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff2a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  quad.updateMatrixWorld(true);
  const lamps: THREE.Mesh[] = [];
  quad.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === tailMaterial) lamps.push(o);
  });
  if (!lamps.length) return;
  const halos: THREE.Sprite[] = [];
  for (const lamp of lamps) {
    lamp.material = mat;
    lamp.geometry.computeBoundingBox();
    const box = lamp.geometry.boundingBox;
    const parent = lamp.parent;
    // As the headlamps' (addHeadlightBeams): the JavaScript threw without either.
    if (!box || !parent) throw new TypeError('quadModel: a tail lamp with no bounding box or parent');
    const at = new THREE.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z).applyMatrix4(lamp.matrix);
    const halo = new THREE.Sprite(haloMat);
    halo.name = 'taillightHalo';
    halo.userData.keep = true;
    halo.position.copy(at);
    halo.position.z -= 0.03;
    halo.scale.setScalar(0.3);
    parent.add(halo);
    halos.push(halo);
  }
  quad.userData.tailMaterial = mat;
  quad.userData.tailHaloMaterial = haloMat;
  quad.userData.tailHalos = halos;
}

/**
 * Gives the quad its own indicator lenses (left and right, front and back together) and a reverse lens, in place of the shared ones, so
 * each can be lit alone. A lens on the driver's left (positive x) is the left indicator. Call before the model is merged.
 * `indicatorMat` is the material the model's indicator lenses use and `reverseMat` the one its reverse lenses use (or null: none).
 */
export function addSignalLamps(quad: THREE.Object3D, indicatorMat: THREE.MeshStandardMaterial, reverseMat: THREE.MeshStandardMaterial | null = null): void {
  const make = (hex: number, map: THREE.Texture | null = null) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.3, emissive: 0x000000, map }); // a fluted lens keeps its prisms (fluteLens)
  const [amber, flutes] = [indicatorMat.color.getHex(), indicatorMat.map];
  const mats: SignalMats = { left: make(amber, flutes), right: make(amber, flutes), reverse: make(reverseMat ? reverseMat.color.getHex() : 0xdfe4e6, reverseMat?.map) };
  quad.updateMatrixWorld(true);
  const found: [THREE.Mesh, 'indicator' | 'reverse'][] = [];
  quad.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.material === indicatorMat) found.push([o, 'indicator']);
    else if (reverseMat && o.material === reverseMat) found.push([o, 'reverse']);
  });
  for (const [lamp, kind] of found) {
    if (kind === 'reverse') {
      lamp.material = mats.reverse;
      continue;
    }
    lamp.geometry.computeBoundingBox();
    const box = lamp.geometry.boundingBox;
    // computeBoundingBox has just made it; the JavaScript threw without it.
    if (!box) throw new TypeError('quadModel: an indicator lens with no bounding box');
    const x = new THREE.Vector3((box.min.x + box.max.x) / 2, 0, 0).applyMatrix4(lamp.matrix).x;
    lamp.material = x > 0 ? mats.left : mats.right;
  }
  quad.userData.signalMaterials = mats;
}

/** A quad's own indicator and reverse lenses (addSignalLamps), kept on its userData as `signalMaterials`. */
interface SignalMats { left: THREE.MeshStandardMaterial; right: THREE.MeshStandardMaterial; reverse: THREE.MeshStandardMaterial }

/** Lights the indicators and the reverse lamp: `left` and `right` are whether each side's lens is lit, `reverse` the reverse lens's 0..1. */
export function setSignalLamps(quad: THREE.Object3D, { left, right, reverse }: { left: boolean; right: boolean; reverse: number }): void {
  const mats: SignalMats | undefined = quad.userData.signalMaterials;
  if (!mats) return;
  const glow = (m: THREE.MeshStandardMaterial, hex: number, level: number) => {
    m.emissive.setHex(level > 0 ? hex : 0x000000);
    m.emissiveIntensity = LENS_GLOW * level;
  };
  glow(mats.left, 0xff8a10, left ? 1 : 0);
  glow(mats.right, 0xff8a10, right ? 1 : 0);
  glow(mats.reverse, 0xf4f8ff, reverse);
}

/**
 * The indicator symbol printed on a stalk's end, the dash's own arrows in an unlit grey: "<- ->" as one symbol (the Tor's lamp) or two
 * separate arrows with a gap (the lamps that come in a pair). Symmetrical, so it reads whichever way up it is seen.
 */
const signalSymbols: Partial<Record<'pair' | 'one', THREE.CanvasTexture>> = {};
function signalSymbol(pair: boolean) {
  const key = pair ? 'pair' : 'one';
  const made = signalSymbols[key];
  if (made) return made;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  // A new canvas always gives a 2D context; the JavaScript threw on the next line without one, as this does, naming it.
  if (!g) throw new TypeError('quadModel: no 2D context for the indicator symbol');
  g.strokeStyle = '#9da1a4';
  g.lineWidth = 11;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const [tail, tip] = pair ? [24, 100] : [8, 100]; // from the middle: a pair's arrows keep apart, the one lamp's nearly touch
  for (const d of [-1, 1]) {
    const x = (v: number) => 128 + d * v;
    g.beginPath();
    g.moveTo(x(tail), 64);
    g.lineTo(x(tip), 64);
    g.moveTo(x(tip - 34), 64 - 32);
    g.lineTo(x(tip), 64);
    g.lineTo(x(tip - 34), 64 + 32);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  signalSymbols[key] = tex;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * The indicator stalk on the left of a steering column (+x in the column's frame), a little behind the wheel, in the column's own
 * material, with the indicator symbol on its end where the driver sees it. `modern` is a chunkier moulded stalk with a wide end; without it
 * a thin round old one with a button on the end. It swings in `poseSignalControls`: down towards the floor for left, up towards the roof for right.
 */
export function addSignalStalk(column: THREE.Object3D, y: number, mat: THREE.Material, { modern = false, symbol = true }: { modern?: boolean; symbol?: boolean } = {}): void {
  const stalk = new THREE.Group();
  stalk.name = 'signalStalk';
  stalk.userData.keep = true;
  // Its swing axis, in the column's frame: the tip (+x) goes up towards the roof when turned about it, however the column is raked.
  stalk.userData.axis = new THREE.Vector3(0, Math.sin(column.rotation.x), Math.cos(column.rotation.x));
  stalk.position.set(0, y, 0); // pivoting on the column's axis, with the arm starting inside the column so it is joined to it
  const plane = new THREE.PlaneGeometry(modern ? 0.04 : 0.026, modern ? 0.02 : 0.013).rotateX(-Math.PI / 2);
  const face = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map: signalSymbol(modern), roughness: 0.7, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  if (modern) {
    rbox(0.12, 0.014, 0.024, 0.006, mat, 0.075, 0, 0, stalk, undefined, 1); // a flat moulded arm
    rbox(0.05, 0.026, 0.034, 0.01, mat, 0.155, 0, 0, stalk, undefined, 1); // and a wide end, with the symbol on its face
    face.position.set(0.155, 0.0136, 0);
  } else {
    tube([0, 0, 0], [0.13, 0, 0], 0.006, mat, stalk, 6);
    add(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 14), mat, stalk).position.set(0.145, 0, 0); // a round button on the end
    face.position.set(0.145, 0.0075, 0);
  }
  if (symbol) stalk.add(face); // (a clean end, no printed symbol, where the texture reads oddly as the stalk swings)
  column.add(stalk);
}

/**
 * The hazard switch: a square red cap in a black plate with a white triangle on it, lit red while the hazards flash. It is built facing
 * +z with the triangle's point up (+y), so the caller turns it to face the driver. `plate` false leaves out the black plate (for a
 * console that has its own surround), `w` and `h` size the cap.
 */
export function addHazardSwitch(
  parent: THREE.Object3D, x: number, y: number, z: number, { plate = true, w = 0.042, h = 0.034 }: { plate?: boolean; w?: number; h?: number } = {},
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hazardSwitch';
  g.userData.keep = true;
  g.position.set(x, y, z);
  // The black plate is in the quads' black plastic. (The JavaScript named a MAT.black there is not, which three would have drawn in its
  // plain white default; every switch so far is built without the plate, so nothing ever showed it.)
  if (plate) rbox(w + 0.014, h + 0.012, 0.008, 0.004, MAT.plastic, 0, 0, 0.004, g);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8c1812, roughness: 0.4, emissive: 0x000000 });
  rbox(w, h, 0.01, 0.004, mat, 0, 0, plate ? 0.011 : 0.005, g);
  const r = Math.min(w, h) * 0.34;
  const tri = add(new THREE.RingGeometry(r * 0.72, r, 3), new THREE.MeshBasicMaterial({ color: 0xf2f2f2, side: THREE.DoubleSide }), g);
  tri.rotation.z = Math.PI / 2; // a vertex up, so the flat edge is at the bottom
  tri.position.z = plate ? 0.0166 : 0.0106;
  g.userData.mat = mat; // found again by poseSignalControls, and kept out of the mud coat
  parent.add(g);
  return g;
}

/** Turns a group built facing +z with +y up (the hazard switch) so it faces along `normal` with its top towards `up` (both in the parent's frame). */
export function faceAlong(group: THREE.Object3D, normal: THREE.Vector3, up: THREE.Vector3): void {
  const z = normal.clone().normalize();
  const x = new THREE.Vector3().crossVectors(up, z).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** Squeezes the left brake lever in (`amount` 0 to 1, eased by the caller) and shows the red catch that holds it once it is nearly there. */
export function poseParkBrake(model: THREE.Object3D, amount: number): void {
  const lever = part(model, 'parkBrakeLever');
  if (!lever) return; // the tractor, UTV and the Tor and the Crag have their own handles
  lever.rotation.y = amount * 0.16;
  const hold = part(model, 'parkBrakeCatch');
  if (hold) hold.visible = amount > 0.85;
}

/** Poses the indicator stalk (down for left, up for right) and flashes the hazard switch red while the hazards flash. */
export function poseSignalControls(model: THREE.Object3D, { mode, lit }: { mode: string | null; lit: boolean }): void {
  const parts: { stalk?: THREE.Object3D; mat?: THREE.MeshStandardMaterial; angle?: number } = (model.userData.signalControls ??= {
    stalk: model.getObjectByName('signalStalk'),
    mat: model.getObjectByName('hazardSwitch')?.userData.mat,
  });
  if (parts.stalk) {
    const target = mode === 'left' ? -0.3 : mode === 'right' ? 0.3 : 0;
    parts.angle = (parts.angle ?? 0) + (target - (parts.angle ?? 0)) * 0.4;
    parts.stalk.quaternion.setFromAxisAngle(parts.stalk.userData.axis, parts.angle);
  }
  if (parts.mat) {
    const on = mode === 'hazard' && lit;
    parts.mat.emissive.setHex(on ? 0xff2a14 : 0x000000);
    parts.mat.emissiveIntensity = on ? LENS_GLOW : 0;
  }
}

/** Lights the tail lamps: level 0..1 (taillightLevel in headlight.js), glowing red against the dark lens they have when off. */
export function setTaillights(quad: THREE.Object3D, level: number): void {
  const mat: THREE.MeshStandardMaterial | undefined = quad.userData.tailMaterial;
  if (!mat) return;
  mat.emissive.setHex(level > 0 ? 0xff1208 : 0x000000);
  mat.emissiveIntensity = LENS_GLOW * level;
  const haloMat: THREE.SpriteMaterial = quad.userData.tailHaloMaterial;
  const halos: THREE.Sprite[] = quad.userData.tailHalos;
  haloMat.opacity = 0.8 * level;
  for (const h of halos) h.visible = level > 0.02;
}

/** How a main beam looks (lightLook in lightSwitch.ts): each part a factor on the usual beam's. */
export interface BeamLook { reach?: number; spread?: number; glare?: number; halo?: number }

/**
 * Lights the headlamps. `look` (lightLook in lightSwitch.ts) stretches the faked beam and its bloom for a main beam; left out, the beam is
 * the usual one.
 */
export function setHeadlights(quad: THREE.Object3D, on: boolean, level = 1, colour = 0xfff2cc, look: BeamLook | null = null): void {
  const lens: THREE.MeshStandardMaterial = quad.userData.lensMaterial;
  const lit = on && level > 0;
  lens.emissive.setHex(lit ? colour : 0x000000);
  lens.emissiveIntensity = on ? LENS_GLOW * level : 0;
  const side: THREE.MeshStandardMaterial | undefined = quad.userData.sideMaterial; // the Tor's sidelamps come on with the headlamps
  if (side) {
    side.emissive.setHex(lit ? 0xfff0d8 : 0x000000);
    side.emissiveIntensity = on ? LENS_GLOW * level : 0;
  }
  const beam: THREE.MeshBasicMaterial | undefined = quad.userData.beamMaterial;
  if (!beam) return;
  const { reach = 1, spread = 1, glare = 1, halo = 1 } = look ?? {};
  beam.color.setHex(colour);
  beam.opacity = lit ? Math.min(1, 0.1 * level * glare) : 0;
  const haloMat: THREE.SpriteMaterial = quad.userData.haloMaterial;
  haloMat.color.setHex(colour);
  haloMat.opacity = lit ? Math.min(1, 0.9 * level) : 0;
  const show = lit && level > 0.02;
  // The halo is a sprite, told by three's own flag rather than its class, as tests/quirks.test.js stands in for both with plain objects.
  const beams: (THREE.Object3D & { isSprite?: boolean })[] = quad.userData.beams;
  for (const o of beams) {
    o.visible = show;
    if (o.isSprite) o.scale.setScalar(0.5 * halo);
    else o.scale.set(spread, spread, reach);
  }
}

// For the mini moto's model (miniMotoModel.ts), which builds on the same parts.
export { MAT, STYLE, add, rbox, tube, pipe, buildHandlebars };
