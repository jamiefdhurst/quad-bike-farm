// Follow the leader (#1890, from game.ts's updateConvoy): a girl who stops or drops out ends it for both, the follower overtaking swaps them
// round, and the convoy's own events are acted on (convoy.js). Its offers and events stay on the game (convoyContext, handleConvoyEvent), as the
// girls' chooser starts one too. Tested on a stand-in game in tests/contestFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { byIdOf, type ContestDrive, type ContestGirl } from './contestGame.ts';

interface ConvoyDrive extends ContestDrive { pass?: { phase?: string } | null }
interface ConvoyGirl extends ContestGirl {
  drive?: ConvoyDrive | null;
  quad: { rider?: unknown } | null;
}
interface ConvoyState {
  active: boolean;
  forced: boolean;
  phase: string;
  picks?: Record<string, string> | null;
  leader?: string;
  follower?: string;
  passing?: boolean;
  stand(): void;
  ready(id: string): void;
  passed(): { leader: string, follower: string };
  passFailed(): void;
  update(dt: number, ctx: object): object[];
}
interface ConvoyGame {
  companions: ConvoyGirl[];
  convoy: ConvoyState;
  /** game.recalling is set only once the bell has been rung, so it is not asked for */
  recalling?: unknown;
  /** who is in front after a swap, for the girls' lines (read and cleared by the triggers) */
  convoySwapped?: { front: string, back: string } | null;
  convoyContext(ridden: object | null): object;
  handleConvoyEvent(e: object): void;
}
const isConvoyGame = (g: object): g is ConvoyGame => ['companions', 'convoy', 'convoyContext', 'handleConvoyEvent'].every((n) => n in g);

export class ConvoyWatch {
  game: ConvoyGame;
  /** seconds each girl in it has been doing nothing about it */
  idle: Record<string, number> = {};

  constructor(game: ConvoyGame) {
    this.game = game;
  }

  update(dt: number, ridden: object | null): void {
    const { companions } = this.game;
    const cv = this.game.convoy;
    const byId = byIdOf(companions);
    // A girl who has stopped or finished driving ends it for both: nobody is left leading nobody.
    if (cv.active) {
      for (const id of Object.keys(cv.picks ?? {})) {
        const c = byId[id];
        if (!c) continue;
        const busy = c.fsm.is('walking', 'mounting', 'driving', 'shuffling') || (cv.phase === 'forming' && c.fsm.is('dismounting'));
        this.idle[id] = busy ? 0 : (this.idle[id] ?? 0) + dt;
        const lost = c.drive?.done || this.idle[id] > 4 || (c.fsm.is('driving') && c.quad?.rider);
        if (lost) {
          cv.stand();
          for (const o of companions) if (o.fsm.is('driving') && o.drive && !o.drive.done) o.drive.stop?.('bored');
          break;
        }
        if (cv.phase === 'forming') {
          const driving = c.fsm.is('driving') && c.drive && ['drive', 'settle'].includes(c.drive.phase ?? '') && (id !== cv.leader || c.drive.phase === 'drive');
          if (driving) cv.ready(id);
        }
      }
      // The follower has got ahead: they swap.
      const f = cv.follower ? byId[cv.follower] : undefined;
      if (cv.phase === 'running' && cv.passing && f?.drive?.pass?.phase === 'waiting') {
        const order = cv.passed();
        const nl = byId[order.leader]?.drive;
        const ol = byId[order.follower]?.drive;
        const front = byId[order.leader];
        // The old leader follows the new one, who carries on in her own loops.
        if (ol) {
          ol.follow = () => front?.quad;
          ol.pass = null;
          ol.waypoints = [];
        }
        if (nl) {
          nl.follow = null;
          nl.pass = null;
          nl.waypoints = [];
          nl.index = 0;
          nl.driveFor = 1e6;
        }
        this.game.convoySwapped = { front: order.leader, back: order.follower };
      } else if (cv.phase === 'running' && cv.passing && f?.drive && !f.drive.pass) {
        cv.passFailed();
      }
    } else this.idle = {};
    for (const e of cv.update(dt, this.game.convoyContext(ridden))) this.game.handleConvoyEvent(e);
  }
}

// On the feature list (src/features.ts): while the girls act on their own, or a convoy is on or asked for, and the bell has not been rung.
export const convoyFeature = defineFeature({
  name: 'updateConvoy',
  stage: 'farm features: lane',
  tier: 'tenth',
  why: 'timer',
  when: (game, frame) => isConvoyGame(game) && !game.recalling && (frame.auto || game.convoy.active || game.convoy.forced),
  needs: ['companions', 'convoy', 'convoyContext', 'handleConvoyEvent', 'recalling'],
  setup: (game) => {
    if (!isConvoyGame(game)) throw new Error('updateConvoy needs the girls and the convoy');
    return new ConvoyWatch(game);
  },
  update: (host, frame) => host.update(frame.dt, frame.ridden),
});
