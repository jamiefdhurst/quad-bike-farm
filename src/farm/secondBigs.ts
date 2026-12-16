// A second big vehicle of a model, and a bought car (#1343): each built as its own unit and its own `bigs` entry, after the farm's own, so
// `bigs.first(kind)` is still the farm's tractor or the girl's car. The first of each is built in its slot in the load as ever; the seconds are
// built by `secondBigs` (farm/vehicleDeal.ts). A bought car has no owner and no spot on the pad: it stands on the big spawn it was dealt, and
// either girl or you may take it (npc/carGo.js mayDriveCar).

import { modelOf } from '../vehicle/unitIds.ts';
import { makeAd, type Bought, type Market, type MarketParams, type MarketSpec } from './classifieds.ts';
import type { Random } from '../core/saveData.ts';

/** What buying one from the console reads of the game. */
export interface BuyGame {
  specsById: Record<string, MarketSpec | undefined>;
  farm: { seeded: boolean, day: number };
  marketParams: MarketParams;
  market: Market;
  units: { id: string }[];
  trafficHost?: { mover: { dealDue(): number | null } } | null;
  saveFarm?(): void;
  refreshMarketViews(): void;
}

/** Unit ids that stay taken whether or not the vehicle is here today: the girls' cars (one may be at home), yours, and the barn's old bike (#1438). */
export const ALWAYS_TAKEN = ['finch', 'griffin', 'vauclair', 'plover'];

/** What a unit's random streams are offset by: nothing for the first of a model (so a seed keeps its farm), a step for each after it. */
export function unitStream(id: unknown): number {
  if (typeof id !== 'string' || modelOf(id) === id) return 0;
  const n = /-(\d+)$/.exec(id); // always there: modelOf took it off
  return n ? (Number(n[1]) - 1) * 0x10000 : 0;
}

/**
 * Debug (the console's `farm.buy`, the panel's market folder): buys one of `model` now, as if from the board, topping the tin up to its price, so
 * the mover brings it later today (#1347), or it turns up the next morning. Returns the record, or null in a seeded game or once you have bought as many as you may.
 */
export function debugBuy(game: BuyGame, model: string, random: Random = Math.random): Bought | null {
  const spec = game.specsById[model];
  if (!spec || game.farm.seeded) return null; // a seeded game keeps no sale, so it would never arrive
  const ad = makeAd(random, model, spec, 0, game.marketParams);
  game.market.ads = [...game.market.ads, ad];
  game.market.purse = Math.max(game.market.purse, ad.price);
  const record = game.market.buy(ad, game.farm.day, [...game.units.map((u) => u.id), ...ALWAYS_TAKEN], game.trafficHost?.mover.dealDue() ?? null);
  if (!record) game.market.ads = game.market.ads.filter((a) => a !== ad);
  game.saveFarm?.();
  game.refreshMarketViews();
  return record;
}
