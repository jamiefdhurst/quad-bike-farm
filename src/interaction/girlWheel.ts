// Talking to the girls (#1890, from game.ts): her wheel and what is on it, your own wheel, her wheel when you ride on her back, asking her
// something (and her friend taking it when she won't), Enter, who you are looking at, and opening and closing the wheel. Its options and their
// order are as they were (.claude/rules/controls.md). It sits in `interaction` beside the wheel because it folds the vehicles' slices with
// wheelGroups.js; what it asks of the girls is src/npc/askingHer.ts. The game keeps a one-line delegate for each that something other than
// the game calls. Tested on a stand-in game in tests/menusLoadParts.test.js.

import type * as THREE from 'three';
import { groupWheelOptions } from './wheelGroups.ts';
import { handOverAction } from '../npc/handOver.ts';
import { generalRequests } from '../npc/generalRequests.ts';
import { LOSABLE } from '../items/lostThings.ts';
import { WATCH_THINGS } from '../npc/watching.ts';
import { vehicleOptions, wheelChildren } from '../npc/vehicleWheel.ts';
import { mayDriveCar } from '../npc/carGo.ts';
import { yourAsks } from '../npc/yourAsks.ts';
import { COACHING } from '../npc/skills.ts';
import { outfitRemark } from '../npc/outfits.ts';
import { askable, askAlongWheelOptions, askDriveVehicle, askNear, askToWait, busyWhy, canAskStart } from '../npc/askingHer.ts';
import type { AlongGame, AskGame, GoGame, WaitGame } from '../npc/askingHer.ts';
import { streamOf } from '../npc/menuGame.ts';
import { ownDriveOrNull } from '../npc/companionDriving.ts';
import type { Hud, Later, MenuAction, MenuGirl, MenuPlayer, MenuQuad, MenuUnit } from '../npc/menuGame.ts';
import { needs } from '../core/needs.ts';

/** One slice of the wheel, or a ring of them (interaction/wheel.js). */
export interface WheelOption {
  label: string;
  run?: (...a: unknown[]) => unknown;
  children?: WheelOption[];
  color?: number | string;
  hint?: string | null;
  disabled?: boolean;
  group?: string;
  id?: string;
  kind?: string;
}

/** A big vehicle's seats (vehicle/tractorMount.ts has only these); a UTV's or a cab's have a back row too (vehicle/utvMount.ts). */
interface Seats { freeSlot(at: THREE.Vector3): unknown }
interface Mount extends Seats { freeRearSlot(at: THREE.Vector3): unknown; rearSlots: unknown[]; bedBusy?: boolean }
interface Ride { dismiss(id: string): void; p: { stopSpeed: number } }
/** One of the big vehicles' entries (vehicle/bigFleet.ts), as the wheel reads it: its kit is hung on it as the farm loads (npc/ridingKit.ts). */
interface Big { kind: string; unit: MenuUnit | null; mount?: Seats | null; ride?: Ride | null; bed?: { tip: number } | null; spec: { name: string, bodyColor?: number, owner?: string | null } }
type Cab = Big;

/** What the wheel needs that the kit always gives a big one on the farm, as the JavaScript read it: a slice is never offered for one without. */
function kit<T>(x: T | null | undefined, what: string): T {
  if (x === null || x === undefined) throw new TypeError(`a big vehicle with no ${what} (npc/ridingKit.ts)`);
  return x;
}
/** Whether she is riding on this, whatever the wheel knows of it. */
const ridesOn = (c: MenuGirl, on: object | null | undefined): boolean => c.trailer === on;
const backRow = (m: Seats): m is Mount => 'freeRearSlot' in m;
/** The seats of a UTV or a cab, which have a back row. */
function rowSeats(m: Seats | null | undefined): Mount {
  const seats = kit(m, 'seats');
  if (!backRow(seats)) throw new TypeError('a UTV or cab whose seats have no back row (vehicle/utvMount.ts)');
  return seats;
}

