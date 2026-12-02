// The post's driver drawn (#122): Bev on the girls' rig, dressed for the day's weather (postRound.js `postieOutfit`), with her satchel, posed from what the
// visit says she is doing (`driver.action`): stepping down out of the cab and up into it with the girls' own `stepIn` move (poseMoves.js), both hands on the
// back doors, leaning in for the parcel, carrying it in both hands, putting it down at the barn door, and waving out of her window as she drives by.

import * as THREE from 'three';
import { CharacterRig } from '../npc/characterRig.js';
import { applyOutfit, refitOutfit } from '../npc/outfit.js';
import { MOVES, sampleMove, EMPTY_POSE } from '../npc/poseMoves.js';
import { POSTIE, postieOutfit } from './postRound.js';
import { poseTorDoors } from '../vehicle/torModel.js';
import { poseCragBackDoor } from '../vehicle/cragModel.js';

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (t) => t * t * (3 - 2 * t);
const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const STEP_LIFT = 0.32; // m up onto the van's sill, as the girls step into a Tor or Crag (companionMoves.js `stepLift`)
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** A parcel: brown card with its tape across, the size of the one on top of the van's stack. */
export const PARCEL = { w: 0.46, h: 0.3, d: 0.34 };
/** Brown card: its fibre, a printed address label and scuffed edges. Drawn once, where there is a canvas. */
function cardTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  let n = 7;
  const random = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${random() < 0.5 ? '90,60,30' : '255,245,225'},${0.06 + random() * 0.12})`;
    g.fillRect(random() * 128, random() * 128, 1 + random() * 4, 1);
  }
  g.strokeStyle = 'rgba(80,55,30,0.35)';
  g.lineWidth = 3;
  g.strokeRect(1, 1, 126, 126); // the edges, scuffed darker
  g.fillStyle = 'rgba(250,248,240,0.95)';
  g.fillRect(14, 16, 50, 30); // the label
  g.fillStyle = 'rgba(40,40,45,0.85)';
  for (let r = 0; r < 4; r++) g.fillRect(18, 21 + r * 6, 24 + ((r * 13) % 18), 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const CARD = new THREE.MeshStandardMaterial({ color: 0xb08d5c, roughness: 0.9, map: cardTexture() });
const TAPE = new THREE.MeshStandardMaterial({ color: 0xc9b894, roughness: 0.6, map: cardTexture() });
export function parcelModel() {
  const g = new THREE.Group();
  g.name = 'parcel';
  const box = new THREE.Mesh(new THREE.BoxGeometry(PARCEL.w, PARCEL.h, PARCEL.d), CARD);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.08, PARCEL.h + 0.006, PARCEL.d + 0.006), TAPE);
  g.add(box, tape);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

/** Her satchel: a red canvas bag with a flap and a buckle, on a strap over her left shoulder to her right hip. */
/** Red canvas: a fine weave, worn paler at the edges, stitched round. Drawn once, where there is a canvas. */
function canvasWeave() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 64; i += 2) {
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.fillRect(i, 0, 1, 64);
    g.fillRect(0, i, 64, 1);
  }
  const edge = g.createRadialGradient(32, 32, 18, 32, 32, 46);
  edge.addColorStop(0, 'rgba(255,255,255,0)');
  edge.addColorStop(1, 'rgba(255,235,225,0.35)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(40,10,10,0.6)';
  g.setLineDash([3, 2]);
  g.strokeRect(4, 4, 56, 56);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const BAG = new THREE.MeshStandardMaterial({ color: 0x9e1a22, roughness: 0.85, map: canvasWeave() });
const STRAP = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.8 });
const BUCKLE = new THREE.MeshStandardMaterial({ color: 0xb9b9b4, roughness: 0.3, metalness: 0.8 });
export function satchelModel() {
  const g = new THREE.Group();
  g.name = 'satchel';
  const bag = new THREE.Group();
  bag.name = 'bag';
  g.add(bag);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.26), BAG); // flat against her hip: thin across, long front to back
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.27), BAG);
  flap.position.set(-0.04, 0.05, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.04), BUCKLE);
  buckle.position.set(-0.047, 0.0, 0);
  bag.add(body, flap, buckle);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1, 0.006), STRAP); // stretched between her shoulder and the bag each frame
  strap.name = 'strap';
  const strapBack = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1, 0.006), STRAP); // and down her back to the bag
  strapBack.name = 'strapBack';
  g.add(strap, strapBack);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

export class PostieFigure {
  /** `gltf` the girls' model; `scene` where she stands when out of the van. */
  constructor(gltf, scene) {
    this.scene = scene;
    this.rig = new CharacterRig(gltf, POSTIE.height);
    this.dressedFor = null;
    this.dress({});
    this.sitHips = this.rig.measureHips('SitIdle', 0);
    this.standHips = this.rig.measureHips('Idle', 0);
    this.rig.play('Idle', { fade: 0 });
    this.rig.root.visible = false;
    scene.add(this.rig.root);
    this.satchel = satchelModel();
    this.rig.root.add(this.satchel);
    this.parcel = parcelModel();
    this.parcel.visible = false;
    scene.add(this.parcel);
    this.mode = null;
    this.anim = null;
    this.waveT = 0;
  }

  /** Dresses her for the weather ({ temperature, rain }), once a day's weather changes what she'd have on. */
  dress(weather) {
    const { outfit, wears } = postieOutfit(weather);
    const key = wears.join();
    if (key === this.dressedFor) return false;
    // The first time she is dressed from scratch; after that her garments are taken off and fitted again (the colours under them don't change).
    if (this.dressedFor === null) applyOutfit(this.rig, outfit);
    else refitOutfit(this.rig, outfit);
    this.dressedFor = key;
    this.wears = wears;
    return true;
  }

  hide() {
    this.rig.root.visible = false;
    this.parcel.visible = false;
    this.scene.add(this.rig.root);
    this.mode = null;
  }

  /** Where her root goes sat in the van's seat, and which way it faces, in the world. */
  seatRoot(body, out) {
    body.seat.updateWorldMatrix(true, false);
    out.set(-this.sitHips.x, -this.sitHips.y + 0.04, -this.sitHips.z);
    body.seat.localToWorld(out);
    return out;
  }

  /**
   * Places and poses her for this frame, from the visit (`visit.driver`, `visit.doors`, `visit.waving`) on its body. `groundAt(x, z)` the ground. Call before the
   * rig updates; `afterRig` after.
   */
  place(visit, body, groundAt) {
    const d = visit.driver;
    const rig = this.rig;
    const yaw = visit.drive.yaw;
    // The Crag's own doors: the driver's on the right, and the back door on its offside hinge (torModel.js, cragModel.js).
    poseTorDoors(body.object, { left: 0, right: visit.doors.driver });
    poseCragBackDoor(body.object, visit.doors.back);
    rig.root.visible = d.mode !== 'hidden';
    let pose = EMPTY_POSE;
    const act = d.action;
    if (d.mode === 'seat' && !act) {
      if (this.mode !== 'seat') {
        body.seat.add(rig.root);
        rig.root.position.set(-this.sitHips.x, -this.sitHips.y + 0.04, -this.sitHips.z);
        rig.root.rotation.set(0, 0, 0);
        rig.play('SitIdle', { fade: 0.1 });
        this.mode = 'seat';
        this.anim = null;
      }
      // A wave out of her window: her right hand up by her shoulder, rocking side to side.
      const w = visit.waving > 0 ? Math.min(1, visit.waving / 0.4, (visit.postParams.waveSeconds - visit.waving) / 0.3 + 0.001) : 0;
      if (w > 0.01) {
        this.waveT += 1 / 60;
        const rock = Math.sin(this.waveT * 14) * 0.06;
        pose = { bones: { RightShoulder: [0, 0, -0.2 * w] }, hands: { right: { frame: 'chest', at: [-0.3 + rock, 0.32, 0.18], pole: [-0.6, -0.3, -0.2], w: smooth(w) } } };
      }
    } else {
      if (this.mode !== 'foot') {
        this.scene.add(rig.root);
        this.mode = 'foot';
        this.anim = null;
      }
      if (act && (act.kind === 'climbOut' || act.kind === 'climbIn')) {
        // The girls' step into a cab by its door, from the seat's right: played backwards to get out.
        const t = act.kind === 'climbOut' ? 1 - act.k : act.k;
        const f = sampleMove(MOVES.stepIn, t, -1);
        rig.poseSeat = body.seat;
        const sat = this.seatRoot(body, _a);
        _b.set(d.x, groundAt(d.x, d.z), d.z);
        const standFacing = d.heading;
        rig.root.position.copy(_b).lerp(sat, f.over).addScaledVector(UP, f.lift * STEP_LIFT * (1 - f.over));
        rig.root.rotation.set(0, lerpAngle(standFacing, yaw, f.turn), 0);
        rig.mix('Idle', 'SitIdle', f.sit);
        this.anim = 'mix';
        pose = f.pose;
      } else {
        // At the back door her hands go on its free edge as it swings (`doorEdge`, a point carried on the door).
        rig.poseSeat = act?.kind === 'openBack' || act?.kind === 'shutBack' ? this.doorEdge(body) : null;
        rig.root.position.set(d.x, groundAt(d.x, d.z), d.z);
        rig.root.rotation.set(0, d.heading, 0);
        const anim = d.walking ? 'Walking' : 'Idle';
        if (this.anim !== anim) {
          rig.play(anim, { fade: 0.25 });
          this.anim = anim;
        }
        pose = this.handsFor(act, d.carrying);
      }
    }
    rig.pose = pose;
  }

  /** Her pose on her feet: at the back doors, leaning in, carrying, putting it down. Frames are her chest's (x her left, y up, z forward). */
  handsFor(act, carrying) {
    const both = (x, y, z, w = 1, poleY = -0.4) => ({
      left: { frame: 'chest', at: [x, y, z], pole: [0.6, poleY, -0.2], w },
      right: { frame: 'chest', at: [-x, y, z], pole: [-0.6, poleY, -0.2], w },
    });
    const k = act?.k ?? 0;
    if (act?.kind === 'openBack' || act?.kind === 'shutBack') {
      // Both hands on the door's free edge (the 'seat' frame is the edge's point, set in `place`), one at the handle and one lower.
      const w = smooth(Math.min(1, (act.kind === 'openBack' ? k : 1 - k) * 4 + (act.kind === 'shutBack' ? 0.3 : 0)));
      return {
        bones: { Spine: [0.12, 0, 0] },
        hands: {
          right: { frame: 'seat', at: [0, 0.05, 0], pole: [0, -0.6, 0.6], w },
          left: { frame: 'seat', at: [0, -0.2, 0], pole: [0, -0.6, 0.6], w: w * 0.9 },
        },
      };
    }
    if (act?.kind === 'reach') {
      const lean = Math.sin(Math.PI * k); // in and back out
      return { bones: { Spine: [0.55 * lean, 0, 0], Spine1: [0.25 * lean, 0, 0] }, hands: both(0.17, -0.3 + 0.08 * (1 - lean), 0.45 + 0.25 * lean, 1) };
    }
    if (act?.kind === 'putDown') {
      const down = Math.sin(Math.PI * k);
      return { bones: { Spine: [0.7 * down, 0, 0], Spine1: [0.3 * down, 0, 0], LeftUpLeg: [-0.5 * down, 0, 0], RightUpLeg: [-0.5 * down, 0, 0], LeftLeg: [0.9 * down, 0, 0], RightLeg: [0.9 * down, 0, 0] }, hands: both(0.2, -0.36 - 0.25 * down, 0.3 + 0.1 * down, 1 - smooth(Math.max(0, (k - 0.6) / 0.4))) };
    }
    if (carrying) return { bones: {}, hands: both(0.2, -0.36, 0.3, 1) }; // the parcel in both hands, in front of her
    return EMPTY_POSE;
  }

  /** A point on the free edge of the Crag's back door at its handle's height, carried on the door so it swings with it; made once per body. */
  doorEdge(body) {
    const door = body.object.getObjectByName('backDoor');
    if (!door) return null;
    if (!door.userData.edge) {
      const box = new THREE.Box3();
      const inv = new THREE.Matrix4();
      door.updateWorldMatrix(true, true);
      inv.copy(door.matrixWorld).invert();
      door.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.computeBoundingBox();
        box.union(o.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
      });
      const edge = new THREE.Object3D();
      edge.name = 'backDoorEdge';
      edge.position.set(box.max.x - 0.04, box.min.y + (box.max.y - box.min.y) * 0.55, box.min.z - 0.03); // just off its outer face, by the far edge
      door.add(edge);
      door.userData.edge = edge;
    }
    return door.userData.edge;
  }

  /** After the rig has updated: the parcel in her hands or going down, and the satchel's strap from her shoulder to the bag. */
  afterRig(visit) {
    const rig = this.rig;
    const d = visit.driver;
    const act = d.action;
    const holding = d.carrying || (act?.kind === 'reach' && act.k > 0.55) || (act?.kind === 'putDown' && act.k < 0.6);
    this.parcel.visible = holding && rig.root.visible;
    if (this.parcel.visible) {
      const l = rig.bones.LeftHand;
      const r = rig.bones.RightHand;
      if (l && r) {
        l.getWorldPosition(_a);
        r.getWorldPosition(_b);
        this.parcel.position.copy(_a).add(_b).multiplyScalar(0.5).addScaledVector(UP, -0.03);
        rig.root.getWorldQuaternion(_q);
        this.parcel.quaternion.copy(_q);
      }
    }
    // The satchel at her right hip, its strap over her left shoulder.
    const hips = rig.bones.Hips;
    const shoulder = rig.bones.LeftShoulder ?? rig.bones.LeftArm;
    if (!hips || !shoulder || !rig.root.visible) return;
    const bag = this.satchel.getObjectByName('bag');
    const strap = this.satchel.getObjectByName('strap');
    rig.root.updateMatrixWorld(true);
    hips.getWorldPosition(_a);
    rig.root.worldToLocal(_a);
    bag.position.set(_a.x - 0.19, _a.y - 0.04, _a.z + 0.03); // against her right hip, outside her shorts
    bag.rotation.set(0, 0, 0);
    shoulder.getWorldPosition(_b);
    rig.root.worldToLocal(_b);
    // Over her left shoulder's top and across the front of her body: both ends brought out to her chest's surface, not run through her.
    _b.y += 0.05;
    _b.z += 0.13;
    _v.set(bag.position.x + 0.02, bag.position.y + 0.1, bag.position.z + 0.08);
    const lay = (mesh, from, to) => {
      mesh.position.copy(from).add(to).multiplyScalar(0.5);
      mesh.scale.set(1, from.distanceTo(to), 1);
      mesh.quaternion.setFromUnitVectors(UP, to.clone().sub(from).normalize());
    };
    lay(strap, _v, _b);
    // The back half: from the same shoulder top, over it and down behind her to the bag's back corner.
    const top = _b.clone().setZ(_b.z - 0.25);
    const low = _v.clone().setZ(_v.z - 0.16);
    lay(this.satchel.getObjectByName('strapBack'), low, top);
  }
}
