import { part } from './part.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sweepGeometry } from './quadGeometry.ts';
import type { MatSet } from './detail/parts.ts';

// How every quad's switch pod and throttle are posed: whatever built them, the game works lightsRocker, beamRocker, stopRocker, startButton and
// thumbThrottle by name. The one builder left of what the red quad was first given (TODO 88) is its thumb throttle, which the T185 still has till it
// is built from photos (#2341); the red's own are in farm300Bars.ts (#2366). In the bars' frame, +X the rider's left, the rider along -Z.

const strip = <G extends THREE.BufferGeometry>(g: G): G => {
  g.deleteAttribute('uv');
  return g;
};

function rb(w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D, name?: string, segments = 2) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat);
  m.position.set(x, y, z);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/** How far a pod's rockers tip, in radians, and how far a sliding choke goes, in metres. */
export const POD = { rock: 0.18, slide: 0.03 };

/** Poses the pod: the lights rocker (ON: bottom in), the HI / LO rocker (HI: top in), the stop rocker (RUN when the key is on) and the start button. */
export function poseBarPod(model: THREE.Object3D, { lights = 'low', keyOn = false, cranking = false }: { lights?: string; keyOn?: unknown; cranking?: unknown } = {}): void {
  const parts = (model.userData.barPod ??= {
    lights: model.getObjectByName('lightsRocker'),
    beam: model.getObjectByName('beamRocker'),
    stop: model.getObjectByName('stopRocker'),
    start: model.getObjectByName('startButton'),
  });
  if (!parts.lights) return;
  if (!parts.stop) {
    parts.lights.rotation.x = lights === 'off' ? -POD.rock : POD.rock; // a plain on / off rocker (the yellow's): top in for off, bottom in for on
    return;
  }
  if (parts.lights.userData.sideways) {
    parts.lights.rotation.y = lights === 'high' ? POD.rock : lights === 'off' ? -POD.rock : 0; // the RB300's: OFF left, dipped in the middle, main beam right
  } else if (parts.beam) {
    parts.lights.rotation.x = lights === 'off' ? -POD.rock : POD.rock;
    parts.beam.rotation.x = lights === 'high' ? -POD.rock : POD.rock;
  } else {
    parts.lights.rotation.x = lights === 'high' ? -POD.rock : lights === 'off' ? POD.rock : 0; // the blue's one rocker: HI at the top (top in), LO in the middle, OFF at the bottom
  }
  parts.stop.rotation.y = keyOn ? 0.14 : -0.14;
  parts.start.userData.z0 ??= parts.start.position.z;
  parts.start.position.z = parts.start.userData.z0 - (cranking ? 0.004 : 0);
}

/**
 * The thumb throttle on the right grip: a housing on the bar with a cable adjuster, and a paddle lever (`thumbThrottle`) standing
 * out below the grip for the thumb, pivoting about X at its root and pushed forward (away from you) by `poseThumbThrottle`.
 */
export function buildThumbThrottle(bars: THREE.Object3D, MAT: MatSet, dy = 0, x = -0.3): THREE.Group {
  // `dy` and `x` move it along a bar that is not the red's straight one (the sport quads' V bars: the housing sits on the rise, and is the right lever's perch too).
  rb(0.046, 0.034, 0.046, 0.007, MAT.plastic, x, 0.066 + dy, -0.03, bars, 'thumbHousing');
  const barrel = new THREE.Mesh(strip(new THREE.CylinderGeometry(0.0055, 0.0055, 0.014, 8)).rotateZ(Math.PI / 2), MAT.alloy);
  barrel.position.set(x + 0.018, 0.075 + dy, -0.004);
  bars.add(barrel);
  const lever = new THREE.Group();
  lever.name = 'thumbThrottle';
  lever.position.set(x - 0.022, 0.054 + dy, -0.045);
  lever.userData.keep = true;
  bars.add(lever);
  // A curved paddle with a ridged pad, reaching back and down from its pivot under the grip.
  const path = new THREE.CatmullRomCurve3([[0, 0, 0], [0, -0.008, -0.014], [0, -0.012, -0.03], [0, -0.01, -0.042]].map((p) => new THREE.Vector3(p[0], p[1], p[2]))).getPoints(10);
  lever.add(new THREE.Mesh(sweepGeometry(path.map((p) => [p.x, p.y, p.z]), (t: number) => 0.0045 + 0.004 * t, { radial: 8 }), MAT.frame));
  const pad = rb(0.024, 0.006, 0.026, 0.003, MAT.frame, 0, -0.011, -0.036, lever, 'thumbPad', 1);
  pad.rotation.x = 0.35;
  const ribs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) ribs.push(strip(new THREE.BoxGeometry(0.02, 0.0016, 0.0024)).translate(0, 0.0034, 0.0098 - i * 0.0065));
  const rr = new THREE.Mesh(mergeGeometries(ribs), MAT.rubber);
  pad.add(rr); // on the pad's own top
  return lever;
}

/** Poses the thumb throttle: `amount` 0..1, the paddle pushed forward and down by the thumb. */
export function poseThumbThrottle(model: THREE.Object3D, amount: number): void {
  const lever = part(model, 'thumbThrottle');
  if (lever && lever.userData.keep) lever.rotation.x = amount * 0.5;
}
