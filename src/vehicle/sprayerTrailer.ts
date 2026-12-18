import * as THREE from 'three';
import type * as R from '@dimforge/rapier3d';
import { TrailerMotion } from './trailer.ts';
import { TrailerCoat } from '../effects/trailerCoat.ts';
import { TRACTOR_GROUND_OFFSET } from './tractorModel.ts';
import { GROUND_OFFSET } from './quad.ts';
import { TrailerObstacle } from './trailerObstacle.ts';
import type { Footprint } from './trailerObstacle.ts';
import { canTow, DEFAULT_TIP_TRAILER_PARAMS, TIP_TRAILER_PARAM_RANGES } from './tipTrailer.ts';
import type { SmallTrailerWorld, TrailerPuller } from './tipTrailer.ts';
import { buildSprayerModel, poseSprayer, SPRAYER_SPEC, SPRAYER_FOOTPRINT } from './sprayerModel.ts';

export const DEFAULT_SPRAYER_PARAMS = {
  ...DEFAULT_TIP_TRAILER_PARAMS,
  drawLength: SPRAYER_SPEC.drawLength,
  springRate: 150, // a tank of water bounces less than an empty tub
  towWeight: 2.5, // a full tank drags like this many things in it (npc/towLoad)
};

export const SPRAYER_PARAM_RANGES = { ...TIP_TRAILER_PARAM_RANGES, towWeight: [0, 8, 0.5] };

/** How the carrier is posed: the sprayer's boom (0 folded to 1 out) and tank (0 empty to 1 full), and the harrows' mat (`down`, 0 to 1). */
export interface TowedPose { boom: number; tank: number; down: number }

/** What makes a single-axle towed thing what it is: its model and measurements, how it is posed, and where its proxy sits. */
export interface TowedKit {
  build(): THREE.Group;
  spec: { drawLength: number; ringHeight: number; wheelRadius: number; floorY: number };
  footprint: Footprint;
  pose(model: THREE.Object3D, pose: TowedPose): void;
  hitchProxyY: number;
}

/** What makes this single-axle towed thing a sprayer: its model and measurements, how it is posed, and the name its model is looked for by. */
export const SPRAYER_KIT: TowedKit = { build: buildSprayerModel, spec: SPRAYER_SPEC, footprint: SPRAYER_FOOTPRINT, pose: poseSprayer, hitchProxyY: SPRAYER_SPEC.floorY + 0.4 };

type SprayerParams = typeof DEFAULT_SPRAYER_PARAMS;

/** The model's named part, which it always has: a missing one is a broken model. */
function need(parent: THREE.Object3D, name: string): THREE.Object3D {
  const o = parent.getObjectByName(name);
  if (!o) throw new TypeError(`the towed carrier has no ${name}`);
  return o;
}

/**
 * The sprayer trailer: its model (a tank and a folding boom), its motion (vehicle/trailer.ts) and a hitch like the tipping trailer's. Not a
 * physics body: it follows the hitch. The spraying rules are in world/spraying.ts; this only moves, poses and hitches. The chain harrows
 * (vehicle/harrowTrailer.ts) are the same carrier with another `kit`.
 */
/** Typed by what pulls it, so the game reads its puller as its own quad. */
export class SprayerTrailer<Q extends TrailerPuller = TrailerPuller> {
  declare scene: THREE.Object3D;
  declare world: SmallTrailerWorld;
  declare p: SprayerParams;
  declare kit: TowedKit;
  declare model: THREE.Group;
  declare body: THREE.Object3D;
  declare motion: TrailerMotion;
  declare hitched: boolean;
  declare puller: Q | null;
  declare signedSpeed: number;
  declare wheels: THREE.Object3D[];
  declare coat: TrailerCoat;
  declare coatAt: THREE.Vector3;
  declare proxy: THREE.Mesh;
  declare pose: TowedPose;
  declare obstacle?: TrailerObstacle;

