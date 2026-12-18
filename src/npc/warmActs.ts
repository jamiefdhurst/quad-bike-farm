// Warming up, starting up and practising (#1890, from game.ts): hands over an idling engine on a cold day (warming.js), a head start on
// your usual quad (headStart.js), sitting on it while it warms (warmSit.js) and Jess finding the bite point on a parked manual on her own
// (practising.js). What each reads and what each of its events does; the per-frame parts are their features (warmingFeature.ts and the
// rest), and the game keeps a one-line method for each of these, as the chooser, the panel and the console call them there. Tested on a
// stand-in game in tests/girlsActs.test.js.

import { isChilly } from './warming.ts';
import { needsStartingHandle } from './crankAttempt.ts';
import { girlOf, type ActGirl, type ActQuad, type ActUnit } from './actsGame.ts';

/** Where she sits while it warms (warmSitSpot on the game): a cab's passenger seat, or the back. */
export interface WarmSpot { cab?: string, back?: boolean }

/** What these acts read of the game. */
export interface WarmGame {
  companions: ActGirl[];
  girlUnits: ActUnit[];
  player: { position: ActQuad['position'], isRiding: boolean };
  weather: { warmth: number, rain: number };
  menu: { isOpen: boolean };
  recalling: unknown;
  favour: { mood(id: string): string };
  warming: { p: { coldBelow: number, wetAbove: number } };
  skills: { level(id: string, skill: string): number };
  warmSit: { begin(id: string): void, drop(id: string): void };
  warmSitQuads: Map<string, ActQuad>;
  practising: { p: { goRange: number }, drop(id: string): void, has(id: string): boolean, take(o: object): PractiseEvent };
  practiseQuads: Map<string, ActQuad>;
  bigs: { rideOf(id: string): { dismiss(id: string): void } | null | undefined };
  herOn(q: ActQuad): ActGirl | null;
  boardCab(c: ActGirl, cab: string, o: { passenger: boolean }): boolean;
  warmUpFor(c: ActGirl, unit: ActQuad['unit']): void;
}

/** The unit with this id. */
const unitOf = (game: WarmGame, id: string): ActUnit | undefined => game.girlUnits.find((u) => u.id === id);

// Warming their hands --------------------------------------------------

/** What warming hands needs to know (npc/warming.ts): the weather, the girls and the idling quads. */

/** The riders kept for a big vehicle (npc/utvRide.ts): every cab and UTV has them, as the JavaScript read them. */
function rideOf(game: WarmGame, id: string): { dismiss(id: string): void } {
  const ride = game.bigs.rideOf(id);
  if (!ride) throw new TypeError(`no riders kept for the ${id}`);
  return ride;
}

export function warmingContext(game: WarmGame): object {
  const girls = game.companions.map((c) => ({
    id: c.character.id,
    x: c.root.position.x,
    z: c.root.position.z,
    free: c.availability().free,
    warmSpec: c.warmingAt?.unit.id ?? null,
  }));
  const quads = game.girlUnits.map((u) => {
    const q = u.quad;
    const idling = q.engine.isRunning && !q.rider && !q.driver && !q.passenger && !q.isGhostRiding && q.speed < 0.3 && !game.herOn(q);
    return { id: u.id, x: q.position.x, z: q.position.z, idling };
  });
  return { weather: game.weather, girls, quads };
}

/** A step of warming hands (warming.js). */
export interface WarmingEvent { type: string, girl: string, spec?: string, join?: boolean, off?: boolean }

/** Acts on warming hands (npc/warming.ts): going (a choice she made), putting her hands out, leaving. */
export function handleWarmingEvent(game: WarmGame, e: WarmingEvent): void {
  const c = girlOf(game.companions, e.girl);
  if (!c) return;
  if (e.type === 'go') {
    const unit = unitOf(game, e.spec ?? '');
    if (unit && c.goWarm(unit.quad)) c.voice.say(e.join ? 'warmJoin' : 'warmGo', { urgent: true, chance: 0.8 });
  } else if (e.type === 'warm') c.voice.say('warmHands', { chance: 0.8 });
  else if (e.type === 'leave') {
    c.stopWarming();
    if (e.off) c.voice.say('warmOff', { force: true });
  }
}

// A head start on your usual quad ----------------------------------------

/** What the head start needs to know (npc/headStart.ts): the day, where you are, the girls and which quads could be started. */
export function headStartContext(game: WarmGame): object {
  const girls = game.companions.map((c) => ({
    id: c.character.id,
    x: c.root.position.x,
    z: c.root.position.z,
    free: c.availability().free,
    mood: game.favour.mood(c.character.id),
    own: c.claimedSpec,
  }));
  const quads = game.girlUnits.map((u) => {
    const q = u.quad;
    const claimed = game.companions.some((c) => c.quad === q && c.fsm.is('walking', 'starting'));
    const startable = !q.engine.isRunning && !q.rider && !q.driver && !q.passenger && !q.isTipped && !q.isGhostRiding && !game.herOn(q) && !claimed;
    return { id: u.id, x: q.position.x, z: q.position.z, startable };
  });
  const you = game.player.position;
  return { cold: isChilly(game.weather, game.warming.p), you: { x: you.x, z: you.z, onFoot: !game.player.isRiding }, girls, quads };
}

