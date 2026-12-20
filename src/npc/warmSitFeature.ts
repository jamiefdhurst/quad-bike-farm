// Sitting on it while it warms (#1890, from game.ts's updateWarmSit): a girl who started your usual vehicle for you sits on the back of it,
// or in a cab's passenger seat, until it is warm and you come, or she gives up (warmSit.js). Her starting it and the asking stay on the game
// (warmUpFor, warmSitGo), as the head start sends her. Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { girlOf, isUnit, type Point, type TalkGirl, type TalkQuad, type TalkUnit } from './talkGame.ts';

const CABS = ['utv', 'tor', 'crag'];
interface WarmSitGame {
  bigs: {
    allOf(kinds: string[]): { unit: TalkUnit }[];
    mountOf(id: string): unknown;
    rideOf(id: string): { dismiss(id: string): void };
  };
  companions: TalkGirl[];
  menu: { isOpen: boolean };
  player: { position: Point };
  /** her asking whether to sit on it while it warms, set only once she first has */
  warmAsk?: { c: TalkGirl, unit: TalkUnit, done: boolean } | null;
  warmSit: {
    has(id: string): boolean;
    update(dt: number, ctx: object): { type: string, girl: string }[];
  };
  /** girl id -> the quad she is sitting on while it warms */
  warmSitQuads: Map<string, TalkQuad>;
}
const isWarmSitGame = (g: object): g is WarmSitGame => ['bigs', 'companions', 'menu', 'player', 'warmSit', 'warmSitQuads'].every((n) => n in g);

const LINES: Record<string, string | undefined> = { in: 'warmSitIn', smoothing: 'warmSitSmoothing', smooth: 'warmSitSmooth', slow: 'warmSitSlow', giveUp: 'warmSitGiveUp' };

export function updateWarmSit(game: WarmSitGame, dt: number, ridden: TalkUnit | null): void {
  const { bigs, companions, warmSit: w, warmSitQuads } = game;
  const ask = game.warmAsk;
  if (ask && !ask.done && !game.menu.isOpen) {
    // The wheel was closed without an answer: she gets on with it as she always did.
    ask.done = true;
    ask.c.requestStart(ask.unit.quad);
  }
  const cabOf = (q: TalkQuad | undefined): string | undefined => bigs.allOf(CABS).find((b) => b.unit.quad === q)?.unit.id;
  const girls = companions.filter((c) => w.has(c.character.id)).map((c) => {
    const id = c.character.id;
    const q = warmSitQuads.get(id);
    const cab = cabOf(q);
    const sat = cab ? c.onHayRide && c.trailer === bigs.mountOf(cab) : c.fsm.is('seated') && c.quad === q && c.seatKind === 'pillion';
    return {
      id,
      ready: !!q && sat && q.engine.isRunning,
      temperature: q?.engine.temperature ?? 0,
      warm: !!q && q.engine.temperature >= q.engine.params.warmLightThreshold,
      youDistance: c.root.position.distanceTo(game.player.position),
      youOn: !!ridden && ridden.quad === q,
    };
  });
  for (const e of w.update(dt, { girls })) {
    const c = girlOf(companions, e.girl);
    const q = warmSitQuads.get(e.girl);
    const line = LINES[e.type];
    if (line) c?.voice.say(line, { force: true });
    if (e.type === 'off' || e.type === 'giveUp') {
      const cab = cabOf(q);
      if (cab) {
        bigs.rideOf(cab).dismiss(e.girl);
        c?.leaveTrailer();
      } else c?.fsm.transition('dismounting');
    }
    if (e.type === 'off' || e.type === 'giveUp' || e.type === 'lost') warmSitQuads.delete(e.girl);
  }
}

// On the feature list (src/features.ts): every frame.
export const warmSitFeature = defineFeature({
  name: 'updateWarmSit',
  stage: 'farm features: practising',
  tier: 'tenth',
  why: 'talk',
  needs: ['bigs', 'companions', 'menu', 'player', 'warmAsk', 'warmSit', 'warmSitQuads'],
  setup: (game) => {
    if (!isWarmSitGame(game)) throw new Error('updateWarmSit needs the vehicles, the girls and those sat on one warming');
    return game;
  },
  update: (game, frame) => updateWarmSit(game, frame.dt, isUnit(frame.ridden) ? frame.ridden : null),
});
