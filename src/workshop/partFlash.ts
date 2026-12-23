// The flash (#2117): each part a job by hand is on, or each part the open toolbox offers, drawn in turn where its unseen target is, bright
// where the report (partReach.ts) says a look reaches it and red where it doesn't, its name in the status line. `byhand flash` starts it and
// `byhand flash off` stops it (handJobHost.ts). Its ball and both looks are made at load by the host and handed in, so it builds nothing.

import * as THREE from 'three';

/** A part to flash: its name, the target it is drawn over, whether a look reaches it and, where not, what the look lands on. */
export interface FlashPart {
  name: string;
  target: THREE.Object3D;
  reached: boolean;
  landsOn: string | null;
}

export class PartFlash {
  declare ball: THREE.Mesh;
  declare bright: THREE.Material;
  declare red: THREE.Material;
  declare parts: FlashPart[];
  declare index: number;
  declare left: number;

  /** `ball`, `bright` and `red`: the ball drawn and its two looks, made at load (#1806). */
  constructor(ball: THREE.Mesh, bright: THREE.Material, red: THREE.Material) {
    this.ball = ball;
    this.ball.renderOrder = 999; // over the x-rayed parts (handJobHost.ts glow) as well as the bodywork
    this.ball.name = 'partFlash';
    this.bright = bright;
    this.red = red;
    this.parts = [];
    this.index = 0;
    this.left = 0;
  }

  get on(): boolean {
    return this.parts.length > 0;
  }

  /** The part drawn now, or null with the flash off. */
  get now(): FlashPart | null {
    return this.parts[this.index] ?? null;
  }

  /** Starts on `parts`, the first drawn at once under `root` (the scene), each for `seconds`. False with nothing to flash. */
  start(parts: FlashPart[], root: THREE.Object3D, seconds: number): boolean {
    this.stop();
    if (!parts.length) return false;
    this.parts = parts;
    this.index = 0;
    this.left = seconds;
    root.add(this.ball);
    this.place();
    return this.on;
  }

  stop(): void {
    this.parts = [];
    this.index = 0;
    this.ball.removeFromParent();
  }

  /** Each frame: on to the next part once this one has had `seconds`, round again after the last, and the ball kept on its target. */
  tick(dt: number, seconds: number): void {
    if (!this.on) return;
    this.left -= dt;
    if (this.left <= 0) {
      this.index = (this.index + 1) % this.parts.length;
      this.left = seconds;
    }
    this.place();
  }

  /** The ball over the part now, in the target's own shape (a ball, or a whole part's own, #2120); stopped if its target has gone (the job over). */
  place(): void {
    const p = this.now;
    if (!p) return;
    if (!p.target.parent) return this.stop();
    p.target.updateWorldMatrix(true, false);
    p.target.matrixWorld.decompose(this.ball.position, this.ball.quaternion, this.ball.scale); // under the scene, whose frame is the world's
    if (p.target instanceof THREE.Mesh && p.target.geometry instanceof THREE.BufferGeometry) this.ball.geometry = p.target.geometry;
    this.ball.material = p.reached ? this.bright : this.red;
  }

  /** The status line's: which part, of how many, and whether a look reaches it. Null with the flash off. */
  line(): string | null {
    const p = this.now;
    if (!p) return null;
    return `Flash ${this.index + 1} of ${this.parts.length}: the ${p.name}, ${p.reached ? 'a look reaches it' : `a look lands on ${p.landsOn ?? 'nothing'}`}`;
  }
}
