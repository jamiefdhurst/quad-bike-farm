// Building the girls as the farm loads (#1890, from Game.load): each girl and her voice, how she is wired to the farm (favour, rows, the
// romance, her skills, places to sit), her ways about the yard, the jumpers, coats and helmets on the barn's rail and hooks, and what she
// has on today. Game.load calls each at the point its block stood, so nothing is built in another order and nothing a seed deals changes:
// what is dealt from the farm's seed (her clothes, her polo's buttons, whose quad is whose, the colours on the rail) draws from the same
// streams in the same order. A host, as it puts what it makes on the game (tests/gameNames.test.js counts what a host gives the game).
// Tested on a stand-in game in tests/girlsLoadParts.test.js.

import * as THREE from 'three';
import { stream, chances } from '../core/random.ts';
import { CHARACTERS } from './characters.ts';
import { figureFromSave, figureOf, type FigureName } from './figures.ts';
import { girlsLeftOut } from './leftOut.ts';
import { Companion } from './companion.ts';
import { DEFAULT_COMPANION_PARAMS } from './companionParams.ts';
import { Agenda } from './agenda.ts';
import { CompanionSounds, Speech, type VoiceHub } from '../audio/companionAudio.ts';
import { CompanionVoice } from './companionVoice.ts';
import { Favour } from './favour.ts';
import { FallingOut } from './fallingOut.ts';
import { MakeUp } from './makeUp.ts';
import { Romance } from './romance.ts';
import { Skills } from './skills.ts';
import { Watching } from './watching.ts';
import { Places, isFine, restStay, nearestSpot } from './places.ts';
import { farmRestSpots, type RestLayout } from './sitSpots.ts';
import { DEFAULT_NAP_PARAMS } from './backNap.ts';
import { DEFAULT_BLINK_PARAMS } from './blink.ts';
import { DEFAULT_FACE_PARAMS } from './faceExpression.ts';
import { Requests } from './requests.ts';
import { DEFAULT_PUB_PARAMS, PubVisit } from './pubVisit.ts';
import { DEFAULT_EARLIER_PARAMS, Earlier } from './earlier.ts';
import { Pranks } from './pranks.ts';
import { RevOff } from './revOff.ts';
import { Horns } from './horns.ts';
import { QuadNames } from './quadNames.ts';
import { Ownership } from './ownership.ts';
import { QuadCare } from './quadCare.ts';
import { Lessons } from './lessons.ts';
import { PillionCoach } from './pillionCoach.ts';
import { ThrottleGrab } from './throttleGrab.ts';
import { DEFAULT_OUTING_PARAMS, outingSpots, type OutingLayout } from './outings.ts';
import { stripPoint } from '../world/layout.ts';
import { DEFAULT_SIGHT_PARAMS } from './sights.ts';
import { DEFAULT_SHOWOFF_PARAMS } from './showOff.ts';
import { DEFAULT_HOME_PARAMS } from './homeParking.ts';
import { Jumpers, dealJumperColours, garmentCloth } from './jumpers.ts';
import { Coats, dealCoatColours } from './coats.ts';
import { JumperRail } from '../world/jumperRail.ts';
import { LayersHost, type LayersGame } from './layersHost.ts';
import type { GirlQuad } from './girlState.ts';
import { Headgear } from './headgear.ts';
import { HelmetHooks, type HooksLayout } from '../world/helmetHooks.ts';
import { HelmetView } from './helmetView.ts';
import { DEFAULT_OUTFIT_PARAMS, cardiganDay, dealOutfit, DUNGAREES_DEALT, outfitsFor } from './outfits.ts';
import { DEFAULT_PONYTAIL_PARAMS, dealPonytail } from './ponytail.ts';
import { weatherWear, DEFAULT_WEATHER_WEAR_PARAMS } from './accessories.ts';
import { DEFAULT_BODY_SHAKE_PARAMS } from './bodyShake.ts';
import { RolesToday } from './roles.ts';
import { dealPoloOpen } from './polo.ts';
import type { DEFAULT_WALK_PARAMS } from './walkRound.ts';
import type { FaultKnowledge } from './wontRide.ts';
import type { DEFAULT_SOAK_PARAMS } from './soaking.ts';

