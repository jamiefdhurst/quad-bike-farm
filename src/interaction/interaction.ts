import * as THREE from 'three';
import { validFeedback } from './feedback.ts';
import type { Feedback } from './feedback.ts';
import type { RawPrompt } from './prompt.ts';
import type { HoldSound } from '../audio/holdSounds.ts';
import type { Companion } from '../npc/companion.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';

/** Something you can look at and use (the shape below). */
export interface Interactable {
  target: THREE.Object3D;
  isAvailable?: () => boolean;
  prompt: () => RawPrompt;
  interact?: () => void;
  board?: () => void; // Space on foot: getting on or in a vehicle (#2119, interaction/unitPrompt.ts)
  feedback: Feedback;
  hold?: (dt: number) => boolean;
  holdSound?: HoldSound; // with a hold: what holding E sounds like, a sound's name, 'own' or 'none' (audio/holdSounds.ts, #2230)
  range?: () => number;
  priority?: number;
  cone?: () => number; // degrees: a look this near its middle takes it over a direct hit on anything of lower priority (#2118); 0, only a direct hit
  coneFirst?: () => boolean; // of the things whose cones take the look, one saying true wins (a job's step's part, #2118)
  unit?: QuadUnit; // the vehicle it is, for E on one (interaction/unitPrompt.ts)
  person?: Companion; // the girl it is, for her own (npc/girlsHost.ts), so the wheel can find who you're looking at
}

/** The player as the interaction reads them: where they look from. */
export interface Viewer {
  getViewRay(ray: THREE.Ray): unknown;
}

/**
 * Finds what the player is looking at. Anything can register as interactable:
 *
 *   {
 *     target: Object3D,          raycast against this (usually an invisible proxy)
 *     isAvailable(): boolean,    optional, defaults to true
 *     prompt(): string | {text} | {action, hold, keys} | {info, keys}: an E action ("Pick up the jerry can") or a line saying why not
 *                                ({ text: 'The can is full' }); prompt.js sets the shapes
 *     interact(): void,          called when E is pressed while focused
 *     board(): void,             optional, called when Space is pressed on foot while focused: getting on or in a vehicle (#2119)
 *     feedback: string | () => string, what it gives back: a cue (pickUp, putDown, latch, paper), 'own' or 'hold' (feedback.js)
 *     hold(dt): boolean,         optional, called every frame E is held; true while something is happening
 *     holdSound,                 with a hold: what it sounds like, a sound's name (with how full, for a pour), 'own' or 'none' (#2230)
 *     range(): number,           optional, how far away it can be reached (defaults to the player's reach)
 *     priority: number,          optional, defaults to 0: a direct hit on a higher priority item wins over a nearer one (the toolbox on
 *                                the workbench, whose own box is in front of it)
 *     cone(): number,            optional, degrees: a near-miss cone of its own, from the eye to its middle (#2118); 0 takes only a
 *                                direct hit, but as one of the cones' (so coneFirst still wins over it)
 *     coneFirst(): boolean,      optional: of the things whose cones take the look, one saying true wins
 *   }
 *
 * A direct ray hit wins. Failing that, anything whose bounds come within a
 * narrow cone of the view direction counts, so you don't have to aim exactly.
 *
 * A thing that names a cone of its own (a job's parts, #2118) wins inside it over a direct hit on anything of lower priority (the vehicle
 * the part is on), and over the narrow cone's guess when nothing is hit. Of several whose cones take the look, one saying `coneFirst` wins,
 * then the nearer to the look, a direct hit on one counting as dead on. A thing that names none is chosen exactly as before.
 */
export class Interaction {
  declare items: Interactable[];
  declare focused: Interactable | null;
  declare holding: Interactable | null;
  declare focusPoint: THREE.Vector3 | null | undefined;
  declare coneCos: number;
  declare raycaster: THREE.Raycaster;
  declare ray: THREE.Ray;
  declare centre: THREE.Vector3;
  declare box: THREE.Box3;

  constructor({ coneDegrees = 8 }: { coneDegrees?: number } = {}) {
    this.items = [];
    this.focused = null;
    this.holding = null; // what E was held on and worked this frame, till its sound has read it (audio/holdSoundFeature.ts)
    this.coneCos = Math.cos((coneDegrees * Math.PI) / 180);
    this.raycaster = new THREE.Raycaster();
    this.ray = new THREE.Ray();
    this.centre = new THREE.Vector3();
    this.box = new THREE.Box3();
  }

