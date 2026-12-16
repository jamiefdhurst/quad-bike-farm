import * as THREE from 'three';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { DEFAULT_CLOTH_WIND_PARAMS, CLOTH_WIND_PARAM_RANGES, stillCloth, clothStep, flapAngles, flapWeights, flapPivots, SIDES } from './clothWind.ts';
import { airPast } from './ponytail.js';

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

let shared = null;

/** The one tuning both girls' shirts share, registered (Tune tab, "Cloth in the wind") the first time a girl is made. */
export function clothWindParams() {
  if (shared) return shared;
  shared = { ...DEFAULT_CLOTH_WIND_PARAMS };
  registerTuning(TUNE.girlsThemselves, 'Cloth in the wind', shared, CLOTH_WIND_PARAM_RANGES);
  return shared;
}

export class ClothWind {
  /** `rig`: her CharacterRig (her body the first skinned mesh in it). `params`: the tuning, shared by both girls unless given. */
  constructor(rig, { params = clothWindParams() } = {}) {
    this.rig = rig;
    this.params = params;
    this.state = stillCloth(Math.random() * 100); // the girls' shirts don't flap in step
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
  get openDeg() {
    if (!this.meshes.length) return null;
    return this.state.fronts.map((f) => THREE.MathUtils.radToDeg(f.open));
  }

  update(dt) {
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
      const { wind = null, sheltered = false } = this.rig.hairAir?.() ?? {};
      const still = sheltered;
      const v = still ? [0, 0, 0] : [this.vel.x, this.vel.y, this.vel.z];
      const world = airPast(wind?.heading ?? 0, still ? 0 : (wind?.strength ?? 0), v, this.rig.ponytailParams);
      this.air = this.toFrame(body, chest, world);
      this.state = clothStep(this.state, this.air, Math.min(dt, 0.05), this.params);
    }
    this.pose();
  }

  /** `world` ([x, y, z] m/s) in her body frame: through her chest bone into her bind pose, then along her own axes. */
  toFrame(body, chest, world) {
    const sk = body.skeleton;
    const k = sk.bones.indexOf(chest);
    if (k < 0) return [0, 0, 0];
    body.updateWorldMatrix(true, false);
    _m.copy(body.matrixWorld).multiply(body.bindMatrixInverse).multiply(chest.matrixWorld).multiply(sk.boneInverses[k]).multiply(body.bindMatrix);
    _m3.setFromMatrix4(_m).invert();
    const b = _v.fromArray(world).applyMatrix3(_m3);
    const { left, up, front } = this.frame;
    // The bind pose is in metres scaled by the model; the frame's axes are unit, so this is m/s as the model has it, near enough.
    const scale = 1 / Math.max(1e-6, Math.cbrt(Math.abs(_m3.determinant())));
    return [b.dot(left) * scale, b.dot(up) * scale, b.dot(front) * scale];
  }

  /** Each front's bone, in her bind pose: turned about its pivot by its yaw (her up axis) and roll (her front axis). */
  pose() {
    const { toBind, fromBind, pivots } = this.frame;
    this.state.fronts.forEach((f, side) => {
      const { yaw, roll } = flapAngles(f.open, this.air);
      const s = SIDES[side];
      const c = pivots[side];
      _q.setFromEuler(_e.set(0, s * yaw, s * roll, 'YZX'));
      _r.makeTranslation(c.x, c.y, c.z).multiply(_m.makeRotationFromQuaternion(_q)).multiply(_t.makeTranslation(-c.x, -c.y, -c.z));
      this.uniform.value[side].copy(toBind).multiply(_r).multiply(fromBind);
    });
  }

  body() {
    if (this.bodyMesh) return this.bodyMesh;
    this.rig.model.traverse((o) => {
      if (o.isSkinnedMesh && !this.bodyMesh) this.bodyMesh = o;
    });
    return this.bodyMesh;
  }

  /**
   * Weights and a patched material for the open shirt's meshes when her clothes change: worked out again only when the open shirt is new or
   * its points have moved (#1642: every change of clothes, the shirt kept or not).
   */
  dress(body) {
    const parts = this.rig.outfitParts ?? [];
    if (parts === this.parts && parts.length === this.partCount) return;
    this.parts = parts;
    this.partCount = parts.length;
    const meshes = [];
    for (const p of parts) p.traverse((o) => o.isSkinnedMesh && o.userData.openFront && o.skeleton === body.skeleton && meshes.push(o));
    const stamp = meshes.map((m) => `${m.geometry.uuid} ${m.geometry.attributes.position.version}`).join();
    if (meshes.length && stamp === this.stamp && this.frame) return (this.meshes = meshes);
    this.stamp = stamp;
    this.meshes = meshes;
    if (!this.meshes.length) return;
    this.frame = bodyFrame(body);
    if (!this.frame) return (this.meshes = []);
    const points = [];
    const p = new THREE.Vector3();
    for (const m of this.meshes) {
      const pos = m.geometry.attributes.position;
      const q = [];
      for (let i = 0; i < pos.count; i++) q.push(this.frame.toBody(p.fromBufferAttribute(pos, i)));
      m.userData.bodyPoints = q;
      points.push(...q);
    }
    this.frame.pivots = flapPivots(points);
    // From her body frame (in units of hips to neck) to her bind pose, and back: fixed until her clothes change.
    const { origin, left, up, front, unit } = this.frame;
    const s = (a) => a.clone().multiplyScalar(unit);
    this.frame.toBind = new THREE.Matrix4().makeBasis(s(left), s(up), s(front)).setPosition(origin);
    this.frame.fromBind = this.frame.toBind.clone().invert();
    for (const m of this.meshes) {
      const q = m.userData.bodyPoints;
      delete m.userData.bodyPoints;
      const W = new Float32Array(q.length * 2);
      q.forEach((pt, i) => W.set(flapWeights(pt), i * 2));
      m.geometry.setAttribute('flapW', new THREE.BufferAttribute(W, 2));
      patch(m.material, this.uniform);
    }
  }
}

/** Her body frame from her skeleton's bind pose (as figure.js): origin at her hips, x her left, y up, z her front, and its unit. */
function bodyFrame(body) {
  const sk = body.skeleton;
  const bind = (name) => {
    const i = sk.bones.findIndex((b) => b.name === name);
    return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  };
  const b = { Hips: bind('Hips'), Neck: bind('Neck'), LeftArm: bind('LeftArm'), RightArm: bind('RightArm') };
  if (Object.values(b).some((x) => !x)) return null;
  const unit = b.Neck.distanceTo(b.Hips);
  const up = b.Neck.clone().sub(b.Hips).normalize();
  const left = b.LeftArm.clone().sub(b.RightArm);
  left.addScaledVector(up, -left.dot(up)).normalize();
  const front = new THREE.Vector3().crossVectors(left, up);
  const d = new THREE.Vector3();
  const toBody = (v) => {
    d.copy(v).sub(b.Hips);
    return { x: d.dot(left) / unit, y: d.dot(up) / unit, z: d.dot(front) / unit };
  };
  return { origin: b.Hips, left, up, front, unit, toBody };
}

/** Turns each point (and its normal) by its fronts' bones before skinning, after anything the material already does. */
function patch(material, uniform) {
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
