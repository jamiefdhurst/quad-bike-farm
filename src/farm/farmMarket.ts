// Buying and selling (#1890, from game.ts): an ad bought off the barn board, a vehicle sold from it, shed kit bought from the catalogue, the
// lines the debug panel and the console show, and their debug buttons. farm/classifieds.ts and farm/shed.ts hold the purse, the ads and the
// kit; this is the game's side of them: the toast, the chink, a girl's remark and the save straight after.
// The game makes one (`game.farmMarket`) and keeps `buyAd`, `sellUnit`, `sellable`, `buyShedPiece` and `refreshMarketViews` as one-line calls
// to it, for the board, the catalogue and the jobs that use them. Tested on a stand-in game in tests/dealLoadParts.test.js.

import { createRandom } from '../core/random.ts';
import { QUAD_SPECS } from '../vehicle/quadSpecs.ts';
import type { PictureSpec } from '../vehicle/vehiclePictures.ts';
import { FOR_SALE, dealAds, sellOffer, colourName, unitIdOf, boughtLabel, type DEFAULT_MARKET_PARAMS, type MarketSpec } from './classifieds.ts';
import { SHED_PIECES } from './shed.ts';
import { sellCondition, type BoughtUnit } from './boughtCondition.ts';
import { MOT_PARAMS, withCertificate } from './mot.ts';
import { ALWAYS_TAKEN } from './secondBigs.ts';

/** An ad on the board, as buying reads it (farm/classifieds.ts). */
interface Ad { specId: string, colour: number, price: number, text: string }
/** A bought vehicle on the way or here, as the market line reads it. */
interface Bought { specId: string, colour: number }
/** A shed piece's id (farm/shed.ts). */
type ShedId = keyof typeof SHED_PIECES;

/** A vehicle, as selling reads it. */
export interface MarketUnit extends BoughtUnit {
  id: string;
  model: string;
  label: string;
  name: string; // (the board's Wanted page lists it by name)
  spec: BoughtUnit['spec'] & PictureSpec & { car?: unknown, owner?: unknown, bodyColor?: number };
  barnFind?: unknown;
  delivering?: unknown;
  collecting?: unknown;
}

/** A vehicle a buyer would take, with its offer and why not if it can't go. */
export interface SaleItem { unit: MarketUnit, specId: string, offer: { price: number, notes: string[] } | null, why: string | null }

/** A van that comes for a deal (visitors/trafficHost.ts): when it is due, and what it promises. */
interface Van { dealDue(): unknown, promise(due: unknown): string }

/** What buying and selling read and set on the game. */
export interface MarketGame {
  farm: { day: number, seeded?: boolean };
  hud: { toast(text: string, seconds: number): void };
  market: {
    purse: number;
    today: { spent: number }; // what the shed's pieces are paid from
    ads: Ad[];
    bought: Bought[];
    sold: string[];
    post(ads: Ad[]): void;
    whyNot(ad: Ad): string | null;
    buy(ad: Ad, day: number, taken: string[], due: unknown): unknown;
    sell(id: string, offer: SaleItem['offer'], ctx: object, day: number, due: unknown): { price: number, due: unknown } | null;
    sellWhyNot(id: string, ctx: object): string | null;
  };
  marketParams: typeof DEFAULT_MARKET_PARAMS;
  marketTalkParams: { buyChance: number, sellChance: number };
  shed: {
    whyNot(id: string, purse: number): string | null;
    buy(id: string, market: MarketGame['market'], day: number): void;
    give(id: string): void;
    take(id: string): void;
    has(id: string, day: number): boolean;
    onTheWay(id: string, day: number): boolean;
    price(id: string): number;
  };
  specsById: Record<string, MarketSpec & { name: string }>;
  stockedIds: string[];
  fleetIds: string[];
  units: MarketUnit[];
  trafficHost: { mover: Van, collector: Van };
  villageHost: { mot?: { log: { valid(id: string, day: number): boolean } } | null };
  notebook: { note(who: object, what: object, how: object): void };
  coinAudio: { chink(loud: number): void };
  classifiedsView: { refresh(): void };
  moneyTin: { refresh(): void };
  shedView: { refresh(): void, setStanding(id: string, on: boolean): void };
  saveFarm?(): boolean;
  saySomethingAboutMoney(situation: string, o: { chance: number }): unknown;
  saySomethingAboutShed(situation: string, o: { piece: string }): unknown;
}

const isShedId = (id: string): id is ShedId => id in SHED_PIECES;

/** The game's side of the market: buying, selling and the shed kit, with what it says and shows. */
export class FarmMarket {
  game: MarketGame;
  random: () => number;

  /** `random` puts up the debug panel's ads, which are any day's, not the seed's. */
  constructor(game: MarketGame, random: () => number) {
    this.game = game;
    this.random = random;
  }

  /** Buys one of the board's ads (classifiedsView.ts): the money goes now, and the mover brings the vehicle later today or it is in the yard tomorrow (#1347). Saved at once, so it is not lost if the tab closes. */
  buyAd(ad: Ad): void {
    const g = this.game;
    if (g.farm.seeded) return g.hud.toast('A seeded game is not kept, so nothing would turn up tomorrow', 3);
    const why = g.market.whyNot(ad);
    if (why) return g.hud.toast(why, 2.5);
    const spec = g.specsById[ad.specId];
    const record = g.market.buy(ad, g.farm.day, [...g.units.map((u) => u.id), ...ALWAYS_TAKEN], g.trafficHost.mover.dealDue()); // its own unit id: the girls' cars at home keep theirs
    g.notebook.note({ name: spec.name }, { kind: 'deal', deal: 'bought', price: ad.price }, { by: 'you', saw: true });
    g.saveFarm?.();
    this.refresh();
    g.hud.toast(`Bought: the ${colourName(ad.colour)} ${boughtLabel(spec)}. ${g.trafficHost.mover.promise(record)}`, 3.5);
    g.coinAudio.chink(0.9);
    g.saySomethingAboutMoney('moneyBought', { chance: g.marketTalkParams.buyChance });
  }