type Character = (typeof CHARACTERS)[number];

/** A quad as the girls are built round it. */
type LoadQuad = GirlQuad;
/** A unit (a quad the girls know), as building them reads it. */
interface LoadUnit { id: string, model: string, quad: LoadQuad, spec: { bodyColor?: number } }
/** Where each vehicle started: its yard or field. */
interface Spawn { where?: string }
/** A sitting spot from the layout (sitSpots.js). */
interface Spot { id: string, kind: string, x: number, z: number }

/** A girl as she is once built: the Companion and what the farm wires onto her. */
export type Girl = Omit<Companion, 'voice'> & {
  voice: CompanionVoice, character: Character, claimedSpec?: string | null,
  sounds: CompanionSounds, // her sighs and hums, put on her here
  // What the game gives each girl once she is built (game.ts load): the walk-round's and the shiver's tuning, what she knows of each quad's faults
  // (npc/wontRide.ts), and what she makes of a Tor or Crag that failed its MOT. `walkFound`: what her last walk round found (items/toolsHost.ts).
  walkParams?: typeof DEFAULT_WALK_PARAMS, knows?: FaultKnowledge, motMinds?: (specId: string) => string, soakParams?: typeof DEFAULT_SOAK_PARAMS,
  walkFound?: string[],
};

/** What building the girls reads of the game, and what it puts on it. */
export interface GirlsLoadGame {
  scene: THREE.Scene;
  physics: unknown;
  RAPIER: unknown;
  world: {
    layout: OutingLayout & RestLayout & {
      strawBaleSpots: number[][], trackHalfWidth: number, jumperRail: LayersGame['world']['layout']['jumperRail'], helmetHooks: HooksLayout,
    };
    track: { distanceTo(x: number, z: number, step: number): number };
    fields: { hill?: { waitSpot?: { x: number, z: number } | null } | null };
    heightAt(x: number, z: number): number;
  };
  models: { companion?: unknown }; // the girls' model, by its name (world/assets.ts loadModels)
  audioHub: VoiceHub & { params: unknown };
  hud: unknown;
  interaction: { add(item: object): void };
  menu: { isOpen: boolean };
  dieselJob: unknown;
  girlUnits: LoadUnit[];
  homeUnit: LoadUnit;
  riddenUnit: { quad: LoadQuad } | null;
  trailer: unknown;
  tipTrailer: unknown;
  sprayer: unknown;
  harrows: unknown;
  weather: LayersGame['weather'] & { name: string, kind: string, peak: number };
  wind: unknown;
  daylight?: { darkness: number };
  farmSeed: number;
  farm: { day: number, save?: unknown };
  seed: number;
  girlsAuto: boolean;
  sunWarmth(): number;
  openCompanionMenu(c: Girl): void;
  girlRide(c: Girl): unknown;
  sightsFor(c: Girl): unknown;
  // Put on the game here.
  girlsFigure: FigureName;
  talkFloor: { left: number, banter: boolean };
  companions: Girl[];
  favour: InstanceType<typeof Favour>;
  fallingOut: InstanceType<typeof FallingOut>;
  fallingOutEvents: object[];
  makeUp: InstanceType<typeof MakeUp>;
  romance: InstanceType<typeof Romance>;
  tryst: unknown;
  skills: InstanceType<typeof Skills>;
  watching: InstanceType<typeof Watching>;
  places: InstanceType<typeof Places>;
  restSpots: Spot[];
  napParams: typeof DEFAULT_NAP_PARAMS;
  blinkParams: typeof DEFAULT_BLINK_PARAMS;
  faceParams: typeof DEFAULT_FACE_PARAMS;
  requests: InstanceType<typeof Requests>;
  pubParams: typeof DEFAULT_PUB_PARAMS;
  pubVisit: InstanceType<typeof PubVisit>;
  earlierParams: typeof DEFAULT_EARLIER_PARAMS;
  earlier: InstanceType<typeof Earlier>;
  bales: { x: number, z: number }[];
  pranks: InstanceType<typeof Pranks>;
  revOff: InstanceType<typeof RevOff>;
  horns: InstanceType<typeof Horns>;
  quadNames: InstanceType<typeof QuadNames>;
  ownership: InstanceType<typeof Ownership>;
  quadCare: InstanceType<typeof QuadCare>;
  lessons: InstanceType<typeof Lessons>;
  pillionCoach: InstanceType<typeof PillionCoach>;
  throttleGrab: InstanceType<typeof ThrottleGrab>;
  outingParams: typeof DEFAULT_OUTING_PARAMS;
  sightParams: typeof DEFAULT_SIGHT_PARAMS;
  viewForward: THREE.Vector3;
  showOffParams: typeof DEFAULT_SHOWOFF_PARAMS;
  homeParams: typeof DEFAULT_HOME_PARAMS;
  jumpers: InstanceType<typeof Jumpers>;
  coats: InstanceType<typeof Coats>;
  jumperRail: InstanceType<typeof JumperRail>;
  layers: InstanceType<typeof LayersHost>;
  headgear: InstanceType<typeof Headgear>;
  helmetHooks: InstanceType<typeof HelmetHooks>;
  helmetView: InstanceType<typeof HelmetView>;
  helmetSeen: Record<string, unknown>;
  outfitParams: typeof DEFAULT_OUTFIT_PARAMS;
  ponytailParams: typeof DEFAULT_PONYTAIL_PARAMS;
  weatherWearParams: typeof DEFAULT_WEATHER_WEAR_PARAMS;
  bodyShakeParams: typeof DEFAULT_BODY_SHAKE_PARAMS;
  roles: InstanceType<typeof RolesToday>;
}

