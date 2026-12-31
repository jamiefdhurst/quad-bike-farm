// Things you can make a girl do on demand, shared by the debug panel's Girls tab (a button each) and the console (`girl amy drive farm300`),
// so both do exactly what the game does. Each action calls the real game methods and says what happened with a toast.
import { pickTrick } from '../npc/showOff.ts';
import { cleanUp } from '../npc/muddiness.ts';
import { dryOff } from '../npc/soaking.ts';
import { standBy } from '../npc/pair.ts';
import { WAITING_IDLES } from '../npc/waiting.ts';
import { exhaustSideOf } from '../npc/exhaustBurn.ts';
import { meanSkill } from '../npc/lPlates.ts';
import { ridingNow } from '../npc/ridingPose.ts';
import { overGate } from '../npc/gateClimb.ts';
import { offFacing } from '../npc/talkGestures.ts';
import { debugCat, debugDog, type AnimalButtonsGame } from '../world/animalsHost.ts';
import type { GirlQuad } from '../npc/girlState.ts';
import type { WalkStuckHost } from '../npc/walkStuckFeature.ts';
import type { CompanionVoice } from '../npc/companionVoice.ts';
import type { FaultKnowledge } from '../npc/wontRide.ts';
import type * as THREE from 'three';
import type { Companion } from '../npc/companion.ts';
import type { QuadUnit } from '../vehicle/quadUnit.ts';
import type { Arrival } from '../farm/arrival.ts';
import type { AskAlong } from '../npc/askAlong.ts';
import type { BigFleet } from '../vehicle/bigFleet.ts';
import type { DealBig } from '../farm/vehicleDeal.ts';
import type { Bonfire } from '../world/bonfire.ts';
import type { Coats } from '../npc/coats.ts';
import type { Jumpers } from '../npc/jumpers.ts';
import type { ComparingNotes } from '../npc/comparingNotes.ts';
import type { ConeCourse } from '../npc/coneCourse.ts';
import type { HillClimb } from '../npc/hillClimb.ts';
import type { Conkers } from '../npc/conkers.ts';
import type { DieselMistake } from '../npc/dieselMistake.ts';
import type { DontFixIt } from '../npc/dontFixIt.ts';
import type { Drag } from '../npc/drag.ts';
import type { Race } from '../npc/race.ts';
import type { DrivingTest } from '../npc/drivingTest.ts';
import type { FallingOut } from '../npc/fallingOut.ts';
import type { FieldWorkHost } from '../world/fieldWorkHost.ts';
import type { FireHost } from '../npc/fireHost.ts';
import type { Flask } from '../npc/flask.ts';
import type { Generator } from '../items/generator.ts';
import type { GeneratorStart } from '../npc/generatorStart.ts';
import type { Haymaking } from '../world/haymaking.ts';
import type { HayLoading } from '../npc/hayLoading.ts';
import type { Headgear } from '../npc/headgear.ts';
import type { HelmetHooks } from '../world/helmetHooks.ts';
import type { HutHost } from '../world/hutHost.ts';
import type { KeyBoard } from '../workshop/keyBoard.ts';
import type { LayersHost } from '../npc/layersHost.ts';
import type { Lessons } from '../npc/lessons.ts';
import type { LostThings } from '../items/lostThings.ts';
import type { MakeUp } from '../npc/makeUp.ts';
import type { MindsHost } from '../npc/mindsHost.ts';
import type { Pair } from '../npc/pair.ts';
import type { Player } from '../player/player.ts';
import type { QuadNames } from '../npc/quadNames.ts';
import type { Requests } from '../npc/requests.ts';
import type { RestSpot } from '../npc/sitSpots.ts';
import type { Romance } from '../npc/romance.ts';
import type { ShedView } from '../workshop/shedView.ts';
import type { Skills } from '../npc/skills.ts';
import type { Sulking } from '../npc/sulking.ts';
import type { ThrottleGrab } from '../npc/throttleGrab.ts';
import type { TidyLoad } from '../npc/tidyLoad.ts';
import type { TidyUp } from '../npc/tidyUp.ts';
import type { TidyUpHost } from '../npc/tidyUpHost.ts';
import type { ToolBoard } from '../workshop/toolBoard.ts';
import type { ToolsHost } from '../items/toolsHost.ts';
import type { TowRope } from '../items/towRope.ts';
import type { TrafficHost } from '../visitors/trafficHost.ts';
import type { TrailerGuide } from '../npc/trailerGuide.ts';
import type { World } from '../world/world.ts';
import type { CarsHost } from '../npc/carsHost.ts';
import type { RacesHost } from '../npc/racesHost.ts';
import type { TimedRunsHost } from '../npc/timedRunsHost.ts';
import type * as asking from '../npc/askingHer.ts';
import type * as calling from '../npc/callingBack.ts';
import type * as rows from '../npc/rowActs.ts';
import type * as romanceActs from '../npc/romanceActs.ts';
import type * as dareActs from '../npc/dareActs.ts';
import type * as warmActs from '../npc/warmActs.ts';
import type * as talkActs from '../npc/talkActs.ts';
import type * as prankActs from '../npc/prankActs.ts';
import type * as ridingJobs from '../npc/ridingJobs.ts';
import type * as trailerLoads from '../vehicle/trailerLoads.ts';

/** A game method that hands the game on to a function of its area's (`askToWait(c) { return asking.askToWait(this, c); }`): the function's
 * arguments after the game, and what it returns. */
export type GameCall<F> = F extends (game: never, ...args: infer A) => infer R ? (...args: A) => R : never;

/** Something you can make a girl do. */
export interface GirlAction {
  verb: string; // what the console calls it
  label: string; // the panel's button text, `%` standing for her name
  girls?: string[]; // only these girls can do it (all of them if left out)
  vehicle?: boolean; // needs a vehicle: the panel passes the one picked, the console the one typed
  run: (id: string, unit?: GirlsUnit) => unknown;
}

/** A vehicle on the farm as the girls ride it: the farm's unit, its quad typed as they read it (npc/girlState.ts GirlQuad). */
export type GirlsUnit = Omit<QuadUnit, 'quad'> & { quad: GirlsQuad }
  // and as the acts and hosts these hand it to take it (checked against the unit's class once the game is typed)
  & NonNullable<Parameters<typeof asking.askedOptions>[1]> & NonNullable<Parameters<typeof warmActs.practiseNow>[2]> & Parameters<ToolsHost['jessRocks']>[1];

/** A vehicle as the girls ride it (npc/girlState.ts GirlQuad), and as the pranks take it. */
export type GirlsQuad = GirlQuad & Parameters<typeof prankActs.startNick>[2];

/** One of the girls as the game has made her: her voice, and what she knows of the vehicles' faults (both given her at the load). */
export type GirlsCompanion = Companion & { voice: CompanionVoice, knows?: FaultKnowledge, fsm: { name: string | null } } // in a state from the load on
  // and as the game's own acts and hosts that these hand her to take her (checked against her class once the game is typed)
  & Parameters<typeof romanceActs.startTryst>[1] & Parameters<typeof warmActs.practiseNow>[1] & Parameters<typeof asking.askToWait>[1]
  & Parameters<typeof asking.canAskStart>[1] & Parameters<typeof asking.sendToRamp>[1] & Parameters<typeof prankActs.startNick>[1]
  & Parameters<CarsHost['startGo']>[0] & Parameters<HutHost['ask']>[0] & Parameters<FireHost['ask']>[0] & Parameters<MindsHost['debugLift']>[0]
  & Parameters<ToolsHost['jessRocks']>[0];

/** What she can ask for on demand, and the dares she can be put up to. */
const ASK_KINDS: ('grid' | 'bumpy' | 'mudguard' | 'pub')[] = ['grid', 'bumpy', 'mudguard', 'pub'];
const DARE_KINDS: ('ramp' | 'ford' | 'fence' | 'bank')[] = ['ramp', 'ford', 'fence', 'bank'];

/** One of the big vehicles, as the girls get into it (vehicle/bigFleet.ts). */
type Big = NonNullable<ReturnType<BigFleet<DealBig>['first']>>;

