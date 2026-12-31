import * as THREE from 'three';
import type * as R from '@dimforge/rapier3d';
import { DEFAULT_PLAYER_PARAMS, type PlayerParams } from './playerParams.ts';
import { standing } from './standing.ts';
import { isTail } from '../vehicle/trailerObstacle.ts';
import { flightVelocity } from './flight.ts';
import { zoomHeld, zoomKind, stepZoom, zoomFov, zoomEase, REST_PITCH, type ZoomState } from './zoom.ts';

/** The keys and mouse, as you read them on foot and in the seat (core/input.ts's Input). */
export interface PlayerInput {
  isDown(code: string): boolean;
  isMouseDown?(button: number): boolean;
  takeMouseDelta(): { x: number, y: number };
  padMove?: { x: number, y: number, mag: number } | null;
}
/** The ground you stand on and where you start (world/world.ts). */
export interface PlayerWorld {
  spawn: { player: { x: number, z: number, yaw: number } };
  heightAt(x: number, z: number): number;
  standAt?(x: number, z: number): number;
}
/** What you ride, as the seat's camera reads it. */
export interface PlayerVehicle {
  model: THREE.Object3D;
  cameraAnchor: THREE.Object3D | undefined; // every model has its anchors (vehicle/quad.ts finds them by name)
  pillionCameraAnchor: THREE.Object3D | undefined;
  benchCameras: Record<string, THREE.Object3D | null | undefined>;
  bike?: { lean: number } | null;
  pod?: { group: THREE.Object3D } | null;
  scale?: number;
}
/** The shake of the seat through the camera (vibration/vibrationModel.ts). */
interface SeatShake { camera: { x: number, y: number, z: number, pitch: number, roll: number } }
/** Easing across to another seat of the same vehicle, in its own frame. */
interface SeatMove { t: number, from: THREE.Vector3, fromQuat: THREE.Quaternion }
/** Jumping off a moving quad (leapOff). */
export interface Leap {
  yaw: number;
  pitch: number;
  carry: { x: number, y?: number, z: number };
  push: { x: number, z: number };
  speed: number;
  collider?: R.Collider | null;
}
export type Seat = 'rider' | 'pillion';

const CAPSULE_HALF_HEIGHT = 0.55;
export const CAPSULE_RADIUS = 0.3;
const FEET_TO_CENTRE = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS;
const DEG = Math.PI / 180;
// Springs that settle the camera after jumping off a moving quad.
const CAM_SPRING = 9; // rad/s
const CAM_DAMPING = 0.55;
const CAM_KICK = 2.1; // a kick of size * CAM_SPRING * CAM_KICK peaks at about that size
const ALL_GROUPS = 0xffffffff;
const NO_CONTACT_FORCES = 0xffff0000; // in every group, pushes against none

/**
 * First-person player. On foot it drives a Rapier kinematic character
 * controller; when riding it hands movement to the vehicle and only looks
 * around from the seat.
 */
export class Player<V extends PlayerVehicle = PlayerVehicle> { // V: what it rides, the game's Quad
  declare physics: R.World;
  declare RAPIER: typeof R;
  declare camera: THREE.PerspectiveCamera;
  declare input: PlayerInput;
  declare world: PlayerWorld;
  declare params: PlayerParams;
  declare body: R.RigidBody;
  declare collider: R.Collider;
  declare controller: R.KinematicCharacterController;
  declare yaw: number;
  declare pitch: number;
  declare velocity: THREE.Vector3;
  declare verticalSpeed: number;
  declare grounded: boolean;
  declare bobPhase: number;
  declare bobAmount: number;
  declare stumbleLeft: number;
  declare stumble: number;
  declare landing: boolean;
  declare ignoreCollider: R.Collider | null;
  declare ignoreLeft: number;
  declare ignoreFilter: (c: R.Collider) => boolean;
  declare camDip: number;
  declare camDipVel: number;
  declare camRoll: number;
  declare camRollVel: number;
  declare prevPos: THREE.Vector3;
  declare currPos: THREE.Vector3;
  declare renderPos?: THREE.Vector3;
  declare mode: 'foot' | 'riding';
  declare vehicle: V | null;
  declare seat: Seat;
  declare benchSeat: string | null;
  declare rideYaw: number;
  declare ridePitch: number;
  declare lookEnabled: boolean;
  declare moveEnabled: boolean;
  declare flying: boolean;
  declare lookBackTurn: number;
  declare lookBackSide: number;
  declare lookBackYaw: number;
  declare lookBackPitch: number;
  declare zoom: ZoomState;
  declare baseFov: number;
  declare seatMove?: SeatMove | null;
  declare tmpQuat: THREE.Quaternion;
  declare tmpEuler: THREE.Euler;
  declare tmpVec: THREE.Vector3;