/** A head start chosen (headStart.js): whose, on which quad, and whether she warms it for you. */
export interface HeadStartEvent { type: string, girl: string, spec: string }

/** Acts on the head start (npc/headStart.ts): the favoured girl starting yours, or the neglected one starting her own (her choice). */
export function handleHeadStartEvent(game: WarmGame, e: HeadStartEvent): void {
  const c = girlOf(game.companions, e.girl);
  const unit = unitOf(game, e.spec);
  if (!c || !unit) return;
  const quad = unit.quad;
  if (c.takenByOther(quad, 'rider')) return;
  if (e.type === 'warmFor') return void game.warmUpFor(c, quad.unit);
  c.requestStart(quad);
  c.voice.say('snubGo', { urgent: true, force: true });
}

// Sitting on it while it warms ---------------------------------------------

/** She starts it (if it isn't running) and takes her seat to enjoy the warm-up. */
export function warmSitGo(game: WarmGame, c: ActGirl, unit: ActUnit, spot: WarmSpot | null): void {
  const q = unit.quad;
  const id = c.character.id;
  if (!spot || !c.fsm.is('idle')) return c.requestStart(q);
  game.warmSit.begin(id);
  game.warmSitQuads.set(id, q);
  const cab = spot.cab;
  const sit = (): void => {
    if (cab) {
      if (!game.boardCab(c, cab, { passenger: true })) game.warmSit.drop(id);
    } else {
      c.requestMount(q);
      c.seatedByChoice = false; // and stays there until you come, or she gives up
    }
  };
  if (q.engine.isRunning) sit();
  else if (cab && !needsStartingHandle(q)) {
    // In a cab she climbs in and starts it from the seat.
    if (game.boardCab(c, cab, { passenger: true })) {
      c.startFromSeat(q, { settleAt: 0.3, then: (ran) => { if (!ran) { game.warmSit.drop(id); rideOf(game, cab).dismiss(id); c.leaveTrailer(); } } });
    } else game.warmSit.drop(id);
  } else c.requestStart(q, { settleAt: 0.3, then: (ran) => (ran || q.engine.isRunning ? sit() : game.warmSit.drop(id)) });
}

// Practising on her own ---------------------------------------------------

/** The parked manual (a clutch of its own, nobody on it) she would go and practise on: the nearest she can sit on the back of, or null. */
export function practiseUnitFor(game: WarmGame, c: ActGirl): ActUnit | null {
  const taken = new Set(game.practiseQuads.values());
  const fit = (u: ActUnit): boolean => {
    const q = u.quad;
    return q.faults.hasClutch && !taken.has(q) && !q.rider && !q.driver && !q.passenger && !q.isTipped && !q.isGhostRiding && q.speed < 0.5 && !game.herOn(q)
      && c.mayRide(q) && !c.takenByOther(q) && c.canRidePillion(q) && q.position.distanceTo(c.root.position) <= game.practising.p.goRange;
  };
  return game.girlUnits.filter(fit).sort((a, b) => a.quad.position.distanceTo(c.root.position) - b.quad.position.distanceTo(c.root.position))[0] ?? null;
}

/** What practising needs to know (npc/practising.ts): each girl, whether she is free, the quad she'd use and how well she starts one. */
export function practiseContext(game: WarmGame): object {
  return {
    girls: game.companions.map((c) => {
      const id = c.character.id;
      const free = c.availability().free && !game.menu.isOpen && !game.recalling;
      return { id, free, unit: free ? practiseUnitFor(game, c)?.id ?? null : null, level: game.skills.level(id, 'starting') };
    }),
  };
}

/** She sets off to practise (practising.js): who, on which quad. */
export interface PractiseEvent { girl: string, unit: string }

/** She chose to practise (or the debug panel sent her): off to the quad, started first if it is off, then sat on the back of it. */
export function handlePractiseGo(game: WarmGame, e: PractiseEvent): void {
  const c = girlOf(game.companions, e.girl);
  const unit = unitOf(game, e.unit);
  if (!c || !unit) return void game.practising.drop(e.girl);
  const q = unit.quad;
  const id = c.character.id;
  game.practiseQuads.set(id, q);
  c.voice.say('practiseGo', { urgent: true, force: true });
  const sit = (): void => {
    c.requestMount(q);
    c.seatedByChoice = false; // she stays there until she has done, or you come
  };
  if (q.engine.isRunning) sit();
  else c.requestStart(q, { settleAt: 0.3, then: (ran) => (ran || q.engine.isRunning ? sit() : (game.practising.drop(id), game.practiseQuads.delete(id))) });
}

/** For the debug panel and the console: she goes now (the picked vehicle if it fits, else the nearest). Returns whether she set off. */
export function practiseNow(game: WarmGame, c: ActGirl, unit: ActUnit | null = null): boolean {
  const u = unit && unit.quad.faults.hasClutch && c.canRidePillion(unit.quad) && !unit.quad.rider && !unit.quad.driver ? unit : practiseUnitFor(game, c);
  if (!u || !c.fsm.is('idle') || game.practising.has(c.character.id)) return false;
  handlePractiseGo(game, game.practising.take({ girl: c.character.id, unit: u.id }));
  return true;
}
