// Getting nowhere on a walk (#615): twice a second, each girl who is walking is asked whether she is getting anywhere (npc/walkStuck.ts).
// Nowhere for a few seconds and she re-routes; a walk of her own that keeps getting her nowhere is given up. Tested in tests/walkStuck.test.js.

import { defineFeature, tuningGroup } from '../core/feature.ts';
import { TUNE } from '../core/tuning.ts';
import { DEFAULT_WALK_STUCK_PARAMS, WALK_STUCK_PARAM_RANGES, GIVE_UP_GOALS, walkProgress, type WalkProgress } from './walkStuck.ts';

/** A girl as the check reads her: her walk's data, where she is, and what she does about getting nowhere. */
export interface StuckGirl {
  fsm: { is(...names: string[]): boolean, data: { goal?: string, target?: () => { position: { x: number, z: number } } } | null };
  root: { position: { x: number, z: number } };
  holds: Map<string, string>;
  walkStuck: WalkProgress;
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
    const to = target.position;
    const mayGiveUp = GIVE_UP_GOALS.includes(data.goal ?? '') && c.holds.size === 0;
    const verdict = walkProgress(c.walkStuck, { walk: data, x: at.x, z: at.z, toX: to.x, toZ: to.z, distance: Math.hypot(to.x - at.x, to.z - at.z), mayGiveUp }, dt, P);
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
