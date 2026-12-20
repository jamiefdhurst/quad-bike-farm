// Asking the girls (#1890, from game.ts): what she can be asked now and why not, waving, "I'll be a minute", a go on a big vehicle, her
// asking you along and your answer, the favours' view of the farm, your asking for a race, a drag run, the climb or the cones, and sending a
// girl to drive, to the ramp or to a cab. The game keeps a one-line delegate for each that the wheel, the chooser, the panel, the console and
// the features call. Tested on a stand-in game in tests/menusLoadParts.test.js.

import * as THREE from 'three';
import { ALONG_KINDS } from './askAlong.ts';
import { askProblems } from './asking.ts';
import { refuseCarLine } from './carGo.ts';
import { OFFER_KINDS } from './chooser.ts';
import { generalRequests } from './generalRequests.ts';
import { answerWave, DEFAULT_WAVE_PARAMS, WAVE_RANGES } from './playerWave.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { pickQuads, racesIn } from './race.ts';
import { girlOf, streamOf } from './menuGame.ts';
import { ownDrive } from './companionDriving.ts';
import type { Hud, Later, MenuGirl, MenuPlayer, MenuQuad, MenuUnit, Vec } from './menuGame.ts';

/** You can ask her for something general now: she is in one of these states and free to be asked (soft jobs and holds give way). */
export const askable = (c: MenuGirl, states: string[]): boolean => states.some((st) => c.fsm.is(st)) && c.availability({ asked: true, pull: true }).free;

/** Why she can't be asked something just now, for a greyed wheel option. */
export function busyWhy(c: MenuGirl): string {
  const why = c.availability({ asked: true, pull: true }).why;
  return why && why !== 'free' ? `she's ${why}` : 'she\'s busy';
}

/** Waving (npc/playerWave.ts): its tuning, registered where it was among the others, and when each girl last answered a wave. */
export function setUpWaving(game: { waveParams?: typeof DEFAULT_WAVE_PARAMS, lastWaveAnswer?: Map<string, number> }): void {
  const p = { ...DEFAULT_WAVE_PARAMS };
  game.waveParams = p;
  game.lastWaveAnswer = new Map(); // girl id -> game clock seconds she last answered a wave (wall clock)
  registerTuning(TUNE.girlsAndYou, 'Waving', p, WAVE_RANGES);
}

interface WaveGame {
  seed: number;
  companions: MenuGirl[];
  player: MenuPlayer;
  riddenUnit: MenuUnit | null;
  scene: unknown;
  waveParams: typeof DEFAULT_WAVE_PARAMS;
  lastWaveAnswer: Map<string, number>;
}

/** You wave (key 6). Each girl answers by where she is and what she is doing (npc/playerWave.ts). Returns what each did, for the tests and the console. */
export function waveAtGirls(game: WaveGame, { force = false, only = null }: { force?: boolean, only?: string | null } = {}): { id: string, kind: string }[] {
  const now = performance.now() / 1000;
  const you = game.player.position;
  const done = [];
  for (const c of game.companions) {
    const id = c.character.id;
    if (only && id !== only) continue;
    if (game.player.isRiding && game.riddenUnit?.quad === c.quad) continue; // she's on your quad: nothing to wave at
    const at = c.root.parent === game.scene ? c.root.position : c.quad?.position ?? c.root.position;
    const asked = c.availability({ asked: true, pull: true });
    const kinds = generalRequests({ state: c.fsm.name, avail: asked, youDistance: Math.hypot(at.x - you.x, at.z - you.z) });
    const s = {
      distance: Math.hypot(at.x - you.x, at.z - you.z),
      state: c.fsm.is('driving') ? 'driving' : c.fsm.name,
      askable: kinds.includes('come') || (c.fsm.is('driving') && asked.free),
      canPullUp: !!c.drive?.canWaveStop?.(),
      canRemark: c.availability().canRemark,
      since: force ? Infinity : now - (game.lastWaveAnswer.get(id) ?? -Infinity),
    };
    const answer = answerWave(s, game.waveParams, id, streamOf(game, 'wave'));
    if (!answer) continue;
    game.lastWaveAnswer.set(id, now);
    if (answer.kind === 'waveBack') {
      const from = { x: you.x, y: you.y + 1.5, z: you.z };
      // Her hand goes up, or Jess pulls a face instead (the camera's face reaction); if she can't, a wave.
      if (!c.react(answer.face ? 'face' : 'wave', { from, force: true })) c.react('wave', { from, force: true });
    } else if (answer.kind === 'comeOver') {
      c.interrupt();
      c.requestComeHere(you);
      c.voice.onRequest('come');
    } else if (c.drive && ownDrive(c.drive).waveStop(game.waveParams.driverWaits)) {
      c.voice.onRequest('stop');
    }
    done.push({ id, kind: answer.kind });
  }
  return done;
}

