import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { DEFAULT_CLOTH_WIND_PARAMS, CLOTH_WIND_PARAM_RANGES, stillCloth, clothStep, flapAngles, flapWeights, flapPivots, SIDES } from './clothWind.ts';
import type { ClothState } from './clothWind.ts';
import { airPast, DEFAULT_PONYTAIL_PARAMS } from './ponytail.ts';
import type { HairAir } from './ponytailView.ts';

type ClothParams = typeof DEFAULT_CLOTH_WIND_PARAMS;

/** A point in her body frame. */
interface BodyPoint { x: number, y: number, z: number }

/** What the wind in her shirt reads of her rig (characterRig.ts): her model and bones, what she has on, and the air her hair is in. */
export interface ClothRig {
  model: THREE.Object3D,
  bones: Partial<Record<string, THREE.Object3D>>,
  outfitParts?: THREE.Object3D[],
  hairAir?: () => HairAir,
  ponytailParams?: Pick<typeof DEFAULT_PONYTAIL_PARAMS, 'windAir'>,
}

/** Her body frame (bodyFrame), and once her open shirt is on, its fronts' pivots and the way to her bind pose and back. */
interface ClothFrame {
  origin: THREE.Vector3, left: THREE.Vector3, up: THREE.Vector3, front: THREE.Vector3, unit: number, toBody: (v: THREE.Vector3) => BodyPoint,
  pivots?: [BodyPoint, BodyPoint], toBind?: THREE.Matrix4, fromBind?: THREE.Matrix4,
}

// Cloth in the wind on the model (clothWind.js): the open shirt's meshes (outfit.js marks them `openFront`) are weighted to two
// simple bones, one per front, and their materials patched to turn each point about its front's pivot before skinning, so the cloth
// still goes with her. The bones are worked out once a frame in her bind pose, from the air past her chest: the day's wind (the rig's
// `hairAir`, as her ponytail reads it) less her own velocity, still under a roof or in a cab. Run by the rig after her body's shake.

const _at = new THREE.Vector3();
const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _m3 = new THREE.Matrix3();
const _r = new THREE.Matrix4();
const _t = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

let shared: ClothParams | null = null;

/** The one tuning both girls' shirts share, registered (Tune tab, "Cloth in the wind") the first time a girl is made. */
export function clothWindParams(): ClothParams {
  if (shared) return shared;
  shared = { ...DEFAULT_CLOTH_WIND_PARAMS };
  registerTuning(TUNE.girlsThemselves, 'Cloth in the wind', shared, CLOTH_WIND_PARAM_RANGES);
  return shared;
}

let made = 0; // how many there have been, which sets where in its flapping each starts

export class ClothWind {
  declare rig: ClothRig;
  declare params: ClothParams;
  declare state: ClothState;
  declare uniform: { value: THREE.Matrix4[] };
  declare meshes: THREE.SkinnedMesh[];
  declare parts: THREE.Object3D[] | null;
  declare partCount: number;
  declare frame: ClothFrame | null;
  declare prev: THREE.Vector3 | null;
  declare vel: THREE.Vector3;
  declare air: number[];
  declare bodyMesh: THREE.SkinnedMesh | undefined;
  declare stamp: string | undefined;

  /** `rig`: her CharacterRig (her body the first skinned mesh in it). `params`: the tuning, shared by both girls unless given. */
  constructor(rig: ClothRig, { params = clothWindParams() }: { params?: ClothParams } = {}) {
    this.rig = rig;
    this.params = params;
    this.state = stillCloth((made++ * 37) % 100); // no two shirts made one after the other flap in step
    this.uniform = { value: [new THREE.Matrix4(), new THREE.Matrix4()] };
    this.meshes = [];
    this.parts = null;
    this.partCount = -1;
    this.frame = null;
    this.prev = null;
    this.vel = new THREE.Vector3(); // her chest's velocity, smoothed
    this.air = [0, 0, 0]; // the air past her, in her body frame (m/s)
  }

  /** How far each front is blown open, in degrees, [left, right] (the panel's watch); null with no open shirt on. */
  get openDeg(): number[] | null {
    if (!this.meshes.length) return null;
    return this.state.fronts.map((f) => THREE.MathUtils.radToDeg(f.open));
  }