/** What the wheel reads of the game. */
export interface WheelGame extends GoGame, WaitGame, AlongGame, AskGame {
  companions: MenuGirl[];
  girlUnits: MenuUnit[];
  player: MenuPlayer;
  hud: Hud & { toggleHelp(on: boolean): void };
  menu: { isOpen: boolean, open(title: string, options: WheelOption[]): void, close(): void };
  later: Later;
  seed: number;
  farm: { day: number };
  talkingTo: MenuGirl | null;
  passengerHer: MenuGirl | null;
  passengerPlan: string | null;
  boardUnit: MenuUnit | null; // set while you ride on the back
  trailer: { tractor: unknown };
  tipTrailer: { freeSlot(): unknown };
  bigs: GoGame['bigs'] & {
    of(x: unknown): Big | null | undefined;
    nearest(kind: string, at: THREE.Vector3): Big | null;
    cabs(): Cab[];
  };
  banterWatch?: { noteTalk(her: MenuGirl, girls: MenuGirl[]): void, talked?: { jealous?: MenuGirl | null } | null } | null;
  pranks: { unconfessed(id: string): unknown, confess(prank: unknown): void };
  favour: AlongGame['favour'] & { p: { talk: number, ignored: number, gloatChance: number }, refuseChance(id: string): number };
  requests: { refuseChance(id: string): number };
  lost: { keeping(id: string): string[] };
  keyBoard: { wheelOptions(c: MenuGirl): WheelOption[] };
  toolBoard: { wheelOptions(c: MenuGirl): WheelOption[] };
  seatMoveHost: { wheelOptions(c: MenuGirl): WheelOption[] };
  readyWaiting: WaitGame['readyWaiting'] & { has(id: string): boolean };
  watching: { p: { watchRange: number } };
  mudguard: { dismiss(id: string): void };
  tipRide: { dismiss(id: string): void };
  mindsHost: { callThem(): void };
  interaction: { update(player: MenuPlayer, range: number, only: (i: { person?: MenuGirl }) => boolean): { person?: MenuGirl } | null, clear(): void };
  dayRecap: { active: boolean };
  dayFade: { active: boolean };
  remindOfFavour(her: MenuGirl): void;
  napWoke(c: MenuGirl, how: string): void;
  leaveRides(c: MenuGirl): void;
  askForLost(c: MenuGirl, kind: string): void;
  watchableNow(): string[];
  startWatching(c: MenuGirl, thing: string): boolean;
  pushStartOption(c: MenuGirl): WheelOption | null;
  towSteerOption(c: MenuGirl): WheelOption | null;
  workLightWheelOptions(c: MenuGirl): WheelOption[];
  fallingOutWheelOptions(c: MenuGirl): WheelOption[];
  romanceWheelOptions(c: MenuGirl): WheelOption[];
  tractorFree(unit: MenuUnit): boolean;
  utvFree(id: string): boolean;
  driveFree(id: string): boolean;
  askOntoTractor(c: MenuGirl, id: string): void;
  askIntoTipTrailer(c: MenuGirl): void;
  askIntoUtv(c: MenuGirl, bed: boolean, id: string): void;
  askIntoCab(c: MenuGirl, l: Cab, o?: { back: boolean }): void;
  askForClimb(): void;
  askForPit(): void;
  askForCones(): void;
  askForDrag(ridden: MenuUnit | null): void;
  askForRace(ridden: MenuUnit | null): void;
  herAtTheFront(q: MenuQuad): MenuGirl | null | undefined;
  getOffBack(): boolean;
  coachHer(c: MenuGirl, key: string): void;
}

const LOST: Record<string, { name: string } | undefined> = LOSABLE;
const WATCH: Record<string, { label: string } | undefined> = WATCH_THINGS;
const COACH: Record<string, { label: string } | undefined> = COACHING;

/** Enter this frame, unless the end of the day is on screen (it dismisses that). */
export const talkPressed = (game: WheelGame, input: { wasPressed(code: string): boolean }): boolean =>
  input.wasPressed('Enter') && !game.dayRecap.active && !game.dayFade.active;

