import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, merged, put } from './quadPieces.ts';
import { bentTube, rod } from './quadGeometry.ts';
import { along, boltHead, plate, printed, roundedOutline, turned } from './barPieces.ts';
import { keepGroup } from './detail/parts.ts';
import { boxUv } from './engineBay.ts';
import { type YakMats } from './yakPanels.ts';
import { type YakSheet } from './yakCab.ts';
import { YAK_DASH_SECTION, YAK_FLOOR } from './yakBody.ts';

// The Yak's dash and everything on it that works (#2344), after a photo of the real one's from its seat, the other way round as this one is driven from the right: a
// moulded band along the top with the light and bed switches and the hazard's in it, a lidded pocket either end below, and a black plate let in between them with the
// drive and range levers in their gates and a big round knob each for four-wheel drive and the differential. The column with its two-spoked wheel, the pedals and the
// hand brake with its bellows are here too. What moves is named, and posed by utvModel.ts.

/** A new canvas's 2D context: there always is one, and the JavaScript threw on the next line without it, as this does, naming it. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new TypeError('utvModel: no 2D context to draw on');
  return g;
}

/** A flat printed label: a canvas drawn once, w by h metres. */
function decal(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, { px = 400 } = {}) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * px);
  c.height = Math.round(h * px);
  const g = context2d(c);
  g.scale(px, px);
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function text(g: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, colour: string, { align = 'center', weight = 'bold' }: { align?: CanvasTextAlign; weight?: string } = {}) {
  // Drawn at the real pixel size: the decals draw in metres under a big scale, and a font a fraction of a pixel high is dropped by some
  // browsers (Firefox), which left the console's legend blank.
  const k = g.getTransform().a;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = colour;
  g.font = `${weight} ${size * k}px Helvetica, Arial, sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(str, x * k, y * k);
  g.restore();
}


// The symbols on the switches and beside the two knobs. Each is drawn on a small canvas (in 0..1 across the cap) and redrawn only when what it shows changes.
/** What a rocker's symbol shows: on or off, or for the lights 'off', 'low' or 'high'. */
export type IconState = boolean | string;
export type IconKind = 'fourWd' | 'lock' | 'lights' | 'tip';
/** A rocker's symbol: its plane, and `set` to redraw it for a state. */
export interface Icon { mesh: THREE.Mesh; set(state: IconState): void }
const ICONS: Record<IconKind, (g: CanvasRenderingContext2D, state: IconState) => void> = {
  // Four wheels with their axles: the rear one always, the front one and the drive shaft to it once 4WD is in.
  fourWd: (g, on) => {
    const c = on ? GREEN : OFF;
    g.fillStyle = '#c8c8c8';
    for (const x of [0.12, 0.72]) g.fillRect(x, 0.6, 0.16, 0.26);
    g.fillRect(0.2, 0.72, 0.6, 0.04);
    g.fillStyle = c;
    for (const x of [0.12, 0.72]) g.fillRect(x, 0.14, 0.16, 0.26);
    g.fillRect(0.2, 0.26, 0.6, 0.04);
    g.fillRect(0.48, 0.3, 0.04, 0.44);
  },
  // Two wheels on one axle with the differential between them, and the lock bars across it when locked.
  lock: (g, on) => {
    const c = on ? AMBER : OFF;
    g.fillStyle = '#c8c8c8';
    for (const x of [0.06, 0.78]) g.fillRect(x, 0.3, 0.16, 0.4);
    g.fillRect(0.2, 0.47, 0.6, 0.06);
    g.strokeStyle = c;
    g.fillStyle = '#101112';
    g.lineWidth = 0.05;
    g.beginPath();
    g.arc(0.5, 0.5, 0.17, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (on) {
      g.fillStyle = c;
      g.fillRect(0.33, 0.46, 0.34, 0.08);
    }
  },
  // A headlamp with its beams: slanting down for dipped, level for main beam, dull when off.
  lights: (g, mode) => {
    const c = mode === 'high' ? BLUE : mode === 'low' ? GREEN : OFF;
    g.strokeStyle = c;
    g.fillStyle = c;
    g.lineWidth = 0.05;
    g.beginPath();
    g.arc(0.38, 0.5, 0.2, -Math.PI / 2, Math.PI / 2);
    g.closePath();
    g.stroke();
    if (mode !== 'off') g.fill();
    g.fillStyle = c;
    for (let i = 0; i < 3; i++) {
      const y = 0.32 + i * 0.18;
      g.beginPath();
      g.moveTo(0.64, y);
      g.lineTo(0.94, y + (mode === 'high' ? 0 : 0.08));
      g.lineWidth = 0.05;
      g.stroke();
    }
  },
  // A tipping bed on its hinge with an arrow up, lit when the bed is raised.
  tip: (g, on) => {
    const c = on ? AMBER : OFF;
    g.fillStyle = '#c8c8c8';
    g.fillRect(0.1, 0.72, 0.8, 0.07);
    g.save();
    g.translate(0.9, 0.72);
    g.rotate(-0.5);
    g.fillStyle = c;
    g.fillRect(-0.7, -0.22, 0.7, 0.2);
    g.fillRect(-0.7, -0.22, 0.07, 0.34);
    g.restore();
    g.strokeStyle = c;
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(0.22, 0.4);
    g.lineTo(0.22, 0.12);
    g.moveTo(0.12, 0.22);
    g.lineTo(0.22, 0.1);
    g.lineTo(0.32, 0.22);
    g.stroke();
  },
};

/** A symbol on a flat plane, redrawn through `set(state)` when the state changes. */
function icon(kind: IconKind, w: number, h: number, look: THREE.MeshBasicMaterial): Icon {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 112;
  const g = context2d(c);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), look.clone());
  mesh.material.map = tex;
  mesh.rotation.y = Math.PI; // looking out of the pod, towards the driver
  let shown: IconState | undefined;
  const set = (state: IconState) => {
    if (state === shown) return;
    shown = state;
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.scale(c.width, c.height);
    ICONS[kind](g, state);
    g.restore();
    tex.needsUpdate = true;
  };
  set(kind === 'lights' ? 'off' : false);
  return { mesh, set };
}


// The dash -------------------------------------------------------------------------

/** Where the plate between the pockets is: the controls' own frame, +x the driver's left, +y up and -z out of it towards the driver. */
const POD = { x: 0.0, y: 0.955, z: 0.498, w: 0.272, h: 0.112 };
/** How far out of the plate the band above it stands: the switches in the band are in its face. */
const BAND = { y: 0.107, z: -0.0205 };
const CTRL = {
  gear: { x: -0.098, y: 0.004 }, // F at the top, N, R at the bottom
  range: { x: -0.036, y: 0.004 }, // H at the top, L at the bottom (#919)
  fourWd: { x: 0.022, y: -0.010 }, // a round knob each, up for two-wheel drive and unlocked, down for four and locked
  lock: { x: 0.092, y: -0.010 },
};
const SWITCH = { lights: -0.092, tip: -0.040, hazard: 0.012 }; // along the band
const CAP = { w: 0.026, h: 0.030 };
const OFF = '#6a6d70'; // an unlit symbol
const GREEN = '#6fe08a';
const BLUE = '#5ab0ff';
const AMBER = '#ffb52e';

/** What is printed on the plate: the two gates' letters and which way each knob goes. */
function podLegend(g: CanvasRenderingContext2D, w: number, h: number) {
  const px = (x: number) => w / 2 - x; // the picture's right is the driver's right, which is -x
  const py = (y: number) => h / 2 - y;
  g.fillStyle = '#121314';
  g.fillRect(0, 0, w, h);
  const word = (str: string, x: number, y: number, size = 0.0075, ink = '#e9e9e9') => text(g, str, px(x), py(y), size, ink);
  const { gear, range, fourWd, lock } = CTRL;
  word('F', gear.x - 0.0275, gear.y + 0.026, 0.0115);
  word('N', gear.x - 0.0275, gear.y, 0.0115);
  word('R', gear.x - 0.0275, gear.y - 0.026, 0.0115, '#ff7a5a');
  word('H', range.x - 0.020, range.y + 0.018, 0.0115);
  word('L', range.x - 0.020, range.y - 0.018, 0.0115, '#f1c40f');
  word('DRIVE', gear.x, -0.0425, 0.0065);
  word('RANGE', range.x, -0.0425, 0.0065);
  const arrow = (x: number, y: number, s: number) => {
    g.fillStyle = '#e9e9e9';
    g.beginPath();
    g.moveTo(px(x), py(y + s * 0.0035));
    g.lineTo(px(x - 0.0035), py(y - s * 0.003));
    g.lineTo(px(x + 0.0035), py(y - s * 0.003));
    g.fill();
  };
  // Over each knob, where a driver sees it past the knob: what it does, and which way each way is.
  word('4WD', fourWd.x - 0.006, 0.044, 0.0085);
  word('DIFF LOCK', lock.x, 0.044, 0.0075);
  for (const [at, up, down] of [[fourWd, '2', '4'], [lock, 'OFF', 'ON']] as const) {
    word(up, at.x + 0.020, 0.0315, 0.0075);
    arrow(at.x + 0.008, 0.0315, 1);
    arrow(at.x - 0.001, 0.0315, -1);
    word(down, at.x - 0.012, 0.0315, 0.0075);
  }
}

/** A lever in its gate: a stalk out of the plate that bends up to a round knob on its end. */
function stalkLever(name: string, stalkName: string, knobName: string, M: YakMats, long: number, r: number): THREE.Group {
  const g = keepGroup(name);
  put(merged([bentTube([[0, 0, 0.010], [0, 0, -long * 0.55], [0, 0.006, -long]], 0.0048, { bend: 0.012, steps: 3, radial: 8 })]), M.steel, g, stalkName);
  put(turned([0, 0.005, -long + 0.004], [0, 0.0085, -long - 1], [[0.0055, 0], [0.0075, 0.003], [r * 0.8, 0.007], [r, 0.013], [r * 0.98, 0.021], [r * 0.72, 0.027], [0.0005, 0.029]], 18), M.knob, g, knobName);
  return g;
}

/** A knob you push up or pull down: a steel stem through a slot, a rubber washer and a wide flat black knob with a screw in its middle. */
function roundKnob(name: string, M: YakMats): THREE.Group {
  const g = keepGroup(name);
  put(merged([rod([0, 0, 0.012], [0, 0, -0.044], 0.0065, 10), boltHead([0, 0, -0.0636], [0, 0, -0.0652], 0.0035)]), M.steel, g);
  put(turned([0, 0, -0.030], [0, 0, -1], [[0.007, 0], [0.013, 0.001], [0.013, 0.006], [0.0105, 0.008], [0.0225, 0.0115], [0.0245, 0.014], [0.0245, 0.029], [0.0225, 0.0325], [0.006, 0.0335], [0.0055, 0.0325], [0.0005, 0.0325]], 24), M.knob, g);
  return g;
}

function buildConsole(root: THREE.Object3D, M: YakMats): void {
  const pod = new THREE.Group();
  pod.name = 'consolePod';
  pod.position.set(POD.x, POD.y, POD.z);
  root.add(pod);
  const { gear, range, fourWd, lock } = CTRL;
  // The printed plate, let in with a lip round it, and each control's gate or slot on it.
  const face = put(new THREE.PlaneGeometry(POD.w, POD.h).rotateY(Math.PI), paintedPlate(decal(POD.w, POD.h, podLegend, { px: 2600 }), M), pod);
  face.position.z = -0.003;
  const lip = (w: number, h: number, t: number) => [box(w, t, 0.012, 0, h / 2, 0, 0.003), box(w, t, 0.012, 0, -h / 2, 0, 0.003), box(t, h, 0.012, w / 2, 0, 0, 0.003), box(t, h, 0.012, -w / 2, 0, 0, 0.003)];
  put(merged([...lip(POD.w + 0.004, POD.h + 0.004, 0.008), ...[fourWd, lock].flatMap(({ x, y }) => [turned([x, y, -0.003], [x, y, -1], [[0.016, 0], [0.016, 0.003], [0.012, 0.0045], [0.008, 0.0045]], 18)])]), M.plastic, pod);
  const gate = (at: { x: number; y: number }, h: number, notches: number[], name: string) => put(merged([
    ...[1, -1].map((s) => box(0.004, h, 0.004, at.x + s * 0.0095, at.y, -0.005, 0.001)), ...[1, -1].map((s) => box(0.023, 0.004, 0.004, at.x, at.y + (s * h) / 2, -0.005, 0.001)), ...notches.map((dy) => box(0.017, 0.0022, 0.0035, at.x, at.y + dy, -0.0045, 0.0005)),
  ]), M.steel, pod, name);
  gate(gear, 0.076, [-0.013, 0.013], 'gearGate');
  gate(range, 0.054, [0], 'rangeGate');
  put(merged([box(0.017, 0.074, 0.001, gear.x, gear.y, -0.0036), box(0.017, 0.052, 0.001, range.x, range.y, -0.0036), box(0.013, 0.040, 0.001, fourWd.x, fourWd.y, -0.0078), box(0.013, 0.040, 0.001, lock.x, lock.y, -0.0078)]), M.floor, pod);
  const lever = stalkLever('driveLever', 'driveStalk', 'driveKnob', M, 0.058, 0.0175);
  lever.position.set(gear.x, gear.y, 0);
  const low = stalkLever('rangeLever', 'rangeStalk', 'rangeKnob', M, 0.046, 0.0145);
  low.position.set(range.x, range.y, 0);
  const four = roundKnob('utv_fourWd', M);
  four.position.set(fourWd.x, fourWd.y, 0);
  const diff = roundKnob('utv_lock', M);
  diff.position.set(lock.x, lock.y, 0);
  pod.add(lever, low, four, diff);
  // Each knob's own symbol, lit while it is in, on the driver's side of it.
  const icons: Partial<Record<IconKind, Icon>> = {};
  for (const [kind, at] of [['fourWd', fourWd], ['lock', lock]] as const) {
    const sym = icon(kind, 0.0145, 0.0170, M.lit);
    sym.mesh.position.set(at.x - 0.0335, 0.012, -0.0042);
    pod.add(sym.mesh);
    icons[kind] = sym;
  }
  // The two rockers in the band above, each in its surround with its symbol on the cap, and the red hazard switch beside them.
  const surround = (x: number) => [box(CAP.w + 0.008, 0.004, 0.006, x, BAND.y + CAP.h / 2 + 0.002, BAND.z - 0.001, 0.001), box(CAP.w + 0.008, 0.004, 0.006, x, BAND.y - CAP.h / 2 - 0.002, BAND.z - 0.001, 0.001), ...[1, -1].map((s) => box(0.004, CAP.h + 0.008, 0.006, x + s * (CAP.w / 2 + 0.002), BAND.y, BAND.z - 0.001, 0.001))];
  put(merged(Object.values(SWITCH).flatMap(surround)), M.dark, pod);
  for (const kind of ['lights', 'tip'] as const) {
    const g = keepGroup(`utv_${kind}`);
    g.position.set(SWITCH[kind], BAND.y, BAND.z);
    put(plate([[-CAP.h / 2, 0.004], [CAP.h / 2, 0.004], [CAP.h / 2, -0.0052], [0, -0.0035], [-CAP.h / 2, -0.0052]], -CAP.w / 2, CAP.w, 0.0007).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))), M.knob, g);
    const sym = icon(kind, CAP.w * 0.8, CAP.h * 0.8, M.lit);
    sym.mesh.position.z = -0.0056;
    g.add(sym.mesh);
    icons[kind] = sym;
    pod.add(g);
  }
  pod.userData.icons = icons;
  const hazard = keepGroup('hazardSwitch');
  hazard.position.set(SWITCH.hazard, BAND.y, BAND.z);
  const lit = M.red.clone(); // lit on its own while the hazards flash
  put(box(CAP.w, CAP.h, 0.010, 0, 0, -0.002, 0.002), lit, hazard);
  put(new THREE.RingGeometry(0.0062, 0.0088, 3).rotateZ(Math.PI / 2).rotateY(Math.PI).translate(0, -0.001, -0.0074), M.reflector, hazard);
  hazard.userData.mat = lit; // found again by poseSignalControls, and kept out of the mud coat
  pod.add(hazard);
}

/** The plate's print, on the badge's sort of vinyl. */
function paintedPlate(map: THREE.Texture, M: YakMats): THREE.MeshStandardMaterial {
  const m = M.print.clone();
  m.map = map;
  return m;
}

/** The dash across the cab, its two pockets' lids, the stickers on the left one and the controls between them. */
export function addYakDash(root: THREE.Object3D, M: YakMats, sheet: YakSheet): void {
  put(boxUv(toCreasedNormals(along(YAK_DASH_SECTION, -0.655, 0.655, 0.005), 0.55)), M.dash, root, 'dashPanel');
  const lid = (x: number, w: number): THREE.BufferGeometry => merged([
    plate(roundedOutline(w, 0.100, 0.010, 2, [x, 0.960]), 0.4855, 0.012, 0.003), box(w - 0.03, 0.006, 0.006, x, 0.921, 0.484, 0.002),
  ]);
  const pull = (x: number): THREE.BufferGeometry => merged([box(0.105, 0.026, 0.004, x, 0.985, 0.4845, 0.002), box(0.088, 0.010, 0.012, x, 0.991, 0.479, 0.003)]);
  put(lid(0.392, 0.43), M.dash, root, 'gloveboxLid');
  put(pull(0.40), M.dark, root, 'gloveboxHandle');
  put(merged([lid(-0.392, 0.43), box(0.02, 0.112, 0.016, 0.158, 0.960, 0.491, 0.003), box(0.02, 0.112, 0.016, -0.158, 0.960, 0.491, 0.003)]), M.dash, root);
  put(pull(-0.52), M.dark, root);
  put(printed(sheet.warning, 0.098, 0, 0, 0).rotateY(Math.PI).translate(0.275, 0.957, 0.4848), sheet.material, root, 'gloveboxWarning').userData.wearNookMax = 0.12;
  // A blanked socket and its cap at the left of the band, and the screws along it.
  put(merged([turned([0.33, 1.066, 0.4785], [0.33, 1.066, -1], [[0.018, 0], [0.018, 0.003], [0.0145, 0.005], [0.0145, 0.009], [0.012, 0.011], [0.0005, 0.011]], 18), ...[0.62, -0.62, 0.17, -0.17].map((x) => boltHead([x, 1.036, 0.4785], [x, 1.036, 0.4755], 0.005))]), M.dark, root);
  buildConsole(root, M);
}

// The column, the pedals and the hand brake ----------------------------------------------

/** The steering column, raked back to the driver, with the wheel on its end (`handlebars`, which turns about it), the signal stalk and the horn's button. */
export function addYakColumn(root: THREE.Object3D, M: YakMats, sheet: YakSheet): void {
  const column = keepGroup('steeringColumn');
  column.position.set(-0.34, 0.84, 0.5);
  column.rotation.x = -0.95;
  root.add(column);
  put(merged([rod([0, -0.16, 0], [0, 0.44, 0], 0.019, 12), box(0.10, 0.03, 0.06, 0, -0.02, 0.03, 0.004)]), M.steel, column);
  put(merged([turned([0, 0.06, 0], [0, 1, 0], [[0.024, 0], [0.036, 0.004], [0.038, 0.05], [0.034, 0.18], [0.036, 0.245], [0.036, 0.29], [0.029, 0.312], [0.027, 0.36], [0.0005, 0.36]], 18)]), M.plastic, column); // the shroud, up to the wheel's boss
  put(turned([0, -0.150, 0], [0, 1, 0], [[0.052, 0], [0.050, 0.030], [0.040, 0.036], [0.042, 0.046], [0.033, 0.054], [0.035, 0.064], [0.026, 0.074], [0.0195, 0.080]], 18), M.rubber, column); // its boot, where it goes through the toe board
  const stalk = keepGroup('signalStalk');
  stalk.userData.axis = new THREE.Vector3(0, Math.sin(column.rotation.x), Math.cos(column.rotation.x)); // the tip goes up towards the roof about it, however the column is raked
  stalk.position.set(0, 0.325, 0);
  put(merged([bentTube([[0.02, 0, 0], [0.07, 0.002, 0], [0.118, 0.012, 0]], 0.0052, { bend: 0.03, steps: 3, radial: 8 }), turned([0.112, 0.0105, 0], [1.112, 0.18, 0], [[0.0052, 0], [0.0085, 0.004], [0.0095, 0.012], [0.0095, 0.050], [0.008, 0.055], [0.0005, 0.056]], 12)]), M.knob, stalk);
  column.add(stalk);

  const wheel = keepGroup('handlebars');
  wheel.position.set(0, 0.46, 0);
  column.add(wheel);
  // A thick rim, and one broad moulding across it: two arms falling from the boss to the rim either side, arched under.
  const half: [number, number][] = [[0, 0.050], [0.040, 0.046], [0.085, 0.022], [0.140, -0.010], [0.184, -0.026], [0.181, -0.062], [0.165, -0.094], [0.140, -0.088], [0.105, -0.066], [0.060, -0.052], [0, -0.048]];
  const outline = [...half, ...half.slice(1, -1).reverse().map(([x, z]): [number, number] => [-x, z])];
  const spokes = plate(outline, -0.006, 0.013, 0.0035).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)));
  const p = spokes.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - 0.018 * (1 - Math.min(1, Math.abs(p.getX(i)) / 0.17) ** 2)); // dished to its boss
  spokes.computeVertexNormals();
  put(merged([new THREE.TorusGeometry(0.19, 0.0165, 12, 44).rotateX(Math.PI / 2), spokes, turned([0, -0.05, 0], [0, 1, 0], [[0.030, 0], [0.034, 0.012], [0.058, 0.026], [0.060, 0.034], [0.056, 0.0385], [0.0005, 0.0385]], 24)]), M.plastic, wheel);
  const horn = put(turned([0, -0.016, 0], [0, 1, 0], [[0.042, 0], [0.042, 0.010], [0.039, 0.0145], [0.030, 0.0165], [0.0005, 0.0170]], 24), M.dark, wheel, 'hornPad'); // sinks while it sounds
  const name = printed(sheet.badge, 0.062, 0, 0, 0).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.0018, 0); // reading up the wheel to the driver
  put(name, sheet.material, horn, 'wheelBadge').userData.wearNookMax = 0.12;
  for (const side of [1, -1]) {
    const grip = new THREE.Object3D();
    grip.name = side > 0 ? 'gripLeft' : 'gripRight';
    grip.userData.keep = true;
    grip.position.set(side * 0.19, 0, 0);
    wheel.add(grip);
  }
  const hands = keepGroup('riderHands'); // your own arms aren't drawn: Quad just expects the group
  hands.visible = false;
  wheel.add(hands);
}

export function addYakPedals(root: THREE.Object3D, M: YakMats): void {
  const F = YAK_FLOOR;
  // The brake, a wide studded steel pad on its arm, and right of it the tall black accelerator, hinged at its foot (the driver's right is -x).
  const pad = merged([box(0.105, 0.008, 0.075, 0, 0, 0, 0.002), ...[-0.034, 0, 0.034].flatMap((x) => [-0.02, 0.02].map((z) => turned([x, 0.0035, z], [x, 1, z], [[0.0095, 0], [0.0085, 0.004], [0.0055, 0.0045]], 9)))]);
  put(merged([pad.rotateX(-1.02).translate(-0.285, F + 0.105, 0.475), bentTube([[-0.285, F + 0.103, 0.482], [-0.285, F + 0.14, 0.55], [-0.285, 0.80, 0.625]], 0.009, { bend: 0.05, steps: 3, radial: 8 })]), M.steel, root, 'brakePedal');
  put(rod([-0.425, F + 0.078, 0.498], [-0.425, F + 0.085, 0.60], 0.007, 8), M.steel, root);
  put(merged([box(0.056, 0.012, 0.155, 0, 0, 0, 0.004), ...[-0.05, -0.025, 0, 0.025, 0.05].map((z) => box(0.044, 0.004, 0.006, 0, 0.007, z, 0.001))]).rotateX(-0.95).translate(-0.425, F + 0.078, 0.495), M.plastic, root, 'accelerator');
}

/** The hand brake beside the driver's seat: a flat black lever with a button in its grip's end, out of a rubber bellows on the seat's box. */
export function addYakHandbrake(root: THREE.Object3D, M: YakMats): void {
  put(merged([box(0.052, 0.014, 0.14, -0.62, 0.556, -0.17, 0.003), box(0.008, 0.04, 0.05, -0.605, 0.575, -0.2, 0.002)]), M.steel, root, 'handbrakeBracket');
  const lever = keepGroup('parkBrakeLever');
  lever.position.set(-0.62, 0.575, -0.2);
  put(merged([box(0.010, 0.020, 0.16, 0, 0, 0.08, 0.002), turned([0, 0, 0.135], [0, 0, 1], [[0.0005, 0], [0.012, 0.001], [0.0145, 0.008], [0.0135, 0.04], [0.0145, 0.08], [0.0155, 0.112], [0.012, 0.120], [0.0005, 0.121]], 12)]), M.plastic, lever, 'handbrakeLever');
  put(rod([0, 0, 0.250], [0, 0, 0.268], 0.0065, 10), M.steel, lever, 'handbrakeButton');
  root.add(lever);
  // The bellows: a wedge of ribs fanned up from the back, the lever coming out of its front.
  const ribs = [0, 1, 2, 3, 4, 5, 6].map((i) => box(i % 2 ? 0.044 : 0.056, 0.012, 0.142 - i * 0.004, 0, 0, 0.066, 0.003).rotateX(-i * 0.078).translate(-0.62, 0.566, -0.228));
  put(merged(ribs), M.rubber, root, 'handbrakeBoot');
}

/**
 * The instruments' housing, about the middle of the cluster's own drawing (dash.ts buildUtv: 1 unit a millimetre, +x to the driver's left): a block with an arched
 * top set in the dash's band, and a rim standing proud round its face to shade it.
 */
export function yakBinnacle(ox: number, oy: number): THREE.BufferGeometry {
  const outline = (inn: number): THREE.Vector2[] => {
    const arch = Array.from({ length: 13 }, (_, i) => { const k = i / 12; return [26 + inn + (312 - inn * 2) * k, 4 + inn - 24 * Math.sin(Math.PI * k) ** 0.8]; });
    return [[26 + inn, 118 - inn], ...arch, [338 - inn, 118 - inn], [330 - inn, 126 - inn], [34 + inn, 126 - inn]].map(([x, y]) => new THREE.Vector2(-(x - ox) * 0.001, -(y - oy) * 0.001));
  };
  const block = new THREE.ExtrudeGeometry(new THREE.Shape(outline(1)), { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.034);
  const rim = new THREE.Shape(outline(1.5));
  rim.holes.push(new THREE.Path(outline(7)));
  return merged([block, new THREE.ExtrudeGeometry(rim, { depth: 0.017, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 }).translate(0, 0, -0.0525)]);
}