  update(dt: number): void {
    const body = this.body();
    if (!body) return;
    this.dress(body);
    if (!this.meshes.length || !this.frame) return;
    const chest = this.rig.bones.Spine1 ?? this.rig.bones.Spine;
    if (!chest) return;
    chest.updateWorldMatrix(true, false);
    const at = _at.setFromMatrixPosition(chest.matrixWorld);
    if (dt > 1e-4) {
      if (!this.prev || this.prev.distanceToSquared(at) > 1) {
        this.prev = at.clone(); // a teleport, not a dash
        this.vel.set(0, 0, 0);
      } else {
        _v.subVectors(at, this.prev).divideScalar(dt);
        this.prev.copy(at);
        this.vel.lerp(_v, Math.min(1, dt * 6));
      }
      const { wind = null, sheltered = false }: HairAir = this.rig.hairAir?.() ?? {};
      const still = sheltered;
      const v = still ? [0, 0, 0] : [this.vel.x, this.vel.y, this.vel.z];
      const world = airPast(wind?.heading ?? 0, still ? 0 : (wind?.strength ?? 0), v, this.rig.ponytailParams);
      this.air = this.toFrame(body, chest, world);
      this.state = clothStep(this.state, this.air, Math.min(dt, 0.05), this.params);
    }
    this.pose();
  }

  /** `world` ([x, y, z] m/s) in her body frame: through her chest bone into her bind pose, then along her own axes. */
  toFrame(body: THREE.SkinnedMesh, chest: THREE.Object3D, world: number[]): number[] {
    const sk = body.skeleton;
    const k = sk.bones.findIndex((b) => b === chest);
    if (k < 0) return [0, 0, 0];
    body.updateWorldMatrix(true, false);
    _m.copy(body.matrixWorld).multiply(body.bindMatrixInverse).multiply(chest.matrixWorld).multiply(sk.boneInverses[k]).multiply(body.bindMatrix);
    _m3.setFromMatrix4(_m).invert();
    const b = _v.fromArray(world).applyMatrix3(_m3);
    const frame = this.frame;
    if (!frame) throw new TypeError('ClothWind: no body frame to turn the air into'); // (update only calls it with one)
    const { left, up, front } = frame;
    // The bind pose is in metres scaled by the model; the frame's axes are unit, so this is m/s as the model has it, near enough.
    const scale = 1 / Math.max(1e-6, Math.cbrt(Math.abs(_m3.determinant())));
    return [b.dot(left) * scale, b.dot(up) * scale, b.dot(front) * scale];
  }

  /** Each front's bone, in her bind pose: turned about its pivot by its yaw (her up axis) and roll (her front axis). */
  pose(): void {
    const { toBind, fromBind, pivots } = this.frame ?? {};
    if (!toBind || !fromBind || !pivots) throw new TypeError('ClothWind: posed before her open shirt was weighted'); // (dress makes all three)
    this.state.fronts.forEach((f, side) => {
      const { yaw, roll } = flapAngles(f.open, this.air);
      const s = SIDES[side];
      const c = pivots[side];
      _q.setFromEuler(_e.set(0, s * yaw, s * roll, 'YZX'));
      _r.makeTranslation(c.x, c.y, c.z).multiply(_m.makeRotationFromQuaternion(_q)).multiply(_t.makeTranslation(-c.x, -c.y, -c.z));
      this.uniform.value[side].copy(toBind).multiply(_r).multiply(fromBind);
    });
  }

