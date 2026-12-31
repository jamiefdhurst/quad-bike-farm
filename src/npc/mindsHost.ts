// The girls' minds in the running game: each girl's needs and mood moving with her day, and every couple of seconds weighing what she could
// do against them and taking the best (needs.js, chooser.js). The offers come from the features that have moved out of game.ts and are asked
// here. It is a feature on the list (src/features.ts), which builds it as game.mindsHost and runs updateMinds() each frame; .claude/rules/girls-minds.md
// has the rules.

import * as THREE from 'three';
import { choose, mainNeed, needsMetBy, nextThink, OFFER_KINDS, DRY_SCORES, DRY_SCORE_RANGES, type Offer } from './chooser.ts';
import { agendaKey } from './agenda.ts';
import { GO_KINDS } from './tractorGo.ts';
import { showOffBoost } from '../world/kids.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { defineFeature } from '../core/feature.ts';
import { TALK_PARAMS, MOUTH_TALK_PARAM_RANGES } from './mouthTalk.ts';
import { GAZE_PARAMS, EYE_GAZE_PARAM_RANGES } from './eyeGaze.ts';
import { DEFAULT_CALL_PARAMS, CALL_PARAM_RANGES, callThem, callSummary, type CallAnswer } from './callThem.ts';
import { nearestNamedSpot } from './spotNames.ts';
import { underCover } from './soaking.ts';
import type { MeetPost } from './meetPost.ts';
import { MoverWatchHost, type MoverWatchGame } from './moverWatchHost.ts';
import { GirlShedHost, type GirlShedGame } from './girlShedHost.ts';
import { DEFAULT_FAR_WALK_PARAMS, FAR_WALK_PARAM_RANGES, splitFar, liftOffer, howShePlans, liftDrop, onTheWay } from './farWalk.ts';
import type { Girl } from './girlsHost.ts';
import type { GirlQuad } from './girlState.ts';
import type { Lift } from './companionDriving.ts';

/** Where each kind of offer takes her, by the name of the place (`farPlaces`); a kind not listed has no place to walk to, or one near her by its own range. */
export const FAR_PLACE_OF_KIND: Record<string, string | undefined> = {
  hut: 'hut', flask: 'flask', fire: 'fire',
  tea: 'barn', lunch: 'barn', biscuit: 'barn', jumper: 'barn', coat: 'barn', helmet: 'barn', benchWork: 'barn', shedCompressor: 'barn', shedWasher: 'barn', generatorStart: 'barn', goIn: 'barn',
};

type FarParams = typeof DEFAULT_FAR_WALK_PARAMS;
type CallParams = typeof DEFAULT_CALL_PARAMS;

/** A point on the ground. */
interface Flat { x: number, z: number }

/** An offer as a feature makes it: for one girl, by her id. */
type FeatureOffer = Offer & { girl?: unknown, mode?: unknown };

/** What the offers' filter reads: whose it is, and its key. */
interface Mine { key: string, weight?: number, girl?: unknown }

/** An offer she can take: what it is, how keen, and taking it (what a feature's host does about it). */
type Taken = { key: string, weight?: number, for?: string, girl?: unknown, take(): unknown, takeAlone?: () => unknown };

/** A lift the far way, as liftOffer made it (#1066). */
interface LiftPlan { key: string, girl: unknown, weight?: number, place: Flat, how: string, for: string }

/** One of the features the girls take offers from: what it offers for its context, and the event taking one makes. */
interface Offering {
  offers(ctx?: unknown): FeatureOffer[];
  take(o: FeatureOffer, ...more: unknown[]): unknown;
}

/** A feature with a race or a course running, which holds the others back. */
type Running = Offering & { active: unknown };

/** The vehicle you are on, as a girl's mind reads it. */
interface Ridden { quad?: GirlQuad | null }