  constructor({ physics, RAPIER, camera, input, world, params = { ...DEFAULT_PLAYER_PARAMS } }: {
    physics: R.World, RAPIER: typeof R, camera: THREE.PerspectiveCamera, input: PlayerInput, world: PlayerWorld, params?: PlayerParams,
  }) {
    this.physics = physics;
    this.RAPIER = RAPIER;
    this.camera = camera;
    this.input = input;
    this.world = world;
    this.params = params;

    const s = world.spawn.player;
    const feetY = world.heightAt(s.x, s.z) + 0.05;
    this.body = physics.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(s.x, feetY + FEET_TO_CENTRE, s.z),
    );
    this.collider = physics.createCollider(RAPIER.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS), this.body);

    this.controller = physics.createCharacterController(0.03);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.enableAutostep(0.35, 0.2, false);
    this.controller.enableSnapToGround(0.4);
    this.controller.setMaxSlopeClimbAngle(50 * DEG);
    this.controller.setMinSlopeSlideAngle(60 * DEG);
    // Walking into the quad shouldn't shove it; it's an obstacle, not a toy.
    this.controller.setApplyImpulsesToDynamicBodies(false);

    this.yaw = s.yaw;
    this.pitch = 0;
    this.velocity = new THREE.Vector3();
    this.verticalSpeed = 0;
    this.grounded = false;
    this.bobPhase = 0;
    this.bobAmount = 0;

    // Jumping off a moving quad: a moment off balance, and the quad you left
    // can't touch you (or be shoved by you) until you're clear of it.
    this.stumbleLeft = 0;
    this.stumble = 0;
    this.landing = false;
    this.ignoreCollider = null;
    this.ignoreLeft = 0;
    this.ignoreFilter = (c) => c.handle !== this.ignoreCollider?.handle && !isTail(c); // (nor the mower's collector, coming by behind it)
    this.camDip = 0;
    this.camDipVel = 0;
    this.camRoll = 0;
    this.camRollVel = 0;

    this.prevPos = new THREE.Vector3(s.x, feetY, s.z);
    this.currPos = this.prevPos.clone();

    this.mode = 'foot';
    this.vehicle = null;
    this.seat = 'rider'; // or 'pillion', riding on the back while she drives (or in the UTV's, Tor's or Crag's bench)
    this.benchSeat = null; // 'left' or 'mid' when the pillion seat is on a bench, else null
    this.rideYaw = 0;
    this.ridePitch = 0;
    this.lookEnabled = true;
    this.moveEnabled = true;
    this.flying = false; // free-fly from the console (flight.ts)
    // Turning round on the seat to look back over a shoulder (0 facing forward, 1 turned round).
    this.lookBackTurn = 0;
    this.lookBackSide = 1; // +1 over the left shoulder, -1 the right
    this.lookBackYaw = 0; // mouse look while turned round
    this.lookBackPitch = 0;
    // Holding V brings what you're looking at closer (zoom.ts): 0 the normal view, 1 right in; kind 'dash' leans in to the dash.
    this.zoom = { amount: 0, kind: 'view' };
    this.baseFov = camera.fov;

    this.tmpQuat = new THREE.Quaternion();
    this.tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.tmpVec = new THREE.Vector3();
  }

  get isRiding(): boolean {
    return this.mode === 'riding';
  }

  /** How far round you're turned to look back, eased, 0..1. */
  get lookBack(): number {
    const t = this.lookBackTurn;
    return t * t * (3 - 2 * t);
  }

  /** Feet position, interpolated for rendering. */
  get position(): THREE.Vector3 {
    return this.renderPos ?? this.currPos;
  }

  // On foot ------------------------------------------------------------

  fixedUpdate(dt: number): void {
    if (this.mode !== 'foot') return;
    const p = this.params;
    const input = this.input;

    if (this.flying) return this.flyStep(dt);
    this.updateIgnore(dt);
    const stumbling = this.stumbleLeft > 0;
    if (stumbling) this.stumbleLeft -= dt;

    let fx = 0;
    let fz = 0;
    const pad = input.padMove;
    if (this.moveEnabled && !stumbling) {
      if (input.isDown('KeyW')) fz += 1;
      if (input.isDown('KeyS')) fz -= 1;
      if (input.isDown('KeyD')) fx += 1;
      if (input.isDown('KeyA')) fx -= 1;
      // The pad's stick: up is forward, and a gentle lean is a gentle walk.
      if (pad && pad.mag > 0 && !fx && !fz) {
        fx = pad.x;
        fz = -pad.y;
      }
    }
    const len = Math.hypot(fx, fz);
    const lean = !len ? 0 : pad && pad.mag > 0 && !input.isDown('KeyW') && !input.isDown('KeyS') && !input.isDown('KeyA') && !input.isDown('KeyD') ? Math.min(1, pad.mag) : 1;
    const jogging = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const speed = len > 0 ? (jogging ? p.jogSpeed : p.walkSpeed) * lean : 0;
    if (len > 0) {
      fx /= len;
      fz /= len;
    }
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // Camera looks down -Z at yaw 0.
    const targetX = (fx * cos - fz * sin) * speed;
    const targetZ = (-fx * sin - fz * cos) * speed;
    if (stumbling) {
      // No control while you find your feet; the ground takes the speed off you.
      if (this.grounded) {
        const v = Math.hypot(this.velocity.x, this.velocity.z);
        const scale = v > 0 ? Math.max(0, v - p.stumbleDecel * dt) / v : 0;
        this.velocity.x *= scale;
        this.velocity.z *= scale;
      }
    } else {
      const k = Math.min(1, p.acceleration * dt);
      this.velocity.x += (targetX - this.velocity.x) * k;
      this.velocity.z += (targetZ - this.velocity.z) * k;
    }

    // Stood still on the ground: held where you are, not pressed into the slope, which would slide you down it (standing.ts).
    const stand = standing({ moving: len > 0, speed: Math.hypot(this.velocity.x, this.velocity.z), grounded: this.grounded, stumbling });
    if (stand.still) {
      this.velocity.x = 0;
      this.velocity.z = 0;
    }
    this.verticalSpeed = this.grounded ? stand.pressDown : this.verticalSpeed - p.gravity * dt;

    const desired = {
      x: this.velocity.x * dt,
      y: this.verticalSpeed * dt,
      z: this.velocity.z * dt,
    };
    const filter = this.ignoreCollider ? this.ignoreFilter : undefined;
    this.controller.computeColliderMovement(this.collider, desired, undefined, undefined, filter);
    const move = this.controller.computedMovement();
    if (stand.still && this.controller.computedGrounded()) {
      move.x = 0;
      move.z = 0;
    }
    const wasGrounded = this.grounded;
    this.grounded = this.controller.computedGrounded();
    if (this.landing && this.grounded && !wasGrounded) this.land();

    const t = this.body.translation();
    const next = { x: t.x + move.x, y: t.y + move.y, z: t.z + move.z };
    // Never fall through the terrain if something goes wrong (down in the barn's pit, its floor is the ground).
    const ground = this.world.standAt?.(next.x, next.z) ?? this.world.heightAt(next.x, next.z);
    if (next.y - FEET_TO_CENTRE < ground - 0.5) next.y = ground + FEET_TO_CENTRE;
    this.body.setNextKinematicTranslation(next);

    this.prevPos.copy(this.currPos);
    this.currPos.set(next.x, next.y - FEET_TO_CENTRE, next.z);

    const horiz = Math.hypot(move.x, move.z);
    this.bobPhase += horiz * p.headBobRate * Math.PI;
    const bobTarget = horiz / dt > 0.3 && this.grounded ? (jogging ? p.headBobJog : p.headBobWalk) : 0;
    this.bobAmount += (bobTarget - this.bobAmount) * Math.min(1, 8 * dt);
  }

  /** Free-fly (console `fly`): straight through everything, at the speed flight.ts gives for the keys held. */
  flyStep(dt: number): void {
    const input = this.input;
    const key = (plus: string, minus: string): number => (this.moveEnabled ? (input.isDown(plus) ? 1 : 0) - (input.isDown(minus) ? 1 : 0) : 0);
    const v = flightVelocity({ forward: key('KeyW', 'KeyS'), right: key('KeyD', 'KeyA'), up: key('Space', 'KeyC') }, this.yaw, this.pitch, input.isDown('ShiftLeft') || input.isDown('ShiftRight'));
    const t = this.body.translation();
    const next = { x: t.x + v.x * dt, y: t.y + v.y * dt, z: t.z + v.z * dt };
    this.body.setNextKinematicTranslation(next);
    this.velocity.set(0, 0, 0);
    this.verticalSpeed = 0;
    this.grounded = false;
    this.bobAmount = 0;
    this.prevPos.copy(this.currPos);
    this.currPos.set(next.x, next.y - FEET_TO_CENTRE, next.z);
  }

  // Every frame -----------------------------------------------------------

  update(dt: number, alpha: number, vibration?: SeatShake | null): void {
    const p = this.params;
    const mouse = this.input.takeMouseDelta();
    if (this.lookEnabled) {
      // Zoomed in, the mouse turns you as much less as the view is narrower, so what's in the middle moves across the screen as fast as ever.
      const slow = this.camera.fov / this.baseFov;
      const dx = mouse.x * p.mouseSensitivity * slow;
      const dy = mouse.y * p.mouseSensitivity * slow;
      if (this.mode === 'foot') {
        this.yaw -= dx;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -88 * DEG, 88 * DEG);
      } else if (this.lookBackTurn > 0.5) {
        const free = p.lookBackFreedom * DEG;
        this.lookBackYaw = THREE.MathUtils.clamp(this.lookBackYaw - dx, -free, free);
        this.lookBackPitch = THREE.MathUtils.clamp(this.lookBackPitch - dy, -free, free);
      } else {
        this.rideYaw = THREE.MathUtils.clamp(this.rideYaw - dx, -p.rideYawLimit * DEG, p.rideYawLimit * DEG);
        this.ridePitch = THREE.MathUtils.clamp(this.ridePitch - dy, -p.ridePitchDown * DEG, p.ridePitchUp * DEG);
      }
    }
    this.updateLookBack(dt);
    this.updateZoom(dt);
    if (this.seatMove) this.seatMove.t = Math.min(1, this.seatMove.t + dt / Math.max(0.01, p.seatMoveTime));

    if (this.mode === 'foot') {
      this.renderPos = this.tmpVec.lerpVectors(this.prevPos, this.currPos, alpha);
      const bob = Math.sin(this.bobPhase) * this.bobAmount;
      const sway = Math.cos(this.bobPhase * 0.5) * this.bobAmount * 0.5;
      this.updateCameraSprings(dt);
      this.camera.position.set(this.renderPos.x, this.renderPos.y + p.eyeHeight + bob + this.camDip, this.renderPos.z);
      // Dipping on landing also tips the view down a little.
      this.camera.rotation.set(this.pitch + this.camDip * 0.8, this.yaw, sway * 0.15 + this.camRoll, 'YXZ');
    } else {
      this.updateRidingCamera(vibration);
    }
  }

  /** Holding C or the middle mouse button turns you round on the seat to look back. */
  updateLookBack(dt: number): void {
    const p = this.params;
    const held = this.isRiding && this.lookEnabled && (this.input.isDown('KeyC') || this.input.isMouseDown?.(1));
    // Turn over the shoulder you're already looking toward, the left if straight ahead.
    if (held && this.lookBackTurn === 0) this.lookBackSide = this.rideYaw < -5 * DEG ? -1 : 1;
    const step = dt / Math.max(0.01, p.lookBackTime);
    this.lookBackTurn = THREE.MathUtils.clamp(this.lookBackTurn + (held ? step : -step), 0, 1);
    if (!held) {
      // Mouse look while turned round lets go as you face forward again.
      const k = Math.min(1, dt * 8);
      this.lookBackYaw -= this.lookBackYaw * k;
      this.lookBackPitch -= this.lookBackPitch * k;
    }
  }

  /** Holding V in any seat brings what you're looking at closer: the dash from the controls, otherwise the view. Looking back wins over it. */
  updateZoom(dt: number): void {
    const p = this.params;
    const held = zoomHeld({ riding: this.isRiding, lookEnabled: this.lookEnabled, lookBack: this.lookBack, v: this.input.isDown('KeyV') });
    const lookDown = REST_PITCH - this.ridePitch / DEG;
    this.zoom = stepZoom(this.zoom, held, dt, p, () => zoomKind({ seat: this.seat, dashAngle: this.dashAngle(), lookDown }, p));
    const fov = zoomFov(this.baseFov, this.zoom, p);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Degrees between where you're looking and the middle of the dash of what you're riding, or null if it has none. */
  dashAngle(): number | null {
    const dash: THREE.Object3D | undefined = this.vehicle?.model?.userData.dash?.group;
    if (!dash) return null;
    const to = dash.getWorldPosition(new THREE.Vector3()).sub(this.camera.position).normalize();
    const look = this.camera.getWorldDirection(new THREE.Vector3());
    return Math.acos(THREE.MathUtils.clamp(to.dot(look), -1, 1)) / DEG;
  }

  /** Where your eyes move to as you twist round to look back, relative to the camera anchor. */
  lookBackOffset(out: THREE.Vector3 = new THREE.Vector3()): THREE.Vector3 {
    const back = this.lookBack;
    // Out over the shoulder and a touch forward.
    return out.set(this.lookBackSide * this.params.lookBackShift * back, -0.02 * back, 0.1 * back);
  }

  updateRidingCamera(vibration?: SeatShake | null): void {
    const p = this.params;
    const v = this.vehicle;
    if (!v) return;
    const anchor = this.seat === 'pillion' ? (this.benchSeat && v.benchCameras[this.benchSeat]) || v.pillionCameraAnchor : v.cameraAnchor;
    if (!anchor) throw new TypeError(`the ${this.seat} seat has no camera anchor`); // (the JavaScript threw here too)
    anchor.updateWorldMatrix(true, false);
    anchor.getWorldPosition(this.camera.position);
    anchor.getWorldQuaternion(this.tmpQuat);

    let yaw = this.rideYaw;
    let pitch = this.ridePitch;
    let roll = 0;
    const back = this.lookBack;
    if (back > 0) {
      const side = this.lookBackSide;
      this.camera.position.add(this.lookBackOffset(this.tmpVec).applyQuaternion(this.tmpQuat));
      yaw += (side * p.lookBackYaw * DEG + this.lookBackYaw - yaw) * back;
      pitch += (p.lookBackPitch * DEG + this.lookBackPitch - pitch) * back;
      roll += side * 4 * DEG * back;
    }
    if (vibration) {
      const c = vibration.camera;
      const k = this.params.rideCameraShake;
      this.camera.position.add(this.tmpVec.set(c.x * k, c.y * k, c.z * k).applyQuaternion(this.tmpQuat));
      pitch += c.pitch * k;
      roll += c.roll * k;
    }
    // On a leaning bike the view stays part way level (leaning left is a roll the other way about the camera's own axis).
    if (this.seat === 'rider' && v.bike) roll -= v.bike.lean * p.bikeCameraLevel;
    // The camera looks down -Z; the bike faces +Z.
    this.tmpEuler.set(pitch, yaw + Math.PI, roll, 'YXZ');
    this.camera.quaternion.copy(this.tmpQuat).multiply(new THREE.Quaternion().setFromEuler(this.tmpEuler));
    if (this.seatMove) this.easeFromLastSeat();
    if (this.zoom.amount > 0 && this.zoom.kind === 'dash' && this.seat === 'rider') this.leanToDash(zoomEase(this.zoom.amount));
  }

  /**
   * Moves you to another seat of the vehicle you're in without getting out (#917): `seat` 'rider' (the wheel) or 'pillion', with
   * `benchSeat` naming which. The view eases across from where it was over `seatMoveTime`, facing forward in the new seat.
   */
  changeSeat(seat: Seat, benchSeat: string | null = null): void {
    if (!this.vehicle) return;
    const model = this.vehicle.model;
    model.updateMatrixWorld(true);
    const inv = model.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.seatMove = { t: 0, from: model.worldToLocal(this.camera.position.clone()), fromQuat: inv.multiply(this.camera.quaternion.clone()) };
    this.seat = seat;
    this.benchSeat = benchSeat;
    this.rideYaw = 0;
    this.ridePitch = REST_PITCH * DEG;
    this.lookBackTurn = this.lookBackYaw = this.lookBackPitch = 0;
  }

  /** Part way across from the seat you left to the one you're in, eased at both ends; done once it's all the way. */
  easeFromLastSeat(): void {
    const m = this.seatMove;
    if (!m || !this.vehicle) return;
    if (m.t >= 1) return void (this.seatMove = null);
    const k = m.t * m.t * (3 - 2 * m.t);
    const model = this.vehicle.model;
    const from = model.localToWorld(m.from.clone());
    const fromQuat = model.getWorldQuaternion(new THREE.Quaternion()).multiply(m.fromQuat);
    this.camera.position.lerpVectors(from, this.camera.position, k);
    this.camera.quaternion.slerpQuaternions(fromQuat, this.camera.quaternion.clone(), k);
  }

  /** Moves the eyes in towards the middle of the dash (and the pod above it) and turns to face it, by `k` of the way. */
  leanToDash(k: number): void {
    const v = this.vehicle;
    if (!v) return;
    const dash: THREE.Object3D | undefined = v.model.userData.dash?.group;
    if (!dash) return;
    const mid = dash.getWorldPosition(new THREE.Vector3());
    const dashQuat = dash.getWorldQuaternion(new THREE.Quaternion());
    if (v.pod) {
      const podAt = v.pod.group.getWorldPosition(new THREE.Vector3());
      // The pod's origin is its foot; its face is about 9 cm up it.
      podAt.add(new THREE.Vector3(0, 0.09, 0).applyQuaternion(v.pod.group.getWorldQuaternion(new THREE.Quaternion())));
      mid.lerp(podAt, 0.5);
    }
    // Stand in front of the dash's face (it looks along -Z, towards the rider), a bit above, and look at its middle.
    const to = new THREE.Vector3(0, 0.05, -1).normalize().applyQuaternion(dashQuat).multiplyScalar(this.params.dashZoomDistance * (v.pod ? 1 : v.scale ?? 1)).add(mid);
    const m = new THREE.Matrix4().lookAt(to, mid, new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    this.camera.position.lerp(to, k);
    this.camera.quaternion.slerp(q, k);
  }

  // Riding -----------------------------------------------------------------

  /** Gets on: at the controls ('rider') or on the back ('pillion'). */
  mount(vehicle: V, seat: Seat = 'rider', benchSeat: string | null = null): void {
    this.mode = 'riding';
    this.seat = seat;
    this.benchSeat = benchSeat;
    this.stumbleLeft = 0;
    this.landing = false;
    this.camDip = this.camDipVel = this.camRoll = this.camRollVel = 0;
    if (this.ignoreCollider) {
      this.ignoreCollider = null;
      this.collider.setSolverGroups(ALL_GROUPS);
    }
    this.vehicle = vehicle;
    this.rideYaw = 0;
    this.ridePitch = REST_PITCH * DEG;
    this.lookBackTurn = this.lookBackYaw = this.lookBackPitch = 0;
    this.seatMove = null;
    this.collider.setEnabled(false);
    this.velocity.set(0, 0, 0);
  }

  /** Puts you at `feet` (a world position) on foot, as if you'd stepped there, keeping which way you're looking. */
  moveTo(feet: { x: number, y: number, z: number }): void {
    const centre = { x: feet.x, y: feet.y + FEET_TO_CENTRE, z: feet.z };
    this.velocity.set(0, 0, 0);
    this.body.setTranslation(centre, true);
    this.body.setNextKinematicTranslation(centre);
    this.currPos.set(feet.x, feet.y, feet.z);
    this.prevPos.copy(this.currPos);
    this.verticalSpeed = 0;
  }

  /** Steps off at `feet` (a world position) facing `yaw`. */
  dismount(feet: { x: number, y: number, z: number }, yaw: number): void {
    this.velocity.set(0, 0, 0);
    this.mode = 'foot';
    this.vehicle = null;
    this.benchSeat = null;
    this.seatMove = null;
    this.lookBackTurn = 0;
    const centre = { x: feet.x, y: feet.y + FEET_TO_CENTRE, z: feet.z };
    this.body.setTranslation(centre, true);
    this.body.setNextKinematicTranslation(centre);
    this.collider.setEnabled(true);
    this.currPos.set(feet.x, feet.y, feet.z);
    this.prevPos.copy(this.currPos);
    this.yaw = yaw;
    this.pitch = 0;
    this.verticalSpeed = 0;
    this.grounded = false;
  }

  /**
   * Jumps off a moving quad and lands at speed.
   * @param {THREE.Vector3} feet  Where to start, beside the quad (a little off the ground is fine).
   * @param {object} leap
   * @param {number} leap.yaw, leap.pitch   Which way to look (keep looking where you were).
   * @param {{x,y,z}} leap.carry   The quad's velocity; you keep some of it.
   * @param {THREE.Vector3} leap.push  Horizontal unit vector, the way you jump.
   * @param {number} leap.speed  The quad's speed, for how hard the landing is.
   * @param {object} [leap.collider]  The quad's collider, ignored until you're clear of it.
   */
  leapOff(feet: { x: number, y: number, z: number }, { yaw, pitch, carry, push, speed, collider }: Leap): void {
    const p = this.params;
    this.dismount(feet, yaw);
    this.pitch = THREE.MathUtils.clamp(pitch, -60 * DEG, 60 * DEG);
    this.velocity.set(carry.x * p.leapCarry + push.x * p.leapSideSpeed, 0, carry.z * p.leapCarry + push.z * p.leapSideSpeed);
    this.verticalSpeed = p.leapHop;
    const k = THREE.MathUtils.clamp((speed - p.dismountSpeed) / Math.max(0.1, p.stumbleFullSpeed - p.dismountSpeed), 0, 1);
    this.stumble = k;
    this.stumbleLeft = p.stumbleTime * (0.4 + 0.6 * k);
    this.landing = true;
    if (collider) {
      this.ignoreCollider = collider;
      this.ignoreLeft = this.stumbleLeft + 0.6;
      this.collider.setSolverGroups(NO_CONTACT_FORCES);
    }
    // Lean into the jump: roll towards the side you're jumping to.
    const right = Math.cos(yaw) * push.x - Math.sin(yaw) * push.z;
    this.camRollVel = -right * p.stumbleRoll * DEG * CAM_SPRING * CAM_KICK * (0.3 + 0.7 * k);
  }

  /** Touching down after jumping off: the knees give and the view lurches. */
  land(): void {
    const p = this.params;
    this.landing = false;
    const k = this.stumble;
    this.camDipVel -= p.stumbleDip * CAM_SPRING * CAM_KICK * (0.25 + 0.75 * k);
    this.camRollVel += (this.camRoll >= 0 ? 1 : -1) * p.stumbleRoll * DEG * CAM_SPRING * CAM_KICK * 0.4 * k;
  }

  /** Stops ignoring the quad you jumped off once you're well clear of it. */
  updateIgnore(dt: number): void {
    if (!this.ignoreCollider) return;
    this.ignoreLeft -= dt;
    if (this.ignoreLeft > 0) return;
    const q = this.ignoreCollider.translation();
    const t = this.body.translation();
    if (Math.hypot(q.x - t.x, q.z - t.z) < 1.8) return; // still alongside it
    this.ignoreCollider = null;
    this.collider.setSolverGroups(ALL_GROUPS);
  }

  updateCameraSprings(dt: number): void {
    const w = CAM_SPRING;
    const c = 2 * CAM_DAMPING * w;
    this.camDipVel += (-w * w * this.camDip - c * this.camDipVel) * dt;
    this.camDip += this.camDipVel * dt;
    this.camRollVel += (-w * w * this.camRoll - c * this.camRollVel) * dt;
    this.camRoll += this.camRollVel * dt;
  }

  /** Ray from the eye through the centre of the screen. */
  getViewRay(target: THREE.Ray = new THREE.Ray()): THREE.Ray {
    this.camera.getWorldPosition(target.origin);
    this.camera.getWorldDirection(target.direction);
    return target;
  }
}

export const PLAYER_CAPSULE = { halfHeight: CAPSULE_HALF_HEIGHT, radius: CAPSULE_RADIUS, feetToCentre: FEET_TO_CENTRE };
