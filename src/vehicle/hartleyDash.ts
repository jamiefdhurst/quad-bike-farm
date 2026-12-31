import * as THREE from 'three';
import { rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { plate, turned } from './barPieces.ts';
import { chromeMat, chromeRing, mmPanel, steel, type MmPanel } from './dashParts.ts';
import { paletteMaterial } from '../world/kits/palette.ts';
import { HARTLEY_DASH_AT, HARTLEY_FACE, HARTLEY_STOOD } from './hartleyBody.ts';

// The tractor's instruments (#2343), set straight into the red metal of its cowl as the real one's are: the big rev counter with its hours in the middle, fuel on
// its left over the round brass key switch and water on its right over the lamps' switch, and the four warning lamps in a row under the big dial. What the real
// one's have that the game hasn't (the oil's pressure, the charge in amps) is on two of the lamps.

/** The dials' places on the drawing, millimetres: water, revs, fuel. */
export const HARTLEY_DIALS = [{ cx: 250, cy: 56, r: 19 }, { cx: 180, cy: 62, r: 34 }, { cx: 110, cy: 56, r: 19 }] as const;
/** The four lamps' places in their row. */
export const HARTLEY_LAMPS_AT = { x: [147, 169, 191, 213], y: 109.5, r: 7 } as const;
/** How far the key's lever is turned at OFF and at ON. */
const KEY_TURN = { off: Math.PI / 2, on: -0.35 } as const;

/** The instruments in the dash's group: the panel the dials are drawn on, and what turns the key. */
export function buildHartleyDash(): { group: THREE.Group; face: MmPanel; turn: (on: boolean) => void } {
  const group = new THREE.Group();
  group.name = 'dash';
  // Everything on it is set out on the cowl, so out of the fixed frame the game stands the dash in.
  const [D, F] = [HARTLEY_DASH_AT, HARTLEY_FACE];
  const turnTo = (tilt: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0));
  const out = new THREE.Vector3(0, Math.sin(F.tilt), -Math.cos(F.tilt)).multiplyScalar(0.0030);
  const here = new THREE.Matrix4().compose(new THREE.Vector3(F.at[0], F.at[1] + HARTLEY_STOOD, F.at[2]).add(out), turnTo(F.tilt), new THREE.Vector3(F.scale, F.scale, F.scale)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.0356));
  const set = new THREE.Group();
  const face = mmPanel({ x: 60, y: 20, w: 260, h: 100, ox: 180, oy: 70 });
  set.add(face.mesh);
  for (const d of HARTLEY_DIALS) {
    chromeRing(set, { ...d, r: d.r + 1.2, ox: 180, oy: 70, material: chromeMat, tube: 0.0030 });
    const [x, y, r] = [(180 - d.cx) * 0.001, (70 - d.cy) * 0.001, (d.r + 2.8) * 0.001];
    put(new THREE.TorusGeometry(r, 0.0020, 4, 26), chromeMat, set).position.set(x, y, -0.0345); // and the bezel's rolled outer lip
  }
  const brass = paletteMaterial('paintedSteel', { colour: 0xb39a5a, wear: 0.2 });
  const L = HARTLEY_LAMPS_AT;
  put(merged(L.x.map((x) => turned([(180 - x) * 0.001, (70 - L.y) * 0.001, -0.0330], [(180 - x) * 0.001, (70 - L.y) * 0.001, -9], [[L.r * 0.001 + 0.0024, 0], [L.r * 0.001 + 0.0022, 0.0040], [L.r * 0.001 + 0.0008, 0.0052], [L.r * 0.001, 0.0032]], 12))), chromeMat, set);
  // The key: a round brass plate with a barrel in it and a chrome lever that turns over it.
  const key = new THREE.Group();
  key.name = 'ignitionSwitch';
  key.position.set(0.0740, -0.0265, -0.0335);
  put(turned([0, 0, 0], [0, 0, -9], [[0.0145, 0], [0.0145, 0.0016], [0.0138, 0.0024], [0.0070, 0.0024], [0.0066, 0.0070], [0.0052, 0.0082], [0.0001, 0.0084]], 16), brass, key);
  const lever = new THREE.Group();
  lever.userData.keep = true;
  lever.position.z = -0.0100;
  put(merged([rod([0, 0, 0.002], [0, 0, -0.0048], 0.0046, 12), box(0.0052, 0.0170, 0.0030, 0, 0.0085, -0.0030, 0.0008), rod([-0.0026, 0.0168, -0.0030], [0.0026, 0.0168, -0.0030], 0.0032, 8)]), chromeMat, lever);
  key.add(lever);
  set.add(key);
  // The lamps' switch: a chrome bat on a bush through the metal, named so that the lights' key tips it (quadModel.ts poseBarPod).
  put(turned([-0.0740, -0.0265, -0.0335], [-0.0740, -0.0265, -9], [[0.0105, 0], [0.0105, 0.0016], [0.0074, 0.0020], [0.0074, 0.0066], [0.0044, 0.0074], [0.0001, 0.0076]], 14), steel, set);
  const rocker = new THREE.Group();
  rocker.name = 'lightsRocker';
  rocker.userData.keep = true;
  rocker.position.set(-0.0740, -0.0265, -0.0400);
  put(turned([0, 0, 0], [0, 0.0170, -0.0060], [[0.0001, -0.0020], [0.0022, 0], [0.0032, 0.0130], [0.0040, 0.0170], [0.0001, 0.0205]], 8), chromeMat, rocker);
  // All of it straight in the group, where the lights' and the tests' look for it.
  const back = new THREE.Matrix4().compose(new THREE.Vector3(...D.at), turnTo(D.tilt), new THREE.Vector3(D.scale, D.scale, D.scale)).invert().multiply(here);
  set.add(rocker);
  for (const o of set.children.slice()) {
    o.applyMatrix4(back);
    group.add(o);
  }
  const turn = (on: boolean) => { lever.rotation.z = on ? KEY_TURN.on : KEY_TURN.off; };
  turn(false);
  return { group, face, turn };
}

/** The pressed plate the instruments are let into, in the group's own frame: the raised flat round them, its shoulders cut away as the cowl's are. */
export function hartleyDashPlate(): THREE.BufferGeometry {
  const [D, F] = [HARTLEY_DASH_AT, HARTLEY_FACE];
  const turnTo = (tilt: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0));
  const here = new THREE.Matrix4().compose(new THREE.Vector3(F.at[0], F.at[1] + HARTLEY_STOOD, F.at[2]), turnTo(F.tilt), new THREE.Vector3(F.scale, F.scale, F.scale));
  const outline: [number, number][] = [[-0.0880, -0.0480], [0.0880, -0.0480], [0.0985, -0.0400], [0.1000, 0.0220], [0.0850, 0.0390], [0.0480, 0.0430], [0.0360, 0.0480], [-0.0360, 0.0480], [-0.0480, 0.0430], [-0.0850, 0.0390], [-0.1000, 0.0220], [-0.0985, -0.0400]];
  return plate(outline, -0.0016, 0.0046, 0.0012).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...D.at), turnTo(D.tilt), new THREE.Vector3(D.scale, D.scale, D.scale)).invert().multiply(here));
}