/** The game as the girls' minds read it: the girls, the features that make offers and how each is handled, and the world about them. */
export interface MindsGame extends MoverWatchGame, GirlShedGame {
  companions: Girl[];
  guard: { run(name: string, fn: () => void): void };
  favour: GirlShedGame['favour'] & { setWant(id: string, want: number): void };
  weather: { def: { sky: { sunIntensity: number } }, rain: number, sunUp: number, target: number, warmth: number, chill: number };
  trafficHost: NonNullable<MoverWatchGame['trafficHost']> & { kidsWatching: boolean, kidsParams: Parameters<typeof showOffBoost>[2], girlChose(c: Girl, key: string): void, meet: Pick<MeetPost, 'offers' | 'take'> };
  lessonGirls(ridden: Ridden | null | undefined): string[];
  askBeforeGoing(c: Girl, pick: Taken, planned: Taken | null): boolean;
  world: MoverWatchGame['world'] & GirlShedGame['world'] & {
    fields: { hill?: { waitSpot?: Flat | null } | null, route(from: Flat, to: Flat, climb: unknown): Flat[] };
    layout: { yard?: Flat | null, bonfire: Flat };
    inBarn(x: number, z: number): boolean;
  };
  player: { position: THREE.Vector3 };
  phoneAudio?: { whistle(loudness: number): void } | null;
  leaveRides(c: Girl): void;
  hud: { toast(text: string, seconds?: number): void };
  hutHost: Offering & { spots?: Flat[] | null, inside(x: number, z: number): boolean, warmsAt(x: number, z: number): boolean };
  flaskSpot?: Flat | null;
  fireSpots?: Flat[] | null;
  cabShelterContext(): unknown;
  cabShelter: Offering & { of(id: string): { state?: string } | null | undefined };
  warming: Offering;
  warmingContext(): unknown;
  handleWarmingEvent(e: unknown): void;
  handleCabEvent(e: unknown): void;
  places: Offering;
  placesContext(): unknown;
  handlePlaceAction(e: unknown): void;
  dares: Offering;
  daresContext(): unknown;
  handleDare(e: unknown): void;
  phoneCalls: Offering;
  phoneContext(): unknown;
  handlePhoneCall(e: unknown): void;
  girlBench: Offering & NonNullable<GirlShedGame['girlBench']>;
  girlBenchContext(): unknown;
  handleGirlBench(e: unknown): void;
  trailerGuide: Offering;
  trailerGuideContext(ridden: Ridden | null | undefined): unknown;
  handleTrailerGuide(e: unknown): void;
  workLight: Offering;
  workLightContext(c: Girl): unknown;
  handleWorkLight(e: unknown): void;
  hayLoading?: Offering | null;
  fieldWork: { hayLoadContext(): unknown, handleHayLoad(e: unknown): void };
  lostOffers(c: Girl): Taken[];
  toolBoard: { borrowOffers(c: Girl): Taken[] };
  generatorStart: Offering;
  generatorStartContext(): unknown;
  handleGeneratorStart(e: unknown): void;
  tidyUp: Offering;
  tidyUpHost: { context(): unknown, handle(e: unknown): void };
  tidyLoad: Offering;
  tidyLoadContext(): unknown;
  handleTidyLoad(e: unknown): void;
  tea: Offering;
  teaContext(ridden: Ridden | null | undefined): unknown;
  handleTeaEvent(e: unknown): void;
  flask: Offering;
  flaskContext(ridden: Ridden | null | undefined): unknown;
  handleFlaskEvent(e: unknown): void;
  lunch: Offering & { phase(id: string): string | null | undefined };
  lunchContext(): unknown;
  handleLunchEvent(e: unknown): void;
  fireSit: Offering & { seatsLeft(spots: number): unknown };
  fireSitContext(): unknown;
  handleFireEvent(e: unknown): void;
  requests: Offering;
  requestContext(ridden: Ridden | null | undefined): unknown;
  handleRequestEvent(e: unknown): void;
  jumpers: Offering;
  coats: Offering & { worn: Record<string, unknown> };
  layers: { context(): unknown, handleJumperEvent(e: unknown): void, handleCoatEvent(e: unknown): void };
  headgear: Offering;
  headgearContext(): unknown;
  handleHeadgearEvent(e: unknown): void;
  dieselMistake: Offering;
  dieselContext(ridden: Ridden | null | undefined): unknown;
  handleDieselEvent(e: unknown): void;
  pranks: Offering;
  prankContext(ridden: Ridden | null | undefined): unknown;
  handlePrankEvent(e: unknown): void;
  conkerOffers(c: Girl, ridden: Ridden | null | undefined): Taken[];
  rockPrankOffers(c: Girl): Taken[];
  headStart: Offering;
  headStartContext(): unknown;
  handleHeadStartEvent(e: unknown): void;
  practising: Offering;
  practiseContext(): unknown;
  handlePractiseGo(e: unknown): void;
  nicking: Offering;
  nickContext(ridden: Ridden | null | undefined): unknown;
  handleNickEvent(e: unknown): void;
  bigs: { unitOf(kind: string): unknown };
  tractorGo: Offering;
  tractorGoContext(ridden: Ridden | null | undefined): unknown;
  handleGoEvent(e: unknown): void;
  carGo: Offering;
  carGoContext(ridden: Ridden | null | undefined): unknown;
  handleCarGoEvent(e: unknown): void;
  tryst: unknown;
  romance: Offering;
  romanceContext(): unknown;
  handleRomanceEvent(e: unknown): void;
  lessonOffers(id: string, ridden: Ridden | null | undefined): Taken[];
  lPlatesContext(): unknown;
  lPlates: Offering;
  handleLPlateEvent(e: unknown): void;
  recalling: unknown;
  comparingContext(): unknown;
  makeUp: Offering;
  makeUpContext(): unknown;
  handleMakeUp(e: unknown): void;
  convoy: Offering;
  convoyContext(ridden: Ridden | null | undefined): unknown;
  handleConvoyEvent(e: unknown): void;
  drag: Running;
  hillClimb: Running;
  coneCourse: Running;
  race: Running;
  raceContext(ridden: Ridden | null | undefined): unknown;
  handleRaceEvent(e: unknown): void;
  dragContext(ridden: Ridden | null | undefined): unknown;
  dragApproach(e: unknown, ridden: Ridden | null | undefined): void;
  climbContext(ridden: Ridden | null | undefined, kind?: string): unknown;
  startHillClimb(e: unknown): void;
  startConeCourse(e: unknown): void;
  comparing: Offering;
  runComparing(e: unknown): void;
  pair: Offering;
  pairContext(): unknown;
  handlePairEvent(e: unknown): void;
  scene: THREE.Object3D;
  units: (GirlShedGame['units'][number] & { model: string })[];
  riddenUnit?: Ridden | null;
  camera: { position: Flat };
  needsOther?: THREE.Vector3;
  bonfire: { warms(distance: number): boolean };
  daylight?: { hour?: number } | null;
}

/** `x`, which is there whenever this is reached: as the old code read it, a TypeError if not. */
function needs<T>(x: T | null | undefined, what: string): T {
  if (x === null || x === undefined) throw new TypeError(`${what} is missing`);
  return x;
}

