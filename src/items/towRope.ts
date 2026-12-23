import * as THREE from 'three';
import { holdInView } from './heldView.ts';
import type { TowedQuad } from './towShapes.ts';
import { forgedHook } from '../vehicle/detail/linkChain.ts';
import { workshopMaterial } from '../world/kits/workshop.ts';

// The tow rope on the utility quads' racks. Take it off one (X, looking at it), walk the hook to a dead quad and hook it on (E), then
// pull it along. Unlike the tractor's chain it stretches a little and goes slack, so snatching off hard jerks the dead quad and a quad
// that isn't braked runs up into your back. A girl can sit on the dead quad and steer and brake it (npc/towSteer.ts). E on the hooked
// quad unhooks it.

export const DEFAULT_TOW_ROPE_PARAMS = {
  reach: 3.5, // metres you can carry the hook from the hitch
  minLength: 2.5, // the shortest it's left when hooked (it's hooked with a little slack, but never shorter than this)
  maxLength: 5, // and the longest
  extra: 0.3, // metres of slack added to however far apart the two hitches are when you hook it on
  stiffness: 5000, // newtons per metre of stretch once it's tight
  damping: 900, // newton seconds per metre: the extra pull when it stretches quickly, which is what a snatch is
  maxPull: 5000, // newtons at most
  reaction: 1, // fraction of the pull that drags back on the towing quad
  snatchRate: 1.8, // m/s of stretching the moment it goes tight that counts as a snatch (the girl on the dead quad shouts)
  hitchHeight: 0.48, // metres above the quad's origin
  hitchBack: 1.25, // metres behind it
};

/** A rope's tunings. */
export type TowRopeParams = typeof DEFAULT_TOW_ROPE_PARAMS;

export const TOW_ROPE_PARAM_RANGES = {
  reach: [1.5, 8, 0.5],
  minLength: [1, 5, 0.1],
  maxLength: [2, 10, 0.5],
  extra: [0, 2, 0.1],
  stiffness: [500, 40000, 500],
  damping: [0, 5000, 50],
  maxPull: [500, 20000, 250],
  reaction: [0, 1, 0.05],
  snatchRate: [0.5, 6, 0.1],
  hitchHeight: [0.2, 0.8, 0.02],
  hitchBack: [0.8, 2, 0.05],
};

const SAG_POINTS = 12;
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** How long the rope is left once hooked on, from how far apart the hitches are. */
export function ropeLengthFor(distance: number, p: Pick<TowRopeParams, 'extra' | 'minLength' | 'maxLength'> = DEFAULT_TOW_ROPE_PARAMS): number {
  return clamp(distance + p.extra, p.minLength, p.maxLength);
}

/** Newtons along the rope: nothing while it's slack; stiffness times the stretch, plus damping while it is stretching, never over maxPull. */
export function ropeForce(stretch: number, rate: number, p: Pick<TowRopeParams, 'stiffness' | 'damping' | 'maxPull'> = DEFAULT_TOW_ROPE_PARAMS): number {
  if (stretch <= 0) return 0;
  return clamp(stretch * p.stiffness + Math.max(0, rate) * p.damping, 0, p.maxPull);
}

/** The rope has just gone tight at speed: a jerk, not a gentle take-up. */
export function isSnatch(stretch: number, rate: number, p: Pick<TowRopeParams, 'snatchRate'> = DEFAULT_TOW_ROPE_PARAMS): boolean {
  return stretch > 0 && rate >= p.snatchRate;
}

export class TowRope {
  declare params: TowRopeParams;
  declare state: 'stowed' | 'carried' | 'hooked';
  declare puller: TowedQuad | null;
  declare target: TowedQuad | null;
  declare length: number;
  declare tight: boolean;
  declare rate: number;
  declare force: number;
  declare events: string[];
  declare lastDist: number;
  declare handHook: THREE.Group;
  declare points: Float32Array;
  declare line: THREE.Line;
  declare from: THREE.Vector3;
  declare to: THREE.Vector3;

  constructor({ scene, params = { ...DEFAULT_TOW_ROPE_PARAMS } }: { scene: THREE.Object3D, params?: TowRopeParams }) {
    this.params = params;
    this.state = 'stowed'; // 'stowed' on the racks, 'carried' in your hand or 'hooked' on a dead quad
    this.puller = null; // the quad it was taken from, whose hitch it runs from
    this.target = null;
    this.length = 0;
    this.tight = false;
    this.rate = 0; // m/s the rope is lengthening (negative: the two closing)
    this.force = 0; // newtons along it this step
    this.events = []; // 'snatch', for the game to have the girl on the dead quad say something
    this.lastDist = 0;

    // The chain's forged hook with its safety latch (#1358), painted yellow and worn to steel at its saddle and tip; the rope runs from its eye.
    this.handHook = forgedHook({ paint: workshopMaterial('paint', { colour: '#d9a514', chips: 0.8, oil: 0.2, dust: 0.3 }), steel: workshopMaterial('steel', { oil: 0.2 }) });
    holdInView(this.handHook, 'ropeHook'); // only its tip shows (heldView.ts)

    this.points = new Float32Array(SAG_POINTS * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.points, 3).setUsage(THREE.DynamicDrawUsage));
    this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x9a8a60 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    scene.add(this.line);

