// Vehicles that arrive in play, built before it (#1801). What the mover brings is one of the day's ads, bought on the board, or a vehicle bought
// earlier and still on its way: each is known before it comes, so its look (the model with what is fitted to it, its mud coat with the wear baked
// and its smoke) is built here behind a card, a whole one a paused frame, and handed to `QuadUnit` when the mover sets off with it. A vehicle
// built in a frame of play was a 44 ms frame on the Mac and 71 as a laptop (the model and the smoke), and its wear baked over the frames after.

import * as THREE from 'three';
import { buildQuadLook } from './quad.ts';
import { QUAD_LAYOUT } from './quadPhysics.ts';
import { quadOptions, unitSmokes, unitEffects, type LookableSpec, type UnitLook } from './quadUnit.ts';
import { MudCoat } from '../effects/mudCoat.ts';
import { usedSpec, type Bought, type MarketSpec, type UsedSpec } from '../farm/classifieds.ts';
import { partsAheadSteps } from './partsAhead.ts';

/** What a look's key reads of an ad or a bought record. */
type Keyed = Pick<Bought, 'specId' | 'colour' | 'hours' | 'miles' | 'wear' | 'bodyWear' | 'brandNew' | 'project' | 'reg'>;

/** The spec a look is built to: the model's, as used as the ad or the record says. */
export type LookSpec = MarketSpec & UsedSpec;

/** A look wanted: its key and the spec it is built to. */
export interface LookJob { key: string; spec: LookSpec }

/**
 * What is read of a look: its coat's bake and the steps that make its parts (none for a test's stand-in), here; its vehicle and whether it has a
 * windscreen, by what is made ahead for it (start/propsAhead.ts).
 */
export interface Look {
  coat: { bakeStep(): boolean; wearBaked: boolean };
  parts?: Iterator<unknown> | null;
  partsDone?: boolean;
  quad: { model: THREE.Object3D; wipers?: unknown };
  screen?: boolean;
}

/**
 * What a look is kept by: the vehicle as the ad describes it, which its bought record copies (farm/classifieds.ts `buy`), so the look built for an ad is
 * the bought vehicle's with nothing handed over (and kept for it across a reload, while it is on its way).
 */
export const lookKey = (x: Keyed): string => ['look', x.specId, x.colour, x.hours, x.miles, x.wear, x.bodyWear, x.brandNew ? 'new' : '', x.project ? 'project' : '', x.reg ?? ''].join(':');
export const adLookKey = lookKey;
export const boughtLookKey = lookKey;

/**
 * The looks wanted now: one for each ad on the board and each vehicle bought and not yet delivered, with the spec it will be built to. `specs` is the
 * game's specs by id; an ad or record whose model has gone is left out.
 */
export function arrivalsWanted(ads: readonly Bought[], bought: readonly Bought[], specs: Record<string, MarketSpec | undefined>): LookJob[] {
  const out = new Map<string, LookJob>();
  for (const x of [...ads, ...bought.filter((b) => !Number.isFinite(b.deliveredDay))]) {
    const spec = specs[x.specId];
    if (spec) out.set(lookKey(x), { key: lookKey(x), spec: usedSpec(spec, x) });
  }
  return [...out.values()];
}

/**
 * A vehicle's look built ahead: what `new QuadUnit({ look })` takes. Its smoke is made in a holder of its own and moved into the scene when the vehicle
 * is made, so a look that is never used leaves nothing behind.
 */
export function buildLookAhead(spec: LookableSpec, world: Parameters<typeof unitEffects>[2], seed: number, key: string): Look & UnitLook {
  const options = quadOptions(spec);
  const quad = buildQuadLook(options);
  // The coat reads the model and its wheels' groups, as it does from the Quad when one is built at the load (effects/mudCoat.ts).
  const wheels = (options.layout ?? QUAD_LAYOUT).wheels.map((w) => ({ object: wheelOf(quad.model, w.name) }));
  const coat = new MudCoat({ model: quad.model, wheels });
  // After its wear is baked, what it makes on first use: every worn look of its tyres, as its tread is dealt only when it comes (partsAhead.js).
  const parts = partsAheadSteps(quad.model, { plasticMarks: quad.plasticMarks, bedBay: !!spec.utv });
  // `screen`: it has a windscreen with wipers, so its rain's view is made with the look too (start/propsAhead.ts, #1806), as is a cab's mist.
  return { quad, coat, parts, smokes: unitSmokes(spec, new THREE.Group(), world, seed, key), effects: unitEffects(spec, new THREE.Group(), world, seed, key), screen: !!options.wipers };
}

/** A wheel's group on a model: every model has one for each of its layout's wheels, and the coat threw on one without, as this does, naming it. */
function wheelOf(model: THREE.Object3D, name: string): THREE.Object3D {
  const wheel = model.getObjectByName(name);
  if (!wheel) throw new TypeError(`a vehicle's look has no wheel ${name}`);
  return wheel;
}

const clock = () => performance.now();

export class LooksAhead {
  build: (spec: LookSpec, key: string) => Look;
  looks: Map<string, Look>;
  jobs?: LookJob[];

  /** `build(spec, key)` makes a look (`buildLookAhead`); a test gives a stand-in. */
  constructor(build: (spec: LookSpec, key: string) => Look) {
    this.build = build;
    this.looks = new Map(); // key -> look
  }

  /** Lets go of every look no longer in `jobs` ([{ key, spec }]) and remembers what is wanted. */
  want(jobs: LookJob[]): void {
    this.jobs = jobs;
    const keep = new Set(jobs.map((j) => j.key));
    for (const k of this.looks.keys()) if (!keep.has(k)) this.looks.delete(k);
  }

  /** Whether every look wanted is built and baked. */
  get done(): boolean {
    return (this.jobs ?? []).every((j) => this.ready(j.key));
  }

  /**
   * Builds ahead, only ever behind a card: the next look not built, whole, then its wear and its parts a piece at a time until `budgetMs` is spent.
   * Says whether there is more to do.
   */
  step(budgetMs: number, now: () => number = clock): boolean {
    const end = now() + budgetMs;
    for (const job of this.jobs ?? []) {
      let look = this.looks.get(job.key);
      if (!look) {
        look = this.build(job.spec, job.key);
        this.looks.set(job.key, look);
        if (now() >= end) return !this.done;
      }
      while (look.coat.bakeStep()) if (now() >= end) return true;
      while (!look.partsDone) {
        look.partsDone = !!look.parts?.next().done || !look.parts;
        if (now() >= end) return !this.done;
      }
    }
    return !this.done;
  }

  /** Whether the look for `key` is built, its wear baked and its parts made. */
  ready(key: string): boolean {
    const look = this.looks.get(key);
    return !!look && !!look.coat.wearBaked && (!look.parts || !!look.partsDone);
  }

  /** The look for `key`, taken from the store, or null if it is not ready. */
  take(key: string): Look | null {
    if (!this.ready(key)) return null;
    const look = this.looks.get(key);
    this.looks.delete(key);
    return look ?? null;
  }
}
