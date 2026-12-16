// Trailers and what rides on them (#1890, from game.js): hooking a trailer on from the seat (J) or at its drawbar on foot (E), what each
// hitch is busy with, the bale trailer's weight on the tractor, winching, pushing and strapping a quad onto it, and the cans and the
// toolbox shaking and sliding about in a bed, tub or load space. Tested on stand-in games in tests/ridingLoadParts.test.js, and through
// the game's one-line delegates in tests/twoOfAModel.test.js and tests/onFootHooking.test.js.

import * as THREE from 'three';
import { createRandom } from '../core/random.ts';
import { slideLimits } from './cargoHold.ts';
import { type DEFAULT_WOOD_LOAD_PARAMS } from '../items/woodLoad.ts';
import { type DEFAULT_LOOSE_PARAMS, fallsOut, floorPush, newLoose, shuffleStep, slideStep, slideTip, tipStep } from './looseThings.ts';
import { mayLoad } from './quadLoad.ts';
import { canTow } from './tipTrailer.ts';
import { type DEFAULT_TOW_PARAMS, baleTrailerKg, towEffect } from './towing.ts';

/** A vehicle, as hooking on and loading read it. */
export interface LoadQuad {
  params: { mass?: number }; // what it weighs on the bale trailer (towing.ts baleTrailerKg)
  position: THREE.Vector3;
  model: THREE.Object3D;
  speed: number;
  isTipped: boolean;
  // What makes it one that can tow: the tractor, or a quad with a hitch (tipTrailer.ts canTow).
  tractor?: unknown;
  mugAnchor?: unknown;
  towHitch?: unknown;
  rider?: unknown;
  driver?: unknown;
  passenger?: unknown;
  input?: unknown;
  ghost?: unknown;
  towed?: unknown;
  pinned?: unknown;
  pushDir: number;
  engine: { isRunning: boolean };
  tow: { driveFactor: number, brakeFactor: number };
  unit?: { vibration?: { intensity: number } };
}
interface LoadUnit { quad: LoadQuad; label?: string; barnFind?: unknown; spec: { tractor?: boolean, utv?: boolean, landRover?: boolean, car?: boolean } }

/** Any trailer that hooks on: the bale trailer (pulled by a tractor), the tipping trailer, the sprayer, the harrows. */
export interface Hitchable {
  hitched: boolean;
  tractor?: LoadQuad | null;
  puller?: LoadQuad | null;
  model: THREE.Object3D;
  motion: { p: { drawLength: number } };
  canHitch(q: LoadQuad): boolean;
  hitch(q: LoadQuad): void;
  unhitch(): void;
  gap(q: LoadQuad): number;
}
/** A quad on the bale trailer's ramps or bed (vehicle/quadLoad.ts). */
interface Load { mode: string; held: boolean; facing: number; strapped: boolean; toggleStrap(): string | null }
/** The bale trailer, as its ramps, winch and strap read it. */
export interface BaleTrailer extends Hitchable {
  geometry: { footZ: number };
  load: Load | null;
  loaded: LoadQuad | null;
  rampWant: boolean;
  rampsOpen: boolean;
  wood: { count: number };
  toggleRamps(): string | null;
  lineUp(q: LoadQuad): { ok: boolean, facing: number };
  startLoad(q: LoadQuad, o: { winch: boolean, facing: number }): void;
  inReach(q: LoadQuad): boolean;
}
interface Hud { toast(text: string, seconds?: number): void }
interface Girl { quad?: unknown; fsm: { is(...states: string[]): boolean }; root: { position: THREE.Vector3 }; voice: { say(key: string, o?: object): unknown } }
interface Keys { wasPressed(code: string): boolean; isDown(code: string): boolean }

/** What hooking a trailer on reads of the game. */
export interface HitchGame {
  trailer: BaleTrailer;
  tipTrailer: Hitchable;
  sprayer: Hitchable;
  harrows: Hitchable;
  bigs: { isTractor(q: unknown): boolean, of(q: unknown): { kind: string, chain?: { state: string } } | null | undefined, chainOn(q: unknown): unknown };
  baleRig: { held: boolean, tractor: unknown };
  towRope: { state: string, puller?: unknown, target?: unknown };
  hud: Hud;
  achievements: { note(what: string): void };
  units: LoadUnit[];
}

