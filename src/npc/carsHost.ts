// The girls' goes on the big vehicles and in their own cars, the L plates, Amy's driving test and the drive home (#1890, from game.ts): whether
// a vehicle is free to take, what the girls' chooser is told to offer, and what is done about each of their events. The per-frame parts are
// features (carsFeature.ts, tractorGoFeature.ts, lPlatesFeature.ts, drivingTestFeature.ts, goingHomeFeature.ts); the game keeps a line for each
// of these that the chooser, the wheel, the panel and the console call. Tested on a stand-in game in tests/contestsLoadParts.test.js.

import type * as THREE from 'three';
import { createRandom } from '../core/random.ts';
import { CAR_KINDS, CarGo, Borrowing } from './carGo.ts';
import { GO_KINDS, TractorGo } from './tractorGo.ts';
import { DEFAULT_TRACTOR_GO_DRIVE, DEFAULT_UTV_GO_DRIVE, DEFAULT_CAB_GO_DRIVE } from './companionDriving.ts';
import { DEFAULT_TRACTOR_START_PARAMS } from './tractorStart.ts';
import { DEFAULT_NOVICE_PARAMS } from '../vehicle/autoShifter.ts';
import { LPlates, meanSkill } from './lPlates.ts';
import { DrivingTest } from './drivingTest.ts';
import { DEFAULT_GOING_HOME_PARAMS, GoingHome, hasGone, leaveRoute, type HomeLayout } from './goingHome.ts';
import { FINCH_SPEC, GRIFFIN_SPEC } from '../vehicle/quadSpecs.ts';

/** The Tor, the Crag and the cars, yours too (#229): a cab with seats behind the wheel (`bigs.cabs()`). A bought car has no owner and is anyone's. */
export const CAB_KINDS: string[] = ['tor', 'crag', ...CAR_KINDS, 'vauclair'];

interface Spot { x: number; z: number }
interface Point extends Spot { y: number; set(x: number, y: number, z: number): void }

/** A vehicle, as these goes see it. */
interface GoQuad {
  model: THREE.Object3D; // where a girl's lunch bag is in its boot (game.ts handleLunchEvent)
  position: Point;
  speed: number;
  rider?: unknown;
  driver?: unknown;
  passenger?: unknown;
  isTipped?: boolean;
}
interface GoUnit { id: string; quad: GoQuad }
interface GoEntry { kind: string; unit?: GoUnit | null; spec: { owner?: string | null, name?: string, car?: boolean }; mount?: { bedBusy?: boolean } | null; bed?: { tip: number } | null }

/** The big vehicles (vehicle/bigFleet.ts), as these goes ask them. */
interface Fleet {
  of(x: unknown): GoEntry | undefined;
  get(x: string): GoEntry | undefined;
  first(kind: string): GoEntry | undefined;
  unitOf(x: string): GoUnit | null | undefined;
  allOf(kinds: string[]): GoEntry[];
}

/** A girl, as these goes see her. */
interface GoGirl {
  character: { id: string };
  name: string;
  params: { carGoWeight?: number };
  claimedSpec?: string | null;
  homeQuad?: unknown;
  quad?: unknown;
  onHayRide?: boolean;
  trailer?: unknown;
  root: { position: Point; visible: boolean };
  fsm: { is(...states: string[]): boolean; data?: { goal?: string } | null };
  voice: { say(key: string, o?: object): unknown, whichOf(id: string, ids: string[]): void };
  availability(o?: object): { free: boolean };
  requestDrive(q: GoQuad, o?: object): unknown;
  hold(why: string, words: string): void;
  release(why: string): void;
  syncCollider?(): void;
}

interface LaterLine { left: number; girl: GoGirl | undefined; key: string }
interface TestEvent { type: string; n?: number; of?: number; testDay?: number; fails?: number }
interface GoEvent { type?: string; girl: string; vehicle: string }

