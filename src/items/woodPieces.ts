import * as THREE from 'three';
import { SPLITTER } from '../vehicle/tractorModel.ts';
import { STACK_SHAPE, stackSlot } from './logSplitter.ts';
import { barkTexture, logEndTexture } from '../world/neighbourTextures.ts';
import { timberTexture } from '../world/kits/timber.ts';
import { fencePostPieces } from '../world/kits/fencing.ts';
import { createRandom } from '../core/random.ts';
import { streamFor } from '../world/propStreams.ts';
import { ROUND, LOG, type WoodKind, type WoodSpot } from './woodLoad.ts';
import { holdInView } from './heldView.ts';
import type { ItemWorld } from './itemShapes.ts';

// The rounds, the split logs and the stack they go in (items/logSplitter.ts is the logic). A round is a short length of trunk lying where the
// piles are; carry one at a time like the brushwood, put it on the splitter's beam, and the logs it makes lie on the ground to be carried to
// the stack. Drawn and held here; nothing in this file decides anything.

// The materials, made on first use (a canvas needs a page): bark with grain and lichen, and the cut face with its rings, a paler sapwood edge and a split, the
// textures the hop log on the Fern Trail has (#738's logs, taken in #683); flat browns where there is no page to paint on (a test without one).
interface WoodMaterials {
  bark: THREE.MeshStandardMaterial;
  barkPale: THREE.MeshStandardMaterial;
  heart: THREE.MeshStandardMaterial;
  split: THREE.MeshStandardMaterial;
  post: THREE.MeshStandardMaterial;
}
let made: WoodMaterials | null = null;
function materials(): WoodMaterials {
  if (made) return made;
  const painted = typeof document !== 'undefined';
  const random = createRandom(0x10c5);
  const barkMap = painted ? barkTexture(random) : null;
  made = {
    bark: new THREE.MeshStandardMaterial(painted ? { map: barkMap, color: 0xb0a08a, roughness: 0.95 } : { color: 0x4d3a28, roughness: 0.95 }),
    barkPale: new THREE.MeshStandardMaterial(painted ? { map: barkMap, roughness: 0.95 } : { color: 0x6a5238, roughness: 0.95 }),
    heart: new THREE.MeshStandardMaterial(painted ? { map: logEndTexture(random), roughness: 0.85 } : { color: 0xc9a46a, roughness: 0.85 }), // the cut face, fresh wood
    split: new THREE.MeshStandardMaterial(painted ? { map: timberTexture(random, 'bare', [196, 164, 112]), roughness: 0.85 } : { color: 0xc9a46a, roughness: 0.85 }), // the face a log is split along: bare grain
    post: new THREE.MeshStandardMaterial(painted ? { map: timberTexture(random, 'bare', [92, 72, 50]), roughness: 0.9 } : { color: 0x5a5148, roughness: 0.9 }),
  };
  return made;
}

export { ROUND, LOG }; // the sizes live with the trailer layout (items/woodLoad.ts), which is pure
const BEARER = 0.08; // m: the bearers the stack's lowest logs lie on

/** A round: a short bit of trunk, bark all round and a pale cut face at each end with a ring or two. */
export function buildRound(random: () => number): THREE.Group {
  const { bark, barkPale, heart } = materials();
  const g = new THREE.Group();
  g.name = 'woodRound';
  const r = ROUND.radius * (0.9 + random() * 0.2);
  const side = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.03, ROUND.height, 14, 1, true), random() < 0.5 ? bark : barkPale);
  g.add(side);
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 1.01, 14), heart);
    cap.rotation.x = -s * Math.PI / 2;
    cap.position.y = s * (ROUND.height / 2 + 0.001);
    g.add(cap);
  }
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** The geometry of one split log: half a round, lying with its flat face up and its length along z. Shared by the logs and the stack. */
export function logGeometry(): { half: THREE.CylinderGeometry, face: THREE.PlaneGeometry } {
  const r = LOG.radius * 0.95;
  const half = new THREE.CylinderGeometry(r, r, LOG.length, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2); // curved side down, flat face at y 0, length along z
  const face = new THREE.PlaneGeometry(r * 2, LOG.length).rotateX(-Math.PI / 2);
  return { half, face };
}

