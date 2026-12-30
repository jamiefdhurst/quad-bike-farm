import * as THREE from 'three';
import { bentTube, lathe, rod, sweepGeometry } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';
import { box, merged, put, strip } from './quadPieces.ts';
import type { Vec3 } from './detail/moulded.ts';
import { buildDash, DASH_PLACE } from './dash.ts';
import { KEY_RING } from './juniorKey.ts';
import { chokeSymbol } from './hornetDetail.ts';
import { decalSheet, type SheetPlace } from './detail/decals.ts';
import { cableGeometry } from '../world/kits/cables.ts';
import { paletteMaterial } from '../world/kits/palette.ts';

// The kids' quad's handlebars and everything on them (#2336), in the bars' own frame, each control off a close photo of the real one: black bars low in
// a two-post clamp, steep up to a crossbar under a fat foam pad and swept out to the ribbed block grips; on the right the cast throttle housing
// with ENGINE STOP, OFF, RUN and OFF let into it, its red knob and the black thumb lever under it; on the left the one lever, silver with a ball
// on its end, on a black perch with its rubber hood, the button that holds it on and the label that says to. The grips are where the game's
// riders hold them, about 30 cm further forward than the real one's come to at our scale.

/** The left half of the bar from the grip's end in to the clamp: the grip's two points are fixed. */
export const JUNIOR_BAR: readonly Vec3[] = [[0.433, 0.1075, -0.055], [0.318, 0.0675, -0.042], [0.184, 0.0420, -0.022], [0.128, -0.0480, -0.014], [0.050, -0.0620, -0.014]];
const TUBE = 0.0145;
/** The crossbar with its pad, from bend to bend. */
export const JUNIOR_CROSS = { x: 0.166, y: 0.0250, z: -0.0180, r: 0.0100, pad: 0.0310, half: 0.122 } as const;
/** How far out the left lever's perch is, and the middle of the throttle's housing. */
export const JUNIOR_PERCH_X = 0.226;
/** The middle of the label along the bar, which runs behind the perch's welded foot. */
const LABEL_X = 0.245;
export const JUNIOR_THUMB = 0.227;

/** How high and how far forward the bar is at `x`. */
export function juniorBarAt(x: number): { y: number; z: number } {
  const ax = Math.abs(x);
  const i = JUNIOR_BAR.findIndex((p, k) => k > 0 && ax >= p[0]);
  const [a, b] = [JUNIOR_BAR[Math.max(1, i) - 1], JUNIOR_BAR[i < 0 ? JUNIOR_BAR.length - 1 : i]];
  const t = a[0] === b[0] ? 0 : (a[0] - ax) / (a[0] - b[0]);
  return { y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t };
}

/** The bar itself, right across. */
export const juniorBar = (): THREE.BufferGeometry => bentTube([...JUNIOR_BAR, ...JUNIOR_BAR.slice().reverse().map(([x, y, z]): Vec3 => [-x, y, z])], TUBE, { bend: 0.040, steps: 3, radial: 8 });

/** A grip, standing on its inner end's fixed point and running up its own y: a deep flange against the controls, rows of raised blocks round it and a fat rounded end. */
export function juniorGrip(): THREE.BufferGeometry {
  const [r, long] = [0.0205, 0.117];
  const parts: THREE.BufferGeometry[] = [lathe([[TUBE, -0.036], [r + 0.0065, -0.036], [r + 0.0060, -0.032], [r + 0.0025, -0.026], [r, -0.019], [r, long - 0.014], [r + 0.0022, long - 0.010], [r + 0.0024, long - 0.003], [r - 0.0040, long + 0.001], [0.001, long + 0.001]], 18)];
  const [from, to] = [-0.016, long - 0.016];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) {
    const deep = (to - from) / 4;
    parts.push(new THREE.CylinderGeometry(r + 0.0022, r + 0.0022, deep - 0.0040, 2, 1, false, (i / 6) * Math.PI * 2 + 0.09, Math.PI / 3 - 0.18).translate(0, from + deep * (k + 0.5), 0));
  }
  return merged(parts);
}

