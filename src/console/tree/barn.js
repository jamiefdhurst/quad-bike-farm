// The console tree's branches for the barn and its kit: the generator, things left lying, the booster pack, the spares, the photos and the
// tow rope. A file for each area (#1886); gameTree.js puts them together.

import { LOSABLE } from '../../items/lostThings.js';
import { group } from '../shell.js';
import { PARTS, ALL_PART_IDS } from '../../workshop/spares.js';
import { num, ro, flag, text } from './values.js';

/** @param {import('../gameTree.js').TreeContext} ctx */
export function barnBranches({ g }) {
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
    ...Object.fromEntries(ALL_PART_IDS.map((id) => [id, num(() => g.spares.count(id), (v) => ((g.spares.counts[id] = Math.max(0, Math.round(v))), g.sparesShelf.paintCrates()), 0, 20, '', `${PARTS[id].many} on the rack`)])),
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
    now: text(() => { const r = g.towRope; return r.state === 'hooked' ? `${r.puller.unit?.label} to ${r.target.unit?.label}: ${r.tight ? `tight, ${Math.round(r.force)} N` : 'slack'}, ${r.length.toFixed(1)} m long` : r.state; }, 'where the tow rope is and how tight'),
    off: flag(() => false, (v) => v && g.towRope.stow(), 'set to true: take the rope off and put it back'),
  }), 'the tow rope on the utility quads');

  return { generator, lying, boosterPack, spares, photos, towRope };
}