/** The game as the girls' actions read it: its hosts and the methods the in-game actions use. */
export interface GirlActionsGame extends Omit<AnimalButtonsGame, 'units' | 'player'> {
  companions: GirlsCompanion[];
  girlUnits: GirlsUnit[];
  units: GirlsUnit[];
  hud: { toast(text: string, seconds?: number): unknown };
  scene: THREE.Object3D;
  world: Pick<World, 'fields'>;
  player: AnimalButtonsGame['player'] & Pick<Player, 'position'>;
  farm: { day: number };
  autumn: boolean;
  riddenUnit: GirlsUnit | null;
  restSpots: RestSpot[];
  showOffParams: Parameters<typeof pickTrick>[1];
  walkStuck: Pick<WalkStuckHost, 'params'>;
  helmetCarried: { owner: string } | null;
  tryst: unknown;
  askGo: asking.AlongGame['askGo'];
  strengthTruth: (id: string, kind: string) => number;
  arrival: Arrival | null;
  askAlong: AskAlong;
  bigs: BigFleet<DealBig>;
  bonfire: Bonfire;
  coats: Coats;
  jumpers: Jumpers;
  comparing: ComparingNotes;
  coneCourse: ConeCourse;
  hillClimb: HillClimb;
  conkers: Conkers;
  dieselMistake: DieselMistake;
  dontFix: DontFixIt;
  drag: Drag;
  race: Race;
  drivingTest: DrivingTest;
  fallingOut: FallingOut;
  fieldWork: FieldWorkHost;
  fireHost: FireHost;
  flask: Flask;
  generator: Generator;
  generatorStart: GeneratorStart;
  hay: Haymaking | null;
  hayLoading: HayLoading;
  headgear: Headgear;
  helmetHooks: HelmetHooks;
  hutHost: HutHost;
  keyBoard: KeyBoard;
  layers: LayersHost;
  lessons: Lessons;
  lost: LostThings;
  makeUp: MakeUp;
  mindsHost: MindsHost;
  pair: Pair;
  quadNames: QuadNames;
  requests: Requests;
  romance: Romance;
  shedView: ShedView;
  skills: Skills;
  sulking: Sulking;
  throttleGrab: ThrottleGrab;
  tidyLoad: TidyLoad;
  tidyUp: TidyUp;
  tidyUpHost: TidyUpHost;
  toolBoard: ToolBoard;
  tools: ToolsHost;
  towRope: TowRope & Parameters<Companion['requestTowSteer']>[1]; // as she takes it to steer by, hooked
  trafficHost: TrafficHost | null;
  trailerGuide: TrailerGuide;
  // The game's own methods, as the in-game actions call them.
  askedOptions: GameCall<typeof asking.askedOptions>;
  askToWait: GameCall<typeof asking.askToWait>;
  canAskStart: GameCall<typeof asking.canAskStart>;
  handleAskEvent: GameCall<typeof asking.handleAskEvent>;
  sendToCab: GameCall<typeof asking.sendToCab>;
  sendToRamp: GameCall<typeof asking.sendToRamp>;
  waveAtGirls: GameCall<typeof asking.waveAtGirls>;
  notice: GameCall<typeof calling.notice>;
  handleFallingOut: GameCall<typeof rows.handleFallingOut>;
  handlePairEvent: GameCall<typeof rows.handlePairEvent>;
  handleRomanceEvent: GameCall<typeof romanceActs.handleRomanceEvent>;
  startTryst: GameCall<typeof romanceActs.startTryst>;
  startDare: GameCall<typeof dareActs.startDare>;
  practiseNow: GameCall<typeof warmActs.practiseNow>;
  handleLessonEvent: GameCall<typeof talkActs.handleLessonEvent>;
  handlePlaceAction: GameCall<typeof talkActs.handlePlaceAction>;
  lessonGirls: GameCall<typeof talkActs.lessonGirls>;
  strengthIds: GameCall<typeof talkActs.strengthIds>;
  conkerContext: GameCall<typeof prankActs.conkerContext>;
  handleConkerEvent(e: ReturnType<Conkers['force']>): void; // conkers.ts's event, handed on as the game hands it (prankActs.ts types it tighter)
  startNick: GameCall<typeof prankActs.startNick>;
  handleTidyLoad: GameCall<typeof ridingJobs.handleTidyLoad>;
  handleTrailerGuide: GameCall<typeof ridingJobs.handleTrailerGuide>;
  tidyLoadContext: GameCall<typeof ridingJobs.tidyLoadContext>;
  trailerOf: GameCall<typeof trailerLoads.trailerOf>;
  carGoContext: CarsHost['carGoContext'];
  goFree: CarsHost['goFree'];
  goKindOf?: CarsHost['goKindOf'];
  handleCarGoEvent: CarsHost['handleCarGoEvent'];
  handleDrivingTestEvent: CarsHost['handleDrivingTestEvent'];
  startGo: CarsHost['startGo'];
  dragApproach: RacesHost['dragApproach'];
  dragYou: RacesHost['dragYou'];
  startConeCourse: TimedRunsHost['startConeCourse'];
  startHillClimb: TimedRunsHost['startHillClimb'];
  askForFlask(girl?: Companion): boolean;
  askIntoCab(c: Companion, l: Big, o?: { back?: boolean }): unknown;
  askWorkLight(c: Companion): unknown;
  debugLunch(id: string, kind?: string): string;
  fineForFlask(): boolean;
  generatorStartContext(): Parameters<GeneratorStart['force']>[0];
  handleGeneratorStart(e: ReturnType<GeneratorStart['force']>): void;
  handleLostEvent(e: NonNullable<ReturnType<LostThings['force']>>): unknown;
  napWoke(c: Companion, how: string): void;
  runComparing(steps: ReturnType<ComparingNotes['update']>): void;
  saySomethingAboutMoney(situation: string, o?: { chance?: number, force?: boolean, girl?: string | null, within?: number }): Companion | null;
  sendToKeepAlive(c: GirlsCompanion, unit: GirlsUnit, forced?: boolean): boolean;
  startGirlBench(id: string): unknown;
  startPhoneCall(id: string, mood?: boolean | null): unknown;
  startWatching(c: Companion, thing: string): boolean;
  warmSitSpot(c: GirlsCompanion, unit: GirlsUnit): object | null;
  warmUpFor(c: GirlsCompanion, unit: GirlsUnit, forced?: boolean): unknown;
}

