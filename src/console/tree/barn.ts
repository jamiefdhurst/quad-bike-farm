// The console tree's branches for the barn and its kit: the generator, things left lying, the booster pack, the spares, the photos and the
// tow rope. A file for each area (#1886); gameTree.ts puts them together.

import { LOSABLE } from '../../items/lostThings.ts';
import { group, type GroupNode } from '../shell.ts';
import { PARTS, ALL_PART_IDS } from '../../workshop/spares.ts';
import { num, ro, flag, text } from './values.ts';
import type { TreeContext } from './context.ts';
import { needs } from '../../core/needs.ts';

const PART: Record<string, { many: string }> = PARTS;

/** One end of the tow rope: the vehicle it is tied to, if any. */
interface RopeEnd { unit?: { label: string } | null }

/** The game as the barn's branches read it. */
export interface BarnTreeGame {
  power: {
    describeGenerator(): unknown, debugGeneratorFuel(v: number): unknown, debugGeneratorPull(): unknown, switchGeneratorOff(): unknown,
    describeBoosterPack(): unknown, debugBoosterCharge(v: number): unknown,
  };
  generator: { fuel: number, running: boolean };
  lost: { describe(): unknown, lying: Record<string, unknown> };
  debugLoseThing(kind: string): unknown;
  boosterPack: { engine: { battery: number } };
  sparesShelf: { newParts: { describe(): string }, describe(): unknown, paintCrates(): unknown, debugOrderAll(): unknown, collect(): unknown };
  spares: { count(id: string): number, counts: Record<string, number>, hasParcel: boolean };
  photos: {
    describe(): unknown, wall: { photos: unknown[] }, press(): unknown, clear(): unknown, modeActive: boolean, enterMode(): unknown, exitMode(): unknown,
    hudHidden: boolean, setHudHidden(hidden: boolean): unknown, girlsPosing: boolean, setGirlsPosing(posing: boolean): unknown,
  };
  towRope: { state: string, puller: RopeEnd | null, target: RopeEnd | null, // both set while it is hooked
    tight: boolean, force: number, length: number, stow(): unknown };
}

/** The scrap bin as the console works it (workshop/scrapBin.ts). */
interface ScrapBinDebug { describe(): string, sync(): void, debugOld(where: 'bench' | 'bin' | 'clear'): string }

type BarnBranches = { generator: GroupNode, lying: GroupNode, boosterPack: GroupNode, spares: GroupNode, photos: GroupNode, towRope: GroupNode };