  constructor({ scene, world, params = { ...DEFAULT_SPRAYER_PARAMS }, kit = SPRAYER_KIT }: {
    scene: THREE.Object3D;
    world: SmallTrailerWorld;
    params?: SprayerParams;
    kit?: TowedKit;
  }) {
    this.scene = scene;
    this.world = world;
    this.p = params;
    this.kit = kit;
    this.model = kit.build();
    scene.add(this.model);
    this.body = need(this.model, 'body');
    this.motion = new TrailerMotion(params);
    this.hitched = false;
    this.puller = null;
    this.signedSpeed = 0;
    this.wheels = ['wheelLeft', 'wheelRight'].map((n) => need(need(this.model, n), 'spin'));
    this.coat = new TrailerCoat(this.model, ['wheelLeft', 'wheelRight'].map((n) => need(this.model, n)), 0.35);
    this.coatAt = new THREE.Vector3();
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 1.4), new THREE.MeshBasicMaterial({ visible: false })); // to look at the tank
    this.proxy.position.set(0, this.kit.hitchProxyY, 0.05);
    this.model.add(this.proxy);
    this.pose = { boom: 0, tank: 1, down: 0 }; // `down` is the harrows' (update sets all three before the kit poses it)
  }

  ground = (x: number, z: number): number => this.world.groundHeightAt(x, z); // the drawn ground its wheels roll on, off the 1 m grid (#1782)

  addObstacle(physics: R.World, RAPIER: typeof R): void {
    this.obstacle = new TrailerObstacle({ physics, RAPIER, footprint: this.kit.footprint });
    this.obstacle.sync(this.motion);
  }

  place(x: number, z: number, yaw: number): void {
    this.motion.place(x, z, yaw, this.ground);
    this.apply();
  }

  pinOf(quad: TrailerPuller): { x: number; z: number; y: number } {
    const p = this.p;
    if (quad.towHitch) {
      const w = quad.towHitch.getWorldPosition(new THREE.Vector3());
      return { x: w.x, z: w.z, y: w.y - this.kit.spec.ringHeight };
    }
    const w = quad.tractor
      ? quad.localToWorld(0, TRACTOR_GROUND_OFFSET + 0.52, -p.tractorBack)
      : quad.localToWorld(0, GROUND_OFFSET + p.quadHitchHeight, -p.quadBack);
    return { x: w.x, z: w.z, y: w.y - this.kit.spec.ringHeight };
  }

  gap(quad: TrailerPuller): number {
    const pin = this.pinOf(quad);
    const ring = this.motion.ring();
    return Math.hypot(pin.x - ring.x, pin.z - ring.z);
  }

  canHitch(quad: TrailerPuller): boolean {
    return !this.hitched && canTow(quad) && this.gap(quad) <= this.p.hitchRange;
  }

  hitch(quad: Q): void {
    this.hitched = true;
    this.puller = quad;
  }

  unhitch(): void {
    if (this.puller) this.puller.towJam = false;
    this.hitched = false;
    this.puller = null;
    this.motion.speed = 0;
    this.motion.omega = 0;
  }

  /** The puller while it is hitched, which it always has then. */
  hooked(): Q {
    if (!this.puller) throw new TypeError('the towed carrier is hitched to nothing');
    return this.puller;
  }

  /** Follows the hitch, turns its wheels and poses the boom and the sight tube. `boom` 0..1 and `tank` 0..1 come from the spraying rules. */
  update(dt: number, { boom = 0, tank = 1, down = 0 }: { boom?: number; tank?: number; down?: number } = {}): void {
    const m = this.motion;
    const before = { x: m.x, z: m.z };
    let pin;
    if (this.hitched) pin = this.pinOf(this.hooked());
    else {
      const ring = m.ring();
      pin = { x: ring.x, z: ring.z, y: this.ground(ring.x, ring.z) };
    }
    m.update(dt, pin, this.ground, this.hitched ? this.hooked().yaw : undefined);
    if (this.puller) this.puller.towJam = this.hitched && m.jammed;
    this.signedSpeed = dt > 0 ? ((m.x - before.x) * Math.sin(m.yaw) + (m.z - before.z) * Math.cos(m.yaw)) / dt : 0;
    for (const w of this.wheels) w.rotation.x += (this.signedSpeed * dt) / this.kit.spec.wheelRadius;
    this.coat.update(dt, this.signedSpeed, this.world, this.coatAt);
    this.pose.boom = boom;
    this.pose.tank = tank;
    this.pose.down = down; // the harrows' tines
    this.kit.pose(this.model, this.pose);
    this.apply();
  }

  apply(): void {
    const m = this.motion;
    this.model.position.set(m.x, m.y, m.z);
    this.model.rotation.set(-m.pitch, m.yaw, m.roll, 'YXZ');
    this.body.position.y = m.heave;
    this.model.updateMatrixWorld(true);
    this.obstacle?.sync(m);
  }
}
