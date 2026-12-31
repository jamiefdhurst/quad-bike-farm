import * as THREE from 'three';
import { rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { rib, turned } from './barPieces.ts';
import { agedSteel, blackMat, housing, mmPanel, type MmPanel } from './dashParts.ts';
import { MOWER_DASH_AT, MOWER_FACE, MOWER_STOOD, MOWER_TOWER } from './mowerBody.ts';

// The mower's dash (#2342): the hour meter and its two lamps in a small black panel on the tower's top, which the real one hasn't and the game reads, and on
// the tower's back, as the real one has them, the switch with the key under it.

/** The tower's back as a frame at the height `y`: +z out of it towards you, +y up it. */
export function onTowerBack(x: number, y: number): THREE.Matrix4 {
  const [[z1, y1], [z0, y0]] = MOWER_TOWER.back;
  const up = new THREE.Vector3(0, y1 - y0, z1 - z0).normalize();
  const out = new THREE.Vector3(0, up.z, -up.y);
  return new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, out), up, out).setPosition(x, y, z0 + ((z1 - z0) * (y - y0)) / (y1 - y0));
}

/** How far the key is turned at OFF and at ON, seen from in front. */
export const MOWER_KEY_TURN = { off: 0, on: -Math.PI / 2 } as const;
/** The panel's place on its own drawing, millimetres. */
export const MOWER_PANEL = { x: 118, y: 24, w: 64, h: 32, ox: 150, oy: 40 } as const;

/** The panel to draw the hours and lamps on, the switch and the key, and what turns the key. */
export function buildMowerDash(): { group: THREE.Group; face: MmPanel; turn: (on: boolean) => void } {
  const group = new THREE.Group();
  group.name = 'dash';
  // Everything on it is set out off the ground, so out of the frame the game stands the dash in.
  const D = MOWER_DASH_AT;
  const set = new THREE.Group();
  set.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...D.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(D.tilt, 0, 0)), new THREE.Vector3(D.scale, D.scale, D.scale)).invert().multiply(new THREE.Matrix4().makeTranslation(0, MOWER_STOOD, 0)));
  group.add(set);
  const panel = new THREE.Group();
  panel.position.set(...MOWER_FACE.panel);
  panel.rotation.x = MOWER_FACE.panelTilt;
  panel.scale.setScalar(1.3);
  set.add(panel);
  const face = mmPanel({ ...MOWER_PANEL, z: -0.0070 });
  const lid = new THREE.Group();
  housing(lid, { ...MOWER_PANEL, r: 4, material: blackMat, depth: 0.03 });
  lid.position.z = 0.0286; // sunk into the moulding, its face just under the glass
  panel.add(lid, face.mesh);
  const here = onTowerBack(MOWER_FACE.x, MOWER_FACE.key);
  put(merged([
    turned([0, 0, -0.004], [0, 0, 1], [[0.0170, 0], [0.0170, 0.008], [0.0140, 0.0110], [0.0110, 0.0110]], 14).applyMatrix4(here),
    // The rocker over it in its bezel.
    ...[box(0.022, 0.036, 0.008, 0, 0, 0.002, 0.002), box(0.014, 0.024, 0.008, 0, 0, 0.0065, 0.002).rotateX(0.16)].map((g) => g.applyMatrix4(onTowerBack(MOWER_FACE.x, MOWER_FACE.rocker))),
  ]), blackMat, set);
  const key = new THREE.Group();
  key.name = 'ignitionKey';
  key.userData.keep = true;
  key.applyMatrix4(here);
  set.add(key);
  const spun = new THREE.Group();
  spun.userData.keep = true;
  key.add(spun);
  put(merged([rod([0, 0, 0.002], [0, 0, 0.0085], 0.0108, 12), box(0.0022, 0.0080, 0.0140, 0, 0, 0.0150, 0.0005), box(0.0030, 0.0220, 0.0170, 0, 0, 0.0290, 0.0012), new THREE.TorusGeometry(0.0110, 0.0010, 3, 10).rotateY(Math.PI / 2).translate(0, -0.0140, 0.0320), rib(0.0040, 0.0260, 0.0160, 0.0030, -0.0340, 0.0300)]), agedSteel, spun);
  const turn = (on: boolean) => { spun.rotation.z = on ? MOWER_KEY_TURN.on : MOWER_KEY_TURN.off; };
  turn(false);
  return { group, face, turn };
}