/** "I'll be a minute". */
export interface WaitGame {
  hud: Hud;
  readyWaiting: { begin(id: string): void, drop(id: string): void };
  readyQuads: Map<string, MenuQuad>;
  readyQuadFor(c: MenuGirl): MenuQuad | null;
  closeMenu(): void;
}

/** "I'll be a minute": she gets a quad going and sits on the back of it, revving and tooting, until you come. Returns whether she set off. */
export function askToWait(game: WaitGame, c: MenuGirl, forced = false): boolean {
  const id = c.character.id;
  const q = game.readyQuadFor(c);
  game.closeMenu();
  if (!q || !(forced ? c.fsm.is('idle') : askable(c, ['idle', 'walking', 'driving']))) {
    if (!forced) game.hud.toast(`${c.name} can't just now`);
    return false;
  }
  game.readyWaiting.begin(id);
  game.readyQuads.set(id, q);
  c.voice.say('readyGo', { force: true });
  const sit = (): void => {
    c.requestMount(q);
    c.seatedByChoice = false; // on the back, and she stays there until you come or give up
  };
  if (q.engine.isRunning) sit();
  else c.requestStart(q, { settleAt: 0.3, then: (ran) => (ran || q.engine.isRunning ? sit() : game.readyWaiting.drop(id)) });
  return true;
}

/** A go on a big vehicle. */
export interface GoGame {
  units: MenuUnit[];
  bigs: { get(x: string): { kind: string | null, spec?: { car?: unknown } | null } | null, unitOf(x: string): MenuUnit | null | undefined };
  tractorGo: { ask(id: string): string };
  goFree(x: string): boolean;
  startGo(c: MenuGirl, x: string): void;
}

/**
 * She can be asked to start it: stood about, it isn't running and nobody's on it or going to it. Either girl will, Amy too (she won't drive
 * them until her day, but she'll start them); on the Tor or Crag with a flat battery that means the starting handle.
 */
export function canAskStart(game: GoGame, c: MenuGirl, x: string): boolean {
  const q = game.bigs.unitOf(x)?.quad;
  return !!q && c.fsm.is('idle') && !q.engine.isRunning && game.goFree(x);
}

const GO_LINES: Record<string, [string | null, string]> = {
  tractor: ['tractorRefuse', 'tractorGoAsk'], utv: ['utvRefuse', 'utvGoAsk'], tor: ['torRefuse', 'torGoAsk'], crag: ['cragRefuse', 'cragGoAsk'],
  finch: [null, 'carGoOff'], griffin: [null, 'carGoOff'], vauclair: [null, 'carGoOff'],
};

/** You ask her for a go: Jess is thrilled, and Amy says no until her day has come. */
export function askDriveVehicle(game: GoGame, c: MenuGirl, x: string): void {
  const big = game.bigs.get(x);
  if (!big?.kind || !big.spec) throw new TypeError(`no ${x} on the farm to ask for a go on`); // the wheel offers only one that is here, as the JavaScript read it
  const { kind, spec } = big;
  const id = c.character.id;
  const line = GO_LINES[kind];
  const refuse = spec.car ? refuseCarLine(id, spec) : game.tractorGo.ask(id) === 'refuse' ? line[0] : null; // a bought car is nobody's: either may
  if (refuse) return void c.voice.say(refuse, { force: true });
  game.startGo(c, x);
  const unit = game.bigs.unitOf(x);
  if (c.voice.say(line[1], { force: true }) && unit) c.voice.whichOf(unit.id, game.units.map((u) => u.id)); // which of two (#1342)
}

