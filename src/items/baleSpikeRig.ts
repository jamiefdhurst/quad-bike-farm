// The bale spike on the tractor, in the running game: it joins the pure yard and arms (baleSpike.ts) to the tractor's model, the silage
// bales' meshes and their Rapier colliders. A bale on the spike has no collider (it hangs clear of the tractor); one that is down has.

import * as THREE from 'three';
import { BaleYard, SpikeLift, type Bale, type GroundAt, type SpikeParams } from './baleSpike.ts';
import { poseBaleSpike, SPIKE_PLATE_Z, TRACTOR_GROUND_OFFSET } from '../vehicle/tractorModel.ts';

const MOVED = 0.01; // metres a bale must have moved for its collider to be made again

/** A standing bale from props.js: its mesh, its collider and where it stands. */
export interface Silage {
  id: string;
  mesh: THREE.Object3D;
  collider: unknown;
  x: number;
  y: number;
  z: number;
  yaw?: number;
}

/** A bale's mesh and collider, and where the collider was made. */
interface BaleParts {
  mesh: THREE.Object3D;
  collider: unknown;
  at: { x: number, y: number, z: number };
}

/** A tractor's Quad, as the spike reads it. */
export interface SpikeTractor {
  model: THREE.Object3D;
  localToWorld(x: number, y: number, z: number): { x: number, y: number, z: number };
}

/** A cylinder collider's description, as the rig builds one. */
interface CylinderDesc {
  setTranslation(x: number, y: number, z: number): CylinderDesc;
  setFriction(f: number): CylinderDesc;
}

/** The physics world and Rapier, as the rig makes and drops a bale's collider. */
export interface SpikePhysics {
  createCollider(desc: CylinderDesc): unknown;
  removeCollider(collider: unknown, wake: boolean): void;
}
export interface SpikeRapier {
  ColliderDesc: { cylinder(halfHeight: number, radius: number): CylinderDesc };
}

/** What happened to a bale this frame. */
export interface SpikeEvent {
  type: 'speared' | 'left';
  bale: Bale;
}

export class BaleSpikeRig<Q extends SpikeTractor = SpikeTractor> {
  declare physics: SpikePhysics;
  declare RAPIER: SpikeRapier;
  declare groundAt: GroundAt;
  declare tractor: Q | null;
  declare params: SpikeParams;
  declare lift: SpikeLift;
  declare lifts: Map<Q, SpikeLift>;
  declare yard: BaleYard;
  declare parts: Map<string, BaleParts>;
  declare homes: { id: string, x: number, y: number, z: number }[];
  declare plate: THREE.Vector3;
  declare back: { x: number, z: number };
  declare yaw: number;
  declare shown: boolean;

  /**
   * `silage` is the standing bales from props.js: { id, mesh, collider, x, y, z, yaw }.
   * `tractor` is the tractor's Quad, or null (the bales can still be put where they were left).
   */
  constructor({ physics, RAPIER, silage, groundAt, tractor = null, params }: {
    physics: SpikePhysics, RAPIER: SpikeRapier, silage: Silage[], groundAt: GroundAt, tractor?: Q | null, params: SpikeParams,
  }) {
    this.physics = physics;
    this.RAPIER = RAPIER;
    this.groundAt = groundAt;
    this.tractor = tractor;
    this.params = params;
    this.lift = new SpikeLift(params);
    this.lifts = new Map(); // each other tractor's arms, by its Quad, while the rig is on another (useTractor)
    this.yard = new BaleYard(silage.map(({ id, x, y, z, yaw }) => ({ id, x, y, z, yaw })), params);
    this.parts = new Map(silage.map((s) => [s.id, { mesh: s.mesh, collider: s.collider, at: { x: s.x, y: s.y, z: s.z } }]));
    this.homes = silage.map(({ id, x, y, z }) => ({ id, x, y, z }));
    this.plate = new THREE.Vector3();
    this.back = { x: 0, z: -1 };
    this.yaw = 0;
    this.shown = true;
    poseBaleSpike(tractor?.model ?? new THREE.Object3D(), this.lift.plateY, true, this.lift.lift);
  }

  /**
   * Puts the rig on another tractor's spike (#1341): the yard's bales stay where they are and each tractor keeps its own arms' height.
   * Not while a bale is on the spike, which stays with the tractor carrying it. Returns whether it moved.
   */
  useTractor(quad: Q | null): boolean {
    if (!quad || quad === this.tractor || this.held) return false;
    if (this.tractor) this.lifts.set(this.tractor, this.lift);
    this.tractor = quad;
    this.lift = this.lifts.get(quad) ?? new SpikeLift(this.params);
    this.lifts.delete(quad);
    return true;
  }

