import * as THREE from 'three';
import { loftGeometry, mergeStatic, sweepGeometry } from './quadGeometry.ts';
import { treadTyre } from './detail/tread.ts';
import { buildRoadWheel } from './detail/roadWheels.ts';
import { decalMesh } from './detail/decals.ts';
import { buildLamp } from './detail/lamps.ts';
import { buildMirror } from './detail/mirrors.ts';
import { buildGrille, buildWiper, buildDoorHandle } from './detail/fittings.ts';
import { boltsMesh, boltRow } from '../world/kits/fixings.ts';
import { rounded } from './detail/parts.ts';
import { paintSurface } from './detail/paintSurface.ts';
import { chequerPlate } from './trailerParts.ts';
import { OWN_PLATES } from './ownPlates.ts';
import { numberPlate } from '../world/kits/numberPlates.ts';

/** The canvas's 2D context, which a canvas always gives here: one that won't is a browser without canvas drawing. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new TypeError('pickupModel: no 2D context');
  return g;
}

/** A wheel of the layout. */
interface PickupWheel { name: string; x: number; z: number; front: boolean; radius: number }

// After a double-cab four-wheel-drive pickup of the 2010s (no real make: the Drover is Thorne's).
// The vehicle mover's pickup (#1345): it brings a bought vehicle to the farm and takes a sold one away on a tilt-bed trailer (plantTrailerModel.ts), the two
// hitched by transporterModel.ts. Scenery: no spec, nobody drives it, so it has a model and a name in SCENERY_NAMES only. A white double cab with dark glass, a
// load bed under a roll-top tonneau, a towbar with its ball and socket, a light bar on the roof, side steps, and the firm's name and number on both front doors.
// +Z is forward and +X the driver's left; y = 0 is the ground, the origin halfway between the axles.
//
//   pickup
//   ├── bodyRoot                   the body, the bed, the cab, every fitting
//   └── wheel_fl / wheel_fr / wheel_rl / wheel_rr   (each with a 'spin' child)

export const PICKUP_WHEELS = { r: 0.39, w: 0.265, rimR: 0.216, x: 0.78, z: 1.61 }; // 265/65 R17 tyres, a 3.22 m wheelbase and a 1.56 m track
export const PICKUP_LAYOUT: { wheels: PickupWheel[] } = {
  wheels: [
    { name: 'wheel_fl', x: PICKUP_WHEELS.x, z: PICKUP_WHEELS.z, front: true, radius: PICKUP_WHEELS.r },
    { name: 'wheel_fr', x: -PICKUP_WHEELS.x, z: PICKUP_WHEELS.z, front: true, radius: PICKUP_WHEELS.r },
    { name: 'wheel_rl', x: PICKUP_WHEELS.x, z: -PICKUP_WHEELS.z, front: false, radius: PICKUP_WHEELS.r },
    { name: 'wheel_rr', x: -PICKUP_WHEELS.x, z: -PICKUP_WHEELS.z, front: false, radius: PICKUP_WHEELS.r },
  ],
};
/** The centre of the tow ball, where the trailer's coupling sits. */
export const PICKUP_TOWBALL = { x: 0, y: 0.45, z: -2.97 };

/** The firm on the doors: made up, on a number from Ofcom's range kept for drama (01632 960xxx), so it rings nobody. */
export const TRANSPORTER_SIGN = { name: 'DALE', trade: 'VEHICLE MOVEMENTS', line: 'Collection · Delivery · Recovery', phone: '01632 960 418' };

const HALF_W = 0.9; // half the body's width over its flat sides (the flares stand 4 cm proud of them, to 1.88 m over all)
const BEVEL = 0.03; // the extruded panels' rounded edges

