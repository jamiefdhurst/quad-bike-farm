// The lane's traffic made ahead, as a feature (#1890, from game.ts): its bodies and riders are built a few a frame, more behind the start card,
// so none is built as it turns in (visitors/trafficHost.ts). It runs while paused too, once the first frame is done. The traffic is a feature set
// up after this one, so the game is checked on the first frame it runs. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame } from '../core/lateGame.ts';

interface StockGame {
  trafficHost: { stockUp(paused: boolean): void };
  /** whether the game is behind the start card or the pause card */
  paused: boolean;
}
const isStockGame = (g: object): g is StockGame => 'trafficHost' in g && 'paused' in g;

const stock = (g: StockGame): void => g.trafficHost.stockUp(g.paused);

// On the feature list (src/features.ts): first of the frame, paused or not, once the first frame has placed everything.
export const stockTrafficFeature = defineFeature({
  name: 'stockTraffic',
  stage: 'building ahead: traffic',
  tier: 'every',
  why: 'stage',
  when: (g) => 'firstFrameDone' in g && g.firstFrameDone === true,
  needs: ['firstFrameDone', 'paused', 'trafficHost'],
  setup: (game) => new LateGame(game, isStockGame, 'stockTraffic needs the lane\'s traffic'),
  update: (late) => stock(late.get()),
});
