// The day's jobs and the boards in the barn (#1890, from Game.load): the muck job, the tractor's bale spike and log splitter, the bonfire, the
// field work, the chalkboard and the jobs dealt onto it, the lawns to mow, then the pay for a job done, the neighbours' ads, the money tin, the
// catalogue, the rosettes, the wall calendar and the cork board, and E at each board. Two calls, each where its block was in the load, in the
// order they always ran; what they build goes on the game, where the frame, the save, the chooser and the panel read it. Tested on a
// stand-in game in tests/jobsLoadParts.test.js.

import { stream } from '../core/random.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { jobsFor, MuckLoad, DEFAULT_MUCK_PARAMS, MUCK_PARAM_RANGES, JobBoard, DEFAULT_JOB_BOARD_PARAMS, JOB_BOARD_PARAM_RANGES, availableJobs, feedWanted } from '../world/farmJobs.ts';
import type { TinMarket } from '../world/moneyTinView.ts';
import { JobBoardView, type JobBoardGame, type JobBoardRecords, type JobBoardChallenges } from '../world/jobBoard.ts';
import { FarmJobsHost, type FarmJobsGame } from '../world/farmJobsHost.ts';
import { FieldWorkHost, type FieldWorkGame } from '../world/fieldWorkHost.ts';
import { MuckView } from '../world/muckView.ts';
import { DEFAULT_HAY_PARAMS, STACK_CAPACITY } from '../world/haymaking.ts';
import { sprayWanted } from '../world/spraying.ts';
import { harrowWanted } from '../world/harrowing.ts';
import { MowHost, type MowGame } from '../world/mowHost.ts';
import { MowGrid, DEFAULT_MOW_PARAMS, MOW_PARAM_RANGES, lawnPlots } from '../world/mowing.ts';
import { MowView, type LawnPatch } from '../world/mowView.ts';
import { ClassifiedsView, type ClassifiedsGame, type ClassifiedsMarket } from '../visitors/classifiedsView.ts';
import { MoneyTinView } from '../world/moneyTinView.ts';
import { TrophyShelf, type TrophyShelfGame } from '../world/trophyShelf.ts';
import { WallCalendar, type WallCalendarGame } from '../world/wallCalendar.ts';
import { createSurfaceSampler, type SurfaceWorld } from '../audio/rideEvents.ts';
import { CoinAudio } from '../audio/coinAudio.ts';
import type { SoundHub, Where } from '../audio/soundHub.ts';
import { TractorWorkHost, type TractorWorkGame } from '../items/tractorWorkHost.ts';
import { FEED_BUCKET_PARAM_RANGES } from '../items/feedBucket.ts';
import { FireHost } from '../npc/fireHost.ts';
import { ShedView, type ShedGame } from '../workshop/shedView.ts';
import { PhotoHost, type PhotoGame } from '../photos/photoHost.ts';
import { MarketTalk, DEFAULT_MARKET_TALK_PARAMS, MARKET_TALK_RANGES } from './marketTalk.ts';
import { dealAds, type Ad, type DEFAULT_MARKET_PARAMS, type MarketSpec } from './classifieds.ts';
import { DayEndHost } from './endOfDayHost.ts';
import type { Shed } from './shed.ts';
import type { FarmDate } from '../world/seasons.ts';
import type { Object3D } from 'three';
import { prop } from '../core/saveData.ts';

/** A board you look at and press E on. */
interface Board { proxy: object; prompt(): unknown; open(): void }

interface Jobs {
  jobs: Record<string, { chalk?: string } | undefined>;
  onComplete?: (id: string) => void;
  has(id: string): boolean;
  complete(id: string): boolean; // (the mower ticks its job off, world/mowHost.ts)
  add(id: string, job: unknown): void;
}