  /** Poses another tractor's spike, at its own arms' height, shown or hidden (a trailer on its drawbar, or the splitter on its arms). */
  poseOther(quad: Q, shown: boolean): void {
    const lift = this.lifts.get(quad) ?? new SpikeLift(this.params);
    poseBaleSpike(quad.model, lift.plateY, shown, lift.lift);
  }

  get held(): Bale | null {
    return this.yard.held;
  }

  /** Puts the bales where the farm left them. */
  restore(saved: unknown): void {
    this.yard.restore(saved, this.groundAt);
    this.sync();
  }

  /** A bale's mesh and collider: every bale in the yard has them, as both are made from the same list. */
  partsOf(id: string): BaleParts {
    const part = this.parts.get(id);
    if (!part) throw new TypeError(`no mesh for the bale ${id}`);
    return part;
  }

  /** Brings every mesh and collider into line with the yard. */
  sync(): void {
    for (const b of this.yard.bales) {
      const part = this.partsOf(b.id);
      part.mesh.position.set(b.x, b.y, b.z);
      part.mesh.rotation.set(0, b.yaw, 0);
      if (b.held) {
        this.dropCollider(part);
      } else if (!part.collider || Math.abs(part.at.x - b.x) + Math.abs(part.at.y - b.y) + Math.abs(part.at.z - b.z) > MOVED) {
        this.dropCollider(part);
        part.collider = this.physics.createCollider(
          this.RAPIER.ColliderDesc.cylinder(0.6, 0.75).setTranslation(b.x, b.y, b.z).setFriction(0.8),
        );
        part.at = { x: b.x, y: b.y, z: b.z };
      }
    }
  }

  dropCollider(part: BaleParts): void {
    if (!part.collider) return;
    this.physics.removeCollider(part.collider, true);
    part.collider = null;
  }

  /** Where the plate is and which way the spike points, from the tractor as it stands now. */
  locate(): void {
    const q = this.tractor;
    if (!q) throw new TypeError('the bale spike is on no tractor');
    q.model.updateWorldMatrix(true, true);
    const y = this.lift.plateY + TRACTOR_GROUND_OFFSET;
    const p = q.localToWorld(0, y, SPIKE_PLATE_Z);
    const b = q.localToWorld(0, y, SPIKE_PLATE_Z - 1);
    this.plate.copy(p);
    const len = Math.hypot(b.x - p.x, b.z - p.z) || 1;
    this.back = { x: (b.x - p.x) / len, z: (b.z - p.z) / len };
    this.yaw = Math.atan2(this.back.x, this.back.z);
  }

  /**
   * One frame. `raise` and `lower` are the keys (only while you are driving it), `powered` the engine running, `shown` whether the spike is
   * fitted (no trailer on the drawbar). Returns the events: { type: 'speared' | 'left', bale }.
   */
  update(dt: number, { raise = false, lower = false, powered = true, shown = true }: { raise?: boolean, lower?: boolean, powered?: boolean, shown?: boolean } = {}): SpikeEvent[] {
    const events: SpikeEvent[] = [];
    if (!this.tractor) return events;
    this.shown = shown;
    if (shown) this.lift.update(dt, { raise, lower, powered });
    poseBaleSpike(this.tractor.model, this.lift.plateY, shown, this.lift.lift);
    if (!shown) return events;
    this.locate();
    const held = this.yard.held;
    if (held) {
      if (this.yard.carry(held, dt, this.plate, this.back, this.yaw, this.groundAt) === 'left') {
        this.yard.settle(this.groundAt);
        events.push({ type: 'left', bale: held });
        this.sync();
      } else {
        const part = this.partsOf(held.id);
        part.mesh.position.set(held.x, held.y, held.z);
        part.mesh.rotation.set(0, held.yaw, 0);
      }
      return events;
    }
    const tip = { x: this.plate.x + this.back.x * this.params.length, y: this.plate.y, z: this.plate.z + this.back.z * this.params.length };
    const hit = this.yard.spearable(tip);
    if (hit && this.yard.spear(hit)) {
      events.push({ type: 'speared', bale: hit });
      this.sync();
    }
    return events;
  }

  /** Puts every bale back where it started. */
  reset(): void {
    this.putDown();
    for (const h of this.homes) {
      const b = this.yard.get(h.id);
      if (!b) throw new TypeError(`no bale ${h.id} in the yard`); // both lists are made from the same bales
      Object.assign(b, { x: h.x, y: h.y, z: h.z, yaw: 0 });
    }
    this.yard.settle(this.groundAt);
    this.sync();
  }

  /** Lets go of whatever is on the spike, where it hangs (the debug panel). */
  putDown(): boolean {
    const held = this.yard.held;
    if (!held) return false;
    this.yard.release(held, this.groundAt);
    this.sync();
    return true;
  }
}
