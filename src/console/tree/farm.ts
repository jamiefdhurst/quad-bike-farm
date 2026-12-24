// The console tree's branches for the farm jobs, the animals' feed, the bonfire and asking the girls for a race. A file for each area
// (#1886); gameTree.ts puts them together.

import { tinLevel, ledgerText, FOR_SALE } from '../../farm/classifieds.ts';
import { debugBuy, type BuyGame } from '../../farm/secondBigs.ts';
import { setAllRadios, type RadiosGame } from '../../vehicle/radiosHost.ts';
import { debugAnimals, type FeedingGame } from '../../items/feedingHost.ts';
import { group, type GroupNode } from '../shell.ts';
import { num, ro, flag, text, choice } from './values.ts';
import type { TreeContext } from './context.ts';
import { scrapBinBranch, type ScrapTreeGame } from './barn.ts';
import { needs } from '../../core/needs.ts';
import { stream } from '../../core/random.ts';
import { courseOrder, describeYourRun } from '../../npc/coneCourse.ts';
import type { ClimbRun, Gate } from '../../npc/hillClimb.ts';

type Describes = { describe(): unknown };
/** A field job that may not be on this farm: its line for the console, and whether it is done. */
type FieldJob = Describes & { done: boolean };
/** A race the girls run: who is on it and how far, or you asked for. */
interface Race { active: boolean, girl: unknown, phase: unknown, youArmed: boolean }
/** A unit on the board to sell: what it is, and why it can't go if it can't. */
interface Sellable { unit: { model: string }, why?: unknown }

/** The game as the farm's branches read it. */
export interface FarmTreeGame extends BuyGame, RadiosGame, FeedingGame, ScrapTreeGame {
  seed: number;
  audioHub: RadiosGame['audioHub'] & FeedingGame['audioHub'];
  radioUnits(): (ReturnType<RadiosGame['radioUnits']>[number] & { quad: { radio: { on: boolean } | null } })[]; // each has one
  muck: { load: number, laid: number, done: boolean };
  farmJobs: FeedingGame['farmJobs'] & {
    debugSetMuck(v: number): unknown, debugFinishMuck(): unknown, debugFinishSilage(): unknown, debugFinishLogs(): unknown, describeSnowJob(): unknown,
  };
  farmAnimals: NonNullable<FeedingGame['farmAnimals']> & { hunger: { hens: number, pig: number } };
  feedBucket: NonNullable<FeedingGame['feedBucket']> & { feed: number, setFeed(v: number): unknown };
  jobBoard: FeedingGame['jobBoard'] & { lines(): { done: boolean, text: string }[] };
  bonfire: { state: unknown, piled: unknown, intensity: number, burning: boolean, putOut(): unknown };
  keyBoard: Describes;
  toolBoard: Describes & { debugOpen(open: boolean): unknown };
  bench: { manual: (Describes & { guide: boolean, setGuide(on: boolean): unknown }) | null, hand: Describes } & ScrapTreeGame['bench']; // the manual is made with the bench
  toolbox: { open: number };
  yardPick: Describes & { glowOn: boolean };
  hutHost: Describes & { stove: { burning: boolean }, debugLight(): unknown, debugPutOut(): unknown, door: { isOpen: boolean }, debugDoor(open: boolean): unknown };
  fireHost: { debugLight(): unknown };
  hay?: (Describes & { stacked: number }) | null;
  hayLoading: Describes;
  spray?: (FieldJob & { tank: number, boomWant: boolean }) | null;
  harrow?: (FieldJob & { downWant: boolean }) | null;
  fieldWork: {
    debugSpray(what: string): unknown, debugHarrow(what: string): unknown, debugHayTracksClear(): unknown, debugHayStage(stage: string): unknown,
  };
  mowGrid?: { describe(day: number): unknown, done(day: number): boolean } | null;
  mow: { finishNow(): unknown, growBack(): unknown };
  grassTracks?: (Describes & { live: number }) | null; // how many tracks are pressed in
  splitterFitted: boolean;
  logStack?: { count: number } | null;
  tractorWork: { fitSplitter(on: boolean): unknown };
  splitterParams: { capacity: number };
  stackView: { set(count: number): unknown };
  baleRig: { lift: { lift: number } };
  serviceJob?: { name: string, kinds: string[], left: Set<unknown> } | null;
  farmMarket: {
    debugSetPurse(v: number): unknown, describeMarket(): unknown, debugDealAds(): unknown, debugClearAds(): unknown, describeShed(): unknown,
    giveShedPiece(piece: string, on: boolean): unknown,
  };
  trafficHost: { mover: { dealDue(): number | null, status: unknown }, collector: { status: unknown } };
  sellable(): Sellable[];
  sellUnit(item: Sellable): unknown;
  shed: { has(piece: string, day: number): boolean };
  shedView: { pitHost: Describes & { cover: { covered: number }, setCovered(v: number): unknown } };
  records: { lines(): { label: string, text: string }[] };
  describeChallenges(): unknown;
  coldRun: { active: boolean };
  startColdStart(): unknown;
  lineUpNow(): { score: number, inBays: number, ok: boolean, why: unknown };
  judgeLineUp(): unknown;
  farmText(): unknown;
  dayEnd: { describeShow(): unknown, storyNow(): string[], now(): { text: unknown } };
  isShowToday(): boolean;
  showForced: boolean;
  briefing: { active: boolean, skip(): unknown };
  startBriefing(): unknown;
  earlier: { describe(events: unknown): unknown };
  dayEvents: { list: unknown };
  describeGoingHome(): unknown;
  askNow(kind: string): string[];
  lastAsk: unknown;
  coneCourse: Race & { runs: Record<string, ClimbRun | undefined>, gates: Gate[] };
  coneField: { downCount: number, cones: unknown[] };
  hillClimb: Race;
  askForCones(): unknown;
}

