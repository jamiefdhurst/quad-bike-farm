// The favours she asks of you (#1890, from game.ts's updateRequests): asking, done and lapsed (requests.js), and the one who asked to go to the
// bales climbing on the back once you are on a quad. What the chooser and the panel reach stays on the game (requestContext,
// handleRequestEvent), as a favour is also asked from there. Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { girlOf, isUnit, type TalkGirl, type TalkUnit } from './talkGame.ts';

interface RequestContext {
  you: object;
  girls: object[];
  quads: { ridden: boolean }[];
}
interface RequestsGame {
  companions: TalkGirl[];
  player: { isRiding: boolean };
  requests: {
    joiner(dt: number, o: { you: object, girls: object[], ridden: object | null }): string | null;
    openFor(id: string): { kind: string } | null | undefined;
    update(dt: number, ctx: RequestContext): object[];
  };
  requestContext(ridden: TalkUnit | null): RequestContext;
  handleRequestEvent(e: object): void;
}
const isRequestsGame = (g: object): g is RequestsGame => ['companions', 'player', 'requests', 'requestContext', 'handleRequestEvent'].every((n) => n in g);

export function updateRequests(game: RequestsGame, dt: number, ridden: TalkUnit | null): void {
  const ctx = game.requestContext(ridden);
  // She asked to go to the bales and you've got on a quad: she comes and climbs on the back, rather than waiting to be told.
  const ru = ctx.quads.find((q) => q.ridden);
  const joiner = game.requests.joiner(dt, { you: ctx.you, girls: ctx.girls, ridden: ru && game.player.isRiding ? ru : null });
  if (joiner) {
    const c = girlOf(game.companions, joiner);
    if (ridden) c?.requestMount(ridden.quad);
    const kind = game.requests.openFor(joiner)?.kind ?? 'bales';
    c?.voice.say(`remind${kind[0].toUpperCase()}${kind.slice(1)}`, { force: true });
  }
  for (const e of game.requests.update(dt, ctx)) game.handleRequestEvent(e);
}

// On the feature list (src/features.ts): while the girls act on their own.
export const requestsFeature = defineFeature({
  name: 'updateRequests',
  stage: 'farm features: remarks and rides',
  tier: 'tenth',
  why: 'talk',
  when: (_game, frame) => frame.auto,
  needs: ['companions', 'handleRequestEvent', 'player', 'requestContext', 'requests'],
  setup: (game) => {
    if (!isRequestsGame(game)) throw new Error('updateRequests needs the girls, you and the favours');
    return game;
  },
  update: (game, frame) => updateRequests(game, frame.dt, isUnit(frame.ridden) ? frame.ridden : null),
});