/** One split log as a mesh group: the bark side and the pale flat face. */
export function buildLog(): THREE.Group {
  const { bark, heart, split } = materials();
  const { half, face } = logGeometry();
  const g = new THREE.Group();
  g.name = 'woodLog';
  g.add(new THREE.Mesh(half, [bark, heart, heart]), new THREE.Mesh(face, split));
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** Where a round or a log is: lying, in your hands, on the beam, on a trailer, falling off one, or put away. */
export type WoodState = 'ground' | 'held' | 'beam' | 'trailer' | 'tipping' | 'hidden';

/** A round's or a log's own piece of the world, where it was dealt and how it looks. */
interface WoodPieceOptions {
  scene: THREE.Object3D;
  world: ItemWorld;
  kind: WoodKind;
  x?: number;
  z?: number;
  yaw?: number;
  gnarled?: boolean;
  random: () => number;
}

/** A round or a log you can pick up (E), carry (low across the camera, as the brushwood is), put down (G), put on the beam or add to the stack. */
export class WoodPiece {
  declare scene: THREE.Object3D;
  declare world: ItemWorld;
  declare kind: WoodKind;
  declare gnarled: boolean;
  declare model: THREE.Group;
  declare home: { x: number, z: number, yaw: number };
  declare state: WoodState;
  declare proxy: THREE.Mesh;

  constructor({ scene, world, kind, x = 0, z = 0, yaw = 0, gnarled = false, random }: WoodPieceOptions) {
    this.scene = scene;
    this.world = world;
    this.kind = kind;
    this.gnarled = gnarled;
    this.model = kind === 'round' ? buildRound(random) : buildLog();
    this.home = { x, z, yaw };
    this.state = 'hidden'; // 'ground' | 'held' | 'beam' | 'trailer' | 'tipping' | 'hidden'
    const w = kind === 'round' ? ROUND.radius * 2.4 : LOG.length * 1.4;
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, w), new THREE.MeshBasicMaterial({ visible: false }));
    this.model.add(this.proxy);
    this.hide();
  }

  get held(): boolean {
    return this.state === 'held';
  }

  get onGround(): boolean {
    return this.state === 'ground';
  }

  /** Lying in the tipping trailer's tub or on the bale trailer's bed, riding with it. */
  get onTrailer(): boolean {
    return this.state === 'trailer';
  }

  /** Lies on the ground at `position` ({ x, z }). A round stands on its end, a log lies on its curved side. */
  putDown(position: { x: number, z: number }, yaw = 0): void {
    this.state = 'ground';
    this.scene.add(this.model);
    const lift = this.kind === 'round' ? ROUND.height / 2 : LOG.radius * 0.95;
    this.model.position.set(position.x, this.world.heightAt(position.x, position.z) + lift, position.z);
    this.model.rotation.set(0, yaw, 0);
    this.proxy.position.y = 0.1;
  }

  /** Carried low in front of you, across the body. */
  pickUp(camera: THREE.Object3D): void {
    this.state = 'held';
    camera.add(this.model);
    holdInView(this.model, this.kind); // 'round' or 'log', its underside just out of shot (heldView.ts)
  }

  /** Stands on the splitter's beam (a child of the tractor's model, which carries it about). */
  putOnBeam(tractorModel: THREE.Object3D): void {
    this.state = 'beam';
    tractorModel.add(this.model);
    this.model.position.set(0, SPLITTER.roundY, SPLITTER.roundZ);
    this.model.rotation.set(0, 0, 0);
  }

  /** On a trailer (items/woodLoad.ts): a child of the part it rides on (`anchor`, the tub or the bale trailer's body) at `spot` in its frame. */
  putOnTrailer(anchor: THREE.Object3D, spot: WoodSpot): void {
    this.state = 'trailer';
    anchor.add(this.model);
    this.model.position.set(spot.x, spot.y, spot.z);
    this.model.rotation.set(0, spot.yaw, 0);
    this.proxy.position.y = 0.1;
  }

  /** In the air, tipped out of the tub: nobody can pick it up until it lands (vehicle/tipTrailer.ts puts it down). */
  tipping(): void {
    this.state = 'tipping';
  }

  /** Gone from the hand and the ground (stacked, split, or not dealt yet). */
  hide(): void {
    this.state = 'hidden';
    this.model.removeFromParent();
  }

  /** Back where it began (a round) or out of the way (a log). */
  reset(): void {
    if (this.kind === 'round') this.putDown(this.home, this.home.yaw);
    else this.hide();
  }

  worldPosition(): THREE.Vector3 {
    return this.model.getWorldPosition(new THREE.Vector3());
  }
}

/** Where the stack stands and which way it faces. */
export interface StackSite {
  x: number;
  z: number;
  yaw: number;
}

/** How one stacked log lies (StackView): scales of its girth, height and length, its turn and roll, and its shift along the stack and across it. */
interface LogLie { sx: number; sy: number; sl: number; yaw: number; roll: number; dx: number; dz: number }
const LEVEL: LogLie = { sx: 1, sy: 1, sl: 1, yaw: 0, roll: 0, dx: 0, dz: 0 };

/** The logs in the stack: one instanced mesh, `count` of its slots shown, laid out by stackSlot() from the stack's place and yaw. */
export class StackView {
  declare site: StackSite;
  declare heightAt: (x: number, z: number) => number;
  declare mesh: THREE.InstancedMesh;
  declare face: THREE.InstancedMesh;
  declare group: THREE.Group;
  declare proxy: THREE.Mesh;
  /** How each slot's log lies: its girth, height and length as a share of a log's, its turn and roll, and how far it sits off its slot. */
  declare lie: LogLie[];