/** What she asked you along to, kept until you answer: the two ways it goes, and what it does for her (npc/chooser.ts OFFER_KINDS). */
export interface AskGo { key: string, together: () => void, alone: () => void, satisfies: Record<string, number> | undefined, pace: string | null }
interface Pick { key: string; youRiding?: boolean; take: () => void; takeAlone?: () => void }
interface AskAlongEvent { girl: string; key: string }
/** Her asking you along. */
export interface AlongGame {
  companions: MenuGirl[];
  player: MenuPlayer;
  hud: Hud;
  menu: { isOpen: boolean };
  tryst: unknown;
  recalling: unknown;
  fallingOut: { active: boolean };
  favour: { standing(id: string): unknown, add(id: string, n: number): void, sulk(id: string, mood: unknown): void };
  askAlong: {
    p: { lapseAfter: number };
    clock: number;
    later: { girl: string, at: number }[];
    shouldAsk(id: string, key: string, ctx: object): boolean;
    ask(id: string, key: string): AskAlongEvent;
    answer(id: string, yes: boolean, o: object): { type: string, favour?: number, mood?: unknown } | null;
    pendingFor(id: string): { key: string, until: number } | null | undefined;
  };
  askGo: Record<string, AskGo | undefined>;
  startAsked(c: MenuGirl, go: AskGo | undefined, run: (() => void) | undefined): void;
}

const ALONG: Record<string, unknown> = ALONG_KINDS;
const OFFERS = OFFER_KINDS;

const alongKind = (key: string): { line: string, yes: string } => {
  const k = ALONG[key];
  if (!k || typeof k !== 'object' || !('line' in k) || !('yes' in k) || typeof k.line !== 'string' || typeof k.yes !== 'string') throw new Error(`No asking along for ${key}`);
  return { line: k.line, yes: k.yes };
};

/** She's chosen `pick`; if it's something to ask you along to, she asks and waits instead (returns true). */
export function askBeforeGoing(game: AlongGame, c: MenuGirl, pick: Pick, planned: boolean): boolean {
  const id = c.character.id;
  if (planned || !ALONG[pick.key] || (pick.key === 'race' && !pick.youRiding)) return false;
  const ask = game.askAlong;
  const ctx = {
    distance: c.root.position.distanceTo(game.player.position),
    youFree: !game.menu.isOpen && !game.tryst && !game.recalling,
    company: c.needs.company,
    askChance: c.params.askChance,
    fallenOut: game.fallingOut.active,
  };
  if (!ask.shouldAsk(id, pick.key, ctx)) return false;
  const offer = OFFERS[pick.key];
  game.askGo[id] = { key: pick.key, together: pick.take, alone: pick.takeAlone ?? pick.take, satisfies: offer?.satisfies, pace: offer?.pace ?? null };
  handleAskEvent(game, ask.ask(id, pick.key));
  return true;
}

/** She asks: she says so, stands waiting for you, and her wheel offers the answer. */
export function handleAskEvent(game: AlongGame, e: AskAlongEvent): void {
  const c = girlOf(game.companions, e.girl);
  if (!c) throw new Error(`No girl ${e.girl} to ask you along`);
  c.voice.say(alongKind(e.key).line, { force: true });
  c.hold('askAlong', 'asking you along');
  const p = game.player.position;
  c.attend({ x: p.x, y: p.y, z: p.z }, { weight: 3, seconds: game.askAlong.p.lapseAfter });
  game.hud.toast(`${c.name} is asking you along: talk to her`, 3);
}

