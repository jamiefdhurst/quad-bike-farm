import * as THREE from 'three';
import { swingStep, STILL, DEFAULT_PONYTAIL_PARAMS, hangShare, bendTail, tipIntoHead, airPast, wetHair, strandPush, bendStrands } from './ponytail.ts';
import type { Swing } from './ponytail.ts';

/** The air her hair is in (game.ts, through her rig): the day's wind, her soaking and whether she is out of the wind, any missing. */
export interface HairAir {
  wind?: { heading: number, strength: number } | null,
  soaked?: { hair: number } | null,
  sheltered?: boolean,
}

/** The loose strands' mesh, and each point's weight and way out (as bendStrands). */
export interface BlownStrands { mesh: THREE.Mesh, weight: ArrayLike<number>, out: ArrayLike<number> }

/** What the swing is built with (see the constructor). */
export interface SwingParts {
  hair?: THREE.Mesh | null,
  low: THREE.Vector3,
  chest: THREE.Object3D,
  params?: typeof DEFAULT_PONYTAIL_PARAMS,
  strands?: BlownStrands | null,
  air?: (() => HairAir) | null,
}

// The ponytail as it moves: its pivot (at the band) stays on her head bone with the band, and the tail is bent each frame so that below
// its first few centimetres it hangs as it does from her chest rather than from her head, so it stays lying down her back when she
// turns or nods, plus the swing (ponytail.js, swingStep) from how the band is thrown about. Its root stays on her head: turning the
// whole tail from the band swung the band and the root into her skull (#1243). Under a helmet the band drops to just below the rim at
// the back. The wind and her own speed blow the tail and the loose strands, and the rain darkens them and weighs them down (#129):
// `air()` gives the day's wind, her soaking and whether she is out of the wind (game.ts, through the rig). Built by outfit.js; run by the rig after her head has been turned.

const _q = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _swing = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'XZY');
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _raw = new THREE.Vector3();
const _local = new THREE.Vector3();
const _bend = new THREE.Quaternion();
const _back = new THREE.Quaternion();
const _x = new THREE.Vector3(1, 0, 0);
const _air = new THREE.Vector3();
const _sq = new THREE.Quaternion();
const _ss = new THREE.Vector3();

let made = 0; // how many there have been, which sets where in its flutter each starts

export class PonytailSwing {
  declare pivot: THREE.Object3D;
  declare hair: THREE.Mesh | null;
  declare rest: THREE.TypedArray;
  declare restNormal: THREE.TypedArray;
  declare share: Float32Array;
  declare restDry: THREE.TypedArray | undefined;
  declare bent: THREE.Quaternion;
  declare high: THREE.Vector3;
  declare low: THREE.Vector3;
  declare baseScale: THREE.Vector3;
  declare chest: THREE.Object3D;
  declare params: typeof DEFAULT_PONYTAIL_PARAMS;
  declare rel: THREE.Quaternion;
  declare state: Required<Swing>;
  declare air: (() => HairAir) | null;
  declare strands: THREE.Mesh | null;
  declare strandRest: THREE.TypedArray;
  declare strandWeight: ArrayLike<number>;
  declare strandOut: ArrayLike<number>;
  declare pushed: number[];
  declare wet: number;
  declare airVel: THREE.Vector3;
  declare under: number;
  declare underHelmet: boolean;
  declare prev: THREE.Vector3 | null;
  declare vel: THREE.Vector3;
  declare accel: THREE.Vector3;

