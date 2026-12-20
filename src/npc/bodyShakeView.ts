import * as THREE from 'three';
import { REGIONS, stillShake, shakeStep, shakeOffsets, shakeWeights, jolt, DEFAULT_BODY_SHAKE_PARAMS } from './bodyShake.ts';
import type { ShakeState } from './bodyShake.ts';

type ShakeParams = typeof DEFAULT_BODY_SHAKE_PARAMS;

/** Her figure's amounts, as the shake reads them (figure.ts). */
type ShakeFigure = { bust?: number, hips?: number };

/** A point in her body frame. */
interface BodyPoint { x: number, y: number, z: number }

/** What her body's give reads of her rig (characterRig.ts): her model and bones, what she has on, and its hook for readying shaders. */
export interface ShakeRig {
  model: THREE.Object3D,
  bones: Partial<Record<string, THREE.Object3D>>,
  outfitParts?: THREE.Object3D[],
  shadersAhead?: ((meshes: THREE.Mesh[]) => void) | null,
  clothWind?: { windAhead(mesh: THREE.Object3D): void },
}

/** Her body frame, and what shakeWeights needs from it (bodyFrame). */
interface ShakeFrame {
  toBody: (v: THREE.Vector3) => BodyPoint,
  apex: BodyPoint,
  bust: number,
  arms: Record<'L' | 'R', { y: number, z: number }>,
  hip: BodyPoint,
  knee: BodyPoint,
  skinOf: Record<'armL' | 'armR' | 'legL' | 'legR', Set<number>>,
}

/** An attribute's version, as the stamp reads it (an interleaved one has none). */
const versionOf = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number | undefined => (a instanceof THREE.BufferAttribute ? a.version : undefined);

// Her body giving with the shake (bodyShake.js) on the model: each of her skinned meshes, her body and every garment made from it,
// gets a weight per region from where it is in her bind pose, and its material is patched to add each region's offset to its
// vertices before skinning, so her clothes move with her and nothing comes through. The offsets are worked out once a frame in
// world metres and carried into each region's bone, and shared by every material she wears. Run by the rig after her posing.

const _at = new THREE.Vector3();
const _raw = new THREE.Vector3();
const _a = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _m3 = new THREE.Matrix3();
const _d = new THREE.Vector3();
const ACCEL = [0, 0, 0];

export class BodyShake {
  declare rig: ShakeRig;
  declare figure: () => ShakeFigure;
  declare params: ShakeParams;
  declare state: ShakeState;
  declare heave: number;
  declare offsets: Record<string, number[]>;
  declare uniform: { value: THREE.Vector3[] };
  declare meshes: Set<THREE.SkinnedMesh>;
  declare weighed: WeakMap<THREE.SkinnedMesh, string>;
  declare parts: THREE.Object3D[] | null;
  declare partCount: number;
  declare prev: THREE.Vector3 | null;
  declare vel: THREE.Vector3;
  declare accel: THREE.Vector3;
  declare bodyMesh: THREE.SkinnedMesh | undefined;
  declare kept: { stamp: string, frame: ShakeFrame | null } | undefined;

  /**
   * `rig`: her CharacterRig (her body the first skinned mesh in it). `figure`: returns her figure.js amounts. `params`: the shared tuning.
   */
  constructor(rig: ShakeRig, { figure = () => ({}), params = DEFAULT_BODY_SHAKE_PARAMS }: { figure?: () => ShakeFigure, params?: ShakeParams } = {}) {
    this.rig = rig;
    this.figure = figure;
    this.params = params;
    this.state = stillShake();
    this.heave = 0; // the seat's heave while she sits on something running (metres, up), set by the companion
    this.offsets = {};
    this.uniform = { value: REGIONS.map(() => new THREE.Vector3()) };
    this.meshes = new Set();
    this.weighed = new WeakMap(); // mesh -> what it was weighed from (its points and her figure), so it is weighed once
    this.parts = null;
    this.partCount = -1;
    this.prev = null;
    this.vel = new THREE.Vector3();
    this.accel = new THREE.Vector3();
  }

  /** A jolt from nowhere, to watch her settle. */
  jolt(speed?: number): void {
    jolt(this.state, speed);
  }