export function farmBranches({ g }: Pick<TreeContext<FarmTreeGame>, 'g'>): { farm: GroupNode } {
  const buyLuck = stream(g.seed, 'consoleBuy'); // the ad each buy is made from
  const farm = group(() => ({
    muck: num(() => g.muck.load, (v) => g.farmJobs.debugSetMuck(v), 0, 1, '', 'muck in the tipping trailer'),
    laid: ro(() => g.muck.laid, '', 'patches laid on the stubble this job'),
    hensHunger: num(() => g.farmAnimals.hunger.hens, (v) => (g.farmAnimals.hunger.hens = Math.max(0, Math.min(1, v))), 0, 1, '', 'how hungry the hens are, 0 fed to 1 starving'),
    pigHunger: num(() => g.farmAnimals.hunger.pig, (v) => (g.farmAnimals.hunger.pig = Math.max(0, Math.min(1, v))), 0, 1, '', 'how hungry the pig is, 0 fed to 1 starving'),
    pigTrough: num(() => g.farmAnimals.troughFeed, (v) => (g.farmAnimals.troughFeed = Math.max(0, Math.min(1, v))), 0, 1, '', 'feed in the pig\'s trough, 0 empty to 1 a whole feed; with any in it she goes to it and eats it down (#1399)'),
    feedBucket: num(() => g.feedBucket.feed, (v) => g.feedBucket.setFeed(v), 0, 1, '', 'feed in the bucket, 0 empty to 1 full'),
    feedJob: flag(() => g.jobBoard.has('feed'), (v) => v && debugAnimals(g, 'job'), 'the feeding job is on the board (setting it puts it there)'),
    hensScatter: flag(() => false, (v) => v && debugAnimals(g, 'scatter'), 'set to true: the hens scatter'),
    pigAwake: flag(() => g.farmAnimals.pig.mode !== 'rest', (v) => v && debugAnimals(g, 'wake'), 'the pig is up (setting it true wakes her to root about, snorting)'),
    muckDone: flag(() => g.muck.done, (v) => v && g.farmJobs.debugFinishMuck(), 'the muck job is done (ticks the board)'),
    bonfire: text(() => `${g.bonfire.state}, ${g.bonfire.piled} on the pile, ${Math.round(g.bonfire.intensity * 100)}% blaze`, 'the bonfire (world/bonfire.js)'),
    radios: flag(() => g.radioUnits().some((u) => needs(u.quad.radio, 'its radio').on), (v) => setAllRadios(g, v), 'every radio in the Tor, the Crag and the cars: set on or off together'),
    keys: text(() => g.keyBoard.describe(), 'where each farm vehicle\'s key and spare is (workshop/keyBoard.ts); the key command moves them'),
    tools: text(() => g.toolBoard.describe(), 'where each tool in the kit is: the toolbox, the board over the bench, your hands, lying, or with Jess (workshop/toolBoard.ts, #517); the tool command moves them'),
    manual: text(() => needs(g.bench.manual, 'the workshop manual').describe(), 'the workshop manual on the bench: the page it is open at, who turned it there, and the steps on the card (workshop/manualHost.ts, #221); the manual command turns it'),
    manualSteps: flag(() => needs(g.bench.manual, 'the workshop manual').guide, (v) => needs(g.bench.manual, 'the workshop manual').setGuide(v), 'the steps on the bench card and on a job by hand: off, the workshop manual is the only place they are (#221)'),
    handJob: text(() => g.bench.hand.describe(), 'the job done by hand on the vehicle at the bench, and its step (workshop/handJobHost.ts, #220); the byhand command starts one'),
    toolboxOpen: flag(() => g.toolbox.open > 0.5, (v) => g.toolBoard.debugOpen(v), 'the toolbox stands open on its trays (setting it opens it where it stands)'),
    yardJobs: text(() => g.yardPick.describe(), "the vehicle by the open toolbox and the toolbox's jobs on each of its parts (workshop/yardPick.ts, #1616); scene yardToolbox sets one up"),
    yardGlow: flag(() => g.yardPick.glowOn, (v) => (g.yardPick.glowOn = v), "the parts the open toolbox has a job on glow (workshop/yardPick.ts, #1870); off, none does. How strongly: glow in the Toolbox in the yard tuning"),
    hut: text(() => g.hutHost.describe(), "the shepherd's hut stove and kettle (world/hut.js)"),
    hutLit: flag(() => g.hutHost.stove.burning, (v) => (v ? g.hutHost.debugLight() : g.hutHost.debugPutOut()), "the hut's stove is lit (setting it lights it at full heat with the kettle boiled)"),
    hutDoorOpen: flag(() => g.hutHost.door.isOpen, (v) => g.hutHost.debugDoor(v), "the hut's door is open (setting it swings it, as a girl would)"),
    bonfireLit: flag(() => g.bonfire.burning, (v) => (v ? g.fireHost.debugLight() : g.bonfire.putOut()), 'the bonfire is lit (setting it builds the pile and lights it)'),
    hay: text(() => (g.hay ? `${g.hay.describe()}; ${g.hayLoading.describe()}` : 'no hay patch on this farm'), 'the hay job (world/haymaking.js): its stage, bales and who is loading'),
    spray: text(() => (g.spray ? g.spray.describe() : 'no spray field on this farm'), 'the spraying job (world/spraying.ts): its stage, coverage, tank and boom'),
    sprayTank: num(() => g.spray?.tank ?? 0, (v) => g.spray && (g.spray.tank = Math.max(0, Math.min(1, v))), 0, 1, '', 'the sprayer tank, 0 empty to 1 full'),
    sprayBoom: flag(() => !!g.spray?.boomWant, (v) => g.fieldWork.debugSpray(v ? 'out' : 'in'), 'the sprayer boom is folded out'),
    sprayDone: flag(() => g.spray?.done ?? false, (v) => g.fieldWork.debugSpray(v ? 'done' : 'clear'), 'the field is sprayed (setting it ticks the board; clearing makes it need spraying again)'),
    harrow: text(() => (g.harrow ? g.harrow.describe() : 'no harrow field on this farm'), 'the harrowing job (world/harrowing.js): its stage, how much is combed and the tines'),
    harrowTines: flag(() => !!g.harrow?.downWant, (v) => g.fieldWork.debugHarrow(v ? 'down' : 'up'), 'the harrows\' tines are down on the ground'),
    harrowed: flag(() => g.harrow?.done ?? false, (v) => g.fieldWork.debugHarrow(v ? 'done' : 'clear'), 'the field is harrowed (setting it ticks the board; clearing makes it need harrowing again)'),
    mowing: text(() => (g.mowGrid ? g.mowGrid.describe(g.farm.day) : 'no lawns on this farm'), 'the mowing job (world/mowing.ts): how much of the lawns is cut today'),
    mowed: flag(() => !!g.mowGrid && g.mowGrid.done(g.farm.day), (v) => g.mowGrid && (v ? g.mow.finishNow() : g.mow.growBack()), 'the lawns are mown (setting it cuts both and ticks the board; clearing lets them grow back)'),
    hayTracks: text(() => g.grassTracks?.describe() ?? 'no hay patch on this farm', 'the lines wheels have pressed in the long grass (world/grassTracks.js)'),
    hayTracksLifted: flag(() => !g.grassTracks?.live, (v) => v && g.fieldWork.debugHayTracksClear(), 'the grass in the hay patch is standing (setting it to true lifts every track at once)'),
    hayStacked: ro(() => g.hay?.stacked ?? 0, '', 'hay bales stacked in the Dutch barn (kept from day to day)'),
    hayDone: flag(() => g.jobBoard.finished.has('hay'), (v) => v && g.fieldWork.debugHayStage('done'), 'the hay job is done (ticks the board)'),
    silageDone: flag(() => g.jobBoard.finished.has('silage'), (v) => v && g.farmJobs.debugFinishSilage(), 'the silage job is done (ticks the board)'),
    splitter: flag(() => !!g.splitterFitted, (v) => g.logStack && g.tractorWork.fitSplitter(!!v), 'the log splitter is fitted on the tractor in place of the bale spike'),
    logsStacked: num(() => g.logStack?.count ?? 0, (v) => g.logStack && (g.logStack.count = Math.max(0, Math.min(g.splitterParams.capacity, Math.round(v))), g.stackView.set(g.logStack.count)), 0, 120, '', 'logs on the stack at the wood (kept from day to day)'),
    logsDone: flag(() => g.jobBoard.finished.has('logs'), (v) => v && g.farmJobs.debugFinishLogs(), 'the log job is done (ticks the board)'),
    spikeLift: num(() => g.baleRig.lift.lift, (v) => { g.baleRig.lift.lift = Math.max(0, Math.min(1, v)); }, 0, 1, '', 'the bale spike arms, 0 down to 1 up'),
    snowJob: text(() => g.farmJobs.describeSnowJob(), 'clearing the snow off the yard and the drive (#1346): the share cleared, read from the grid, and whether the job is on (`job snow board` puts it up)'),
    service: text(() => (g.serviceJob ? `${g.serviceJob.name}: ${g.serviceJob.kinds.join(', ')} (${g.serviceJob.left.size} left)` : 'no service job on the board'), 'the service job on the barn board'),
    purse: num(() => g.market.purse, (v) => g.farmMarket.debugSetPurse(v), 0, 100000, '£', 'money in the tin, for second-hand buying'),
    tin: text(() => `£${g.market.purse} in the tin (${['a coin or two', 'change', 'stacks of coins', 'bundles of notes', 'notes over the rim'][tinLevel(g.market.purse)]}); ${g.market.ledger.length ? g.market.ledger.map(ledgerText).join('; ') : 'no deals yet'}`, 'what is in the money tin and the last few deals'),
    market: text(() => g.farmMarket.describeMarket(), 'the ads on the barn board and what you have bought (farm/classifieds.ts)'),
    ads: flag(() => g.market.ads.length > 0, (v) => (v ? g.farmMarket.debugDealAds() : g.farmMarket.debugClearAds()), 'there are ads on the barn board (setting it puts some up, or takes them down)'),
    buy: choice(Object.keys(FOR_SALE), () => g.market.bought.at(-1)?.specId ?? 'none', (v) => debugBuy(g, v, buyLuck), 'buy one of a model now, as from the board, a second if the farm has one (#1343); the mover brings it later today, or it is here when the next day loads (mover bring sets her off now)'),
    delivery: text(() => g.trafficHost.mover.status, 'the vehicle mover (#1347): what she is bringing and where she is, or when the next is due (mover bring sets her off now)'),
    sell: choice(Object.keys(FOR_SALE), () => g.market.collections.at(-1)?.id ?? 'none', (v) => { const item = g.sellable().find((x) => x.unit.model === v && !x.why); if (item) g.sellUnit(item); }, 'sell one of a model on the farm now, as from the board (#1348): the mover collects it later today (mover collect sets her off now), or it goes in the morning'),
    collection: text(() => g.trafficHost.collector.status, 'the vehicle mover collecting what you sold (#1348): what she has come for, where she is with it and what she is waiting for, or when she is due (mover collect sets her off now)'),
    shed: text(() => g.farmMarket.describeShed(), 'the shed kit in the barn: what is standing, what is on the way (farm/shed.ts)'),
    compressor: flag(() => g.shed.has('compressor', g.farm.day), (v) => g.farmMarket.giveShedPiece('compressor', v), 'the compressor is in the barn (setting it stands it there at once, or takes it away)'),
    washer: flag(() => g.shed.has('washer', g.farm.day), (v) => g.farmMarket.giveShedPiece('washer', v), 'the parts washer is in the barn (setting it stands it there at once, or takes it away)'),
    pit: flag(() => g.shed.has('pit', g.farm.day), (v) => g.farmMarket.giveShedPiece('pit', v), 'the inspection pit is in the big bay (setting it opens it at once, or fills it in)'),
    pitCover: num(() => g.shedView.pitHost.cover.covered, (v) => g.shedView.pitHost.setCovered(v), 0, 4, 'm', 'how much of the inspection pit its cover is over, from the drum end (#329): 0 wound right back, 3.98 right over'),
    pitState: text(() => g.shedView.pitHost.describe(), 'the inspection pit: its cover, who is down in it and what is over it'),
    board: text(() => g.jobBoard.lines().map((l) => `${l.done ? '[x]' : '[ ]'} ${l.text}`).join('; ') || 'nothing on', "today's jobs on the barn door"),
    records: text(() => g.records.lines().map((l) => `${l.label}: ${l.text}`).join('; '), 'the bests on the barn board'),
    challenges: text(() => g.describeChallenges(), 'the chalkboard challenges: the bests, and the cold-start clock'),
    coldStart: flag(() => g.coldRun.active, (v) => (v !== g.coldRun.active ? g.startColdStart() : null), 'the cold-start clock is running (setting it starts it, or calls it off)'),
    lineUp: text(() => { const r = g.lineUpNow(); return `${r.score} / 100 with ${r.inBays} in the bays${r.ok ? '' : ` (${r.why})`}`; }, 'how the quads stand in the yard bays now, without putting it on the board'),
    judgeLineUp: flag(() => false, (v) => v && g.judgeLineUp(), 'judge the line-up now and put it on the board'),
    day: text(() => g.farmText(), 'the farm that remembers: which day it is and when it last saved (the save command does the rest)'),
    show: text(() => g.dayEnd.describeShow(), 'the farm show on the last Sunday of a month (farm/showDay.ts): today, and the rosettes won'),
    showday: flag(() => g.isShowToday(), (v) => (g.showForced = v), 'make today show day (call it a day at the calendar to be judged; the last quad you rode is the entry)'),
    briefing: flag(() => g.briefing.active, (v) => (v ? g.startBriefing() : g.briefing.skip()), "Amy's briefing of the day (npc/briefing.ts): setting it on starts it at once, off cuts it short"),
    earlier: text(() => g.earlier.describe(g.dayEvents.list), 'what the girls would bring up from earlier in the day, and when (npc/earlier.ts)'),
    story: text(() => g.dayEnd.storyNow().join(' '), "the day's story as it would read on the end-of-day card now (farm/dayStory.ts)"),
    goinghome: text(() => g.describeGoingHome(), 'the girls going home when you call it a day (npc/goingHome.ts): who is walking to her car, driving off or gone (save home sends them now)'),
    calendar: text(() => g.dayEnd.now().text, 'what the barn calendar says about calling it a day (save day does it at once)'),
    ask: group(() => ({
      race: text(() => g.askNow('race').join('; ') || 'nothing in the way', 'what would stop asking for the lap race working now'),
      drag: text(() => g.askNow('drag').join('; ') || 'nothing in the way', 'what would stop asking for the drag race working now'),
      climb: text(() => g.askNow('climb').join('; ') || 'nothing in the way', 'what would stop asking for the hill climb working now'),
      cones: text(() => g.askNow('cones').join('; ') || 'nothing in the way', 'what would stop asking for the cone course working now'),
      last: text(() => g.lastAsk ?? 'none', 'why the last ask came to nothing'),
    }), 'asking the girls for a race, a drag run or the climb'),
    cones: text(() => `${g.coneCourse.active ? `${g.coneCourse.girl} (${g.coneCourse.phase})` : g.coneCourse.youArmed ? 'you are asked for' : 'idle'}; ${g.coneField.downCount} of ${g.coneField.cones.length} cones down`, 'the cone course'),
    coneRun: group(() => ({
      ask: flag(() => g.coneCourse.youArmed, (v) => v && g.askForCones(), 'set to true: ask to be timed round the cone course now, as your wheel at its start does (the clock runs when you ride through the START cones)'),
      clock: text(() => describeYourRun(g.coneCourse.runs.you, g.coneCourse.youArmed), 'your run round the cone course: its clock, the cones down and the gates missed, and the time with them'),
      order: text(() => courseOrder(g.coneCourse.gates, g.coneCourse.runs.you), 'the order the cone course is ridden in, and the next gate of your run'),
    }), 'your timed run round the cone course (#831)'),
    climb: text(() => (g.hillClimb.active ? `${g.hillClimb.girl} (${g.hillClimb.phase})` : g.hillClimb.youArmed ? 'you are asked for' : 'idle'), 'the hill climb'),
    scrapBin: scrapBinBranch(g),
  }), 'farm jobs');

  return { farm };
}
