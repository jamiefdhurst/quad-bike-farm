import * as THREE from 'three';
import { holdInView } from './heldView.ts';
import type { ItemWorld, GroundSpot } from './itemShapes.ts';
import { Parts } from '../world/parts.ts';
import { barkMaterial, cutEndMaterial } from '../world/kits/timber.ts';
import { workshopMaterial } from '../world/kits/workshop.ts';
import { plantMaterial, strip } from '../world/kits/nature.ts';

// A bundle of hedge cuttings, tied with twine, lying by the south hedge. Pick one up with E (empty-handed), carry it to the bonfire site and
// press E there to put it on the pile, or put it down with G. Three make a fire (world/bonfire.js).

let sharedLeaves: THREE.Material | null = null;
/** The plants' material, made once for every bundle (the kit makes a new one each time it is asked). */
const leavesMaterial = (): THREE.Material => (sharedLeaves ??= plantMaterial());
const BARK_TILE = 0.5; // the bark's texture, metres a tile

/** A stick's cylinder with the bark laid along it in metres. */
function barkedCylinder(rTop: number, rBottom: number, len: number, sides: number, open = false): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, len, sides, 1, open);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * rBottom) / BARK_TILE, (uv.getY(i) * len) / BARK_TILE);
  return geo;
}

/** `geo`'s points at height `y` moved up by `slope` times their x, so an end square across it becomes a slanted cut. */
function slant<T extends THREE.BufferGeometry>(geo: T, y: number, slope: number): T {
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 1e-6) p.setY(i, y + p.getX(i) * slope);
  return geo;
}

/**
 * A few sprays of leaves left on the cuttings at a point, `s` long: the nature kit's birch sprays (leaves along a twig, cut out of the plants'
 * atlas), lying out from the bundle each its own way, as the plants on the farm are drawn (#738's recheck: plain green ovals before).
 */
function leafSprays(s: number, seed: number): THREE.BufferGeometry[] {
  return [0, 1, 2].map((k) => strip({ yaw: seed + k * 2.39996, len: s * 2.4, width: 0.09, lean: 1.1 + 0.2 * k, droop: 0.4, segs: 3, col: 'birch', taper: 0.2,
    shade: k === 2 ? '#d8d0a0' : '#ffffff' })); // the golden angle apart, so they never line up; the odd one turning
}

/**
 * A bundle of sticks about a metre long, with a few leaves left on and a band of twine round the middle. #738: the sticks in the Timber kit's
 * bark with a pale cut at each end, splayed at the ends, every third with a side twig, the band orange baler twine knotted on top with its two
 * tails, all merged into a mesh a material. Its draws from `random` are the ones it always made, in the same order.
 */