/** The throttle housing's outline, off the photo square on to its face: out along the bar, and up the face. */
const HOUSING: readonly (readonly [number, number])[] = [[-0.040, 0.048], [0.009, 0.053], [0.040, 0.040], [0.0415, -0.007], [0.0455, -0.021], [0.035, -0.043], [0.017, -0.053], [-0.023, -0.043], [-0.038, -0.033], [-0.043, 0.001]];
/** What is printed on the controls: let into the housing's face, and the white label on the left of the bar. */
export const JUNIOR_LETTERING = [
  { kind: 'label', opts: { text: 'ENGINE   STOP|OFF    RUN    OFF|•         •         •', ink: '#3b3e41' } },
  { kind: 'label', opts: { text: 'SET PARKING BRAKE BEFORE|STARTING ENGINE.', ink: '#1a1a1a', ground: '#ecece8' } },
  { kind: 'label', opts: { text: 'OFF', ink: '#d8d8d2' } },
  { kind: 'label', opts: { text: 'ON', ink: '#d8d8d2' } },
] as const;

/** The frame a control's face is drawn in, at a point on the bar: x to the rider's right, y up the face and z out of it, towards the rider's eyes. */
function facing(x: number, y: number, z: number, lean: number): THREE.Matrix4 {
  const out = new THREE.Vector3(0, Math.sin(lean), -Math.cos(lean));
  const right = new THREE.Vector3(-1, 0, 0);
  return new THREE.Matrix4().makeBasis(right, new THREE.Vector3().crossVectors(out, right), out).setPosition(x, y, z);
}

/** A printed piece of the sheet, `wide` metres across, flat at the middle of a frame and a hair off its face. */
function printed(p: SheetPlace, wide: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(wide, wide / p.shape).translate(x, y, z);
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.u[0] + uv.getX(i) * (p.u[1] - p.u[0]), p.v[0] + uv.getY(i) * (p.v[1] - p.v[0]));
  return g;
}

/** The thumb's paddle: a flat plate that widens from the lever's end to a round tip, stood on edge along the grip and curled back towards the rider. */
function thumbPaddle(): THREE.BufferGeometry {
  const half = (u: number) => (u < 0.026 ? 0.0055 + 0.0055 * Math.sin((u / 0.026) * Math.PI / 2) : 0.011 * Math.sqrt(Math.max(0, 1 - ((u - 0.026) / 0.012) ** 2)));
  const us = [0, 0.004, 0.009, 0.014, 0.020, 0.026, 0.031, 0.035, 0.0375];
  const outline = [...us.map((u) => new THREE.Vector2(u, -half(u))), ...us.slice().reverse().map((u) => new THREE.Vector2(u, half(u)))];
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.0028, bevelEnabled: true, bevelThickness: 0.0010, bevelSize: 0.0010, bevelSegments: 1 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 11 * p.getX(i) ** 2);
  g.computeVertexNormals();
  const along = new THREE.Vector3(0.86, -0.38, 0.34).normalize();
  const face = new THREE.Vector3(-0.30, 0.18, 0.93).projectOnPlane(along).normalize();
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(along, new THREE.Vector3().crossVectors(face, along), face).setPosition(0.007, -0.005, 0.002));
}