  /** How far her bust is moved now, in centimetres (the panel's watch). */
  get bustCm(): number {
    const o = this.offsets.bust;
    return o ? Math.hypot(o[0], o[1], o[2]) * 100 : 0;
  }

  update(dt: number): void {
    const body = this.body();
    if (!body) return;
    this.dress(body);
    // How her chest is being thrown about, from where it has been (as the ponytail's band).
    const chest = this.rig.bones.Spine1 ?? this.rig.bones.Spine;
    if (!chest) throw new TypeError('BodyShake: her rig has no chest bone');
    chest.updateWorldMatrix(true, false);
    const at = _at.setFromMatrixPosition(chest.matrixWorld);
    if (dt > 1e-4) {
      if (!this.prev || this.prev.distanceToSquared(at) > 1) {
        this.prev = at.clone();
        this.vel.set(0, 0, 0);
        this.accel.set(0, 0, 0);
      } else {
        _a.subVectors(at, this.prev).divideScalar(dt);
        const raw = _raw.copy(_a).sub(this.vel).divideScalar(dt);
        this.vel.copy(_a);
        this.prev.copy(at);
        if (raw.length() > 60) raw.setLength(60); // a jolt, not a teleport
        this.accel.lerp(raw, Math.min(1, dt * 25)); // smoothed a little: frame to frame her bones jitter
      }
      this.accel.toArray(ACCEL);
      shakeStep(this.state, ACCEL, Math.min(dt, 0.1), this.params);
    }
    shakeOffsets(this.state, this.heave, this.params, this.figure(), this.offsets);
    // Each region's offset carried from the world into her bind pose through its bone, so the skinning carries it back out.
    body.updateWorldMatrix(true, false);
    const sk = body.skeleton;
    REGIONS.forEach((r, i) => {
      const out = this.uniform.value[i];
      const bone = this.rig.bones[r.bone];
      const k = bone ? sk.bones.findIndex((b) => b === bone) : -1;
      if (!bone || k < 0) return out.set(0, 0, 0);
      bone.updateWorldMatrix(false, false);
      _m.copy(body.matrixWorld).multiply(body.bindMatrixInverse).multiply(bone.matrixWorld).multiply(sk.boneInverses[k]).multiply(body.bindMatrix);
      _m3.setFromMatrix4(_m).invert();
      out.copy(_d.fromArray(this.offsets[r.spring])).applyMatrix3(_m3);
    });
  }