/** The ids of the girls in CHARACTERS: everyone the farm keeps a score for, built or not. */
const ids = (): string[] => CHARACTERS.map((ch) => ch.id);

/**
 * The companions (npc/characters.ts), each starting beside her own quad in the yard, with her voice and the Enter that talks to her; then
 * who you favour, falling out and making up, the romance, her skills, showing her how, places to be and the farm's sitting spots.
 * `spawns` and `home` are where the quads were placed and which of them she starts beside; `built` is called once the girls themselves are
 * made, for the load's timing of each part (core/loadSteps.ts).
 */
export function buildGirls(game: GirlsLoadGame, spawns: Spawn[], home: number, search: string, built: () => void): void {
  const yard = game.girlUnits.filter((u, i) => u !== game.homeUnit && spawns[i].where === spawns[home].where);
  const homes = [game.homeUnit, ...yard, ...game.girlUnits.filter((u) => u !== game.homeUnit && !yard.includes(u))];
  const floor = { left: 0, banter: false }; // so one waits for the other to finish before chattering, and both for a bicker
  game.talkFloor = floor;
  // A game without the girls (npc/leftOut.ts): nobody is built, and with autonomy off nothing waits on them to start.
  const leftOut = girlsLeftOut(search);
  if (leftOut) game.girlsAuto = false;
  // Their figures as the farm's save has them (npc/figures.ts), read before they are made so only the chosen one is ever shaped.
  game.girlsFigure = figureFromSave(game.farm.save);
  game.companions = (leftOut ? [] : CHARACTERS).map((character, i) => makeGirl(game, character, homes[i % homes.length].quad, floor));

  built();
  // Who you favour: each girl keeps a quiet score of how you treat her (npc/favour.ts), shown in the tuning panel.
  game.favour = new Favour(ids());
  for (const c of game.companions) {
    const id = c.character.id;
    // What holds both girls at once (npc/availability.ts): nobody starts anything while you're in a menu or the diesel job is on.
    Object.assign(c, {
      worldHold: () => (game.menu.isOpen ? 'you have a menu open' : game.dieselJob ? 'the red diesel job is on' : null),
      favourView: () => ({ mood: game.favour.mood(id), warmth: game.favour.warmth(id), sulk: game.favour.sulkDrive(id), standing: game.favour.standing(id) }),
    });
  }

  // The girls falling out with each other (npc/fallingOut.ts): friction from races, borrowed quads and digs.
  game.fallingOut = new FallingOut(ids(), undefined, stream(game.seed, 'fallingOut'));
  game.fallingOutEvents = []; // banter moments waiting to be raised: fellOut, madeUp
  game.makeUp = new MakeUp(undefined, stream(game.seed, 'makeUp')); // the first move towards making up: a mug of tea or her quad (npc/makeUp.ts)
  for (const c of game.companions) Object.assign(c, { fallenOut: () => game.fallingOut.active });
  // A girl who likes you a lot asks you round the back of the barn, then onto her favourite quad (npc/romance.ts).
  game.romance = new Romance(ids());
  game.tryst = null; // the scene while it plays: { scene: Tryst, girl }

  // What each girl is good at, and coaching her from the back (npc/skills.ts); her driving reads the live levels.
  game.skills = new Skills(ids());
  for (const c of game.companions) {
    const id = c.character.id;
    Object.assign(c, {
      skillLevels: game.skills.levels[id],
      skillMomentWindow: () => game.skills.p.momentWindow,
      onPractice: (skill: string) => {
        game.skills.practice(id, skill);
        c.voice.onPractice(skill);
      },
    });
  }

  // Showing her how (npc/watching.ts): she's asked to watch, and learns it if she was looking when you did it.
  game.watching = new Watching();

  // Places to be: sitting on the bales or fence on a fine day, in the barn doorway when it rains (npc/places.ts).
  game.places = new Places(undefined, stream(game.seed, 'places'));
  // The layout's spots (sitSpots.js farmRestSpots), less the straw bales by the track.
  const L0 = game.world.layout;
  game.restSpots = farmRestSpots(L0).filter((s: Spot) => s.kind !== 'bale' || game.world.track.distanceTo(s.x, s.z, 10) >= L0.trackHalfWidth + 3);
}