  constructor({ scene, heightAt, site, capacity }: { scene: THREE.Object3D, heightAt: (x: number, z: number) => number, site: StackSite, capacity: number }) {
    this.site = site;
    this.heightAt = heightAt;
    const { bark, heart, split, post } = materials();
    const { half } = logGeometry();
    this.mesh = new THREE.InstancedMesh(half, [bark, heart, heart], capacity);
    this.face = new THREE.InstancedMesh(logGeometry().face, split, capacity);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.face.receiveShadow = true;
    this.group = new THREE.Group();
    this.group.name = 'logStack';
    this.group.add(this.mesh, this.face);
    const half_ = (STACK_SHAPE.perLayer * STACK_SHAPE.spacing) / 2 + 0.1;
    // Laid to the ground under its two ends rather than level at its middle, so on a slope neither bearer runs into the grass nor stands off it
    // (#738's recheck). Only its height and a degree or two of roll: where it stands and which way it faces are as they were.
    const end = (s: number): number => heightAt(site.x + s * half_ * Math.cos(site.yaw), site.z - s * half_ * Math.sin(site.yaw));
    const left = end(-1);
    const right = end(1);
    this.group.position.set(site.x, (left + right) / 2, site.z);
    this.group.rotation.set(0, site.yaw, Math.atan2(right - left, half_ * 2), 'YXZ');
    // Two stakes at the ends so it reads as a stack and not a heap, with a rail across the top of each pair, the lowest logs on two bearers, and the box that is looked at to add to it.
    // The stakes are the fencing kit's short post, capped (#738), stood 7 cm into the ground as a fence's is; the rail sits under the caps.
    for (const s of [-1, 1]) {
      for (const z of [-0.2, 0.2]) {
        for (const { geo } of fencePostPieces('short')) {
          const p = new THREE.Mesh(geo, post);
          p.position.set(s * (half_ + 0.025), 0, z); // its inner face where the round stake's was, so the stack fits between as before
          p.castShadow = true;
          this.group.add(p);
        }
      }
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.56), post); // nailed across the pair's outer faces under the caps
      tie.position.set(s * (half_ + 0.025 + 0.095), 1.07, 0);
      this.group.add(tie);
    }
    for (const z of [-0.12, 0.12]) {
      const bearer = new THREE.Mesh(new THREE.BoxGeometry(half_ * 2 - 0.05, 0.09, 0.1), post);
      bearer.position.set(0, 0.04, z);
      bearer.castShadow = bearer.receiveShadow = true;
      this.group.add(bearer);
    }
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(half_ * 2 + 0.3, 1.2, 0.8), new THREE.MeshBasicMaterial({ visible: false }));
    this.proxy.position.y = 0.6;
    this.group.add(this.proxy);
    scene.add(this.group);
    const random = streamFor('woodStackLie');
    this.lie = Array.from({ length: capacity }, () => ({
      sx: 0.82 + random() * 0.24, sy: 0.78 + random() * 0.22, sl: 0.9 + random() * 0.16,
      yaw: (random() - 0.5) * 0.16, roll: (random() - 0.5) * 1.0, dx: (random() - 0.5) * 0.02, dz: (random() - 0.5) * 0.07,
    }));
    this.set(0);
  }

  /** Shows the first `count` slots. */
  set(count: number): void {
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const size = new THREE.Vector3();
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    for (let i = 0; i < count; i++) {
      const s = stackSlot(i);
      // Each log a little different in girth, length and lie, as split logs are, its foot still on the layer under it (#1358).
      const lie = this.lie[i] ?? LEVEL;
      at.set(s.x + lie.dx, s.y + LOG.radius * 0.95 * lie.sy + BEARER, s.z + lie.dz); // the origin is the flat face, so the curved side hangs below it; the bearers lift the lowest layer
      turn.setFromEuler(euler.set(0, lie.yaw, lie.roll));
      m.compose(at, turn, size.set(lie.sx, lie.sy, lie.sl));
      this.mesh.setMatrixAt(i, m);
      this.face.setMatrixAt(i, m);
    }
    this.mesh.count = count;
    this.face.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.face.instanceMatrix.needsUpdate = true;
    // Bounded again over the logs now there: three works an instanced mesh's bounds out once and keeps them, so a stack first drawn empty was
    // culled for good and the logs put on it never seen (found shooting it for #738).
    this.mesh.boundingSphere = null;
    this.face.boundingSphere = null;
  }

  /** The world position of slot `index` (where a carried log is placed). */
  slotWorld(index: number): { x: number, z: number } {
    const s = stackSlot(index);
    const c = Math.cos(this.site.yaw);
    const n = Math.sin(this.site.yaw);
    return { x: this.site.x + s.x * c + s.z * n, z: this.site.z - s.x * n + s.z * c };
  }
}