/** What the bars carry. */
function addJuniorControls(bars: THREE.Object3D, MAT: MatSet): void {
  const C = JUNIOR_CROSS;
  put(rod([-C.x, C.y, C.z], [C.x, C.y, C.z], C.r, 8), MAT.frame, bars, 'crossbar');
  // The clamp: two black posts, split round the bar with a bright domed nut on each half, on a plate at the top of the column.
  put(merged([
    ...[-0.040, 0.040].flatMap((x) => [box(0.030, 0.058, 0.040, x, -0.076, -0.010, 0.006), box(0.030, 0.026, 0.034, x, -0.040, -0.016, 0.007)]),
    box(0.128, 0.016, 0.064, 0, -0.108, -0.002, 0.005), rod([0, -0.134, 0.006], [0, -0.104, 0.000], 0.0210, 10), box(0.050, 0.030, 0.026, 0, -0.090, 0.012, 0.005),
  ]), MAT.plastic, bars, 'clampBlock');
  put(merged([-0.040, 0.040].flatMap((x) => [rod([x, -0.028, -0.018], [x, -0.021, -0.019], 0.0095, 6), new THREE.SphereGeometry(0.0082, 8, 5).translate(x, -0.020, -0.019), rod([x, -0.080, -0.030], [x, -0.080, -0.036], 0.0085, 6)])), MAT.chrome, bars);
  // The foam pad with a strap round it at each end.
  put(merged([
    lathe([[0.012, -C.half], [C.pad - 0.004, -C.half], [C.pad, -C.half + 0.006], [C.pad, C.half - 0.006], [C.pad - 0.004, C.half], [0.012, C.half]], 16).rotateZ(Math.PI / 2).translate(0, C.y, C.z),
    ...[-0.080, 0.080].map((x) => lathe([[C.pad, -0.009], [C.pad + 0.0024, -0.008], [C.pad + 0.0024, 0.008], [C.pad, 0.009]], 16).rotateZ(Math.PI / 2).translate(x, C.y, C.z)),
  ]), MAT.rubber, bars, 'barPad');

  // Right: the throttle's cast housing in its two halves, its screws, the ferrule its cable leaves by, and the thumb lever under it.
  const T = juniorBarAt(JUNIOR_THUMB);
  const F = facing(-JUNIOR_THUMB, T.y - 0.004, T.z - 0.003, 0.80).multiply(new THREE.Matrix4().makeRotationZ(0.19)); // square to the bar, which rises as it goes out
  const half = (from: number, deep: number, grow: number) => new THREE.ExtrudeGeometry(new THREE.Shape(HOUSING.map(([u, v]) => new THREE.Vector2(u * grow, v * grow))), { depth: deep, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelOffset: -0.003, bevelSegments: 1 }).translate(0, 0, from);
  put(merged([half(0.001, 0.020, 1), half(-0.026, 0.024, 0.97), rod([-0.040, -0.020, -0.006], [-0.064, -0.020, -0.010], 0.0110, 8), rod([-0.064, -0.020, -0.010], [-0.076, -0.020, -0.012], 0.0075, 8)]).applyMatrix4(F), MAT.alloy, bars, 'thumbHousing');
  put(merged([[-0.030, 0.040], [0.029, -0.012]].map(([u, v]) => rod([u, v, 0.022], [u, v, 0.029], 0.0080, 12))).applyMatrix4(F), MAT.chrome, bars);
  put(merged([[-0.030, 0.040], [0.029, -0.012]].flatMap(([u, v]) => [box(0.011, 0.0022, 0.0012, u, v, 0.0293, 0.0002), box(0.0022, 0.011, 0.0012, u, v, 0.0293, 0.0002)])).applyMatrix4(F), MAT.rubber, bars);
  const knob = new THREE.Group();
  knob.name = 'killSwitch';
  knob.userData.keep = true;
  knob.applyMatrix4(F.clone().multiply(new THREE.Matrix4().makeTranslation(-0.010, -0.024, 0.024)));
  bars.add(knob);
  const dial = new THREE.Group(); // what turns: its z is out of the face
  dial.name = 'killKnob';
  knob.add(dial);
  put(merged([
    strip(lathe([[0.0245, 0], [0.0245, 0.007], [0.0225, 0.013], [0.0170, 0.017], [0.001, 0.018]], 18).rotateX(Math.PI / 2)),
    box(0.050, 0.0095, 0.012, 0.012, -0.001, 0.0170, 0.003), box(0.0035, 0.012, 0.002, 0, 0.0145, 0.0165, 0.0005),
  ]), paletteMaterial('plastic', { colour: 0xc4574f }), dial);
  // The lever hangs in a frame turned about, so that its own turn (poseThumbThrottle) pushes it forwards and down, under the grip.
  const hung = new THREE.Group();
  hung.userData.keep = true;
  hung.position.set(-(JUNIOR_THUMB + 0.040), T.y - 0.024, T.z - 0.014);
  hung.rotation.y = Math.PI;
  bars.add(hung);
  const lever = new THREE.Group();
  lever.name = 'thumbThrottle';
  lever.userData.keep = true;
  hung.add(lever);
  put(sweepGeometry(new THREE.CatmullRomCurve3([[-0.014, 0.002, -0.002], [0, 0, 0], [0.012, -0.007, 0.006]].map((p) => new THREE.Vector3(...p))).getPoints(5), () => 0.0056, { radial: 8 }), MAT.frame, lever);
  put(thumbPaddle(), MAT.frame, lever, 'thumbPad');

  // Left: the lever on its perch, with the hood over its pivot, the button that holds it on for parking and the label.
  const P = juniorBarAt(JUNIOR_PERCH_X);
  put(merged([
    box(0.030, 0.018, 0.040, JUNIOR_PERCH_X, P.y + 0.012, P.z + 0.022, 0.004),
    // the hood: a fat bean over the pivot, running in to the cable's sleeve
    new THREE.SphereGeometry(0.021, 12, 8).scale(1.5, 0.72, 1).translate(JUNIOR_PERCH_X + 0.004, P.y + 0.020, P.z + 0.046), new THREE.SphereGeometry(0.0165, 10, 7).scale(1.6, 0.75, 0.9).translate(JUNIOR_PERCH_X - 0.028, P.y + 0.020, P.z + 0.048),
    rod([JUNIOR_PERCH_X - 0.040, P.y + 0.020, P.z + 0.048], [JUNIOR_PERCH_X - 0.072, P.y + 0.018, P.z + 0.050], 0.0090, 8),
    // the button, ribbed
    ...[0, 1, 2, 3].map((i) => rod([JUNIOR_PERCH_X - 0.022 - i * 0.007, P.y + 0.012, P.z + 0.022], [JUNIOR_PERCH_X - 0.027 - i * 0.007, P.y + 0.012, P.z + 0.022], 0.0105, 10)), rod([JUNIOR_PERCH_X - 0.012, P.y + 0.012, P.z + 0.022], [JUNIOR_PERCH_X - 0.046, P.y + 0.012, P.z + 0.022], 0.0085, 8),
  ]), MAT.rubber, bars);
  const pivot = new THREE.Group();
  pivot.name = 'parkBrakeLever';
  pivot.userData.keep = true; // it moves
  pivot.position.set(JUNIOR_PERCH_X + 0.010, P.y + 0.018, P.z + 0.046);
  bars.add(pivot);
  const blade = new THREE.CatmullRomCurve3([[0, 0, 0], [0.028, 0.004, 0.004], [0.060, 0.012, -0.006], [0.110, 0.030, -0.012], [0.158, 0.046, -0.014]].map((p) => new THREE.Vector3(...p))).getPoints(10);
  put(merged([sweepGeometry(blade, (t: number) => 0.0088 - 0.0032 * t, { radial: 8 }), new THREE.SphereGeometry(0.0110, 12, 8).translate(0.160, 0.0465, -0.014)]), MAT.alloy, pivot);
  const catchRing = put(rod([JUNIOR_PERCH_X - 0.046, P.y + 0.012, P.z + 0.022], [JUNIOR_PERCH_X - 0.054, P.y + 0.012, P.z + 0.022], 0.0098, 10), paletteMaterial('plastic', { colour: 0xc01818 }), bars, 'parkBrakeCatch'); // the red end that stands out while it is held on
  catchRing.visible = false;

  const print = decalSheet(JUNIOR_LETTERING, 0.5);
  const [engine, label, off, on] = print.places;
  // The label lies along the bar, which rises and sweeps back as it goes out, and faces up at the rider.
  const L = juniorBarAt(LABEL_X);
  const reads = new THREE.Vector3(0.184 - 0.318, 0.0420 - 0.0675, 0.042 - 0.022).normalize();
  const up = new THREE.Vector3(0, Math.sin(0.95), -Math.cos(0.95)).projectOnPlane(reads).normalize();
  const lies = new THREE.Matrix4().makeBasis(reads, new THREE.Vector3().crossVectors(up, reads), up).setPosition(LABEL_X, L.y, L.z);
  const key = DASH_PLACE.asp;
  const face = new THREE.Matrix4().makeTranslation(...key.pos).multiply(new THREE.Matrix4().makeRotationX(key.tilt)).multiply(new THREE.Matrix4().makeRotationY(Math.PI));
  const round = (p: SheetPlace, wide: number, turn: number) => printed(p, wide, 0, (KEY_RING.r + KEY_RING.tumbler) / 2 + 0.0005, -KEY_RING.face + 0.0004).applyMatrix4(new THREE.Matrix4().makeRotationZ(turn)).applyMatrix4(face);
  put(merged2([round(off, 0.034, Math.PI / 4), round(on, 0.034, -Math.PI / 4), printed(engine, 0.062, -0.001, 0.0190, 0.0242).applyMatrix4(F), printed(label, 0.058, 0, 0, TUBE + 0.0012).applyMatrix4(lies)]), print.material, bars, 'controlLettering');

  // The cables: the brake's from the hood and the throttle's from its ferrule, looping ahead of the pad and down by the column.
  const from = new THREE.Vector3(-0.070, -0.020, -0.011).applyMatrix4(F);
  put(cableGeometry([[JUNIOR_PERCH_X - 0.070, P.y + 0.018, P.z + 0.050], [0.110, 0.072, 0.046], [0.056, 0.020, 0.050], [0.030, -0.066, 0.040], [0.024, -0.104, 0.036], [0.015, -0.126, 0.014], [0.012, -0.165, 0.002]], 0.0046, { sag: 0.003, steps: 6, radial: 5 }), MAT.rubber, bars, 'brakeCable');
  put(cableGeometry([[from.x, from.y, from.z], [-0.128, 0.052, 0.040], [-0.066, 0.006, 0.050], [-0.030, -0.070, 0.040], [-0.024, -0.104, 0.036], [-0.015, -0.126, 0.014], [-0.012, -0.165, 0.002]], 0.0040, { sag: 0.003, steps: 6, radial: 5 }), MAT.rubber, bars, 'throttleCable');
}