/** The game, as the jobs and the boards read it. The fields they make are optional, as they are not there until they have made them. */
interface JobsGame extends PhotoGame, ClassifiedsGame, Omit<JobBoardGame, 'player'> { // the photos are set up here too (photos/photoHost.ts)
  seed: number;
  farmSeed: number;
  farm: { day: number, save?: Record<string, unknown> | null }; // hay, spray, harrow and mowing, read unchecked
  tipTrailer: { tub: Object3D };
  bigs: { unitOf(kind: string): unknown };
  siloRect?: unknown;
  baleRig?: { yard: { countIn(rect: unknown): number } }; // made by the tractor's bale spike, below
  spikeParams?: { balesNeeded: number };
  logStack?: { roomForJob(): boolean, startJob(): void } | null;
  records: JobBoardRecords;
  challenges: JobBoardChallenges;
  market: ClassifiedsMarket & TinMarket & { earn(n: number): void, post(ads: Ad[]): void };
  marketParams: typeof DEFAULT_MARKET_PARAMS;
  specsById: Record<string, MarketSpec>;
  shed: Shed;
  date: FarmDate;
  hud: { toast(text: string, seconds?: number): void };
  feedBucket: { params: object };
  interaction: { add(o: object): void };
  handsFull: boolean;
  units: MowGame['units']; // (the mower among them)
  player: PhotoGame['player'] & JobBoardGame['player'] & { isRiding: boolean };
  world: PhotoGame['world'] & ClassifiedsGame['world'] & JobBoardGame['world'] & TrophyShelfGame['world'] & WallCalendarGame['world'] // the barn's walls, for each thing hung on them
    & SurfaceWorld & { layout: Parameters<typeof lawnPlots>[0], terrain: { lawnPatch: LawnPatch } }; // (the mowing's ground underfoot, audio/rideEvents.ts, its lawns and their stripes)
  audioHub: PhotoGame['audioHub'] & SoundHub & MowGame['audioHub']; // (the coin tin's chink, the mower's latch)
  refreshMarketViews(): void;
  saySomethingAboutMoney(situation: string, o?: { chance?: number }): unknown;
  muckParams?: object;
  muck?: object;
  muckView?: object;
  tractorWork?: { setUpBaleSpike(): void, setUpLogSplitter(): void };
  fireHost?: FireHost;
  fieldWork?: { setUpHay(): void, setUpSpraying(): void, setUpHarrowing(): void };
  farmJobs?: { setUpServiceJob(): void, setUpSnowJob(): void } & MowGame['farmJobs'];
  jobBoardParams?: { feedChance: number };
  jobBoard?: Jobs;
  jobDefs?: object;
  jobBoardView?: Board;
  mowParams?: object;
  mowGrid?: object;
  mowView?: object;
  mow?: object;
  classifiedsView?: Board;
  moneyTin?: Board & { position: unknown };
  coinAudio?: { chink(volume: number): void };
  shedView?: Board;
  marketTalkParams?: { jobPaidChance: number };
  marketTalk?: object;
  trophyShelf?: object;
  wallCalendar?: object;
  photos?: object;
  dayEnd?: DayEndHost;
}
const ASKS = [
  'scene', 'world', 'seed', 'farmSeed', 'farm', 'tipTrailer', 'bigs', 'records', 'challenges', 'market', 'marketParams',
  'specsById', 'shed', 'date', 'audioHub', 'hud', 'feedBucket', 'interaction', 'handsFull', 'units', 'player', 'refreshMarketViews', 'saySomethingAboutMoney',
];
const isJobsGame = (g: object): g is JobsGame => ASKS.every((n) => n in g);
function assertJobsGame(game: object): asserts game is JobsGame {
  if (!isJobsGame(game)) throw new Error('the farm jobs need the farm, the tractor, the market and the interaction');
}
/**
 * The game as everything set up here reads it: the jobs' own reads above, and the tractor's work's, the field work's and the catalogue's
 * interfaces (items/tractorWorkHost.ts, world/fieldWorkHost.ts, workshop/shedView.ts). game.ts hands over the whole game; the stand-in in
 * tests/jobsLoadParts.test.js stubs the tractor's work and the catalogue and lays out no field to work, so it has only what the jobs themselves
 * read, which is all `assertJobsGame` checks.
 */
export type JobsKitGame = JobsGame & TractorWorkGame & ShedGame & FarmJobsGame & FieldWorkGame;
/** What the boards read that the jobs made: there, or the load is out of order. */
const made = <T>(x: T | undefined, what: string): T => {
  if (x === undefined) throw new Error(`the boards need ${what} made first`);
  return x;
};

