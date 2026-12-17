import * as THREE from 'three';
import { buildHelmet, placeGoggles, HELMET_LOOKS } from './helmetModel.ts';
import type { DonPose } from './helmetDon.ts';
import type { HoodHead } from './hood.ts';

/** What measuring her head reads of her rig (characterRig.ts): her model and root, her Head bone, and what she has on. */
export interface HeadRig { model: THREE.Object3D, root: THREE.Object3D, bones: Partial<Record<string, THREE.Object3D>>, outfitParts?: THREE.Object3D[] }

/** The girl a helmet is put on: who she is, her rig, and where her hands go to put it on. */
export interface HelmetGirl { character: { id: string }, rig: HeadRig, helmetAnchor?: THREE.Object3D | null }

/** A helmet lying loose: on the ground at (x, z), or on a vehicle's seat. */
export type LoosePlace = { x: number, z: number, parent?: undefined } | { parent: THREE.Object3D, local: THREE.Vector3, yaw?: number };

/** A helmet on a girl's head: its holder on her Head bone, the group it tilts in, the helmet, its size, and how it is set. */
interface Worn {
  holder: THREE.Group, inner: THREE.Group, helmet: THREE.Group, s: number, size: { radius: number, depth: number, height: number },
  rig: HeadRig, fit: number, lift: number, goggles: string | null,
}

// The helmets as you see them: one on each girl's head bone (shown while she wears it, tipped back on the head when she is on foot and
// has the goggles-up sort), and the loose ones lying on a seat or on the ground where npc/headgear.ts says. Pure state lives there; this is
// only Three.js.

const _v = new THREE.Vector3();
const _toRoot = new THREE.Matrix4();
export const RIM_BELOW_CROWN = 0.105; // metres from the top of her head to the helmet's rim

/** Sorted values' percentile. */
function pct(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
}

/**
 * Where a girl's head is, in her root's frame (metres): the top of her head, its width and its middle, from the vertices her Head bone
 * moves most. Her ponytail or fringe is left out by measuring the band just under the crown and ignoring the outliers. `own`: her own
 * meshes alone (her head and hair), leaving out what she has on (outfit.js, the hood: a polo collar's top under the coat moved it 2 mm).
 */
export function measureHead(rig: HeadRig, { own = false }: { own?: boolean } = {}): HoodHead | null {
  rig.model.updateMatrixWorld(true);
  // Into her root's frame by its inverse worked out once rather than for every point (as worldToLocal does): the very same numbers (#1642).
  const toRoot = _toRoot.copy(rig.root.matrixWorld).invert();
  const pts: THREE.Vector3[] = [];
  rig.model.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh) || !o.skeleton || (own && rig.outfitParts?.includes(o))) return;
    o.skeleton.update();
    const idx: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined = o.geometry.attributes.skinIndex;
    const wt: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined = o.geometry.attributes.skinWeight;
    if (!idx || !wt) return;
    // Straight from the arrays where they are plain (the order of a weight's raw numbers is its order normalised).
    const plain = !(idx instanceof THREE.InterleavedBufferAttribute) && !(wt instanceof THREE.InterleavedBufferAttribute) && idx.itemSize === 4 && wt.itemSize === 4
      ? { w: wt.array, b: idx.array }
      : null;
    const weight = plain ? (i: number, k: number): number => plain.w[i * 4 + k] : (i: number, k: number): number => wt.getComponent(i, k);
    const bone = plain ? (i: number, k: number): number => plain.b[i * 4 + k] : (i: number, k: number): number => idx.getComponent(i, k);
    const head = o.skeleton.bones.map((b) => b.name === 'Head');
    for (let i = 0; i < idx.count; i++) {
      let best = 0;
      for (let k = 1; k < 4; k++) if (weight(i, k) > weight(i, best)) best = k;
      if (!head[bone(i, best)]) continue;
      o.getVertexPosition(i, _v);
      pts.push(_v.clone().applyMatrix4(o.matrixWorld).applyMatrix4(toRoot));
    }
  });
  if (!pts.length) return null;
  const top = pct(pts.map((p) => p.y), 0.995);
  const band = pts.filter((p) => p.y > top - 0.09);
  const xs = band.map((p) => p.x);
  const zs = band.map((p) => p.z);
  // The skull's axis is the Head bone's, not the middle of the hair (a bob or a ponytail pulls that backwards).
  const headBone = rig.bones.Head;
  if (!headBone) throw new TypeError('measureHead: her rig has no Head bone');
  const axis = rig.root.worldToLocal(headBone.getWorldPosition(new THREE.Vector3()));
  return {
    top,
    x: axis.x,
    z: axis.z,
    width: pct(xs, 0.95) - pct(xs, 0.05),
    depth: pct(zs, 0.95) - pct(zs, 0.05),
  };
}