export class MindsHost {
  declare g: MindsGame;
  declare needsAt: THREE.Vector3 | null;
  declare farParams: FarParams;
  declare callParams: CallParams;
  declare moverWatch: MoverWatchHost;
  declare girlShed: GirlShedHost;
  declare ridden?: Ridden | null;

  constructor(game: MindsGame) {
    this.g = game;
    this.needsAt = null;
    this.farParams = { ...DEFAULT_FAR_WALK_PARAMS }; // how far she walks on her own choice (npc/farWalk.ts)
    registerTuning(TUNE.girlsDo, 'Far is far', this.farParams, FAR_WALK_PARAM_RANGES);
    this.callParams = { ...DEFAULT_CALL_PARAMS }; // calling them from your wheel (npc/callThem.ts)
    registerTuning(TUNE.girlsDo, 'Calling them', this.callParams, CALL_PARAM_RANGES);
    registerTuning(TUNE.girlsDo, 'Getting dry', DRY_SCORES, DRY_SCORE_RANGES); // what a soaked girl goes for first, both girls (npc/chooser.ts, #609)
    registerTuning(TUNE.girlsThemselves, 'Talking mouth', TALK_PARAMS, MOUTH_TALK_PARAM_RANGES); // both girls' mouths as they talk (npc/mouthTalk.ts, #178), shared by every MouthTalk
    registerTuning(TUNE.girlsThemselves, 'Eyes', GAZE_PARAMS, EYE_GAZE_PARAM_RANGES); // where both girls' eyes look, ahead of their heads (npc/eyeGaze.ts, #179), shared by every EyeGaze
    this.moverWatch = new MoverWatchHost(game); // coming over to watch the vehicle mover (npc/moverWatchHost.ts, #1349)
    this.girlShed = new GirlShedHost(game); // a girl at the compressor or the parts washer (npc/girlShedHost.ts, #328)
  }

  /**
   * The girls' minds (npc/needs.ts, npc/chooser.ts): each girl's needs move with what she's doing and where she is, and every couple of
   * seconds while she's free she weighs what she could do against them and takes the best. With autonomy off nothing new starts. A
   * girl only doing something idle (sat resting, warming her hands) weighs only the urgent things, like shelter from the rain.
   */
  updateMinds(dt: number, ridden: Ridden | null | undefined): void {
    const g = this.g;
    this.ridden = ridden; // for what she does once a lift has got her there (liftArrived)
    g.guard.run('updateGirlShed', () => this.girlShed.update(dt)); // a girl at the compressor or the parts washer: her steps, and the job done on the vehicle (npc/girlShedHost.ts)
    g.guard.run('updateMoverWatch', () => this.moverWatch.update()); // a girl watching the vehicle mover: her line once she's there, and let go when it's done (npc/moverWatchHost.ts)
    for (const c of g.companions) {
      c.farFrom = this.farParams.liftFrom; // how far she walks on her own choice or follows you on foot (npc/farWalk.ts)
      this.watchLift(c, ridden, dt);
      const ctx = this.needsContext(c);
      c.needs.update(dt, ctx, c.params);
      g.favour.setWant(c.character.id, c.needs.attention); // her jealousy is what 'neglected' is made of (favour.js)
      const swing = c.mood.update(dt, c.needs, ctx, c.params);
      if (swing && c.availability().canRemark) c.voice.say(swing === 'low' ? 'moodLow' : 'moodHigh', { chance: 1 });
      c.wetNow = ctx.wet;
      c.warmedNow = ctx.warmed; // and what warms and chills her, for how soaked she is (updateSoaking)
      c.chillNow = ctx.chill;
      // What the day is doing, for the ways she waits about (npc/waiting.ts): the cold, the sun, a shower coming on.
      const w = g.weather;
      c.waitWeather = { chill: ctx.chill, wet: ctx.wet, sun: Math.min(1, w.def.sky.sunIntensity / 2.6) * (1 - w.rain) * w.sunUp, clouding: Math.max(0, w.target - w.rain), shiver: c.soaked.cold };
      c.intent.update(dt, `${c.fsm.name}:${c.fsm.data?.goal ?? ''}`);
      c.memory.update(dt, c.params);
      // What she has in mind for the day, said early on once she's stood about with nothing holding her (npc/agenda.ts).
      if (c.agenda.due(dt) && c.availability().canRemark) {
        c.agenda.mention();
        c.voice.say(agendaKey(String(c.agenda.id)), { chance: 1 }); // (due only with one in mind)
      }
      const m = c.mind;
      m.since += dt;
      if ((m.thinkIn -= dt) > 0) continue;
      m.thinkIn = nextThink(c.params.thinkEvery, c.params.sleepySlowThink * c.needs.sleep, c.chance('think')); // sleepy, she thinks slowly
      if (!c.params.ownMind) {
        m.waiting = 'her own mind is off';
        continue;
      }
      const a = c.availability();
      // Sat about on a quad of her own choosing she can choose to get off; doing something idle, only something urgent takes her.
      const sitting = !a.free && (c.sittingAbout() || g.lessonGirls(ridden).includes(c.character.id));
      const urgentOnly = !a.free && !sitting && c.interruptible();
      if (!a.free && !urgentOnly && !sitting) {
        m.waiting = a.why;
        continue;
      }
      m.waiting = null;
      // Something you stopped her doing is still on her mind, so she's keener on it for a while (npc/intent.ts).
      // Sleepy, she can't be bothered with anything but a doze (companionParams: sleepyLazy).
      const lazy = 1 - c.params.sleepyLazy * c.needs.sleep;
      let offers = this.farWalkOffers(c, ridden, this.offersFor(c, ridden)).map((o) => ({ ...o, weight: (o.weight ?? NaN) * c.intent.boost(o.key, c.params) * c.memory.weight(o.key) * c.agenda.boost(o.key, c.params) * showOffBoost(o.key, g.trafficHost.kidsWatching, g.trafficHost.kidsParams) * (o.key === 'doze' || OFFER_KINDS[o.key]?.urgent ? 1 : lazy * c.mood.keen(c.params)) }));
      if (sitting) offers = offers.filter((o) => OFFER_KINDS[o.key]?.fromSeat);
      else if (urgentOnly) offers = offers.filter((o) => OFFER_KINDS[o.key]?.urgent);
      // Free again with a plan to carry on (npc/plans.ts): the second part, if it's still on offer, is taken without weighing.
      const planned = a.free ? c.intent.nextStep(offers) : null;
      const { pick: chosen, scored } = choose(c.needs, offers, c.params, c.chance('choose'));
      const pick = planned ?? chosen;
      // What she weighed and didn't take, for the debug panel's "nearly chose".
      m.scored = scored.filter((s) => s.offer !== pick).slice(0, 4).map((s) => ({ key: s.offer.key, score: s.score }));
      if (!pick) continue;
      const need = mainNeed(pick, c.needs);
      g.trafficHost.girlChose(c, pick.key);
      // Wanting company, she may ask you along first and wait for your answer (npc/askAlong.ts).
      if (g.askBeforeGoing(c, pick, planned)) {
        m.last = { key: pick.key, need, score: scored[0].score, asking: true };
        m.since = 0;
        continue;
      }
      pick.take();
      c.needs.met(needsMetBy(pick)); // a lift meets what she is going for (#1066)
      c.chose();
      // She walks to it at its pace, and on her way she can be stopped (npc/intent.ts).
      c.pace = needs(OFFER_KINDS[pick.key], 'offer kind').pace ?? null;
      if (c.intent.chose(pick.key, `${c.fsm.name}:${c.fsm.data?.goal ?? ''}`)) c.voice.say('resumed', { urgent: true, chance: 0.8 });
      else {
        // Something that went badly or well before: she says so now and then (npc/memory.ts).
        const feeling = c.memory.attitude(pick.key, c.params);
        if (feeling) c.voice.say(feeling < 0 ? 'memoryWary' : 'memoryKeen', { urgent: true, chance: c.params.memoryLineChance });
      }
      m.last = { key: pick.key, need, score: scored[0].score };
      m.since = 0;
    }
  }

