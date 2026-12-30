import * as THREE from 'three';
import { rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { turned } from './barPieces.ts';
import { agedSteel, blackMat } from './dashParts.ts';

// The old three-wheeler's key (#2341). No photo of a real one shows where its key was, so it is a plain switch of the time on a strap over the bars' clamps: a black
// barrel with a bright nut round its face, and a flat steel key with a pressed head on a ring. In its own frame its face looks along -z and x is the rider's left.

/** How far the key is turned at OFF and at ON, seen from in front: a quarter of a turn between them. */
export const T185_KEY_TURN = { off: 0, on: -Math.PI / 2 } as const;

/** The switch, and what turns its key. */
export function buildT185Key(): { group: THREE.Group; turn: (on: boolean) => void } {
  const group = new THREE.Group();
  group.name = 'dash';
  put(turned([0, 0, 0.036], [0, 0, -1], [[0.0001, 0], [0.0100, 0], [0.0130, 0.004], [0.0130, 0.018], [0.0185, 0.020], [0.0185, 0.036], [0.0175, 0.038], [0.0001, 0.038]], 18), blackMat, group, 'dashHousing');
  put(merged([turned([0, 0, -0.001], [0, 0, -1], [[0.0160, 0], [0.0160, 0.006], [0.0140, 0.0075], [0.0100, 0.0075], [0.0095, 0.006]], 12)]), agedSteel, group);
  const key = new THREE.Group();
  key.name = 'ignitionKey';
  key.userData.keep = true;
  key.position.z = -0.006;
  group.add(key);
  const head = new THREE.Shape([[-0.0042, 0], [-0.0105, 0.0050], [-0.0118, 0.0150], [-0.0070, 0.0225], [0.0070, 0.0225], [0.0118, 0.0150], [0.0105, 0.0050], [0.0042, 0]].map(([u, v]) => new THREE.Vector2(u, v)));
  head.holes.push(new THREE.Path().absarc(0, 0.0165, 0.0030, 0, Math.PI * 2, true));
  put(merged([
    rod([0, 0, 0.004], [0, 0, -0.0015], 0.0094, 16), box(0.0022, 0.0080, 0.0120, 0, 0, -0.0060, 0.0005),
    new THREE.ExtrudeGeometry(head, { depth: 0.0022, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.0011).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, -0.0110),
    new THREE.TorusGeometry(0.0105, 0.0009, 4, 14).rotateY(0.5).translate(0, -0.0090, -0.0290),
  ]), agedSteel, key);
  const turn = (on: boolean) => { key.rotation.z = on ? T185_KEY_TURN.on : T185_KEY_TURN.off; };
  turn(false);
  return { group, turn };
}