  /** The board and the tin show the money and the ads as they are now. */
  refresh(): void {
    const g = this.game;
    g.classifiedsView.refresh();
    g.moneyTin.refresh();
    g.shedView?.refresh();
  }

  /** Buys a piece of the shed kit from the catalogue (shedView.js): the money goes now and it stands in the barn tomorrow. Saved at once. */
  buyShedPiece(id: string): void {
    const g = this.game;
    if (g.farm.seeded) return g.hud.toast('A seeded game is not kept, so nothing would turn up tomorrow', 3);
    const why = g.shed.whyNot(id, g.market.purse);
    if (why) return g.hud.toast(why, 2.5);
    g.shed.buy(id, g.market, g.farm.day);
    g.saveFarm?.();
    this.refresh();
    if (isShedId(id)) g.hud.toast(`Bought: the ${SHED_PIECES[id].name.toLowerCase()}. It will be in the barn in the morning`, 3.5); // always one: whyNot turned any other away
    g.coinAudio.chink(0.9);
    g.saySomethingAboutShed('shedBought', { piece: id });
  }

  /** Hands a piece over and stands it in the barn at once (the debug panel and the console). */
  giveShedPiece(id: string, on = true): void {
    const g = this.game;
    if (on) g.shed.give(id);
    else g.shed.take(id);
    g.shedView.setStanding(id, on);
    this.refresh();
  }

  /** The vehicles on the farm a buyer would take, each with its offer and why not if it can't go: [{ unit, specId, offer, why }]. */
  sellable(): SaleItem[] {
    const g = this.game;
    const regulars = QUAD_SPECS.map((s) => s.id);
    const ctx = { onFarm: g.stockedIds, regulars, dealt: g.fleetIds }; // the loan quad dealt is on loan (#1438)
    return g.units
      .filter((u) => u.model in FOR_SALE && !u.barnFind && !u.delivering && !u.collecting && !(u.spec.car && u.spec.owner)) // a girl's own car is hers, not ours; one still on the mover's trailer isn't here yet
      .map((unit) => {
        let offer: SaleItem['offer'] = sellOffer(unit.model, sellCondition(unit), g.marketParams); // a non-runner fetches little (#1695)
        if (offer && g.villageHost.mot?.log.valid(unit.id, g.farm.day)) offer = { price: withCertificate(offer.price, true, MOT_PARAMS), notes: [...offer.notes, 'MOT passed'] };
        return { unit, specId: unit.model, offer, why: g.market.sellWhyNot(unit.id, ctx) }; // by unit: of two Bruins, this one (#1343)
      });
  }

  /** Sells a vehicle from the board (classifiedsView.ts): the money now, the vehicle collected later today or in the morning (#1348). Saved at once. */
  sellUnit(item: SaleItem): void {
    const g = this.game;
    if (g.farm.seeded) return g.hud.toast('A seeded game is not kept, so nobody would collect it', 3);
    const done = g.market.sell(item.unit.id, item.offer, { onFarm: g.stockedIds, regulars: QUAD_SPECS.map((s) => s.id), dealt: g.fleetIds }, g.farm.day, g.trafficHost.collector.dealDue()); // the mover comes for it later today, or it goes in the morning (#1348)
    if (!done) return g.hud.toast(item.why ?? 'Nobody wants that', 2.5);
    g.notebook.note(item.unit, { kind: 'deal', deal: 'sold', price: done.price }, { by: 'you', saw: true });
    g.saveFarm?.();
    this.refresh();
    g.hud.toast(`Sold: the ${item.unit.label} for £${done.price}. ${g.trafficHost.collector.promise(done.due)}`, 3.5);
    g.coinAudio.chink(0.9);
    g.saySomethingAboutMoney('moneySold', { chance: g.marketTalkParams.sellChance });
  }

  /** Debug: puts up ads now, whatever the day's dice said (up to three, any model for sale), and redraws the board. */
  debugDealAds(): number {
    const g = this.game;
    const P = { ...g.marketParams, adDayChance: 1, secondAdChance: 1, thirdAdChance: 1 };
    g.market.post(dealAds(createRandom((this.random() * 2 ** 31) >>> 0), { specs: g.specsById, owned: g.market.bought, P }));
    this.refresh();
    return g.market.ads.length;
  }

  debugClearAds(): void {
    this.game.market.ads = [];
    this.refresh();
  }

  debugSetPurse(pounds: number): void {
    this.game.market.purse = Math.max(0, Math.round(pounds));
    this.refresh();
  }

  /** One line about the shed kit, for the debug panel and the console. */
  describeShed(): string {
    const g = this.game;
    const day = g.farm.day;
    return Object.keys(SHED_PIECES).map((id) => `${id}: ${g.shed.has(id, day) ? 'in the barn' : g.shed.onTheWay(id, day) ? 'on the way' : `£${g.shed.price(id)}`}`).join(', ');
  }

  /** One line about the market, for the debug panel and the console. */
  describeMarket(): string {
    const g = this.game;
    const m = g.market;
    const bought = m.bought.map((b) => `${colourName(b.colour)} ${g.specsById[b.specId]?.label ?? b.specId} (${unitIdOf(b)})`).join(', ');
    return `£${m.purse} in the tin${m.sold.length ? `, going in the morning: ${m.sold.join(', ')}` : ''}, ${m.ads.length ? m.ads.map((a) => a.text).join(' | ') : 'no ads today'}${bought ? `; bought: ${bought}` : ''}`;
  }
}