/** Printed pieces as one mesh, keeping where each is on the sheet. */
function merged2(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const all = gs.map((g) => (g.index ? g.toNonIndexed() : g).attributes[name]);
    out.setAttribute(name, new THREE.Float32BufferAttribute(all.flatMap((a) => Array.from(a.array)), all[0].itemSize));
  }
  return out;
}

/** Turns the red knob: up at RUN with the engine able to run, round to OFF with it not. */
function turnKillKnob(bars: THREE.Object3D, run: boolean): void {
  const dial = bars.getObjectByName('killKnob');
  if (dial) dial.rotation.z = run ? 0 : -0.75;
}

/** The handlebars, with everything the game works on them: grips, key, choke (which hangs on the carb, so the model puts it there) and your hands. */
export function buildJuniorBars(MAT: MatSet): THREE.Group {
  const bars = new THREE.Group();
  bars.name = 'handlebars';
  bars.userData.keep = true;
  put(juniorBar(), MAT.frame, bars);
  const rubber = juniorGrip();
  for (const s of [1, -1]) {
    const grip = put(rubber, MAT.rubber, bars, s > 0 ? 'gripLeft' : 'gripRight');
    const [out, inner] = [new THREE.Vector3(...JUNIOR_BAR[0]), new THREE.Vector3(...JUNIOR_BAR[1])].map((p) => p.multiply(new THREE.Vector3(s, 1, 1)));
    grip.position.copy(inner);
    grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out.sub(inner).normalize());
  }
  addJuniorControls(bars, MAT);
  const dash = buildDash('asp');
  dash.group.position.set(...DASH_PLACE.asp.pos);
  dash.group.rotation.x = DASH_PLACE.asp.tilt;
  dash.group.userData.keep = true;
  bars.add(dash.group);
  const { update } = dash;
  dash.update = (s) => { update(s); turnKillKnob(bars, !!s.keyOn); }; // you turn the key and the red knob together
  turnKillKnob(bars, false);
  bars.userData.dash = dash;
  const choke = new THREE.Group();
  choke.name = 'chokeLever';
  choke.userData.keep = true;
  bars.userData.chokeGroup = choke;
  bars.userData.chokeElsewhere = true;
  // Your hands are never drawn (#201): the group stays empty, as Quad still shows and hides it.
  const hands = new THREE.Group();
  hands.name = 'riderHands';
  hands.userData.keep = true;
  hands.visible = false;
  bars.add(hands);
  return bars;
}

