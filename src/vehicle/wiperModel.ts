import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rod } from './quadGeometry.ts';
import type { Wiper } from '../effects/screenRain.ts';

/** A pane of the rain glass: its corners, [x, y] in the glass's frame, going round. */
type Pane = number[][];

/** What `poseWiperStalk` finds once and keeps on the model: the stalk, or the Tor's toggle. */
interface StalkParts { stalk: THREE.Object3D | undefined; toggle: THREE.Object3D | undefined }

// The wipers' side of the models (#103): which wipers sweep and how far, the glass the rain lands on, the wiper stalk, and posing them.
//
// A model marks each front wiper with `markWiper` (the kit's `buildWiper` group, or any group whose local z is the glass's normal and whose
// rotation.z turns the arm across it) and its windscreen with `addRainGlass`: an empty group in the glass's frame (x across, y up the glass,
// z out of it) carrying the panes as corners in metres, which effects/screenRainView.ts hangs the drops on. vehicle/wipers.ts moves them.

/** Marks a cab's glass material so the mist can find it (effects/cabMistView.ts): the side windows and the back fog as one. */
export function markGlass<M extends THREE.Material>(material: M): M {
  material.userData.glass = true;
  return material;
}

/** Marks a parked wiper to sweep `sweep` radians (signed: positive turns its arm from +x towards +y) from where it lies now. */
export function markWiper<O extends THREE.Object3D>(wiper: O, sweep: number): O {
  wiper.userData.keep = true;
  wiper.userData.wiperPark = wiper.rotation.z;
  wiper.userData.wiperSweep = sweep;
  return wiper;
}

/**
 * The windscreen's frame for the drops: a group at the middle of the glass, turned to lie on it, 3 mm outside it so the drops are on the
 * outside of the glass and under the blades. `panes` are each a list of [x, y] corners in that frame, going round.
 */
export function addRainGlass(
  parent: THREE.Object3D,
  { position, rotationX = 0, panes }: { position: readonly number[]; rotationX?: number; panes: Pane[] },
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'rainGlass';
  g.userData.keep = true;
  g.userData.panes = panes;
  g.position.set(position[0], position[1], position[2]);
  g.rotation.x = rotationX;
  g.translateZ(0.003);
  parent.add(g);
  return g;
}

/** The rain glass for a screen given as its foot and top lines (z, y) and half widths, as the cars and the UTV build theirs, inset by `inset`. */
export function addRainGlassBetween(
  parent: THREE.Object3D,
  { foot, top, halfFoot, halfTop, inset = 0.02 }: { foot: readonly number[]; top: readonly number[]; halfFoot: number; halfTop: number; inset?: number },
): THREE.Group {
  const [zs, ys] = foot;
  const [zt, yt] = top;
  const L = Math.hypot(yt - ys, zt - zs);
  const h = L / 2 - inset;
  return addRainGlass(parent, {
    position: [0, (ys + yt) / 2, (zs + zt) / 2],
    rotationX: Math.atan2(zt - zs, yt - ys),
    panes: [[[-(halfFoot - inset), -h], [halfFoot - inset, -h], [halfTop - inset, h], [-(halfTop - inset), h]]],
  });
}

/**
 * The wiper stalk on the right of a steering column (-x in the column's frame), opposite the indicator stalk and like it. A modern one has the
 * wiper symbol on top of its wide end. It is lifted a notch for each speed (`poseWiperStalk`).
 */
export function addWiperStalk(column: THREE.Object3D, y: number, mat: THREE.Material, { modern = false }: { modern?: boolean } = {}): THREE.Group {
  const stalk = new THREE.Group();
  stalk.name = 'wiperStalk';
  stalk.userData.keep = true;
  stalk.userData.axis = new THREE.Vector3(0, Math.sin(column.rotation.x), Math.cos(column.rotation.x));
  stalk.position.set(0, y, 0);
  if (modern) {
    piece(new RoundedBoxGeometry(0.12, 0.014, 0.024, 2, 0.006).translate(-0.075, 0, 0), mat, stalk); // a flat moulded arm
    piece(new RoundedBoxGeometry(0.05, 0.024, 0.03, 2, 0.0099).translate(-0.155, 0, 0), mat, stalk); // and a wide end you push
    const symbol = wiperSymbol();
    if (symbol) {
      const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.02), symbol);
      // Lying on the end's top, which faces the driver: the symbol's right is the stalk's tip (-x) and its top is up the column (+z).
      mark.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
      mark.position.set(-0.155, 0.0122, 0);
      stalk.add(mark);
    }
  } else {
    piece(rod([0, 0, 0], [-0.13, 0, 0], 0.006, 6), mat, stalk); // a thin round old one
    piece(rod([-0.11, 0, 0], [-0.15, 0, 0], 0.011, 10), mat, stalk); // with a thicker grip on the end
  }
  column.add(stalk);
  return stalk;
}