/** A quad's colour, which every spec gives (vehicle/quadSpecs.ts). */
function colourOf(unit: LoadUnit): number {
  if (unit.spec.bodyColor === undefined) throw new TypeError(`${unit.id} has no colour in its spec`);
  return unit.spec.bodyColor;
}

/**
 * One girl: the Companion, her own agenda, sounds and voice, and the Enter on her that opens her wheel. Built with `Reflect.construct`
 * from what this module reads of the game (its own narrow types, not the whole of Companion's setup), and checked with `instanceof`.
 */
function makeGirl(game: GirlsLoadGame, character: Character, quad: LoadQuad, floor: { left: number, banter: boolean }): Girl {
  const made: unknown = Reflect.construct(Companion, [{
    scene: game.scene,
    physics: game.physics,
    RAPIER: game.RAPIER,
    world: game.world,
    quad,
    gltf: game.models.companion,
    params: { ...DEFAULT_COMPANION_PARAMS, ...character.params, ...figureOf(character.id, game.girlsFigure) },
    name: character.name, iris: character.iris, // and the colour of her eyes (npc/eyes.ts)
    chance: chances(game.seed, 'girl', character.id), // every chance she takes is from a stream of her own (core/random.ts)
  }]);
  if (!(made instanceof Companion)) throw new Error('A girl was built without what the farm wires onto her');
  const c = Object.assign(made, { character });
  c.opinion.girl = character.id; // her hunches are her own (npc/quadOpinion.ts)
  let among: Companion[] | null = null, friends: Companion[] = [];
  const heard = Object.assign(c, {
    agenda: new Agenda(character.agendaOdds, c.params, made.chance('agenda')),
    quads: game.girlUnits.map((u) => u.quad),
    others: () => {
      if (among !== game.companions) (among = game.companions), (friends = among.filter((o) => o !== girl)); // listed once, as she asks each frame she is startled
      return friends;
    },
    trailers: () => [game.trailer, game.tipTrailer, game.sprayer, game.harrows], // obstacles on foot and on wheels (vehicle/trailerObstacle.ts)
    followTarget: () => game.riddenUnit?.quad ?? null,
    sounds: new CompanionSounds(game.audioHub, { voiceBank: character.voiceBank, rate: character.soundRate }),
  });
  const voice = {
    companion: heard,
    speech: new Speech(),
    sounds: heard.sounds,
    hud: game.hud,
    params: heard.params,
    soundParams: game.audioHub.params,
    lines: character.lines,
    name: CHARACTERS.length > 1 ? character.name : null,
    floor,
  };
  const spoken: unknown = Reflect.construct(CompanionVoice, [voice]);
  if (!(spoken instanceof CompanionVoice)) throw new Error('A girl was built without her voice');
  const girl: Girl = Object.assign(heard, { voice: spoken });
  game.interaction.add({
    target: girl.proxy,
    // While she's driving you can call her over from further away.
    range: () => (girl.fsm.is('driving') ? girl.params.driveTalkRange : undefined),
    // A person, not a thing: Enter talks to her (E is for things), from the ground, the seat or the back.
    person: girl,
    prompt: () => ({ action: `Talk to ${girl.name}`, key: 'Enter' }),
    // Sat up on the tractor, she's inside its big get-on box, so she has to win over it to be asked down.
    get priority() {
      return girl.fsm.is('onTrailer') ? 1 : 0;
    },
    feedback: 'own',
    interact: () => game.openCompanionMenu(girl),
  });
  return girl;
}

