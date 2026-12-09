// The rolling road's tuner drawn (#1507): on the girls' rig in the Hargreave uniform (tunerLook.js), dressed from her role (npc/roles.js), stepping down out of
// her Crag's cab and back up into it with the girls' own `stepIn` move as Bev does (postieView.js `climbPose`), the driver's door opened and shut round
// her, then walking to the trailer and standing by it while the rolling road is set up.

import * as THREE from 'three';
import { CharacterRig } from '../npc/characterRig.js';
import { applyOutfit, refitOutfit } from '../npc/outfit.js';
import { EMPTY_POSE } from '../npc/poseMoves.js';
import { poseTorDoors } from '../vehicle/torModel.js';
import { climbPose } from './postieView.js';
import { TUNER } from './tunerLook.js';
import { RolesToday } from '../npc/roles.js';

const _a = new THREE.Vector3();

export class TunerFigure {
  /** `gltf` the girls' model; `scene` where she stands when out of the cab; `roles` the day's clothes (npc/roles.js). */
  constructor(gltf, scene, roles = new RolesToday(0, 0)) {
    this.scene = scene;
    this.roles = roles;
    this.rig = new CharacterRig(gltf, TUNER.height);
    this.dressedFor = null;
    this.dress({});
    this.sitHips = this.rig.measureHips('SitIdle', 0);
    this.rig.play('Idle', { fade: 0 });
    this.rig.root.visible = false;
    scene.add(this.rig.root);
    this.mode = null;
    this.anim = null;
  }

  /** Dresses her for the weather ({ temperature, rain }) she sets out in, from the day's deal for her role (npc/roles.js). True if she changed. */
  dress(weather) {
    const { outfit, wears } = this.roles.dress('tuner', { weather });
    const key = wears.join();
    if (key === this.dressedFor) return false;
    if (this.dressedFor === null) applyOutfit(this.rig, outfit);
    else refitOutfit(this.rig, outfit);
    this.dressedFor = key;
    this.wears = wears;
    return true;
  }

  hide() {
    this.rig.root.visible = false;
    this.scene.add(this.rig.root);
    this.mode = null;
  }

  /** Her root sat in the cab's seat, in the world. */
  seatRoot(body, out) {
    body.seat.updateWorldMatrix(true, false);
    out.set(-this.sitHips.x, -this.sitHips.y + 0.04, -this.sitHips.z);
    body.seat.localToWorld(out);
    return out;
  }

  /** Places and poses her for this frame from the visit (`visit.driver`, `visit.doors`) on its body; `groundAt(x, z)` the ground. Before the rig updates. */
  place(visit, body, groundAt) {
    const d = visit.driver;
    const rig = this.rig;
    poseTorDoors(body.object, { left: 0, right: visit.doors.driver }); // the Crag's driver's door, on the right
    rig.root.visible = d.mode !== 'hidden';
    let pose = EMPTY_POSE;
    const act = d.action;
    rig.poseSeat = null;
    if (d.mode === 'seat' && !act) {
      if (this.mode !== 'seat') {
        body.seat.add(rig.root);
        rig.root.position.set(-this.sitHips.x, -this.sitHips.y + 0.04, -this.sitHips.z);
        rig.root.rotation.set(0, 0, 0);
        rig.play('SitIdle', { fade: 0.1 });
        this.mode = 'seat';
        this.anim = null;
      }
    } else {
      if (this.mode !== 'foot') {
        this.scene.add(rig.root);
        this.mode = 'foot';
        this.anim = null;
      }
      if (act && (act.kind === 'climbOut' || act.kind === 'climbIn')) {
        pose = climbPose(rig, act, body, this.seatRoot(body, _a), d, groundAt, visit.drive.yaw);
        this.anim = 'mix';
      } else {
        rig.root.position.set(d.x, groundAt(d.x, d.z), d.z);
        rig.root.rotation.set(0, d.heading, 0);
        const anim = d.walking ? 'Walking' : 'Idle';
        if (this.anim !== anim) {
          rig.play(anim, { fade: 0.25 });
          this.anim = anim;
        }
      }
    }
    rig.pose = pose;
  }
}