export function barnBranches({ g }: Pick<TreeContext<BarnTreeGame>, 'g'>): BarnBranches {
  const generator = group(() => ({
    now: text(() => g.power.describeGenerator(), 'whether it runs, its fuel and what it powers'),
    fuel: num(() => g.generator.fuel, (v) => g.power.debugGeneratorFuel(v), 0, 20, ' L', 'diesel in the tank (setting it switches the set off)'),
    running: flag(() => g.generator.running, (v) => (v ? g.power.debugGeneratorPull() : g.power.switchGeneratorOff()), 'set to true: pull the cord once (it may not catch); false: switch it off'),
  }), 'the diesel generator outside the barn');
  const lying = group(() => ({
    now: text(() => g.lost.describe(), 'what is lying out in the field, what Jess has kept and who is fetching'),
    ...Object.fromEntries(Object.entries(LOSABLE).map(([kind, { name }]) => [kind, flag(() => !!g.lost.lying[kind], (v) => v && g.debugLoseThing(kind), `set to true: leave the ${name} lying in the grass ahead of you`)])),
  }), 'jump leads and bottles left lying in the field');
  const boosterPack = group(() => ({
    now: text(() => g.power.describeBoosterPack(), 'its charge and where it is'),
    charge: num(() => g.boosterPack.engine.battery, (v) => g.power.debugBoosterCharge(v), 0, 1, '', 'its charge (0 flat, 1 full)'),
  }), 'the booster pack from the workbench');
  const spares = group(() => ({
    now: text(() => g.sparesShelf.describe(), 'what is on the rack, on order and in the parcel'),
    ...Object.fromEntries(ALL_PART_IDS.map((id) => [id, num(() => g.spares.count(id), (v) => ((g.spares.counts[id] = Math.max(0, Math.round(v))), g.sparesShelf.paintCrates()), 0, 20, '', `${PART[id].many} on the rack`)])),
    out: text(() => g.sparesShelf.newParts.describe(), 'new parts off the shelf for a job by hand: in your hands, laid at the job, in the toolbox or put down (#2189)'),
    orderAll: flag(() => false, (v) => v && g.sparesShelf.debugOrderAll(), 'set to true: order a pack of every part'),
    openParcel: flag(() => false, (v) => v && g.spares.hasParcel && g.sparesShelf.collect(), 'set to true: open the parcel at the barn door'),
  }), 'the spares shelf in the barn');
  const photos = group(() => ({
    now: text(() => g.photos.describe(), 'the photos pinned on the barn cork board and the last one taken'),
    count: ro(() => g.photos.wall.photos.length, '', 'photos pinned'),
    take: flag(() => false, (v) => v && g.photos.press(), 'set to true: raise the camera now'),
    clear: flag(() => false, (v) => v && g.photos.clear(), 'set to true: take every photo down'),
    mode: flag(() => g.photos.modeActive, (v) => (v ? g.photos.enterMode() : g.photos.exitMode()), 'photo mode (key 8): the world stands still and the camera flies free'),
    hud: flag(() => g.photos.hudHidden, (v) => g.photos.modeActive && g.photos.setHudHidden(!!v), 'in photo mode: true hides the HUD'),
    pose: flag(() => g.photos.girlsPosing, (v) => g.photos.modeActive && g.photos.setGirlsPosing(!!v), 'in photo mode: true has the girls in the shot pose'),
  }), 'the camera and the barn cork board');
  const towRope = group(() => ({
    now: text(() => { const r = g.towRope; return r.state === 'hooked' ? `${needs(r.puller, 'its puller').unit?.label} to ${needs(r.target, 'what it tows').unit?.label}: ${r.tight ? `tight, ${Math.round(r.force)} N` : 'slack'}, ${r.length.toFixed(1)} m long` : r.state; }, 'where the tow rope is and how tight'),
    off: flag(() => false, (v) => v && g.towRope.stow(), 'set to true: take the rope off and put it back'),
  }), 'the tow rope on the utility quads');

  return { generator, lying, boosterPack, spares, photos, towRope };
}

/** The game as the scrap bin's branch reads it. */
export interface ScrapTreeGame {
  bench: { old: { params: { benchShown: number, binShown: number } }, scrap?: ScrapBinDebug | null };
}

/** The scrap bin by the workbench and the old parts (#2190), under farm (the top level takes nothing new, tests/consoleTopLevel.test.js). */
export function scrapBinBranch(g: ScrapTreeGame): GroupNode {
  const scrap = (): ScrapBinDebug => needs(g.bench.scrap, 'the scrap bin');
  return group(() => ({
    now: text(() => scrap().describe(), 'where the scrap bin stands, and the old parts on the bench, in your hands, in your pocket and in the bin'),
    benchShown: num(() => g.bench.old.params.benchShown, (v) => ((g.bench.old.params.benchShown = Math.round(v)), scrap().sync()), 1, 6, '', 'old parts lying on the bench at once'),
    binShown: num(() => g.bench.old.params.binShown, (v) => ((g.bench.old.params.binShown = Math.round(v)), scrap().sync()), 1, 6, '', 'old parts showing on top of the bin\'s scrap'),
    lay: flag(() => false, (v) => v && scrap().debugOld('bench'), 'set to true: lay an old plug on the bench, as a plug change does'),
    throw: flag(() => false, (v) => v && scrap().debugOld('bin'), 'set to true: throw an old plug in the bin'),
    clear: flag(() => false, (v) => v && scrap().debugOld('clear'), 'set to true: take every old part away'),
  }), 'the scrap bin by the workbench and the old parts (#2190)');
}