/**
 * Where she sits and dozes, her blinks and faces, and what she makes of you after that: the favours she asks, the pub, bringing up
 * something from earlier, the straw bales she asks to be taken to, the pranks, the rev-offs and the horns.
 */
export function settleGirls(game: GirlsLoadGame): void {
  const fine = (): boolean => isFine(game.weather.name, game.weather.rain, game.places.p);
  const spotTaken = (spot: { id: string }): boolean => game.companions.some((o) => o.currentSpot()?.id === spot.id);
  game.napParams = { ...DEFAULT_NAP_PARAMS }; // asleep on the back of a smooth ride (npc/backNap.ts); made before the companions are wired to it
  game.blinkParams = { ...DEFAULT_BLINK_PARAMS }; // her blinking (npc/blink.ts)
  game.faceParams = { ...DEFAULT_FACE_PARAMS }; // her expressions (npc/faceExpression.ts)
  for (const c of game.companions) {
    c.blink.p = game.blinkParams;
    c.expression.p = game.faceParams;
    Object.assign(c, { restStayFor: () => restStay(game.places.p, c.chance('rest')), dozeParams: game.places.p });
    c.nap.p = game.napParams;
    Object.assign(c, {
      dozeSunny: () => fine() && game.sunWarmth() >= game.places.p.dozeSunAbove * 0.6 && (game.daylight?.darkness ?? 0) < game.places.p.darkAbove,
      // Woken rudely: Amy minds (a little favour and a sulk), Jess laughs it off (companion.params.dozeMinds).
      onWoken: (how: string) => {
        if (how !== 'startled' || !c.params.dozeMinds) return;
        game.favour.add(c.character.id, -game.places.p.dozeStartledFavour);
        game.favour.sulk(c.character.id, game.places.p.dozeStartledSulk);
      },
      restSpotsNear: (here: { x: number, z: number }) => {
        if (!fine()) return [];
        const free = game.restSpots.filter((s) => s.kind !== 'shelter' && !spotTaken(s));
        const near = nearestSpot(free, ['bale', 'fence', 'bench'], here, new Set(), game.places.p.restFrom);
        return near ? [near] : [];
      },
    });
  }

  // Favours the girls ask of you: wash her quad, take her to the bales, fetch the can (npc/requests.ts).
  game.requests = new Requests(undefined, stream(game.seed, 'requests'));
  game.pubParams = { ...DEFAULT_PUB_PARAMS };
  game.pubVisit = new PubVisit(game.pubParams);
  game.earlierParams = { ...DEFAULT_EARLIER_PARAMS };
  game.earlier = new Earlier(game.earlierParams); // them bringing up something from earlier in the day (npc/earlier.ts)
  const baleSpots = game.world.layout.strawBaleSpots.filter(([x, z]) => game.world.track.distanceTo(x, z, 10) >= game.world.layout.trackHalfWidth + 3);
  game.bales = baleSpots.map(([x, z]) => ({ x, z }));

  // Pranks: Jess meddles with a quad's tap or choke, Amy hides the can or toolbox while you're away (npc/pranks.ts).
  game.pranks = new Pranks(undefined, stream(game.seed, 'prankPlans'));
  // Rev-offs: blip the throttle near a girl sat on a running quad and she may blip back (npc/revOff.ts).
  game.revOff = new RevOff(undefined, stream(game.seed, 'revOff'));
  // Horns: your beep (L) and the girls' answers and Jess's creep-up (npc/horns.ts).
  game.horns = new Horns(undefined, stream(game.seed, 'horns'));
}

