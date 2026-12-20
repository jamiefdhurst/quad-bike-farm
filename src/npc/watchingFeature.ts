// A girl watching you (#1890, from game.ts's updateWatching): while she watches she turns to look at you or your quad, and when you do the
// thing (a bump start, a double declutch) she learns it, if she was looking (watching.js). Asking her to watch stays on the game, with the
// wheel. Tested on a stand-in game in tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { girlOf, type TalkGirl, type TalkQuad } from './talkGame.ts';

interface WatchingGirl extends TalkGirl {
  lookPick?: { key: string } | null;
  attend(at: object, o: { weight: number, seconds: number }): void;
  release(key: string): void;
}
interface WatchedQuad extends TalkQuad {
  declutched?: boolean;
}
interface Watched { id: string; type: string; skill?: string; saw?: boolean }
interface WatchingGame {
  companions: WatchingGirl[];
  favour: { add(id: string, by: number): void };
  player: { isRiding: boolean, position: { x: number, y: number, z: number } };
  riddenUnit: { id: string, quad: WatchedQuad } | null;
  skills: { watch(id: string, skill?: string, saw?: boolean): string, p: { taughtFavour: number } };
  watching: {
    sessions: Map<string, unknown>;
    p: { watchWeight: number };
    cancel(id: string): void;
    update(dt: number, looking: (id: string) => boolean): Watched[];
    shown(thing: string): Watched[];
  };
}
const isWatchingGame = (g: object): g is WatchingGame => ['companions', 'favour', 'player', 'riddenUnit', 'skills', 'watching'].every((n) => n in g);

/** Where she should be looking while she watches: your quad if you're on one, else you. */
export function watchPoint(game: WatchingGame): { x: number, y: number, z: number } {
  const { player } = game;
  const q = player.isRiding ? game.riddenUnit?.quad : null;
  return q ? { x: q.position.x, y: q.position.y + 0.8, z: q.position.z } : { x: player.position.x, y: player.position.y + 1.2, z: player.position.z };
}

export function updateWatching(game: WatchingGame, dt: number): void {
  const { companions, watching, riddenUnit } = game;
  if (!watching.sessions.size) return;
  const at = watchPoint(game);
  const ridden = riddenUnit?.quad;
  const looking = (id: string): boolean => {
    const k = girlOf(companions, id)?.lookPick;
    if (!k) return false;
    return k.key === 'focus' || k.key === 'you' || (!!riddenUnit && k.key === `vehicle:${riddenUnit.id}`);
  };
  for (const id of watching.sessions.keys()) {
    const c = girlOf(companions, id);
    if (!c || !c.fsm.is('idle')) {
      watching.cancel(id);
      c?.release('watching');
    } else c.attend(at, { weight: watching.p.watchWeight, seconds: 0.3 });
  }
  const done = [];
  for (const e of watching.update(dt, looking)) done.push(e);
  const eng = ridden?.engine;
  if (eng?.caughtBy === 'roll' && eng.events.some((ev) => ev.type === 'caught')) done.push(...watching.shown('bumpStart').map((r) => ({ ...r, type: 'shown' })));
  if (ridden?.declutched) {
    ridden.declutched = false;
    done.push(...watching.shown('doubleDeclutch').map((r) => ({ ...r, type: 'shown' })));
  }
  for (const e of done) {
    const c = girlOf(companions, e.id);
    if (!c) continue;
    c.release('watching');
    if (e.type === 'gaveUp') c.voice.say('watchGaveUp', { force: true });
    else if (game.skills.watch(e.id, e.skill, e.saw) === 'learnt') {
      game.favour.add(e.id, game.skills.p.taughtFavour);
      c.voice.say('watchLearnt', { force: true });
    } else c.voice.say('watchMissed', { force: true });
  }
}

// On the feature list (src/features.ts): every frame.
export const watchingFeature = defineFeature({
  name: 'updateWatching',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'event',
  needs: ['companions', 'favour', 'player', 'riddenUnit', 'skills', 'watching'],
  setup: (game) => {
    if (!isWatchingGame(game)) throw new Error('updateWatching needs the girls, you, their skills and the watching');
    return game;
  },
  update: (game, frame) => updateWatching(game, frame.dt),
});