/** The trailer a vehicle has on its hook, if any. */
export function trailerOf(game: HitchGame, quad: unknown): Hitchable | null {
  return [game.trailer, game.tipTrailer, game.sprayer, game.harrows].find((t) => t.hitched && (t.tractor ?? t.puller) === quad) ?? null;
}

/** Why this vehicle's hitch is not free to take a trailer, or null. */
export function hitchBlock(game: HitchGame, q: LoadQuad): string | null {
  const b = game.bigs.of(q);
  if (b?.kind === 'tractor') {
    if (b.chain && b.chain.state !== 'stowed') return 'The tow chain is on the drawbar';
    if (game.baleRig.held && game.baleRig.tractor === q) return 'Put the bale down first: it is on the spike';
  } else if (game.towRope.state !== 'stowed' && game.towRope.puller === q) return 'The tow rope is on the hitch';
  return null;
}

/** J on the tractor or a quad with a rack: hook a trailer on when the hitch is at its ring, or take it off when you're stopped. */
export function toggleHitch(game: HitchGame & { riddenUnit?: LoadUnit | null }): void {
  const unit = game.riddenUnit;
  if (!unit || !canTow(unit.quad)) return;
  const q = unit.quad;
  const tractor = game.bigs.isTractor(q);
  const hay = tractor ? game.trailer : null;
  const mine = [hay, game.tipTrailer, game.sprayer, game.harrows].filter((t): t is Hitchable => !!t);
  const blocked = hitchBlock(game, q);
  if (blocked) return game.hud.toast(blocked, 2);
  const on = mine.find((t) => t.hitched && (t === hay ? t.tractor === q : t.puller === q));
  if (on) {
    if (q.speed > 0.5) return game.hud.toast('Stop before you unhitch the trailer', 2);
    on.unhitch();
    return game.hud.toast(tractor ? 'Trailer unhitched, bale spike fitted again' : 'Trailer unhitched', 2);
  }
  const can = mine.find((t) => t.canHitch(q));
  if (can) {
    can.hitch(q);
    game.achievements.note('hitched');
    return game.hud.toast(tractor ? 'Trailer hitched, bale spike taken off' : 'Trailer hitched', 2);
  }
  const near = Math.min(...mine.filter((t) => !t.hitched).map((t) => t.gap(q)));
  game.hud.toast(near < 8 ? 'Back the hitch up to the trailer\'s ring' : 'No trailer behind you', 2);
}

type Prompt = string | { info: string };

/**
 * A trailer's drawbar, for E on foot (J is the same from the seat): { prompt, run } to hook on the vehicle parked at its ring or take it off,
 * or null when there is nothing to do.
 */
export function drawbarAction(game: HitchGame, t: Hitchable, name: string): { prompt: Prompt, run?: () => void } | null {
  const title = `${name[0].toUpperCase()}${name.slice(1)}`;
  if (t.hitched) {
    const q = t.tractor ?? t.puller;
    if (!q || q.rider || q.driver) return null; // somebody is on it: J is theirs
    if (q.speed > 0.5) return { prompt: { info: `The ${name} is moving` } };
    return { prompt: `Unhitch the ${name}`, run: () => (t.unhitch(), game.hud.toast(`${title} unhitched${game.bigs.isTractor(q) ? ', bale spike fitted again' : ''}`, 2)) };
  }
  const q = game.units.map((u) => u.quad).find((c) => (t === game.trailer ? game.bigs.isTractor(c) : canTow(c)) && !c.rider && !c.driver && !c.pinned && t.canHitch(c)); // not one on the mover's trailer
  if (!q) return null;
  const why = hitchBlock(game, q);
  if (why) return { prompt: { info: why } };
  return {
    prompt: `Hook on the ${name}`,
    run: () => {
      t.hitch(q);
      game.achievements.note('hitched');
      game.hud.toast(`${title} hitched${game.bigs.isTractor(q) ? ', bale spike taken off' : ''}`, 2);
    },
  };
}