/** The girl in the middle of your view, near enough to talk to, whatever you are on (the ground's interactables are cleared on a quad). */
export function lookedGirl(game: WheelGame): MenuGirl | null {
  const it = game.interaction.update(game.player, game.player.params.interactRange, (i) => !!i.person);
  game.interaction.clear();
  return it?.person ?? null;
}

/** Turns you to look at her. */
export function lookAtHer(game: { player: MenuPlayer }, c: MenuGirl): void {
  const from = game.player.position;
  const to = c.root.getWorldPosition(c.tmpV.clone());
  game.player.yaw = Math.atan2(-(to.x - from.x), -(to.z - from.z));
  game.player.pitch = 0;
}

/** The wheel is open: you stop looking about and walking until it closes. */
const holdStill = (game: WheelGame): void => {
  game.player.lookEnabled = false;
  game.player.moveEnabled = false;
};

/** Opens the companion wheel, putting the help away so it isn't showing through. */
export function openWheel(game: WheelGame, title: string, options: WheelOption[], her: MenuGirl | null = null): void {
  game.hud.toggleHelp(false);
  // Whatever you ask her takes her from what she was on her way to, and she says so (npc/intent.ts).
  if (her) {
    const interrupting = (list: WheelOption[]): WheelOption[] => list.map((o) => {
      const run = o.run;
      return { ...o, ...(run ? { run: (...a: unknown[]) => (her.interrupt(), her.answerAsked(), run(...a)) } : {}), ...(o.children ? { children: interrupting(o.children) } : {}) };
    });
    options = interrupting(options);
  }
  game.talkingTo = her; // only she answers, and only she stops what she was about to do
  if (her && game.banterWatch) game.banterWatch.noteTalk(her, game.companions);
  if (her) {
    // Caught out, she owns up as soon as you speak to her.
    const prank = game.pranks.unconfessed(her.character.id);
    // Dressed up today (a shirt and tie), she says why the first time you talk to her (npc/outfits.ts).
    const remark = outfitRemark(her.outfit?.style, game.farm.day, her.outfitRemarkedOn);
    if (prank) {
      game.pranks.confess(prank);
      her.voice.say('prankConfess', { force: true });
    } else if (remark) {
      her.outfitRemarkedOn = game.farm.day;
      her.voice.say(remark, { force: true });
    } else game.remindOfFavour(her);
    game.favour.add(her.character.id, game.favour.p.talk);
    her.needs.noticed(her.params.needTalkEase);
    // Her friend stood there watching you talk to the other one.
    const jealous = game.banterWatch?.talked?.jealous;
    if (jealous) {
      game.favour.add(jealous.character.id, -game.favour.p.ignored);
      jealous.needs.slighted(jealous.params.needSlightBump);
    }
  }
  game.menu.open(title, options);
}

export function closeMenu(game: WheelGame): void {
  if (game.menu.isOpen) game.menu.close();
  game.player.lookEnabled = true;
  game.player.moveEnabled = true;
}

/**
 * You ask her to do something. A neglected girl sometimes says no, but only
 * when her friend can take it on, so you're never left without: the friend
 * does it, and often gloats.
 */
export function askHer(game: WheelGame, c: MenuGirl, action: { kind: string, quad?: MenuQuad | null, run(): void }): void {
  const handOver = (o: MenuGirl): { run(): void } | null => handOverAction(o, action, game.girlUnits.map((u) => u.quad), game.riddenUnit?.quad);
  const friend = c.others().find(handOver);
  const refusable = ['giveRide', 'follow', 'drive', 'start', 'mount', 'mountRack'].includes(action.kind);
  const chance = streamOf(game, 'girlWheel'); // whether she refuses, and whether her friend gloats (once dealt by real chance in game.ts)
  if (friend && refusable && chance() < Math.max(game.favour.refuseChance(c.character.id), game.requests.refuseChance(c.character.id))) {
    c.voice.say('refuseRequest', { force: true });
    game.later.add(2.2, () => {
      const take = handOver(friend); // checked again: she may have been asked or chosen something else, or you've got on it
      if (!take) return;
      take.run();
      if (chance() < game.favour.p.gloatChance) friend.voice.say('gloatTakeOver', { force: true });
      else friend.voice.onRequest(action.kind);
    });
    return;
  }
  action.run();
  c.voice.onRequest(action.kind);
}

