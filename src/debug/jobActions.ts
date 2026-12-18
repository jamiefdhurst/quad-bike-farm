// The farm's jobs and what you can do to each, shared by the debug panel's Jobs folder (a button each) and the console (`job hay cut`),
// so both call the same game methods. A job is listed only when this farm has it. A label is a plain action: no ": " in it, because
// the panel cuts a button's text there (buttonText.ts) and the rest would be left as a tooltip.

import { debugAnimals, type FeedingGame } from '../items/feedingHost.ts';
import type { BedWoodTrailer, TipWoodTrailer, WoodOnTrailers } from '../items/woodOnTrailers.ts';

/** Something you can do to a job. */
export interface JobAction {
  verb: string; // what the console calls it
  label: string; // the panel's button text
  run: () => unknown; // does it; may return a sentence saying what happened (or why it could not)
}

/** A job on this farm. */
export interface Job {
  id: string; // what the console calls it
  name: string; // how the panel and `job` name it
  describe: () => string; // its stage, as the panel's row shows it
  actions: JobAction[];
}

/** Something with a line saying where it has got to. */
interface Describes { describe(): string }
/** A field job's host, as its buttons work it. */
interface Tractorish { wood: { count: number } }

/** The game as the jobs' buttons read it, the animals' among them (items/feedingHost.ts). */
export type JobsGame = FeedingGame & JobsOwnGame;

/** What the jobs' buttons read past what the animals' do. */
interface JobsOwnGame {
  muck: { load: number, laid: number, done: boolean };
  farmJobs: {
    debugFillMuck(): unknown; debugFinishMuck(): unknown; debugResetMuck(): unknown; debugFinishSilage(): unknown; debugFinishLogs(): unknown;
    describeSnowJob(): string; putUpSnowJob(): unknown; debugFinishSnow(): unknown; debugFinishService(): unknown;
  };
  hay?: Describes | null;
  hayLoading: Describes;
  fieldWork: {
    debugHayStage(stage: string): unknown; debugHayRegrow(): unknown; debugHayTracksClear(): unknown; debugHayEmptyStack(): unknown;
    debugSpray(verb: string): unknown; debugHarrow(verb: string): unknown;
  };
  mowGrid?: { describe(day: number): string } | null;
  farm: { day: number };
  mow: { cutAll(): unknown, growBack(): unknown, finishNow(): unknown };
  spray?: Describes | null;
  harrow?: Describes | null;
  jobBoard: { finished: Set<string>, has(id: string): boolean };
  baleRig: { held?: { id: string } | null, reset(): unknown };
  logStack?: { count: number } | null;
  splitterFitted: boolean;
  splitter: { ram: number, loaded: unknown };
  splitterParams: { capacity: number };
  tipTrailer: Tractorish & TipWoodTrailer;
  trailer: Tractorish & BedWoodTrailer;
  tractorWork: { fitSplitter(on: boolean): unknown, debugResetLogs(): unknown };
  woodOnTrailers: Pick<WoodOnTrailers, 'debugFill' | 'blocked'>;
  bonfire: { state: string, piled: number, intensity: number, damp: unknown, putOut(): unknown };
  bonfireParams: { heapsNeeded: number };
  fireHost: { debugLight(): unknown, debugReset(): unknown };
  hutHost?: (Describes & { debugLight(): unknown, debugPutOut(): unknown, debugDoor(open: boolean): unknown, door: { isOpen: boolean } }) | null;
  farmAnimals: { hunger: { hens: number, pig: number } };
  feedBucket: { feed: number };
  snowClear?: unknown;
  serviceJob?: { name: string, kinds: string[], left: { size: number } } | null;
  villageHost?: { mot?: (Describes & { debugTest(): unknown, why(): string | null | undefined, debugForget(): unknown }) | null } | null;
  photos: { modeActive: boolean, hudHidden: boolean, girlsPosing: boolean, press(): unknown, toggleMode(): unknown, clear(): unknown };
}