/**
 * Her ways with the quads and about the farm: what they call the quads and whose is whose, caring for hers, teaching you a manual and
 * coaching each other from the back, a hand on your throttle, her drives that go somewhere, taking you to see something, showing off,
 * and bringing a quad back near the barn when she's done.
 */
export function girlsWays(game: GirlsLoadGame): void {
  // What they call the quads, whose is whose, and placing a quad by ear (npc/quadNames.ts, ownership.js, earing.js).
  game.quadNames = new QuadNames(game.girlUnits.map((u) => u.id), { random: stream(game.farmSeed, 'quadNames') });
  game.ownership = new Ownership(undefined, stream(game.farmSeed, 'ownership'));
  game.quadCare = new QuadCare(game.companions.map((c) => c.character.id)); // how much each girl cares about her quad (npc/quadCare.ts)
  game.lessons = new Lessons(); // a girl on the back teaching you to drive a manual (npc/lessons.ts)
  game.pillionCoach = new PillionCoach(undefined, stream(game.seed, 'pillionCoach')); // the girl on the back coaching the girl driving (npc/pillionCoach.ts)
  game.throttleGrab = new ThrottleGrab(undefined, stream(game.seed, 'throttleGrabs')); // a girl on the back opening it over your hand (npc/throttleGrab.ts)
  game.outingParams = { ...DEFAULT_OUTING_PARAMS }; // her drives that go somewhere (npc/outings.ts)
  for (const c of game.companions) Object.assign(c, { outingParams: game.outingParams });
  for (const c of game.companions) Object.assign(c, { outingSpots: () => outingSpots(game.world.layout, game.world.fields.hill?.waitSpot, stripPoint) });
  game.sightParams = { ...DEFAULT_SIGHT_PARAMS }; // what she takes you to see when you're on the back (npc/sights.ts)
  for (const c of game.companions) Object.assign(c, { sightParams: game.sightParams, sightsNow: () => game.sightsFor(c) });
  game.viewForward = new THREE.Vector3(); // which way your eyes point, for the girls showing off (npc/showOff.ts)
  game.showOffParams = { ...DEFAULT_SHOWOFF_PARAMS };
  for (const c of game.companions) Object.assign(c, { showOffParams: game.showOffParams });
  game.homeParams = { ...DEFAULT_HOME_PARAMS }; // bringing a quad back near the barn when done, and jogging (npc/homeParking.ts)
  for (const c of game.companions) Object.assign(c, { homeParams: game.homeParams });
}

/**
 * The jumpers and wax jackets on the barn rail, in colours this farm dealt (npc/jumpers.ts, coats.js), tied round her waist or left on a
 * rack (npc/layersHost.ts), and the helmets and goggles on the hooks by the barn's west wall (npc/headgear.ts), hers starting there.
 * `random` is what the jumpers and coats choose with day to day.
 */