/** The wheel's "Tractor" slice for a girl: up on the mudguard (or down again), or a go at driving it. */
export function tractorWheelOption(game: WheelGame, c: MenuGirl): WheelOption & { children: WheelOption[] } {
  const on = game.bigs.of(c.trailer);
  const big = kit(on?.kind === 'tractor' ? on : game.bigs.nearest('tractor', c.root.position), 'tractor'); // the one she's on or by (#1342)
  const unit = kit(big.unit, 'unit');
  const mount = kit(big.mount, 'seats');
  const children: WheelOption[] = [];
  if (c.fsm.is('onTrailer') && ridesOn(c, mount)) children.push({ label: 'Get down off the tractor', run: () => (game.mudguard.dismiss(c.character.id), c.leaveTrailer()) });
  else if (c.fsm.is('idle')) {
    if (game.trailer.tractor !== unit.quad && mount.freeSlot(c.root.position)) children.push({ label: 'Climb up on the mudguard', run: () => game.askOntoTractor(c, unit.id) });
    if (game.tractorFree(unit) && c.canDrive(unit.quad)) children.push({ label: 'Drive it', run: () => askDriveVehicle(game, c, unit.id) });
    if (canAskStart(game, c, unit.id)) children.push({ label: 'Start it', run: () => c.requestStart(unit.quad) });
  }
  return { label: 'Tractor', color: unit.spec.bodyColor, children };
}

/** The wheel's "Trailer" slice for a girl: climb into the tipping trailer, or out again. */
export function tipTrailerWheelOption(game: WheelGame, c: MenuGirl): WheelOption & { children: WheelOption[] } {
  const t = game.tipTrailer;
  const children: WheelOption[] = [];
  if (c.fsm.is('onTrailer') && ridesOn(c, t)) children.push({ label: 'Get out of the trailer', run: () => (game.tipRide.dismiss(c.character.id), c.leaveTrailer()) });
  else if (c.fsm.is('idle') && t.freeSlot()) children.push({ label: 'Get in the trailer', run: () => game.askIntoTipTrailer(c) });
  return { label: 'Trailer', color: 0x9aa3a6, children };
}

/** The wheel's "UTV" slice for a girl: get in (she picks her own seat), ride in the bed, or get out again. */
export function utvWheelOption(game: WheelGame, c: MenuGirl): WheelOption & { children: WheelOption[] } {
  const on = game.bigs.of(c.trailer);
  const big = kit(on?.kind === 'utv' ? on : game.bigs.nearest('utv', c.root.position), 'UTV'); // the one she's in or by (#1342)
  const unit = kit(big.unit, 'unit');
  const mount = rowSeats(big.mount);
  const { ride, bed } = big;
  const children: WheelOption[] = [];
  if (c.fsm.is('onTrailer') && ridesOn(c, mount)) children.push({ label: 'Get out of the Yak', run: () => (kit(ride, 'riders').dismiss(c.character.id), c.leaveTrailer()) });
  else if (c.fsm.is('idle') && game.utvFree(unit.id)) {
    if (mount.freeSlot(c.root.position)) children.push({ label: 'Get in the Yak', run: () => game.askIntoUtv(c, false, unit.id) });
    if (game.goFree(unit.id) && c.canDrive(unit.quad)) children.push({ label: 'Drive it', run: () => askDriveVehicle(game, c, unit.id) });
    if (canAskStart(game, c, unit.id)) children.push({ label: 'Start it', run: () => c.requestStart(unit.quad) });
    if (!mount.bedBusy && kit(bed, 'bed').tip < 0.02) children.push({ label: 'Ride in the bed', run: () => game.askIntoUtv(c, true, unit.id) });
  }
  return { label: 'Yak', color: unit.spec.bodyColor, children };
}