interface CarsGame {
  companions: GoGirl[];
  girlUnits: GoUnit[];
  units: GoUnit[];
  bigs: Fleet;
  riddenUnit: unknown;
  world: {
    layout: HomeLayout & { cars: Record<string, Spot> };
    fields?: { areaOf(x: number, z: number): string, clampToArea(area: string, x: number, z: number, margin: number): Spot } | null;
    heightAt(x: number, z: number): number;
  };
  farm: { day: number };
  skills: { levels: Record<string, Record<string, number>> };
  carGo: { p: { every: number, firstAfter: number }, clock: number, lastGo: Record<string, number | undefined>, started(id: string): void };
  tractorGo: { started(id: string): void };
  borrowing: Record<string, { out?: { withHer?: boolean, seen?: boolean } | null }>;
  drivingTest: { p: { passFavour: number, askWeight: number }, wantsPractice(day: number): boolean, goBegan(): void, startDay(day: number): TestEvent[] };
  goingHome: { p: typeof DEFAULT_GOING_HOME_PARAMS, describe(names: Record<string, string>): string };
  homeKinds: Record<string, string>;
  homeVia: Record<string, string>;
  tractorSeen: Record<string, object>;
  hayLater: LaterLine[];
  sulking: { p: { revSeconds: number }, knock(id: string, o: { neglected: boolean }): { kind: string } | null };
  favour: { add(id: string, amount: number): void, mood(id: string): string };
  sulkRev?: { quad: unknown, left: number } | null;
  dayEvents: { add(kind: string, o?: object): void };
  achievements: { note(what: string): void };
  hud: { toast(text: string, seconds?: number): void };
  tractorFree(unit?: GoUnit | null): boolean;
  girlGone(id: string): void;
}
type Read = keyof CarsGame;
/** Whether the game has these of what the goes read. Checked where each is read, not all at once: much of it is built late in the load, and
 * the stand-in games in tests/girlsChooseAUnit.test.js and the rest give only what the code they try reads. */
const given = <K extends Read>(g: object, names: readonly K[]): g is Pick<CarsGame, K> => names.every((n) => n in g);

/** What she says on setting off on a go in each kind (handleGoEvent, and the wheel's ask). */
const GO_LINES: Record<string, string> = { tractor: 'tractorGoAsk', utv: 'utvGoAsk', tor: 'torGoAsk', crag: 'cragGoAsk', finch: 'carGoOff', griffin: 'carGoOff', vauclair: 'carGoOff' };
/** On a go of hers she is busy with it: driving, getting on or off, cranking, or walking over to drive or crank it. */
const onIt = (c: GoGirl, q: GoQuad): boolean =>
  c.quad === q && (c.fsm.is('driving', 'mounting', 'dismounting', 'shuffling', 'cranking') || (c.fsm.is('walking') && ['drive', 'crank'].includes(c.fsm.data?.goal ?? '')));

/** A girl as a go in her own car reads her: free, her car if she has one here and whether it is free, and how keen she is. */
export interface CarGoGirl { free: boolean, car: string | null, carFree: boolean, weight: number, eager: boolean }

export class CarsHost {
  target: object;

  constructor(game: object) {
    this.target = game;
  }

  /** The game, as these of what the goes read; throws if it hasn't them. */
  private need<K extends Read>(...names: K[]): Pick<CarsGame, K> {
    const g = this.target;
    if (!given(g, names)) throw new Error(`the goes and the cars need ${names.join(', ')}`);
    return g;
  }

  private girl(id: string | undefined): GoGirl | undefined {
    return this.need('companions').companions.find((c) => c.character.id === id);
  }

  /** Which kind this unit is, or null. */
  goKindOf(quad: unknown): string | null {
    const kind = this.need('bigs').bigs.of(quad)?.kind; // either of two (#1342)
    return kind && GO_KINDS.includes(kind) ? kind : null;
  }

  /** Nobody is in or on it or on their way to it, it's stopped, and (for the tractor) nothing is hitched; for the UTV the bed is down and empty. */
  goFree(x: string): boolean {
    const g = this.need('bigs', 'tractorFree', 'companions');
    const { kind, unit, mount, bed } = g.bigs.get(x) ?? {}; // a kind (the first of it) or a unit id (that one, #1342)
    if (!unit) return false;
    if (kind === 'tractor') return g.tractorFree(unit);
    const q = unit.quad;
    const busy = (c: GoGirl): boolean => onIt(c, q) || (!!c.onHayRide && c.trailer === mount);
    if (kind === 'utv' && ((bed?.tip ?? 0) > 0.02 || mount?.bedBusy)) return false;
    return !q.rider && !q.driver && !q.passenger && !q.isTipped && q.speed < 0.5 && !g.companions.some(busy);
  }

