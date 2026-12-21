// The HUD's frame as a feature (#1890, from game.ts): the prompt for what you look at (or, on the back, getting off), the status line for what
// you carry or are hitched to, a vehicle's notes to whoever is at it, the HUD's own update and the farm map when it is open. Much of what it
// reads is built after the list is set up, so the game is checked on the first frame. Tested on a stand-in game in tests/kitFeatures.test.js.

import { defineFeature } from '../core/feature.ts';
import { LateGame, hasAll } from '../core/lateGame.ts';
import { startPrompt } from '../npc/yourAsks.ts';
import { padPrompt } from '../input/padLabels.ts';
import { setPadNow } from '../input/keysNow.ts';
import { BOOSTER_ID } from '../items/boosterPack.ts';
import { fuelText } from '../engine/diesel.ts';
import type { NormalPrompt } from '../interaction/prompt.ts';

/** A prompt: an E action as a string, or { action, keys } or { text } (hud/hud.ts). */
type Prompt = string | object | null | undefined;
interface At { distanceTo(o: At): number }
interface HudQuad { speed: number, position: At, takeNote(): string | null }
interface HudUnit { quad: HudQuad }
interface Held { held: boolean }
interface Hitch { canHitch(q: HudQuad): boolean, puller?: HudQuad | null }
interface HudGame {
  interaction: { focused: { prompt(): Prompt } | null };
  player: { isRiding: boolean, seat: string | null, position: At };
  menu: { isOpen: boolean };
  seatMoveHost: { prompt(): Prompt };
  herOn(quad: HudQuad): { name: string } | null;
  boardUnit: HudUnit;
  riddenUnit: HudUnit | null;
  pitClimb?: { run?: unknown } | null;
  hillClimb: { active: boolean };
  askNear(unit: HudUnit): object;
  snowBladeHost?: { seatPrompt(unit: HudUnit | null): Prompt } | null;
  hud: {
    setCrosshairVisible(on: boolean): void,
    setPrompt(p: Prompt, pad: false | null | ((q: NormalPrompt | null) => NormalPrompt | null | undefined)): void, // `pad` rewrites it normalised
    setStatus(text: string): void,
    toast(text: string, seconds?: number): void,
    update(dt: number): void,
  };
  input: { usingPad: boolean };
  bigs: { carriedChain(): unknown, isTractor(q: HudQuad): boolean };
  towRope?: { state: string } | null;
  winch?: { state: string, anchor?: unknown } | null;
  towing: { winchTreeLooked(): unknown };
  hose: Held;
  leads: Held;
  power: { heldBattery(): { unitId: string, name: string, engine: { battery: number } } | null };
  heldWood: { kind: string } | null;
  logStack?: { count: number } | null;
  splitterParams?: { capacity: number };
  heldBrushwood: unknown;
  bonfire: { piled: number };
  bonfireParams: { heapsNeeded: number };
  coolantBottle: Held;
  antiGelBottle: Held;
  feedBucket: Held & { feed: number, empty: boolean };
  oilBottle: Held;
  plugAdditive: Held;
  toolbox: Held;
  can: Held & { litres: number, params: { capacity: number }, oil: number, diesel: number, water: number, additive: number };
  trailer: Hitch & { load: { mode: string, strapped: boolean } | null, rampWant: boolean, model: { position: At } };
  sprayer: Hitch;
  spray?: unknown;
  fieldWork: { sprayStatus(): string, harrowStatus(): string };
  harrows: Hitch;
  harrow?: unknown;
  tipTrailer: Hitch;
  bench: { hand: { status(): string | null } };
  units: HudUnit[];
  farmMap: { isOpen: boolean, draw(markers: object): void };
  mapMarkers(): object;
}
// What is always there once the game has loaded; the rest (a pit, a winch, the log splitter, a field to spray or harrow) only on some farms.
const ALWAYS = [
  'antiGelBottle', 'askNear', 'bench', 'bigs', 'boardUnit', 'bonfire', 'bonfireParams', 'can', 'coolantBottle', 'farmMap', 'feedBucket',
  'fieldWork', 'harrows', 'heldBrushwood', 'heldWood', 'herOn', 'hillClimb', 'hose', 'hud', 'input', 'interaction', 'leads', 'mapMarkers',
  'menu', 'oilBottle', 'player', 'plugAdditive', 'power', 'riddenUnit', 'seatMoveHost', 'sprayer', 'tipTrailer', 'toolbox', 'towing',
  'trailer', 'units',
];
const isHudGame = (g: object): g is HudGame => hasAll(g, ALWAYS);

