import * as THREE from 'three';
import { frontOnly } from '../world/outbuildingProps.ts';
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
  const face = new THREE.Mesh(frontOnly(new THREE.BoxGeometry(0.17, 0.17, 0.001), 0.05, 0.05), new THREE.MeshStandardMaterial({ map: texture(), roughness: 0.6 })); // white card behind, not the L seen through it (#2253)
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

/** Where the plate stands on a quad's model (the back of the body, for one that doesn't say where in kitFit.ts) and on the tractor's (the front of the grille), facing out. */
export const LPLATE_PLACES: Record<string, { x: number; y: number; z: number; ry: number }> = {
  quad: { x: 0, y: 0.685, z: -1.074, ry: Math.PI },
  tractor: { x: 0, y: 0.98, z: 1.181, ry: 0 },
};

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
    const own = kind === 'quad' ? kitFit(model).lPlate : undefined; // each quad's back is its own shape
    const { x, y, z } = own ?? p;
    this.plate.position.set(x, y, z);
    this.plate.rotation.set(own?.lean ?? 0, p.ry + (own?.turn ?? 0), 0);
    model.add(this.plate);
  }
}