  /**
   * Nobody is at the wheel, or on their way to it, and it's stopped. Unlike goFree, someone sat in the other seats (you, or her friend on the
   * bench) doesn't stop her taking the wheel, for the Tor and the Crag and the girls' cars.
   */
  driveFree(x: string): boolean {
    const g = this.need('bigs', 'companions');
    if (!CAB_KINDS.includes(g.bigs.get(x)?.kind ?? '')) return this.goFree(x);
    const unit = g.bigs.unitOf(x);
    if (!unit) return false;
    const q = unit.quad;
    return !q.rider && !q.driver && !q.isTipped && q.speed < 0.5 && !g.companions.some((c) => onIt(c, q));
  }

  /** She walks over and has a go at starting and driving the tractor, the UTV or the Tor or Crag. */
  startGo(c: GoGirl, x: string): void {
    const g = this.need('bigs', 'tractorSeen');
    const { kind, unit, spec } = g.bigs.get(x) ?? {}; // a kind (the first of it) or the unit she chose (#1342)
    if (!unit || !spec) return;
    if (!c.homeQuad && c.quad !== unit.quad) c.homeQuad = c.quad;
    if (spec.car && spec.owner) this.need('carGo').carGo.started(c.character.id); // her own car's go clock; a bought car's go is a go like the Tor's
    else this.need('tractorGo').tractorGo.started(c.character.id);
    g.tractorSeen[c.character.id] = { stalls: 0, hops: 0, crunches: 0, setOff: false, wasDriving: false, kind, vehicle: unit.id, joinRolled: false, joined: null };
    c.requestDrive(unit.quad);
  }

  /** What the L plates need to know (npc/lPlates.ts), or null without both girls. */
  lPlatesContext(): object | null {
    const g = this.need('girlUnits', 'skills', 'tractorFree');
    const amy = this.girl('amy');
    const jess = this.girl('jess');
    if (!amy || !jess) return null;
    const mine = g.girlUnits.find((u) => u.id === amy.claimedSpec);
    const near = mine ? Math.hypot(amy.root.position.x - mine.quad.position.x, amy.root.position.z - mine.quad.position.z) < 4 : false;
    return { amyFree: amy.availability().free, jessFree: jess.availability().free, amyByQuad: near, hasQuad: !!mine, confidence: meanSkill(g.skills.levels.amy), tractorFree: g.tractorFree() };
  }

  /** Acts on the L plates (npc/lPlates.ts): Jess taping them on and Amy moving them to the tractor (their choices), Amy peeling them off. */
  handleLPlateEvent(ev: { type: string }): void {
    const g = this.need('hayLater');
    const amy = this.girl('amy');
    const jess = this.girl('jess');
    if (ev.type === 'jessTape') {
      jess?.voice.say('lplateTape', { force: true });
      g.hayLater.push({ left: 4, girl: amy, key: 'lplateFound' });
    } else if (ev.type === 'amyPeel') {
      amy?.voice.say('lplatePeel', { force: true });
      g.hayLater.push({ left: 3.5, girl: jess, key: 'lplateCheek' });
    } else if (ev.type === 'amyStick') {
      amy?.voice.say('lplateStick', { force: true });
      g.hayLater.push({ left: 4, girl: jess, key: 'lplateTractor' });
    }
  }

  /** The morning of Amy's test (npc/drivingTest.ts): she is gone, hidden and held, and her car stays where it is until she is back. */
  startTestMorning(): void {
    const g = this.need('drivingTest', 'farm');
    if (!this.girl('amy')) return;
    for (const ev of g.drivingTest.startDay(g.farm.day)) this.handleDrivingTestEvent(ev);
  }