  /**
   * Whether she is waiting at the hill's foot, where the girls wait while you go up it (#690): about 250 m from the hut and the flask rock, so
   * her range to either is counted from here, and the way up is the lift that far-is-far gives her (npc/farWalk.ts).
   */
  waitingAtFoot(c: Pick<Girl, 'root'>): boolean {
    const w = this.g.world.fields?.hill?.waitSpot;
    return !!w && Math.hypot(c.root.position.x - w.x, c.root.position.z - w.z) < this.farParams.waitingRadius;
  }

  /**
   * You call them from your wheel (npc/callThem.ts): a whistle, then each girl in earshot who is free comes to you, or calls back where she is.
   * Returns what each did, for the console and the panel.
   */
  callThem(): CallAnswer[] {
    const g = this.g;
    const you = g.player.position;
    g.phoneAudio?.whistle(this.callParams.loudness);
    const answers = callThem(g.companions.map((c) => ({ id: c.character.id, distance: c.root.position.distanceTo(you), free: c.availability({ asked: true }).free })), this.callParams);
    for (const a of answers) {
      const found = g.companions.find((o) => o.character.id === a.id);
      if (a.answer === 'come') {
        const c = needs(found, 'girl'); // (each answer is one of theirs)
        c.interrupt();
        g.leaveRides(c);
        c.requestComeHere(you);
        c.voice.say('calledComing', { force: true });
      } else if (a.answer === 'here') {
        const c = needs(found, 'girl');
        c.voice.say(`called_${needs(nearestNamedSpot(c.root.position.x, c.root.position.z), 'named spot').id}`, { force: true });
      }
    }
    const said = callSummary(answers);
    if (said) g.hud.toast(said, 2.5);
    return answers;
  }

  /** The places an offer can take her to, in the world: { hut, flask, fire, barn } as { x, z } (any that this farm lacks left out). */
  farPlaces(): Record<string, Flat | null | undefined> {
    const g = this.g;
    const L = g.world.layout;
    const hut = g.hutHost?.spots?.[0];
    return { hut, flask: g.flaskSpot, fire: g.fireSpots?.[0], barn: L.yard && { x: L.yard.x, z: L.yard.z } };
  }