/** A box at each trailer's drawbar to look at: E hooks it on to the vehicle backed up to its ring, or takes it off. */
export function setUpDrawbars(game: HitchGame & { interaction: { add(thing: object): unknown }, player: { isRiding: boolean }, handsFull: boolean }): void {
  const bars: [Hitchable, string][] = [[game.trailer, 'bale trailer'], [game.tipTrailer, 'tipping trailer'], [game.sprayer, 'sprayer'], [game.harrows, 'harrows']];
  for (const [t, name] of bars) {
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.9), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(0, 0.5, t.motion.p.drawLength);
    t.model.add(proxy);
    game.interaction.add({
      target: proxy,
      priority: 1, // the trailer's own box is round it
      isAvailable: () => !game.player.isRiding && !game.handsFull && !!drawbarAction(game, t, name),
      prompt: () => drawbarAction(game, t, name)?.prompt ?? { info: '' },
      feedback: 'latch',
      interact: () => drawbarAction(game, t, name)?.run?.(),
    });
  }
}

/**
 * A quad or wood on the bale trailer is weight for the tractor pulling it (the empty trailer takes nothing). `hayWeighs` is the tractor
 * it last weighed on, so the one that drops it, or of two the one it has left for the other, is let go (#1341).
 */
export function weighBaleTrailer(
  game: { tipTrailer: Hitchable, hayWeighs?: LoadQuad | null, woodLoadParams: typeof DEFAULT_WOOD_LOAD_PARAMS, towParams: typeof DEFAULT_TOW_PARAMS },
  t: BaleTrailer,
): void {
  const puller = t.hitched ? t.tractor : null;
  const kg = baleTrailerKg(t, game.woodLoadParams);
  const weighed = game.hayWeighs || null;
  if (weighed && weighed !== (kg > 0 ? puller : null)) {
    if (!game.tipTrailer.hitched || game.tipTrailer.puller !== weighed) Object.assign(weighed.tow, { driveFactor: 1, brakeFactor: 1 });
    game.hayWeighs = null;
  }
  if (puller && kg > 0) {
    Object.assign(puller.tow, towEffect(kg, true, game.towParams));
    game.hayWeighs = puller;
  }
}

/** What loading a quad onto the bale trailer reads of the game. */
export interface LoadingGame {
  trailer: BaleTrailer;
  companions: Girl[];
  winch?: { target?: unknown, unit?: unknown } | null;
  towRope?: { target?: unknown } | null;
  bigs: { chainOn(q: unknown): unknown, of(x: unknown): { kind: string } | null | undefined };
  hud: Hud;
  seed: number;
  loadRandom?: () => number;
}

/** Why this quad can't go on the trailer now, or null if it can (vehicle/quadLoad.ts mayLoad). */
export function loadBlock(game: LoadingGame, unit: LoadUnit): string | null {
  const q = unit.quad;
  const busy = game.companions.some((c) => c.quad === q && !c.fsm.is('idle'));
  return mayLoad({
    running: q.engine.isRunning,
    occupied: !!(q.rider || q.driver || q.passenger || q.input || q.ghost || busy),
    tipped: q.isTipped,
    excluded: !!(unit.spec.tractor || unit.spec.utv || unit.spec.landRover || unit.spec.car || unit.barnFind),
    hooked: !!(q.towed || game.winch?.target === q || !!game.bigs.chainOn(q) || game.towRope?.target === q),
  });
}

/** What the trailer's ramps, winch and pushing read of the game each frame. */
export interface TrailerLoadGame extends LoadingGame {
  loadForced?: string | null;
  player: { isRiding: boolean, position: THREE.Vector3 };
  menu: { isOpen: boolean };
  handsFull: boolean;
  interaction: { focused?: { unit?: unknown } | null };
  units: LoadUnit[];
}

/**
 * T for the ramps (on foot at the back, or sat on the tractor), and on foot V to push a quad up or X to winch one (Shift X pays out). Returns
 * what the trailer's load is told this step (`game.loadCtx`): the winch's way and the push.
 */