  /** Acts on Amy's test (npc/drivingTest.ts): what each girl says, her morning away, the result and what it is worth. */
  handleDrivingTestEvent(ev: TestEvent): void {
    const g = this.need('hayLater', 'hud', 'dayEvents', 'favour', 'achievements', 'drivingTest');
    const amy = this.girl('amy');
    const jess = this.girl('jess');
    if (!amy) return;
    const jessSays = (key: string, left = 4): void => {
      if (jess) g.hayLater.push({ left, girl: jess, key });
    };
    if (ev.type === 'practice') {
      amy.voice.say('testPractice', { force: true });
      if ((ev.n ?? 0) < (ev.of ?? 0)) jessSays('jessTestPractice', 6);
    } else if (ev.type === 'booked') {
      g.hud.toast(`Amy has booked her driving test, for day ${ev.testDay}`);
      g.hayLater.push({ left: 5, girl: amy, key: 'testBooked' });
      jessSays('jessTestBooked', 10);
    } else if (ev.type === 'nervous') {
      amy.voice.say('testNervous', { force: true });
      jessSays('jessTestNervous');
    } else if (ev.type === 'leaves') {
      amy.voice.say('testLeaves', { force: true });
      amy.hold('drivingTest', 'at her driving test');
      amy.root.visible = false;
      g.hud.toast('Amy has gone to her driving test, in the village');
      jessSays('jessTestLeaves', 1);
    } else if (ev.type === 'passed' || ev.type === 'failed') {
      this.testBack(amy);
      const passed = ev.type === 'passed';
      g.dayEvents.add(passed ? 'passedTest' : 'failedTest', { fails: ev.fails });
      if (passed) {
        g.favour.add('amy', g.drivingTest.p.passFavour);
        g.achievements.note('amyPassed');
      }
      amy.voice.say(passed ? 'testPassed' : 'testFailed', { force: true });
      jessSays(passed ? 'jessTestPassed' : 'jessTestFailed', 5);
      g.hud.toast(passed ? 'Amy passed her driving test' : 'Amy failed her driving test');
    }
  }

  /** She is back from the village: on foot by the Finch (someone dropped her), free again. */
  testBack(amy: GoGirl): void {
    const g = this.need('bigs', 'world');
    const at = g.bigs.first('finch')?.unit?.quad.position ?? g.world.layout.cars.finch;
    const x = at.x + 2.5;
    const z = at.z + 0.5;
    amy.root.position.set(x, g.world.heightAt(x, z), z);
    amy.syncCollider?.();
    amy.root.visible = true;
    amy.release('drivingTest');
  }

  /** What a go in her own car needs to know (npc/carGo.ts): for each girl, whether she is free and her car is. */
  carGoContext(ridden: unknown): { girls: Record<string, CarGoGirl | undefined> } {
    const g = this.need('companions', 'bigs', 'drivingTest', 'farm');
    const girls: Record<string, CarGoGirl | undefined> = {};
    for (const c of g.companions) {
      const id = c.character.id;
      const kind = CAR_KINDS.find((k) => g.bigs.first(k)?.unit && g.bigs.first(k)?.spec.owner === id) ?? null;
      const eager = id === 'amy' && kind === 'finch' && g.drivingTest.wantsPractice(g.farm.day); // learning to drive, and not out with you yet today
      girls[id] = { free: c.availability().free, car: kind, carFree: !!kind && this.goFree(kind) && ridden !== g.bigs.unitOf(kind), weight: (c.params.carGoWeight ?? 0) * (eager ? g.drivingTest.p.askWeight : 1), eager };
    }
    return { girls };
  }

  /** She takes her car out (npc/carGo.ts): she says so and goes, the same go as the Tor's and Crag's, down the road and back. */
  handleCarGoEvent(ev: GoEvent): void {
    const c = this.girl(ev.girl);
    if (!c) return;
    c.voice.say('carGoOff', { force: true });
    if (ev.girl === 'amy' && ev.vehicle === 'finch') this.need('drivingTest').drivingTest.goBegan();
    this.startGo(c, ev.vehicle);
  }