/** The farm jobs: the chalkboard on the barn door lists today's, and the muck job is forked into the tipping trailer (world/farmJobs.js). */
export function setUpFarmJobs(game: JobsKitGame): void {
  assertJobsGame(game);
  const g = game;
  const muckParams = { ...DEFAULT_MUCK_PARAMS };
  g.muckParams = muckParams;
  g.muck = new MuckLoad(muckParams);
  g.muckView = new MuckView({ scene: g.scene, tub: g.tipTrailer.tub, heightAt: (x: number, z: number) => g.world.heightAt(x, z), random: stream(g.seed, 'muckLoad') });
  const tractorWork: { setUpBaleSpike(): void, setUpLogSplitter(): void } = new TractorWorkHost(g); // the bale spike and the log splitter on the tractor
  g.tractorWork = tractorWork;
  tractorWork.setUpBaleSpike();
  tractorWork.setUpLogSplitter();
  g.fireHost = new FireHost(g); // the bonfire, the brushwood and the girls' sit by it
  const fieldWork: { setUpHay(): void, setUpSpraying(): void, setUpHarrowing(): void } = new FieldWorkHost(g); // spraying, harrowing and making hay
  g.fieldWork = fieldWork;
  const farmJobs = new FarmJobsHost(g); // ticking jobs off the board, the muck, logs, silage and service jobs
  g.farmJobs = farmJobs;
  const params = { ...DEFAULT_JOB_BOARD_PARAMS };
  g.jobBoardParams = params;
  // The silage job needs the tractor, and enough bales still out of the barn for it to be worth asking.
  const save = g.farm.save;
  const hayStacked = Math.max(0, Number(prop(save?.hay, 'stacked') ?? 0)); // Number: what Math.max did to it
  const jobIds: string[] = availableJobs(g.world.layout)
    .filter((id: string) => id !== 'feed') // not drawn from the pool: it is dealt on its own chance below, and goes on top of the day's two
    .filter((id: string) => id !== 'clearSnow') // nor this: it goes on top on a morning under snow (farmJobsHost.setUpSnowJob)
    .filter((id: string) => id !== 'silage' || (!!g.bigs.unitOf('tractor') && !!g.siloRect && made(g.baleRig, 'the bale spike').yard.countIn(g.siloRect) < made(g.spikeParams, 'the bale spike').balesNeeded))
    .filter((id: string) => id !== 'logs' || (!!g.logStack && g.logStack.roomForJob())) // the log job needs the tractor and room on the stack
    .filter((id: string) => id !== 'spray' || sprayWanted(save?.spray, g.farm.day)) // a sprayed field stays off the board for a few days
    .filter((id: string) => id !== 'harrow' || harrowWanted(save?.harrow, g.farm.day)) // and a harrowed one
    .filter((id: string) => id !== 'hay' || (!!g.bigs.unitOf('tractor') && !!g.siloRect && hayStacked + DEFAULT_HAY_PARAMS.balesNeeded <= STACK_CAPACITY)); // the hay needs the tractor and room in the barn
  const defs = jobsFor(g.world.layout); // the chalkboard's words name each job's field on the new farm
  g.jobDefs = defs;
  const board = new JobBoard({ ids: jobIds, random: stream(g.seed, 'jobBoard'), params, jobs: defs });
  g.jobBoard = board;
  if (board.has('logs')) g.logStack?.startJob();
  if (feedWanted(stream(g.farmSeed, 'feedWanted', g.farm.day), params.feedChance)) board.add('feed', defs.feed);
  farmJobs.setUpServiceJob();
  farmJobs.setUpSnowJob();
  g.jobBoardView = new JobBoardView({ game: g, board, records: g.records, challenges: g.challenges });
  fieldWork.setUpHay();
  setUpMowing(g);
  fieldWork.setUpSpraying();
  fieldWork.setUpHarrowing();
}