export function updateTrailerLoad(game: TrailerLoadGame, ridden: LoadUnit | null | undefined, input: Keys): { winch: number, push: number } {
  const t = game.trailer;
  const ctx = { winch: 0, push: 0 };
  const onFoot = !game.player.isRiding && !game.menu.isOpen;
  const foot = t.model.localToWorld(new THREE.Vector3(0, 0, t.geometry.footZ));
  const seated = !!ridden && t.hitched && ridden.quad === t.tractor && ridden.quad.speed < 0.8 && !ridden.quad.isTipped;
  const nearRear = onFoot && game.player.position.distanceTo(foot) < 5;
  if ((nearRear || seated) && input.wasPressed('KeyT') && !game.handsFull) {
    const note = t.toggleRamps();
    game.hud.toast(note ?? (t.rampWant ? 'Ramps down' : 'Ramps up'), 1.8);
  }
  if (game.loadForced && t.load) {
    ctx.winch = game.loadForced === 'down' ? -1 : 1;
    if (game.loadForced === 'up' && t.load.mode === 'aboard') game.loadForced = null;
  } else if (!t.load) game.loadForced = null;
  if (!onFoot) return ctx;
  const eligible = (unit: LoadUnit) => loadBlock(game, unit);
  // Pushed (V) straight onto the foot of the ramp it starts up by itself.
  if (!t.load && t.rampsOpen) {
    for (const unit of game.units) {
      const q = unit.quad;
      if (!q.pushDir || eligible(unit)) continue;
      const line = t.lineUp(q);
      if (line.ok && q.pushDir * line.facing > 0) {
        t.startLoad(q, { winch: false, facing: line.facing });
        break;
      }
    }
  }
  const looked = game.interaction.focused?.unit;
  if (t.load && t.loaded && !t.load.held) ctx.push = t.loaded.pushDir * t.load.facing;
  // Hold X near the foot of the ramp to winch the nearest quad on (Shift to pay out).
  const near = game.player.position.distanceTo(foot) < 9;
  if (near && t.rampsOpen && input.isDown('KeyX') && !game.handsFull && looked !== game.winch?.unit && game.bigs.of(looked)?.kind !== 'tractor') {
    const out = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    if (t.load && (t.load.mode !== 'aboard' || !t.load.strapped)) ctx.winch = out ? -1 : 1;
    else if (t.load?.strapped && input.wasPressed('KeyX')) game.hud.toast('Undo the strap first (E on the quad)', 2);
    else if (!t.load && !out) {
      const fits = game.units
        .filter((u) => t.inReach(u.quad) && !u.quad.pinned) // not one on the mover's trailer
        .sort((a, b) => a.quad.position.distanceTo(foot) - b.quad.position.distanceTo(foot));
      const pick = fits.find((u) => !eligible(u));
      if (pick) {
        t.startLoad(pick.quad, { winch: true, facing: 1 });
        ctx.winch = 1;
      } else if (input.wasPressed('KeyX')) {
        game.hud.toast(fits.length ? eligible(fits[0]) ?? '' : 'No quad within reach of the winch', 2.4);
      }
    }
  }
  return ctx;
}

/** One of the girls near the trailer, picked from the seed, says a loading line. */
function loadVoice(game: LoadingGame, key: string, at: THREE.Vector3): void {
  game.loadRandom ??= createRandom(game.seed ^ 0x10ad);
  const near = game.companions.filter((c) => c.root.position.distanceTo(at) < 25);
  if (near.length) near[Math.floor(game.loadRandom() * near.length)].voice.say(key, { urgent: false });
}

/** What happened to the load this step: a toast and now and then a word from a girl. */
export function handleLoadEvents(game: LoadingGame, events: string[] = []): void {
  const t = game.trailer;
  const say = (key: string) => loadVoice(game, key, t.model.position);
  for (const e of events) {
    if (e === 'aboard') {
      game.hud.toast('It is on: E on the quad to strap it down', 2.4);
      say('loadAboard');
    } else if (e === 'released') game.hud.toast('Let go at the foot of the ramp', 1.6);
    else if (e === 'thump') game.hud.toast('It slid into the front. Strap it down', 2);
    else if (e === 'slid') {
      game.hud.toast('It slid off the back', 2);
      say('loadSlid');
    }
  }
}

/** What E on a quad on the bale trailer says: wind it up, strap it down or undo the strap. */
export function loadedPrompt(game: { trailer: BaleTrailer, units: LoadUnit[] }, quad: LoadQuad): string | { text: string } {
  const l = game.trailer.load;
  if (!l || l.mode !== 'aboard') return { text: 'On the ramps   ·   hold X to wind it up (Shift X to pay out), V to push it up' };
  if (l.strapped) return 'Undo the strap';
  return `Strap the ${game.units.find((u) => u.quad === quad)?.label ?? 'quad'} down`;
}

/** E on a quad on the trailer: the ratchet strap. */
export function strapDown(game: LoadingGame, quad: LoadQuad): void {
  const l = game.trailer.load;
  if (!l) return;
  const note = l.toggleStrap();
  if (note) return game.hud.toast(note, 2);
  game.hud.toast(l.strapped ? 'Strapped down' : 'Strap off', 1.6);
  if (l.strapped) loadVoice(game, 'loadStrap', quad.position);
}