  body(): THREE.SkinnedMesh | undefined {
    if (this.bodyMesh) return this.bodyMesh;
    this.rig.model.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh && !this.bodyMesh) this.bodyMesh = o;
    });
    return this.bodyMesh;
  }

  /** An open shirt's mesh patched before its programs are asked for (fitter.js, bodyShakeView.js), not the frame after: its weights come in `dress`. */
  windAhead(mesh: THREE.Object3D): void {
    if (mesh instanceof THREE.SkinnedMesh && mesh.userData.openFront) patch(mesh.material, this.uniform);
  }

  /**
   * Weights and a patched material for the open shirt's meshes when her clothes change: worked out again only when the open shirt is new or
   * its points have moved (#1642: every change of clothes, the shirt kept or not).
   */
  dress(body: THREE.SkinnedMesh): void {
    const parts = this.rig.outfitParts ?? [];
    if (parts === this.parts && parts.length === this.partCount) return;
    this.parts = parts;
    this.partCount = parts.length;
    const meshes: THREE.SkinnedMesh[] = [];
    for (const p of parts) p.traverse((o) => o instanceof THREE.SkinnedMesh && o.userData.openFront && o.skeleton === body.skeleton && meshes.push(o));
    const version = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number | undefined => (a instanceof THREE.BufferAttribute ? a.version : undefined);
    const stamp = meshes.map((m) => `${m.geometry.uuid} ${version(m.geometry.attributes.position)}`).join();
    if (meshes.length && stamp === this.stamp && this.frame) {
      this.meshes = meshes;
      return;
    }
    this.stamp = stamp;
    this.meshes = meshes;
    if (!this.meshes.length) return;
    const frame = (this.frame = bodyFrame(body));
    if (!frame) {
      this.meshes = [];
      return;
    }
    const points: BodyPoint[] = [];
    const p = new THREE.Vector3();
    for (const m of this.meshes) {
      const pos = m.geometry.attributes.position;
      const q: BodyPoint[] = [];
      for (let i = 0; i < pos.count; i++) q.push(frame.toBody(p.fromBufferAttribute(pos, i)));
      m.userData.bodyPoints = q;
      points.push(...q);
    }
    frame.pivots = flapPivots(points);
    // From her body frame (in units of hips to neck) to her bind pose, and back: fixed until her clothes change.
    const { origin, left, up, front, unit } = frame;
    const s = (a: THREE.Vector3): THREE.Vector3 => a.clone().multiplyScalar(unit);
    const toBind = (frame.toBind = new THREE.Matrix4().makeBasis(s(left), s(up), s(front)).setPosition(origin));
    frame.fromBind = toBind.clone().invert();
    for (const m of this.meshes) {
      const q: BodyPoint[] = m.userData.bodyPoints;
      delete m.userData.bodyPoints;
      const W = new Float32Array(q.length * 2);
      q.forEach((pt, i) => W.set(flapWeights(pt), i * 2));
      m.geometry.setAttribute('flapW', new THREE.BufferAttribute(W, 2));
      patch(m.material, this.uniform);
    }
  }
}

/** Her body frame from her skeleton's bind pose (as figure.js): origin at her hips, x her left, y up, z her front, and its unit. */
function bodyFrame(body: THREE.SkinnedMesh): ClothFrame | null {
  const sk = body.skeleton;
  const bind = (name: string): THREE.Vector3 | null => {
    const i = sk.bones.findIndex((b) => b.name === name);
    return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  };
  const Hips = bind('Hips'), Neck = bind('Neck'), LeftArm = bind('LeftArm'), RightArm = bind('RightArm');
  if (!Hips || !Neck || !LeftArm || !RightArm) return null;
  const unit = Neck.distanceTo(Hips);
  const up = Neck.clone().sub(Hips).normalize();
  const left = LeftArm.clone().sub(RightArm);
  left.addScaledVector(up, -left.dot(up)).normalize();
  const front = new THREE.Vector3().crossVectors(left, up);
  const d = new THREE.Vector3();
  const toBody = (v: THREE.Vector3): BodyPoint => {
    d.copy(v).sub(Hips);
    return { x: d.dot(left) / unit, y: d.dot(up) / unit, z: d.dot(front) / unit };
  };
  return { origin: Hips, left, up, front, unit, toBody };
}

/** Turns each point (and its normal) by its fronts' bones before skinning, after anything the material already does. */
function patch(material: THREE.Material | THREE.Material[], uniform: { value: THREE.Matrix4[] }): void {
  if (Array.isArray(material)) throw new TypeError('ClothWind: an open shirt with several materials');
  if (material.userData.clothWind) return;
  material.userData.clothWind = true;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.flapM = uniform;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec2 flapW;\nuniform mat4 flapM[2];\nvoid main() {')
      .replace(
        '#include <skinnormal_vertex>',
        `objectNormal += flapW.x * (mat3(flapM[0]) * objectNormal - objectNormal) + flapW.y * (mat3(flapM[1]) * objectNormal - objectNormal);
        #include <skinnormal_vertex>`,
      )
      .replace(
        '#include <skinning_vertex>',
        `transformed += flapW.x * ((flapM[0] * vec4(transformed, 1.0)).xyz - transformed) + flapW.y * ((flapM[1] * vec4(transformed, 1.0)).xyz - transformed);
        #include <skinning_vertex>`,
      );
  };
  material.customProgramCacheKey = () => `${key.call(material)}clothWind`;
  material.needsUpdate = true;
}