export function buildBundle(random: () => number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'brushwood';
  const parts = new Parts();
  const leaves = leavesMaterial();
  const bark = barkMaterial();
  const cut = cutEndMaterial();
  const twine = workshopMaterial('plastic', { colour: '#e0721c', dust: 0.4 });
  const place = new THREE.Object3D();
  const held: { y: number, z: number, r: number }[] = []; // each stick where the band crosses it
  for (let i = 0; i < 16; i++) {
    const len = 0.85 + random() * 0.35;
    const r = 0.008 + random() * 0.014;
    const rz = Math.PI / 2 + (random() - 0.5) * 0.24; // splayed twice as wide as the old bundle's, so its ends fan
    const ry = (random() - 0.5) * 0.28;
    const a = random() * Math.PI * 2;
    const d = random() * 0.07;
    // Lying loose and flattened under its own weight, wider than it is deep, as a heap of cuttings does (#1358; the same draws as before).
    place.position.set((random() - 0.5) * 0.1, 0.07 + Math.sin(a) * d * 0.65, Math.cos(a) * d * 1.45);
    place.rotation.set(0, ry, rz);
    place.updateMatrix();
    const dir = new THREE.Vector3(0, 1, 0).applyEuler(place.rotation);
    const s = -place.position.x / dir.x; // where it crosses the middle, under the band
    held.push({ y: place.position.y + dir.y * s - 0.07, z: place.position.z + dir.z * s, r: r * 0.68 });
    // Each stick turned about its own length by its place in the bundle, so no two lie with their flats in one plane.
    const along = (geo: THREE.BufferGeometry, m: THREE.Material): void => {
      parts.add(m, geo.rotateY(i * 0.7).applyMatrix4(place.matrix));
    };
    // Tapering to its tip, and cut at the butt with a slant, as a billhook or a flail leaves it: the pale cut is that slanted face.
    const slope = 0.6 + ((r * 1000) % 0.5);
    along(slant(barkedCylinder(r * 0.35, r, len, 6, true), -len / 2, slope), bark);
    along(new THREE.CircleGeometry(r * 0.35, 6).rotateX(-Math.PI / 2).translate(0, len / 2, 0), bark);
    const butt = slant(new THREE.CircleGeometry(r, 6).rotateX(Math.PI / 2).translate(0, -len / 2, 0), -len / 2, slope);
    butt.computeVertexNormals();
    along(butt, cut);
    if (i % 2 === 0) { // a side twig on every other stick, out from it where its own length says
      const at = -len / 2 + len * (0.3 + ((len * 13) % 0.4));
      const twig = 0.12 + ((r * 900) % 0.12);
      const side = i % 4 ? 1 : -1;
      along(barkedCylinder(r * 0.2, r * 0.4, twig, 4).translate(0, twig / 2, 0).rotateZ(side * 0.6).rotateY((len * 31) % Math.PI).translate(0, at, 0), bark);
    }
  }
  for (let i = 0; i < 4; i++) {
    const s = 0.05 + random() * 0.03;
    const x = -0.5 + random();
    const y = 0.09 + random() * 0.04;
    const z = (random() - 0.5) * 0.12;
    for (const geo of leafSprays(s, i * 1.7)) parts.add(leaves, geo, x, y, z); // a few leaves left on the cuttings
  }
  // The baler twine: a band drawn tight round the sticks where it crosses them (each way out, as far as the furthest stick reaches), knotted on
  // top, its two tails hanging.
  const reach = (t: number): number => Math.max(0.03, ...held.map((h) => h.y * Math.cos(t) + h.z * Math.sin(t) + h.r)) + 0.0035;
  const band: THREE.Vector3[] = [];
  for (let k = 0; k < 32; k++) {
    const t = (k / 32) * Math.PI * 2;
    const rr = reach(t);
    band.push(new THREE.Vector3(0.008 * Math.sin(t * 2), 0.07 + Math.cos(t) * rr, Math.sin(t) * rr));
  }
  parts.add(twine, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(band, true), 64, 0.0035, 5, true));
  const top = 0.07 + reach(0) + 0.004;
  parts.add(twine, new THREE.SphereGeometry(0.009, 8, 6).scale(1.4, 0.8, 1), 0, top, 0); // the knot
  for (const s of [-1, 1]) {
    const tail = new THREE.CatmullRomCurve3([new THREE.Vector3(0, top, 0), new THREE.Vector3(s * 0.025, top + 0.006, s * 0.02), new THREE.Vector3(s * 0.06, top - 0.012, s * 0.045)]);
    parts.add(twine, new THREE.TubeGeometry(tail, 8, 0.003, 5, false));
  }
  const built = parts.build({ castShadow: true });
  built.name = 'bundle';
  built.traverse((o) => {
    if (o instanceof THREE.Mesh) o.receiveShadow = true;
  });
  g.add(built);
  return g;
}

/** Where a bundle lies, and the stream its sticks are drawn from. */
interface HeapOptions {
  scene: THREE.Object3D;
  world: ItemWorld;
  x: number;
  z: number;
  yaw?: number;
  random: () => number;
}

export class BrushwoodHeap {
  declare scene: THREE.Object3D;
  declare world: ItemWorld;
  declare home: { x: number, z: number, yaw: number };
  declare model: THREE.Group;
  declare held: boolean;
  declare used: boolean;
  declare proxy: THREE.Mesh;

  constructor({ scene, world, x, z, yaw = 0, random }: HeapOptions) {
    this.scene = scene;
    this.world = world;
    this.home = { x, z, yaw };
    this.model = buildBundle(random);
    this.model.userData.moves = true; // carried and put down anywhere, so far detail measures it from where it lies now (#823)
    this.held = false;
    this.used = false; // on the pile
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.5, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = 0.15;
    this.model.add(this.proxy);
    this.putDown({ x, z }, yaw);
  }

  putDown(position: GroundSpot, yaw: number): void {
    this.held = false;
    this.scene.add(this.model);
    this.model.position.set(position.x, this.world.heightAt(position.x, position.z) + 0.01, position.z);
    this.model.rotation.set(0, yaw, 0);
  }

  /** Carried low in front of the camera, across your body. */
  pickUp(camera: THREE.Object3D): void {
    this.held = true;
    camera.add(this.model);
    holdInView(this.model, 'brushwood'); // its grip just out of shot (heldView.ts)
  }

  /** It goes on the fire: gone from the hand and the ground. */
  burn(): void {
    this.held = false;
    this.used = true;
    this.model.removeFromParent();
  }

  /** Back where it lay (the debug panel). */
  reset(): void {
    this.used = false;
    this.putDown(this.home, this.home.yaw);
  }

  worldPosition(): THREE.Vector3 {
    return this.model.getWorldPosition(new THREE.Vector3());
  }
}