const std = (color: THREE.ColorRepresentation, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function add<G extends THREE.BufferGeometry>(geo: G, mat: THREE.Material, parent: THREE.Object3D, name?: string): THREE.Mesh<G, THREE.Material> {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string): THREE.Mesh {
  const m = add(new THREE.BoxGeometry(w, h, d), mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

function cyl(r: number, len: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, axis = 'y', segments = 14, name?: string): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r, r, len, segments);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  const m = add(g, mat, parent, name);
  m.position.set(x, y, z);
  return m;
}

/** The points of an arch over a wheel at `cz` (centre height `cy`, radius `r`) from where it leaves the sill at `y` behind it to where it meets it in front. */
function archPoints(cz: number, cy: number, r: number, y: number, steps = 14): [number, number][] {
  const a0 = Math.asin(Math.max(-1, Math.min(1, (y - cy) / r)));
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI - a0 - ((Math.PI - 2 * a0) * i) / steps;
    out.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

/** A side profile ([[z, y], ...]) pushed across the body `width` wide, its edges rounded: the pickup's slab sides. */
function sideSlab(profile: readonly (readonly number[])[], width: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
  const depth = width - 2 * BEVEL;
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL * 0.6, bevelSegments: 2, curveSegments: 6 })
    .rotateY(-Math.PI / 2)
    .translate(depth / 2, 0, 0);
}

/** The firm's sign for the front doors, drawn once: the name large, the trade under it, the line and the phone number. */
let signTex: THREE.CanvasTexture | null = null;
function signTexture(): THREE.CanvasTexture | null {
  if (signTex || typeof document === 'undefined') return signTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 224;
  const g = context2d(c);
  g.clearRect(0, 0, 512, 224);
  g.textAlign = 'center';
  g.fillStyle = '#1a3a6b';
  g.font = 'bold italic 92px sans-serif';
  g.fillText(TRANSPORTER_SIGN.name, 256, 84, 480);
  g.fillStyle = '#c8261d';
  g.fillRect(40, 100, 432, 6);
  g.fillStyle = '#1a3a6b';
  g.font = 'bold 40px sans-serif';
  g.fillText(TRANSPORTER_SIGN.trade, 256, 146, 480);
  g.font = '26px sans-serif';
  g.fillText(TRANSPORTER_SIGN.line, 256, 182, 480);
  g.font = 'bold 30px sans-serif';
  g.fillText(TRANSPORTER_SIGN.phone, 256, 216, 480);
  signTex = new THREE.CanvasTexture(c);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = 4;
  return signTex;
}

/** The roll-top tonneau's slats: a black ribbed cover, a lighter line at every slat's joint. */
let slatTex: THREE.CanvasTexture | null = null;
function slatTexture(): THREE.CanvasTexture | null {
  if (slatTex || typeof document === 'undefined') return slatTex;
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 64;
  const g = context2d(c);
  g.fillStyle = '#1c1d1f';
  g.fillRect(0, 0, 16, 64);
  for (let y = 0; y < 64; y += 8) {
    g.fillStyle = '#34363a';
    g.fillRect(0, y, 16, 1);
    g.fillStyle = '#0c0c0d';
    g.fillRect(0, y + 1, 16, 1);
  }
  slatTex = new THREE.CanvasTexture(c);
  slatTex.colorSpace = THREE.SRGBColorSpace;
  slatTex.wrapS = slatTex.wrapT = THREE.RepeatWrapping;
  return slatTex;
}

function buildWheel(w: PickupWheel, M: { tyre: THREE.Material; alloy: THREE.Material }): THREE.Group {
  const side = Math.sign(w.x);
  const g = new THREE.Group();
  g.name = w.name;
  g.position.set(w.x, w.radius, w.z);
  const spin = new THREE.Group();
  spin.name = 'spin';
  spin.userData.keep = true;
  g.add(spin);
  add(treadTyre('allTerrain', { radius: PICKUP_WHEELS.r, width: PICKUP_WHEELS.w, rimR: PICKUP_WHEELS.rimR }), M.tyre, spin, 'tyre');
  const rim = buildRoadWheel('alloy', { rimR: PICKUP_WHEELS.rimR, width: PICKUP_WHEELS.w * 0.82, side, nuts: 5, style: 'twin', spokes: 6, mats: { rim: M.alloy } });
  spin.add(rim);
  return g;
}