/** You said yes or not now (or it lapsed): she goes with you, shrugs and goes alone, or sulks and goes later (askAlong.js). */
export function answerAsk(game: AlongGame, c: MenuGirl, yes: boolean): void {
  const id = c.character.id;
  const r = game.askAlong.answer(id, yes, { goesAnyway: c.params.askGoesAnyway, standing: game.favour.standing(id) });
  c.release('askAlong');
  if (!r) return;
  const go = game.askGo[id];
  if (r.favour) game.favour.add(id, r.favour);
  if (r.type === 'yes') {
    c.voice.say('askYes', { force: true });
    game.startAsked(c, go, go?.together);
  } else if (r.type === 'anyway') {
    c.voice.say('askAnyway', { force: true });
    game.startAsked(c, go, go?.alone);
  } else {
    c.voice.say('askSulk', { force: true });
    game.favour.sulk(id, r.mood);
    if (c.fsm.is('seated', 'mounting')) c.requestStandBeside();
  }
  if (r.type !== 'sulk') delete game.askGo[id];
}

/** For the debug panel and console: whether she has asked you along, and to what. */
export function askAlongState(game: AlongGame, id: string): string {
  const ask = game.askAlong.pendingFor(id);
  if (ask) return `asking you: ${alongKind(ask.key).yes.toLowerCase()} (${Math.max(0, Math.round(ask.until - game.askAlong.clock))} s left)`;
  const later = game.askAlong.later.find((l) => l.girl === id);
  if (later) return `sulking, goes alone in ${Math.max(0, Math.round(later.at - game.askAlong.clock))} s`;
  return 'no';
}

/** Her wheel options while she's asked you along: yes, or not now. */
export function askAlongWheelOptions(game: AlongGame, c: MenuGirl): { label: string, run: () => void }[] {
  const ask = game.askAlong.pendingFor(c.character.id);
  if (!ask) return [];
  return [
    { label: alongKind(ask.key).yes, run: () => answerAsk(game, c, true) },
    { label: 'Not now', run: () => answerAsk(game, c, false) },
  ];
}

interface RequestGame {
  companions: MenuGirl[];
  girlUnits: MenuUnit[];
  player: MenuPlayer;
  petrolCan: { held: boolean, model: { getWorldPosition(target: Vec): Vec } };
  bales: unknown;
  world: { props: { village?: { shape: { pubStop?: unknown } } | null }, cattleGrid?: unknown };
  bigs: { unitOf(kind: string): MenuUnit | null | undefined, of(x: unknown): { kind: string } | null | undefined };
}

/** What the favour logic needs to know about the farm right now. */
export function requestContext(game: RequestGame, ridden: MenuUnit | null): object {
  const pos = game.player.position;
  return {
    you: { x: pos.x, z: pos.z, onFoot: !game.player.isRiding },
    girls: game.companions.map((c) => ({
      id: c.character.id,
      x: c.root.position.x,
      z: c.root.position.z,
      free: c.availability().free,
      favourite: c.voice.favourite,
    })),
    quads: game.girlUnits.map((u) => ({
      id: u.id,
      x: u.quad.position.x,
      z: u.quad.position.z,
      muddy: Math.max(u.mud.state.body, u.mud.state.wheels),
      speed: u.quad.speed,
      ridden: u === ridden,
      hasPillion: u.quad.hasPillion,
      pillion: game.companions.find((c) => c.isSeated && c.quad === u.quad && c.seatKind !== 'rider')?.character.id ?? null,
      onGrid: (u.ride?.gridShare ?? 0) > 0,
      slams: u.quad.seatSlams.filter((x) => x.kind === 'pillion').length,
    })),
    can: { ...game.petrolCan.model.getWorldPosition(new THREE.Vector3()), held: game.petrolCan.held }, // it may be standing in the trailer
    bales: game.bales,
    pub: game.world.props.village?.shape.pubStop ?? null, // where you pull up at the village pub (the girls' 'take me to the pub')
    grid: !!game.world.cattleGrid,
    tractor: {
      exists: !!game.bigs.unitOf('tractor'),
      running: !!game.bigs.unitOf('tractor')?.engine.isRunning,
      mudguard: game.companions.find((c) => c.onHayRide && game.bigs.of(c.trailer)?.kind === 'tractor')?.character.id ?? null,
    },
  };
}

