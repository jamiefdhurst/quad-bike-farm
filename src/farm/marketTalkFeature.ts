// The money talk (#1890, from game.ts): the remarks that come from the state of things, not a moment: an ad on the board, the tin low or full,
// a bought vehicle turned up (marketTalk.ts). The talk, its numbers and the tin are made in Game.load after the feature list is set up, as a job
// paid and a deal remark on them too, so they are read from the game each frame. Tested on a stand-in game in tests/habitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { arrivalSpoken } from './marketTalk.ts';
import { unitIdOf, type Bought } from './classifieds.ts';
import { isProject } from './boughtCondition.ts';
import { isBrandNew } from '../vehicle/pristine.ts';
import type { HabitGirl, Point } from '../npc/habitGame.ts';

interface TalkUnit { id: string; quad: { position: Point }; spec?: { project?: unknown } }
interface MarketTalkGame {
  companions: HabitGirl[];
  player: { position: Point };
  market: { purse: number; ads: unknown[]; arrivals(day: number): Bought[] };
  farm: { day: number };
  units: TalkUnit[];
  /** these three are made later in the load than the list is set up */
  marketTalkParams?: { arrivedRange: number };
  marketTalk?: { update(dt: number, ctx: object): string | null; said(kind: string): void; saidAds(ads: unknown[]): void };
  moneyTin?: { position: Point };
  saySomethingAboutMoney(kind: string, o: { at: Point, within: number }): unknown;
}
const isMarketTalkGame = (g: object): g is MarketTalkGame => ['companions', 'player', 'market', 'farm', 'units', 'saySomethingAboutMoney'].every((n) => n in g);

export class MoneyTalk {
  game: MarketTalkGame;

  constructor(game: MarketTalkGame) {
    this.game = game;
  }

  update(dt: number): void {
    const { companions, player, market, farm, units, marketTalkParams: p, marketTalk, moneyTin } = this.game;
    if (!p || !marketTalk || !moneyTin) return;
    const free = companions.filter((c) => c.availability().canRemark);
    const you = player.position;
    const arrived = market.arrivals(farm.day).map((b) => units.find((u) => u.id === unitIdOf(b))).filter((u) => !!u);
    const near = arrived.filter((u) => free.some((c) => c.root.position.distanceTo(u.quad.position) < p.arrivedRange)); // a girl by it
    const kind = marketTalk.update(dt, {
      atTin: you.distanceTo(moneyTin.position), girlNear: free.some((c) => c.root.position.distanceTo(you) < 15),
      purse: market.purse, ads: market.ads,
      arrivals: arrived.length, arrivalGirlNear: near.length > 0,
      brandNewGirlNear: near.some(isBrandNew), projectGirlNear: near.some(isProject), // a brand-new one (#1694) or a project (#1695)
    });
    if (!kind) return;
    const spoken: TalkUnit | null | undefined = arrivalSpoken(kind, near, isBrandNew, isProject);
    const at = spoken?.quad.position ?? you;
    const girl = this.game.saySomethingAboutMoney(kind, { at, within: at === you ? 15 : p.arrivedRange });
    if (!girl) return;
    if (kind === 'moneyAd') marketTalk.saidAds(market.ads);
    else marketTalk.said(kind);
  }
}

// On the feature list (src/features.ts): every frame.
export const marketTalkFeature = defineFeature({
  name: 'updateMarketTalk',
  stage: 'girls: village',
  tier: 'tenth',
  why: 'talk',
  needs: ['companions', 'farm', 'market', 'marketTalk', 'marketTalkParams', 'moneyTin', 'player', 'saySomethingAboutMoney', 'units'],
  setup: (game) => {
    if (!isMarketTalkGame(game)) throw new Error('updateMarketTalk needs the girls, the market and the vehicles');
    return new MoneyTalk(game);
  },
  update: (host, frame) => host.update(frame.dt),
});