    this.from = new THREE.Vector3();
    this.to = new THREE.Vector3();
  }

  /** The quad it was taken from: there whenever it is out of the rack. */
  pulledBy(): TowedQuad {
    if (!this.puller) throw new TypeError('the tow rope was taken from no quad');
    return this.puller;
  }

  /** The dead quad it is hooked on: there whenever the state is 'hooked'. */
  hooked(): TowedQuad {
    if (!this.target) throw new TypeError('the tow rope is hooked on nothing');
    return this.target;
  }

  /** The towing quad's hitch, at the back of its rack. */
  pin(out = this.from): THREE.Vector3 {
    const p = this.params;
    return out.copy(this.pulledBy().localToWorld(0, p.hitchHeight, -p.hitchBack));
  }

  /** The end of the dead quad nearer the hitch, where the hook goes. */
  hookPoint(quad: TowedQuad, out = this.to): THREE.Vector3 {
    const pin = this.pin(new THREE.Vector3());
    const front = quad.localToWorld(0, 0.45, 1.0);
    const back = quad.localToWorld(0, 0.45, -1.0);
    return out.copy(front.distanceTo(pin) < back.distanceTo(pin) ? front : back);
  }

  /** The metres between the two ends: what's left of the rope is `length` minus this. */
  gap(): number {
    return this.state === 'hooked' ? this.pin(new THREE.Vector3()).distanceTo(this.hookPoint(this.hooked())) : 0;
  }

  take(camera: THREE.Object3D, puller: TowedQuad): boolean {
    if (this.state !== 'stowed') return false;
    this.puller = puller;
    this.state = 'carried';
    camera.add(this.handHook);
    this.line.visible = true;
    return true;
  }

  stow(): void {
    this.handHook.removeFromParent();
    if (this.target) this.target.towed = false;
    this.state = 'stowed';
    this.puller = null;
    this.target = null;
    this.tight = false;
    this.line.visible = false;
  }

  hookOn(quad: TowedQuad): boolean {
    if (this.state !== 'carried' || quad === this.puller) return false;
    this.handHook.removeFromParent();
    this.state = 'hooked';
    this.target = quad;
    this.target.towed = true;
    this.lastDist = this.gap();
    this.length = ropeLengthFor(this.lastDist, this.params);
    this.rate = 0;
    return true;
  }

  unhook(camera: THREE.Object3D): void {
    if (this.state !== 'hooked') return;
    this.hooked().towed = false;
    this.target = null;
    this.tight = false;
    this.state = 'carried';
    camera.add(this.handHook);
  }

  distanceFrom(position: THREE.Vector3): number {
    return this.pin(new THREE.Vector3()).distanceTo(position);
  }

  /** Each fixed step: once the rope is tight, pull the dead quad towards the hitch and the towing quad back. */
  fixedUpdate(dt: number): void {
    if (this.state !== 'hooked') {
      this.tight = false;
      this.force = 0;
      return;
    }
    const p = this.params;
    const pin = this.pin();
    const target = this.hooked();
    const end = this.hookPoint(target);
    const dist = pin.distanceTo(end);
    this.rate = (dist - this.lastDist) / dt;
    this.lastDist = dist;
    const stretch = dist - this.length;
    const wasTight = this.tight;
    this.tight = stretch > 0;
    this.force = ropeForce(stretch, this.rate, p);
    if (!this.tight) return;
    if (!wasTight && isSnatch(stretch, this.rate, p)) this.events.push('snatch');
    const dir = pin.clone().sub(end).normalize();
    const pull = this.force * dt;
    target.physics.body.applyImpulseAtPoint({ x: dir.x * pull, y: dir.y * pull * 0.5, z: dir.z * pull }, { x: end.x, y: end.y, z: end.z }, true);
    const back = pull * p.reaction;
    this.pulledBy().physics.body.applyImpulseAtPoint({ x: -dir.x * back, y: 0, z: -dir.z * back }, { x: pin.x, y: pin.y, z: pin.z }, true);
  }

  /** Each frame: the rope from the hitch to your hand or the dead quad, hanging in a sag when slack. */
  update(): void {
    if (this.state === 'stowed') return;
    const a = this.pin();
    const b = this.state === 'hooked' ? this.hookPoint(this.hooked()) : this.handHook.getWorldPosition(this.to);
    const span = a.distanceTo(b);
    const slack = this.state === 'hooked' ? Math.max(0, this.length - span) : Math.max(0.3, span * 0.2);
    const sag = this.tight ? 0 : Math.min(0.8, slack * 0.6 + 0.05);
    for (let i = 0; i < SAG_POINTS; i++) {
      const t = i / (SAG_POINTS - 1);
      const y = a.y + (b.y - a.y) * t - Math.sin(Math.PI * t) * sag;
      this.points.set([a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t], i * 3);
    }
    this.line.geometry.attributes.position.needsUpdate = true;
  }
}
