// What the girls ask of you and teach each other (#1890, from game.ts): places to be (places.js), the favours she asks and holds against you
// (requests.js), her liking for a quad you ride, coaching her from the back (skills.js), your driving lessons (lessons.js) and comparing
// notes on the quads (comparingNotes.js). What each reads and what each of its events does; the per-frame parts are their features, and
// the game keeps a one-line method for each of these, as the chooser, the wheel, the panel and the console call them there. Tested on a
// stand-in game in tests/girlsActs.test.js.

import { stream } from '../core/random.ts';
import { isFine, type DEFAULT_PLACE_PARAMS } from './places.ts';
import { dozeStay } from './dozing.ts';
import { COACHING } from './skills.ts';
import { DRILLS } from './lessons.ts';
import { strengthOf } from '../vehicle/strength.ts';
import { fieldOf, girlOf, type ActGirl, type ActUnit, type Later } from './actsGame.ts';
import { ownDriveOrNull } from './companionDriving.ts';
import type { Chances } from '../core/random.ts';

/** A sitting spot (sitSpots.js). */
interface Spot { id?: string, kind?: string }

/** A girl, as these acts also read her: where she rests, her drive and her buzz. */
export interface TalkActGirl extends ActGirl {
  chance: Chances;
  isResting?: boolean;
  restPhase?: string | null;
  pendingSpot?: Spot | null;
  selfEvents: string[];
  content: { buzz: Record<string, number> }; // spec id -> how much of each seat's shake she has enjoyed (contentment.ts)
  currentSpot(): Spot | null;
  goRest(spot: Spot, o?: object): boolean;
  leaveRest(then?: () => void): void;
  others(): TalkActGirl[];
}

/** What these acts read of the game. */
export interface TalkActGame {
  seed: number;
  companions: TalkActGirl[];
  girlUnits: (ActUnit & { spec: object })[];
  weather: { name: string, rain: number };
  daylight?: { darkness: number } | null;
  places: { p: typeof DEFAULT_PLACE_PARAMS };
  restSpots: Spot[];
  favour: { add(id: string, n: number): void, mood(id: string): string };
  requests: {
    p: { doneFavour: number, ignoredFavour: number },
    openFor(id: string): { kind: string } | null,
    grudge(id: string): { kind: string, told?: boolean } | null,
  };
  skills: { p: { taughtFavour: number, nagFavour: number }, coach(id: string, skill: string, fitting: boolean): string };
  lessons: {
    p: { passFavour: number, graduateFavour: number },
    graduated: Record<string, boolean>,
    offers(o: { girls: string[] }): { girl: string }[],
    take(o: object): LessonEvent,
  };
  talkFloor: { left: number };
  banter?: { busy?: boolean } | null;
  gossip: { busy: boolean };
  menu: { isOpen: boolean };
  hud: { toast(text: string, seconds?: number): void };
  achievements: { note(id: string): void };
  later: Later;
  sunWarmth(): number;
}

/** Whether the favoured one crows: a stream of the game's seed for each game. */
const crowing = new WeakMap<object, () => number>();
const crowRandom = (game: TalkActGame): (() => number) => {
  let r = crowing.get(game);
  if (!r) crowing.set(game, (r = stream(game.seed, 'crowing')));
  return r;
};

const cap = (k: string): string => k[0].toUpperCase() + k.slice(1);

// Places to be ------------------------------------------------------------

/** What places to be needs to know (npc/places.ts): the rain, the spots and where each girl is at. */
export function placesContext(game: TalkActGame): object {
  return {
    rain: game.weather.rain,
    dark: game.daylight?.darkness ?? 0,
    fine: isFine(game.weather.name, game.weather.rain, game.places.p),
    sun: game.sunWarmth(),
    spots: game.restSpots,
    girls: game.companions.map((c) => {
      const spot = c.currentSpot();
      return { id: c.character.id, dozeWeight: c.params.dozeWeight, x: c.root.position.x, z: c.root.position.z, spot, state: c.fsm.is('idle') ? 'idle' : c.isResting && c.restPhase === 'sat' ? 'resting' : 'busy' };
    }),
  };
}