/** The loose state of this model on its vehicle (vehicle/looseThings.ts), made when first asked for; loading a bed clears it (CargoHold.load). */
export function looseOf(model: THREE.Object3D): ReturnType<typeof newLoose> {
  const data: { loose?: ReturnType<typeof newLoose> } = model.userData;
  return (data.loose ??= newLoose());
}

/** How a tub's load has been moving, kept on the hold between steps. */
interface LoadMotion { pos: THREE.Vector3; vel: THREE.Vector3; accel: THREE.Vector3; seen: boolean }
/** A bed, tub or load space and what stands in it (vehicle/cargoHold.ts), as the shaking reads it. */
export interface LooseHold {
  items: { model: THREE.Object3D }[];
  anchors: THREE.Object3D[];
  room?: { x0: number; x1: number; z0: number; z1: number } | null;
  motion?: LoadMotion;
  backOpen?: () => boolean;
  holds(item: { model: THREE.Object3D }): boolean;
  yawFor(item: { model: THREE.Object3D }): number;
  dropOut(item: { model: THREE.Object3D }, back: THREE.Vector3, distance?: number): void;
}

/**
 * What the vehicle is doing to a load in a tub or load space, in the model's own frame: how it is accelerating (a corner, the brakes,
 * a pull away) turned round, and the slope's share of gravity (vehicle/looseThings.ts floorPush). Smoothed, since the physics steps.
 */
function loadPush(hold: LooseHold, quad: LoadQuad, dt: number): { x: number, z: number } {
  const m = (hold.motion ??= { pos: new THREE.Vector3(), vel: new THREE.Vector3(), accel: new THREE.Vector3(), seen: false });
  if (dt > 0 && m.seen) {
    const vel = quad.position.clone().sub(m.pos).divideScalar(dt);
    const a = vel.clone().sub(m.vel).divideScalar(dt);
    m.vel.copy(vel);
    if (vel.length() < 40 && a.length() < 30) m.accel.lerp(a.setY(0), 1 - Math.exp(-dt * 10)); // (a jump of position is not a push)
  }
  m.pos.copy(quad.position);
  m.seen = true;
  const inv = quad.model.getWorldQuaternion(new THREE.Quaternion()).invert();
  const a = m.accel.clone().applyQuaternion(inv);
  const g = new THREE.Vector3(0, -9.81, 0).applyQuaternion(inv);
  return floorPush(a, g);
}

/**
 * What stands in a bed shuffles about its spot with the shake of the vehicle, and a can shaken hard for long enough goes over. In a
 * tub or load space (`hold.room`) it also slides when the corner, the brakes or a slope push it, stops at the walls, and out of an open
 * back it goes over the edge.
 */
export function updateLooseBed(game: { loose: { p: typeof DEFAULT_LOOSE_PARAMS } }, hold: LooseHold, quad: LoadQuad, dt: number): void {
  const p = game.loose.p;
  const shake = quad.unit?.vibration?.intensity ?? 0;
  const push = hold.room ? loadPush(hold, quad, dt) : null;
  const open = hold.backOpen?.() ?? false;
  for (const item of hold.items) {
    if (!hold.holds(item)) continue;
    const m = item.model;
    const s = looseOf(m);
    shuffleStep(s, dt, shake, p);
    if (m.name === 'jerryCan') tipStep(s, dt, shake, p);
    const yaw = hold.yawFor(item) + s.twist;
    if (push && hold.room) {
      const spot = hold.anchors[m.userData.spot].position;
      const hit = slideStep(s, dt, push, slideLimits(hold.room, spot, m.name, hold.yawFor(item), open), p);
      if (m.name === 'jerryCan') slideTip(s, hit, p);
      if (open && fallsOut(hold.room.z0 - (spot.z + s.sz), shake, p)) {
        hold.dropOut(item, new THREE.Vector3(0, 0, -1).transformDirection(quad.model.matrixWorld).setY(0).normalize(), 0.5);
        continue;
      }
    }
    m.position.set(s.x + s.sx, s.tipped ? 0.18 : 0, s.z + s.sz); // on its side it sits half its width up
    m.rotation.order = 'YXZ';
    m.rotation.set(0, yaw, s.tipped ? Math.PI / 2 : 0);
  }
}