  /** The girls' cars in a line, for the Girls tab and the console: where each is, who has it, and when its owner next takes it out. */
  describeCars(): string {
    const g = this.need('companions', 'bigs', 'riddenUnit', 'borrowing', 'carGo');
    const { carGo } = g;
    const lines: string[] = [];
    for (const k of CAR_KINDS) {
      const l = g.bigs.first(k);
      const q = l?.unit?.quad;
      if (!l?.unit || !q) continue;
      const ownerId = l.spec.owner ?? '';
      const owner = this.girl(ownerId);
      const driver = g.riddenUnit === l.unit ? 'you' : g.companions.find((c) => c.quad === q && c.fsm.is('driving'))?.name;
      const aboard = g.companions.filter((c) => c.onHayRide && c.trailer === l.mount).map((c) => c.name);
      const out = g.borrowing[k]?.out;
      const next = Math.max(0, (carGo.lastGo[ownerId] ?? -Infinity) + carGo.p.every, carGo.p.firstAfter) - carGo.clock;
      const who = owner?.name ?? l.spec.owner;
      const parts = [driver ? `${driver} driving` : 'parked', aboard.length ? `${aboard.join(' and ')} in it` : null, out ? (out.withHer ? 'you have it, with her' : out.seen ? 'you have it, and she saw' : 'you have it, unseen') : null, next > 0 ? `${who} out in it in ${Math.round(next)} s` : `${who} may take it out`];
      lines.push(`${l.spec.name}: ${parts.filter(Boolean).join(', ')}`);
    }
    return lines.join('; ');
  }

  /** What a go on the big vehicles needs to know (npc/tractorGo.ts): who is free and which of them are free to take. */
  tractorGoContext(ridden: unknown): { free: Record<string, boolean>, vehicles: string[] } {
    const g = this.need('companions', 'bigs');
    const girlsFree: Record<string, boolean> = {};
    for (const c of g.companions) girlsFree[c.character.id] = c.availability().free;
    const youOn = !!ridden && GO_KINDS.includes(g.bigs.of(ridden)?.kind ?? '');
    // Each one by its id, so of two tractors she takes one (#1342); an owned car is its owner's alone (carGoContext), yours is yours, and a bought one is anyone's (#1343).
    const vehicles = g.bigs.allOf(GO_KINDS).filter((b) => b.unit && !b.spec.owner && this.goFree(b.unit.id) && ridden !== b.unit).map((b) => b.unit?.id ?? '');
    return { free: girlsFree, vehicles: youOn ? [] : vehicles };
  }

  /** Acts on a go on the big vehicles (npc/tractorGo.ts): Jess's go (her choice) or Amy's day. */
  handleGoEvent(ev: GoEvent): void {
    const g = this.need('bigs', 'units');
    const c = this.girl(ev.girl);
    if (!c) return;
    const ask = GO_LINES[g.bigs.get(ev.vehicle)?.kind ?? '']; // `vehicle` is the unit she chose (#1342)
    const id = g.bigs.unitOf(ev.vehicle)?.id;
    if (c.voice.say(ev.type === 'amyDay' ? 'tractorDay' : ask, { force: true }) && id) c.voice.whichOf(id, g.units.map((u) => u.id));
    this.startGo(c, ev.vehicle);
  }

  /** Who is going home and how far they have got, in a line (the console and the Girls tab). */
  describeGoingHome(): string {
    const g = this.need('goingHome', 'companions');
    return g.goingHome.describe(Object.fromEntries(g.companions.map((c) => [c.character.id, c.name])));
  }

  /** To her car and away (#1493): when sent, and again when found stood about on the way (npc/goingHomeFeature.ts). A drive ended short of the road isn't gone. */
  driveHome(c: GoGirl, id = c.character.id, car?: string, quad?: GoQuad): void {
    const g = this.need('world', 'goingHome', 'homeKinds', 'homeVia', 'bigs', 'girlGone');
    const kind = car ?? g.homeKinds[id];
    const q = quad ?? g.bigs.unitOf(kind)?.quad;
    if (!q) return;
    const { layout } = g.world;
    c.hold('goingHome', 'on her way home');
    const route = leaveRoute(layout.cars[kind], layout, g.goingHome.p, g.homeVia[id], q.position);
    c.requestDrive(q, { park: { route, light: true, then: () => hasGone(layout, g.goingHome.p, q.position, g.homeVia[id]) && g.girlGone(id) } });
  }

  /** Her own car, if it is on the farm and nobody is in it. */
  lunchCar(id: string): GoQuad | null {
    const owners: Record<string, { owner?: string }> = { finch: FINCH_SPEC, griffin: GRIFFIN_SPEC };
    const kind = CAR_KINDS.find((k) => owners[k]?.owner === id);
    const u = kind ? this.need('bigs').bigs.first(kind)?.unit : null;
    return u && Math.abs(u.quad.speed) < 0.3 ? u.quad : null;
  }