/** Where places to be sends her (places.js): to shelter, to doze, or off her spot. */
export interface PlaceAction { girl: string, do: string, spot: Spot, dark?: boolean }

/** Acts on places to be (npc/places.ts): running for the barn doorway (a choice she made), coming out once it's dry. */
export function handlePlaceAction(game: TalkActGame, a: PlaceAction): void {
  const c = girlOf(game.companions, a.girl);
  if (!c) return;
  if (a.do === 'shelter') {
    const go = (): void => {
      if (c.goRest(a.spot)) c.selfEvents.push(a.dark ? 'goInDark' : 'restRain');
      else c.pendingSpot = null;
    };
    c.pendingSpot = a.spot; // held for her while she gets up, so her friend picks another
    if (c.isResting) c.leaveRest(go);
    else go();
  } else if (a.do === 'doze') {
    c.pendingSpot = a.spot;
    if (c.goRest(a.spot, { stay: dozeStay(game.places.p, c.chance('doze')), doze: true })) c.selfEvents.push('dozeGo');
    else c.pendingSpot = null;
  } else if (a.do === 'leave') c.leaveRest();
}

// Favours she asks for ----------------------------------------------------

/** A favour asked, done or let lapse (requests.js). */
export interface RequestEvent { type: string, request: { girl: string, kind: string } }

/** Acts on favours (npc/requests.ts): asking (a choice she made, or the debug panel's), done, lapsed. */
export function handleRequestEvent(game: TalkActGame, e: RequestEvent): void {
  const r = e.request;
  const girl = girlOf(game.companions, r.girl);
  const kind = cap(r.kind);
  if (e.type === 'ask') girl?.voice.say(`ask${kind}`, { force: true });
  else if (e.type === 'done') {
    game.favour.add(r.girl, game.requests.p.doneFavour);
    girl?.voice.say(`thanks${kind}`, { force: true });
    // The favoured one crows if her friend's close enough to hear.
    const friend = girl?.others().find((o) => o.root.position.distanceTo(girl.root.position) < 12);
    if (girl && friend && game.favour.mood(r.girl) === 'favoured' && crowRandom(game)() < 0.6) game.later.add(4, () => girl.voice.say('gloatFavour', { force: true }));
  } else if (e.type === 'lapsed') game.favour.add(r.girl, game.requests.p.ignoredFavour);
}

/** Talking to her: she reminds you of what she asked, or holds a lapsed one against you (once). */
export function remindOfFavour(game: TalkActGame, her: ActGirl): void {
  const id = her.character.id;
  const open = game.requests.openFor(id);
  const grudge = game.requests.grudge(id);
  if (open) her.voice.say(`remind${cap(open.kind)}`, { force: true });
  else if (grudge && !grudge.told) {
    grudge.told = true;
    her.voice.say(`grudge${cap(grudge.kind)}`, { force: true });
  }
}

/** Whichever girl likes this quad best is pleased you're on it, or washing it. */
export function favourQuad(game: TalkActGame, unit: { id: string }, amount: number): void {
  for (const c of game.companions) if (c.voice.favourite === unit.id) game.favour.add(c.character.id, amount);
}

// Coaching and lessons ------------------------------------------------------

/**
 * Coaching lands on her by the same rules whoever gives it. `byYou` earns or costs you her favour; when the other girl
 * coaches her there's no favour, and the driver answers after the coach has finished speaking.
 */