interface Gate { x: number; z: number }
interface Contest { active: boolean; forced: boolean }
/** One run from its start cones: asked for when you are near them. */
interface Run extends Contest { p: { nearStart: number } }
/** Your asking for a race, a drag run, the climb or the cones. */
export interface AskGame {
  companions: MenuGirl[];
  girlUnits: MenuUnit[];
  riddenUnit: MenuUnit | null;
  hud: Hud;
  recalling: unknown;
  fallingOut: { active: boolean };
  race: Contest;
  drag: Contest;
  hillClimb: Run;
  coneCourse: Run;
  pitClimb: { p: { nearStart: number }, distanceToStart(at: Vec): number } | null;
  climbGates: Gate[];
  coneGates: Gate[];
  ownership: { claims: Record<string, string | undefined> };
  asking: { kind: string, age: number, tried: number } | null;
  lastAsk: string | null;
  herOn(q: MenuQuad): MenuGirl | null | undefined;
  dragYou(ridden: MenuUnit): { near: boolean };
  raceYou(ridden: MenuUnit | null): { riding?: unknown };
}

/** Which starts you are at, on this quad, for what your wheel offers (the hill climb's cones, the cone course's, the drag strip). */
export function askNear(game: AskGame, ridden: MenuUnit): { climb: boolean, pit: boolean, cones: boolean, drag: boolean } {
  const q = ridden.quad;
  const within = (g: Gate, r: number): boolean => Math.hypot(q.position.x - g.x, q.position.z - g.z) < r;
  return {
    climb: within(game.climbGates[0], game.hillClimb.p.nearStart),
    pit: !!game.pitClimb && game.pitClimb.distanceToStart(q.position) < game.pitClimb.p.nearStart,
    cones: within(game.coneGates[0], game.coneCourse.p.nearStart),
    drag: game.dragYou(ridden).near,
  };
}

/** The girls as a race, drag run or climb sees them. While you are asking for it they can be taken from walking, sitting or driving too. */
export function askedGirls(game: { companions: MenuGirl[] }, asked: boolean): { id: string, name: string, free: boolean, why?: string }[] {
  return game.companions.map((c) => {
    const a = c.availability(asked ? { asked: true, pull: true } : {});
    return { id: c.character.id, name: c.name, free: a.free, why: a.why };
  });
}

/** The quads each girl could take. Asked, a girl may take the one she is already on, and the quad you are on is the only one never offered. */
export function askedOptions(game: AskGame, ridden: MenuUnit | null, asked: boolean): Record<string, string[]> {
  const options: Record<string, string[]> = {};
  for (const c of game.companions) {
    options[c.character.id] = game.girlUnits
      .filter((u) => {
        if (u === ridden || !racesIn(u.spec) || !c.mayRide(u.quad) || c.takenByOther(u.quad) || u.quad.bog.stuck) return false;
        if (!asked) return c.canDrive(u.quad) && !game.herOn(u.quad);
        const on = game.herOn(u.quad);
        return on ? on === c : c.canDrive(u.quad);
      })
      .map((u) => u.id);
  }
  return options;
}

/** Why nothing can start at all just now, for this kind of ask, or null. */
export function askBusy(game: AskGame, kind: string): string | null {
  if (game.recalling) return 'the bell has been rung and they are coming back';
  if (kind === 'climb' && game.hillClimb.active) return 'a girl is already out on the climb';
  if (kind === 'cones' && game.coneCourse.active) return 'a girl is already out on the cone course';
  if (kind !== 'climb' && game.hillClimb.active) return 'a girl is out on the hill climb';
  if (kind !== 'cones' && game.coneCourse.active) return 'a girl is out on the cone course';
  if (game.drag.active) return 'a drag race is on';
  if (game.race.active) return 'a race is on';
  if ((kind === 'climb' || kind === 'cones') && game.fallingOut.active) return 'the girls have fallen out';
  return null;
}

