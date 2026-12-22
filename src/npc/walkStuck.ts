// Getting stuck on a walk (#615). Her walking steers by probes a couple of metres ahead and walks round the buildings it knows (detour.ts),
// but something it doesn't know can still hold her: she paced up and down the Dutch barn's back wall for good, moving all the time, so the
// old check (five seconds without moving, then push through) never fired. This one asks whether she is getting anywhere: nearer where she
// is going, or at least off over new ground (along a wall to its end takes her further off before it brings her nearer). Neither for a few
// seconds and she re-routes: she drops the corner or heading she held and goes round the other way, keeping to it a while. A walk of her own
// (a stroll, a sit down, warming her hands) that has got her no nearer than her best for half a minute is given up, so she can choose again;
// one you or a job sent her on keeps re-routing, as something waits for her to get there. Pure and tested (tests/walkStuck.test.js); the
// feature that runs it twice a second is walkStuckFeature.ts.

export const DEFAULT_WALK_STUCK_PARAMS = {
  stuckSeconds: 4, // seconds getting neither nearer nor anywhere new before she re-routes
  progress: 0.5, // metres nearer that count as getting nearer
  roam: 4, // metres from where she was that count as getting somewhere new (pacing a wall stayed inside 2.5 to 3.7 m; walking on is past it in 3 s)
  targetMoved: 0.5, // metres where she is going may move between checks before the count starts again (she is following someone)
  rerouteHold: 6, // seconds she keeps to the other way round after re-routing
  giveUpSeconds: 30, // seconds no nearer than her best on the walk before she gives up a walk of her own
};

export const WALK_STUCK_PARAM_RANGES = {
  stuckSeconds: [1, 20, 0.5],
  progress: [0.1, 3, 0.1],
  roam: [0.5, 10, 0.5],
  targetMoved: [0.1, 5, 0.1],
  rerouteHold: [1, 20, 0.5],
  giveUpSeconds: [5, 120, 5],
};

/** The walks that are hers alone, which nothing waits on: a stroll, going to sit down, warming her hands at a quad. */
export const GIVE_UP_GOALS: readonly string[] = ['wander', 'rest', 'warm'];

/** What she does about it: carry on, go round the other way, or give the walk up. */
export type WalkVerdict = 'going' | 'reroute' | 'giveUp';

/** One girl's progress on the walk she is on. */
export interface WalkProgress {
  /** the walk being measured (the walking state's data), or null when she isn't walking */
  walk: object | null;
  /** the nearest she has got since she last got anywhere, and seconds since then */
  near: number;
  since: number;
  /** where she was when she last got anywhere */
  ax: number;
  az: number;
  /** the nearest she has got on the whole walk, and seconds since she last beat it */
  best: number;
  stale: number;
  /** re-routes since she last beat her best */
  reroutes: number;
  /** where she is going, as it was at the last check */
  tx: number;
  tz: number;
  /** what the last check said, and how many re-routes and give-ups she has had this game (for the panel) */
  last: WalkVerdict;
  rerouted: number;
  gaveUp: number;
}

export function freshWalkProgress(): WalkProgress {
  return { walk: null, near: Infinity, since: 0, ax: 0, az: 0, best: Infinity, stale: 0, reroutes: 0, tx: 0, tz: 0, last: 'going', rerouted: 0, gaveUp: 0 };
}

/** How her walk stands, as the feature reads it off her each check. */
export interface WalkNow {
  /** the walking state's data: a new one is a new walk */
  walk: object;
  /** where she is */
  x: number;
  z: number;
  /** where she is going, and how far off it is */
  toX: number;
  toZ: number;
  distance: number;
  /** whether it is a walk of her own that she may give up (GIVE_UP_GOALS, and nothing holding her) */
  mayGiveUp: boolean;
}

/** One check, `dt` seconds after the last: what she does now. Moves `p` on. */
export function walkProgress(p: WalkProgress, now: WalkNow, dt: number, P: typeof DEFAULT_WALK_STUCK_PARAMS = DEFAULT_WALK_STUCK_PARAMS): WalkVerdict {
  const moved = Math.hypot(now.toX - p.tx, now.toZ - p.tz);
  p.tx = now.toX;
  p.tz = now.toZ;
  const fresh = p.walk !== now.walk;
  if (fresh || moved > P.targetMoved) {
    // A new walk, or where she is going has moved (following you or her friend): she can't be judged against where it was.
    if (fresh) p.reroutes = 0;
    p.walk = now.walk;
    p.near = p.best = now.distance;
    p.since = p.stale = 0;
    p.ax = now.x;
    p.az = now.z;
    return (p.last = 'going');
  }
  if (now.distance < p.best - P.progress) {
    p.best = now.distance;
    p.stale = 0;
    p.reroutes = 0;
  } else p.stale += dt;
  if (now.distance < p.near - P.progress || Math.hypot(now.x - p.ax, now.z - p.az) > P.roam) {
    p.near = Math.min(p.near, now.distance);
    p.since = 0;
    p.ax = now.x;
    p.az = now.z;
  } else p.since += dt;
  if (now.mayGiveUp && p.stale >= P.giveUpSeconds) {
    p.walk = null;
    p.gaveUp++;
    return (p.last = 'giveUp');
  }
  if (p.since < P.stuckSeconds) return (p.last = 'going');
  // The other way round has its hold to work in before she is judged again: along a wall to its end is a way to go before it counts.
  p.since = -P.rerouteHold;
  p.near = now.distance;
  p.ax = now.x;
  p.az = now.z;
  p.reroutes++;
  p.rerouted++;
  return (p.last = 'reroute');
}

/** A line for the panel and the console: how her walk is going. */
export function describeWalkProgress(p: WalkProgress, walking: boolean): string {
  const tally = `${p.rerouted} re-route${p.rerouted === 1 ? '' : 's'}, ${p.gaveUp} given up this game`;
  if (!walking || !p.walk) return `not walking (${tally})`;
  if (p.since < 0.5 && p.stale < 0.5) return `getting there (${tally})`;
  if (p.since < 0) return `going round the other way, ${p.stale.toFixed(0)} s no nearer than her best (${tally})`;
  return `${p.since.toFixed(1)} s getting nowhere, ${p.stale.toFixed(0)} s no nearer than her best, ${p.reroutes} re-route${p.reroutes === 1 ? '' : 's'} (${tally})`;
}