/** The farm's jobs, and finding one by its id. `g` is the game (the console's host hands it its own type of it). */
export function jobActions(g: JobsGame): { jobs: Job[], find: (id: unknown) => Job | undefined } {
  const a = (verb: string, label: string, run: () => unknown): JobAction => ({ verb, label, run });
  const jobs: Job[] = [];
  const add = (id: string, name: string, describe: () => string, actions: JobAction[]): number => jobs.push({ id, name, describe, actions });

  add('muck', 'Muck out', () => `${Math.round(g.muck.load * 100)}% in the tub, ${g.muck.laid} patches laid on the stubble${g.muck.done ? ', done' : ''}`, [
    a('fill', 'Fill the trailer with muck', () => g.farmJobs.debugFillMuck()),
    a('done', 'Muck job done now', () => g.farmJobs.debugFinishMuck()),
    a('reset', 'Empty the tub and clear the ground', () => g.farmJobs.debugResetMuck()),
  ]);

  if (g.hay) {
    const hay = g.hay;
    const stages = ['cut', 'bale', 'load', 'stack', 'done'].map((stage) => a(stage, `Jump the hay job to the ${stage} stage`, () => g.fieldWork.debugHayStage(stage)));
    add('hay', 'Make hay', () => `${hay.describe()}; ${g.hayLoading.describe()}`, [
      ...stages,
      a('regrow', 'Let the cut hay patch grow back', () => g.fieldWork.debugHayRegrow()),
      a('lift-tracks', 'Lift the tracks in the long grass', () => g.fieldWork.debugHayTracksClear()),
      a('empty-stack', 'Empty the hay stack in the Dutch barn', () => g.fieldWork.debugHayEmptyStack()),
    ]);
  }

  const mowGrid = g.mowGrid;
  if (mowGrid) {
    add('mow', 'Mow the lawns', () => mowGrid.describe(g.farm.day), [
      a('cut', 'Cut both lawns now', () => g.mow.cutAll()),
      a('regrow', 'Let the lawns grow back', () => g.mow.growBack()),
      a('done', 'Mowing job done now', () => g.mow.finishNow()),
    ]);
  }

  const sprayer = g.spray;
  if (sprayer) {
    const spray = (verb: string, label: string): JobAction => a(verb, label, () => g.fieldWork.debugSpray(verb));
    add('spray', 'Spray the field', () => sprayer.describe(), [
      a('boom-out', 'Fold the sprayer boom out', () => g.fieldWork.debugSpray('out')),
      a('boom-in', 'Fold the sprayer boom in', () => g.fieldWork.debugSpray('in')),
      spray('empty', 'Empty the sprayer tank'),
      spray('fill', 'Fill the sprayer tank'),
      spray('half', 'Spray half of what the job needs'),
      spray('done', 'Finish the spraying job now'),
      spray('clear', 'Clear the field to spray it again'),
    ]);
  }

  const harrows = g.harrow;
  if (harrows) {
    const harrow = (verb: string, label: string): JobAction => a(verb, label, () => g.fieldWork.debugHarrow(verb));
    add('harrow', 'Harrow the field', () => harrows.describe(), [
      harrow('down', 'Lower the harrows\' tines'),
      harrow('up', 'Lift the harrows\' tines'),
      harrow('half', 'Harrow half of what the job needs'),
      harrow('done', 'Finish the harrowing job now'),
      harrow('clear', 'Clear the field to harrow it again'),
    ]);
  }

  add('silage', 'Silage to the Dutch barn', () => `${g.jobBoard.finished.has('silage') ? 'done' : g.jobBoard.has('silage') ? 'on the board' : 'not on the board'}; on the spike: ${g.baleRig.held?.id ?? 'nothing'}`, [
    a('done', 'Silage job done now', () => g.farmJobs.debugFinishSilage()),
    a('reset', 'Put the silage bales back', () => g.baleRig.reset()),
  ]);

  const logStack = g.logStack;
  if (logStack) {
    add('logs', 'Split and stack logs', () => `${g.splitterFitted ? 'splitter fitted' : 'splitter not fitted'}, ram ${Math.round(g.splitter.ram * 100)}%, ${g.splitter.loaded ? 'a round on the beam' : 'beam empty'}, ${logStack.count} of ${g.splitterParams.capacity} logs stacked, ${g.tipTrailer.wood.count} in the tipping trailer, ${g.trailer.wood.count} on the bale trailer`, [
      a('fit', 'Fit the log splitter on the tractor', () => g.tractorWork.fitSplitter(true)),
      a('unfit', 'Put the bale spike back on the tractor', () => g.tractorWork.fitSplitter(false)),
      a('done', 'Finish the log job now', () => g.farmJobs.debugFinishLogs()),
      a('reset', 'Empty the log stack (rounds dealt back)', () => g.tractorWork.debugResetLogs()),
      a('tub', 'Fill the tipping trailer with logs', () => (g.woodOnTrailers.debugFill(g.tipTrailer) ? undefined : g.woodOnTrailers.blocked(g.tipTrailer) ?? 'No logs or rounds left to load')),
      a('bed', 'Fill the bale trailer with logs', () => (g.woodOnTrailers.debugFill(g.trailer) ? undefined : g.woodOnTrailers.blocked(g.trailer) ?? 'No logs or rounds left to load')),
    ]);
  }

  add('bonfire', 'The bonfire', () => `${g.bonfire.state}, ${g.bonfire.piled} of ${g.bonfireParams.heapsNeeded} on the pile, ${Math.round(g.bonfire.intensity * 100)}% blaze${g.bonfire.damp ? ', smoky' : ''}`, [
    a('light', 'Build and light the bonfire', () => g.fireHost.debugLight()),
    a('out', 'Put the bonfire out', () => (g.bonfire.putOut() ? undefined : 'It is not lit')),
    a('reset', 'Clear the bonfire (brushwood restored)', () => g.fireHost.debugReset()),
  ]);

  const hut = g.hutHost;
  if (hut) {
    add('stove', 'The hut stove', () => hut.describe(), [
      a('light', 'Light the hut stove (kettle boiled)', () => hut.debugLight()),
      a('out', 'Put the hut stove out', () => hut.debugPutOut()),
      a('door', 'Open or shut the hut door', () => hut.debugDoor(!hut.door.isOpen)),
    ]);
  }

  add('feed', 'Feed the animals', () => `hens ${Math.round(g.farmAnimals.hunger.hens * 100)}% hungry, pig ${Math.round(g.farmAnimals.hunger.pig * 100)}% hungry, bucket ${Math.round(g.feedBucket.feed * 100)}%; ${g.jobBoard.has('feed') ? (g.jobBoard.finished.has('feed') ? 'done' : 'on the board') : 'not today'}`, [
    a('board', 'Put the feeding job on the board', () => debugAnimals(g, 'job')),
    a('hungry', 'Make the hens and the pig hungry', () => debugAnimals(g, 'hungry')),
    a('bucket', 'Fill the feed bucket', () => debugAnimals(g, 'bucket')),
    a('done', 'Feed them both now', () => debugAnimals(g, 'fed')),
    a('day', 'A fresh day for the animals', () => debugAnimals(g, 'day')),
  ]);

  if (g.snowClear) {
    add('snow', 'Clear the snow', () => g.farmJobs.describeSnowJob(), [
      a('board', 'Put the snow-clearing job on the board', () => g.farmJobs.putUpSnowJob()),
      a('done', 'Snow-clearing job done now', () => g.farmJobs.debugFinishSnow()),
    ]);
  }

  const service = g.serviceJob;
  if (service) {
    add('service', 'The service at the bench', () => `${service.name}: ${service.kinds.join(', ')} (${service.left.size} left)`, [
      a('done', 'Service job done now', () => g.farmJobs.debugFinishService()),
    ]);
  }

  const mot = g.villageHost?.mot;
  if (mot) {
    add('mot', 'The MOT at Hollis Motors', () => mot.describe(), [
      a('test', 'MOT test the Tor or Crag in the bay (free)', () => (mot.debugTest() ? undefined : mot.why() ?? 'Park a Tor or Crag in the MOT bay first')),
      a('forget', 'Forget every MOT test', () => mot.debugForget()),
    ]);
  }

  add('photos', 'Photos', () => (g.photos.modeActive ? `photo mode on${g.photos.hudHidden ? ', HUD hidden' : ''}${g.photos.girlsPosing ? ', girls posing' : ''}` : 'photo mode off'), [
    a('take', 'Take a photo now', () => (g.photos.press() ? undefined : 'The camera is not ready')),
    a('mode', 'Photo mode on or off (8)', () => g.photos.toggleMode()),
    a('clear', 'Take all the photos down', () => g.photos.clear()),
  ]);

  return { jobs, find: (id: unknown) => jobs.find((j) => j.id === String(id).toLowerCase()) };
}