export function applyCoaching(game: TalkActGame, c: ActGirl, key: string, byYou: boolean): void {
  const skill = fieldOf(COACHING, key, 'skill');
  if (!skill) return;
  const id = c.character.id;
  const drive = ownDriveOrNull(c.drive); // a tow or a wait in a bog has no moment to fit and nothing to boost
  const fitting = !!drive?.isMoment(skill);
  const result = game.skills.coach(id, skill, fitting);
  const say = (situation: string): unknown => (byYou ? c.voice.say(situation, { force: true }) : game.later.add(2.5, () => c.voice.say(situation, { force: true })));
  if (result === 'taught') {
    if (byYou) game.favour.add(id, game.skills.p.taughtFavour);
    // She does it right away where she can.
    if (skill === 'choke' && c.quad.choke > 0) c.quad.choke = 0;
    if (skill === 'mud' && drive) drive.boost = 2;
    say(`taught_${skill}`);
  } else if (result === 'nagged') {
    if (byYou) game.favour.add(id, game.skills.p.nagFavour);
    say('coachNagged');
  } else {
    say('coachWrongTime');
  }
}

/** The girls sat on the back of the manual quad you are driving (the only ones who can teach you). */
export function lessonGirls(game: TalkActGame, ridden: { quad: { manual?: boolean } } | null): string[] {
  const q = ridden?.quad;
  if (!q?.manual) return [];
  return game.companions.filter((c) => c.quad === q && c.fsm.is('seated') && c.seatKind === 'pillion').map((c) => c.character.id);
}

/** The lessons she could offer now, as offers for this girl (npc/lessons.ts). */
export function lessonOffers(game: TalkActGame, id: string, ridden: { quad: { manual?: boolean } } | null): object[] {
  return game.lessons.offers({ girls: lessonGirls(game, ridden) }).filter((o) => o.girl === id).map((o) => ({ ...o, take: () => handleLessonEvent(game, game.lessons.take(o)) }));
}

/** A step of a lesson (lessons.js). */
export interface LessonEvent { type: string, girl: string, drill?: string, why?: string }

/** Says what a lesson event means (the words are the girl's; passing a drill is worth her favour, finishing them all more). */
export function handleLessonEvent(game: TalkActGame, e: LessonEvent): void {
  const c = girlOf(game.companions, e.girl);
  if (!c) return;
  const say = (situation: string): unknown => c.voice.say(situation, { force: true });
  const p = game.lessons.p;
  if (e.type === 'begin') say('lessonBegin');
  else if (e.type === 'set') say(`lessonSet_${e.drill}`);
  else if (e.type === 'nudge') say('lessonNudge');
  else if (e.type === 'good') say(`lessonGood_${e.drill}`);
  else if (e.type === 'bad') say(`lessonBad_${e.why}`);
  else if (e.type === 'passed') {
    game.favour.add(e.girl, p.passFavour);
    game.hud.toast(`${c.name}: ${fieldOf(DRILLS, e.drill ?? '', 'label')}, passed`);
    if (!game.lessons.graduated[e.girl]) say(`lessonPassed_${e.drill}`);
  } else if (e.type === 'graduated') {
    game.favour.add(e.girl, p.graduateFavour);
    if (e.girl === 'amy') game.achievements.note('amysTest');
    say('lessonDone');
  } else if (e.type === 'end') {
    if (e.why === 'gaveUp') say('lessonGiveUp');
    else if (e.why === 'long') say('lessonBye');
  }
}

// What the girls make of the quads ------------------------------------------

/** The spec ids of the quads that have a hidden strength (vehicle/strength.ts): the only ones the girls have views about. */
export function strengthIds(game: TalkActGame): string[] {
  return game.girlUnits.filter((u) => strengthOf(u.spec)).map((u) => u.id);
}

/** What comparing notes needs to know (npc/comparingNotes.ts): the girls and their buzz, and whether anyone else is talking. */
export function comparingContext(game: TalkActGame): object {
  const exists = (id: string): boolean => game.girlUnits.some((u) => u.id === id);
  return {
    girls: game.companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().free, buzz: c.content.buzz })),
    floorFree: game.talkFloor.left <= 0 && !game.banter?.busy && !game.gossip.busy && !game.menu.isOpen,
    only: exists,
  };
}
