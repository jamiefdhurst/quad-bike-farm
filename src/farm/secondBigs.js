// A second big vehicle of a model, and a bought car (#1343): each built as its own unit and its own `bigs` entry, after the farm's own, so
// `bigs.first(kind)` is still the farm's tractor or the girl's car. The first of each is built in its slot in game.js as ever. A bought car
// has no owner and no spot on the pad: it stands on the big spawn it was dealt, and either girl or you may take it (npc/carGo.js mayDriveCar).

import { kindOf } from '../vehicle/bigFleet.js';
import { modelOf } from '../vehicle/unitIds.js';
import { makeAd } from './classifieds.js';

/** Unit ids that stay taken whether or not the vehicle is here today: the girls' cars (one may be at home), yours, and the barn's old bike (#1438). */
export const ALWAYS_TAKEN = ['finch', 'griffin', 'vauclair', 'plover'];

/** What a unit's random streams are offset by: nothing for the first of a model (so a seed keeps its farm), a step for each after it. */
export function unitStream(id) {
  if (typeof id !== 'string' || modelOf(id) === id) return 0;
  return Number(/-(\d+)$/.exec(id)[1] - 1) * 0x10000;
}

/** Builds each spec in `seconds` (`fleetShape` in farm/classifieds.js) with the game's own builders, on the spawn `spawnOf` gives it. */
export function addSecondBigs(game, seconds, spawnOf) {
  for (const spec of seconds) {
    const kind = kindOf(spec);
    const spawn = spawnOf(spec);
    const id = spec.unitId ?? spec.id;
    const unit = kind === 'tractor' ? game.addTractor(spawn, spec, id) : kind === 'utv' ? game.addUtv(spawn, spec, id) : game.addCab(spawn, spec, id);
    game.bigs.push({ kind, spec, unit, car: spec.car ? true : undefined, mount: null, ride: null, chain: null, bed: null, cargo: null });
  }
}

/**
 * Debug (the console's `farm.buy`, the panel's market folder): buys one of `model` now, as if from the board, topping the tin up to its price, so
 * the mover brings it later today (#1347), or it turns up the next morning. Returns the record, or null in a seeded game or once you have bought as many as you may.
 */
export function debugBuy(game, model, random = Math.random) {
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