export function buildPickupModel({ bodyColor = 0xeeeeea, reg = OWN_PLATES.pickup }: { bodyColor?: THREE.ColorRepresentation; reg?: string } = {}): THREE.Group {
  const M = {
    paint: std(bodyColor, 0.35, 0.15, { map: paintSurface('paint') }),
    glass: std(0x1b2226, 0.06, 0.7), // dark tinted glass, nothing seen through it
    trim: std(0x18191b, 0.7), // the black plastic: bumpers, flares, the beltline, the steps
    chassis: std(0x1f2022, 0.75, 0.3),
    alloy: std(0xb5b9bd, 0.3, 0.85),
    chrome: std(0xd8dadc, 0.16, 1),
    tyre: std(0x1c1b1a, 0.95),
    tonneau: std(0xffffff, 0.6, 0.1, { map: slatTexture() }),
    rail: std(0x9ea3a7, 0.35, 0.8),
    amber: std(0xff9a1a, 0.2, 0, { transparent: true, opacity: 0.85 }),
    shut: std(0x0a0a0a, 0.9), // the dark line of a panel's gap
    sign: std(0xffffff, 0.5, 0, { map: signTexture(), transparent: true, alphaTest: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    exhaust: std(0x5c5853, 0.5, 0.6),
  };
  const pickup = new THREE.Group();
  pickup.name = 'pickup';
  const root = new THREE.Group();
  root.name = 'bodyRoot';
  pickup.add(root);
  const W = PICKUP_WHEELS;
  const archR = W.r + 0.08;
  const sill = 0.44;

  // The cab and bonnet: one slab from the cab's back to the nose, the front arch cut out of it.
  const cabProfile = [[-0.86, sill], ...archPoints(W.z, W.r, archR, sill), [2.3, sill], [2.42, 0.56], [2.45, 0.8], [2.42, 0.98], [2.32, 1.06], [1.05, 1.13], [0.98, 1.16], [-0.86, 1.18]];
  add(sideSlab(cabProfile, 2 * HALF_W), M.paint, root, 'cabBody');
  // The bed: its own slab behind a gap, the rear arch cut out of it, covered by the tonneau.
  const bedProfile = [[-0.92, 1.18], [-2.74, 1.18], [-2.74, 0.52], [-2.66, sill], ...archPoints(-W.z, W.r, archR, sill), [-0.92, sill]];
  add(sideSlab(bedProfile, 2 * HALF_W - 0.02), M.paint, root, 'bed');
  // Inside the arches and under it all: the wheel wells' liners between the wheels and the chassis rails, so nothing shows through the arches or the gap.
  box(1.28, 0.62, 5.0, M.chassis, 0, 0.72, -0.15, root, 'wellLiners');
  for (const s of [-1, 1]) box(0.08, 0.16, 5.3, M.chassis, s * 0.46, 0.36, -0.2, root);
  cyl(0.06, 1.4, M.chassis, 0, W.r, -W.z, root, 'x', 12); // the rear axle's tube
  add(new THREE.SphereGeometry(0.15, 14, 10).scale(1, 0.9, 1.1), M.chassis, root).position.set(0.1, W.r, -W.z); // its diff
  cyl(0.05, 1.3, M.chassis, 0, W.r, W.z, root, 'x', 12);

  // The cab's glass: a dark greenhouse on the body's shoulder, the windscreen raked back, then the roof, the pillars and the beltline in paint and black.
  const glass = loftGeometry([
    { z: 1.0, w: 1.64, y0: 1.08, y1: 1.16 },
    { z: 0.3, w: 1.6, y0: 1.08, y1: 1.79 },
    { z: -0.76, w: 1.6, y0: 1.08, y1: 1.8 },
    { z: -0.83, w: 1.58, y0: 1.08, y1: 1.76 },
  ], { segments: 28, exponent: 10 });
  add(glass, M.glass, root, 'glass');
  add(rounded(1.6, 0.05, 1.12, 0.02).translate(0, 1.79, -0.26), M.paint, root, 'roof');
  for (const s of [-1, 1]) {
    const aPillar = add(new THREE.BoxGeometry(0.035, 0.07, 0.98), M.paint, root, 'pillar');
    aPillar.position.set(s * 0.803, 1.47, 0.64);
    aPillar.rotation.x = Math.atan2(0.63, 0.7);
    box(0.035, 0.64, 0.09, M.paint, s * 0.803, 1.47, -0.12, root, 'pillar'); // the B pillar, between the doors
    box(0.035, 0.66, 0.14, M.paint, s * 0.803, 1.46, -0.77, root, 'pillar'); // the C pillar
    box(0.05, 0.035, 1.84, M.trim, s * 0.82, 1.17, 0.07, root, 'beltline'); // the black strip along the bottom of the windows
    // The door's shut lines, front, between and back, and along the sill.
    for (const z of [0.98, -0.08, -0.84]) box(0.006, 0.68, 0.008, M.shut, s * (HALF_W + 0.003), 0.82, z, root, 'shutLine');
    // The door handles, one to a door, in the black of the trim.
    for (const z of [0.42, -0.5]) {
      const h = buildDoorHandle('pull', { mats: { handle: M.trim } });
      h.rotation.y = (s * Math.PI) / 2;
      h.position.set(s * (HALF_W + 0.002), 1.04, z);
      root.add(h);
    }
    // The mirrors on the doors' front corners, and the side step under both doors on two brackets each.
    const mirror = buildMirror('door', { side: s, w: 0.2, h: 0.16, mats: { housing: M.trim } });
    mirror.position.set(s * 0.86, 1.22, 0.86);
    root.add(mirror);
    box(0.14, 0.05, 1.86, M.trim, s * (HALF_W - 0.02), 0.4, 0.06, root, 'sideStep');
    for (const z of [0.7, -0.6]) box(0.1, 0.12, 0.06, M.chassis, s * (HALF_W - 0.08), 0.44, z, root);
    root.add(boltsMesh(boltRow([s * (HALF_W + 0.01), 0.426, 0.9], [s * (HALF_W + 0.01), 0.426, -0.78], 6), [0, 1, 0], M.chrome, { size: 0.008, kind: 'dome', name: 'stepBolts' }));
    // The black flares round both arches, a rolled lip along each.
    for (const cz of [W.z, -W.z]) {
      const pts = archPoints(cz, W.r, archR + 0.02, sill + 0.02, 16).map(([z, y]) => [s * (HALF_W + 0.012), y, z]);
      add(sweepGeometry(pts, 0.03, { radial: 8 }), M.trim, root, 'archFlare');
    }
    // The firm's sign across the front door.
    const sign = add(new THREE.PlaneGeometry(0.84, 0.37), M.sign, root, 'doorSign');
    sign.rotation.y = (s * Math.PI) / 2;
    sign.position.set(s * (HALF_W + 0.002), 0.74, 0.45);
    // A fuel flap on the bed's side, the driver's (right).
    if (s < 0) cyl(0.07, 0.006, M.paint, s * (HALF_W - 0.002), 0.98, -1.05, root, 'x', 18, 'fuelFlap');
  }

  // The nose: the grille with its badge, the headlamps either side, the bumper under them with fog lamps and the front plate, and the tow eye.
  const grille = buildGrille({ w: 1.0, h: 0.26, kind: 'slats', n: 4, mats: { frame: M.chrome, bars: M.trim } });
  grille.position.set(0, 0.87, 2.455);
  root.add(grille);
  const badge = decalMesh('badge', { maker: 'thorne' }, { width: 0.2 });
  badge.position.set(0, 0.87, 2.475);
  root.add(badge);
  for (const s of [-1, 1]) {
    const lamp = buildLamp('rect', { w: 0.28, h: 0.12 });
    lamp.position.set(s * 0.68, 0.9, 2.468); // its lens just proud of the nose's face
    lamp.name = 'headlamp';
    root.add(lamp);
    const fog = buildLamp('round', { r: 0.045 });
    fog.position.set(s * 0.68, 0.56, 2.545); // in the bumper's face
    root.add(fog);
  }
  add(rounded(1.9, 0.26, 0.18, 0.05).translate(0, 0.58, 2.44), M.trim, root, 'bumperFront');
  const front = numberPlate(reg, { end: 'front' });
  front.position.set(0, 0.6, 2.535);
  root.add(front);
  const bonnetLine = box(1.7, 0.006, 0.008, M.shut, 0, 1.075, 2.25, root, 'shutLine');
  bonnetLine.rotation.x = 0.05;
  // The wipers parked at the foot of the screen.
  for (const s of [-1, 1]) {
    const wiper = buildWiper({ len: 0.5 });
    wiper.rotation.x = -Math.atan2(0.7, 0.63);
    wiper.position.set(s * 0.6 - 0.25, 1.2, 0.95);
    root.add(wiper);
  }

  // The roof's light bar: a black base on two feet with an amber lens at each end and the middle, the "beacon" a vehicle mover runs on the road.
  const bar = new THREE.Group();
  bar.name = 'beacon';
  bar.position.set(0, 1.83, -0.05);
  root.add(bar);
  add(rounded(1.0, 0.05, 0.2, 0.015), M.trim, bar, 'beaconBase');
  for (const x of [-0.36, 0, 0.36]) add(rounded(x ? 0.22 : 0.18, 0.08, 0.17, 0.03).translate(x, 0.06, 0), M.amber, bar, 'lens');
  for (const s of [-1, 1]) box(0.06, 0.035, 0.18, M.trim, s * 0.4, -0.04, 0, bar, 'beaconFoot');

  // The tonneau: a roll-top cover over the bed in black slats, in its aluminium side rails, with the canister it rolls into at the bed's front.
  const tonneau = add(new THREE.BoxGeometry(1.66, 0.025, 1.68), M.tonneau, root, 'tonneau');
  tonneau.position.set(0, 1.205, -1.88);
  const uv = tonneau.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 12);
  for (const s of [-1, 1]) box(0.06, 0.05, 1.8, M.rail, s * 0.84, 1.205, -1.84, root, 'tonneauRail');
  add(rounded(1.72, 0.14, 0.2, 0.05).translate(0, 1.24, -0.98), M.trim, root, 'tonneauCanister');

  // The back: the tailgate's shut line and handle, the tail lamps up its corners, the plate, the step bumper with chequer plate on top, the towbar.
  for (const s of [-1, 1]) {
    const tail = buildLamp('tail', { w: 0.1, h: 0.3 });
    tail.rotation.y = Math.PI;
    tail.position.set(s * 0.85, 0.93, -2.776);
    tail.name = 'lamp_tail';
    root.add(tail);
    box(0.008, 0.62, 0.006, M.shut, s * 0.77, 0.86, -2.769, root, 'shutLine');
  }
  box(1.54, 0.008, 0.006, M.shut, 0, 0.56, -2.769, root, 'shutLine');
  const gateHandle = buildDoorHandle('pull', { mats: { handle: M.trim } });
  gateHandle.rotation.y = Math.PI;
  gateHandle.position.set(0, 1.08, -2.768);
  root.add(gateHandle);
  const rearBadge = decalMesh('badge', { maker: 'thorne', model: 'Drover' }, { width: 0.26 });
  rearBadge.rotation.y = Math.PI;
  rearBadge.position.set(0.45, 0.95, -2.768);
  root.add(rearBadge);
  const rear = numberPlate(reg, { end: 'rear' });
  rear.position.set(0, 0.69, -2.77);
  rear.rotation.y = Math.PI;
  root.add(rear);
  add(rounded(1.8, 0.16, 0.18, 0.04).translate(0, 0.5, -2.8), M.trim, root, 'bumperRear');
  const step = add(new THREE.PlaneGeometry(0.5, 0.12).rotateX(-Math.PI / 2), chequerPlate(), root, 'bumperStep');
  step.position.set(0, 0.585, -2.81); // 5 mm over the bumper's top, so the two don't fight
  // The towbar: a square receiver under the bumper, the neck up to the ball, and the seven-pin socket on its plate beside it.
  box(0.07, 0.07, 0.42, M.chassis, 0, 0.36, -2.78, root, 'towbar');
  add(sweepGeometry([[0, 0.36, -2.98], [0, 0.39, -3.0], [0, PICKUP_TOWBALL.y - 0.03, PICKUP_TOWBALL.z]], 0.018, { radial: 10 }), M.chassis, root, 'towNeck');
  add(new THREE.SphereGeometry(0.025, 14, 10), M.chrome, root, 'towBall').position.set(PICKUP_TOWBALL.x, PICKUP_TOWBALL.y, PICKUP_TOWBALL.z);
  box(0.09, 0.08, 0.01, M.chassis, 0.14, 0.38, -2.96, root);
  cyl(0.032, 0.05, M.trim, 0.14, 0.38, -2.985, root, 'z', 14, 'towSocket');
  // The exhaust tailpipe under the back on the right.
  add(sweepGeometry([[-0.5, 0.3, -1.0], [-0.55, 0.3, -2.4], [-0.62, 0.3, -2.72]], 0.03, { radial: 10 }), M.exhaust, root, 'exhaust');

  mergeStatic(root);
  for (const w of PICKUP_LAYOUT.wheels) pickup.add(buildWheel(w, M));
  pickup.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return pickup;
}