  /**
   * Far is far (npc/farWalk.ts): an offer that would take her more than the walking limit on foot is put aside, and in its place she is
   * offered one lift: asking you if you are close and sat still with room on the back, or a quad of her own to take there.
   */
  farWalkOffers(c: Girl, ridden: Ridden | null | undefined, offers: Taken[]): Taken[] {
    const g = this.g;
    const p = this.farParams;
    const here = c.root.position;
    const from = { x: here.x, z: here.z };
    const places = this.farPlaces();
    const route = (to: Flat): Flat[] => g.world.fields.route(from, to, c.climbRoute?.()).map((pt) => ({ x: pt.x, z: pt.z })); // on foot, over a shut gate as she'd walk it
    const placeOf = (o: Taken): Flat | null | undefined => {
      const kind = FAR_PLACE_OF_KIND[o.key];
      return kind ? places[kind] : null;
    };
    const { near, far } = splitFar(offers, from, placeOf, route, p);
    if (!far.length) return offers;
    const yours = ridden?.quad;
    const quad = c.quads?.find((q) => c.canDrive(q) && !q.rider && q.position.distanceTo(c.root.position) < p.liftFrom * 0.4);
    const how = howShePlans({
      youDistance: yours ? yours.position.distanceTo(c.root.position) : Infinity,
      youStopped: !!yours && Math.abs(yours.speed) < 0.5,
      youRoom: !!yours && c.canRidePillion(yours),
      quadFree: !!quad,
    }, p);
    const lift = liftOffer(far, how, p);
    if (!lift) return near;
    const kept = far.find((f) => f.offer.key === lift.for)?.offer ?? null;
    const take = (): void => this.takeLift(c, lift, yours, quad, kept);
    return [...near, { ...lift, take }];
  }

  /**
   * She goes the far way: onto the back of your quad, or on a quad of her own, driving to the place by the gateways (herDriving's outing,
   * one way: she parks near it). `c.lift` remembers what for (#1066): got there, she gets off and does it (`liftArrived`).
   */
  takeLift(c: Girl, lift: LiftPlan, yours: GirlQuad | null | undefined, quad: GirlQuad | null | undefined, kept: Taken | null = null): void {
    const l: Lift = { for: lift.for, place: lift.place, how: lift.how, quad: lift.how === 'ask' ? yours : quad, since: 0, boarded: false, parkWithin: this.farParams.liftParkWithin, arrive: () => this.liftArrived(c, lift, kept) };
    c.lift = l;
    if (lift.how === 'ask') {
      c.selfEvents.push('join'); // "Shove up, I want a ride"
      c.requestMount(needs(yours, 'your quad'), { ownChoice: true, seat: 'pillion' }); // (asked only when you are on one)
      return;
    }
    c.outingTo = { name: 'where she was going', x: lift.place.x, z: lift.place.z };
    c.requestDrive(needs(quad, 'quad')); // (planned only with one free)
  }

  /**
   * On the back of your quad for a lift (#1066), each frame: once she is sat on it she says where she wants to go, and when you stop within
   * `liftDropWithin` of the place she gets off and does what she went for. Off it any other way, or never on it, the lift is forgotten. On a
   * quad of her own the drive's end does it (companionDriving.endDrive); this only forgets one that never got her there.
   */
  watchLift(c: Girl, ridden: Ridden | null | undefined, dt: number): void {
    const l = c.lift;
    if (!l) return;
    l.since = (l.since ?? NaN) + dt;
    const p = this.farParams;
    // Taken off it on the way (your wheel, the bell, anything else she was asked to do): the lift is off, so a later ride doesn't count as it.
    if (!l.boarded && !onTheWay({ how: l.how, state: String(c.fsm.name), goal: c.fsm.data?.goal, sameQuad: c.quad === l.quad })) {
      c.lift = null;
      if (l.how !== 'ask') c.outingTo = null;
      return;
    }
    if (l.how !== 'ask') {
      if (l.since > p.liftGiveUp && !c.fsm.is('driving')) c.lift = null;
      return;
    }
    const yours = ridden?.quad;
    const on = !!yours && c.quad === yours && c.fsm.is('seated');
    const distance = on && yours ? Math.hypot(yours.position.x - needs(l.place, 'lift\'s place').x, yours.position.z - needs(l.place, 'lift\'s place').z) : Infinity;
    const what = liftDrop({ boarded: l.boarded, on, stopped: on && !!yours && Math.abs(yours.speed) < 0.5, distance, since: l.since }, p);
    if (what === 'board') {
      l.boarded = true;
      const where = FAR_PLACE_OF_KIND[String(l.for)];
      if (where) c.voice.say(`liftTo_${where}`, { urgent: true, waitTurn: true, chance: 1 }); // liftLines.js
    } else if (what === 'gone') c.lift = null;
    else if (what === 'off') {
      c.lift = null;
      c.requestStandBeside(needs(yours, 'your quad')); // (she is on it)
      c.afterDismount = l.arrive;
    }
  }

  /**
   * A lift has got her to the place (#1066): she does what she went for, asked afresh now she is near it, or failing that (someone else got
   * the seat, it went out of range) the offer she set off for. Its needs were met when she took the lift (needsMetBy).
   */
  liftArrived(c: Girl, lift: Pick<LiftPlan, 'for'>, kept: Taken | null): string | null {
    const offer = this.offersFor(c, this.ridden ?? null).find((o) => o.key === lift.for) ?? kept;
    if (!offer) return null;
    offer.take();
    c.pace = OFFER_KINDS[offer.key]?.pace ?? null;
    return offer.key;
  }

  /** The Girls tab's and the console's "lift" (girlActions.ts): she takes a free quad to the shepherd's hut, parks, gets off and sits in it. */
  debugLift(c: Girl, quad: GirlQuad, kind = 'hut'): boolean {
    const place = this.farPlaces()[String(FAR_PLACE_OF_KIND[kind])];
    if (!place) return false;
    this.takeLift(c, { key: 'lift', girl: c.character.id, place, how: 'quad', for: kind }, null, quad);
    return true;
  }