export class HelmetView {
  declare scene: THREE.Object3D;
  declare heightAt: (x: number, z: number) => number;
  declare worn: Record<string, Worn | undefined>;
  declare loose: Record<string, THREE.Group | undefined>;

  /** `heightAt(x, z)`: the ground. */
  constructor(scene: THREE.Object3D, heightAt: (x: number, z: number) => number) {
    this.scene = scene;
    this.heightAt = heightAt;
    this.worn = {}; // girl id -> { holder, inner, helmet }
    this.loose = {}; // girl id -> a helmet lying about
  }

  /** Puts a helmet on her head bone (hidden until she wears it), sized to her measured head; `setFit` sizes and lifts it from there. */
  dress(c: HelmetGirl): boolean {
    const id = c.character.id;
    const rig = c.rig;
    const head = measureHead(rig);
    const bone = rig.bones.Head;
    if (!head || !bone) return false;
    const helmet = buildHelmet(id);
    const size: Worn['size'] = helmet.userData.size;
    const s = Math.max(head.width / (size.radius * 2), head.depth / (size.depth * 2));
    const holder = new THREE.Group(); // at the rim, in the root's orientation when attached, so the tilt below is about the root's axes
    const inner = new THREE.Group();
    inner.add(helmet);
    holder.add(inner);
    helmet.scale.setScalar(s);
    // The rim sits about at brow height, a hand's breadth under the crown (`lift` moves it from there).
    holder.position.set(head.x, head.top - RIM_BELOW_CROWN, head.z);
    rig.root.add(holder);
    bone.attach(holder);
    holder.visible = false;
    this.worn[id] = { holder, inner, helmet, s, size, rig, fit: 1, lift: 0, goggles: HELMET_LOOKS[id]?.goggles ?? null };
    c.helmetAnchor = inner; // her hands go to it as she puts it on (companionDonning.js)
    this.looseFor(id);
    return true;
  }

  /** The girl's helmet on her head or off it; `tipBack` pushes it up on the back of her head (on foot, the lazy way). `fit` (a multiple of
   * the size measured from her head, to clear her hair) and `lift` (metres up) come from the tuning panel. `don`: helmetDon.js's pose while
   * she is putting it on (the helmet on its way up and over her head, and the goggles not yet down), or null. */
  setWorn(id: string, on: boolean, tipBack = false, fit = 1, lift = 0, don: DonPose | null = null): void {
    const w = this.worn[id];
    if (!w) return;
    w.holder.visible = on;
    if (!on) return;
    w.helmet.scale.setScalar(w.s * fit);
    const gg: THREE.Group | null = w.helmet.userData.parts.goggles;
    if (gg && w.goggles === 'down') placeGoggles(gg, don ? don.goggles : 1);
    if (don) {
      w.inner.rotation.x = don.helmet.tilt;
      w.inner.position.set(0, lift + don.helmet.y, don.helmet.z);
      w.lift = lift;
      return;
    }
    const target = tipBack ? 1 : 0;
    w.inner.rotation.x = THREE.MathUtils.lerp(w.inner.rotation.x, -0.18 * target, 0.2);
    w.inner.position.y = lift + THREE.MathUtils.lerp(w.inner.position.y - (w.lift ?? 0), 0.01 * target, 0.2);
    w.lift = lift;
    w.inner.position.z = THREE.MathUtils.lerp(w.inner.position.z, -0.015 * target, 0.2);
  }

  /**
   * Her loose helmet, made with her worn one at load (#1831) rather than the first time she puts it down, which built it in a frame of play.
   * Kept in the scene, hidden, so its programs are prepared with everything else behind the card.
   */
  looseFor(id: string): THREE.Group {
    let m = this.loose[id];
    if (!m) {
      m = this.loose[id] = buildHelmet(id);
      m.userData.where = null;
      m.visible = false;
      this.scene.add(m);
    }
    return m;
  }

  /** The loose helmet for a girl: on the ground at (x, z), on a vehicle's seat (a Three.js group and a local position) or not there (null). */
  setLoose(id: string, where: LoosePlace | null): void {
    let m = this.loose[id];
    if (!where) {
      if (m) m.visible = false;
      return;
    }
    m ??= this.looseFor(id);
    const key = where.parent ? `seat:${where.parent.uuid}` : `ground:${where.x.toFixed(2)},${where.z.toFixed(2)}`;
    if (m.userData.where !== key) {
      m.userData.where = key;
      if (where.parent) {
        where.parent.add(m);
        m.position.copy(where.local);
        m.rotation.set(0, where.yaw ?? 0, 0);
      } else {
        this.scene.add(m);
        // On its side on the grass, the rim towards a random way.
        m.position.set(where.x, this.heightAt(where.x, where.z) + 0.1, where.z);
        m.rotation.set(Math.PI / 2 + 0.3, (where.x * 7.1 + where.z * 3.3) % (Math.PI * 2), 0);
      }
    }
    m.visible = true;
  }
}