  body(): THREE.SkinnedMesh | undefined {
    if (this.bodyMesh) return this.bodyMesh;
    this.rig.model.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh && !this.bodyMesh) this.bodyMesh = o;
    });
    return this.bodyMesh;
  }

  /**
   * Weights and a patched material for her body and any garment not seen before (a refit replaces them all). Only what is new or has moved
   * since it was weighed is weighed again (#1642: all of her was, every change of clothes): her body when her figure changes, and with it
   * everything on her; a garment kept from her last fitting keeps its weights unless the fitting moved its points.
   */
  dress(body: THREE.SkinnedMesh): void {
    const parts = this.rig.outfitParts ?? [];
    if (parts === this.parts && parts.length === this.partCount && this.meshes.has(body)) return;
    this.parts = parts;
    this.partCount = parts.length;
    const meshes = [body];
    for (const p of parts) p.traverse((o) => o instanceof THREE.SkinnedMesh && o.skeleton === body.skeleton && meshes.push(o));
    for (const m of meshes) if (!this.weighOne(m, body)) return; // her bones aren't all there: tried again next time her clothes change
    // Patched now, so its programs are asked for now (outfit.js readyGarmentShaders, #1805): one readied ahead (weighAhead) already has them.
    // The wind's patch on an open shirt goes on first, or the one asked for would be a program it never draws with (#1950).
    for (const m of meshes) this.rig.clothWind?.windAhead(m);
    this.rig.shadersAhead?.(meshes.filter((m) => !this.meshes.has(m)));
    for (const m of meshes) this.meshes.add(m);
    for (const m of this.meshes) if (!m.parent) this.meshes.delete(m);
  }

  /** A garment made for a change of clothes weighed and patched before it goes on her (fitter.js, #1642), not in the swap's frame. */
  weighAhead(mesh: THREE.Object3D): void {
    const body = this.body();
    // Once her body is weighed (a garment cut from her body takes its weights), as the first dress does it.
    if (body && this.weighed.has(body) && mesh instanceof THREE.SkinnedMesh && mesh.skeleton === body.skeleton) this.weighOne(mesh, body);
  }

  /**
   * What `m` is weighed from: her body by her figure (her hair moved under a hood or a hat is nowhere her shake weighs); a garment by its
   * points and her body's.
   */
  stampOf(m: THREE.SkinnedMesh, body: THREE.SkinnedMesh, figure: ShakeFigure): string {
    const of = `${body.geometry.uuid} ${JSON.stringify(figure)}`;
    return m === body ? of : `${m.geometry.uuid} ${versionOf(m.geometry.attributes.position)} ${of}`;
  }

  /** Weighs `m` if it is new or has moved since it was weighed, and patches its material. False if her bones aren't all there. */
  weighOne(m: THREE.SkinnedMesh, body: THREE.SkinnedMesh): boolean {
    const figure = this.figure();
    const stamp = this.stampOf(m, body, figure);
    if (this.weighed.get(m) !== stamp || !m.geometry.attributes.shakeA) {
      if (m.userData.shakeFrom && m !== body) fromBody(m, body);
      else {
        const frame = this.frameFor(body, figure);
        if (!frame) return false;
        weigh(m, frame);
      }
      this.weighed.set(m, stamp);
    }
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) patch(mat, this.uniform);
    return true;
  }

  /** Her body frame (bodyFrame), worked out again only when her body or her figure changes. */
  frameFor(body: THREE.SkinnedMesh, figure: ShakeFigure): ShakeFrame | null {
    const stamp = this.stampOf(body, body, figure);
    if (this.kept?.stamp !== stamp) this.kept = { stamp, frame: bodyFrame(body, figure) };
    return this.kept.frame;
  }
}