  /** Everything this girl could choose to do now (npc/chooser.ts): her boredom choices and what the moved features offer her. */
  offersFor(c: Girl, ridden: Ridden | null | undefined): Taken[] {
    const g = this.g;
    const id = c.character.id;
    const mine = <O extends Mine>(list: O[], act: (o: O) => unknown): Taken[] => list.filter((o) => o.girl === id).map((o) => ({ ...o, take: () => act(o) }));
    const girlOf = (o: FeatureOffer): Girl => needs(g.companions.find((g) => g.character.id === o.girl), 'girl'); // (an offer is one of theirs)
    const cabs = g.cabShelterContext();
    return [
      ...c.boredOffers(c.viewer),
      ...mine(g.warming.offers(g.warmingContext()), (o) => g.handleWarmingEvent(g.warming.take(o))),
      ...mine(g.cabShelter.offers(cabs), (o) => {
        const e = g.cabShelter.take(o, cabs);
        if (e) g.handleCabEvent(e);
      }),
      ...mine(g.places.offers(g.placesContext()), (o) => g.handlePlaceAction(g.places.take(o))),
      ...mine(g.dares.offers(g.daresContext()), (o) => g.handleDare(g.dares.take(o))),
      ...mine(g.phoneCalls.offers(g.phoneContext()), (o) => g.handlePhoneCall(g.phoneCalls.take(o))),
      ...mine(g.girlBench.offers(g.girlBenchContext()), (o) => g.handleGirlBench(g.girlBench.take(o))),
      ...mine(g.trailerGuide.offers(g.trailerGuideContext(ridden)), (o) => g.handleTrailerGuide(g.trailerGuide.take(o))),
      ...mine(this.moverWatch.offers(), (o) => this.moverWatch.take(o)),
      ...mine(g.trafficHost.meet.offers(), () => g.trafficHost.meet.take()), // Jess coming over to meet the post at the barn door (npc/meetPost.ts, #1557)
      ...mine(this.girlShed.offers(), (o) => this.girlShed.take(o)),
      ...mine(g.workLight.offers(g.workLightContext(c)), (o) => {
        c.voice.say('workLightOffer', { urgent: true, force: true });
        g.handleWorkLight(g.workLight.take(o));
      }),
      ...mine(g.hayLoading?.offers(g.fieldWork.hayLoadContext()) ?? [], (o) => {
        girlOf(o).voice.say('hayGo', { urgent: true, force: true });
        g.fieldWork.handleHayLoad(needs(g.hayLoading, 'hay loading').take(o));
      }),
      ...g.lostOffers(c),
      ...g.toolBoard.borrowOffers(c), // Jess borrowing a tool off the board (#517)
      ...mine(g.generatorStart.offers(g.generatorStartContext()), (o) => {
        girlOf(o).voice.say('generatorGo', { urgent: true, force: true });
        g.handleGeneratorStart(g.generatorStart.take(o));
      }),
      ...mine(g.tidyUp.offers(g.tidyUpHost.context()), (o) => g.tidyUpHost.handle(g.tidyUp.take(o))),
      ...mine(g.tidyLoad.offers(g.tidyLoadContext()), (o) => {
        girlOf(o).voice.say(o.mode === 'load' ? 'tidyLoadIn' : 'tidyLoadOut', { urgent: true, force: true });
        g.handleTidyLoad(g.tidyLoad.take(o));
      }),
      ...mine(g.tea.offers(g.teaContext(ridden)), (o) => g.handleTeaEvent(g.tea.take(o))),
      ...mine(g.flask.offers(g.flaskContext(ridden)), (o) => g.handleFlaskEvent(g.flask.take(o))),
      ...mine(g.lunch.offers(g.lunchContext()), (o) => g.handleLunchEvent(g.lunch.take(o))),
      ...mine(g.hutHost.offers(), (o) => g.hutHost.take(o)),
      ...mine(g.fireSit.offers(g.fireSitContext()), (o) => g.handleFireEvent(g.fireSit.take(o, g.fireSit.seatsLeft(needs(g.fireSpots, 'fire spots').length)))),
      ...mine(g.requests.offers(g.requestContext(ridden)), (o) => g.handleRequestEvent(g.requests.take(o))),
      ...mine(g.jumpers.offers(g.layers.context()), (o) => g.layers.handleJumperEvent(g.jumpers.take(o))),
      ...mine(g.coats.offers(g.layers.context()), (o) => g.layers.handleCoatEvent(g.coats.take(o))), // her own coat where she left it, first (#186)
      ...mine(g.headgear.offers(g.headgearContext()), (o) => g.handleHeadgearEvent(g.headgear.take(o))),
      ...mine(g.dieselMistake.offers(g.dieselContext(ridden)), (o) => g.handleDieselEvent(g.dieselMistake.take(o))),
      ...mine(g.pranks.offers(g.prankContext(ridden)), (o) => g.handlePrankEvent(g.pranks.take(o))),
      ...g.conkerOffers(c, ridden),
      ...g.rockPrankOffers(c),
      ...mine(g.headStart.offers(g.headStartContext()), (o) => g.handleHeadStartEvent(g.headStart.take(o))),
      ...mine(g.practising.offers(g.practiseContext()), (o) => g.handlePractiseGo(g.practising.take(o))),
      ...mine(g.nicking.offers(g.nickContext(ridden)), (o) => g.handleNickEvent(g.nicking.take(o))),
      ...(GO_KINDS.some((k) => g.bigs.unitOf(k)) ? mine(g.tractorGo.offers(g.tractorGoContext(ridden)), (o) => g.handleGoEvent(g.tractorGo.take(o))) : []),
      ...mine(g.carGo.offers(g.carGoContext(ridden)), (o) => g.handleCarGoEvent(g.carGo.take(o))),
      ...this.lPlateOffers(id),
      ...this.togetherOffers(c, ridden),
      ...(g.tryst ? [] : mine(g.romance.offers(g.romanceContext()), (o) => {
        const e = g.romance.take(o);
        if (e) g.handleRomanceEvent(e);
      })),
      ...g.lessonOffers(id, ridden),
      ...c.seatOffers(),
    ];
  }