/** The choke's plunger, pulled along its own -y: a steel rod out of the carb with a small black knob, waisted and milled round its rim, and the choke's sign on its end. */
export function juniorChoke(choke: THREE.Object3D, MAT: MatSet): void {
  put(rod([0, -0.004, 0], [0, 0.090, 0], 0.0046, 8), MAT.steel, choke);
  const milled = Array.from({ length: 12 }, (_, i) => new THREE.BoxGeometry(0.0030, 0.0090, 0.0040).translate(0, -0.0135, 0.0162).rotateY((i / 12) * Math.PI * 2));
  put(merged([lathe([[0.001, -0.0190], [0.0145, -0.0190], [0.0165, -0.0175], [0.0165, -0.0095], [0.0140, -0.0080], [0.0095, -0.0020], [0.0095, 0.0040], [0.0125, 0.0060], [0.0125, 0.0080], [0.004, 0.0080]], 18), ...milled]), MAT.plastic, choke, 'chokeKnob');
  const symbol = chokeSymbol(paletteMaterial('plastic', { colour: 0xd8d8d2 }));
  symbol.rotation.x = Math.PI / 2; // its ring faces out of the knob's end
  symbol.position.set(0, -0.0194, 0);
  choke.add(symbol);
}

/** The filler cap: black, with eight deep finger grips and the breather's spout. */
export function juniorCapGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [lathe([[0.040, -0.014], [0.042, 0.000], [0.042, 0.016], [0.036, 0.024], [0.020, 0.026], [0.001, 0.026]], 16)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 4) * Math.PI;
    parts.push(new THREE.BoxGeometry(0.0150, 0.024, 0.0180).rotateY(-a).translate(Math.cos(a) * 0.0405, 0.004, Math.sin(a) * 0.0405));
  }
  parts.push(rod([0, 0.022, 0], [0, 0.036, 0], 0.0080, 8));
  return merged(parts);
}
