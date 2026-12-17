// Looking over her shoulder in reverse (#194, was TODO 303). While she backs up, her body turns from the hips and her head goes round to
// look behind, over the shoulder on the side the back is going (bars turned left, the back goes left; straight back, her right, as most
// drivers do); when she stops reversing she comes forward again. Pure: companionDriving.js twists her spine by `twist()` before her hands
// go back to the grips, and the driving state's `look` aims her head at `behind()`, so attention turns it the rest of the way. Its
// numbers are the companion's `reverse*` params (companionParams.js), so they sit in the Tune tab with the rest of her riding.

import type { CompanionParams } from './companionParams.ts';

const UP = Object.freeze({ x: 0, y: 1, z: 0 }); // her root's up axis (the rig copies it into a vector)

type LookParams = Pick<CompanionParams, 'reverseFromSpeed' | 'reverseSideSteer' | 'reverseTurnIn' | 'reverseTurnOut' | 'reverseTwist'>;

/** Backing up: the reverse asked for, or the quad going backwards on its own. `forward` is its speed along its nose, m/s. */
export const backingUp = (reverse: unknown, forward: number, p: Pick<LookParams, 'reverseFromSpeed'>): boolean => !!reverse || forward < -p.reverseFromSpeed;

export class ShoulderLook {
  declare p: LookParams;
  declare k: number;
  declare side: number;

  constructor(params: LookParams) {
    this.p = params;
    this.k = 0; // 0 facing forward, 1 right round
    this.side = -1; // the shoulder: 1 her left, -1 her right
  }

  /**
   * @param ctx  whether she is backing up, and the bars (-1..1, positive left)
   */
  update(dt: number, { reversing, steer = 0 }: { reversing: boolean, steer?: number }): this {
    const p = this.p;
    // The shoulder is picked as she starts to turn and kept until she's forward again, so she doesn't swap mid-look.
    if (reversing && this.k < 0.05) this.side = steer > p.reverseSideSteer ? 1 : -1;
    const to = reversing ? 1 : 0;
    const rate = reversing ? p.reverseTurnIn : p.reverseTurnOut;
    this.k = to > this.k ? Math.min(to, this.k + rate * dt) : Math.max(to, this.k - rate * dt);
    return this;
  }

  /** Looking round enough that her eyes are behind rather than ahead. */
  get looking(): boolean {
    return this.k > 0.3;
  }

  /** Radians to turn her body about her own up axis now (positive to her left), eased. */
  twist(): number {
    const t = this.k;
    return this.side * this.p.reverseTwist * t * t * (3 - 2 * t);
  }

  /** Where she looks, behind the quad and out to her shoulder's side: `x`, `z` the quad's position and `yaw` its heading. */
  behind(x: number, z: number, yaw: number, metres = 8): { x: number, z: number } {
    const a = yaw + Math.PI - this.side * 0.35; // a little to the side she's looking over, not through her own back
    return { x: x + Math.sin(a) * metres, z: z + Math.cos(a) * metres };
  }

  /** Where her eyes go: behind and out to her side, at about her eye height, and steady so a long drive's habit doesn't pull her off it. */
  focus(q: { position: { x: number, y: number, z: number }, yaw: number }): { x: number, y: number, z: number, weight: number, steady: boolean } {
    const at = this.behind(q.position.x, q.position.z, q.yaw, 12);
    return { x: at.x, y: q.position.y + 1.2, z: at.z, weight: 3, steady: true };
  }
}

/** Runs a girl's shoulder look on for the frame from what her driving is doing: the reverse asked for, the bars, the speed. */
export function updateShoulderLook(c: {
  shoulderLook?: ShoulderLook, params: LookParams, drive?: { controls?: { reverse?: unknown, steer?: number } | null } | null,
  fsm: { is(name: string): boolean }, quad?: { forwardSpeed?: number } | null,
}, dt: number): ShoulderLook {
  const look = (c.shoulderLook ??= new ShoulderLook(c.params));
  const ctl = c.drive?.controls;
  const reversing = c.fsm.is('driving') && backingUp(ctl?.reverse, c.quad?.forwardSpeed ?? 0, c.params);
  return look.update(dt, { reversing, steer: ctl?.steer ?? 0 });
}

/** Turns her body from the hips by `angle` (radians, positive to her left), shared down her spine. `rig` is her CharacterRig. */
export function twistSpine(rig: { bones: Record<string, unknown>, rotateAboutRootAxis(bone: unknown, axis: { x: number, y: number, z: number }, angle: number): void },
  angle: number): void {
  if (Math.abs(angle) < 1e-5) return;
  const b = rig.bones;
  rig.rotateAboutRootAxis(b.Spine, UP, angle * 0.4);
  rig.rotateAboutRootAxis(b.Spine1, UP, angle * 0.35);
  rig.rotateAboutRootAxis(b.Spine2, UP, angle * 0.25);
}

/** What the panel and the console show. */
export function describeShoulderLook(s: { k: number, side: number } | null | undefined, driving: unknown): string {
  if (!driving || !s) return 'not driving';
  if (s.k < 0.02) return 'looking ahead';
  const side = s.side > 0 ? 'left' : 'right';
  return `${s.k >= 0.98 ? 'looking back' : 'turning'} over her ${side} shoulder (${Math.round(s.k * 100)}%)`;
}