/** The actions, every girl's, and finding one. `g` is the game (the console's host hands it its own type of it). */
export function girlActions(g: GirlActionsGame): {
  all: GirlAction[], forGirl: (id: string) => GirlAction[], find: (id: string, verb: string) => GirlAction | undefined,
} {
  /** `v`, which the game has by now: one it hasn't would have thrown on reading it. */
  const need = <T>(v: T | null | undefined, what: string): T => {
    if (v === null || v === undefined) throw new TypeError(`no ${what}`);
    return v;
  };
  const girl = (id: string | null): GirlsCompanion => {
    const c = g.companions.find((o) => o.character.id === id);
    if (!c) throw new TypeError(`no girl "${id}"`); // as reading her name or state off nobody did
    return c;
  };
  const toast = (t: string): unknown => g.hud.toast(t);
  const nameOf = (id: string | null): string => girl(id).name;
  /** She has to be free when you ask (npc/availability.ts); otherwise says what has her and returns false. */
  /** The vehicle picked for an action that needs one: missing, the game's own method would have read nothing's quad. */
  const picked = (unit: GirlsUnit | undefined): GirlsUnit => {
    if (!unit) throw new TypeError('no vehicle picked');
    return unit;
  };
  /** The farm's unit a girl's quad belongs to (every one she can take is one of theirs). */
  const unitOf = (q: GirlsQuad): GirlsUnit => {
    const u = g.girlUnits.find((x) => x.quad === q);
    if (!u) throw new TypeError('a quad that is not one of the farm\'s'); // as reading its id did
    return u;
  };
  const free = (id: string): boolean => {
    const c = girl(id);
    const a = c.availability({ asked: true });
    if (a.free) return true;
    toast(`${c.name} is busy (${a.why}): call her back to the barn first (the bell)`);
    return false;
  };
  /** The quads she could take now, nearest to `from` first. */
  const freeQuads = (c: Companion, from: THREE.Vector3, extra: (q: GirlsQuad) => boolean = () => true): GirlsQuad[] =>
    g.girlUnits
      .map((u) => u.quad)
      .filter((q) => c.mayRide(q) && c.canDrive(q) && !c.takenByOther(q) && !q.rider && extra(q))
      .sort((a, b) => a.position.distanceTo(from) - b.position.distanceTo(from));

  /** Her friend (the other girl). */
  const friendOf = (id: string): Companion => {
    const f = g.companions.find((o) => o.character.id !== id);
    if (!f) throw new TypeError(`${id} has no friend here`); // as reading her name or place off nobody did
    return f;
  };

  const actions: GirlAction[] = [
    {
      verb: 'pair-up',
      label: '% goes and stands with her friend',
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const f = friendOf(id);
        if (g.fallingOut.active) return toast('They have fallen out: she keeps away from her');
        g.handlePairEvent(g.pair.take({ key: 'pairUp', girl: id, friend: f.character.id, to: standBy(c.root.position, f.root.position, g.pair.p) }));
      },
    },
    {
      verb: 'ask-along',
      label: '% asks you along (bales)',
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const offer = c.boredOffers(c.viewer).find((o) => o.key === 'rest');
        if (!offer) return toast(`${c.name} has nowhere to sit just now`);
        g.askAlong.cancel(id);
        g.askGo[id] = { key: 'rest', together: offer.take, alone: offer.take, satisfies: { rest: 1 }, pace: 'dawdle' };
        g.handleAskEvent(g.askAlong.ask(id, 'rest'));
      },
    },
    {
      verb: 'bog',
      label: '% bogs her quad (she calls for help)',
      run: (id) => {
        const c = girl(id);
        if (!c.fsm.is('driving') || c.stranded || !c.drive || ('stranded' in c.drive && c.drive.stranded)) return toast(`${c.name} has to be driving a quad (and not already stuck)`);
        c.quad.bog.sink = 0.75;
        c.quad.bog.fake = true; // the ground counts as a bog under it until it is out of it
        c.drive.strandedInBog = true;
        c.drive.stop('gaveUp');
      },
    },
    {
      verb: 'tip',
      label: '% tips her quad (she calls for help)',
      run: (id) => {
        const c = girl(id);
        if (!c.fsm.is('driving') || c.stranded || !c.drive || ('stranded' in c.drive && c.drive.stranded)) return toast(`${c.name} has to be driving a quad (and not already stuck)`);
        c.quad.tipOver();
      },
    },
    {
      verb: 'doze',
      label: '% goes and dozes on the nearest bale',
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const taken = new Set(g.companions.map((o) => o.currentSpot()?.id).filter(Boolean));
        const spot = g.restSpots
          .filter((s) => s.kind === 'bale' && !taken.has(s.id))
          .sort((a, b) => Math.hypot(a.x - c.root.position.x, a.z - c.root.position.z) - Math.hypot(b.x - c.root.position.x, b.z - c.root.position.z))[0];
        if (!spot) return toast('No free bale to sit on');
        g.handlePlaceAction({ girl: id, do: 'doze', spot });
      },
    },
    {
      verb: 'reroute',
      label: '% goes round the other way',
      run: (id) => {
        const c = girl(id);
        if (!c.fsm.is('walking')) return toast(`${c.name} isn't walking anywhere`);
        c.reroute(g.walkStuck.params.rerouteHold);
        toast(`${c.name} goes round the other way, as when her walk gets her nowhere`);
      },
    },
    {
      verb: 'jolt',
      label: '% gets a jolt',
      run: (id) => {
        girl(id).rig.bodyShake.jolt(0.6);
        toast(`${nameOf(id)} gets a jolt: watch her settle`);
      },
    },
    {
      verb: 'blink',
      label: '% blinks',
      run: (id) => {
        girl(id).blink.blink();
        toast(`${nameOf(id)} blinks`);
      },
    },
    {
      verb: 'agenda',
      label: '% says what she has in mind today',
      run: (id) => {
        const c = girl(id);
        if (!c.agenda.id) return toast(`${nameOf(id)} has nothing in mind`);
        c.agenda.nudge();
        toast(`${nameOf(id)}: ${c.agenda.describe()}`);
      },
    },
    {
      verb: 'forget',
      label: '% forgets how everything has gone',
      run: (id) => {
        girl(id).memory.forget();
        toast(`${nameOf(id)} has forgotten what went well or badly`);
      },
    },
    {
      verb: 'learn-quads',
      label: '% has ridden every quad',
      run: (id) => {
        const c = girl(id);
        for (const spec of g.strengthIds()) for (const kind of ['hill', 'mud', 'tarmac']) c.opinion.ride(1000, spec, kind);
        toast(`${nameOf(id)}: ${c.opinion.describe(g.strengthIds(), g.strengthTruth)}`);
      },
    },
    {
      verb: 'forget-quads',
      label: '% forgets which quad is best',
      run: (id) => {
        girl(id).opinion.forget();
        toast(`${nameOf(id)} has forgotten which quad is best at what`);
      },
    },
    {
      verb: 'wake',
      label: '% is woken gently',
      run: (id) => {
        if (!girl(id).wakeUp('gentle')) toast(`${nameOf(id)} is not dozing`);
      },
    },
    {
      verb: 'wake-rudely',
      label: '% is woken by a bang',
      run: (id) => {
        if (!girl(id).wakeUp('startled')) toast(`${nameOf(id)} is not dozing`);
      },
    },
    {
      verb: 'cat',
      label: 'The cat goes over to %',
      run: (id) => {
        if (!debugCat(g, 'visit', id)) toast('The cat is asleep on something: shoo it first');
      },
    },
    {
      verb: 'dog',
      label: 'The dog goes after %\'s boots',
      run: (id) => {
        if (!debugDog(g, 'boots', id)) toast('She has to be walking: send her somewhere first');
      },
    },
    {
      verb: 'tag-along',
      label: 'Her friend leaves, % tags along',
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const f = friendOf(id);
        if (g.fallingOut.active) return toast('They have fallen out: she keeps away from her');
        if (!f.availability({ asked: true }).free) return toast(`${f.name} is busy, so there is nobody to follow`);
        f.wander();
        g.handlePairEvent(g.pair.take({ key: 'tagAlong', girl: id, friend: f.character.id, side: g.pair.sideOf({ x: c.root.position.x, z: c.root.position.z }, { x: f.root.position.x, z: f.root.position.z, heading: f.heading }) }));
      },
    },
    {
      verb: 'invite-barn',
      label: '% asks you round the back of the barn',
      run: (id) => {
        const e = g.romance.invite(id, 'barn');
        if (!e) return toast(`${nameOf(id)} has already asked (or is locked in)`);
        g.handleRomanceEvent(e);
      },
    },
    {
      verb: 'invite-quad',
      label: '% asks you for the quad (needs her favourite free)',
      run: (id) => {
        const e = g.romance.invite(id, 'quad');
        if (!e) return toast(`${nameOf(id)} has already asked (or is locked in)`);
        if (!g.handleRomanceEvent(e)) toast(`${nameOf(id)}'s favourite quad isn't free to sit on`);
      },
    },
    {
      verb: 'barn-now',
      label: 'Go round the barn with % now',
      run: (id) => {
        if (g.tryst) return toast('Already at it');
        if (!free(id)) return;
        if (!g.romance.pendingFor(id)) g.romance.invite(id, 'barn');
        g.startTryst(girl(id), 'barn');
      },
    },
    {
      verb: 'shelter',
      label: '% shelters in the nearest cab',
      run: (id) => {
        if (!free(id)) return;
        toast(g.sendToCab(id, 'rain') ? `${nameOf(id)} is off to the nearest cab` : `No cab free for ${nameOf(id)}`);
      },
    },
    ...ASK_KINDS.map((kind): GirlAction => ({
      verb: `ask-${kind}`,
      label: { grid: '% asks for the cattle grid again', bumpy: '% asks for the bumpy way', mudguard: '% asks to sit on the tractor (start it)', pub: '% asks to be taken to the village pub' }[kind],
      run: (id) => {
        const e = g.requests.force(id, kind);
        if (!e) return toast(`${nameOf(id)} has asked for something already`);
        girl(id).voice.say(`ask${kind[0].toUpperCase()}${kind.slice(1)}`, { force: true });
      },
    })),
    {
      verb: 'buzz-sit',
      label: '% sits on the roughest quad',
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const q = g.girlUnits.map((u) => u.quad).filter((x) => x.hasPillion && c.mayRide(x) && c.canRidePillion(x)).sort((a, b) => b.engine.wear - a.engine.wear)[0];
        if (!q) return toast(`${nameOf(id)} has nowhere to sit`);
        c.requestBuzzSit(q);
        c.voice.say('selfBuzz', { force: true });
        toast(`${nameOf(id)} is off to sit on the ${q.unit.name}`);
      },
    },
    // Her reactions (npc/reactions.ts), each from something 3 m in front of her.
    ...([
      ['flinch', '% flinches'],
      ['stepBack', '% steps back from something'],
      ['coverEars', '% covers her ears'],
      ['gasp', '% gasps, hands to her mouth'],
      ['cheer', '% cheers'],
      ['turnAway', '% turns away from smoke'],
      ['wave', '% waves at someone going by'],
      ['pose', '% poses for the camera'],
      ['face', '% pulls a face for the camera'],
      ['palm', '% puts a hand up: put that away'],
      ['leanIn', '% leans in to look at something close'],
      ['slip', '% throws her arms out (catching a slip)'],
      ['wipeHands', '% wipes her hands down her shorts'],
    ] satisfies [string, string][]).map(([type, label]): GirlAction => ({
      verb: type.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`),
      label,
      run: (id) => {
        const c = girl(id);
        const free = c.root.parent === g.scene;
        const at = free ? c.root.position : c.quad.position;
        const h = free ? c.heading : c.quad.yaw;
        const from = { x: at.x + Math.sin(h) * 3, y: at.y + 0.8, z: at.z + Math.cos(h) * 3 };
        if (!c.react(type, { from, force: true })) toast(`${nameOf(id)} can't do that now (it needs her ${['stepBack', 'turnAway', 'leanIn', 'slip'].includes(type) ? 'on her feet' : 'hands free'})`);
      },
    })),
    // Over the nearest field gate on foot (npc/gateClimb.ts, #191): it is shut first, and she walks to the far side of it, so climbs or vaults it.
    ...([
      ['climb', 'climb-gate', '% climbs over the nearest field gate (shut first)'],
      ['vault', 'vault-gate', '% vaults the nearest field gate (shut first)'],
    ] satisfies [string, string, string][]).map(([style, verb, label]): GirlAction => ({
      verb,
      label,
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const over = overGate(g.world.fields?.gateways, c.root.position);
        const gate = over && g.trafficHost?.gates.find((gt) => gt.gap === over.gap);
        if (!gate) return toast('There is no field gate on this farm');
        if (gate.isOpen && !gate.set(false, need(g.trafficHost, 'traffic').blockers()).ok) return toast('Something is in the way of shutting the gate');
        c.forceClimbStyle = style;
        c.walkTo(over.to, over.facing);
        toast(`${nameOf(id)} goes over the nearest field gate, ${Math.round(over.d)} m off`);
      },
    })),
    // A slip on her next step walking (npc/groundGait.ts): caught, or down on her side and up again.
    ...([
      [true, 'slip-next', '% slips and catches it (her next step)'],
      [false, 'fall-next', '% slips over (her next step)'],
    ] satisfies [boolean, string, string][]).map(([caught, verb, label]): GirlAction => ({
      verb,
      label,
      run: (id) => {
        const c = girl(id);
        c.slipNext(caught);
        toast(c.fsm.is('walking') ? `${nameOf(id)} slips on her next step` : `${nameOf(id)} slips on her next step once she walks somewhere (call her, or send her off)`);
      },
    })),
    {
      verb: 'answer-wave',
      label: '% answers your wave (back, over or pulls up)',
      run: (id) => {
        const done = g.waveAtGirls({ force: true, only: id });
        toast(done.length ? `${nameOf(id)}: ${done[0].kind}` : `${nameOf(id)} can't answer a wave now (too far off, or busy)`);
      },
    },
    {
      verb: 'bang',
      label: 'Make a bang behind % (she should turn and look)',
      run: (id) => {
        const c = girl(id);
        // Eight metres behind her, wherever she is (on a seat she faces the way the vehicle does).
        const free = c.root.parent === g.scene;
        const at = free ? c.root.position : c.quad.position;
        const h = free ? c.heading : c.quad.yaw;
        g.notice('bang', { x: at.x - Math.sin(h) * 8, y: at.y + 0.5, z: at.z - Math.cos(h) * 8 }, { key: 'debug' });
        toast(`A bang behind ${nameOf(id)}`);
      },
    },
    {
      verb: 'numb',
      label: '% goes numb now: gets off, walks it off, stretches and gets back on (needs her on the back of a quad)',
      run: (id) => toast(girl(id).forceNumb() ? `${nameOf(id)}'s bum has gone numb` : `${nameOf(id)} needs to be sat on the back of a quad`),
    },
    {
      verb: 'compare',
      label: 'Both girls compare quads now (needs each to have felt some shake)',
      run: () => {
        const exists = (id: string): boolean => g.girlUnits.some((u) => u.id === id);
        const plan = g.comparing.plan(g.companions.map((c) => ({ id: c.character.id, buzz: c.content.buzz })), exists, { force: false });
        if (!plan) return toast('Neither girl has felt any shake yet: sit on a running quad for a while first');
        g.runComparing(g.comparing.update(0, { girls: [], floorFree: false }));
        toast(`${plan.first} and ${plan.second} compare notes${plan.agree ? ' (they agree)' : plan.swap ? ' (and swap)' : ' (and disagree)'}`);
      },
    },
    {
      verb: 'minds-fix',
      label: '% minds you fixed her favourite (says her line now)',
      run: (id) => {
        const c = girl(id);
        const fav = c.voice.favourite;
        if (!fav) return toast(`${nameOf(id)} has no favourite yet`);
        g.dontFix.force(id, fav);
        toast(c.voice.onFixedFavourite() ? `${nameOf(id)} minds` : `${nameOf(id)} is too far away to say`);
      },
    },
    ...DARE_KINDS.map((kind): GirlAction => ({
      verb: `dare-${kind}`,
      label: `% dares you at ${{ ramp: 'the ramp', ford: 'the ford', fence: 'the fence', bank: 'the bank' }[kind]} (you have two minutes; she cheers or calls you chicken)`,
      girls: ['jess'],
      run: (id) => g.startDare(id, kind),
    })),
    {
      verb: 'phone-call',
      label: "%'s phone rings: she wanders off out of earshot, takes it, and comes back with news (or sometimes in a mood that lasts a few minutes)",
      run: (id) => g.startPhoneCall(id),
    },
    {
      verb: 'phone-call-bad',
      label: '% takes a call that goes badly (stands lower with you for a few minutes)',
      run: (id) => g.startPhoneCall(id, true),
    },
    // What she says about the farm's money (npc/moneyLines.ts, farm/marketTalk.ts): each as the game says it, forced so it does not wait for the moment.
    ...([
      ['money-bought', 'moneyBought', 'on you buying a vehicle'],
      ['money-sold', 'moneySold', 'on you selling one'],
      ['money-in', 'moneyIn', 'on a job paying'],
      ['money-ad', 'moneyAd', 'on an ad up'],
      ['money-low', 'moneyLow', 'on a low tin'],
      ['money-high', 'moneyHigh', 'on a full tin'],
      ['money-arrived', 'moneyArrived', 'on a new vehicle'],
      ['money-arrived-new', 'moneyArrivedNew', 'on a brand-new vehicle'],
      ['money-arrived-project', 'moneyArrivedProject', 'on a project vehicle'],
    ] satisfies [string, string, string][]).map(([verb, situation, what]): GirlAction => ({
      verb,
      label: `% remarks ${what}`,
      run: (id) => (g.saySomethingAboutMoney(situation, { force: true, girl: id, within: 1000 }) ? undefined : toast(`${nameOf(id)} has nothing to say`)),
    })),
    {
      verb: 'dare',
      label: '% dares you to a drag race (she pulls up beside your quad; on her own she does it when you sit still and she is free, #1200)',
      girls: ['jess'],
      run: (id) => {
        if (!free(id)) return;
        const ridden = g.riddenUnit;
        if (!g.dragYou(ridden).riding) return toast('Get on a quad first: she pulls up beside it');
        if (g.drag.active || g.race.active) return toast('There is a race on already');
        const pick = g.askedOptions(ridden, false)[id]?.[0];
        if (!pick) return toast(`${nameOf(id)} has no quad she can take`);
        g.dragApproach(g.drag.take({ girl: id, pick }), ridden);
      },
    },
    {
      verb: 'car-go',
      label: '% drives her own car out and back (the Finch for Amy, the Griffin for Jess)',
      run: (id) => {
        if (!free(id)) return;
        const kind = g.carGoContext(g.riddenUnit).girls[id]?.car;
        if (!kind) return toast(`${nameOf(id)} has no car here`);
        if (!g.goFree(kind)) return toast(`Someone is in or at her ${need(g.bigs.first(kind), kind).spec.name} just now`);
        g.handleCarGoEvent({ type: 'carGo', girl: id, vehicle: kind });
      },
    },
    {
      verb: 'car-out',
      label: '% gets out of the car she arrived in (this morning)',
      run: (id) => (g.arrival && !g.arrival.out.has(id) ? g.arrival.getOutNow(id) : toast(`${nameOf(id)} is not sat in a car from this morning`)),
    },
    {
      verb: 'bench-work',
      label: '% works on the bench quad (needs one parked there, off, and the toolbox on the bench; Jess makes a hash of it and hands it to you)',
      run: (id) => g.startGirlBench(id),
    },
    {
      verb: 'compressor',
      label: '% does the tyre pressures (at the compressor; needs it in the barn and a vehicle near it with cold or uneven tyres, switched off)',
      run: (id) => toast(g.mindsHost.girlShed.force(id, 'compressor')),
    },
    {
      verb: 'washer',
      label: '% uses the parts washer (needs it in the barn and a vehicle near it with a gummed carb, gritty chain, caked brakes or clogged tap, switched off)',
      run: (id) => toast(g.mindsHost.girlShed.force(id, 'washer')),
    },
    {
      verb: 'pit',
      label: '% gets down in the pit (by its steps; needs the pit in the barn and its cover wound back off the far end)',
      run: (id) => toast(g.shedView.pitHost.sendGirl(id)),
    },
    {
      verb: 'flask',
      label: '% pours the tea at the rock (walks there from wherever she is; needs dry, light weather)',
      run: (id) => {
        if (!free(id)) return;
        if (g.flask.active) return toast('Someone already has the flask out');
        if (!g.fineForFlask()) return toast('It is too wet or too dark for the flask');
        toast(g.askForFlask(girl(id)) ? `${nameOf(id)} is off to the rock with the flask` : `${nameOf(id)} can't just now`);
      },
    },
    {
      verb: 'lunch',
      label: '% has her lunch (fetches her bag from her car and eats on the Tor\'s tailgate, the bales or, in rain, in the barn; hungry at once)',
      run: (id) => toast(g.debugLunch(id, 'lunch')),
    },
    {
      verb: 'biscuit',
      label: '% has a biscuit (from the snack tin in the barn; hungry at once)',
      run: (id) => toast(g.debugLunch(id, 'biscuit')),
    },
    {
      verb: 'fire',
      label: '% sits on a log by the bonfire (needs it lit and blazing: build one with the button on the shared section)',
      run: (id) => {
        if (!free(id)) return;
        if (!g.bonfire.blazing) return toast('The bonfire is not blazing yet');
        toast(g.fireHost.ask(girl(id)) ? `${nameOf(id)} is off to sit by the fire` : `${nameOf(id)} can't just now`);
      },
    },
    {
      verb: 'hut',
      label: '% sits in the hut on the hill (lights the stove if she wants it)',
      run: (id) => {
        if (!free(id)) return;
        toast(g.hutHost.ask(girl(id)) ? `${nameOf(id)} is off up to the hut` : `${nameOf(id)} can't just now`);
      },
    },
    {
      verb: 'warm-sit',
      label: '% warms up the picked vehicle (needs it off, and a seat)',
      vehicle: true,
      run: (id, unit) => {
        if (!free(id)) return;
        const c = girl(id);
        const u = picked(unit);
        if (u.quad.engine.isRunning || !g.warmSitSpot(c, u)) return toast(`${nameOf(id)} can't: it needs to be off, with a free seat for her`);
        g.warmUpFor(c, u, true);
        toast(`${nameOf(id)} is off to start it and sit on it`);
      },
    },
    {
      verb: 'watch-bump-start',
      label: '% watches you bump-start (do it within the time: she has to be looking)',
      run: (id) => {
        if (!free(id)) return;
        toast(g.startWatching(girl(id), 'bumpStart') ? `${nameOf(id)} is watching for a bump-start` : 'Nothing to watch');
      },
    },
    {
      verb: 'watch-double-declutch',
      label: '% watches you double-declutch (a gear with no synchromesh, on the move)',
      run: (id) => {
        if (!free(id)) return;
        toast(g.startWatching(girl(id), 'doubleDeclutch') ? `${nameOf(id)} is watching for a double-declutch` : 'Nothing to watch');
      },
    },
    {
      verb: 'practise',
      label: '% practises the clutch (on a parked manual: the picked vehicle if it has a clutch, else the nearest)',
      vehicle: true,
      run: (id, unit) => {
        if (!free(id)) return;
        toast(g.practiseNow(girl(id), unit) ? `${nameOf(id)} is off to practise` : `${nameOf(id)} can't find a parked manual with a free back seat`);
      },
    },
    {
      verb: 'wait-ready',
      label: '% starts a quad and waits for you',
      run: (id) => {
        if (!free(id)) return;
        toast(g.askToWait(girl(id), true) ? `${nameOf(id)} is off to get a quad ready` : `${nameOf(id)} can't find a quad with a free back seat`);
      },
    },
    {
      verb: 'sulk',
      label: '% sulks alone in a Moorland (skips the row)',
      run: (id) => {
        if (!free(id)) return;
        if (!g.sulking.begin(id, 'forced')) return toast(`${nameOf(g.sulking.who)} is already sulking`);
        toast(`${nameOf(id)} is off to sulk in a Moorland`);
      },
    },
    {
      verb: 'keep-alive',
      label: '% keeps the picked vehicle alive (needs it running, nobody on it)',
      vehicle: true,
      run: (id, unit) => {
        if (!free(id)) return;
        toast(g.sendToKeepAlive(girl(id), picked(unit), true) ? `${nameOf(id)} is off to sit on the back and hold the idle` : `${nameOf(id)} can't: it needs to be running with nobody on it, and a free seat`);
      },
    },
    {
      verb: 'warm-up',
      label: '% warms up in a Moorland',
      run: (id) => {
        if (!free(id)) return;
        toast(g.sendToCab(id, 'cold') ? `${nameOf(id)} is off to a Moorland` : `No Moorland free for ${nameOf(id)}`);
      },
    },
    {
      verb: 'tz65',
      label: '% has a go on the mini moto (Jess wobbles, gets braver and comes off on the grass; Amy says she is not getting on it)',
      run: (id) => {
        const c = girl(id);
        const u = g.units.find((x) => x.spec.miniMoto);
        if (!u) return toast('There is no mini moto on the farm this game');
        if (c.refusesMoto(u.quad)) {
          c.refuseMoto();
          return toast(`${c.name} won't touch the mini moto`);
        }
        if (!free(id)) return;
        if (!c.mayRide(u.quad) || !c.canDrive(u.quad) || c.takenByOther(u.quad) || u.quad.rider) return toast(`${c.name} can't have a go on the mini moto right now`);
        c.requestDrive(u.quad);
        toast(`${c.name} is off to have a go on the mini moto`);
      },
    },
    {
      verb: 'test',
      label: '% moves her driving test on (practice, away, result)',
      girls: ['amy'],
      run: () => {
        if (g.drivingTest.passed) return toast('Amy has passed her test (forget it in the Girls tab)');
        const ev = g.drivingTest.skip(g.farm.day, meanSkill(g.skills.levels.amy));
        if (!ev.length) return toast('Nothing to move on');
        for (const e of ev) g.handleDrivingTestEvent(e);
      },
    },
    {
      verb: 'lesson',
      label: '% starts a driving lesson (on the back of the manual you are driving)',
      run: (id) => {
        const c = girl(id);
        if (!g.lessonGirls(g.riddenUnit).includes(id)) return toast(`${c.name} has to be on the back of a manual quad you are driving`);
        if (g.lessons.active) return toast(`${girl(g.lessons.teaching).name} is already teaching you`);
        if (!g.lessons.remaining(id).length) return toast(`${c.name} has nothing left to teach you (forget her lessons in the Girls tab)`);
        g.handleLessonEvent(g.lessons.start(id));
      },
    },
    {
      verb: 'drive',
      label: '% drives the picked vehicle',
      vehicle: true,
      run: (id, unit) => {
        const c = girl(id);
        if (!free(id)) return;
        const u = picked(unit);
        // The tractor, the UTV and the Tor or Crag are her "go": same as asking from the wheel, so the bookkeeping (her own quad, Amy's day) is the game's.
        const kind = g.goKindOf?.(u.quad);
        if (kind) {
          if (!g.goFree(u.id) || !c.canDrive(u.quad)) return toast(`${c.name} can't or won't drive the ${u.name} right now`);
          g.startGo(c, u.id);
          return toast(`${c.name} is off to drive the ${u.name}`);
        }
        if (!c.mayRide(u.quad) || !c.canDrive(u.quad) || c.takenByOther(u.quad) || u.quad.rider) return toast(`${c.name} can't or won't drive the ${u.name} right now`);
        c.requestDrive(u.quad);
        toast(`${c.name} is off to drive the ${u.name}`);
      },
    },
    {
      verb: 'stand-up',
      label: '% stands up on the footboards',
      run: (id) => {
        const c = girl(id);
        if (!ridingNow(c) || !c.ridingStance) return toast(`${c.name} isn't driving a quad (girl ${id} drive farm300 first)`);
        c.ridingStance.forceStand(5);
        toast(`${c.name} stands up on the footboards for five seconds`);
      },
    },
    {
      verb: 'back-up',
      label: '% backs up, looking over her shoulder',
      run: (id) => {
        const c = girl(id);
        if (!c.fsm.is('driving')) return toast(`${c.name} isn't driving anything (girl ${id} drive farm300 first)`);
        if (!c.drive?.forceReverse) return toast(`${c.name} can't back up just now (towing, or stuck)`);
        if (!c.drive.forceReverse(3)) return toast(`${c.name} can't back up just now (starting, stalled or stopping)`);
        toast(`${c.name} backs up for three seconds`);
      },
    },
    ...['left', 'right'].map((way): GirlAction => ({
      verb: `signal-${way}`,
      label: `% signals ${way} with her arm`,
      run: (id) => {
        const c = girl(id);
        if (!c.fsm.is('driving')) return toast(`${c.name} isn't driving anything (girl ${id} drive farm300 first)`);
        if (!c.drive?.lane) return toast(`${c.name} uses the indicators on the ${c.quad.label}, or has no hand to spare`);
        const arm = c.drive.armSignal;
        if (!arm?.force) throw new TypeError(`${c.name}'s drive has no arm to signal with`); // as calling it did
        arm.force(way, 3);
        toast(`${c.name} puts her ${way} arm out for three seconds`);
      },
    })),
    {
      verb: 'outing',
      label: '% drives somewhere and back (a place picked from the farm, by the gateways)',
      run: (id) => {
        const c = girl(id);
        if (!free(id)) return;
        const q = freeQuads(c, c.root.position)[0];
        if (!q) return toast(`${c.name} has no quad she can take`);
        c.outingForced = true; // the next drive goes somewhere for certain
        c.requestDrive(q);
        toast(`${c.name} is off for a drive somewhere`);
      },
    },
    {
      verb: 'lift',
      label: '% drives up to sit in the hut (a lift to a far place: on a quad, parking near it, getting off and going in)',
      run: (id) => {
        const c = girl(id);
        if (!free(id)) return;
        const q = freeQuads(c, c.root.position)[0];
        if (!q) return toast(`${c.name} has no quad she can take`);
        if (!g.mindsHost.debugLift(c, q, 'hut')) return toast('There is no shepherd\'s hut on this farm');
        toast(`${c.name} is off up to the hut`);
      },
    },
    // Talking with her hands (npc/talkGestures.ts, #192): a line with her hands going, and one about a quad, pointing at it.
    {
      verb: 'talk-hands',
      label: '% talks with her hands (a line to you)',
      run: (id) => {
        const c = girl(id);
        if (!c.mayGesture()) return toast(`${c.name} can't now (it needs her stood about with her hands free)`);
        c.talkHandsForced = true;
        if (!c.voice.say('waitingStanding', { force: true })) toast(`${c.name} has nothing to say`);
        c.talkHandsForced = false;
      },
    },
    // Getting down to look (npc/lookingLow.ts, #197): at the nearest of the girls' quads, from where she stands beside it.
    ...([
      ['kneel-wheel', 'kneelWheel', '% kneels by a wheel (the nearest quad\'s, squeezing the tyre)'],
      ['duck-under', 'duckUnder', '% ducks under the engine (the nearest quad\'s, to look)'],
      ['crouch-low', 'crouchLow', '% crouches at the bowl (the nearest quad\'s fuel tap)'],
    ] satisfies [string, string, string][]).map(([verb, name, label]): GirlAction => ({
      verb,
      label,
      run: (id) => {
        const c = girl(id);
        const q = g.girlUnits.map((u) => u.quad).sort((a, b) => a.position.distanceTo(c.root.position) - b.position.distanceTo(c.root.position))[0];
        if (!q) return toast('There is no quad on the farm');
        const d = q.position.distanceTo(c.root.position);
        if (d > 3) return toast(`The nearest quad is ${d.toFixed(0)} m from ${c.name}: she needs to be stood beside it (within 3 m)`);
        const at = c.lowPointOn(q, name);
        if (!at || !c.lookLow(name, at, 6)) return toast(`${c.name} can't now (it needs her stood about with her hands free)`);
      },
    })),
    {
      verb: 'walk-round',
      label: '% walks round a quad (the nearest free one, down by a wheel, then drives it)',
      girls: ['amy'],
      run: (id) => {
        const c = girl(id);
        if (!free(id)) return;
        const q = freeQuads(c, c.root.position)[0];
        if (!q) return toast(`No quad ${c.name} could take now`);
        c.forceWalkRound = true; // items/toolsHost.ts walkRoundAhead: this once, whatever the dice say
        c.requestDrive(q);
      },
    },
    {
      verb: 'point-quad',
      label: '% points at the nearest quad (the nearest of the girls\' quads, saying what she thinks of it)',
      run: (id) => {
        const c = girl(id);
        if (!c.mayGesture()) return toast(`${c.name} can't now (it needs her stood about with her hands free)`);
        const q = g.girlUnits.map((u) => u.quad).sort((a, b) => a.position.distanceTo(c.root.position) - b.position.distanceTo(c.root.position))[0];
        if (!q) return toast('There is no quad on the farm');
        const d = q.position.distanceTo(c.root.position);
        if (d < c.params.gesturePointMin || d > c.params.gesturePointMax) return toast(`The nearest quad is ${d.toFixed(0)} m from ${c.name}: too close or too far to point at`);
        if (offFacing(c.root.position, q.position, c.heading) > c.params.gesturePointArc) return toast(`The nearest quad is behind ${c.name}: she doesn't point over her shoulder`);
        c.voice.about = q.position; // as her engine watch does: the line is about this one
        c.voice.say('diagnoseFine', { force: true });
        c.voice.about = null;
      },
    },
    {
      verb: 'sight',
      label: '% takes you to see something (the view, an open gate, a quad left running), pointing at it',
      run: (id) => {
        const c = girl(id);
        if (!free(id)) return;
        const q = freeQuads(c, c.root.position)[0];
        if (!q) return toast(`${c.name} has no quad she can take`);
        c.outingForced = true;
        c.sightForced = true; // the next drive goes to see something for certain, with or without you on the back
        c.requestDrive(q);
        toast(`${c.name} is off to show you something`);
      },
    },
    {
      verb: 'back-seat',
      label: '% gets in the back of the Crag',
      run: (id) => {
        const c = girl(id);
        const l = g.bigs.first('crag');
        if (!l?.unit) return toast('The Crag isn\'t on the farm this game');
        if (!free(id)) return;
        g.askIntoCab(c, l, { back: true }); // as asking from her wheel: it says if she can't
        if (c.traSlot?.rear) toast(`${c.name} is getting in the back of the 200TDi`);
      },
    },
    {
      verb: 'start',
      label: '% starts the picked vehicle (the starting handle on a flat Tor or Crag)',
      vehicle: true,
      run: (id, unit) => {
        const c = girl(id);
        if (!free(id)) return;
        const u = picked(unit);
        const kind = g.goKindOf?.(u.quad);
        const ok = kind ? g.canAskStart(c, u.id) : !u.quad.engine.isRunning && !u.quad.rider && !u.quad.isTipped;
        if (!ok) return toast(`${c.name} can't start the ${u.name} right now`);
        c.requestStart(u.quad);
        toast(`${c.name} is off to start the ${u.name}`);
      },
    },
    {
      verb: 'push-start',
      label: '% bump-starts the picked vehicle (you in the seat, the clutch in)',
      vehicle: true,
      run: (id, unit) => {
        const c = girl(id);
        if (!free(id)) return;
        const u = picked(unit);
        if (!c.canPushStart(u.quad)) return toast(`${c.name} can't push the ${u.name}: it needs a clutch, to be stopped, and you in the seat`);
        c.requestPush(u.quad);
        toast(`${c.name} is off to push the ${u.name}`);
      },
    },
    {
      verb: 'steer-tow',
      label: '% steers the towed quad (hook the rope from the Vehicles tab first)',
      run: (id) => {
        const c = girl(id);
        if (!free(id)) return;
        const rope = g.towRope;
        const quad = rope.state === 'hooked' ? g.units.find((u) => u.quad === rope.target)?.quad ?? null : null; // (the rope only hooks on a farm vehicle)
        if (!quad) return toast('The tow rope is not hooked on anything: use "Hook the tow rope on it" on the Vehicles tab');
        if (!c.canSteerTowed(quad, rope)) return toast(`${c.name} can't steer it right now (somebody is on it, or it is moving)`);
        c.requestTowSteer(quad, rope);
        toast(`${c.name} is off to steer the towed quad`);
      },
    },
    {
      verb: 'ride',
      label: '% rides on the back of it',
      vehicle: true,
      run: (id, unit) => {
        const c = girl(id);
        if (!free(id)) return;
        const u = picked(unit);
        if (!c.canRidePillion(u.quad)) return toast(`${c.name} can't ride on the ${u.name}`);
        c.requestMount(u.quad);
      },
    },
    {
      verb: 'ramp',
      label: '% jumps the ramp',
      run: (id) => {
        const c = girl(id);
        if (!free(id)) return;
        c.selfEvents.push('jumps');
        if (!g.sendToRamp(c, null, { asked: true })) toast(`${c.name} cannot find a free quad, or the line to the ramp is blocked`);
      },
    },
    {
      verb: 'helmet',
      label: '% fetches or hangs up her helmet',
      run: (id) => {
        const what = g.headgear.toggle(id);
        toast(what === 'fetch' ? `${nameOf(id)} will go and get her helmet once she is stood about` : `${nameOf(id)} will go and hang her helmet up once she is stood about`);
      },
    },
    {
      verb: 'helmet-on',
      label: '% puts her helmet on where she is',
      run: (id) => {
        if (g.helmetCarried?.owner === id) return toast(`${nameOf(id)}'s helmet is on its way to the hooks: wait till it is hung up`);
        if (!g.headgear.wearing(id)) {
          g.headgear.put(id); // from wherever it was
          g.helmetHooks.show(g.headgear.onHooks());
        }
        girl(id).helmetWasOn = false; // so the next frame sees it go on, even if it was on already
      },
    },
    {
      verb: 'jumper',
      label: '% fetches or hangs up a jumper',
      run: (id) => {
        const what = g.jumpers.toggle(id);
        toast(what === 'fetch' ? `${nameOf(id)} will go and put a jumper on once she is stood about` : `${nameOf(id)} will go and hang her jumper up once she is stood about`);
      },
    },
    {
      verb: 'coat',
      label: '% fetches or hangs up a wax jacket',
      run: (id) => {
        const what = g.coats.toggle(id);
        toast(what === 'fetch' ? `${nameOf(id)} will go and put a coat on once she is stood about` : `${nameOf(id)} will go and hang her coat up once she is stood about`);
      },
    },
    {
      verb: 'hood',
      label: "% puts her coat's hood up or down (for a minute)",
      run: (id) => {
        if (!g.coats.worn[id]) return toast(`${nameOf(id)} has no coat on`);
        toast(g.coats.toggleHood(id) ? `${nameOf(id)} puts her hood up` : `${nameOf(id)} puts her hood down`);
      },
    },
    {
      verb: 'tie',
      label: '% ties her jumper round her waist (or puts it back on)',
      run: (id) => {
        const was = g.layers.toggleTie(id);
        toast(was === 'none' ? `${nameOf(id)} has no jumper with her` : was === 'tied' ? `${nameOf(id)} ties her jumper round her waist` : `${nameOf(id)} puts her jumper back on`);
      },
    },
    {
      verb: 'sleeves',
      label: '% pushes her sleeves up, or down',
      run: (id) => {
        const up = !g.layers.sleeves.up(id);
        g.layers.setSleeves(id, up);
        toast(`${nameOf(id)} ${up ? 'pushes her sleeves up' : 'pulls her sleeves down'}${girl(id).outfit.sleevesUp || !up ? '' : ' (nothing she has on has long sleeves to push up)'}`);
      },
    },
    {
      verb: 'leave',
      label: "% leaves her coat out (over the nearest quad's front rack or gate)",
      run: (id) => {
        const spot = g.layers.leaveCoat(id);
        if (!spot) return toast(`${nameOf(id)} has no coat on, or nowhere to leave it`);
        toast(`${nameOf(id)} goes to leave her coat over ${spot.kind === 'quad' ? "a quad's front rack" : 'the gate'} once she is stood about`);
      },
    },
    {
      verb: 'throttle',
      label: '% grabs the throttle (next ride with her on the back)',
      run: (id) => {
        g.throttleGrab.forced = id;
        toast(`Ride with ${nameOf(id)} on the back (moving): she will grab the throttle`);
      },
    },
    {
      verb: 'nap',
      label: '% drops off on the back (or wakes, if she is asleep)',
      run: (id) => {
        const c = girl(id);
        if (c.nap.asleep) return g.napWoke(c, 'gentle'), c.nap.wake('gentle');
        if (!(c.isSeated && c.seatKind === 'pillion')) return toast(`${nameOf(id)} is not on the back of a quad`);
        c.nap.force();
        toast(`${nameOf(id)} nods off (a bump or a hard brake wakes her)`);
      },
    },
    {
      verb: 'fallout',
      label: 'Fall out with % at fault',
      run: (id) => {
        if (!g.fallingOut.active) g.handleFallingOut(g.fallingOut.begin('digs', id));
      },
    },
    {
      verb: 'makeup',
      label: 'Make the first move to % (tea or her quad)',
      run: (id) => {
        if (!g.fallingOut.active) return toast('They have not fallen out');
        g.makeUp.forced = id;
        girl(id).mind.thinkIn = 0;
        toast(`${nameOf(id)} will make the first move when she next thinks (and is free)`);
      },
    },
    {
      verb: 'lineup',
      label: 'Amy lines the quads up by the barn',
      girls: ['amy'],
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const job = c.planLineUp(0);
        if (!job) return toast('The quads are already in a row (or none are free)');
        c.lineUpOn = true;
        c.startLineUp(job);
      },
    },
    {
      verb: 'conker',
      label: 'Jess throws a conker at you',
      girls: ['jess'],
      run: (id) => {
        if (!g.autumn) return toast('It is not an autumn day: load with ?season=autumn');
        if (!free(id)) return;
        if (g.conkers.active) return toast('She has one in the air already');
        g.handleConkerEvent(g.conkers.force(id, g.conkerContext(null)));
      },
    },
    {
      verb: 'rock',
      label: 'Jess rocks the picked quad',
      girls: ['jess'],
      vehicle: true,
      run: (id, unit) => {
        if (!g.tools.jessRocks(girl(id), picked(unit), true)) return toast('Only a quad: she can\'t rock that');
        toast('Jess rocks it and listens');
      },
    },
    {
      verb: 'crooked',
      label: 'Jess parks one crooked',
      girls: ['jess'],
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const job = c.planLineUp(1);
        if (!job) return toast('No free quad');
        c.startLineUp(job);
      },
    },
    {
      verb: 'doughnuts',
      label: 'Jess does doughnuts',
      girls: ['jess'],
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const quads = freeQuads(c, c.root.position, (q) => q.position.distanceTo(c.root.position) < 60);
        const plan = c.doughnutPlan();
        if (!quads.length || !plan) return toast('Jess cannot find a free quad or a clear stretch of field');
        c.selfEvents.push('doughnuts');
        c.requestDrive(quads[0], { doughnut: plan });
      },
    },
    {
      verb: 'showoff',
      label: 'Jess shows off to you',
      girls: ['jess'],
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const quads = freeQuads(c, c.root.position, (q) => !q.tractor).sort((a, b) => Number(b.engine.params.strokes === 2) - Number(a.engine.params.strokes === 2));
        if (!quads.length) return toast('No free quad');
        c.selfEvents.push('showOff');
        c.requestDrive(quads[0], { showOff: { trick: pickTrick(quads[0].engine.params.strokes === 2, g.showOffParams, c.chance('showOff')), p: g.showOffParams } });
      },
    },
    {
      verb: 'nick',
      label: 'Jess nicks the nearest quad',
      girls: ['jess'],
      run: (id) => {
        if (!free(id)) return;
        const c = girl(id);
        const quads = freeQuads(c, g.player.position);
        if (!quads.length) return toast('No free quad');
        g.startNick(c, quads[0]);
      },
    },
    {
      verb: 'climb',
      label: '% climbs the hill against the clock',
      run: (id) => {
        if (!free(id)) return;
        if (g.hillClimb.active) return toast('Somebody is already climbing');
        const c = girl(id);
        const quads = freeQuads(c, g.player.position, (q) => !q.bog.stuck);
        if (!quads.length) return toast('No free quad');
        g.startHillClimb(g.hillClimb.take({ girl: id, pick: unitOf(quads[0]).id }));
        toast(`${nameOf(id)} sets off for the cones past the stream`);
      },
    },
    {
      verb: 'cones',
      label: '% runs the cone course',
      run: (id) => {
        if (!free(id)) return;
        if (g.coneCourse.active) return toast('Somebody is already on the cone course');
        const c = girl(id);
        const quads = freeQuads(c, g.player.position, (q) => !q.bog.stuck);
        if (!quads.length) return toast('No free quad');
        g.startConeCourse(g.coneCourse.take({ girl: id, pick: unitOf(quads[0]).id }));
        toast(`${nameOf(id)} sets off for the cone course`);
      },
    },
    {
      verb: 'diesel',
      label: 'Jess pours red diesel into a quad',
      girls: ['jess'],
      run: () => {
        g.dieselMistake.forced = true;
        toast('Jess will fill a parked quad from the diesel can as soon as she is stood about');
      },
    },
    {
      verb: 'names',
      label: 'Jess names the quads now',
      girls: ['jess'],
      run: () => {
        g.quadNames.p.firstNameAfter = 0;
        g.quadNames.p.nameEvery = 5;
        g.quadNames.nextAt = 0;
        toast('Jess will name the quads, one every 5 seconds, when she is free and you are near');
      },
    },
  ];
  actions.push({
    verb: 'splash',
    label: '% gets splashed with mud and dust',
    run: (id) => {
      const m = girl(id).mucky;
      m.mud = 0.8;
      m.dust = 0.6;
      m.wet = 1;
      m.noticedMud = m.noticedDust = false;
      m.sinceRemark = 1e9;
    },
  });
  actions.push({
    verb: 'soak',
    label: '% is caught in a downpour',
    run: (id) => {
      const s = girl(id).soaked;
      s.soak = s.hair = 1;
      s.noticedWet = s.noticedCold = false;
      s.sinceRemark = 1e9;
    },
  });
  actions.push({
    verb: 'dry-off',
    label: '% is dried off',
    run: (id) => dryOff(girl(id).soaked),
  });
  actions.push({
    verb: 'clean',
    label: '% is scrubbed clean',
    run: (id) => cleanUp(girl(id).mucky),
  });
  actions.push({
    verb: 'start-generator',
    label: '% goes and starts the generator',
    run: (id) => {
      if (!free(id)) return;
      if (g.generator.running) return toast('The generator is already running');
      if (g.generator.fuel <= 0) return toast('The generator has no diesel in it: fill it first');
      const e = g.generatorStart.force(g.generatorStartContext(), id);
      if (e) g.handleGeneratorStart(e);
    },
  });
  actions.push({
    verb: 'tidy-up',
    label: '% tidies up after you',
    run: (id) => {
      if (!free(id)) return;
      const e = g.tidyUp.force(g.tidyUpHost.context(), id);
      if (e) g.tidyUpHost.handle(e);
      else toast('Nothing is out of place: leave a gate open (away from it), a can far from where it lives, or a helmet on the ground first');
    },
  });
  actions.push({
    verb: 'tidy-load',
    label: '% loads or unloads a Tor or Crag',
    run: (id) => {
      if (!free(id)) return;
      const e = g.tidyLoad.force(g.tidyLoadContext(), id);
      if (e) g.handleTidyLoad(e);
      else toast('Nothing to do: leave a can or the toolbox lying near an empty Tor or Crag, or load one first');
    },
  });
  actions.push({
    verb: 'borrow-tool',
    girls: ['jess'],
    label: '% borrows a tool (off the board over the bench)',
    run: (id) => toast(g.toolBoard.forceBorrow(id)),
  });
  actions.push({
    verb: 'pocket-key',
    girls: ['jess'],
    label: '% pockets a key (the one for the vehicle you are on, or the first on the board)',
    run: (id) => {
      const u = g.keyBoard.debugUnit();
      if (!u) return toast('There is no farm vehicle with a key');
      if (id !== 'jess') return toast(`${nameOf(id)} doesn't pocket keys`); // (only Jess has the button)
      toast(g.keyBoard.debugPut(u.id, id));
    },
  });
  actions.push({
    verb: 'fetch-lost',
    label: '% goes for the thing you left lying',
    run: (id) => {
      if (!free(id)) return;
      const e = g.lost.force(id, id === 'jess');
      if (e) g.handleLostEvent(e);
      else toast('Nothing is lying out: leave something in the grass first (Barn and shop in the Girls tab)');
    },
  });
  actions.push({
    verb: 'load-hay',
    label: '% loads a hay bale',
    run: (id) => {
      if (!g.hay || g.hay.phase !== 'load') return toast('Jump the hay job to the load stage first (Jobs, in the Girls tab)');
      if (!free(id)) return;
      const ctx = g.fieldWork.hayLoadContext();
      if (!ctx.ready) return toast('Bring the trailer within reach of a loose bale first');
      const e = g.hayLoading.force(ctx, id);
      if (e) g.fieldWork.handleHayLoad(e);
    },
  });
  actions.push({
    verb: 'guide-trailer',
    label: '% guides you back with the trailer',
    girls: ['amy'],
    run: (id) => {
      const ride = g.riddenUnit;
      if (!ride || !g.trailerOf(ride.quad)) return toast('Ride something with a trailer hitched first');
      if (g.trailerGuide.active) return toast('She is already guiding you back');
      if (!free(id)) return;
      g.handleTrailerGuide(g.trailerGuide.take({ girl: id }));
    },
  });
  actions.push({
    verb: 'watch-mover',
    label: '% comes over to watch the mover',
    run: (id) => {
      if (!free(id)) return;
      toast(g.mindsHost.moverWatch.force(id));
    },
  });
  actions.push({
    verb: 'meet-post',
    label: '% comes over to meet the post',
    girls: ['jess'],
    run: (id) => {
      if (!free(id)) return;
      toast(need(g.trafficHost, 'traffic').meet.force());
    },
  });
  actions.push({
    verb: 'light-me',
    label: '% lights you up with a vehicle (after dark)',
    run: (id) => g.askWorkLight(girl(id)),
  });
  actions.push({
    verb: 'burn-leg',
    label: '% burns her leg on the exhaust',
    run: (id) => {
      const c = girl(id);
      if (!c.fsm.is('seated') || !exhaustSideOf(c.quad)) return toast(`${c.name} has to be sat on a quad with an exhaust on one side`);
      c.forceBurn = true;
      c.requestStandBeside(c.quad);
    },
  });
  // Each way of waiting that fits what's about her (npc/waiting.ts), started now.
  for (const [name, w] of Object.entries(WAITING_IDLES)) {
    actions.push({
      verb: `wait-${name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`,
      label: `% waits, ${w.label}${w.needs === 'wheel' ? ' (a tyre within reach)' : w.needs === 'seat' ? ' (a seat within reach)' : ''}`,
      run: (id) => {
        const why = girl(id).forceWaiting(name);
        if (why) toast(`${nameOf(id)} can't: ${why}`);
      },
    });
  }
  return {
    all: actions,
    /** The actions this girl can do. */
    forGirl: (id: string) => actions.filter((a) => !a.girls || a.girls.includes(id)),
    find: (id: string, verb: string) => actions.find((a) => a.verb === verb.toLowerCase() && (!a.girls || a.girls.includes(id))),
  };
}
