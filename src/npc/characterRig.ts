import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { BONES, EMPTY_POSE } from './poseMoves.ts';
import type { Pose } from './poseMoves.ts';
import { rotateBoneWorld, solveTwoBone, orientHand } from './armIK.ts';
import { splitBody, smoothBodyWanted } from './smoothBody.ts';
import type { CoarseBody } from './smoothBody.ts';
import { PALETTE, ownShadowMaterial, isPicture } from './outfit.ts';
import type { OutfitRig, LastFitting, Hood, Headwear, OutfitStyle, Ponytail, TiedHair, HairBody, Garment, Fitting, DressBody } from './outfit.ts';
import type { HoodHead } from './hood.ts';
import type { HairAir } from './ponytailView.ts';
import type { DEFAULT_PONYTAIL_PARAMS } from './ponytail.ts';
import type { BodyShake } from './bodyShakeView.ts';
import type { ClothWind } from './clothWindView.ts';
import type { DrawAhead } from './drawAhead.ts';
import type { GripSlide } from './gripReach.ts';
import type { FootShapes } from './carFeet.ts';

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const HAND_BONES: Record<string, string[] | undefined> = {
  left: ['LeftArm', 'LeftForeArm', 'LeftHand', 'LeftHandIndex1', 'LeftHandThumb1'],
  right: ['RightArm', 'RightForeArm', 'RightHand', 'RightHandIndex1', 'RightHandThumb1'],
};
const _fingers = new THREE.Vector3();

// Her body split once per loaded model (smoothBody.js), however many characters are made from it.
const smoothed = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/** One of a loaded geometry's attributes as a plain array (a glTF's are). */
function plainAttribute(geo: THREE.BufferGeometry, name: string): THREE.BufferAttribute {
  const a: unknown = geo.attributes[name];
  if (!(a instanceof THREE.BufferAttribute)) throw new TypeError(`her model has no plain ${name}`);
  return a;
}

/**
 * The model's body with each triangle split into four and rounded, all but her hair (painted the palette's hair colour). The coarse
 * model is kept in `userData.coarse`: her figure is shaped on that and split again (figure.js), so the new points lie on a smooth
 * surface through her shaped figure rather than picking out every edge of the shaping.
 */
function smoothGeometry(geo: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]): THREE.BufferGeometry {
  const known = smoothed.get(geo);
  if (known) return known;
  const position = plainAttribute(geo, 'position');
  const uv = plainAttribute(geo, 'uv');
  const skinIndex = plainAttribute(geo, 'skinIndex');
  const skinWeight = plainAttribute(geo, 'skinWeight');
  const index = geo.index ? Array.from(geo.index.array) : Array.from({ length: position.count }, (_, i) => i);
  const map = !Array.isArray(material) && 'map' in material && material.map instanceof THREE.Texture ? material.map : null;
  const img: unknown = map?.image;
  let hair = (_i: number): boolean => false;
  if (map && isPicture(img)) {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new TypeError('smoothGeometry: no 2d canvas to read her paint from');
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    hair = (i) => {
      const x = Math.min(canvas.width - 1, Math.floor(uv.getX(i) * canvas.width));
      const y = Math.min(canvas.height - 1, Math.floor((map.flipY ? 1 - uv.getY(i) : uv.getY(i)) * canvas.height));
      const k = (y * canvas.width + x) * 4;
      return PALETTE.hair.every((c, j) => Math.abs(px[k + j] - c) < 3);
    };
  }
  const rounded = Uint8Array.from({ length: index.length / 3 }, (_, t) => ([0, 1, 2].some((j) => hair(index[t * 3 + j])) ? 0 : 1));
  const coarse: CoarseBody = { positions: position.array.slice(), uvs: uv.array, skinIndex: skinIndex.array, skinWeight: skinWeight.array, index, rounded };
  const split = splitBody(coarse, { rounded: (t) => rounded[t] === 1 });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(split.positions, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(split.uvs, 2));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(split.skinIndex, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(split.skinWeight, 4));
  out.setIndex(split.index);
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  out.userData.split = true; // the garments cut from it needn't split it again (polo.js, buildTop)
  out.userData.coarse = coarse; // read only, so shared by her clones
  smoothed.set(geo, out);
  return out;
}

