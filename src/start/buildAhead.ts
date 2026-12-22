// What arrives in play, built behind the start or pause card instead (#1801): the mover's one trailer (visitors/moverRig.ts), the rolling road and her
// Crag's smoke, the frost on a seat, the look of each vehicle the mover may bring today (each ad on the board and each bought and on its way,
// vehicle/looksAhead.ts), every vehicle's parts made only when first wanted (vehicle/partsAhead.ts) and the effects, items and props play made
// on first use (propsAhead.ts, #1806). Each was a frame's build in play.

import { MoverRig } from '../visitors/moverRig.ts';
import { frostTexture } from '../vehicle/frostTexture.ts';
import { LooksAhead, arrivalsWanted, buildLookAhead } from '../vehicle/looksAhead.ts';
import { propsAhead } from './propsAhead.ts';
import type { PropsGame } from './propsAhead.ts';
import type { Bought, MarketSpec } from '../farm/classifieds.ts';

/** The game as what arrives in play is built ahead on it. */
export interface BuildAheadGame extends PropsGame {
  moverRig?: MoverRig | null;
  trafficHost: { road: { buildAhead(): void } };
  looksAhead?: LooksAhead | null;
  market: { ads: Bought[], bought: Bought[] };
  specsById: Record<string, MarketSpec | undefined>;
  seed: number; // the day's: each look's smoke and dust are dealt from it
  world: Parameters<typeof buildLookAhead>[1]; // its ground and its dust, which a look's mud and dust are made on
  units: (PropsGame['units'][number] & { quad: { partsAheadSteps(): Iterator<unknown> } })[];
}

/**
 * One paused frame's share, `ms` at most once the quick ones are done; `baked` is whether every vehicle's wear is baked (a part made before it would
 * be baked with it, which one made in play never was). Returns whether there is more to do: the start card waits until there is none.
 */
export function buildAhead(g: BuildAheadGame, ms: number, baked: boolean, now: () => number = () => performance.now()): boolean {
  const end = now() + ms;
  g.moverRig ??= new MoverRig();
  g.trafficHost.road.buildAhead();
  frostTexture();
  g.looksAhead ??= new LooksAhead((spec, key) => buildLookAhead(spec, g.world, g.seed, key)); // each look's smoke and dust dealt apart, by its key
  g.looksAhead.want(arrivalsWanted(g.market.ads, g.market.bought, g.specsById));
  let more = g.looksAhead.step(ms, now);
  if (!baked) more = true;
  else {
    propsAhead(g);
    for (const u of g.units) {
      const steps = u.quad.partsAheadSteps();
      while (now() < end && !steps.next().done);
      if (now() >= end) {
        more = true;
        break;
      }
    }
  }
  return more;
}