/** The wheel's slice for a Tor, Crag or a car (`l`, from `bigs.cabs()`) for a girl: get in (she picks her own seat), or get out again; drive it if she may. */
export function cabWheelOption(game: WheelGame, c: MenuGirl, l: Cab): WheelOption & { children: WheelOption[] } {
  const mount = rowSeats(l.mount);
  const ride = kit(l.ride, 'riders');
  const unit = kit(l.unit, 'unit');
  const q = unit.quad;
  const from = c.root.position;
  const owner = l.spec.owner ? game.companions.find((o) => o.character.id === l.spec.owner)?.name ?? l.spec.owner : '';
  const options = vehicleOptions({
    name: l.spec.name,
    inside: c.fsm.is('onTrailer') && ridesOn(c, mount),
    idle: c.fsm.is('idle'),
    busy: busyWhy(c),
    moving: q.speed >= ride.p.stopSpeed,
    youDriving: !!q.rider,
    girlDriving: !!q.driver,
    seatFree: !!(mount.freeSlot(from) || mount.freeRearSlot(from)),
    hasBack: !!mount.rearSlots.length,
    backFree: !!mount.freeRearSlot(from),
    mayDrive: mayDriveCar(c.character.id, l.spec) || l.spec.owner === 'you', // asked to drive yours, she says it's yours (refuseCarLine)
    ownerName: owner,
    canDrive: c.canDrive(q),
    driveFree: game.driveFree(unit.id),
    running: q.engine.isRunning,
    untouched: game.goFree(unit.id),
  });
  const children: WheelOption[] = wheelChildren(options, (key: string) => {
    if (key === 'out') (ride.dismiss(c.character.id), c.leaveTrailer());
    else if (key === 'in') game.askIntoCab(c, l);
    else if (key === 'back') game.askIntoCab(c, l, { back: true });
    else if (key === 'drive') askDriveVehicle(game, c, unit.id);
    else if (key === 'start') c.requestStart(q);
  });
  return { label: l.spec.name, color: l.spec.bodyColor, children };
}

/** The wheel's "Watch me" slices: she's stood about near you and there's something to show. */
export function watchWheelOptions(game: WheelGame, c: MenuGirl): WheelOption[] {
  if (!askable(c, ['idle']) || c.root.position.distanceTo(game.player.position) > game.watching.p.watchRange) return [];
  return game.watchableNow().map((thing) => ({ label: WATCH[thing]?.label ?? thing, run: () => game.startWatching(c, thing) }));
}

/** The wheel's general slices, whatever she is up to (generalRequests.js): come here, stop, I'll be a minute. */
export function generalWheelOptions(game: WheelGame, c: MenuGirl): WheelOption[] {
  const kinds = generalRequests({ state: c.fsm.name, avail: c.availability({ asked: true, pull: true }), youDistance: c.root.position.distanceTo(game.player.position) });
  const ask = (kind: string, run: () => void) => (): void => {
    c.interrupt();
    game.leaveRides(c);
    run();
    c.voice.onRequest(kind);
  };
  const options: WheelOption[] = [];
  for (const kind of game.lost.keeping(c.character.id)) options.push({ label: `Give me the ${LOST[kind]?.name} back`, run: () => game.askForLost(c, kind) });
  options.push(...game.keyBoard.wheelOptions(c)); // a key she has pocketed (workshop/keyBoard.ts)
  options.push(...game.toolBoard.wheelOptions(c)); // a tool she has borrowed off the board (workshop/toolBoard.ts)
  if (kinds.includes('come')) options.push({ label: 'Come here', run: ask('come', () => c.requestComeHere(game.player.position)) });
  if (kinds.includes('stop')) options.push({ label: 'Stop there', run: ask('stop', () => c.requestStop()) });
  if (kinds.includes('wait') && !game.readyWaiting.has(c.character.id)) options.push({ label: 'I\'ll be a minute', run: () => askToWait(game, c) });
  return options;
}

