// Effects, items and props that play used to make the first time it wanted them, made behind the start or pause card instead (#1806): the
// shed catalogue's pictures, the girls' lunch bags and phones, the coolant puddles' look, a tractor's tow chain for one delivered, every vehicle's
// battery, and the rain and the mist on each cab's glass. Each was a few things built in a frame of play; together, many frames. What is made
// at load with its host instead: the job by hand's plug, proxies and copies (workshop/handJobHost.ts), the bench's parts (workshop/partModels.ts
// PartShelf), the dipstick's view (items/dipView.ts), the key board's hooks (workshop/keyBoardModel.ts), the rack straps' and the mugs' pieces.

import { hasBattery } from '../items/battery.ts';
import { buildLunchBag } from '../items/lunchBag.ts';
import { tractorChain } from '../farm/deliveryJoin.ts';
import { buildRackStrap, STRAP_FITS } from '../items/rackStrap.ts';
import { coolantLook } from '../vehicle/coolantLeakFeature.ts';
import type { Chain, ChainParams } from '../items/chain.ts';
import type { Object3D } from 'three';
import { needs } from '../core/needs.ts';

/** A lunch bag (items/lunchBag.ts). */
type LunchBag = ReturnType<typeof buildLunchBag>;

/** A cab's mist and a windscreen's rain (effects/cabMist.ts, effects/screenRain.ts): what each made ahead, on a unit or a look. */
export interface GlassAhead {
  cabMist?: { view: { screen: unknown } } | null;
  screenRain?: { view: { drops: unknown, streaks: unknown } } | null;
}

/** The vehicle a unit or a look is of, as what is made ahead for it reads it. */
interface AheadQuad { wipers?: unknown, model: Object3D }

/** A look of a vehicle the mover may bring today (vehicle/looksAhead.ts). */
interface Look extends GlassAhead { quad: AheadQuad, screen?: boolean }

/** What `propsAheadRoots` reads: what was made ahead, wherever the game keeps it. Everything is optional, as a test's stand-in has little. */
export interface RootsGame {
  lunchBags?: Record<string, unknown>;
  companions?: { phone?: unknown }[];
  batteries?: Map<string, { model: unknown }>;
  units?: GlassAhead[];
  looksAhead?: { looks: Map<string, GlassAhead> } | null;
  tools?: { view: { built: Record<string, unknown> } } | null; // each a model or a list of them
  bench?: { parts?: { models: Map<unknown, unknown> }, hand: { plug: unknown } } | null; // the parts shelf is made with the bench
  mugs?: { spareWisps: unknown[] } | null;
}

/** What `lunchBag` reads and keeps. */
export interface LunchGame { lunchBags?: Record<string, LunchBag> }

/** The game as `propsAhead` makes things on it. */
export interface PropsGame extends LunchGame {
  scene: Object3D;
  chainParams?: ChainParams;
  coolantLook?: ReturnType<typeof coolantLook>;
  companions: { character: { id: string }, readyPhone?: () => void }[];
  shedView?: { picturesNow(): void } | null;
  spareChain?: Chain | null;
  units: (GlassAhead & { quad: AheadQuad, engine: { params: { noStarter?: boolean } } })[];
  makeScreenRain(q: AheadQuad): GlassAhead['screenRain'];
  makeCabMist(q: AheadQuad): GlassAhead['cabMist'];
  power: { batteryOf(u: object): unknown };
  looksAhead?: { looks: Map<string, Look>, ready(key: string): boolean } | null;
}

/** A girl's lunch bag, made once and brought out each lunchtime (game.ts handleLunchEvent); `fresh` stands it upright, as it is fetched. */
export function lunchBag(g: LunchGame, id: string, fresh = false): LunchBag {
  const bag = ((g.lunchBags ??= {})[id] ??= buildLunchBag(id === 'amy' ? 0xd9cfae : 0xb9c6d4));
  if (fresh) bag.rotation.set(0, 0, 0);
  return bag;
}

/**
 * Makes what is not made yet, quickly, each paused frame (start/buildAhead.ts), on vehicles whose wear is baked: a cab's glass is copied for its
 * mist, and a copy made before the bake would miss it. Returns nothing; `propsAheadRoots` lists what it made out of the scene, for their programs.
 */
export function propsAhead(g: PropsGame): void {
  if (!g.scene) return; // a stand-in game in a test, with none of it
  g.coolantLook ??= coolantLook();
  for (const c of g.companions) {
    lunchBag(g, c.character.id);
    c.readyPhone?.();
  }
  g.shedView?.picturesNow();
  g.spareChain ??= tractorChain(g, null);
  for (const u of g.units) {
    const q = u.quad;
    if (q.wipers && u.screenRain === undefined) u.screenRain = g.makeScreenRain(q); // null for a model with no rain glass, asked once
    if (q.model.userData.cabin && u.cabMist === undefined) u.cabMist = g.makeCabMist(q);
    if (hasBattery(u)) g.power.batteryOf(u);
  }
  // And for each vehicle the mover may bring today, on its look (vehicle/looksAhead.ts), once its wear is baked as the farm's are.
  const looks = g.looksAhead;
  for (const [key, look] of looks?.looks ?? []) {
    if (!looks?.ready(key)) continue; // there is a look only when there are looks
    if (look.screen && look.screenRain === undefined) look.screenRain = g.makeScreenRain(look.quad);
    if (look.quad.model.userData.cabin && look.cabMist === undefined) look.cabMist = g.makeCabMist(look.quad);
  }
}

let straps: unknown[] | null = null;

/** What propsAhead and the hosts made that is kept out of the scene or hidden in it, for gameShaders.ts prepareAheadShaders to prepare. */
export function propsAheadRoots(g: RootsGame): unknown[] {
  straps ??= Object.keys(STRAP_FITS).map((kind) => buildRackStrap(kind)); // a strap of each kind: its pieces are made with the rack host
  return [
    ...Object.values(g.lunchBags ?? {}),
    ...(g.companions ?? []).map((c) => c.phone),
    ...[...(g.batteries?.values() ?? [])].map((b) => b.model),
    ...[...(g.units ?? []), ...(g.looksAhead?.looks.values() ?? [])].flatMap((u) => [u.cabMist?.view.screen, u.screenRain?.view.drops, u.screenRain?.view.streaks]),
    ...Object.values(g.tools?.view.built ?? {}).flat(),
    ...(g.bench ? needs(g.bench.parts, "the bench's parts shelf").models.values() : []),
    g.bench?.hand.plug,
    ...(g.mugs?.spareWisps ?? []),
    ...straps,
  ];
}
