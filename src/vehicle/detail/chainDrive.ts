import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHAIN_LOOK, chainLoop, linkPlaces, shownWear, sprocketOutline, teethFor, type ChainPoint, type ChainWear, type Sprocket } from '../chainShape.ts';
import { partMark } from '../partMarks.ts';
import { sampleMesh, type Kit } from '../../world/kits/catalogue.ts';

// A drive chain and its two sprockets for the chain-driven vehicles (#48): toothed sprockets and a chain of plates and rollers that follows
// how stretched the quad's chain is (chainShape.js has the shapes, pure). `buildChainDrive` adds it to a model and returns the drive, which
// Quad calls every frame with `set(wear)` (moves the links only when the picture changes) and `spin(angle)` (the rear wheel's turn).

const OILED = new THREE.Color(0x3a3937);
const RUSTY = new THREE.Color(0x9e5c2c);
const SPROCKET_OILED = new THREE.Color(0x7d8083);
const SPROCKET_RUSTY = new THREE.Color(0x7a4a2a);

/** How slack a chain is drawn at most with its case on: past this it would hang out through the bottom of the farm bike's. */
const SHUT_SLACK = 0.5;

/** The chain as drawn: how slack, how hooked the teeth, whether it is off and how dry. */
type Shown = { slack: number; hook: number; off: boolean; dry: number };

/** A chain drive on a model: what Quad sets as the chain wears and spins with the rear wheel. */
export interface ChainDrive {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  chain: THREE.Mesh;
  front: THREE.Mesh;
  rear: THREE.Mesh;
  readonly shown: Shown | null;
  set(wear: ChainWear): void;
  spin(angle: number): void;
}

/** A sprocket with its axis along x, about the origin: `width` thick, the rollers' circle at `r`, worn by `hook`. */
export function sprocketGeometry(r: number, hook: number, width = 0.006): THREE.BufferGeometry {
  const outline = sprocketOutline(r, teethFor(r), hook);
  const shape = new THREE.Shape();
  outline.forEach(([a, rad], i) => {
    const z = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) shape.moveTo(z, y);
    else shape.lineTo(z, y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, steps: 1 });
  geo.rotateY(-Math.PI / 2); // the shape's x (z here) is forward and the extrusion runs along -x
  geo.translate(width / 2, 0, 0);
  return geo;
}

type LinkPlace = ChainPoint & { angle: number };
/** A link as it lies along z about the origin: a wide outer one, and the narrower inner one between two. */
const LINKS = [new THREE.BoxGeometry(0.0074, 0.0112, 0.0108), new THREE.BoxGeometry(0.0046, 0.0102, 0.0108)];

/** The links of a chain along `places`: a wide outer link alternating with a narrower inner one, each one box, about x = 0. */
export function chainGeometry(places: readonly LinkPlace[]): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  return mergeGeometries(places.map((p, i) => LINKS[i % 2].clone().applyMatrix4(m.makeRotationX(-p.angle).setPosition(0, p.y, p.z))));
}

/**
 * Moves the links of a chain made by `chainGeometry` to `places`, making nothing, as a chain stretches, jumps and is mended in play (#1893). One
 * made with more links than there are places keeps the rest at no size at the last place, where they draw nothing.
 */
export function layChain(geo: THREE.BufferGeometry, places: readonly LinkPlace[]): void {
  const position = geo.getAttribute('position');
  const normal = geo.getAttribute('normal');
  const each = LINKS[0].getAttribute('position').count;
  for (let link = 0; link * each < position.count; link++) {
    const p = places[Math.min(link, places.length - 1)];
    const size = link < places.length ? 1 : 0;
    const from = LINKS[link % 2].getAttribute('position');
    const facing = LINKS[link % 2].getAttribute('normal');
    const c = Math.cos(p.angle);
    const s = Math.sin(p.angle);
    for (let v = 0; v < each; v++) {
      const y = from.getY(v) * size;
      const z = from.getZ(v) * size;
      position.setXYZ(link * each + v, from.getX(v) * size, p.y + y * c + z * s, p.z - y * s + z * c);
      normal.setXYZ(link * each + v, facing.getX(v), facing.getY(v) * c + facing.getZ(v) * s, facing.getZ(v) * c - facing.getY(v) * s);
    }
  }
  position.needsUpdate = true;
  normal.needsUpdate = true;
  geo.computeBoundingSphere();
  if (geo.boundingBox) geo.computeBoundingBox();
}