/** figure.js's body frame from her skeleton, and what shakeWeights needs from it. Null if her bones aren't all there. */
function bodyFrame(body: THREE.SkinnedMesh, figure: ShakeFigure): ShakeFrame | null {
  const sk = body.skeleton;
  const bind = (name: string): THREE.Vector3 | null => {
    const i = sk.bones.findIndex((b) => b.name === name);
    return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  };
  const names = ['Hips', 'Neck', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg'] as const;
  const [Hips, Neck, LeftArm, RightArm, LeftForeArm, RightForeArm, LeftUpLeg, LeftLeg] = names.map((n) => bind(n));
  if (!Hips || !Neck || !LeftArm || !RightArm || !LeftForeArm || !RightForeArm || !LeftUpLeg || !LeftLeg) return null;
  const unit = Neck.distanceTo(Hips);
  const up = Neck.clone().sub(Hips).normalize();
  const left = LeftArm.clone().sub(RightArm);
  left.addScaledVector(up, -left.dot(up)).normalize();
  const front = new THREE.Vector3().crossVectors(left, up);
  const p = new THREE.Vector3();
  const toBody = (v: THREE.Vector3): BodyPoint => {
    p.copy(v).sub(Hips);
    return { x: p.dot(left) / unit, y: p.dot(up) / unit, z: p.dot(front) / unit };
  };
  // The bust's apex, as figure.js finds it: the frontmost point of her chest on her left.
  const pos = body.geometry.attributes.position;
  const v = new THREE.Vector3();
  let apex: BodyPoint | null = null;
  for (let i = 0; i < pos.count; i++) {
    const q = toBody(v.fromBufferAttribute(pos, i));
    if (q.x > 0.02 && q.x < 0.4 && q.y > 0.55 && q.y < 0.9 && (!apex || q.z > apex.z)) apex = q;
  }
  if (!apex) return null;
  const mid = (a: THREE.Vector3, c: THREE.Vector3): { y: number, z: number } => {
    const q = toBody(a.clone().lerp(c, 0.5));
    return { y: q.y, z: q.z };
  };
  const bones = (re: RegExp): Set<number> => new Set(sk.bones.map((x, i) => (re.test(x.name) ? i : -1)).filter((i) => i >= 0));
  return {
    toBody,
    apex,
    bust: figure.bust ?? 1,
    arms: { L: mid(LeftArm, LeftForeArm), R: mid(RightArm, RightForeArm) },
    hip: toBody(LeftUpLeg),
    knee: toBody(LeftLeg),
    skinOf: { armL: bones(/^LeftArm$/), armR: bones(/^RightArm$/), legL: bones(/^LeftUpLeg$/), legR: bones(/^RightUpLeg$/) },
  };
}

/**
 * Each vertex's region weights, as three attributes: bust, belly and seat; her arms; her thighs. None is a vec4, because a mesh
 * drawn without them (anything sharing a patched material) reads a missing vec4's fourth as 1, and a vec3 or vec2 as all 0.
 */
function weigh(mesh: THREE.SkinnedMesh, frame: ShakeFrame): void {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  const A = new Float32Array(pos.count * 3);
  const B = new Float32Array(pos.count * 2);
  const C = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();
  const skin = { armL: 0, armR: 0, legL: 0, legR: 0 };
  const keys = ['armL', 'armR', 'legL', 'legR'] as const; // skin's keys, in its order
  for (let i = 0; i < pos.count; i++) {
    for (const k of keys) skin[k] = 0;
    for (let c = 0; c < 4; c++) {
      const bone = si.getComponent(i, c);
      const w = sw.getComponent(i, c);
      for (const k of keys) if (frame.skinOf[k].has(bone)) skin[k] += w;
    }
    const w = shakeWeights(frame.toBody(v.fromBufferAttribute(pos, i)), skin, frame);
    const [bust, belly, armL, armR, seat, thighL, thighR] = w;
    A.set([bust, belly, seat], i * 3);
    B.set([armL, armR], i * 2);
    C.set([thighL, thighR], i * 2);
  }
  geo.setAttribute('shakeA', new THREE.BufferAttribute(A, 3));
  geo.setAttribute('shakeB', new THREE.BufferAttribute(B, 2));
  geo.setAttribute('shakeC', new THREE.BufferAttribute(C, 2));
}

/**
 * A piece cut from her own body (the skin in an open polo's V, outfit.js) weighed as the points of her body it lies on: each of its
 * points' `shakeFrom` ([[body vertex, share], ...]) blends her body's weights, so it moves exactly as her body does under it. Her body
 * is weighed first (it is first in `dress`'s list).
 */
function fromBody(mesh: THREE.SkinnedMesh, body: THREE.SkinnedMesh): void {
  const geo = mesh.geometry;
  const n = geo.attributes.position.count;
  const out: Record<string, Float32Array> = {};
  const from: number[][][] = mesh.userData.shakeFrom;
  const sizes = [['shakeA', 3], ['shakeB', 2], ['shakeC', 2]] as const;
  for (const [name, size] of sizes) {
    const src = body.geometry.attributes[name].array;
    const dst = new Float32Array(n * size);
    from.forEach((pairs, i) => {
      for (const [j, w] of pairs) for (let k = 0; k < size; k++) dst[i * size + k] += src[j * size + k] * w;
    });
    out[name] = dst;
  }
  for (const [name, size] of sizes) geo.setAttribute(name, new THREE.BufferAttribute(out[name], size));
}

/** Adds the regions' offsets to the vertices before skinning, after anything the material already does (the plaid, mud). */
function patch(material: THREE.Material, uniform: { value: THREE.Vector3[] }): void {
  if (material.userData.bodyShake) return;
  material.userData.bodyShake = true;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.shakeOff = uniform;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `attribute vec3 shakeA;\nattribute vec2 shakeB;\nattribute vec2 shakeC;\nuniform vec3 shakeOff[${REGIONS.length}];\nvoid main() {`)
      .replace(
        '#include <skinning_vertex>',
        `transformed += shakeA.x * shakeOff[0] + shakeA.y * shakeOff[1] + shakeB.x * shakeOff[2] + shakeB.y * shakeOff[3]
          + shakeA.z * shakeOff[4] + shakeC.x * shakeOff[5] + shakeC.y * shakeOff[6];
        #include <skinning_vertex>`,
      );
  };
  material.customProgramCacheKey = () => `${key.call(material)}bodyShake`;
  material.needsUpdate = true;
}