  add<T extends Interactable>(item: T): T {
    // Everything you can use says what it is (see prompt.js); one that cannot would be a thing you look at and nothing happens.
    if (typeof item.prompt !== 'function') throw new Error('An interactable needs a prompt()');
    if (!validFeedback(item.feedback)) throw new Error('An interactable needs feedback (see feedback.js)');
    this.items.push(item);
    return item;
  }

  /** A frame of E held on `item`: works its hold, and keeps the item as what is held this frame if it worked. Whether it did. */
  hold(item: Interactable | null | undefined, dt: number): boolean {
    if (!item?.hold?.(dt)) return false;
    this.holding = item;
    return true;
  }

  /** Updates `focused` from the player's view. */
  /** `only`, when given, is a test an item must pass to be considered (looking for a person while riding). */
  update(player: Viewer, range: number, only: ((item: Interactable) => boolean) | null = null): Interactable | null {
    player.getViewRay(this.ray);
    this.raycaster.set(this.ray.origin, this.ray.direction);
    this.raycaster.far = range;

    let best: Interactable | null = null;
    let bestDist = Infinity;
    let bestPriority = -Infinity;
    let bestPoint: THREE.Vector3 | null = null;
    let coneBest: Interactable | null = null;
    let coneBestCos = this.coneCos;
    // A thing with a near-miss cone of its own whose cone takes the look (#2118): the one saying coneFirst, then the nearest to the look.
    let own: Interactable | null = null;
    let ownCos = -Infinity;
    let ownFirst = false;
    let ownPriority = -Infinity;
    let bestOwn = false; // whether the best direct hit is one of those
    for (const item of this.items) {
      if (item.isAvailable && !item.isAvailable()) continue;
      if (only && !only(item)) continue;
      const far = item.range?.() ?? range;
      this.raycaster.far = far;
      const hits = this.raycaster.intersectObject(item.target, true);
      const priority = item.priority ?? 0;
      this.box.setFromObject(item.target);
      let inOwn = false;
      if (item.cone) {
        // From the eye to its middle; a direct hit on it is dead on. A cone of 0 takes only a direct hit, but still as one of the cones'.
        const degrees = item.cone();
        const to = this.box.getCenter(this.centre).sub(this.ray.origin);
        const dist = to.length();
        const cos = hits.length ? 1 : degrees > 0 && dist > 1e-3 && dist <= far ? to.dot(this.ray.direction) / dist : -Infinity;
        inOwn = cos >= Math.cos((degrees * Math.PI) / 180);
        const first = inOwn && !!item.coneFirst?.();
        if (inOwn && ((first && !ownFirst) || (first === ownFirst && cos > ownCos))) {
          own = item;
          ownCos = cos;
          ownFirst = first;
          ownPriority = priority;
        }
      }
      if (hits.length && (priority > bestPriority || (priority === bestPriority && hits[0].distance < bestDist))) {
        best = item;
        bestDist = hits[0].distance;
        bestPriority = priority;
        bestPoint = hits[0].point;
        bestOwn = inOwn;
      }
      // Angle from the view ray to the nearest part of the object's bounds.
      const along = this.box.getCenter(this.centre).sub(this.ray.origin).dot(this.ray.direction);
      if (along <= 0) continue;
      this.ray.at(along, this.centre);
      const to = this.box.clampPoint(this.centre, this.centre).sub(this.ray.origin);
      const dist = to.length();
      if (dist > far + 0.5 || dist < 1e-3) continue;
      const cos = to.dot(this.ray.direction) / dist;
      if (cos > coneBestCos) {
        coneBest = item;
        coneBestCos = cos;
      }
    }
    // A cone of its own takes the look from a direct hit of lower priority, or from one of the same that is itself one of the cones' (#2118).
    const ownWins = !!own && (!best || ownPriority > bestPriority || (bestOwn && ownPriority === bestPriority));
    this.focused = ownWins ? own : best ?? coneBest;
    // Where the view ray met it (world space), when it did rather than only coming near: which half of a car you're looking at.
    this.focusPoint = best && this.focused === best ? bestPoint : null;
    return this.focused;
  }

  clear(): void {
    this.focused = null;
    this.focusPoint = null;
  }
}