let symbolMaterial: THREE.MeshStandardMaterial | null = null;
/** The wiper pictogram (a fan of glass with a blade across it and its spindle below) in pale grey on nothing; null where there is no canvas (tests). */
function wiperSymbol(): THREE.MeshStandardMaterial | null {
  if (symbolMaterial || typeof document === 'undefined') return symbolMaterial;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  g.strokeStyle = g.fillStyle = '#d9dcdf';
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 9;
  g.beginPath(); // the windscreen as the standard symbol draws it: a fan of glass, its top and foot both arcs, wider at the top
  g.moveTo(7, 33);
  g.quadraticCurveTo(64, 9, 121, 34);
  g.lineTo(92, 84);
  g.quadraticCurveTo(64, 60, 33, 83);
  g.closePath();
  g.stroke();
  g.beginPath(); // the blade slanting across it, and its arm down to the spindle below the glass
  g.moveTo(40, 30);
  g.lineTo(57, 80);
  g.lineTo(62, 98);
  g.stroke();
  g.beginPath();
  g.arc(63, 103, 8.5, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Printed on the stalk, not a lamp: lit like the stalk, so it doesn't glow in the cab at night.
  symbolMaterial = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return symbolMaterial;
}

function piece(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D) {
  const m = new THREE.Mesh(geo, mat);
  parent.add(m);
  return m;
}

/** Turns the marked wipers to `blade` (0 parked .. 1 at the far end of the sweep). */
export function poseWipers(model: THREE.Object3D, blade: number): void {
  const wipers: THREE.Object3D[] = (model.userData.sweepers ??= collectWipers(model));
  for (const w of wipers) w.rotation.z = w.userData.wiperPark + w.userData.wiperSweep * blade;
}

function stalkParts(model: THREE.Object3D): StalkParts {
  return { stalk: model.getObjectByName('wiperStalk'), toggle: model.getObjectByName('wiperSwitch')?.getObjectByName('toggleLever') };
}

function collectWipers(model: THREE.Object3D) {
  const out: THREE.Object3D[] = [];
  model.traverse((o) => { if (o.userData.wiperSweep !== undefined) out.push(o); });
  return out;
}

/** The wiper stalk (or the Tor's toggle) at notch `notch` of `of` (0 off): the stalk's end lifts, the toggle goes from down to up. */
export function poseWiperStalk(model: THREE.Object3D, notch: number, of: number): void {
  const parts: StalkParts = (model.userData.wiperStalk ??= stalkParts(model));
  if (parts.stalk) parts.stalk.quaternion.setFromAxisAngle(parts.stalk.userData.axis, -0.12 * notch); // (-: the tip is on -x, so it rises the other way)
  if (parts.toggle) parts.toggle.rotation.x = of ? 0.35 - (0.7 * notch) / of : 0.35;
}

const _v = new THREE.Vector3();

/**
 * Each marked wiper as the screen's drops see it, in the rain glass's frame: the spindle, how far along the arm its blade runs, its parked
 * angle and its sweep. Measured from the blade mesh (`wiperBlade`), with the wipers parked, so it is whatever shape the model's wiper is.
 * Returns [] for a model with no rain glass.
 */
export function wiperGeometry(model: THREE.Object3D): Wiper[] {
  const glass = model.getObjectByName('rainGlass');
  if (!glass) return [];
  poseWipers(model, 0);
  model.updateMatrixWorld(true);
  const toGlass = new THREE.Matrix4().copy(glass.matrixWorld).invert();
  const glassNormal = new THREE.Vector3(0, 0, 1).transformDirection(glass.matrixWorld);
  const sweepers: THREE.Object3D[] = model.userData.sweepers ?? [];
  return sweepers.map((w) => {
    const pivot = _v.setFromMatrixPosition(w.matrixWorld).applyMatrix4(toGlass).clone();
    const blade = w.getObjectByName('wiperBlade');
    // Every wiper the kit builds has its blade; the JavaScript threw at the next line on one without, and this throws the same, naming it.
    if (!(blade instanceof THREE.Mesh)) throw new TypeError(`wiper ${w.name} has no blade`);
    const box = new THREE.Box3();
    blade.geometry.computeBoundingBox();
    const bb = blade.geometry.boundingBox;
    if (!bb) throw new TypeError(`wiper ${w.name}'s blade has no bounds`);
    let rIn = Infinity;
    let rOut = 0;
    let cx = 0;
    let cy = 0;
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const p = _v.set(x, y, z).applyMatrix4(blade.matrixWorld).applyMatrix4(toGlass);
      box.expandByPoint(p);
      const r = Math.hypot(p.x - pivot.x, p.y - pivot.y);
      rIn = Math.min(rIn, r);
      rOut = Math.max(rOut, r);
      cx += p.x / 8;
      cy += p.y / 8;
    }
    // Its own z against the glass's: the same way, its rotation.z turns the blade the way the glass's angles go; facing in, the other way.
    const same = new THREE.Vector3(0, 0, 1).transformDirection(w.matrixWorld).dot(glassNormal) >= 0 ? 1 : -1;
    return { px: pivot.x, py: pivot.y, rIn: Math.max(0, rIn - 0.01), rOut: rOut + 0.01, park: Math.atan2(cy - pivot.y, cx - pivot.x), sweep: w.userData.wiperSweep * same };
  });
}
