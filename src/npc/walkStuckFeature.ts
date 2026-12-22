// Getting nowhere on a walk (#615): twice a second, each girl who is walking is asked whether she is getting anywhere (npc/walkStuck.ts).
// Nowhere for a few seconds and she re-routes; a walk of her own that keeps getting her nowhere is given up. Tested in tests/walkStuck.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DEFAULT_WALK_STUCK_PARAMS, WALK_STUCK_PARAM_RANGES, GIVE_UP_GOALS, walkProgress, type WalkProgress } from './walkStuck.ts';

interface Flat { x: number, z: number }

/**
 * The way she has left to go: round the corner she is aimed at, to the gateway she is making for, then on to where she is going. Not as the crow
 * flies, as along the rails to a gateway takes her further off for half a minute and more on her way (the recheck found 78 of 100 rest walks
 * across Home Ground's rails given up on the way).
 */
export function wayLeft(c: Pick<StuckGirl, 'root' | 'routeVia' | 'detourCorner'>, to: Flat): number {
  let { x, z } = c.root.position;
  let d = 0;
  for (const p of [c.detourCorner, c.routeVia]) {
    if (!p) continue;
    d += Math.hypot(p.x - x, p.z - z);
    ({ x, z } = p);
  }
  return d + Math.hypot(to.x - x, to.z - z);
}

/** A girl as the check reads her: her walk's data, where she is, and what she does about getting nowhere. */
export interface StuckGirl {
  fsm: { is(...names: string[]): boolean, data: { goal?: string, target?: () => { position: { x: number, z: number } } } | null };
  root: { position: { x: number, z: number } };
  holds: Map<string, string>;
  walkStuck: WalkProgress;
  /** the gateway she is making for and the building's corner she is aimed at on the way to it, when there is one (Companion.walkToward) */
  routeVia?: Flat | null;
  detourCorner?: Flat | null;
  reroute(hold: number): void;
  giveUpWalk(): void;
}
interface StuckGame { companions: StuckGirl[] }
const isStuckGame = (g: object): g is StuckGame => 'companions' in g;

/** What the feature keeps on the game (`game.walkStuck`): its tuning, which the debug panel's re-route button reads too. */
export interface WalkStuckHost { game: StuckGame, params: typeof DEFAULT_WALK_STUCK_PARAMS }

/** One check of every girl, `dt` seconds after the last. */
export function checkWalks(girls: StuckGirl[], dt: number, P: typeof DEFAULT_WALK_STUCK_PARAMS): void {
  for (const c of girls) {
    const data = c.fsm.data;
    const target = c.fsm.is('walking') ? data?.target?.() : null;
    if (!data || !target) {
      c.walkStuck.walk = null;
      continue;
    }
    const at = c.root.position;
    // Where she is going on this leg: the gateway she is making for, else the end. A new gateway counts as where she is going moving, so
    // the count starts again past each one, where the way left jumps as the next leg's gateway comes in.
    const leg = c.routeVia ?? target.position;
    const mayGiveUp = GIVE_UP_GOALS.includes(data.goal ?? '') && c.holds.size === 0;
    const now = { walk: data, x: at.x, z: at.z, toX: leg.x, toZ: leg.z, distance: wayLeft(c, target.position), mayGiveUp };
    const verdict = walkProgress(c.walkStuck, now, dt, P);
    if (verdict === 'reroute') c.reroute(P.rerouteHold);
    else if (verdict === 'giveUp') c.giveUpWalk();
  }
}

/** One check of the game's girls. */
const checkGirls = (game: StuckGame, dt: number, P: typeof DEFAULT_WALK_STUCK_PARAMS): void => checkWalks(game.companions, dt, P);

// On the feature list (src/features.ts): about twice a second, with the girls.
export const walkStuckFeature = defineFeature({
  name: 'updateWalkStuck',
  stage: 'girls: village',
  tier: 'half',
  why: 'timer',
  needs: ['companions'],
  field: 'walkStuck',
  setup: (game): WalkStuckHost => {
    if (!isStuckGame(game)) throw new Error('updateWalkStuck needs the girls');
    return { game, params: { ...DEFAULT_WALK_STUCK_PARAMS } };
  },
  tuning: (host) => [tuningGroup(TUNE.girlsMoving, 'Getting nowhere on a walk', host.params, WALK_STUCK_PARAM_RANGES)],
  update: (host, frame) => checkGirls(host.game, frame.dt, host.params),
});
