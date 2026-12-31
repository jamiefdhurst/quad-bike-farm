import * as THREE from 'three';
import { TOR_WING, TOR_SCREEN } from './torBody.ts';
import { partMark } from './partMarks.ts';
import { DEF_WING, DEF_SCREEN } from './cragBody.ts';

// The snorkel's look: a black pipe up the nearside wing, in front of the screen's side, with a bend at the roofline and a scoop facing
// forward. Hidden until fitted at the bench. The pipe's foot is sunk into the wing's flat top, so it never floats.

const PIPE = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.55, metalness: 0.2 });
const MOUTH = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.55, metalness: 0.2, side: THREE.DoubleSide });
const R = 0.045; // metres, the pipe
const EMBED = 0.03; // the foot goes this far into the wing's top
const CLAMP = 0.1; // the foot's clamp is wider than the pipe

interface SnorkelSpot { x: number; z: number; base: number; top: number }

/** Where it stands on each Tor or Crag (model frame; the driver's left is +x): on the wing's flat top, just ahead of the screen. */
export const SNORKEL_SPOTS: Record<string, SnorkelSpot> = {
  tor: { x: TOR_WING.outer - 0.125, z: TOR_WING.scuttle + 0.1, base: TOR_WING.top, top: TOR_SCREEN.topY },
  crag: { x: DEF_WING.outer - 0.1, z: DEF_WING.scuttle + 0.12, base: DEF_WING.top, top: DEF_SCREEN.topY },
};

/** Adds the (hidden) snorkel to a Tor's or Crag's model. Returns the group, or null for anything else. */
export function addSnorkel(model: THREE.Object3D): THREE.Group | null {
  const spot: SnorkelSpot | undefined = SNORKEL_SPOTS[model.userData.variant];
  if (!spot) return null;
  const group = new THREE.Group();
  group.name = 'snorkel';
  group.visible = false;
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.userData.keep = true;
    group.add(m);
    return m;
  };
  const bottom = spot.base - EMBED;
  const bendY = spot.top + R; // the bend's centre
  part(new THREE.CylinderGeometry(R, R, bendY - bottom, 14), PIPE, spot.x, (bottom + bendY) / 2, spot.z);
  part(new THREE.BoxGeometry(CLAMP, 0.04, CLAMP), PIPE, spot.x, spot.base + 0.01, spot.z);
  // The bend where it turns, a short run forward and a scoop with its mouth open to the front.
  part(new THREE.SphereGeometry(R, 14, 10), PIPE, spot.x, bendY, spot.z);
  part(new THREE.CylinderGeometry(R, R, 0.12, 14).rotateX(Math.PI / 2), PIPE, spot.x, bendY, spot.z + 0.06);
  part(new THREE.CylinderGeometry(R * 1.35, R, 0.07, 14, 1, true).rotateX(Math.PI / 2), MOUTH, spot.x, bendY, spot.z + 0.155);
  model.add(group);
  model.userData.snorkelGroup = group;
  // Where it goes, for fitting it by hand (#1462): on the model, not in the hidden group, so you can point at them before it is on. The
  // base through the wing, the joint at the pipe's foot and the pipe's clip up the screen's side (its clamp is at the air cleaner, engineBay.ts).
  for (const [name, y] of [['snorkelBase', spot.base + 0.01], ['snorkelJoint', spot.base + 0.11], ['snorkelPipe', (spot.base + spot.top) / 2 + 0.1]] as const) partMark(model, name, spot.x, y, spot.z);
  return group;
}

/** Shows or hides it. */
export function setSnorkel(model: THREE.Object3D, fitted: boolean): void {
  const g = model.userData.snorkelGroup;
  if (g && g.visible !== fitted) g.visible = fitted;
}