/** What is said about what you carry or are hitched to: the first that applies. */
function status(g: HudGame): string {
  const ridden = g.riddenUnit;
  if (g.bigs.carriedChain()) return 'Tow chain\n[E] on a quad to hook it on, [G] to put it back\nThen drive the tractor off, forwards';
  if (g.towRope?.state === 'carried') return 'Tow rope\n[E] on a dead quad to hook it on, [G] to put it back\nThen ride off gently: it stretches and can snatch';
  if (g.winch?.state === 'carried') {
    return `Winch hook\n${g.towing.winchTreeLooked() ? '[E] to hook the tree: the RB300 will pull itself up to it' : '[E] on a tree or a vehicle to hook it on, [G] to put it back'}`;
  }
  if (g.winch?.state === 'hooked' && g.winch.anchor) {
    return `Winch on a tree\n${g.towing.winchTreeLooked() === g.winch.anchor ? '[E] to unhook it, ' : ''}hold [X] by the RB300 or on it to wind in`;
  }
  if (g.hose.held) return 'Hose\nHold [E] to spray, [G] to put it back';
  if (g.leads.held) return 'Jump leads\n[E] on a quad to clamp one end, then another quad for the other\n[G] to put them down';
  const b = g.power.heldBattery();
  if (b) {
    return b.unitId === BOOSTER_ID
      ? `Booster pack  ${Math.round(b.engine.battery * 100)}%\nHold [E] on a switched-off vehicle to boost its battery, at the bench charger to charge it\n[G] to put it down`
      : `${b.name}\n[E] on its vehicle to fit it, at the bench charger to charge it\n[G] to put it down`;
  }
  if (g.heldWood) {
    return g.heldWood.kind === 'round'
      ? 'Round\n[E] at the log splitter on the tractor to put it on the beam, or at a trailer to load it\n[G] to put it down'
      : `Log\n[E] at the stack to add it (${g.logStack?.count} of ${g.splitterParams?.capacity}), or at a trailer to load it\n[G] to put it down`;
  }
  if (g.heldBrushwood) return `Brushwood\n[E] at the ring of stones to put it on the pile (${g.bonfire.piled} of ${g.bonfireParams.heapsNeeded})\n[G] to put it down`;
  if (g.coolantBottle.held) {
    return 'Coolant bottle\nHold [E] at a water-cooled engine that is off and cool to top it up; keep holding when it is full to flush a stuck thermostat\n[G] to put it down';
  }
  if (g.antiGelBottle.held) {
    return 'Diesel anti-gel\nHold [E] at a diesel (tractor, Yak, Moorland) to treat its tank, so it will not wax in a hard frost; it thaws what has waxed\n[G] to put it down';
  }
  if (g.feedBucket.held) {
    const f = g.feedBucket;
    return `Feed bucket (${Math.round(f.feed * 100)}% full)\n${f.empty ? 'Hold [E] at the feed bin by the barn to fill it' : 'Hold [E] at the hens\' run or the pig\'s sty to feed them'}\n[G] to put it down`;
  }
  if (g.oilBottle.held) return 'Oil bottle\n[Y] at a four-stroke to top up its oil, near it\n[G] to put it down';
  if (g.plugAdditive.held) return 'Plug-saver\nHold [E] at the pre-mix can to treat it, so a two-stroke plug stays cleaner at idle\n[G] to put it down';
  if (g.toolbox.held) return 'Toolbox\nTake it to a quad that is switched off\n[G] to put it down';
  if (g.can.held) {
    const c = g.can;
    return `Jerry can  ${c.litres.toFixed(1)} / ${c.params.capacity} L, ${fuelText(c.oil, c.diesel, c.water, c.additive)}\n[G] to put it down`;
  }
  const t = g.trailer;
  const byTrailer = !g.player.isRiding && g.player.position.distanceTo(t.model.position) < 7;
  if (byTrailer && t.load) {
    const l = t.load;
    return l.mode === 'aboard'
      ? `Quad on the bale trailer${l.strapped ? ', strapped' : ''}\n[E] on it to ${l.strapped ? 'undo the strap' : 'strap it down'}${l.strapped ? '' : ', Shift [X] to lower it'}`
      : 'Quad on the ramps\nHold [X] to wind it up, [V] to push it';
  }
  if (byTrailer && t.rampWant) return 'Ramps down\nHold [X] to winch a switched-off quad on, or push it up with [V]\n[T] to fold them up';
  if (ridden && g.bigs.isTractor(ridden.quad) && t.canHitch(ridden.quad)) return 'The drawbar is at the trailer\'s ring\n[J] to hitch it on';
  if (ridden && g.sprayer.canHitch(ridden.quad)) return 'The hitch is at the sprayer\'s ring\n[J] to hitch it on';
  if (ridden && g.sprayer.puller === ridden.quad && g.spray) return g.fieldWork.sprayStatus();
  if (ridden && g.harrows.canHitch(ridden.quad)) return 'The hitch is at the harrows\' ring\n[J] to hitch them on';
  if (ridden && g.harrows.puller === ridden.quad && g.harrow) return g.fieldWork.harrowStatus();
  if (ridden && g.tipTrailer.canHitch(ridden.quad)) return 'The hitch is at the trailer\'s ring\n[J] to hitch it on';
  if (ridden && g.tipTrailer.puller === ridden.quad && ridden.quad.speed < 0.8) return 'Trailer hitched\n[T] to tip it, [J] to unhitch';
  return g.bench.hand.status() ?? ''; // a job by hand: its guide (workshop/handJobHost.ts, #220)
}

