// What stands still, merged behind the start card, as a feature (#1890, from game.ts): once the wear is baked, as a bake gives a vehicle's
// parts new geometry that a merge of them would have to begin again (world/farDetail.ts, #1819). Whether it is done is `game.mergedAhead`,
// which the start card waits for. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';

const MERGE_AHEAD_MS = 12; // milliseconds a paused frame spends merging what stands still at the spawn behind the card

/** The game as the merge behind the card reads it. */
export interface MergeGame {
  world: { farDetail: { mergeAhead(position: object, ms: number): boolean } };
  camera: { position: object };
  /** whether the merge is done, read by the start card (start/startCardHost.ts) */
  mergedAhead?: boolean;
}
const isMergeGame = (g: object): g is MergeGame => 'world' in g && 'camera' in g;

export class MergeAhead {
  game: MergeGame;

  constructor(game: MergeGame) {
    this.game = game;
  }

  update(): void {
    this.game.mergedAhead = this.game.world.farDetail.mergeAhead(this.game.camera.position, MERGE_AHEAD_MS);
  }
}

// On the feature list (src/features.ts): behind the card, on a frame the wear bake has run.
export const mergeAheadFeature = defineFeature({
  name: 'mergeAhead',
  stage: 'building ahead: card',
  tier: 'every',
  why: 'stage',
  when: (g, frame) => frame.baked && 'paused' in g && g.paused === true,
  needs: ['camera', 'paused', 'world'],
  setup: (game) => {
    if (!isMergeGame(game)) throw new Error('mergeAhead needs the world and the camera');
    return new MergeAhead(game);
  },
  update: (host) => host.update(),
});
