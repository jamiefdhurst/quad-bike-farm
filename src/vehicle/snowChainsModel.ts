import * as THREE from 'three';
import { linkChainGeometry } from '../world/kits/linkChain.ts';
import { TOR_TUB } from './torBody.ts';
import { R } from './cabModel.ts';

// The snow chains' look (#142), a ladder pattern set for the Tor's and Crag's 7.50 x 16 tyres: on each wheel a side chain round each sidewall
// and cross chains straight over the tread between them like the rungs of a ladder, a little slack so they lift off the tread between
// their ends; on the outer side the hook that closes the ring and the lever tensioner that pulls it tight. In the back, the canvas bag the
// spare sets live in, fuller with each set still in it. The chains are hidden until fitted; they turn with the wheel (its `spin` group).

const TYRE_W = 0.21; // as cabModel.ts's
const SIDE_R = R - 0.075; // the side chains' radius, on the sidewall below the tread's shoulder
const SIDE_X = TYRE_W / 2 + 0.006; // and how far out from the tyre's middle
const SHOULDER_X = 0.07; // where the tread's flat ends and a cross chain starts down over the shoulder
const RUNGS = 8; // cross chains round the tyre
const SLACK = 0.007; // how far a cross chain stands off the tread in its middle
const SAG = 0.012; // how far a side chain droops in towards the hub between two cross chains

const STEEL = new THREE.MeshStandardMaterial({ color: 0x9a9893, roughness: 0.4, metalness: 0.8 }); // hardened steel, dulled and a little rusty
const LEVER = new THREE.MeshStandardMaterial({ color: 0x8c2f22, roughness: 0.6, metalness: 0.3 }); // the tensioner's lever, painted red
const CANVAS = new THREE.MeshStandardMaterial({ color: 0x5f5d40, roughness: 0.95 }); // olive canvas
const CANVAS_DARK = new THREE.MeshStandardMaterial({ color: 0x4a4831, roughness: 0.95 }); // its seams and the end gathered in
const WEBBING = new THREE.MeshStandardMaterial({ color: 0x2c2a22, roughness: 0.9 }); // the straps and the handle
const BRASS = new THREE.MeshStandardMaterial({ color: 0x8a7440, roughness: 0.45, metalness: 0.7 }); // the eyelets

/** Where the bag lies on each (the body's frame, `bodyRoot`; the driver's left is +x): on the offside wheel hump in the Tor's tub, on the offside wheel box in the Crag's back. */
export const CHAIN_BAG_SPOTS: Record<string, { x: number; y: number; z: number }> = {
  tor: { x: -0.62, y: TOR_TUB.floor + 0.11, z: -1.12 },
  crag: { x: -0.68, y: 1.12, z: -1.3 },
};

const WHEELS = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];

/** A point at angle `a` round the axle (x), radius `r`, across at `x`. */
const round = (x: number, r: number, a: number) => new THREE.Vector3(x, Math.cos(a) * r, Math.sin(a) * r);

/** What `addSnowChains` keeps on the model: each wheel's chain, the bag and the boxes you look at to work on each. */
interface ChainParts { chains: THREE.Group[]; bag: THREE.Group; proxies: (THREE.Object3D | undefined)[] }

/** The model's chains, if `addSnowChains` gave it any. */
function chainParts(model: THREE.Object3D): ChainParts | undefined {
  return model.userData.snowChains;
}

/** One wheel's chain, in its spin group's frame (the axle along x, `side` the outer side's sign). */
export function buildWheelChain(side: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'snowChain';
  const pieces: THREE.BufferGeometry[] = [];
  // The links are a truck chain's, 38 mm long inside across the tread and 45 mm round the sides.
  // The cross chains: from the inner side chain up over the shoulder, across the tread a little slack, and down to the outer one.
  for (let k = 0; k < RUNGS; k++) {
    const a = (k / RUNGS) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    const top = R + 0.003; // just on the tread
    // Round each shoulder on a quarter ellipse, outside the tyre's corner, and straight over the tread between, bowed by the slack.
    for (let s = 0; s <= 4; s++) {
      const f = (s / 4) * (Math.PI / 2);
      pts.push(round(-side * (SHOULDER_X + (SIDE_X - SHOULDER_X) * Math.cos(f)), SIDE_R + (top - SIDE_R) * Math.sin(f), a));
    }
    for (let s = 1; s < 6; s++) {
      const u = s / 6;
      pts.push(round(side * SHOULDER_X * (u * 2 - 1), top + SLACK * Math.sin(u * Math.PI), a));
    }
    for (let s = 0; s <= 4; s++) {
      const f = (s / 4) * (Math.PI / 2);
      pts.push(round(side * (SHOULDER_X + (SIDE_X - SHOULDER_X) * Math.sin(f)), SIDE_R + (top - SIDE_R) * Math.cos(f), a));
    }
    pieces.push(linkChainGeometry(pts, { link: 0.038, wire: 0.0065, normal: (at) => new THREE.Vector3(0, at.y, at.z) }));
  }
  // The side chains: a ring round each sidewall, drooping in a little between the cross chains.
  for (const s of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    const steps = RUNGS * 8;
    for (let k = 0; k <= steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const droop = SAG * Math.sin(((k % 8) / 8) * Math.PI);
      pts.push(round(s * SIDE_X * side, SIDE_R - droop, a));
    }
    pieces.push(linkChainGeometry(pts, { link: 0.045, wire: 0.0065, normal: () => new THREE.Vector3(1, 0, 0) }));
  }
  for (const g of pieces) {
    const m = new THREE.Mesh(g, STEEL);
    m.userData.keep = true;
    group.add(m);
  }
  // On the outer side: the hook closing the ring, and opposite it the lever tensioner folded flat along the chain with its pivot.
  const outer = SIDE_X * side + side * 0.004;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.003, 5, 10, Math.PI * 1.3).rotateY(Math.PI / 2), STEEL);
  hook.name = 'chainHook';
  hook.position.copy(round(outer, SIDE_R - SAG, Math.PI / RUNGS)); // on the side chain where it droops most, halfway between two cross chains
  hook.rotation.x = -Math.PI / RUNGS;
  const tensioner = new THREE.Group();
  tensioner.name = 'chainTensioner';
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, 0.085), LEVER);
  lever.position.z = 0.03;
  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 8).rotateZ(Math.PI / 2), STEEL);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.03), STEEL);
  plate.position.z = -0.008;
  tensioner.add(lever, pivot, plate);
  const ta = Math.PI + Math.PI / RUNGS;
  tensioner.position.copy(round(outer + side * 0.003, SIDE_R - SAG, ta));
  tensioner.rotation.x = -ta; // lying along the chain where it is
  for (const o of [hook, lever, pivot, plate]) o.userData.keep = true;
  group.add(hook, tensioner);
  group.userData.keep = true;
  group.visible = false;
  return group;
}