const _palm = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'XZY');
const _qe = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _qr = new THREE.Quaternion();
const _qf = new THREE.Quaternion(); // a hand frame's turn, until the next is asked for
const _qri = new THREE.Quaternion();
const _origin = new THREE.Vector3();
const _target = new THREE.Vector3();
const _pole = new THREE.Vector3();

/** A loaded character model: its scene and its clips. */
export interface CharacterModel { scene: THREE.Object3D, animations: THREE.AnimationClip[] }

/** One bone as she loads in: its place, turn and scale. */
export type RestBone = [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3];

/** Whether a thing is a bone, by three's own flag. */
const isBone = (o: THREE.Object3D): o is THREE.Bone => 'isBone' in o && o.isBone === true;

/** The procedural offsets behaviour code sets, in radians about her own axes. */
export interface RigOffsets {
  headDown: number;
  headYaw: number;
  spineRoll: number;
  spinePitch: number;
  leftArmOut: number;
  rightArmOut: number;
  leftElbow: number;
  rightElbow: number;
}

/**
 * Wraps a skinned glTF character: scaling, animation cross-fades by short clip
 * name, and small procedural adjustments layered on top of the clips.
 */
export class CharacterRig implements OutfitRig {
  declare root: THREE.Group;
  declare model: THREE.Object3D;
  declare mixer: THREE.AnimationMixer;
  declare actions: Record<string, THREE.AnimationAction | undefined>;
  declare currentAction: THREE.AnimationAction | null;
  declare mixed: THREE.AnimationAction[] | null | undefined;
  declare bones: Record<string, THREE.Bone>;
  declare restPose: RestBone[];
  declare legSpread: number;
  declare spineSway: { pitch: number, roll: number };
  declare lookTarget: THREE.Vector3;
  declare lookWeight: number;
  declare lookLimits: { yaw: number, pitch: number };
  declare offsets: RigOffsets;
  declare pose: Pose;
  declare poseSeat: THREE.Object3D | null;
  declare carried: Map<THREE.Object3D | null, THREE.Quaternion>;
  declare posers: ((dt: number) => void)[];
  declare tmpQ: THREE.Quaternion;
  declare tmpQ2: THREE.Quaternion;
  declare up: THREE.Vector3;
  // What her clothes leave on her (outfit.ts) and what the companion and the game hang on her.
  declare outfitParts: THREE.Object3D[];
  declare bodyData?: { own: DressBody, cover: DressBody } | null;
  declare fitting?: Fitting | null;
  declare wardrobe?: Map<string, Garment> | null;
  declare keptOff?: Map<string, Garment> | null;
  declare lastFitting?: LastFitting | null;
  declare hood?: Hood | null;
  declare hoodAhead?: { key: string, parts: THREE.Object3D[], hood: Hood | null | undefined } | null;
  declare hoodIsUp?: boolean;
  declare headwear?: Headwear | null;
  declare accessoryStyle?: OutfitStyle;
  declare ponytail?: Ponytail | null;
  declare ponytailParams?: typeof DEFAULT_PONYTAIL_PARAMS;
  declare hairAir?: () => HairAir;
  declare hairTied?: TiedHair[] | null;
  declare ownHead?: { head: HoodHead | null, hair: Map<THREE.Mesh, HairBody> } | null;
  declare posedBody?: { source: THREE.SkinnedMesh, readonly copy: THREE.Mesh } | null;
  declare underHelmet?: boolean;
  declare shadersAhead?: ((meshes: THREE.Object3D[]) => void) | null;
  declare drawAhead?: DrawAhead | null;
  declare onDressed?: (() => void) | null;
  declare mudAhead?: ((part: THREE.Object3D) => void) | null;
  declare bodyShake?: BodyShake;
  declare clothWind?: ClothWind;
  declare armLengths?: Record<string, number>;
  declare gripSlide?: GripSlide;
  declare footShape?: FootShapes;
  declare restTurns?: Map<THREE.Object3D, THREE.Quaternion>;

