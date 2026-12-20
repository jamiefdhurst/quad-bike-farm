// What stalling the vehicle you're on has taught you (#1890, from game.ts's updateDiscoveries): each stall that is a lesson goes in the
// notebook's "Things I've learnt" (discoveries.ts); one that isn't, like the key coming off, teaches nothing. Tested on a stand-in game in
// tests/talkFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { stallDiscovery } from './discoveries.ts';

interface StallingUnit {
  quad: { choke?: number, engine: { events: { type: string, reason?: string }[] } };
}
interface DiscoveriesGame {
  discoveries: { learn(id: string): void };
  riddenUnit: StallingUnit | null;
}
const isDiscoveriesGame = (g: object): g is DiscoveriesGame => ['discoveries', 'riddenUnit'].every((n) => n in g);

export function updateDiscoveries(game: DiscoveriesGame): void {
  const unit = game.riddenUnit;
  if (!unit) return;
  for (const ev of unit.quad.engine.events) {
    if (ev.type !== 'stalled') continue;
    const id = stallDiscovery(ev.reason, unit.quad.choke ?? 0);
    if (id) game.discoveries.learn(id);
  }
}

// On the feature list (src/features.ts): every frame.
export const discoveriesFeature = defineFeature({
  name: 'updateDiscoveries',
  stage: 'farm features: practising',
  tier: 'every',
  why: 'event',
  needs: ['discoveries', 'riddenUnit'],
  setup: (game) => {
    if (!isDiscoveriesGame(game)) throw new Error('updateDiscoveries needs the notebook and the vehicle you are on');
    return game;
  },
  update: (game) => updateDiscoveries(game),
});