/** Talking to her: the wheel of what you can ask her, or the one thing there is when she's up on or in something. */
export function openCompanionMenu(game: WheelGame, c: MenuGirl): void {
  // Asleep on the back: you talk to her and she wakes, gently.
  if (c.nap.asleep) game.napWoke(c, 'gentle'), c.nap.wake('gentle');
  // She's sat out or in the doorway: she gets up first (a moment, with a "hang on"), then you can talk.
  if (c.isResting) {
    const dozing = c.isDozing; // woken gently by you talking to her: her own line, not the "hang on"
    if (dozing) c.wakeUp('gentle');
    if (c.leaveRest(() => openCompanionMenu(game, c)) && !dozing) c.selfEvents.push('restLeave');
    return;
  }
  if (c.isSeated && c.quad.speed > game.player.params.mountSpeed) {
    game.hud.toast('She can\'t get off while it\'s moving');
    return;
  }
  const title = `Ask ${c.name} to`;
  // Up on the tractor's wheel arch already: the one thing to ask is to come down.
  if (c.fsm.is('onTrailer') && game.bigs.of(c.trailer)?.kind === 'tractor') return void (openWheel(game, title, [tractorWheelOption(game, c)], c), holdStill(game));
  if (c.fsm.is('onTrailer') && ridesOn(c, game.tipTrailer)) return void (openWheel(game, title, [tipTrailerWheelOption(game, c)], c), holdStill(game));
  const ridingCab = c.fsm.is('onTrailer') ? game.bigs.cabs().find((l) => l.mount && ridesOn(c, l.mount)) : undefined;
  const inUtv = game.bigs.of(c.trailer)?.kind === 'utv'; // either of two
  if (c.fsm.is('onTrailer') && c.trailer && (inUtv || ridingCab)) {
    const slice = ridingCab && !inUtv ? cabWheelOption(game, c, ridingCab) : utvWheelOption(game, c);
    return void (openWheel(game, title, [slice, ...game.workLightWheelOptions(c)], c), holdStill(game));
  }
  const actions = c.getActions(game.girlUnits.map((u) => u.quad));
  const general = generalWheelOptions(game, c);
  if (!actions.length && !general.length) {
    const why = c.availability({ asked: true, pull: true }).why;
    game.hud.toast(why && why !== 'free' ? `${c.name} is ${why}` : 'She\'s busy');
    return;
  }
  // She answers when you ask her something.
  const answer = (a: MenuAction) => (): void => askHer(game, c, a);
  // On the wheel: anything not about a particular quad, then a slice for each
  // quad (nearest her first) opening a ring of what she could do with it.
  const options: WheelOption[] = actions.filter((a) => !a.quad).map((a) => ({ label: a.label, run: answer(a) }));
  const push = game.pushStartOption(c);
  if (push) options.push(push);
  options.push(...watchWheelOptions(game, c));
  const tow = game.towSteerOption(c);
  if (tow) options.push(tow);
  options.push(...general);
  const tractor = game.bigs.unitOf('tractor') && tractorWheelOption(game, c);
  const other = 'Other vehicles'; // the top ring folds these into one slice (interaction/wheelGroups.js)
  if (tractor && tractor.children.length) options.push({ ...tractor, group: other });
  const utv = game.bigs.unitOf('utv') && utvWheelOption(game, c);
  if (utv && utv.children.length) options.push({ ...utv, group: other });
  for (const l of game.bigs.cabs()) {
    const tor = l.unit && cabWheelOption(game, c, l);
    if (tor && tor.children.length) options.push({ ...tor, group: other });
  }
  const tipTrailer = tipTrailerWheelOption(game, c);
  if (tipTrailer.children.length) options.push({ ...tipTrailer, group: other });
  const quadsOf = new Set(actions.flatMap((a) => (a.quad ? [a.quad.unit] : [])));
  for (const unit of quadsOf) {
    const own = actions.filter((a) => a.quad === unit.quad);
    options.push({
      label: unit.name,
      color: unit.spec.bodyColor,
      group: 'Quads',
      hint: unit.quad === c.quad && c.isSeated ? 'she\'s on it' : null,
      children: own.map((a) => ({ label: a.short ?? a.label, run: answer(a) })),
    });
  }
  // The quads she can do nothing with just now stay on the wheel, greyed, so its shape doesn't change under you.
  const why = c.fsm.is('idle') ? 'not just now' : busyWhy(c);
  for (const unit of game.girlUnits) {
    if (!quadsOf.has(unit)) options.push({ label: unit.name, color: unit.spec.bodyColor, group: 'Quads', children: [{ label: 'Not just now', disabled: true, hint: why }] });
  }
  options.push(...game.workLightWheelOptions(c));
  options.push(...game.fallingOutWheelOptions(c));
  options.push(...game.romanceWheelOptions(c));
  options.unshift(...game.seatMoveHost.wheelOptions(c), ...askAlongWheelOptions(game, c)); // "You drive", with her on the back of yours
  openWheel(game, title, groupWheelOptions(options), c);
  holdStill(game);
}