  /** The L plates, as offers for this girl (npc/lPlates.ts). */
  lPlateOffers(id: string): Taken[] {
    const g = this.g;
    const ctx = g.lPlatesContext();
    if (!ctx) return [];
    return g.lPlates.offers(ctx).filter((o) => o.girl === id).map((o) => ({ ...o, take: () => g.handleLPlateEvent(g.lPlates.take(o)) }));
  }

  /** The things the two of them do together, as offers for this girl: a ride together, a race, Jess's drag dare, comparing notes. */
  togetherOffers(c: Girl, ridden: Ridden | null | undefined): Taken[] {
    const g = this.g;
    if (g.recalling) return [];
    const id = c.character.id;
    const mine = <O extends Mine>(list: O[], act: (o: O) => unknown): Taken[] => list.filter((o) => o.girl === id).map((o) => ({ ...o, take: () => act(o) }));
    const compare = g.comparingContext();
    return [
      ...mine(g.makeUp.offers(g.makeUpContext()), (o) => g.handleMakeUp(g.makeUp.take(o))),
      ...mine(g.convoy.offers(g.convoyContext(ridden)), (o) => g.handleConvoyEvent(g.convoy.take(o))),
      ...(g.drag.active || g.hillClimb.active || g.coneCourse.active
        ? []
        : mine(g.race.offers(g.raceContext(ridden)), (o) => g.handleRaceEvent(g.race.take(o))).map((o) => ({
            ...o,
            takeAlone: () => g.handleRaceEvent(g.race.take({ ...o, youRiding: null })), // she goes without you after a not now
          }))),
      ...(g.race.active || g.hillClimb.active || g.coneCourse.active ? [] : mine(g.drag.offers(g.dragContext(ridden)), (o) => g.dragApproach(g.drag.take(o), ridden))),
      ...mine(g.hillClimb.offers(g.climbContext(ridden)), (o) => g.startHillClimb(g.hillClimb.take(o))),
      ...mine(g.coneCourse.offers(g.climbContext(ridden, 'cones')), (o) => g.startConeCourse(g.coneCourse.take(o))),
      ...mine(g.comparing.offers(compare), (o) => g.runComparing(g.comparing.take(o, compare))),
      ...mine(g.pair.offers(g.pairContext()), (o) => g.handlePairEvent(g.pair.take(o))),
    ];
  }

  /** What moves a girl's needs this frame (npc/needs.ts): the cold where she is, who's near, how fast she's going, what she's at. */
  needsContext(c: Girl): NeedsContext {
    const g = this.g;
    const p = c.params;
    const at = c.root.getWorldPosition(this.needsAt ??= new THREE.Vector3());
    const inBarn = g.world.inBarn(at.x, at.z);
    const inCab = g.cabShelter.of(c.character.id)?.state === 'in';
    const inHut = g.hutHost.inside(at.x, at.z);
    const onBoard = c.root.parent !== g.scene;
    const hers: unknown = c.quad; // (the shed's view of a unit's quad and hers are the same vehicle, typed apart)
    const aboardSpec = onBoard && c.quad ? g.units.find((u) => u.quad === hers)?.model ?? null : null; // a cab or a roof keeps the rain off her too
    const covered = underCover({ inBarn, inCab, inHut, aboardSpec });
    c.coveredNow = covered; // in the barn, the hut or a cab, for what she says about the dark (companionVoice.watchWeather)
    const w = g.weather;
    // A dull or wet day feels cold (as warming hands always had it), and a cold one colder.
    const dayChill = Math.min(1, Math.max(0, (0.6 - w.warmth) / 0.6) * 0.8 + w.chill * 0.5);
    const ridingWith = onBoard && (g.riddenUnit?.quad === c.quad || c.others().some((o) => o.quad === c.quad && o.root.parent !== g.scene));
    const youAway = Math.hypot(g.camera.position.x - at.x, g.camera.position.z - at.z);
    let near = youAway;
    let friendAway = Infinity;
    let friendFromYou = Infinity;
    for (const o of c.others()) {
      const op = o.root.getWorldPosition(g.needsOther ??= new THREE.Vector3());
      friendAway = Math.min(friendAway, op.distanceTo(at));
      friendFromYou = Math.min(friendFromYou, Math.hypot(g.camera.position.x - op.x, g.camera.position.z - op.z));
    }
    near = Math.min(near, friendAway);
    // Jealousy (the attention need): you're with her if you're close or she's on your quad; she's with her friend if one is close.
    const youNear = youAway < p.needAttentionRange || (onBoard && g.riddenUnit?.quad === c.quad);
    const speed = onBoard && c.quad ? Math.abs(c.quad.speed) : 0;
    return {
      chill: covered ? 0 : dayChill,
      cold: c.soaked.cold, // soaked through and chilled by it: it keeps her wanting somewhere warm (needs.js)
      soak: c.soaked.soak, // how wet she is: she wants to get dry (needs.js, #609)
      wet: !covered && w.rain > 0.25 && !g.coats.worn[c.character.id], // a wax jacket keeps the rain off
      warmed: !!c.warmingAt || inCab || inBarn || g.hutHost.warmsAt(at.x, at.z) || g.bonfire.warms(Math.hypot(at.x - g.world.layout.bonfire.x, at.z - g.world.layout.bonfire.z)),
      alone: near > p.needLonelyRange && !ridingWith,
      together: near < p.needCloseRange || ridingWith,
      thrill: Math.min(1, speed / 12 + (onBoard && c.quad?.airborne ? 0.5 : 0)),
      active: c.fsm.is('walking', 'driving', 'mounting', 'dismounting', 'starting', 'cranking', 'pushing', 'pranking', 'boarding', 'shuffling'),
      sitting: c.fsm.is('resting', 'seated', 'onTrailer'),
      dozing: c.isDozing,
      hour: g.daylight?.hour ?? 12, // hunger builds towards lunchtime (needs.js)
      eating: g.lunch.phase(c.character.id) === 'eat',
      idle: c.availability().free || c.sittingAbout(), // sat about on a quad she chose is as good as stood about
      purposeRate: c.purposeRate ?? 0,
      youNear,
      withFriend: friendAway < p.needCloseRange,
      youWithFriend: friendFromYou < p.needAttentionRange,
    };
  }
}

