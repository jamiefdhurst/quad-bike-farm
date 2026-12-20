// Things left lying about as a feature (#1890, from game.ts): a lost one a girl brings back is handed over, and a few times a second each
// that lies out in long grass away from its home sinks into it, out of sight from far off (items/lostThings.ts). Its look is
// `game.lostLook`, so the console's `lose` can have it looked at at once. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { seen, sinkFor, type DEFAULT_LOST_PARAMS } from './lostThings.ts';

interface LostItem {
  model: { position: { x: number, y: number, z: number }, rotation: { y: number }, visible: boolean };
  lostHidden?: boolean;
}
interface LostGame {
  lost: {
    update(dt: number): { kind: string }[],
    kept: Record<string, unknown>,
    p: typeof DEFAULT_LOST_PARAMS,
    sync(things: object[]): void,
  };
  giveLostBack(kind: string, where: null): void;
  lostItems(): Record<string, { item: LostItem, home: { x: number, z: number } }>;
  onTheGround(item: LostItem): boolean;
  grassCoverAt(x: number, z: number): number;
  player: { position: { x: number, z: number } };
  world: { heightAt(x: number, z: number): number };
}
const NEEDS = ['giveLostBack', 'grassCoverAt', 'lost', 'lostItems', 'onTheGround', 'player', 'world'];
const isLostGame = (g: object): g is LostGame => NEEDS.every((n) => n in g);

export class LostLook {
  game: LostGame;
  /** seconds to the next look at what is lying out: set to 0 to look on the next frame */
  wait: number;

  constructor(game: LostGame) {
    this.game = game;
    this.wait = 0;
  }

  update(dt: number): void {
    const g = this.game;
    for (const e of g.lost.update(dt)) g.giveLostBack(e.kind, null);
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.4;
    const me = g.player.position;
    const things = [];
    for (const [kind, { item, home }] of Object.entries(g.lostItems())) {
      if (g.lost.kept[kind]) continue;
      const m = item.model.position;
      const ground = g.onTheGround(item);
      const cover = ground ? g.grassCoverAt(m.x, m.z) : 0;
      const out = ground && cover > 0 && Math.hypot(m.x - home.x, m.z - home.z) > 3;
      things.push({ kind, x: m.x, z: m.z, yaw: item.model.rotation.y, out });
      if (out) {
        item.model.position.y = g.world.heightAt(m.x, m.z) + 0.005 - sinkFor(kind, cover, g.lost.p);
        item.model.visible = seen(cover, Math.hypot(m.x - me.x, m.z - me.z), g.lost.p);
        item.lostHidden = !item.model.visible;
      } else if (item.lostHidden) {
        item.model.visible = true;
        item.lostHidden = false;
      }
    }
    g.lost.sync(things);
  }
}

// On the feature list (src/features.ts): every frame, after the tidy-up and before the boards.
export const lostThingsFeature = defineFeature({
  name: 'updateLostThings',
  stage: 'world, weather and effects: boards',
  tier: 'tenth',
  why: 'notices',
  needs: NEEDS,
  field: 'lostLook',
  setup: (game) => {
    if (!isLostGame(game)) throw new Error('updateLostThings needs the lost things, you and the world');
    return new LostLook(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