  constructor(gltf: CharacterModel, height: number) {
    this.root = new THREE.Group();
    this.root.name = 'characterRoot';
    // Her own copy of the model, so two characters can share one glTF: shaping
    // her figure edits the geometry and her outfit recolours the material.
    this.model = cloneSkinned(gltf.scene);
    this.root.add(this.model);

    const smooth = smoothBodyWanted(globalThis.location?.search);
    this.model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (smooth && o instanceof THREE.SkinnedMesh) o.geometry = smoothGeometry(o.geometry, o.material);
        o.geometry = o.geometry.clone();
        o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
        if (o instanceof THREE.SkinnedMesh) Object.assign(o, { boundingBox: null, boundingSphere: null }); // recomputed once she's posed
        o.castShadow = true;
        o.receiveShadow = true;
        // Skinned meshes move outside their bind-pose bounds.
        o.frustumCulled = false;
        ownShadowMaterial(o);
      }
    });
    // Her bones' texture made now, as she is built, rather than by three.js in the first frame that draws her (#1805): one built in play
    // (the wardrobe's line-up) made it in that frame's shadow pass.
    const skeletons = new Set<THREE.Skeleton>();
    this.model.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) skeletons.add(o.skeleton);
    });
    for (const sk of skeletons) if (!sk.boneTexture) sk.computeBoneTexture();

    // Measured on the original: a fresh clone's skeleton hasn't been posed yet.
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const scale = height / (box.max.y - box.min.y);
    this.model.scale.multiplyScalar(scale);
    this.model.position.y -= box.min.y * scale;

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of gltf.animations) {
      const short = clip.name.split('|').pop() ?? '';
      this.actions[short] = this.mixer.clipAction(clip);
    }
    this.currentAction = null;

    this.bones = {};
    this.model.traverse((o) => {
      if (isBone(o)) this.bones[o.name] = o;
    });
    // The pose she loads in, before any clip has played; garments are fitted to it.
    this.restPose = Object.values(this.bones).map((b) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);

    this.legSpread = 0;
    this.spineSway = { pitch: 0, roll: 0 };
    // Head turn toward a world point, blended in and out by lookWeight (0..1).
    this.lookTarget = new THREE.Vector3();
    this.lookWeight = 0;
    this.lookLimits = { yaw: 1.3, pitch: 0.5 };
    // Extra procedural offsets in radians about the character's own axes, set by behaviour code.
    this.offsets = { headDown: 0, headYaw: 0, spineRoll: 0, spinePitch: 0, leftArmOut: 0, rightArmOut: 0, leftElbow: 0, rightElbow: 0 };
    // Bone turns and hand placings (poseMoves.js) set by behaviour code each frame, applied before the offsets; `poseSeat` is the
    // seat a 'seat' frame hand is placed against.
    this.pose = EMPTY_POSE;
    this.poseSeat = null;
    this.carried = new Map();
    // Further posing layered on by behaviour modules, each called as fn(dt) after the offsets.
    this.posers = [];
    this.tmpQ = new THREE.Quaternion();
    this.tmpQ2 = new THREE.Quaternion();
    this.up = new THREE.Vector3();
  }

  has(name: string): boolean {
    return !!this.actions[name];
  }

  /**
   * Cross-fades to a clip. `fade` in seconds; `once` plays it once and holds the last frame; a negative `timeScale` plays it backwards.
   */
  play(name: string, { fade = 0.3, once = false, timeScale = 1 }: { fade?: number, once?: boolean, timeScale?: number } = {}): void {
    const next = this.actions[name];
    if (!next) return;
    // Already blended in by mix(): carry on from where it is and let the rest fade, rather than starting it again from nothing.
    if (this.mixed && this.mixed.includes(next) && !once && next.isRunning()) {
      this.mixed = null;
      next.stopFading();
      next.setEffectiveWeight(1);
      next.timeScale = timeScale;
      for (const a of Object.values(this.actions)) if (a && a !== next && a.isRunning()) a.fadeOut(fade);
      this.currentAction = next;
      return;
    }
    this.mixed = null;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.timeScale = timeScale;
    if (timeScale < 0) next.time = next.getClip().duration;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (this.currentAction && this.currentAction !== next) this.currentAction.crossFadeTo(next, fade, false);
    this.currentAction = next;
  }

  /**
   * Holds two looping clips blended by `w` (0 all of `a`, 1 all of `b`), as getting on blends standing into sitting. Anything else
   * playing fades out. A later play() of either carries on from the blend.
   */
  mix(a: string, b: string, w: number): void {
    const A = this.actions[a];
    const B = this.actions[b];
    if (!A || !B) return;
    if (!this.mixed || this.mixed[0] !== A || this.mixed[1] !== B) {
      for (const act of Object.values(this.actions)) if (act && act !== A && act !== B && act.isRunning()) act.fadeOut(0.25);
      for (const act of [A, B]) {
        if (!act.isRunning() || act.loop !== THREE.LoopRepeat) {
          act.reset();
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.clampWhenFinished = false;
          act.play();
        }
        act.timeScale = 1;
        act.stopFading();
        act.enabled = true;
      }
      this.mixed = [A, B];
    }
    A.setEffectiveWeight(1 - w);
    B.setEffectiveWeight(w);
    this.currentAction = w < 0.5 ? A : B;
  }

  setTimeScale(s: number): void {
    if (this.currentAction) this.currentAction.timeScale = s;
  }

  /** Root-local position of the hips in a given clip's pose. */
  measureHips(clipName: string, time = 0): THREE.Vector3 {
    const action = this.actions[clipName];
    const hips = this.bones.Hips;
    if (!action || !hips) return new THREE.Vector3();
    const prev = this.currentAction;
    this.mixer.stopAllAction();
    action.reset().play();
    action.time = time;
    this.mixer.update(0);
    this.root.updateMatrixWorld(true);
    const p = hips.getWorldPosition(new THREE.Vector3());
    this.root.worldToLocal(p);
    action.stop();
    this.currentAction = null;
    if (prev) this.play(prev.getClip().name.split('|').pop() ?? '', { fade: 0 });
    return p;
  }

  /** Runs fn with the skeleton in its rest pose, then puts the current pose back. */
  withRestPose(fn: () => void): void {
    const current: RestBone[] = this.restPose.map(([b]) => [b, b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    const apply = (pose: RestBone[]): void => {
      for (const [b, p, q, s] of pose) {
        b.position.copy(p);
        b.quaternion.copy(q);
        b.scale.copy(s);
      }
      this.root.updateMatrixWorld(true);
    };
    apply(this.restPose);
    try {
      fn();
    } finally {
      apply(current);
    }
  }

  /** Straight into the clip playing now, every other let go, as if its fade had finished: a girl already sat when the morning starts (#1818). */
  settle(): void {
    for (const a of Object.values(this.actions)) if (a && a !== this.currentAction && a.isRunning()) a.stop();
    this.currentAction?.stopFading().setEffectiveWeight(1);
  }

  update(dt: number): void {
    this.mixer.update(dt);
    this.applyProcedural(dt);
  }

  applyProcedural(dt = 0): void {
    // Swing the thighs out about the body's vertical so she straddles the seat.
    if (this.legSpread > 0.001) {
      this.root.getWorldQuaternion(this.tmpQ);
      for (const [name, sign] of [
        ['LeftUpLeg', 1],
        ['RightUpLeg', -1],
      ] as const) {
        const bone = this.bones[name];
        if (!bone) continue;
        parentOf(bone).getWorldQuaternion(this.tmpQ2);
        this.up.set(0, 1, 0).applyQuaternion(this.tmpQ).applyQuaternion(this.tmpQ2.invert());
        bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.up, sign * this.legSpread));
      }
    }
    // Upper body follows the bike's shake a little.
    const spine = this.bones.Spine1 ?? this.bones.Spine;
    if (spine && (this.spineSway.pitch || this.spineSway.roll)) {
      spine.rotateX(this.spineSway.pitch);
      spine.rotateZ(this.spineSway.roll);
    }

    this.applyPose(this.pose);

    const o = this.offsets;
    const b = this.bones;
    this.rotateAboutRootAxis(b.Spine1, AXIS_Z, o.spineRoll);
    this.rotateAboutRootAxis(b.Spine1, AXIS_X, o.spinePitch);
    // Arms swing out sideways from the shoulder; elbows bend forward.
    this.rotateAboutRootAxis(b.LeftArm, AXIS_Z, o.leftArmOut);
    this.rotateAboutRootAxis(b.RightArm, AXIS_Z, -o.rightArmOut);
    this.rotateAboutRootAxis(b.LeftForeArm, AXIS_X, -o.leftElbow);
    this.rotateAboutRootAxis(b.RightForeArm, AXIS_X, -o.rightElbow);
    for (const fn of this.posers) fn(dt);
    this.applyLook();
    this.ponytail?.swing.update(dt); // last: it hangs from her chest whatever her head has done (outfit.js, ponytailView.js)
    this.bodyShake?.update(dt); // and her body giving with how she's thrown about, from where her bones ended up (bodyShakeView.js)
    this.clothWind?.update(dt); // and an open shirt's fronts blown by the air past her (clothWindView.js)
  }

  /**
   * Layers a pose (poseMoves.js) on: each bone turned about her own axes as its parents' turns left them, then the hands placed.
   */
  applyPose(pose: Pose): void {
    if (pose === EMPTY_POSE) return;
    const bones = pose.bones ?? {};
    const hands = pose.hands ?? {};
    const any = Object.keys(bones).length || Object.values(hands).some((h) => h.w > 1e-3);
    if (!any) return;
    this.root.updateMatrixWorld(true);
    this.root.getWorldQuaternion(_qr);
    _qri.copy(_qr).invert();
    const carried = this.carried;
    carried.clear();
    for (const name of BONES) {
      const bone: THREE.Bone | undefined = this.bones[name];
      const turn = bones[name];
      if (!bone) continue;
      const parent = carried.get(bone.parent);
      if (!turn || (Math.abs(turn[0]) < 1e-5 && Math.abs(turn[1]) < 1e-5 && Math.abs(turn[2]) < 1e-5)) {
        if (parent) carried.set(bone, parent);
        continue;
      }
      _qe.setFromEuler(_e.set(turn[0], turn[1], turn[2], 'XZY'));
      // In her own frame, the turn about the axes as the parents left them: P * e * P^-1; then into the world.
      _qa.copy(_qe);
      if (parent) _qa.premultiply(parent).multiply(_qe.clone().copy(parent).invert());
      _qa.premultiply(_qr).multiply(_qri);
      rotateBoneWorld(bone, _qa);
      const own = new THREE.Quaternion().setFromEuler(_e);
      carried.set(bone, parent ? parent.clone().multiply(own) : own);
    }
    for (const [side, h] of Object.entries(hands)) {
      const names = HAND_BONES[side];
      if (!h || h.w <= 1e-3 || !names) continue;
      const [arm, fore, hand, finger, thumb]: (THREE.Bone | undefined)[] = names.map((n) => this.bones[n]);
      if (!arm || !fore || !hand) continue;
      const frame = this.handFrame(h.frame);
      if (!frame) continue;
      _target.fromArray(h.at).applyQuaternion(frame.q).add(frame.origin);
      _pole.fromArray(h.pole).applyQuaternion(frame.q).add(frame.origin);
      solveTwoBone(arm, fore, hand, _target, _pole, Math.min(1, h.w));
      if (h.fingers && h.palm && finger && thumb) {
        _fingers.fromArray(h.fingers).applyQuaternion(frame.q);
        _palm.fromArray(h.palm).applyQuaternion(frame.q);
        orientHand(hand, finger, thumb, _fingers, _palm, side === 'left' ? 1 : -1, Math.min(1, h.w));
      }
    }
  }

  /** Where a hand frame is in the world: its origin and its turn, both good until the next one is asked for. */
  handFrame(name: string): { origin: THREE.Vector3, q: THREE.Quaternion } | null {
    if (name === 'seat') {
      if (!this.poseSeat) return null;
      this.poseSeat.getWorldPosition(_origin);
      return { origin: _origin, q: this.poseSeat.getWorldQuaternion(_qf) };
    }
    const bone: THREE.Bone | undefined = this.bones[name === 'chest' ? 'Spine2' : 'Hips'];
    if (!bone) return null;
    bone.getWorldPosition(_origin);
    return { origin: _origin, q: this.root.getWorldQuaternion(_qf) }; // her own heading, whoever was posed last
  }

  /** Turns neck and head toward lookTarget, shared between them, plus any headYaw offset. */
  applyLook(): void {
    const neck: THREE.Bone | undefined = this.bones.Neck;
    const head: THREE.Bone | undefined = this.bones.Head;
    if (!neck || !head) return;
    let yaw = this.offsets.headYaw;
    let pitch = -(this.offsets.headDown ?? 0); // her head dropped on her chest (dozing)
    if (this.lookWeight > 0.001) {
      const from = this.root.worldToLocal(head.getWorldPosition(new THREE.Vector3()));
      const to = this.root.worldToLocal(this.lookTarget.clone()).sub(from);
      const ly = THREE.MathUtils.clamp(Math.atan2(to.x, to.z), -this.lookLimits.yaw, this.lookLimits.yaw);
      const lp = THREE.MathUtils.clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), -this.lookLimits.pitch, this.lookLimits.pitch);
      yaw += ly * this.lookWeight;
      pitch += lp * this.lookWeight;
    }
    if (Math.abs(yaw) < 1e-4 && Math.abs(pitch) < 1e-4) return;
    this.rotateAboutRootAxis(neck, AXIS_Y, yaw * 0.4);
    this.rotateAboutRootAxis(head, AXIS_Y, yaw * 0.6);
    // Positive pitch means looking up, which is a negative turn about the side axis.
    this.rotateAboutRootAxis(neck, AXIS_X, -pitch * 0.4);
    this.rotateAboutRootAxis(head, AXIS_X, -pitch * 0.6);
  }

  /** Rotates a bone about one of the character root's axes, in the bone's parent space. */
  rotateAboutRootAxis(bone: THREE.Object3D | null | undefined, axis: THREE.Vector3, angle: number): void {
    if (!bone || Math.abs(angle) < 1e-5) return;
    this.root.getWorldQuaternion(this.tmpQ);
    parentOf(bone).getWorldQuaternion(this.tmpQ2);
    this.up.copy(axis).applyQuaternion(this.tmpQ).applyQuaternion(this.tmpQ2.invert());
    bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.up, angle));
    bone.updateMatrixWorld(true);
  }
}

/** A bone's parent: every bone she turns has one (her root holds the model). */
function parentOf(bone: THREE.Object3D): THREE.Object3D {
  if (!bone.parent) throw new TypeError(`${bone.name || 'a bone'} has no parent`);
  return bone.parent;
}