export function hangGirlsKit(game: GirlsLoadGame, random: () => number): void {
  // Jumpers from the barn rail on cold or wet days (npc/jumpers.ts), in colours this farm dealt.
  const jumpers: unknown = Reflect.construct(Jumpers, [undefined, random, dealJumperColours(stream(game.farmSeed, 'jumperColours'))]);
  if (!(jumpers instanceof Jumpers)) throw new Error('The jumpers were not made');
  game.jumpers = jumpers;
  // Wax jackets at the far end of the same rack, for the rain (npc/coats.ts), in this farm's colours too.
  const coats: unknown = Reflect.construct(Coats, [undefined, random, dealCoatColours(stream(game.farmSeed, 'coatColours'))]);
  if (!(coats instanceof Coats)) throw new Error('The coats were not made');
  game.coats = coats;
  const heightAt = (x: number, z: number): number => game.world.heightAt(x, z);
  game.jumperRail = new JumperRail(game.scene, game.world.layout, heightAt, game.jumpers.list, game.coats.list, garmentCloth);
  game.layers = new LayersHost(game); // the two, tied round her waist, sleeves up, a coat left on a rack or gate (npc/layersHost.ts, #186)
  // Helmets and goggles from the hooks by the barn's west wall (npc/headgear.ts): yours, and one on each girl's head when she wears hers.
  game.headgear = new Headgear(undefined, stream(game.seed, 'headgear'));
  game.helmetHooks = new HelmetHooks(game.scene, game.world.layout, heightAt);
  game.helmetView = new HelmetView(game.scene, heightAt);
  for (const c of game.companions) {
    game.helmetView.dress(c);
    game.headgear.girl(c.character.id); // hers start on the hooks
  }
  game.helmetHooks.show(game.headgear.onHooks());
  game.helmetSeen = {}; // girl id -> where her loose helmet was last drawn, so it is only moved when it changes
}

/** An outfit as dealOutfit (outfits.js) deals it: at least its kind, which ?outfit= can set. */
const isStyle = (o: unknown): o is { kind: string } => typeof o === 'object' && o !== null && 'kind' in o && typeof o.kind === 'string';

/**
 * Whose quad is whose, and what each girl has on today: her top, her hair, what she wears for the weather and her polo's buttons, all
 * dealt from the farm's seed, and her shirt in her own quad's colour. Everyone else's clothes today are dealt too (npc/roles.ts).
 * `search` is the page's query, where ?outfit= puts both girls in one to look at. `lap` marks the load's steps either side of it.
 */
