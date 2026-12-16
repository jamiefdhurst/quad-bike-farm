// Vehicles that arrive in play, built before it (#1801). What the mover brings is one of the day's ads, bought on the board, or a vehicle bought
// earlier and still on its way: each is known before it comes, so its look (the model with what is fitted to it, its mud coat with the wear baked
// and its smoke) is built here behind a card, a whole one a paused frame, and handed to `QuadUnit` when the mover sets off with it. A vehicle
// built in a frame of play was a 44 ms frame on the Mac and 71 as a laptop (the model and the smoke), and its wear baked over the frames after.

import * as THREE from 'three';
import { buildQuadLook } from './quad.js';
import { QUAD_LAYOUT } from './quadPhysics.js';
import { quadOptions, unitSmokes, unitEffects } from './quadUnit.js';
import { MudCoat } from '../effects/mudCoat.js';
import { usedSpec } from '../farm/classifieds.ts';
import { partsAheadSteps } from './partsAhead.js';

/**
 * What a look is kept by: the vehicle as the ad describes it, which its bought record copies (farm/classifieds.ts `buy`), so the look built for an ad is
 * the bought vehicle's with nothing handed over (and kept for it across a reload, while it is on its way).
 */
export const lookKey = (x) => ['look', x.specId, x.colour, x.hours, x.miles, x.wear, x.bodyWear, x.brandNew ? 'new' : '', x.project ? 'project' : ''].join(':');
export const adLookKey = lookKey;
export const boughtLookKey = lookKey;

/**
 * The looks wanted now: one for each ad on the board and each vehicle bought and not yet delivered, with the spec it will be built to. `specs` is the
 * game's specs by id; an ad or record whose model has gone is left out.
 */
export function arrivalsWanted(ads, bought, specs) {
  const out = new Map();
  for (const x of [...ads, ...bought.filter((b) => !Number.isFinite(b.deliveredDay))]) if (specs[x.specId]) out.set(lookKey(x), { key: lookKey(x), spec: usedSpec(specs[x.specId], x) });
  return [...out.values()];
}

/**
 * A vehicle's look built ahead: what `new QuadUnit({ look })` takes. Its smoke is made in a holder of its own and moved into the scene when the vehicle
 * is made, so a look that is never used leaves nothing behind.
 */
export function buildLookAhead(spec, world) {
  const options = quadOptions(spec);
  const quad = buildQuadLook(options);
  // The coat reads the model and its wheels' groups, as it does from the Quad when one is built at the load (effects/mudCoat.js).
  const wheels = (options.layout ?? QUAD_LAYOUT).wheels.map((w) => ({ object: quad.model.getObjectByName(w.name) }));
  const coat = new MudCoat({ model: quad.model, wheels });
  // After its wear is baked, what it makes on first use: every worn look of its tyres, as its tread is dealt only when it comes (partsAhead.js).
  const parts = partsAheadSteps(quad.model, { plasticMarks: quad.plasticMarks, bedBay: !!spec.utv });
  // `screen`: it has a windscreen with wipers, so its rain's view is made with the look too (start/propsAhead.ts, #1806), as is a cab's mist.
  return { quad, coat, parts, smokes: unitSmokes(spec, new THREE.Group(), world), effects: unitEffects(spec, new THREE.Group(), world), screen: !!options.wipers };
}

const clock = () => performance.now();

export class LooksAhead {
  /** `build(spec)` makes a look (`buildLookAhead`); a test gives a stand-in. */
  constructor(build) {
    this.build = build;
    this.looks = new Map(); // key -> look
  }

  /** Lets go of every look no longer in `jobs` ([{ key, spec }]) and remembers what is wanted. */
  want(jobs) {
    this.jobs = jobs;
    const keep = new Set(jobs.map((j) => j.key));
    for (const k of this.looks.keys()) if (!keep.has(k)) this.looks.delete(k);
  }

  /** Whether every look wanted is built and baked. */
  get done() {
    return (this.jobs ?? []).every((j) => this.ready(j.key));
  }

  /**
   * Builds ahead, only ever behind a card: the next look not built, whole, then its wear and its parts a piece at a time until `budgetMs` is spent.
   * Says whether there is more to do.
   */
  step(budgetMs, now = clock) {
    const end = now() + budgetMs;
    for (const job of this.jobs ?? []) {
      let look = this.looks.get(job.key);
      if (!look) {
        look = this.build(job.spec);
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
  ready(key) {
    const look = this.looks.get(key);
    return !!look && !!look.coat.wearBaked && (!look.parts || !!look.partsDone);
  }

  /** The look for `key`, taken from the store, or null if it is not ready. */
  take(key) {
    if (!this.ready(key)) return null;
    const look = this.looks.get(key);
    this.looks.delete(key);
    return look;
  }
}
