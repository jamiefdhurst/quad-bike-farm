import type * as THREE from 'three';
import { PuffPool, DUST_SHAPE } from './puffKit.ts';

// The dust a quad throws up on dry stubble (world/dust.js says how much): soft tan puffs lifted off the ground behind it that
// swell and thin away, so a quad ridden fast leaves a cloud hanging along its track. One pool of the puff kit's a quad (puffKit.ts, #1896).

/** The puffs' tuning (world/dust.js): how many a second at full dust, how long they last, how big and how thick. */
export interface DustParams { puffRate: number; puffLife: number; puffSize: number; puffAlpha: number }

export class DustCloud extends PuffPool {
  declare dust: DustParams;
  declare budget: number;

  constructor(scene: THREE.Object3D, heightAt: (x: number, z: number) => number, params: DustParams, random: () => number) {
    // `random` the day's, one of the vehicle's own (vehicle/quadUnit.ts unitEffects); the pool's own params follow the dust's each frame
    super(scene, heightAt, { opacity: 1, lifeMin: 0, lifeMax: 0, startSize: 0, endSize: 0, drag: 1.2, buoyancy: 0, windX: 0, windZ: 0, dripSize: 0 }, random, DUST_SHAPE);
    this.dust = params;
    this.budget = 0;
  }

  /**
   * `level` 0..1 how much dust the quad is throwing up; `at` where it lifts, the ground behind the quad's wheels; `vel` the quad's velocity,
   * a little of which the dust takes with it. The cloud drifts downwind with the day's wind (`wind`, world/wind.ts).
   */
  update(dt: number, level: number, at: { x: number, z: number }, vel: { x: number, z: number }): void {
    const d = this.dust;
    const p = this.params;
    p.opacity = d.puffAlpha;
    p.startSize = d.puffSize;
    p.endSize = d.puffSize * 3.2; // it grows as it spreads
    this.budget = Math.min(this.budget + d.puffRate * level * dt, 6);
    while (this.budget >= 1) {
      this.budget -= 1;
      const x = at.x + (this.random() - 0.5) * 1.1;
      const y = this.groundAt(at.x, at.z) + 0.15;
      const z = at.z + (this.random() - 0.5) * 1.1;
      const vx = vel.x * 0.25 + (this.random() - 0.5) * 0.8;
      const vy = 0.5 + this.random() * 0.6;
      const vz = vel.z * 0.25 + (this.random() - 0.5) * 0.8;
      this.emit(x, y, z, vx, vy, vz, 0, d.puffLife * (0.7 + this.random() * 0.6), 1, 1);
    }
    this.simulate(dt);
  }
}