  /** You knock on the window of a Tor or Crag with a sulking girl in it. */
  knockOnWindow(c: GoGirl): void {
    const g: Pick<CarsGame, 'sulking' | 'favour' | 'hud' | 'sulkRev'> = this.need('sulking', 'favour', 'hud'); // sulkRev: set here, until her blip is done
    const id = c.character.id;
    const r = g.sulking.knock(id, { neglected: g.favour.mood(id) === 'neglected' });
    if (!r) return;
    g.hud.toast(r.kind === 'ignored' ? `You knock. ${c.name} doesn't look round` : 'You knock on the window', 1.5);
    if (r.kind === 'answer') c.voice.say('sulkAnswer', { force: true });
    else if (r.kind === 'rev') {
      c.voice.say('sulkAnswer', { force: true });
      g.sulkRev = { quad: c.quad, left: g.sulking.p.revSeconds };
    } else if (r.kind === 'pushed') c.voice.say('sulkPushed', { force: true });
  }

  /** The spot she brings it to, kept inside the field she's in (as a wander is), facing what she's lighting. */
  clampedSpot<S extends Spot & { yaw?: number }>(spot: S, target: Spot): S | (Spot & { yaw: number }) {
    const fields = this.need('world').world.fields;
    const area = fields?.areaOf(target.x, target.z);
    if (!fields || !area || area === 'out') return spot;
    const c = fields.clampToArea(area, spot.x, spot.z, area === 'road' || area === 'end' ? 1.5 : 3);
    return { x: c.x, z: c.z, yaw: Math.atan2(target.x - c.x, target.z - c.z) };
  }
}

/** What the set-up reads: the seeds and the day each is dealt from. What it builds is written on the game by name. */
interface CarsDayGame {
  seed: number;
  farmSeed: number;
  farm: { day: number };
  [built: string]: unknown;
}
const isCarsDayGame = (g: object): g is CarsDayGame => ['seed', 'farmSeed', 'farm'].every((n) => n in g);

/**
 * Having a go on the tractor: Jess takes it, Amy won't until her day (npc/tractorGo.ts); the girls' own numbers for driving it, the UTV and
 * the Tor or Crag are shared objects. The girls' own cars: each takes hers down the road now and then, and minds if you take it
 * (npc/carGo.ts); calling it a day sends them home in them (npc/goingHome.ts). Jess tapes L plates to Amy's quad; Amy peels them off, and once
 * she's confident they go on the tractor (npc/lPlates.ts). Amy's driving test (npc/drivingTest.ts): practices in the Finch with you beside
 * her, the booking, the nerves, the morning away, the result. Each from a stream of its own, so the L plates and the test are set up here, a
 * few lines before they were.
 */
export function setUpCarsDay(game: object): void {
  if (!isCarsDayGame(game)) throw new Error('the cars need the seeds and the day');
  game.tractorGo = new TractorGo(undefined, createRandom(game.seed ^ 0x70c0));
  game.tractorDrive = { ...DEFAULT_TRACTOR_GO_DRIVE };
  game.tractorStartParams = { ...DEFAULT_TRACTOR_START_PARAMS };
  game.noviceParams = { ...DEFAULT_NOVICE_PARAMS };
  game.utvDrive = { ...DEFAULT_UTV_GO_DRIVE }; // and the same for the UTV and the Tor or Crag (the same ranges)
  game.cabDrive = { ...DEFAULT_CAB_GO_DRIVE };
  const carGo = new CarGo(undefined, createRandom(game.seed ^ 0x0ca9));
  game.carGo = carGo;
  game.borrowing = Object.fromEntries(CAR_KINDS.map((k) => [k, new Borrowing(carGo.p)]));
  game.goingHome = new GoingHome();
  game.homeKinds = {}; // girl id -> the car she is driving home in
  game.homeVia = {}; // girl id -> 'lane' or 'backLane': which way she drives out (npc/goingHome.ts)
  game.lPlates = new LPlates(undefined, createRandom(game.seed ^ 0x1b1a));
  game.drivingTest = new DrivingTest(undefined, createRandom((game.farmSeed ^ 0x7e57) + game.farm.day * 7919));
  game.carsHost = new CarsHost(game);
}