function hudFrame(g: HudGame, dt: number): void {
  const f = g.interaction.focused;
  const riding = g.player.isRiding;
  const pillion = riding && g.player.seat === 'pillion';
  // A prompt is either an E action (a string) or plain text ({ text }).
  let p = f ? f.prompt() : '';
  const seatMove = riding && !g.menu.isOpen ? g.seatMoveHost.prompt() : null; // looking at a free seat from yours
  if (pillion && !g.menu.isOpen) {
    const her = g.herOn(g.boardUnit.quad);
    p = { action: 'Get off', keys: [['C', 'Look back']].concat(her ? [['Enter', `Talk to ${her.name}`]] : []) };
  }
  if (seatMove && !p) p = seatMove;
  // Riding up to a climb's start, looking at nobody: Enter opens your wheel, which has the climb on it.
  if (!p && riding && !pillion && g.riddenUnit && !g.menu.isOpen && !g.pitClimb?.run && !g.hillClimb.active) p = startPrompt(g.askNear(g.riddenUnit)) || '';
  // Riding the RB300 slowly with its snow blade on, looking at nothing: which way T takes the blade.
  if (!p && riding && !pillion && !g.menu.isOpen) p = g.snowBladeHost?.seatPrompt(g.riddenUnit) ?? '';
  // On the back you're a passenger: no crosshair or prompt, just the view (the help panel says E and C).
  const onBack = pillion && !g.menu.isOpen;
  g.hud.setCrosshairVisible(!onBack || !!seatMove);
  if (onBack) p = seatMove ?? ''; // except looking at a free seat, which E moves you to
  const padMode = g.input.usingPad ? (riding ? 'ride' : 'foot') : null;
  setPadNow(padMode); // a toast, a status line or a screen's hint names this pad's buttons (#1898)
  g.hud.setPrompt(p, padMode && ((q: NormalPrompt | null) => padPrompt(q, padMode)));
  // No readout for the quad: its dash is all you get.
  g.hud.setStatus(status(g));
  // Anything the tractor has to say (the starter in gear, a gear change without the clutch) to whoever's at it.
  for (const u of g.units) {
    const note = u.quad.takeNote();
    if (note && (u === g.riddenUnit || u.quad.position.distanceTo(g.player.position) < 6)) g.hud.toast(note, 2.2);
  }
  g.hud.update(dt);
  if (g.farmMap.isOpen) g.farmMap.draw(g.mapMarkers());
}

// On the feature list (src/features.ts): every played frame, after the day's story and before the photos.
export const hudFeature = defineFeature({
  name: 'updateHud',
  stage: 'hud: bucket list',
  tier: 'every',
  why: 'key',
  needs: [
    'antiGelBottle', 'askNear', 'bench', 'bigs', 'boardUnit', 'bonfire', 'bonfireParams', 'can', 'coolantBottle', 'farmMap', 'feedBucket',
    'fieldWork', 'harrow', 'harrows', 'heldBrushwood', 'heldWood', 'herOn', 'hillClimb', 'hose', 'hud', 'input', 'interaction', 'leads',
    'logStack', 'mapMarkers', 'menu', 'oilBottle', 'pitClimb', 'player', 'plugAdditive', 'power', 'riddenUnit', 'seatMoveHost', 'snowBladeHost',
    'splitterParams', 'spray', 'sprayer', 'tipTrailer', 'toolbox', 'towRope', 'towing', 'trailer', 'units', 'winch',
  ],
  setup: (game) => new LateGame(game, isHudGame, 'updateHud needs what you look at, carry and are hitched to'),
  update: (late, frame) => hudFrame(late.get(), frame.dt),
});