export function dressGirls(game: GirlsLoadGame, search: string, lap: (name: string) => void = () => {}): void {
  lap('game · what the girls do'); // the load's steps (core/loadSteps.ts): the fitting below is timed apart, as it is the girls' longest part (#1897)
  const hasLine = (lines: object, key: string): boolean => {
    const line: unknown = Reflect.get(lines, key);
    return !!line;
  };
  const capital = (id: string): string => id[0].toUpperCase() + id.slice(1);
  game.ownership.assign(
    Object.fromEntries(game.companions.map((c) => [c.character.id, game.girlUnits.filter((u) => c.mayRide(u.quad) && hasLine(c.voice.chatter.lines, `like${capital(u.model)}`)).map((u) => u.id)])),
  );
  // How many of her polo's buttons she has undone, dealt for this farm (so it's the same every day) between her own limits.
  const buttonsRandom = stream(game.farmSeed, 'buttons');
  // What each girl has on top today (npc/outfits.ts): dealt for this day of this farm, so a day replays the same; a crop-top only
  // on a warm day.
  game.outfitParams = { ...DEFAULT_OUTFIT_PARAMS };
  const day = game.farm.day;
  const outfitRandom = stream(game.farmSeed, 'outfit', day);
  const shirtTieRandom = stream(game.farmSeed, 'shirtTie', day); // the shirt and tie's own, so it moved nobody's other outfits
  const cardiganRandom = stream(game.farmSeed, 'cardigan', day);
  const rugbyRandom = stream(game.farmSeed, 'rugby', day);
  const dungareesRandom = stream(game.farmSeed, 'dungarees', day);
  const ponytailRandom = stream(game.farmSeed, 'ponytail', day); // her hair tied back (npc/ponytail.ts), its own too
  game.ponytailParams = { ...DEFAULT_PONYTAIL_PARAMS };
  // A hat and gloves, sunglasses or a hair band, and her bottoms and feet, for the day's weather (npc/accessories.ts, npc/bottoms.ts), on
  // streams of their own.
  const dealWeatherWear = weatherWear(game.farmSeed, game.farm.day, game.weather, (game.weatherWearParams = { ...DEFAULT_WEATHER_WEAR_PARAMS }));
  game.bodyShakeParams = { ...DEFAULT_BODY_SHAKE_PARAMS };
  game.roles = new RolesToday(game.farmSeed, game.farm.day, () => game.weather); // everyone else's clothes today, each role on a farm-seed stream of its own (npc/roles.ts, #867)
  const warm = game.weather.peak > game.outfitParams.warmAbove;
  const forcedOutfit = new URLSearchParams(search).get('outfit');
  for (const c of game.companions) {
    const ch = c.character;
    const style: unknown = Reflect.apply(dealOutfit, undefined, [outfitRandom, ch.outfitOdds ?? { polo: 1 }, {
      warm,
      popped: ch.poppedChance ?? 0,
      underOpen: ch.underOpen,
      shirtButtons: ch.shirtButtons,
      tieLoose: ch.tieLooseChance ?? 0,
      extra: shirtTieRandom,
      cool: cardiganDay(game.weather.peak, game.outfitParams), // a cardigan on a cool day (#868), from its own stream too
      knit: cardiganRandom,
      cardiganOpenChance: ch.cardiganOpenChance ?? 0,
      cardiganButtons: ch.cardiganButtons,
      cardiganPushed: !!ch.cardiganPushed,
      rugger: rugbyRandom, // a rugby shirt (#869), from its own stream
      rugbyButtons: ch.rugbyButtons,
      bib: dungareesRandom, // dungarees (#870), from their own stream
      dungarees: DUNGAREES_DEALT ? ch.bottomOdds?.dungarees ?? 0 : 0, // held back until their look passes (#870)
      strapDown: ch.strapDownChance ?? 0,
      sideOpen: ch.sideOpenChance ?? 0,
      p: game.outfitParams,
    }]);
    if (!isStyle(style)) throw new Error('An outfit was dealt without a kind');
    if (forcedOutfit !== null && outfitsFor(ch.outfitOdds).includes(forcedOutfit)) style.kind = forcedOutfit; // ?outfit=plaid puts both girls in it, to look at
    Object.assign(style, dealPonytail(ponytailRandom, ch.ponytailChance ?? 0));
    Object.assign(style, dealWeatherWear(ch));
    Object.assign(c.rig, { ponytailParams: game.ponytailParams, hairAir: () => ({ wind: game.wind, soaked: c.soaked, sheltered: !!c.coveredNow }) }); // the swing's tuning, shared, and the wind and rain on her hair (#129)
    c.rig.bodyShake.params = game.bodyShakeParams; // and her body's give (npc/bodyShake.ts)
    const poloOpen: unknown = Reflect.apply(dealPoloOpen, undefined, [ch.poloOpen, buttonsRandom]);
    if (typeof poloOpen !== 'number') throw new Error('Her polo\'s buttons were not dealt');
    c.outfit = { ...c.outfit, poloOpen, style }; // fitted with her shirt just below
  }
  const claims: Record<string, string | undefined> = game.ownership.claims;
  for (const c of game.companions) {
    const id = c.character.id;
    const claimed = claims[id] ?? null;
    c.claimedSpec = claimed;
    c.voice.favourite = claimed; // the one she likes best is the one she says is hers
    const mine = game.girlUnits.find((u) => u.id === c.claimedSpec);
    if (mine) c.setShirt(colourOf(mine)); // and her shirt is its colour, so you can see why
    else c.dress(); // no favourite quad, so no shirt colour to wait for: her clothes are fitted as they are
    c.voice.names = game.quadNames;
    Object.assign(c, { borrowPick: (specs: string[]) => game.ownership.borrowPick(id, specs) });
  }
  lap('game · dressing the girls');
}
