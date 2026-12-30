import * as THREE from 'three';
import { lathe, rod } from './quadGeometry.ts';
import { box, merged, put } from './quadPieces.ts';
import { agedSteel, blackMat } from './dashParts.ts';

// The kids' quad's key (#2336). The real machine has none, only the red knob on the bars; every machine on the farm starts with one, so this is a
// small round two-way switch of the kind the maker's bikes of the time had, off a photo of one: a black barrel up through the clamp between its
// posts, a ring with OFF and ON on it, a steel tumbler and a key with a black plastic bow. The words are printed with the bars' own
// (juniorBars.ts). In its own frame the face looks along -z, and x is the rider's left.

/** The ring round the tumbler: how wide it is, and how far out its face stands. */
export const KEY_RING = { r: 0.0235, tumbler: 0.0100, face: -0.0200 } as const;
/** How far the key is turned at OFF and at ON, seen from in front: a quarter of a turn between them. */
export const KEY_TURN = { off: Math.PI / 4, on: -Math.PI / 4 } as const;

/** The switch on the clamp, and what turns its key. */
export function buildJuniorKey(): { group: THREE.Group; turn: (on: boolean) => void } {
  const group = new THREE.Group();
  group.name = 'dash';
  const { r, tumbler, face } = KEY_RING;
  put(merged([
    lathe([[0.001, -0.050], [r - 0.006, -0.050], [r - 0.004, -0.012], [r - 0.004, 0.006], [r, 0.008], [r, 0.0185], [r - 0.0015, 0.020], [tumbler + 0.0015, 0.020], [tumbler + 0.0005, 0.017]], 24).rotateX(-Math.PI / 2),
  ]), blackMat, group, 'dashHousing');
  const key = new THREE.Group();
  key.name = 'ignitionKey';
  key.userData.keep = true;
  key.position.z = face;
  group.add(key);
  put(merged([rod([0, 0, 0.004], [0, 0, -0.0025], tumbler, 16), box(0.0026, 0.0088, 0.014, 0, 0, -0.008, 0.0006)]), agedSteel, key);
  // The bow: a flat black plastic head, broad at its shoulders, with a hole in it.
  const bow = new THREE.Shape([[-0.0060, 0], [-0.0115, 0.0060], [-0.0125, 0.0200], [-0.0075, 0.0265], [0.0075, 0.0265], [0.0125, 0.0200], [0.0115, 0.0060], [0.0060, 0]].map(([u, v]) => new THREE.Vector2(u, v)));
  bow.holes.push(new THREE.Path().absarc(0, 0.0195, 0.0032, 0, Math.PI * 2, true));
  put(new THREE.ExtrudeGeometry(bow, { depth: 0.0040, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelOffset: -0.001, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -0.002).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, -0.0120), blackMat, key);
  const turn = (on: boolean) => { key.rotation.z = on ? KEY_TURN.on : KEY_TURN.off; };
  turn(false);
  return { group, turn };
}