/** The lawns the ride-on mower cuts and the stripes it leaves (world/mowing.ts, world/mowView.ts), if this farm has lawns. */
function setUpMowing(g: JobsGame): void {
  const plots = lawnPlots(g.world.layout);
  if (!plots.length) return;
  const params = { ...DEFAULT_MOW_PARAMS };
  g.mowParams = params;
  const grid = new MowGrid(plots, params);
  g.mowGrid = grid;
  grid.restore(g.farm.save?.mowing, g.farm.day);
  const view = new MowView({ grid, patch: g.world.terrain.lawnPatch });
  g.mowView = view;
  view.refresh(g.farm.day);
  g.mow = new MowHost(g, { grid, params, surfaceAt: createSurfaceSampler(g.world), view });
  registerTuning(TUNE.world, 'Mowing', params, MOW_PARAM_RANGES);
}

/** Pay for each job ticked off, the neighbours' ads, the money tin, the catalogue, the rosettes, the calendar and the cork board, and E at each board. */
export function setUpPayAndNotices(game: JobsKitGame): void {
  assertJobsGame(game);
  const g = game;
  const board = made(g.jobBoard, 'the job board');
  const jobBoardView = made(g.jobBoardView, "the job board's view");
  // Each farm job ticked off pays (farm/classifieds.ts); the neighbours' ads for vehicles are pinned up on the odd day, on the board beside the chalkboards.
  board.onComplete = (id: string) => {
    g.market.earn(g.marketParams.jobPay);
    g.hud.toast(`+£${g.marketParams.jobPay} for the job: ${(board.jobs[id]?.chalk ?? 'done').replace(/\.$/, '')}. £${g.market.purse.toLocaleString('en-GB')} in the tin`, 4);
    g.refreshMarketViews();
    g.coinAudio?.chink(0.35);
    g.saySomethingAboutMoney('moneyIn', { chance: g.marketTalkParams?.jobPaidChance });
  };
  g.market.post(dealAds(stream(g.farmSeed, 'ads', g.farm.day), { specs: g.specsById, owned: g.market.bought, P: g.marketParams }));
  const classifieds: Board = new ClassifiedsView({ game: g, market: g.market });
  g.classifiedsView = classifieds;
  // The money tin on its shelf in the barn's corner, its coin chink, and when the girls remark on the money (farm/marketTalk.ts).
  const tin: Board & { position: Where } = new MoneyTinView({ game: g, market: g.market });
  g.moneyTin = tin;
  g.coinAudio = new CoinAudio(g.audioHub, stream(g.seed, 'tinCoinSound'), tin.position);
  const shedView: Board = new ShedView({ game: g, shed: g.shed, market: g.market }); // the catalogue under the board, and what it has bought
  g.shedView = shedView;
  const talkParams = { ...DEFAULT_MARKET_TALK_PARAMS };
  g.marketTalkParams = talkParams;
  registerTuning(TUNE.items, 'Money talk', talkParams, MARKET_TALK_RANGES);
  g.marketTalk = new MarketTalk(talkParams);
  g.trophyShelf = new TrophyShelf({ game: g }); // under the calendar: a rosette for each show placed at (farm/showDay.ts)
  g.wallCalendar = new WallCalendar({ game: g, date: g.date }); // beside the jobs board: the days crossed off
  g.photos = new PhotoHost(g); // the camera key and the cork board by the barn's desk (photos/)
  g.dayEnd = new DayEndHost(g); // calling it a day at the wall calendar, the show, the card and the fade
  registerTuning(TUNE.items, 'Muck job', made(g.muckParams, 'the muck job'), MUCK_PARAM_RANGES);
  registerTuning(TUNE.items, 'Job board', made(g.jobBoardParams, "the job board's tuning"), JOB_BOARD_PARAM_RANGES);
  registerTuning(TUNE.items, 'Feed bucket', g.feedBucket.params, FEED_BUCKET_PARAM_RANGES);
  const paper = (target: object, item: { prompt(): unknown, open(): void }, priority?: number): void =>
    g.interaction.add({
      target,
      ...(priority === undefined ? {} : { priority }),
      isAvailable: () => !g.handsFull && !g.player.isRiding,
      prompt: () => item.prompt(),
      feedback: 'paper',
      interact: () => item.open(),
    });
  paper(jobBoardView.proxy, jobBoardView);
  paper(tin.proxy, tin);
  paper(shedView.proxy, shedView, 1); // it lies on the bench, whose box would otherwise be hit first
  paper(classifieds.proxy, classifieds);
}