/** What moves her needs this frame (needsContext). */
interface NeedsContext {
  chill: number; cold: number; soak: number; wet: boolean; warmed: boolean; alone: boolean; together: boolean; thrill: number; active: boolean;
  sitting: boolean; dozing: boolean; hour: number; eating: boolean; idle: boolean; purposeRate: number; youNear: boolean; withFriend: boolean;
  youWithFriend: boolean;
}

// On the feature list (src/features.ts, #1890): every frame, first of the girls' stage. It registers its own tuning as it is made, as the
// tests that make one alone expect.
export const mindsFeature = defineFeature({
  name: 'updateMinds',
  stage: 'girls: village',
  tier: 'tenth',
  why: 'notices',
  needs: [
    'seed', 'askBeforeGoing', 'bench', 'bigs', 'bonfire', 'cabShelter', 'cabShelterContext', 'camera', 'carGo', 'carGoContext', 'climbContext',
    'coats', 'companions', 'comparing', 'comparingContext', 'coneCourse', 'conkerOffers', 'convoy', 'convoyContext', 'dares',
    'daresContext', 'daylight', 'dieselContext', 'dieselMistake', 'drag', 'dragApproach', 'dragContext', 'farm', 'favour', 'fieldWork',
    'fireSit', 'fireSitContext', 'fireSpots', 'flask', 'flaskContext', 'flaskSpot', 'generatorStart', 'generatorStartContext', 'girlBench',
    'girlBenchContext', 'guard', 'handleCabEvent', 'handleCarGoEvent', 'handleConvoyEvent', 'handleDare', 'handleDieselEvent',
    'handleFireEvent', 'handleFlaskEvent', 'handleGeneratorStart', 'handleGirlBench', 'handleGoEvent', 'handleHeadStartEvent',
    'handleHeadgearEvent', 'handleLPlateEvent', 'handleLunchEvent', 'handleMakeUp', 'handleNickEvent', 'handlePairEvent', 'handlePhoneCall',
    'handlePlaceAction', 'handlePractiseGo', 'handlePrankEvent', 'handleRaceEvent', 'handleRequestEvent', 'handleRomanceEvent',
    'handleTeaEvent', 'handleTidyLoad', 'handleTrailerGuide', 'handleWarmingEvent', 'handleWorkLight', 'hayLoading', 'headStart',
    'headStartContext', 'headgear', 'headgearContext', 'herOn', 'hillClimb', 'hud', 'hutHost', 'jumpers', 'lPlates', 'lPlatesContext',
    'layers', 'leaveRides', 'lessonGirls', 'lessonOffers', 'lostOffers', 'lunch', 'lunchContext', 'makeUp', 'makeUpContext', 'marketTalk',
    'nickContext', 'nicking', 'notebook', 'ownership', 'pair', 'pairContext', 'phoneAudio', 'phoneCalls', 'phoneContext', 'places',
    'placesContext', 'player', 'practiseContext', 'practising', 'prankContext', 'pranks', 'race', 'raceContext', 'recalling',
    'requestContext', 'requests', 'riddenUnit', 'rockPrankOffers', 'romance', 'romanceContext', 'runComparing', 'scene', 'shed',
    'shedParams', 'startConeCourse', 'startHillClimb', 'tea', 'teaContext', 'tidyLoad', 'tidyLoadContext', 'tidyUp', 'tidyUpHost',
    'toolBoard', 'tractorGo', 'tractorGoContext', 'trafficHost', 'trailerGuide', 'trailerGuideContext', 'tryst', 'units', 'warming',
    'warmingContext', 'weather', 'workLight', 'workLightContext', 'world',
  ],
  field: 'mindsHost',
  setup: (game: MindsGame) => new MindsHost(game),
  update: (host, frame) => host.updateMinds(frame.dt, frame.ridden),
});
