// Ready and waiting (#1890, from game.ts's updateReady): a girl who said she'd get a quad going for you sits on the back of it, revving and
// tooting until you come or she gives up (readyWaiting.js), minding a cold engine's choke as she waits, as she does sat on one warming for you.
// Asking her to wait stays on the game (askToWait), with the wheel. Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { mindColdEngine } from './readyWaiting.ts';
import { girlOf, type Point, type TalkGirl, type TalkQuad } from './talkGame.ts';

interface Sitting { sitting(id: string): boolean }
interface ReadyGame {
  companions: TalkGirl[];
  horns: { toot(id: string, length: number): void };
  player: { position: Point };
  practising: Sitting;
  /** girl id -> the quad she is getting ready or waiting on */
  readyQuads: Map<string, TalkQuad>;
  readyWaiting: {
    waiting(id: string): boolean;
    has(id: string): boolean;
    update(dt: number, ctx: object): { type: string, girl: string, seconds?: number, length?: number, impatient?: boolean, keyOff?: boolean }[];
  };
  riddenUnit: { quad: TalkQuad } | null;
  warmSit: Sitting;
  /** girl id -> the quad she is sitting on while it warms */
  warmSitQuads: Map<string, TalkQuad>;
}
const isReadyGame = (g: object): g is ReadyGame =>
  ['companions', 'horns', 'player', 'practising', 'readyQuads', 'readyWaiting', 'riddenUnit', 'warmSit', 'warmSitQuads'].every((n) => n in g);

export class ReadyAndWaiting {
  game: ReadyGame;
  /** the quad she is revving for you, and for how much longer */
  rev: { quad: TalkQuad, left: number } | null = null;
  /** the cold engines she minded last frame, so one she has stopped minding gets its choke back off */
  cared = new Set<TalkQuad>();

  constructor(game: ReadyGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { companions, readyQuads, readyWaiting: w, riddenUnit: ridden, player } = this.game;
    for (const c of companions) c.readyHolding = w.waiting(c.character.id) || this.game.warmSit.sitting(c.character.id) || this.game.practising.sitting(c.character.id); // so nothing else revs her quad or she switches it off
    const girls = companions.filter((c) => w.has(c.character.id)).map((c) => {
      const q = readyQuads.get(c.character.id);
      return {
        id: c.character.id,
        ready: !!q && c.fsm.is('seated') && c.quad === q && c.seatKind === 'pillion' && q.engine.isRunning,
        youDistance: c.root.position.distanceTo(player.position),
        youOn: !!ridden && ridden.quad === q,
      };
    });
    for (const e of w.update(dt, { girls })) {
      const c = girlOf(companions, e.girl);
      const q = readyQuads.get(e.girl);
      if (e.type === 'rev' && q) this.rev = { quad: q, left: e.seconds ?? 0 };
      else if (e.type === 'toot') {
        this.game.horns.toot(e.girl, e.length ?? 0);
        c?.voice.say(e.impatient ? 'readyImpatient' : 'readyToot', { force: true });
      } else if (e.type === 'here') c?.voice.say('readyHere', { force: true });
      else if (e.type === 'giveUp') {
        if (e.keyOff) q?.engine.setIgnition(false);
        c?.voice.say('readyGiveUp', { force: true });
        c?.fsm.transition('dismounting');
      }
      if (e.type === 'here' || e.type === 'giveUp' || e.type === 'lost') {
        readyQuads.delete(e.girl);
        if (this.rev?.quad === q) this.rev = null;
        if (q && !companions.some((o) => o.quad === q && o.holdingIdle)) q.helperThrottle = 0;
      }
    }
    // Sat there she keeps a little choke and throttle on while it is cold, or it dies on her (as for the sulker in the cab).
    const cared = new Set<TalkQuad>();
    for (const [id, q] of [...readyQuads, ...this.game.warmSitQuads]) {
      const c = girlOf(companions, id);
      if (!c || c.fsm.is('starting') || !q.engine.isRunning || q.engine.temperature >= q.engine.params.warmLightThreshold) continue; // (while she is starting it she minds the choke herself)
      cared.add(q);
      mindColdEngine(q, this.rev?.quad === q);
    }
    for (const q of this.cared) {
      if (!cared.has(q)) {
        q.choke = 0;
        if (this.rev?.quad !== q) q.helperThrottle = 0;
      }
    }
    this.cared = cared;
    if (this.rev) {
      const r = this.rev;
      r.left -= dt;
      if (r.left <= 0 || !r.quad.engine.isRunning) {
        r.quad.helperThrottle = 0;
        this.rev = null;
      } else r.quad.helperThrottle = 1;
    }
  }
}

// On the feature list (src/features.ts): every frame.
export const readyFeature = defineFeature({
  name: 'updateReady',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'timer',
  needs: ['companions', 'horns', 'player', 'practising', 'readyQuads', 'readyWaiting', 'riddenUnit', 'warmSit', 'warmSitQuads'],
  setup: (game) => {
    if (!isReadyGame(game)) throw new Error('updateReady needs the girls, you and those sat waiting for you');
    return new ReadyAndWaiting(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