/** What would stop an ask for this kind working now: a list of sentences, empty if nothing (npc/asking.ts). The debug panel and console show it. */
export function askNow(game: AskGame, kind: string, ridden: MenuUnit | null = game.riddenUnit): string[] {
  const girls = askedGirls(game, true);
  const options = askedOptions(game, ridden, true);
  const distinct = kind === 'race' ? !!pickQuads(options, game.ownership.claims, () => 0) : null;
  return askProblems(kind, { girls, options, busy: askBusy(game, kind), riding: !!game.raceYou(ridden).riding, distinct });
}

/**
 * You ask the girls for a race, a drag run or the hill climb. It is a priority for them: they leave what they were doing, find a quad
 * and set off. If they cannot in `ASK_PATIENCE` seconds the ask is called off with the reason (updateAsk), so it is never silent.
 */
export function askGirls(game: AskGame, kind: string): void {
  const busy = askBusy(game, kind);
  if (busy) return game.hud.toast(`Not now: ${busy}`, 2.5);
  game.asking = { kind, age: 0, tried: 0 };
  game.lastAsk = null;
  if (kind === 'race') game.race.forced = true;
  else if (kind === 'drag') game.drag.forced = true;
  else if (kind === 'cones') game.coneCourse.forced = true;
  else game.hillClimb.forced = true;
  game.hud.toast(kind === 'race' ? 'Asking the girls for a race' : kind === 'drag' ? 'Asking for a drag race' : kind === 'cones' ? 'Asking for someone to run the cones against you' : 'Asking for someone to race you up the hill', 2);
}

/** Takes her from whatever she was doing to drive `quad` with these options (requestDrive's), stopping a drive or getting her up first. */
export function sendToDrive(c: MenuGirl, quad: MenuQuad, options: object): void {
  c.interrupt();
  c.warmingAt = null;
  if (c.fsm.is('resting')) return void c.leaveRest(() => c.requestDrive(quad, options));
  if (c.fsm.is('driving') && c.quad === quad && !c.drive?.race) return void c.stopDriving('off', () => c.requestDrive(quad, options));
  c.requestDrive(quad, options);
}

interface RampGame {
  girlUnits: MenuUnit[];
  later: Later;
  freeToTake(c: MenuGirl, u: MenuUnit): boolean;
}

/** Sends a girl (who is stood about) to take a quad to the ramp; `asked` for the debug panel's, where soft jobs give way. Returns whether she went. */
export function sendToRamp(game: RampGame, c: MenuGirl, line: string | null, { asked = false } = {}): boolean {
  if (!c.fsm.is('idle')) return false;
  const units = game.girlUnits.filter((u) => !u.quad.tractor && game.freeToTake(c, u));
  units.sort((a, b) => (c.ownsQuad(b.quad) ? 1 : 0) - (c.ownsQuad(a.quad) ? 1 : 0) || a.quad.position.distanceTo(c.root.position) - b.quad.position.distanceTo(c.root.position));
  const plan = c.jumpPlan();
  if (!units.length || !plan) return false;
  if (line) c.voice.say(line, { force: true });
  game.later.add(2, () => c.availability({ asked }).free && game.freeToTake(c, units[0]) && c.requestDrive(units[0].quad, { jump: plan })); // still free, and so is the quad
  return true;
}

interface CabGame {
  cabShelter: { force(id: string, ctx: unknown, reason: string, cab: unknown): object | null | undefined };
  cabShelterContext(): unknown;
  handleCabEvent(e: object): void;
}

/** The debug panel's and the console's way to send a girl to a cab now. Returns whether she set off. */
export function sendToCab(game: CabGame, id: string, reason = 'rain', cab: unknown = null): boolean {
  const e = game.cabShelter.force(id, game.cabShelterContext(), reason, cab);
  if (e) game.handleCabEvent(e);
  return !!e;
}