/** Your own wheel: what you ask for rather than ask of her. Enter looking at nobody. */
export function openYourWheel(game: WheelGame): void {
  const ridden = game.player.isRiding && game.player.seat !== 'pillion' ? game.riddenUnit : null;
  const runs: Record<string, () => void> = { call: () => game.mindsHost.callThem(), climb: () => game.askForClimb(), pit: () => game.askForPit(), cones: () => game.askForCones(), drag: () => game.askForDrag(ridden), race: () => game.askForRace(ridden) };
  const asks: WheelOption[] = yourAsks({ riding: !!ridden, near: ridden ? askNear(game, ridden) : {} });
  openWheel(game, 'You ask for', asks.map((a) => ({ ...a, run: runs[a.id ?? ''] })));
  holdStill(game);
}

/** Your menu riding on the back: talk to her about the ride. */
export function openPassengerMenu(game: WheelGame): void {
  const quad0 = needs(game.boardUnit, 'the vehicle you ride on the back of').quad;
  const c = game.herAtTheFront(quad0) ?? game.herOn(quad0);
  if (!c) return void openYourWheel(game); // sat on the back by yourself: nobody to talk to, E gets you off
  game.passengerHer = c; // who any plan below is with, even once she's off the front
  const drive = c.fsm.is('driving') ? ownDriveOrNull(c.drive) : null; // on a tow or bogged she isn't driving herself: you get off
  const stopped = !drive || drive.phase === 'parked' || drive.done;
  const actions: WheelOption[] = [];
  const ask = (kind: string, label: string, run: () => void): void => void actions.push({ kind, label, run: () => (run(), c.voice.onRequest(kind)) });
  if (stopped) ask('letMeOff', 'I\'ll get off here', () => game.getOffBack());
  else ask('letMeOff', 'Let me off', () => ((game.passengerPlan = 'off'), drive.pullUp()));
  if (drive && !stopped) {
    ask('stopHere', 'Stop here', () => drive.pullUp());
    ask('slower', 'Slow down a bit', () => drive.setCruiseScale(drive.cruiseScale * 0.75));
    ask('faster', 'Go a bit faster', () => drive.setCruiseScale(drive.cruiseScale * 1.25));
  }
  if (drive && drive.phase === 'parked') ask('goAgain', 'Off we go again', () => drive.resume());
  if (c.fsm.is('driving') && !quad0.hasBench) ask('swap', 'Let me drive', () => ((game.passengerPlan = 'swap'), drive?.pullUp()));
  // Advice that fits what she's just got wrong (or is about to): only those are on the wheel.
  const coaching = drive && !stopped ? drive.coachable() : [];
  if (coaching.length) actions.push({ label: 'Coach her', children: coaching.map((key) => ({ label: COACH[key]?.label ?? key, run: () => game.coachHer(c, key) })) });
  openWheel(game, `Ask ${c.name} to`, actions, c);
  holdStill(game);
}