  /**
   * `pivot`: the group at the band, already on her head bone, built in the rest pose. `hair`: the tail's mesh in it, bent each
   * frame. `low`: the pivot's position on the head bone under a helmet. `chest`: the bone the tail hangs from. `params`: the shared
   * tuning. `strands`: the loose strands' mesh, with `weight` and `out` (each point's, as bendStrands). `air`: () => { wind, soaked, sheltered }
   * (wind.ts's Wind, soaking.js's state, under cover), any missing when there's none.
   */
  constructor(pivot: THREE.Object3D, { hair = null, low, chest, params = DEFAULT_PONYTAIL_PARAMS, strands = null, air = null }: SwingParts) {
    this.pivot = pivot;
    this.hair = hair;
    if (hair) {
      const { position, normal } = hair.geometry.attributes;
      this.rest = position.array.slice();
      this.restNormal = normal.array.slice();
      this.share = Float32Array.from({ length: position.count }, (_, i) => hangShare(this.rest[i * 3 + 1]));
      // Bent any way about the band, it stays within the sphere its furthest point reaches, so it is never culled while in view.
      let r = 0;
      for (let i = 0; i < position.count; i++) r = Math.max(r, Math.hypot(this.rest[i * 3], this.rest[i * 3 + 1], this.rest[i * 3 + 2]));
      hair.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r);
    }
    this.bent = new THREE.Quaternion();
    this.high = pivot.position.clone();
    this.low = low;
    this.baseScale = pivot.scale.clone();
    this.chest = chest;
    this.params = params;
    // How the tail sits against her chest as she stands: kept through anything her head does.
    chest.updateWorldMatrix(true, false);
    this.rel = chest.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(pivot.getWorldQuaternion(new THREE.Quaternion()));
    this.state = { ...STILL, t: (made++ * 37) % 100 }; // no two tied one after the other flutter in step
    this.air = air;
    this.strands = strands?.mesh ?? null;
    if (strands && this.strands) {
      const { position } = this.strands.geometry.attributes;
      this.strandRest = position.array.slice();
      this.strandWeight = strands.weight;
      this.strandOut = strands.out;
      const geo = this.strands.geometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const bs = geo.boundingSphere;
      if (!bs) throw new TypeError('PonytailSwing: the strands have no bounds'); // (computeBoundingSphere always makes one)
      bs.radius += params.strandMax * 1.5; // blown about, it stays inside it
    }
    this.pushed = [0, 0, 0];
    this.wet = -1;
    this.airVel = new THREE.Vector3(); // her velocity, smoothed
    this.under = 0; // 0 high on her head, 1 down under a helmet's rim
    this.underHelmet = false;
    this.prev = null;
    this.vel = new THREE.Vector3();
    this.accel = new THREE.Vector3();
  }

  update(dt: number): void {
    if (!this.pivot.parent || !this.pivot.visible) return;
    const target = this.underHelmet ? 1 : 0;
    this.under += (target - this.under) * Math.min(1, dt * 8);
    if (Math.abs(this.under - target) < 1e-3) this.under = target;
    this.pivot.position.lerpVectors(this.high, this.low, this.under);
    this.pivot.scale.copy(this.baseScale).multiplyScalar(1 - 0.12 * this.under); // shorter from lower down, so it still ends on her back
    // Where it would hang from her chest, before the swing.
    this.chest.updateWorldMatrix(true, false);
    const hang = this.chest.getWorldQuaternion(_q).multiply(this.rel);
    // The band's acceleration, in the tail's frame, from where it has been.
    this.pivot.updateWorldMatrix(true, false);
    const at = this.pivot.getWorldPosition(_v);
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
        if (raw.length() > 40) raw.setLength(40); // a jolt, not a teleport
        this.accel.lerp(raw, Math.min(1, dt * 20)); // smoothed: frame to frame the head's position jitters
        this.airVel.lerp(_a, Math.min(1, dt * 6));
      }
      const { wind = null, soaked = null, sheltered = false }: HairAir = this.air?.() ?? {};
      const wet = wetHair(soaked?.hair ?? 0, this.params);
      this.soak(wet);
      // Under a roof or in a cab the air is still, however fast she goes.
      const v = sheltered ? _raw.set(0, 0, 0) : this.airVel;
      const a = airPast(wind?.heading ?? 0, sheltered ? 0 : (wind?.strength ?? 0), [v.x, v.y, v.z], this.params);
      _qp.copy(hang).invert();
      const local = _local.copy(this.accel).applyQuaternion(_qp);
      const air = _air.set(a[0], a[1], a[2]).applyQuaternion(_qp);
      this.state = swingStep(this.state, [local.x, local.z], Math.min(dt, 0.05), this.params, [air.x, air.z], wet.light);
      this.blowStrands(a, wet.light);
    }
    // The swing: about across her (its end out behind her) and about her back (its end to the side), and a little further out under a helmet.
    _e.set(-this.state.pitch - 0.08 * this.under, 0, this.state.roll);
    _swing.setFromEuler(_e);
    const world = hang.multiply(_swing);
    // The hang in the pivot's own frame (her head's), and the tail bent to it below its root, when it has moved enough to see.
    this.pivot.getWorldQuaternion(_qp);
    _bend.copy(_qp.invert().multiply(world));
    const tip = tipIntoHead([_bend.x, _bend.y, _bend.z, _bend.w]);
    if (tip > 0) _bend.premultiply(_back.setFromAxisAngle(_x, -tip)); // lying over the back of her head, not through it
    if (this.hair && this.bent.angleTo(_bend) > 1e-4) {
      this.bent.copy(_bend);
      const q = [_bend.x, _bend.y, _bend.z, _bend.w];
      const { position, normal } = this.hair.geometry.attributes;
      bendTail(this.rest, this.share, q, position.array);
      bendTail(this.restNormal, this.share, q, normal.array, true);
      position.needsUpdate = normal.needsUpdate = true;
    }
  }

  /** Soaked, the tail and strands go dark and glossy and the tail clumps slimmer across (wetHair); moved only when it changes enough to see. */
  soak(wet: { shade: number, thin: number, roughness: number }): void {
    if (!this.hair || Math.abs(wet.shade - this.wet) < 0.01) return;
    this.wet = wet.shade;
    const m = this.hair.material;
    if (!(m instanceof THREE.MeshStandardMaterial)) throw new TypeError('PonytailSwing: her tail is not drawn with a standard material');
    m.color.setScalar(wet.shade);
    m.roughness = wet.roughness;
    // Slimmer across below the band only (by how much each point hangs, so the band still grips it), and bent again with it.
    this.restDry ??= this.rest.slice();
    for (let i = 0, n = this.share.length; i < n; i++) this.rest[i * 3] = this.restDry[i * 3] * (1 - (1 - wet.thin) * this.share[i]);
    this.bent.set(0, 0, 0, 0); // forces the bend below
  }

  /** The loose strands blown by `air` ([x, y, z] m/s in the world), turned into their own frame, and bent when they have moved enough to see. */
  blowStrands(air: number[], light: number): void {
    const m = this.strands;
    if (!m?.visible || !m.parent) return;
    m.updateWorldMatrix(true, false);
    m.matrixWorld.decompose(_raw, _sq, _ss);
    const local = _air.set(air[0], air[1], air[2]).applyQuaternion(_sq.invert()).divide(_ss);
    const push = strandPush([local.x, local.y, local.z], this.state.t, light, this.params);
    if (Math.hypot(push[0] - this.pushed[0], push[1] - this.pushed[1], push[2] - this.pushed[2]) < 2e-4) return;
    this.pushed = push;
    const { position } = m.geometry.attributes;
    bendStrands(this.strandRest, this.strandWeight, this.strandOut, push, position.array);
    position.needsUpdate = true;
  }
}