/** The canvas bag the spare sets are carried in: a duffel lying along the vehicle, with two straps round it, a handle and the end drawn in. */
export function buildChainBag(): THREE.Group {
  const bag = new THREE.Group();
  bag.name = 'snowChainBag';
  const body = new THREE.Group();
  body.name = 'snowChainBagBody';
  const len = 0.4;
  const r = 0.085;
  // The canvas: a tube with its ends rounded off, squashed by what is in it, and a seam along the top.
  body.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len - r, 14, 3).rotateX(Math.PI / 2), CANVAS));
  for (const e of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX((e * Math.PI) / 2).scale(1, 1, 0.55), e > 0 ? CANVAS : CANVAS_DARK);
    end.position.z = (e * (len - r)) / 2;
    body.add(end);
  }
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, len - r), CANVAS_DARK);
  seam.position.y = r - 0.001;
  body.add(seam);
  // The drawn-in end: a puckered neck and the cord through brass eyelets.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.03, 10).rotateX(-Math.PI / 2), CANVAS_DARK);
  neck.position.z = -(len - r) / 2 - r * 0.55 - 0.008;
  body.add(neck);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const eyelet = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0018, 4, 8), BRASS);
    eyelet.position.set(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, -(len - r) / 2 - r * 0.42);
    body.add(eyelet);
  }
  // Two webbing straps round it, and the handle between them over the top.
  for (const z of [-0.09, 0.09]) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(r + 0.002, 0.004, 4, 20).scale(1, 1, 6), WEBBING);
    strap.position.z = z;
    body.add(strap);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.006, 5, 12, Math.PI).rotateY(Math.PI / 2).scale(1, 0.35, 1), WEBBING);
  handle.position.y = r;
  body.add(handle);
  body.traverse((o) => o instanceof THREE.Mesh && (o.userData.keep = true));
  bag.add(body);
  bag.userData.keep = true;
  bag.userData.radius = r;
  return bag;
}

/** Adds the (hidden) chains to each wheel of a Tor or Crag, and the bag in its back. Returns the bag, or null for anything else. */
export function addSnowChains(model: THREE.Object3D): THREE.Group | null {
  const spot = CHAIN_BAG_SPOTS[model.userData.variant];
  if (!spot) return null;
  const chains: THREE.Group[] = [];
  for (const name of WHEELS) {
    const wheel = model.getObjectByName(name);
    const spin = wheel?.getObjectByName('spin');
    if (!wheel || !spin) return null;
    const chain = buildWheelChain(name.endsWith('l') ? 1 : -1); // the left wheels are at +x (TOR_LAYOUT); the model's wheels are placed later, by the physics
    spin.add(chain);
    chains.push(chain);
    // What you look at to work on this wheel's chain: a box round the tyre, on the wheel (which steers) rather than its spin.
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(TYRE_W + 0.2, R * 2 + 0.06, R * 2 + 0.06), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.name = `chainProxy_${name}`;
    proxy.userData.keep = true;
    wheel.add(proxy);
  }
  const bag = buildChainBag();
  bag.position.set(spot.x, spot.y + bag.userData.radius - 0.004, spot.z); // its underside a few millimetres into what it lies on
  (model.getObjectByName('bodyRoot') ?? model).add(bag); // in the body's frame, as the tub's floor and the load space are
  const parts: ChainParts = { chains, bag, proxies: WHEELS.map((n) => model.getObjectByName(`chainProxy_${n}`)) };
  model.userData.snowChains = parts;
  return bag;
}

/** Shows the chains that are on and fills the bag with the sets still in it. */
export function setSnowChains(model: THREE.Object3D, snowChains: { fitted: readonly unknown[]; inBag: number }): void {
  const s = chainParts(model);
  if (!s) return;
  s.chains.forEach((c, i) => {
    const on = !!snowChains.fitted[i];
    if (c.visible !== on) c.visible = on;
  });
  const left = snowChains.inBag / snowChains.fitted.length;
  const body = s.bag.children[0];
  const squash = 0.3 + 0.7 * left; // an empty bag lies flat
  if (body.scale.y !== squash) {
    body.scale.set(1 + 0.15 * (1 - left), squash, 0.75 + 0.25 * left);
    body.position.y = -s.bag.userData.radius * (1 - squash);
  }
}

/** The box to look at for wheel `i`'s chain. */
export function snowChainTarget(model: THREE.Object3D, i: number): THREE.Object3D | null {
  return chainParts(model)?.proxies[i] ?? null;
}
