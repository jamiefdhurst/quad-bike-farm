import * as THREE from 'three';
import { kitFit } from './kitFit.ts';

// A pair of L plates taped on by Jess: a white square with a red L, and a strip of tape at each top corner (npc/lPlates.ts). One plate
// is stuck on the back of a quad's bodywork, one on the front of the tractor's grille; `showOn` moves it between them.

function texture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) throw new TypeError('lPlate texture: no 2D context');
  ctx.fillStyle = '#f6f4ee';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#c4161c';
  ctx.fillRect(40, 20, 22, 88); // the stem of the L
  ctx.fillRect(40, 86, 52, 22); // and its foot
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildLPlate(): THREE.Group {
  const g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshStandardMaterial({ map: texture(), roughness: 0.6, side: THREE.DoubleSide }));
  g.add(face);
  const tape = new THREE.MeshStandardMaterial({ color: 0xcfc9b4, roughness: 0.8 });
  for (const s of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.004), tape);
    t.position.set(s * 0.07, 0.085, 0.002);
    t.rotation.z = s * 0.4;
    g.add(t);
  }
  g.visible = false;
  return g;
}

/** Where the plate stands on a quad's model (the back of the body, by its tail lamp, against whatever is there) and on the tractor's (the front of the grille), facing out. */
export const LPLATE_PLACES: Record<string, { x: number; y: number; z: number; ry: number }> = {
  quad: { x: 0, y: 0.685, z: -1.074, ry: Math.PI },
  tractor: { x: 0, y: 0.98, z: 1.475, ry: 0 },
};

/** Where a plate lies flat against the back of a quad (each one's back is somewhere else): the furthest back of what is behind its middle and its corners. */
function backOf(body: THREE.Object3D, x: number, y: number): number | null {
  body.updateWorldMatrix(true, true);
  const solid: THREE.Object3D[] = [];
  body.traverseVisible((o) => { if (o instanceof THREE.Mesh && !o.material.transparent) solid.push(o); });
  const at = (dx: number, dy: number, z: number): THREE.Vector3 => body.localToWorld(new THREE.Vector3(x + dx, y + dy, z));
  const backs = [[0, 0], [0.07, 0.07], [-0.07, 0.07], [0.07, -0.07], [-0.07, -0.07]].flatMap(([dx, dy]) => {
    const from = at(dx, dy, -1.6);
    const hit = new THREE.Raycaster(from, at(dx, dy, 0).sub(from).normalize(), 0, 0.9).intersectObjects(solid, false)[0];
    return hit ? [body.worldToLocal(hit.point).z] : [];
  });
  return backs.length ? Math.min(...backs) - 0.004 : null;
}

export class LPlateSet {
  plate: THREE.Group;
  parent: THREE.Object3D | null;
  kind?: string;

  constructor() {
    this.plate = buildLPlate();
    this.parent = null;
  }

  /** Put the plate on `model` (a quad's or the tractor's bodyRoot, `kind` 'quad' or 'tractor'), or take it off with null. */
  showOn(model: THREE.Object3D | null, kind = 'quad'): void {
    if (this.parent === model && this.kind === kind) return;
    this.plate.removeFromParent();
    this.parent = model;
    this.kind = kind;
    this.plate.visible = !!model;
    if (!model) return;
    const p = LPLATE_PLACES[kind];
    const y = kind === 'quad' ? kitFit(model).lPlateY ?? p.y : p.y;
    this.plate.position.set(p.x, y, kind === 'quad' ? backOf(model, p.x, y) ?? p.z : p.z);
    this.plate.rotation.set(0, p.ry, 0);
    model.add(this.plate);
  }
}