/** The places of the longest a chain between these sprockets is ever shown: its links are made once, for this many. */
function longestChain(front: Sprocket, rear: Sprocket): LinkPlace[] {
  let most = linkPlaces(chainLoop(front, rear, { off: true })).places;
  for (let slack = 0; slack <= 1 + CHAIN_LOOK.slackStep; slack += CHAIN_LOOK.slackStep) {
    const { places } = linkPlaces(chainLoop(front, rear, { slack }));
    if (places.length > most.length) most = places;
  }
  return most;
}

/**
 * Adds the chain drive to `parent`. `front` and `rear` are the sprockets' centres and the radius their rollers sit at ({ y, z, r } in
 * `parent`'s frame), `x` the chain's plane; `guard` false where the model names its own chainguard, `shut` says whether a case is on over it all: the
 * chain is then held inside it however slack it is, and its sprockets are plain discs. Returns the drive (`set`, `spin`, and the meshes by name).
 */
export function buildChainDrive(
  parent: THREE.Object3D,
  { x, front, rear, width = 0.006, sprocketColour = null, guard = true, shut }: { x: number; front: Sprocket; rear: Sprocket; width?: number; sprocketColour?: THREE.ColorRepresentation | null; guard?: boolean; shut?: () => boolean },
): ChainDrive {
  const group = new THREE.Group();
  group.name = 'chainDrive';
  group.userData.keep = true;
  parent.add(group);
  const chainMat = new THREE.MeshStandardMaterial({ color: OILED, roughness: 0.45, metalness: 0.85 });
  const sprocketMat = new THREE.MeshStandardMaterial({ color: sprocketColour ?? SPROCKET_OILED, roughness: 0.5, metalness: 0.8 });
  let closed = !!shut;
  const wheelOf = (r: number, hook: number): THREE.BufferGeometry => (closed ? new THREE.CylinderGeometry(r + 0.003, r + 0.003, width, 20).rotateZ(Math.PI / 2) : sprocketGeometry(r, hook, width));
  const frontMesh = new THREE.Mesh(wheelOf(front.r, 0), sprocketMat);
  frontMesh.name = 'chainFrontSprocket';
  frontMesh.position.set(x, front.y, front.z);
  const rearMesh = new THREE.Mesh(wheelOf(rear.r, 0), sprocketMat);
  rearMesh.name = 'chainRearSprocket';
  rearMesh.position.set(x, rear.y, rear.z);
  const chain = new THREE.Mesh(chainGeometry(longestChain(front, rear)), chainMat);
  chain.name = 'chain';
  chain.position.x = x;
  group.add(frontMesh, rearMesh, chain);
  // Where the jobs by hand on the chain are worked (#1466, workshop/handJob.ts PARTS), on every chain-driven model: the chainguard over the
  // top run's middle, the rear axle's nut on the rear sprocket's centre out from the chain, and the adjuster just behind it.
  const out = Math.sign(x) || 1;
  const back = Math.sign(rear.z - front.z) || -1;
  if (guard) partMark(group, 'chainGuard', x, (front.y + front.r + rear.y + rear.r) / 2 + 0.025, (front.z + rear.z) / 2);
  partMark(group, 'rearAxle', x + out * 0.03, rear.y, rear.z);
  partMark(group, 'chainAdjuster', x + out * 0.03, rear.y, rear.z + back * (rear.r + 0.03));

  const sprockets = new Map<string, THREE.BufferGeometry>(); // geometry by sprocket and hook, so wearing and mending don't build the same ones again
  const sprocketFor = (c: Sprocket, hook: number) => {
    const key = `${c.r}:${closed ? 'shut' : hook}`;
    let geo = sprockets.get(key);
    if (!geo) {
      geo = wheelOf(c.r, hook);
      sprockets.set(key, geo);
    }
    return geo;
  };
  if (shut) { // its toothed ones made now, for when the case comes off, and not in play
    closed = false;
    for (const c of [front, rear]) sprocketFor(c, 0);
    closed = true;
  }
  const baseColour = new THREE.Color(sprocketColour ?? SPROCKET_OILED);
  let shown: Shown | null = null;
  const drive: ChainDrive = {
    group,
    /** The materials this changes as the chain wears: kept out of the mud and wear coat, which would copy them and so hide the change. */
    materials: [chainMat, sprocketMat],
    chain,
    front: frontMesh,
    rear: rearMesh,
    /** What is drawn now ({ slack, hook, off, dry } as shown), null before the first set. */
    get shown() {
      return shown;
    },
    /** Draw the chain as worn: the links are moved when the slack or whether it is off change, and the teeth changed as they wear; the rust follows how dry it is. */
    set(wear: ChainWear) {
      const w = shownWear(wear);
      const was = closed;
      closed = shut?.() ?? false;
      const dry = Math.round(w.dry * 20) / 20;
      if (!shown || dry !== shown.dry) {
        chainMat.color.copy(OILED).lerp(RUSTY, dry ** 1.3);
        chainMat.roughness = 0.45 + 0.5 * dry;
        chainMat.metalness = 0.85 - 0.7 * dry;
        sprocketMat.color.copy(baseColour).lerp(SPROCKET_RUSTY, 0.55 * dry ** 1.3);
      }
      if (!shown || closed !== was || w.slack !== shown.slack || w.off !== shown.off) {
        layChain(chain.geometry, linkPlaces(chainLoop(front, rear, closed ? { slack: w.off ? SHUT_SLACK : Math.min(w.slack, SHUT_SLACK) } : { slack: w.slack, off: w.off })).places);
      }
      if (!shown || closed !== was || w.hook !== shown.hook) {
        frontMesh.geometry = sprocketFor(front, w.hook);
        rearMesh.geometry = sprocketFor(rear, w.hook);
      }
      shown = { ...w, dry };
    },
    /** Turn the sprockets with the rear wheel (the front one goes faster by the ratio of their rollers' circles). */
    spin(angle: number) {
      rearMesh.rotation.x = angle;
      frontMesh.rotation.x = (angle * rear.r) / front.r;
    },
  };
  drive.set({ slack: 0, hook: 0, off: false, dry: 0 });
  group.userData.drive = drive; // Quad finds it by the group's name
  return drive;
}

/** What the chain drive kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Chain drive',
  about: 'The chain and sprockets on a chain-driven model, worn and spun by the quad\'s own code',
  helpers: {
    chainGeometry: 'the chain from links laid by chainShape; buildChainDrive is how a vehicle takes one',
    layChain: 'where the links lie, as positions',
  },
  pieces: [
    {
      name: 'buildChainDrive', about: 'A chain drive between two sprockets with the job marks on it, added to a parent: sprockets, one mesh of chain, `set` and `spin`',
      takes: 'parent, { x, front, rear, width, sprocketColour, guard, shut }', sample: (): THREE.Object3D => {
        const parent = new THREE.Group();
        buildChainDrive(parent, { x: 0, front: { y: 0.3, z: 0.1, r: 0.04 }, rear: { y: 0.3, z: -0.4, r: 0.075 } });
        return parent;
      },
    },
    {
      name: 'sprocketGeometry', about: 'A toothed sprocket with its axis along x about the origin, its teeth worn by `hook`',
      takes: 'r, hook, width', sample: () => sampleMesh(sprocketGeometry(0.075, 0)),
    },
  ],
};
