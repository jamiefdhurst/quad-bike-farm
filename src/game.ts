import * as THREE from 'three';
import './core/singlePass.ts'; // first, before any material is made: every material drawn in one pass (#1784)
import type * as RapierModule from '@dimforge/rapier3d';
import { Input } from './core/input.ts';
import { chances, startSeed, stream } from './core/random.ts';
import { prepareGameShaders } from './core/gameShaders.ts';
import { laps } from './core/loadSteps.ts';
import { sampleGroundInWorkers } from './world/groundSampler.ts';
import { registerTuning, TUNE } from './core/tuning.ts';
import { FeatureList } from './core/feature.ts';
import { FEATURES, FRAME_POINTS } from './features.ts';
import { loadModels } from './world/assets.ts';
import { World } from './world/world.ts';
import { Player } from './player/player.ts';
import { DEFAULT_PLAYER_PARAMS } from './player/playerParams.ts';
import { QuadUnit, type UnitLook, type UnitSpec } from './vehicle/quadUnit.ts';
import { QUAD_SPECS, PLOVER_SPEC } from './vehicle/quadSpecs.ts';
import { DEFAULT_SHOW_PARAMS, SHOW_PARAM_RANGES, ShowKeeper, judgeQuad, previewText } from './farm/showDay.ts';
import { shortName } from './workshop/logbook.ts';
import { DEFAULT_FARM_PARAMS, FARM_PARAM_RANGES, browserStorage, openFarm, describeFarm } from './farm/farmSave.ts';
import { DEFAULT_BODY_AGE_PARAMS, BODY_AGE_PARAM_RANGES, bodyWearOf } from './vehicle/bodyAge.ts';
import { applyIdle, applyTopRpm, applyVariation, pickIdle } from './vehicle/quadVariation.ts';
import { AudioHub } from './audio/engineAudio.ts';
import { RideWind } from './audio/rideAudio.ts';
import { cardOnLock, overlayPauses } from './core/pause.ts';
import { Later } from './core/later.ts';
import { DEFAULT_GRAPHICS_PARAMS, GRAPHICS_PARAM_RANGES, pixelRatioFor, nextFrameAt } from './core/graphics.ts';
import { FrameWatch } from './core/frameWatch.ts';
import { FrameBreakdown } from './core/frameBreakdown.ts';
import { FeatureGuard } from './core/featureGuard.ts';
import { seedLine, seedLink } from './core/gameSeeds.ts';
import { RadialPad } from './hud/radialPad.ts';
import { DEFAULT_SOUND_PARAMS } from './audio/audioParams.ts';
import { makeGirlGround } from './npc/companion.ts';
import { buildGirls, settleGirls, girlsWays, hangGirlsKit, dressGirls } from './npc/girlsHost.ts';
import * as rows from './npc/rowActs.ts';
import * as romance from './npc/romanceActs.ts';
import * as dares from './npc/dareActs.ts';
import * as warmActs from './npc/warmActs.ts';
import * as talkActs from './npc/talkActs.ts';
import * as prankActs from './npc/prankActs.ts';
import * as helmetActs from './npc/helmetActs.ts';
import { Pair } from './npc/pair.ts';
import { AskAlong } from './npc/askAlong.ts';
import { hangBarnBoards } from './world/weatherStation.ts';
import { FAULT_KINDS } from './vehicle/faults.ts';
import { Briefing, planBriefing, worstTrouble, yesterdayOf, DEFAULT_BRIEFING_PARAMS } from './npc/briefing.ts';
import { addCars, arriveInCar, describeArrival } from './farm/arrivalHost.ts';
import { CAB_KINDS, setUpCarsDay, type CarsHost } from './npc/carsHost.ts';
import { setUpJumps, setUpContests, tuneContests, addRecordsReading, addConeTidy } from './npc/contestsHost.ts';
import { PadHost } from './input/padHost.ts';
import { TyreSet, dealTyres } from './vehicle/tyres.ts';
import { pushDirection, localAlong } from './vehicle/controls.ts';
import { BrakeState } from './vehicle/brakeState.ts';
import { FrozenCable } from './vehicle/frozenCable.ts';
import { QuirkSet, featuresOf, pickQuirks } from './vehicle/quirks.ts';
import { viewpointSpot, type RestSpot } from './npc/sitSpots.ts';
import { DEFAULT_MIRROR_PARAMS, MIRROR_PARAM_RANGES, MirrorView } from './vehicle/mirrorView.ts';
import { DEFAULT_LOOSE_PARAMS } from './vehicle/looseThings.ts';
import { TOR_END, TOR_GATE } from './vehicle/torBody.ts';
import { RackHost } from './items/rackHost.ts';
import { StartCardHost } from './start/startCardHost.ts';
import { DEFAULT_CRANK_ATTEMPT_PARAMS } from './npc/crankAttempt.ts';
import { DEFAULT_PUSH_PARAMS } from './npc/pushStart.ts';
import { addCabCargo, addUtvCargo, cabCargoSave, restoreCabCargo, type CargoEntry } from './vehicle/bedCargo.ts';
import { buildFieldTrailers, buildRides } from './npc/ridingKit.ts';
import { addUnitPrompt } from './interaction/unitPrompt.ts';
import { boardCab, cabContext, handleCabEvent, handleTidyLoad, handleTrailerGuide, tidyLoadContext, trailerGuideContext } from './npc/ridingJobs.ts';
import {
  benchMountOf, canSitOnBack, findDismountSpot, getOffBack, hintHandbrake, mount, pressSpace, sitOnBack, throwOff, tryDismount,
} from './player/getOnOff.ts';
import {
  drawbarAction, handleLoadEvents, hitchBlock, loadBlock, looseOf, setUpDrawbars, toggleHitch, trailerOf, updateLooseBed, updateTrailerLoad,
  weighBaleTrailer, type BaleTrailer, type Hitchable, type LooseHold,
} from './vehicle/trailerLoads.ts';
import { Warming } from './npc/warming.ts';
import { CabShelter } from './npc/cabShelter.ts';
import { Sulking } from './npc/sulking.ts';
import { ReadyWaiting } from './npc/readyWaiting.ts';
import { WarmSit } from './npc/warmSit.ts';
import { Practising } from './npc/practising.ts';
import { DontFixIt } from './npc/dontFixIt.ts';
import { ComparingNotes } from './npc/comparingNotes.ts';
import { bonusFor } from './vehicle/strength.ts';
import { DEFAULT_NUMB_PARAMS } from './npc/numbness.ts';
import { DEFAULT_KEEPALIVE_PARAMS } from './npc/keepAlive.ts';
import { HeadStart } from './npc/headStart.ts';
import { Gossip } from './npc/gossip.ts';
import { LAYOUT } from './world/layout.ts';
import { dealtLayout } from './world/quarry.ts';
import { dealRuts } from './world/trackRuts.ts';
import { dealNeighbourVehicles } from './world/neighbourFarm.ts';
import { namedLayout } from './world/fieldNames.ts';
import { Nicking } from './npc/nicking.ts';
import { DEFAULT_LINEUP_PARAMS, parkRoute } from './npc/lineUp.ts';
import { TrailerGuide } from './npc/trailerGuide.ts';
import { WorkLight, type LightEvent } from './npc/workLight.ts';
import { GeneratorStart } from './npc/generatorStart.ts';
import { TidyLoad } from './npc/tidyLoad.ts';
import { TidyUp } from './npc/tidyUp.ts';
import { LostThings, type FetchEvent } from './items/lostThings.ts';
import { BenchJob, finishJob } from './workshop/benchJobs.ts';
import { Dares, DARE_PARAM_RANGES, steepestBank } from './npc/dares.ts';
import { FINDER_JOBS, pickJob, workSpot, type GirlBenchEvent } from './npc/girlBench.ts';
import { callSpot } from './npc/phoneCalls.ts';
import { Tea, type TeaEvent } from './npc/tea.ts';
import { Flask, type FlaskEvent } from './npc/flask.ts';
import { Lunch, whereToEat, type LunchEvent } from './npc/lunch.ts';
import { lunchBag } from './start/propsAhead.ts';
import { BiscuitTinView } from './world/biscuitTinView.ts';
import { carryWeight } from './npc/carrying.ts';
import { GogglesOverlay } from './hud/gogglesOverlay.ts';
import { DieselMistake, type DieselGo } from './npc/dieselMistake.ts';
import { Mugs } from './items/mug.ts';
import { Achievements, DEFAULT_ACHIEVEMENT_PARAMS, type Achievement } from './achievements/achievements.ts';
import { paginate } from './achievements/pages.ts';
import { Discoveries, prankDiscovery } from './achievements/discoveries.ts';
import { nearestSpot } from './npc/places.ts';
import { BANTER } from './npc/banterLines.ts';

import { setUpFuel } from './items/fuelHost.ts';
import { CarriedBottle, BOTTLE_NAMES } from './items/bottle.ts';
import { BatteryItem } from './items/battery.ts';
import { BOOSTER_ID } from './items/boosterPack.ts';
import { DEFAULT_WALK_PARAMS, WALK_PARAM_RANGES } from './npc/walkRound.ts';
import { DEFAULT_MOTO_PARAMS, MOTO_PARAM_RANGES } from './npc/motoGo.ts';
import { DEFAULT_THROWN_PARAMS, THROWN_PARAM_RANGES } from './npc/companionThrown.ts';
import { FaultKnowledge, DEFAULT_WONT_PARAMS, WONT_PARAM_RANGES } from './npc/wontRide.ts';
import { Sump, startLevel } from './vehicle/sump.ts';
import { setUpAnimals, setUpFence } from './world/animalsHost.ts';
import { setUpFarmAnimals } from './items/feedingHost.ts';
import { setUpRadios } from './vehicle/radiosHost.ts';
import { loadSounds } from './audio/loadSounds.ts';
import { logStart } from './debug/startLog.ts';
import { debugJackknife as jackknifeTrailer } from './debug/loadDebug.ts';
import { setUpTowKit } from './items/towKitHost.ts';
import { setUpToolbox, setUpBench, setUpBenchKit, addBenchPrompts } from './workshop/benchHost.ts';
import { DEFAULT_TOW_STEER_PARAMS } from './npc/towSteer.ts';
import { DEFAULT_STRANDED_PARAMS } from './npc/stranded.ts';
import { nearestNamedSpot } from './npc/spotNames.ts';
import { SplitAudio } from './audio/splitAudio.ts';
import { setUpDate, setUpTimeOfDay, dealWeather, setUpSky, setUpWeatherHost } from './world/dayHost.ts';
import { sunWarmth, updateLeafFall } from './world/dayReads.ts';
import { setUpGlass } from './effects/glassHost.ts';
import { makeScreenRain, makeCabMist, debugScreenRain, debugCabMist } from './vehicle/glass.ts';
import { updateStorm } from './npc/storm.ts';
import { girlSees, sightsFor } from './npc/girlSight.ts';
import { grassCoverAt } from './items/grassCover.ts';
import { applyDebugCamera, resizeView, updateSmokeScale } from './core/view.ts';
import { isWinter } from './world/seasons.ts';
import { FootstepWalkers } from './audio/footstepWalkers.ts';
import { girlMinds } from './farm/mot.ts';
import { Conkers } from './npc/conkers.ts';
import { ConkerAudio } from './audio/conkerAudio.ts';

import { isOpenVehicle } from './effects/lensMud.ts';
import { DEFAULT_SOAK_PARAMS } from './npc/soaking.ts';
import { DEFAULT_MUDDY_PARAMS } from './npc/muddiness.ts';
import { DEFAULT_COMPLEXION_PARAMS } from './npc/complexion.ts';
import { setDashClockToDay, pickReading } from './vehicle/dashState.ts';
import { pickClassicFind, BarnFind } from './vehicle/barnFind.ts';
import { weatherModel, buildTarp } from './vehicle/rustyLook.ts';
import { planDamage, applyDamage } from './vehicle/rustyDamage.ts';
import { canPull, fitIndex } from './vehicle/engineSwap.ts';
import { VehicleDeal, rangeOf, type DealSpawn, type DealSpec } from './farm/vehicleDeal.ts';
import { FarmKeeper } from './farm/farmKeeper.ts';
import { FarmMarket, type SaleItem } from './farm/farmMarket.ts';
import { setUpFarmJobs, setUpPayAndNotices } from './farm/jobsHost.ts';
import { Interaction } from './interaction/interaction.ts';
import { cueFor } from './interaction/feedback.ts';
import { normalisePrompt } from './interaction/prompt.ts';
import { Wheel } from './interaction/wheel.ts';
import * as wheel from './interaction/girlWheel.ts';
import * as asking from './npc/askingHer.ts';
import * as calling from './npc/callingBack.ts';
import { Hud } from './hud/hud.ts';
import { DebugGui } from './debug/debugGui.ts';
import { GameConsole } from './console/gameConsole.ts';
import { tuneTheFarm } from './debug/farmTuning.ts';
import type {
  GameFields, Companion, Quad, ActGirl, ActQuad, ActUnit, RideUnit, StrandedEvent, AskGo, PhoneEvent,
  ConkerEvent, PrankEvent, Toolbox, JerryCan, JumpLeads, OilBottle, CoolantBottle, AntiGelBottle, PlugAdditive,
  Pack, WoodPiece, CompanionVoice, MowUnit, GirlQuad, Girl,
} from './gameFields.ts';
import { mapMarkers } from './hud/mapMarkers.ts';
import type { MapMarker } from './hud/mapView.ts';
import { UtvMount } from './vehicle/utvMount.ts';
import { TractorMount } from './vehicle/tractorMount.ts';
import { needs } from './core/needs.ts';
import { pageElement } from './core/pageElement.ts';
import { UtvRide } from './npc/utvRide.ts';
import { streamOf } from './npc/menuGame.ts';

/** Stands in a bench slot's `girl` while you are in that seat, so the girls' seat picking leaves it alone. */


const FIXED_DT = 1 / 60;
const SETTLE_SECONDS = 2; // physics run while loading so the vehicles are on their wheels before you can hear them (settleVehicles)
const MAX_FRAME_DT = 0.1;



/** A thing that can be lost about the farm, where it goes home to and how it is carried (Game.lostItems). */
interface LostEntry {
  item: JumpLeads | OilBottle | CoolantBottle | AntiGelBottle;
  home: { x: number, z: number, yaw: number, y: number };
  carry: string;
}
/** A can, the toolbox or a lost thing as a girl carries it (carryThing): its model, set down where she puts it, and a can's fill for its weight. */
interface CarriedThing { model: THREE.Object3D, carried?: unknown, putDown(at: { x: number, z: number }, yaw: number): void, litres?: number, params?: object }

// Every field the game is given, by itself, a host or a feature, typed in one place (gameFields.ts), so a module handed the game is checked on what it reads.
export interface Game extends GameFields {}

export class Game {
  constructor(RAPIER: typeof RapierModule, canvas: HTMLCanvasElement) {
    this.RAPIER = RAPIER;
    this.canvas = canvas;

    // How often and at what resolution a frame is drawn, and how far the ground cover reaches (core/graphics.ts).
    this.graphics = { ...DEFAULT_GRAPHICS_PARAMS };
    registerTuning(TUNE.world, 'Graphics', this.graphics, GRAPHICS_PARAM_RANGES, { onChange: () => resizeView(this) });
    this.frameWatch = new FrameWatch(this); // sets this.frameStats (`perf`), this.stutters (each long frame's cause) and this.playLog (a note a minute, #1786)
    this.features = new FeatureList(FEATURES, FRAME_POINTS); // the features the frame loops over, set up in load (src/features.ts, #1885)
    this.guard = new FeatureGuard(undefined, undefined, undefined, () => seedLine(this)); // one feature's error is logged and counted, and the rest of the frame runs (core/featureGuard.ts)
    this.later = new Later(); // what happens a moment later, on the game's clock: it waits through a pause and is dropped at the day's end (#256)
    this.frameBreakdown = new FrameBreakdown(); // where the time goes, for the Tune tab's "Frame time" and `perf` (core/frameBreakdown.ts)
    this.frameBreakdown.onLap = (stage) => this.guard.stageEnded(stage); // which stage each guarded feature ran in, for naming a long frame's cause (#1783)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(pixelRatioFor(window.devicePixelRatio, this.graphics));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 6000); // far enough for the far landscape's rim (world/farLand.js); depth precision is set by the near plane
    this.scene.add(this.camera);

    this.physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.physics.timestep = FIXED_DT;

    this.input = new Input(canvas);
    this.frameState = { dt: 0, ridden: null, input: this.input, auto: false, baked: false }; // handed to the features on the list, filled in again each frame
    this.radialPad = new RadialPad();
    this.padHost = new PadHost(this); // what the pad's buttons mean, read at the top of each frame (input/padHost.ts)
    this.hud = new Hud(pageElement('hud'));
    this.interaction = new Interaction();
    this.menu = new Wheel(pageElement('hud')); // the companion wheel
    this.timer = new THREE.Timer();
    this.accumulator = 0;
    this.girlsAuto = true; // console: girls.autonomy
    this.talkingTo = null; // the girl whose wheel is open: only she answers (interaction/girlWheel.ts openWheel)
    this.attentionWorld = null; // who and what is about, for what the girls look at, made each frame (npc/callingBack.ts watchNotices)
    this.farmKeeper = new FarmKeeper(this, () => Date.now()); // the save: when it is written, what it keeps, and the day put back (farm/farmKeeper.ts)
    this.farmMarket = new FarmMarket(this, () => streamOf(this, 'panelAds')()); // buying and selling; its chance is only the debug panel's ads (farm/farmMarket.ts)

    window.addEventListener('resize', () => resizeView(this)); // core/view.ts
  }

  async load(report: (text: string) => unknown): Promise<void> {
    // The farm's date and season have to be known before the world is built: autumn turns the trees and the wood's floor, and winter dulls them.
    const farmPeek = openFarm({ search: location.search, storage: browserStorage() });
    this.seed = startSeed(); // a new farm's seed (the farm's own, once it has one, deals its date and its gravel pit)
    setUpDate(this, farmPeek, location.search); // world/dayHost.ts
    const layout = dealRuts(dealNeighbourVehicles(namedLayout(dealtLayout(LAYOUT, farmPeek.farmSeed ?? this.seed), farmPeek.farmSeed ?? this.seed, farmPeek.save?.fieldNames), farmPeek.farmSeed ?? this.seed), farmPeek.farmSeed ?? this.seed); // the farm's field names: kept, or dealt from its seed (world/fieldNames.js); the neighbour's quad and trailer dealt their wear from it too (#925), and its tracks their ruts (world/trackRuts.ts, #833)
    // The ground's 1 m grid, worked out in workers while the models load (world/groundSampler.js, #1107): null if they can't, and the World does it.
    const groundHeights = sampleGroundInWorkers(layout);
    report('Loading models…');
    this.models = await loadModels((done, total) => report(`Loading models… ${done}/${total}`));
    report('Building world…');
    await new Promise((r) => setTimeout(r, 0));
    const lap = laps(); // each part's time, for `perf.mjs --steps` and the console's `perf` (core/loadSteps.ts, #1107)
    const heightsWorkedOut = await groundHeights;
    lap('game · waiting for the ground');
    const { scene, physics, RAPIER, renderer, models, graphics, camera, input } = this;
    this.world = new World({ layout, groundHeights: heightsWorkedOut, autumn: this.autumn, winter: isWinter(this.season), scene, physics, RAPIER, renderer, models, graphics });
    lap('game · world');
    this.player = new Player<Quad>({ physics, RAPIER, camera, input, world: this.world, params: { ...DEFAULT_PLAYER_PARAMS } });

    this.audioHub = new AudioHub(chances(this.seed, 'sound'), { ...DEFAULT_SOUND_PARAMS }, { describe: () => `seed ${this.seed}, farm seed ${this.farmSeed}`, tell: (text) => this.hud.toast(text, 6) }); // the sound failing mid-game (#2015)
    this.input.on('firstinteraction', () => this.audioHub.unlock());
    this.rideWind = new RideWind(this.audioHub, stream(this.seed, 'rideWind'));

    // Where things start varies a little each game; ?seed=N repeats a layout.
    // The farm that remembers (farm/farmSave.ts): each load is the next day on the same farm, unless ?seed= is in the URL. What the farm
    // is (which vehicles, their plates, quirks and luck, the girls' quads) is dealt from the farm's seed, which is the first day's; what
    // varies each day (where things are parked, the weather) from today's. On a new farm the two are the same, so a seed deals as before.
    this.farmParams = { ...DEFAULT_FARM_PARAMS };
    this.bodyAgeParams = { ...DEFAULT_BODY_AGE_PARAMS }; // how fast a body wears with riding, rain, sun and nights out (vehicle/bodyAge.ts)
    registerTuning(TUNE.driving, 'Body wear', this.bodyAgeParams, BODY_AGE_PARAM_RANGES);
    registerTuning(TUNE.world, 'Farm that remembers', this.farmParams, FARM_PARAM_RANGES);
    this.showParams = { ...DEFAULT_SHOW_PARAMS };
    registerTuning(TUNE.world, 'Show day', this.showParams, SHOW_PARAM_RANGES);
    this.briefingParams = { ...DEFAULT_BRIEFING_PARAMS };
    this.briefing = new Briefing(this.briefingParams);
    this.showKeeper = new ShowKeeper(this.showParams); // the rosettes the farm has won (farm/showDay.ts)
    // The farm, its purse and shed, which vehicles are here, where each starts, its idle, roughness, revs, meters and past (farm/vehicleDeal.ts).
    const deal = new VehicleDeal(this);
    const { spawns, home, bigSpawn, seconds } = deal.fleet(stream(this.seed, 'layout'));
    console.info(`This game: ${seedLine(this)}. ${seedLink(location.href, this)} starts it again`);
    setUpTimeOfDay(this, location.search); // the time of day and the vehicles' lamps (world/dayHost.ts)
    setDashClockToDay(this);
    deal.parts(); // the pods, tyres, brakes, water in the fuel, the frozen cables' and the diesels' tuning
    this.pushing = null; // the unit you're shoving along on foot (pushOnFoot)
    deal.quirks(); // the lights' tuning, then the quirks, the blown bulb, the bodge, the sticky starter and the oil's tuning
    this.walkParams = { ...DEFAULT_WALK_PARAMS };
    registerTuning(TUNE.girlsMoving, 'Amy walk-round', this.walkParams, WALK_PARAM_RANGES);
    this.wontParams = { ...DEFAULT_WONT_PARAMS }; // Amy refusing a quad she knows is faulty (npc/wontRide.ts)
    registerTuning(TUNE.girlsMoving, 'Amy won\'t ride', this.wontParams, WONT_PARAM_RANGES);
    this.motoParams = { ...DEFAULT_MOTO_PARAMS }; // the girls on the mini moto: Amy won't, Jess has a go (npc/motoGo.ts)
    this.thrownParams = { ...DEFAULT_THROWN_PARAMS }; // and coming off it (npc/companionThrown.ts)
    registerTuning(TUNE.girlsDo, 'Mini moto nerve', this.motoParams, MOTO_PARAM_RANGES);
    registerTuning(TUNE.girlsDo, 'Thrown off the moto', this.thrownParams, THROWN_PARAM_RANGES);
    deal.sumps();
    lap('game · the quads');
    deal.bigVehicles(bigSpawn); // the tractor, the UTV, the Tor and the Crag, if each is here this game; the cars come next
    addCars(this); // how you arrive this morning, the girls' cars (one left at home if she came with you) and yours (farm/arrivalHost.ts)
    deal.secondBigs(seconds, bigSpawn); // a second big one of a model, and a bought car (nobody's), each its own entry after the farm's own (#1343)
    deal.barnFind(); // perhaps an old quad under a tarp at the back of the barn
    this.ploverUnit = this.addPlover(); // and always the old bike, under its own tarp (vehicle/ploverModel.ts)
    this.discoveries = new Discoveries(); // the notebook's "Things I've learnt", written down the first time each shows itself
    this.achievements = new Achievements({ params: { ...DEFAULT_ACHIEVEMENT_PARAMS } }); // the bucket list; its fleet is set once every vehicle is added
    deal.wear(); // the pods the late ones may take, a dripping carb, the coolant, a worn gear, what was bought, then what the farm remembers
    logStart(this);
    this.updateSmokeScale();
    dealWeather(this, location.search); // the weather, the temperature, the forecast and the wind (world/dayHost.ts)
    deal.frost(); // the seats' frost, the diesels' wax and the frozen cables, now the weather is known
    setUpSky(this); // the rain, the thunder, the snow and the snow coat (world/dayHost.ts)
    lap('game · the other vehicles and the day');
    setUpWeatherHost(this); // the weather's host and the leaves coming down (world/dayHost.ts)
    // Jess's conkers (npc/conkers.ts): only on an autumn day.
    this.conkers = new Conkers(this.autumnParams, stream(this.farmSeed, 'conkers'));
    this.conkerAudio = new ConkerAudio(this.audioHub, stream(this.seed, 'conkerSound'));
    this.splitAudio = new SplitAudio(this.audioHub, stream(this.seed, 'splitSound'));
    this.conkerMesh = null; // the conker in the air, made when the first one is thrown
    console.info(`Date: ${this.date.dom} ${this.date.monthName}, ${this.season}. Time: ${this.daylight.text()}, falling ${this.daylight.drop.toFixed(1)} °C into the night. Weather: ${this.weather.name}, ${this.weather.temperature} °C (${this.weather.band}), chill ${this.weather.chill.toFixed(2)}, frost ${this.weather.frost.toFixed(2)} (add ?temp=<degrees> to the URL to force it)`);
    // She starts beside a random quad in the yard; the player starts facing it.
    this.homeUnit = this.units[home];
    this.lastUnit = this.homeUnit;

    lap('game · weather and effects');
    // The companions (src/npc/characters.ts), each starting beside her own quad in the yard, and her favour, rows, skills and places (npc/girlsHost.ts).
    buildGirls(this, spawns, home, location.search, () => lap('game · the girls'));
    // The clock and weather station on the barn wall (world/weatherStation.ts).
    ({ station: this.station, wallClock: this.wallClock } = hangBarnBoards(this.scene, this.world.layout, this.world.props.barn.floorY));
    this.footsteps = FootstepWalkers.forGame(this); // your steps on foot and each girl's, on the ground under them (audio/footsteps.ts)
    settleGirls(this); // where she sits and dozes, and the favours, pranks, rev-offs and horns (npc/girlsHost.ts)
    // The bale trailer, how the girls get on and off things, the tractor's arch, the UTVs' beds and seats, the cabs' benches and the
    // tipping trailer (npc/ridingKit.ts).
    ({
      trailer: this.trailer, haySeat: this.haySeat, moveParams: this.moveParams, idlePoseParams: this.idlePoseParams, waitingParams: this.waitingParams,
      utvBedParams: this.utvBedParams, utvRideParams: this.utvRideParams, rearAccess: this.rearAccess, tipTrailer: this.tipTrailer,
      towParams: this.towParams, woodLoadParams: this.woodLoadParams,
    } = buildRides(this));
    this.mirrorParams = { ...DEFAULT_MIRROR_PARAMS };
    this.mirrorViews = new Map(); // unit -> its MirrorView, made the first time you drive it
    this.card = new StartCardHost(this); // the start card before "Ready": what it finishes behind it, and when it takes the click (#1429)
    registerTuning(TUNE.driving, 'Mirrors', this.mirrorParams, MIRROR_PARAM_RANGES);
    ({ sprayer: this.sprayer, harrows: this.harrows } = buildFieldTrailers(this)); // and E at the tipping trailer (npc/ridingKit.ts)
    setUpCarsDay(this); // the girls' goes on the big vehicles and in their cars, going home, the L plates and Amy's test (npc/carsHost.ts)
    this.crankParams = { ...DEFAULT_CRANK_ATTEMPT_PARAMS };
    this.pushParams = { ...DEFAULT_PUSH_PARAMS };
    this.towSteerParams = { ...DEFAULT_TOW_STEER_PARAMS }; // a girl steering a dead quad on the tow rope (npc/towSteer.ts)
    this.strandedParams = { ...DEFAULT_STRANDED_PARAMS }; // a girl stuck out in the field, calling you (npc/stranded.ts)
    this.keepParams = { ...DEFAULT_KEEPALIVE_PARAMS }; // keeping a sick one alive from the back (npc/keepAlive.ts), shared by both girls
    for (const c of this.companions) Object.assign(c, { tractorGo: this.tractorDrive, utvGo: this.utvDrive, cabGo: this.cabDrive, carGo: this.carGo, crankParams: this.crankParams, pushParams: this.pushParams, towSteerParams: this.towSteerParams, strandedParams: this.strandedParams, strandedHost: (c: Companion, e: StrandedEvent) => this.onStranded(c, e), keepParams: this.keepParams, numbShared: this.numbParams, tractorStartParams: this.tractorStartParams, noviceParams: this.noviceParams });
    this.tractorSeen = {}; // girl id -> what we've already noticed about her go, for her lines
    this.hayLater = []; // lines to say in a moment: { left, girl, key }
    this.itemHome = {}; // where a hidden item was taken from, by name

    girlsWays(this); // the quads' names and whose is whose, lessons, coaching, outings, sights and showing off (npc/girlsHost.ts)
    setUpJumps(this); // Amy watching Jess's doughnuts, and the girls taking turns at the ramp (npc/contestsHost.ts)
    this.lineUpParams = { ...DEFAULT_LINEUP_PARAMS }; // the row in front of the barn (npc/lineUp.ts)
    for (const c of this.companions) c.lineUpParams = this.lineUpParams;
    for (const c of this.companions) {
      c.walkParams = this.walkParams;
      c.knows = new FaultKnowledge(c.chance('wontRide'), this.wontParams);
      c.motMinds = (specId: string) => girlMinds(c.character.id, !!specId && !!this.villageHost?.mot?.failed(specId)); // a Tor or Crag that failed its MOT (farm/mot.ts)
      // The mini moto's nerve and coming off it, and the ground in her walk: rough, puddles, wind, a slip (npc/girlGround.ts, #190).
      Object.assign(c, { motoParams: this.motoParams, thrownParams: this.thrownParams, ground: (this.girlGround ??= makeGirlGround(this)) });
    }
    this.tea = new Tea(undefined, stream(this.seed, 'tea')); // tea left on the rear rack (npc/tea.ts)
    this.dieselMistake = new DieselMistake(undefined, stream(this.seed, 'dieselMistake')); // Jess pours red diesel into a quad (npc/dieselMistake.ts)
    this.dieselJob = null; // her pouring: { spec, left }
    this.mugs = new Mugs(this.scene, (x, z) => this.world.heightAt(x, z), stream(this.seed, 'mugSpills'), this.tea.p.stainFor);
    this.teaMugs = {}; // girl id -> the mug on a rack
    this.loose = { p: { ...DEFAULT_LOOSE_PARAMS }, random: stream(this.seed, 'looseThings') }; // how a shaking vehicle walks its loose things about (vehicle/looseThings.ts)
    this.flask = new Flask(undefined, stream(this.seed, 'flask')); // tea from a flask on the rock at the top of the hill (npc/flask.ts)
    this.flaskSet = null; // the flask and two mugs out on the ground by the rock: a Group
    this.setupFlask();
    this.lunch = new Lunch(); // lunch from the car and a biscuit from the tin (npc/lunch.ts)
    this.lunchWhere = {}; // girl id -> { bag, spot, where }: what she is eating and where
    this.biscuitTin = new BiscuitTinView({ scene: this.scene, world: this.world });
    hangGirlsKit(this, stream(this.seed, 'girlsKit')); // jumpers and coats on the barn rail and the helmets on their hooks, in this farm's colours (npc/girlsHost.ts)
    this.gogglesOverlay = new GogglesOverlay();
    this.asking = null; // you asking for a race, drag run or climb, until they set off or run out of time (askGirls, npc/asking.ts)
    this.lastAsk = null; // why the last ask came to nothing, in words, for the panel
    setUpContests(this); // racing, follow the leader, the timed runs, the records and the chalkboard's challenges (npc/contestsHost.ts)
    this.warming = new Warming(undefined, stream(this.seed, 'warming')); // hands over an idling engine on a cold day (npc/warming.ts)
    this.readyWaiting = new ReadyWaiting(undefined, stream(this.seed, 'readyWaiting')); // sat on a running quad, revving and tooting, while you are a minute (npc/readyWaiting.ts)
    this.warmSit = new WarmSit(undefined, stream(this.seed, 'warmSit')); // sat on your quad while it warms, for the shake (npc/warmSit.ts)
    this.practising = new Practising(undefined, stream(this.seed, 'practising')); // Jess on a parked manual, finding the bite point on her own (npc/practising.ts)
    this.practiseQuads = new Map(); // girl id -> the quad she is practising on
    this.numbParams = { ...DEFAULT_NUMB_PARAMS }; // legs gone tingly and a numb bum from a long sit on a shaking seat (npc/numbness.ts)
    this.comparing = new ComparingNotes(undefined, stream(this.seed, 'comparingNotes')); // the girls ranking the quads by their buzz (npc/comparingNotes.ts)
    this.askAlong = new AskAlong(undefined, stream(this.seed, 'askAlong')); // asking you along to what she's chosen, and what a no does (npc/askAlong.ts)
    this.askGo = {}; // girl id -> { together, alone }: how to carry out what she asked about
    this.pair = new Pair(); // the two as a pair: going over to each other, tagging along, letting you in (npc/pair.ts)
    this.tidyUp = new TidyUp(); // Amy shutting a gate you left open, putting a can back, hanging up a helmet, putting a tool back (npc/tidyUp.ts)
    this.helmetCarried = null; // { owner, by }: a helmet a girl has picked up off the ground to hang on the hooks
    this.tidyLoad = new TidyLoad(); // a girl loading or unloading a Tor's or Crag's back (npc/tidyLoad.ts)
    this.generatorStart = new GeneratorStart(); // a girl pulling the generator's cord (npc/generatorStart.ts)
    this.lost = new LostThings(undefined, stream(this.seed, 'lostThings')); // jump leads and bottles left lying in the field, and a girl bringing them back (items/lostThings.ts)
    this.workLight = new WorkLight(undefined, stream(this.seed, 'workLight')); // bringing a vehicle round to light what you're at, after dark (npc/workLight.ts)
    this.trailerGuide = new TrailerGuide(); // Amy walking round behind the trailer and calling the lock when you reverse it (npc/trailerGuide.ts)
    this.dontFix = new DontFixIt(); // a girl minding when her favourite is fixed up (npc/dontFixIt.ts)
    this.warmSitQuads = new Map(); // girl id -> the quad she is sitting on
    this.readyQuads = new Map(); // girl id -> the quad she is getting ready or waiting on
    this.sulking = new Sulking(undefined, stream(this.seed, 'sulking')); // a girl sitting alone in a Tor or Crag after a row (npc/sulking.ts)
    this.cabShelter = new CabShelter(undefined, stream(this.seed, 'cabShelter')); // into a Tor, Crag or the UTV out of the rain or cold (npc/cabShelter.ts)
    this.nicking = new Nicking(undefined, stream(this.seed, 'nicking')); // Jess taking a quad you left running (npc/nicking.ts)
    this.headStart = new HeadStart(undefined, stream(this.seed, 'headStart')); // starting your usual quad for you (npc/headStart.ts)
    this.gossip = new Gossip(BANTER.filter((e) => e.when === 'gossip'), undefined, stream(this.seed, 'gossip')); // talking about you (npc/gossip.ts)
    dressGirls(this, location.search, lap); // whose quad is whose, and what each has on today, dealt from the farm's seed (npc/girlsHost.ts), timed apart

    // Each quad is dealt its own luck with faults this game, from the seed (vehicle/faults.ts).
    this.girlUnits.forEach((u) => u.quad.faults.roll(stream(this.farmSeed, 'faults', u.id)));

    for (const unit of this.units) this.addUnitPrompt(unit); // riding, hooking on, filling, washing: E on the vehicle

    const L = this.world.layout;
    setUpFuel(this, stream(this.seed, 'cans')); // the petrol tank, the red diesel bowser and the three cans, whose spots are dealt (items/fuelHost.ts)

    setUpAnimals(this); // the flocks, the rabbits and pheasants, the cat and the dog (world/animalsHost.ts)
    setUpFarmAnimals(this);
    setUpFence(this);
    setUpRadios(this);
    lap('game · prompts, fuel and the animals');

    this.bell = calling.setUpBell(this, L.bell); // ring it and the girls come back to the barn (npc/callingBack.ts)

    setUpToolbox(this); // the toolbox up on the workbench, and the workshop (workshop/benchHost.ts)
    this.dares = new Dares(steepestBank(this.world.layout.hill), undefined, stream(this.seed, 'dares')); // Jess's dares (npc/dares.ts)
    registerTuning(TUNE.girlsDo, 'Dares', this.dares.p, DARE_PARAM_RANGES);
    // The features on the list (src/features.ts, #1885), each set up in turn with its tuning: here, where all they read is built and before
    // anything that reads them while loading (the parts rack reads the lane's parcel spot).
    this.features.setUp(this, registerTuning);
    setUpBench(this); // the bench, the logbook, the parts rack, a girl at the bench and the phones (workshop/benchHost.ts)
    setUpTowKit(this); // the hose, the winch, the chains and the tow rope, and where each is kept (items/towKitHost.ts)
    setUpDrawbars(this);
    setUpBenchKit(this); // the jump leads, the tools, the power and the map, and E at the hose, the leads and the toolbox
    this.rackLoads = new RackHost(this); // the cans and toolbox on the rear racks (items/rackHost.ts)
    this.rackLoads.setUpRackLoads();
    restoreCabCargo(this);
    addBenchPrompts(this); // E at the workbench, at her asking for a hand there, and at the logbook

    setUpFarmJobs(this); // the muck, the tractor's tools, the bonfire, the field work, the board and its jobs, and the lawns (farm/jobsHost.ts)
    setUpPayAndNotices(this); // the pay, the ads, the money tin, the catalogue, the rosettes, the calendar and the cork board, and E at each
    addRecordsReading(this); // the records on the chalkboard, read up close (npc/contestsHost.ts)

    for (const what of ['you', 'goggles']) {
      this.interaction.add({
        target: this.helmetHooks.proxies[what],
        isAvailable: () => !this.handsFull && !this.player.isRiding,
        prompt: () => this.hookPrompt(what),
        feedback: 'latch',
        interact: () => this.toggleYourGear(what),
      });
    }

    this.interaction.add({
      target: this.photos.view.proxy,
      isAvailable: () => !this.handsFull && !this.player.isRiding,
      prompt: () => this.photos.view.prompt(),
      feedback: 'paper',
      interact: () => this.photos.openBoard(),
    });

    addConeTidy(this); // the cone course: stand the knocked cones up (npc/contestsHost.ts)

    // Start facing the quad she's standing by, wherever it ended up.
    const q = this.homeUnit.quad.position;
    const p = this.player.position;
    this.player.yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z));

    this.muddyParams = { ...DEFAULT_MUDDY_PARAMS };
    this.complexionParams = { ...DEFAULT_COMPLEXION_PARAMS };
    this.soakParams = { ...DEFAULT_SOAK_PARAMS };
    for (const c of this.companions) c.soakParams = this.soakParams; // the same tuning shakes them on the move (companionShiver.js, #608)
    setUpGlass(this); // mud on the lens, rain on the windscreens and mist in the cabs (effects/glassHost.ts)
    this.achievements.fleet = [...new Set(this.units.map((u) => u.model)), ...(this.rustyUnit ? ['rusty'] : [])];
    this.achievements.onUnlock((a) => this.achievementUnlocked(a));
    this.discoveries.onLearn(() => this.discoveryLearnt());
    asking.setUpWaving(this); // you wave at the girls (npc/askingHer.ts)
    tuneContests(this); // racing, the drag race, follow the leader and the doughnuts, in the Tune tab's order (npc/contestsHost.ts)
    tuneTheFarm(this); // the rest of the Tune tab, once all it tunes is built (debug/farmTuning.ts)
    lap('game · items, jobs and the village');
    this.debugGui = new DebugGui(this);
    this.console = new GameConsole(this);

    applyDebugCamera(this, location.search); // core/view.ts
    if (import.meta.env.DEV || location.search.includes('smoke')) window.game = this; // ?smoke lets tools/smoke.mjs drive the built game
    lap('game · panel and console');
    report('Settling…');
    this.farmKeeper.restoreDay();
    await new Promise((r) => setTimeout(r, 0));
    this.settleVehicles();
    arriveInCar(this);
    lap('game · settling');
    await loadSounds(this, report);
    lap('game · sounds');
  }

  /** This morning in a line, for the Girls tab and the console (farm/arrivalHost.ts). */
  describeArrival(): string { return describeArrival(this); }

  /**
   * Every vehicle spawns a little above the ground. Left to drop once the game starts, they all land at once, thud and knock on
   * their springs together and make a deafening crash. So the physics runs for a couple of seconds here, behind the loading screen,
   * until they're sitting on their wheels, and the thuds that queued meanwhile are thrown away.
   */
  settleVehicles(seconds = SETTLE_SECONDS): void {
    for (let t = 0; t < seconds; t += FIXED_DT) this.fixedUpdate(FIXED_DT);
    for (const unit of this.units) unit.ride?.events.take();
  }

  /** The start or pause card is up (not the small hint the tuning panel and console leave, nor the toolbox): the farm stands still. */
  isPaused(): boolean {
    const o = (this.overlayEl ??= document.getElementById('overlay'));
    return !!o && overlayPauses(o.classList, o.style.display);
  }

  /** Stops or restarts everything that runs on its own: the sound and the browser's speech (the simulation is skipped in `frame`). */
  setPaused(on: boolean): void {
    this.audioHub.setPaused(on); // every frame: a click can switch the sound back on while the card is still up
    if (this.paused === on) return;
    this.paused = on;
    this.redraw = true;
    if (typeof speechSynthesis !== 'undefined') {
      if (on) speechSynthesis.pause();
      else speechSynthesis.resume();
    }
  }

  // The console's switches (src/console) ---------------------------------------------------------------

  /** The debug panel's and the console's stream level: sets it at once, for the water, the hill and the engine's drowning to follow. */
  setStreamLevel(level: number): void {
    this.world.streamLevel.set(level);
    this.world.setStreamLevel();
  }

  setGirlsAuto(on: boolean): void { calling.setGirlsAuto(this, on); }

  /** Free-fly for the player (player/flight.ts). */
  setFlying(on: boolean): void {
    if (on && this.player.isRiding) return this.hud.toast('Get off first');
    this.player.flying = on;
    this.hud.toast(on ? 'Flying: [W][A][S][D], [Space] up, [C] down, Shift fast' : 'Walking', 1.6);
  }

  /** Builds every shader now, with the start screen up, rather than on the first frame that shows each (core/gameShaders.ts, #372, #1805). Resolves
   * when they are linked; `shadersReady` is the same promise, and `shaderPrep` says what it cost. */
  prepareShaders(): Promise<void> {
    this.shadersReady ??= prepareGameShaders(this);
    return this.shadersReady;
  }

  /** Behind the start screen, once the first frame has put the camera at your eyes: the ground that view wants, built and painted, so none of
   * it is built in play's first seconds (#1817). Only while the card is up: a click before it is done stops it, and the frame's own ground
   * update carries on in play, within its budget. Resolves when it is, the same promise every call; `groundPrimed` says what it took. */
  primeView(): Promise<{ ms: number; cutShort: boolean; built: number; painted: number; }> {
    this.viewPrimed ??= (async () => {
      while (!this.firstFrameDone) await new Promise((r) => setTimeout(r, 16));
      const { x, z } = this.camera.position;
      const t0 = performance.now();
      const stop = () => !this.isPaused();
      const r = await this.world.terrain.primeView(x, z, () => new Promise((ok) => setTimeout(ok, 0)), stop);
      return (this.groundPrimed = { ...r, ms: performance.now() - t0, cutShort: stop() });
    })();
    return this.viewPrimed;
  }

  start(): void {
    setTimeout(() => this.dressFinds(), 300); // the barn finds' damage, now the load is done
    const overlay = pageElement('overlay');
    overlay.addEventListener('click', () => {
      if (!this.card.playable) return; // the card is still finishing (start/startCardHost.ts): "Ready" says when it takes the click
      this.audioHub.unlock();
      void this.input.requestPointerLock();
    });
    this.input.on('lockchange', (locked) => {
      cardOnLock(overlay.classList, !!locked);
      if (!locked) {
        this.input.padPlaying = false;
        this.closeMenu();
      }
    });
    // A pad is seen once a button is pressed on it; the card then says how to start.
    const padLine = document.getElementById('overlay-pad');
    const sayPad = (names: unknown) => {
      if (padLine) padLine.textContent = Array.isArray(names) && names.length ? 'Gamepad found: press Start to play.' : ''; // the pads' names (core/input.ts padNames)
    };
    sayPad(this.input.padNames());
    this.input.on('padchange', sayPad);
    // The farm saves when you leave it, as well as every so often (farmKeeper.update).
    addEventListener('pagehide', () => this.saveFarm());
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && this.saveFarm());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** The pad's Start, as a click on the card (input/padHost.ts); the frame report stands in a pause that does nothing. */
  startFromPad(): void { this.padHost.start(); }
  pauseFromPad(): void { this.padHost.pause(); }

  /** Where you are at the river and how the crossing stands, and what it sounds like where you listen (world.ts), for the panel and the console. */
  describeRiver(): string { return this.world.describeRiver(this.boardUnit ? this.boardUnit.quad.position : this.camera.position); }
  describeRiverSound(): string { return this.world.describeRiverSound(this.camera.position, this.daylight?.darkness ?? 0, this.weather.wind); }

  /** Hooking a trailer on and what rides on one (vehicle/trailerLoads.ts): J from the seat, E at a drawbar, the bale trailer's load. */
  toggleHitch(): void { toggleHitch(this); }
  hitchBlock(q: Quad): string | null { return hitchBlock(this, q); }
  drawbarAction(t: Hitchable, name: string): ReturnType<typeof drawbarAction> { return drawbarAction(this, t, name); }
  trailerOf(quad: unknown): this["trailer"] | this["tipTrailer"] | this["sprayer"] | this["harrows"] | null { return trailerOf(this, quad); }
  weighBaleTrailer(t: BaleTrailer): void { weighBaleTrailer(this, t); }
  updateTrailerLoad(dt: number, ridden: QuadUnit | null, input: Parameters<typeof updateTrailerLoad>[2]): void { this.loadCtx = updateTrailerLoad(this, ridden, input); }
  loadBlock(unit: QuadUnit): string | null { return loadBlock(this, unit); }
  handleLoadEvents(events: string[]|undefined): void { handleLoadEvents(this, events); }
  updateLooseBed(hold: LooseHold, quad: Quad, dt: number): void { updateLooseBed(this, hold, quad, dt); }

  /** A trailer that has just folded up against what is pulling it (reversed too far on the lock): the puller can't push any further. */
  noteFolded(t: { motion: object, tractor?: object | null, puller?: object | null, model: THREE.Object3D }, ridden: { quad?: object } | null | undefined): void {
    if (!('justJammed' in t.motion) || !t.motion.justJammed) return; // set on the step it jammed
    const puller = t.tractor ?? t.puller;
    if (puller === ridden?.quad) this.hud.toast('The trailer has folded against you: pull forward to straighten it', 3);
    this.notice('bang', t.model.position, { key: 'jackknife', strength: 0.5 });
  }

  /** The debug panel's jack-knife (debug/loadDebug.ts), kept here as vehicleDebug.ts unjams through the game. */
  debugJackknife(unit: Parameters<typeof jackknifeTrailer>[1], fold = true): string {
    return jackknifeTrailer(this, unit, fold);
  }

  /** Nobody's on the tractor or on their way to it, it's stopped, and nothing is hitched to it. */
  tractorFree(unit = this.bigs.unitOf('tractor')): boolean {
    const q = unit?.quad;
    if (!q) return false;
    const busy = (c: Companion) => (c.quad === q && (c.fsm.is('driving', 'mounting', 'dismounting', 'shuffling') || (c.fsm.is('walking') && c.fsm.data?.goal === 'drive'))) || (c.onHayRide && c.trailer === needs(this.bigs.of(unit), 'the tractor').mount);
    return !q.rider && q.speed < 0.5 && this.trailer.tractor !== q && !this.companions.some(busy);
  }

  // The girls' goes on the big vehicles and in their cars, the L plates, Amy's test and the drive home (npc/carsHost.ts), for the chooser,
  // the wheel, the panel and the console.
  goKindOf(quad: Quad): string | null { return this.carsHost.goKindOf(quad); }
  goFree(x: string): boolean { return this.carsHost.goFree(x); }
  driveFree(x: string): boolean { return this.carsHost.driveFree(x); }
  startGo(c: Companion, x: string): void { this.carsHost.startGo(c, x); }
  lPlatesContext(): object | null { return this.carsHost.lPlatesContext(); }
  handleLPlateEvent(ev: { type: string; }): void { this.carsHost.handleLPlateEvent(ev); }
  handleDrivingTestEvent(ev: Parameters<CarsHost['handleDrivingTestEvent']>[0]): void { this.carsHost.handleDrivingTestEvent(ev); }
  carGoContext(ridden: QuadUnit | null): ReturnType<Game['carsHost']['carGoContext']> { return this.carsHost.carGoContext(ridden); }
  handleCarGoEvent(ev: Parameters<CarsHost['handleCarGoEvent']>[0]): void { this.carsHost.handleCarGoEvent(ev); }
  describeCars(): string { return this.carsHost.describeCars(); }
  tractorGoContext(ridden: QuadUnit | null): { free: Record<string, boolean>; vehicles: string[]; } { return this.carsHost.tractorGoContext(ridden); }
  handleGoEvent(ev: Parameters<CarsHost['handleGoEvent']>[0]): void { this.carsHost.handleGoEvent(ev); }
  describeGoingHome(): string { return this.carsHost.describeGoingHome(); }
  driveHome(...a: Parameters<CarsHost['driveHome']>): void { this.carsHost.driveHome(...a); }
  lunchCar(id: string): ReturnType<Game['carsHost']['lunchCar']> { return this.carsHost.lunchCar(id); }
  knockOnWindow(c: Companion): void { this.carsHost.knockOnWindow(c); }
  clampedSpot<S extends { x: number, z: number, yaw?: number }>(spot: S, target: { x: number, z: number }): S | { x: number, z: number, yaw: number } { return this.carsHost.clampedSpot(spot, target); }

  canAskStart(c: Companion, x: string): boolean { return asking.canAskStart(this, c, x); }
  askDriveVehicle(c: Companion, x: string): void { asking.askDriveVehicle(this, c, x); }


  /**
   * Jess takes one now and then, Amy has her day, and each of them says what's happening on her go (npc/tractorGo.ts, tractorGoLines.js,
   * vehicleGoLines.js). On the UTV and the Tor or Crag the other girl may climb in beside her; on the Tor or Crag with a flat battery she
   * swings the starting handle first (npc/crankAttempt.ts).
   */
  /** What you can show her from where you are: bump-starting a dead manual, double-declutching on a box with no synchromesh. */
  watchableNow(): string[] {
    const q = this.riddenUnit?.quad;
    if (!q || !this.player.isRiding) return [];
    const out = [];
    if (q.manual && !q.engine.isRunning) out.push('bumpStart');
    if (q.manual && (q.gearbox?.crashGears ?? 0) > 0 && q.engine.isRunning) out.push('doubleDeclutch');
    return out;
  }

  /** She's asked to watch for `thing` (no check that you can do it: the debug panel starts it from anywhere). She holds still and looks. */
  startWatching(c: Companion, thing: string): boolean {
    if (!this.watching.begin(c.character.id, thing)) return false;
    c.hold('watching', 'watching you');
    c.voice.say('watchOk', { force: true });
    return true;
  }

  waveAtGirls(o?: { force?: boolean; only?: string | null }): { id: string; kind: string; }[] { return asking.waveAtGirls(this, o); }
  askable(c: Companion, states: string[]): boolean { return asking.askable(c, states); }

  /** The wheel's "Steer the towed quad" slice: the rope is on a quad nobody is on, and she can sit on it; or, if she is, getting off it. */
  towSteerOption(c: Companion): { label: string; run: () => void; } | null {
    const rope = this.towRope;
    if (c.fsm.is('driving') && c.drive?.towing) return { label: 'Get off the towed quad', run: () => c.stopDriving('off') };
    const unit = rope.state === 'hooked' ? this.units.find((u) => u.quad === rope.target) : null;
    if (!unit || !this.askable(c, ['idle', 'walking', 'seated', 'mounting']) || !c.canSteerTowed(unit.quad, rope)) return null;
    return { label: `Steer the towed ${unit.label}`, run: () => c.requestTowSteer(unit.quad, rope) };
  }

  /** The wheel's "Push start" slice: you're at the controls of a manual that won't start, and she's free to push it. */
  pushStartOption(c: Companion): { label: string; run: () => void; } | null {
    const unit = this.riddenUnit;
    if (!unit || !this.askable(c, ['idle', 'walking', 'driving', 'seated', 'mounting']) || !c.canPushStart(unit.quad)) return null;
    return { label: 'Push start it', run: () => c.requestPush(unit.quad) };
  }

  /** Every unit that has a radio (the radios' feature, the console and the panel; vehicle/radiosHost.ts switches them). */
  radioUnits(): QuadUnit[] {
    return this.units.filter((u) => u.quad.radio);
  }

  /** You asked her to climb up on the tractor's wheel arch: she goes at once and stays until you ask her down. */
  askOntoTractor(c: Companion, x = 'tractor'): void {
    const mount = this.bigs.mountOf(x);
    if (!(mount instanceof TractorMount)) throw new TypeError(`${x} has no wheel arch to stand on`);
    const slot = mount.freeSlot(c.root.position);
    if (!slot || !c.boardTrailer(mount, slot)) return this.hud.toast('She can\'t just now');
    this.mudguard.ask(c.character.id);
    c.voice.say('mudBoard', { force: true });
  }

  /** E on a vehicle (`interaction.add`): ride it, hook a cable or the leads on, fill or wash it, and so on. Each vehicle on the farm has one, a delivered one from when it is unloaded (#1347). */
  addUnitPrompt(unit: QuadUnit): void { addUnitPrompt(this, unit); } // interaction/unitPrompt.ts

  /** The UTV's tank has petrol in it, or its engine is soaked with it: worth pumping out. */
  utvTainted(unit: QuadUnit): boolean {
    const q = unit.quad;
    return q.engine.dieselSoak > 0.02 || q.fuel.petrolInDiesel;
  }

  /** Whichever jerry can, the toolbox, the jump leads or bottle you are holding, or null. */
  heldLoad(): Toolbox | JerryCan | JumpLeads | OilBottle | CoolantBottle | AntiGelBottle | PlugAdditive | Pack | null {
    return [this.petrolCan, this.premixCan, this.dieselCan, this.toolbox, this.leads, ...this.bottles, this.power.heldBattery()].find((i) => i?.held) ?? null;
  }

  /** What to call whatever heldLoad() found. */
  loadName(item: object | null): string { // what heldLoad() found
    if (item instanceof CarriedBottle) return BOTTLE_NAMES[item.model.name];
    return item === this.toolbox ? 'toolbox' : item === this.leads ? 'jump leads' : item && 'unitId' in item && item.unitId === BOOSTER_ID ? 'booster pack' : item instanceof BatteryItem ? 'battery' : 'jerry can';
  }

  /** The four bottles you can carry (#246): oil, coolant, anti-gel and plug-saver. */
  get bottles(): (OilBottle | CoolantBottle | AntiGelBottle | PlugAdditive)[] {
    return [this.oilBottle, this.coolantBottle, this.antiGelBottle, this.plugAdditive];
  }

  /** A vehicle's bed, tub or load space as somewhere to stand what you carry, and what the save keeps of it (vehicle/bedCargo.ts). */
  addUtvCargo(b: CargoEntry): void { addUtvCargo(this, b); }
  addCabCargo(l: CargoEntry): void { addCabCargo(this, l); }
  cabCargoSave(unit: QuadUnit): { spot: number; item: "toolbox" | "petrolCan" | "premixCan" | "dieselCan" | "leads" | "oilBottle"; }[] { return cabCargoSave(this, unit); }

  // The bonfire (npc/fireHost.ts): the chooser, the fire's feature and the HUD reach it here.
  get heldBrushwood(): ReturnType<NonNullable<Game['fireHost']>['held']> | null {
    return this.fireHost?.held() ?? null;
  }

  fireSitContext(): object {
    return this.fireHost.context();
  }

  handleFireEvent(e: object): void {
    this.fireHost.handle(e);
  }

  /** The log or round in your hands (items/woodPieces.ts), if any. */
  get heldWood(): WoodPiece | null {
    return this.woodPieces?.find((w) => w.held) ?? null;
  }

  /** You asked her into the trailer: she goes at once and stays until you ask her out. */
  askIntoTipTrailer(c: Companion): void {
    const t = this.tipTrailer;
    const slot = t.freeSlot();
    if (!slot || !c.boardTrailer(t, slot)) return this.hud.toast('She can\'t just now');
    this.tipRide.ask(c.character.id);
    c.voice.say('trailerAsked', { force: true });
  }

  /** Nobody is driving the UTV (`x`, a unit id or the first) and it is standing still. */
  utvFree(x = 'utv'): boolean {
    const q = needs(this.bigs.unitOf(x), `the ${x}`).quad;
    return !q.rider && !q.driver && q.speed < needs(this.bigs.rideOf(x), `the ${x}'s riders`).p.stopSpeed;
  }

  /** You asked her into the UTV: she goes at once and stays until you ask her out. Amy won't ride in the bed. */
  askIntoUtv(c: Companion, inBed: boolean, x = 'utv'): void {
    const mount = this.bigs.mountOf(x);
    if (!(mount instanceof UtvMount)) throw new TypeError(`${x} has no seats`);
    if (inBed && c.character.id === 'amy') return void c.voice.say('utvBedRefuse', { force: true });
    const slot = inBed ? mount.slots.bed : mount.freeSlot(c.root.position);
    if (!slot || slot.girl || !c.boardTrailer(mount, slot)) return this.hud.toast('She can\'t just now');
    needs(this.bigs.rideOf(x), `the ${x}'s riders`).ask(c.character.id);
    c.voice.say(inBed ? 'utvBedGo' : 'utvBoard', { force: true });
  }

  /**
   * Builds a Tor, Crag or one of the girls' cars: a unit like the UTV (not one of the girls' quads), with a quad's wear, faults, quirks and
   * oil. Amy's tidy Finch gets at most one quirk; Jess's thrashed Griffin at least two, and its throttle cable is twice as likely to stick.
   */
  addCab(spawn: DealSpawn, spec: DealSpec & UnitSpec, id: string | null = null, look: UnitLook | null = null): QuadUnit {
    const own = id ?? spec.id; // each its own streams, a second of a model too
    const random = stream(this.farmSeed, 'vehicle', own);
    const unit = new QuadUnit({ spec, id, spawn, scene: this.scene, physics: this.physics, RAPIER: this.RAPIER, world: this.world, audioHub: this.audioHub, seed: this.seed, look });
    unit.idleRpm = applyIdle(unit.engine.params, unit.quad.params, pickIdle(rangeOf(spec.idleRange, 'idle range'), random));
    unit.variation = applyVariation(spec, unit.engine.params, unit.quad.fuel, random);
    unit.topRpm = applyTopRpm(spec, unit.engine.params, stream(this.farmSeed, 'vehicleTopRpm', own));
    unit.quad.usage.odoMiles = pickReading(rangeOf(spec.odoRange, 'odometer range'), random);
    const [wearLo, wearHi] = rangeOf(spec.wearRange, 'wear range');
    unit.engine.wear = wearLo + (wearHi - wearLo) * random();
    unit.quad.fitTyres(new TyreSet(dealTyres(random, 4, this.tyreParams), this.tyreParams)); // at a car's own pressures (#2183)
    const quirkCount = spec.id === 'finch' ? { countTwo: 0, countThree: 0 } : spec.id === 'griffin' ? { countTwo: 0.7, countThree: 0.3 } : {};
    unit.quad.quirks = new QuirkSet(pickQuirks(featuresOf(spec, false), random, { ...this.quirkParams, ...quirkCount }), this.quirkParams, unit.quad.luck('quirks'));
    unit.quad.brakes = new BrakeState(this.brakeParams, random);
    unit.quad.brakes.setBinding(random() < this.brakeParams.bindChance);
    unit.quad.iceCable = new FrozenCable(this.frozenCableParams, random); // stood in the barn, so never frozen
    unit.quad.waxParams = this.dieselWaxParams;
    unit.quad.bleedParams = this.bleedParams;
    if (unit.quad.sump) unit.quad.sump = new Sump({ level: startLevel(false, random, this.sumpParams), burner: false, params: this.sumpParams });
    unit.quad.faults.roll(stream(this.farmSeed, 'faults', own));
    if (spec.id === 'griffin') unit.quad.faults.prone.cable = 2; // Jess's: a throttle cable that sticks
    unit.quad.parkBrake = true;
    this.units = [...this.units, unit];
    unit.where = spawn.where;
    return unit;
  }

  /** What standing at the Tor's or Crag's front says: the starting handle, how you're holding it, and whether your hand still hurts. */
  crankPrompt(quad: Quad): string {
    const c = needs(quad.crank, 'a starting handle'); // asked only at a vehicle with one
    if (!c.ready) return 'Your hand hurts. Give it a moment';
    const grip = c.grip === 'round' ? 'thumb round the handle' : 'thumb alongside your fingers';
    const key = quad.engine.ignitionOn ? '' : '   ·   [K] ignition first';
    return `Starting handle (${grip})   ·   hold [P], let go to swing   ·   [1] thumb round   ·   [2] thumb alongside${key}`;
  }

  /** You asked her into a Tor or Crag: she goes at once and stays until you ask her out. `back`: the 200TDi's back bench. */
  askIntoCab(c: Companion, l: { mount?: unknown, ride?: unknown }, { back = false } = {}): void {
    const { mount, ride } = l;
    if (!(mount instanceof UtvMount) || !(ride instanceof UtvRide)) throw new TypeError('a cab without its seats and riders (npc/ridingKit.ts)');
    const from = c.root.position;
    const slot = back ? mount.freeRearSlot(from) : mount.freeSlot(from) ?? mount.freeRearSlot(from);
    if (!slot || slot.girl || !c.boardTrailer(mount, slot)) return this.hud.toast('She can\'t just now');
    ride.ask(c.character.id);
    c.voice.say('utvBoard', { force: true });
  }

  /** One manual vehicle (a quad or the tractor) has a worn gearbox this game: a gear that jumps out under load on a climb. Seeded. */
  /** Hold V by a quad to shove it along its length, away from you (or backwards from the side): how you reverse one that has no reverse. */
  pushOnFoot(input: Input, looked: QuadUnit | null | undefined): void {
    if (!input.isDown('KeyV') || this.handsFull) {
      this.pushing = null;
      return;
    }
    // Keep hold of the one you started on as it rolls, even when your eyes move off it.
    const unit = looked && !looked.spec.tractor ? looked : this.pushing;
    if (!unit || unit.spec.tractor || this.player.isRiding) return;
    const q = unit.quad;
    const p = q.controlsParams;
    const d = this.player.position.clone().sub(q.position);
    if (d.length() > p.pushRange + 1.5) {
      this.pushing = null;
      return;
    }
    if (q.parkBrake) {
      q.say('The parking brake is on ([Space] to take it off)');
      return;
    }
    this.pushing = unit;
    q.pushDir = pushDirection(localAlong(d.x, d.z, q.yaw), p);
  }

  /** A girl stuck out in the field (npc/stranded.ts): she shouts where she is, and what comes of you coming, or not, is her favour of you. */
  onStranded(c: Companion, e: StrandedEvent): void {
    const id = c.character.id;
    const kind = c.stranded?.kind === 'tipped' ? 'tip' : 'bog';
    if (e.type === 'shout' && e.n === 0) {
      c.memory.note(kind === 'tip' ? 'tipped' : 'bogged', c.params); // her first call: it has just happened
      const unit = this.units.find((u) => u.quad === c.quad);
      this.dayEvents.add('stranded', { girl: id, how: kind, quad: unit ? shortName(unit.name) : 'quad' });
    }
    if (e.type === 'shout') {
      const at = needs(c.quad, 'her quad').position; // she is stranded with it
      const spot = needs(nearestNamedSpot(at.x, at.z), 'a named spot on the farm'); // there are always some
      // The first, and every third after, say where she is; the rest are just a shout.
      const where = e.n % 3 === 0;
      c.voice.say(where ? `callout_${kind}_${spot.id}` : 'calloutAgain', { force: true });
    } else if (e.type === 'left') {
      this.favour.add(id, e.favour);
      c.voice.say('calloutLeft', { force: true });
    } else if (e.type === 'rescued') {
      if (e.came) {
        this.favour.add(id, e.favour);
        c.voice.say(e.quick ? 'calloutThanksQuick' : 'calloutThanksSlow', { urgent: true });
      }
    } else if (e.type === 'gaveUp') {
      if (e.favour) this.favour.add(id, e.favour);
      c.voice.say('calloutGiveUp', { urgent: true });
    }
  }

  // Buying and selling, for the board, the catalogue and the jobs (farm/farmMarket.ts).
  buyAd(ad: Parameters<FarmMarket['buyAd']>[0]): void { return this.farmMarket.buyAd(ad); }
  refreshMarketViews(): void { return this.farmMarket.refresh(); }
  buyShedPiece(id: string): void { return this.farmMarket.buyShedPiece(id); }
  sellable(): SaleItem[] { return this.farmMarket.sellable(); }
  sellUnit(item: SaleItem): void { return this.farmMarket.sellUnit(item); }

  /** A girl remarks on the shed kit (npc/shedLines.ts): the nearest who is free to, as for the money. */
  saySomethingAboutShed(situation: string, { chance = 1, ...rest }: Parameters<Game['saySomethingAboutMoney']>[1] & { piece?: string } = {}): ReturnType<Game['saySomethingAboutMoney']> { // the piece goes along unread
    return this.saySomethingAboutMoney(situation, { chance: situation === 'shedBought' ? 1 : chance, ...rest });
  }

  /**
   * One girl says something about the money (npc/moneyLines.ts): the nearest who is free to remark, or the nearest at all when `force` (the debug
   * panel). `girl` picks her; `at` is where to measure from (you, by default). Returns the girl who said it, or null.
   */
  saySomethingAboutMoney(situation: string, { chance = 1, force = false, girl = null, at = this.player.position, within = 30 }: { chance?: number, force?: boolean, girl?: string | null, at?: THREE.Vector3, within?: number } = {}): Girl | null {
    const ranked = this.companions
      .filter((c) => (!girl || c.character.id === girl) && (force || c.availability().canRemark) && c.root.position.distanceTo(at) < within)
      .sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at));
    const c = ranked[0];
    if (!c) return null;
    const said = c.voice.say(situation, force ? { force: true } : { chance });
    return said ? c : null;
  }


  /** The last Sunday of the month, or made so from the debug panel (farm/endOfDayHost.ts; the show's feature and the console ask). */
  isShowToday(): boolean {
    return this.dayEnd.isShowToday();
  }

  /** What the judge would read off a unit now (farm/showDay.ts `judgeQuad` takes it): its mud, wear, damage and faults. */
  showCondition(unit: QuadUnit): Parameters<typeof judgeQuad>[0] {
    const f = unit.quad.faults;
    return {
      mud: Math.max(unit.mud?.state.body ?? 0, unit.mud?.state.wheels ?? 0),
      mudBody: unit.mud?.state.body ?? 0,
      mudWheels: unit.mud?.state.wheels ?? 0,
      bodyWear: bodyWearOf(unit),
      damage: [f.tyre, f.rodWheel, f.rimWheel].filter((w) => w >= 0).length,
      engineWear: unit.engine.wear ?? 0,
      fouling: unit.engine.fouling ?? 0,
      faults: Object.values(f.started ?? {}).filter(Boolean).length,
      battery: unit.engine.battery ?? 1,
    };
  }

  /** The quad you would enter: the last quad you rode, if it is one (not the tractor or a car). */
  showEntry(): QuadUnit | null {
    const u = this.lastRiddenUnit;
    return u && QUAD_SPECS.some((s) => s.id === u.model) ? u : null;
  }

  /** What the entry would score if the show were now, as a line for the calendar. */
  showPreview(): string {
    const u = this.showEntry();
    return u ? previewText(`the ${u.label}`, judgeQuad(this.showCondition(u), this.showParams)) : 'Nothing entered: ride a quad last and it is the entry';
  }

  /** The day as the briefing will read it (npc/briefing.ts): the weather and board, the quad most playing up, what each girl has in mind. */
  briefingPlan(): ReturnType<typeof planBriefing> {
    const faults = Object.fromEntries(this.girlUnits.map((u) => [u.id, u.quad.faults]));
    const agendas = Object.fromEntries(this.companions.map((c) => [c.character.id, c.agenda.id]));
    return planBriefing({ weather: this.weather, promise: this.weather.promise, trouble: worstTrouble(faults, FAULT_KINDS, this.briefingParams.briefingTroubleFrom), agendas, yesterday: yesterdayOf(this.farm.save), snowJob: this.jobBoard.has('clearSnow') });
  }

  /** Starts the briefing now, whatever the clock (the debug panel and the console). */
  startBriefing(): void {
    this.briefing.begin(this.briefingPlan());
  }

  /** The rest of calling it a day, once the girls are off home (farm/endOfDayHost.ts; going home's feature calls it). */
  finishCallingIt(): void {
    this.dayEnd.finish();
  }

  sendGirlsHome(): boolean { return calling.sendGirlsHome(this); }

  sendHome(ev: Parameters<typeof calling.sendHome>[1]): void { calling.sendHome(this, ev); }

  girlGone(id: string, o: { gaveUp?: boolean|undefined; }|undefined): void { calling.girlGone(this, id, o); }

  /** Saves the farm, once you've started playing and unless it's a seeded game (farm/farmKeeper.ts). Returns whether it saved. */
  saveFarm(): boolean { return this.farmKeeper.save(); }

  /** One line about the save, for the debug panel and the console. */
  farmText(): string {
    const savedAgo = this.farmSavedAt === undefined ? null : (performance.now() - this.farmSavedAt) / 1000;
    return describeFarm({ day: this.farm.day, seeded: this.farm.seeded, wiped: !!this.farmWiped, started: !!this.farmStarted, savedAgo });
  }

  /**
   * Puts the barn finds' damage on, one at a time, once the game is ready: rust patches, cracks and webs are rays through every triangle (about 0.4 s a
   * vehicle) and the tarp hides them, so they wait until the start screen is showing instead of being part of the load.
   */
  dressFinds(): void {
    const next = this.pendingLooks.shift();
    if (!next) return;
    const { unit, damage } = next;
    unit.rustyLook = applyDamage(unit.quad.model, damage, unit.tarp, { floorAt: (x, z) => this.world.floorTopAt(x, z) });
    unit.rustyLook.sync(unit.barnFind, { instant: true });
    setTimeout(() => this.dressFinds(), 50);
  }

  /** The old bike (#38): the Plover, always under its tarp at the back of the barn, a restoration with its own jobs (vehicle/barnFind.ts CLASSIC_JOBS). Returns its unit. */
  addPlover(): QuadUnit {
    const P = this.barnFindParams;
    const spec = PLOVER_SPEC;
    const plan = pickClassicFind(stream(this.farmSeed, 'classicFind'), spec, P);
    const random = stream(this.farmSeed, 'classicFindCondition');
    const damage = planDamage(stream(this.farmSeed, 'classicFindDamage'), spec.id); // patches, cracks and webs (it has no rack and no open intake for a nest)
    const unit = new QuadUnit({ spec, spawn: this.world.layout.plover, scene: this.scene, physics: this.physics, RAPIER: this.RAPIER, world: this.world, audioHub: this.audioHub, seed: this.seed });
    unit.idleRpm = applyIdle(unit.engine.params, unit.quad.params, pickIdle(spec.idleRange, random));
    unit.variation = applyVariation(spec, unit.engine.params, unit.quad.fuel, random);
    unit.topRpm = applyTopRpm(spec, unit.engine.params, random);
    unit.quad.usage.hours = pickReading(spec.hoursRange, random);
    unit.quad.usage.odoMiles = pickReading(spec.odoRange, random);
    unit.engine.wear = spec.wearRange[0] + (spec.wearRange[1] - spec.wearRange[0]) * random();
    unit.quad.parkBrake = true;
    unit.where = 'at the back of the barn';
    // What's wrong with it. The engine can't catch until every job is done (startBlocked), and the kickstart is seized until freed.
    unit.barnFind = new BarnFind(plan, P);
    unit.engine.startBlocked = true;
    unit.quad.kickLocked = unit.barnFind.kickSeized;
    unit.quad.fuel.waterParams = this.fuelWaterParams;
    if (random() < P.waterChance) unit.quad.fuel.water = unit.quad.fuel.bowlWater = P.tankWater;
    if (plan.jobs.includes('tyre')) {
      unit.quad.faults.begin('puncture');
      unit.quad.faults.levels.puncture = 0.9;
      unit.quad.tyres.level(1);
    }
    if (plan.jobs.includes('fuel')) unit.engine.fouling = 0.35; // the varnish: it would only foul the plug
    if (plan.jobs.includes('carb')) {
      unit.quad.faults.begin('carb');
      unit.quad.faults.levels.carb = 0.9;
    }
    weatherModel(unit.quad.model, { rust: 0.4, dust: 0.25 });
    unit.mud.coat.look.wear = P.bodyWear;
    unit.tarp = buildTarp(unit.quad.poseWheelsSettled()); // its wheels where they stand, not at the model's origin (#1618)
    unit.quad.bodyRoot.add(unit.tarp);
    unit.rustyLook = null; // its rust, cracks and webs come after the load too (dressFinds)
    this.pendingLooks.push({ unit, damage });
    this.units = [...this.units, unit];
    return unit;
  }

  /** A girl near you who is free to remark says her line about the plug-saver you have just poured in (additiveLines.js). */
  saySomethingAboutAdditive(): void {
    const at = this.player.position;
    this.companions
      .filter((c) => c.availability().canRemark && c.root.position.distanceTo(at) < 12)
      .sort((a, b) => a.root.position.distanceTo(at) - b.root.position.distanceTo(at))[0]
      ?.voice.say('plugSaver', { force: true });
  }

  // Mirrors (vehicle/mirrorsFeature.ts draws them) -----------------------

  /** The MirrorView of `unit`, made the first time it is wanted. */
  mirrorViewOf(unit: QuadUnit): MirrorView | undefined {
    if (!this.mirrorViews.has(unit)) this.mirrorViews.set(unit, new MirrorView(unit.quad.model, this.mirrorParams));
    return this.mirrorViews.get(unit);
  }

  // Which quad -------------------------------------------------------------

  /** The quad the player is riding, if any. */
  /** The quad you're at the controls of, if any. */
  get riddenUnit(): QuadUnit | null {
    return this.player.isRiding && this.player.seat === 'rider' ? needs(this.player.vehicle, 'what you ride').unit : null;
  }

  /** The quad you're on, front or back. */
  get boardUnit(): QuadUnit | null {
    return this.player.isRiding ? needs(this.player.vehicle, 'what you ride').unit : null;
  }

  notice(kind: string, at: { x: number; y: number; z: number; }, o: { key?: string|undefined; strength?: number|undefined; }|undefined): void { calling.notice(this, kind, at, o); }
  askBeforeGoing(c: Companion, pick: Parameters<typeof asking.askBeforeGoing>[2], planned: boolean): boolean { return asking.askBeforeGoing(this, c, pick, planned); }
  handleAskEvent(e: Parameters<typeof asking.handleAskEvent>[1]): void { asking.handleAskEvent(this, e); }
  answerAsk(c: Companion, yes: boolean): void { asking.answerAsk(this, c, yes); }

  /** Carries out what she asked about, as the chooser would have, if she's still free to. */
  startAsked(c: Companion, go: AskGo | undefined, run: (() => void) | undefined): void {
    if (!go || !c.availability().free) return;
    needs(run, 'what she asked to do')();
    c.needs.met(needs(go.satisfies, 'what it does for her')); // every offer has it (npc/chooser.ts)
    c.chose();
    c.pace = go.pace;
  }

  askAlongState(id: string): string { return asking.askAlongState(this, id); }

  // The two as a pair (npc/rowActs.ts): what the chooser reads, her going over or tagging along, and whether she is, for the panel.
  pairContext(): object { return rows.pairContext(this); }
  handlePairEvent(e: Parameters<typeof rows.handlePairEvent>[1]): void { rows.handlePairEvent(this, e); }
  pairState(id: string): string { return rows.pairState(this, id); }

  /** The first companion (for the debug console and test scripts). */
  get companion(): Girl {
    return this.companions[0];
  }

  get voice(): CompanionVoice {
    return this.companions[0].voice;
  }

  /** The companion on the front seat of this quad (driving it, or about to), if any. */
  herAtTheFront(quad: Quad): Girl | null {
    return this.companions.find((c) => c.quad === quad && (c.fsm.is('driving') || (c.fsm.is('shuffling') && c.fsm.data?.to === 'rider'))) ?? null;
  }

  /** The companion on the back of this quad (or getting on or off it there), if any. */
  herOnBack(quad: Quad): Girl | null {
    return this.companions.find((c) => c.quad === quad && c.claimedSeat === 'pillion' && c.fsm.is('mounting', 'seated', 'dismounting')) ?? null;
  }

  /** The companion on this quad in any seat (or getting on or off it), if any. */
  herOn(quad: Quad): Girl | null {
    return this.companions.find((c) => c.quad === quad && c.fsm.is('mounting', 'seated', 'dismounting', 'driving', 'shuffling')) ?? null;
  }

  // The glass (vehicle/glass.ts): the cabs' and screens' features, the start and the panel ask the game for these.
  makeCabMist(q: Quad): ReturnType<typeof makeCabMist> { return makeCabMist(this, q); }
  debugCabMist(unit: Parameters<typeof debugCabMist>[1], what: string): boolean { return debugCabMist(this, unit, what); }
  makeScreenRain(q: Quad): ReturnType<typeof makeScreenRain> { return makeScreenRain(this, q); }
  debugScreenRain(unit: Parameters<typeof debugScreenRain>[1], what: string): boolean { return debugScreenRain(this, unit, what); }

  // Falling out and making up (npc/rowActs.ts): friction noted, the row or the apology raised, and her first move to make it up.
  noteFriction(kind: string, fault = null): void { rows.noteFriction(this, kind, fault); }
  handleFallingOut(event: rows.RowEvent|null): void { rows.handleFallingOut(this, event); }
  makeUpContext(): object { return rows.makeUpContext(this); }
  handleMakeUp(e: rows.MakeUpEvent): void { rows.handleMakeUp(this, e); }

  // Round the back of the barn, and her quad ------------------------------------

  // What the romance reads, her invitation and her quad, her wheel and the scene starting and ending (npc/romanceActs.ts).
  romanceQuad(c: Companion): ActUnit | null { return romance.romanceQuad(this, c); }
  romanceContext(): object { return romance.romanceContext(this); }
  handleRomanceEvent(e: romance.RomanceEvent): boolean { return romance.handleRomanceEvent(this, e); }
  romanceGetOnQuad(c: Companion, unit: QuadUnit, tries: number): void { romance.romanceGetOnQuad(this, c, unit, tries); }
  romanceWheelOptions(c: Companion): ReturnType<typeof romance.romanceWheelOptions> { return romance.romanceWheelOptions(this, c); }
  startTryst(c: ActGirl, kind: string): void { romance.startTryst(this, c, kind); }
  endTryst(c: Companion, kind: string): void { romance.endTryst(this, c, kind); }

  /** Is she sat on her favourite quad and you stood on foot beside it? */
  onHerQuad(c: Companion): boolean {
    const q = c.quad;
    return c.fsm.is('seated') && c.seatKind === 'pillion' && q.unit.id === c.voice.favourite && !this.player.isRiding
      && this.player.position.distanceTo(q.position) < this.romance.p.quadRange;
  }

  lookAtHer(c: Companion): void { wheel.lookAtHer(this, c); }

  // Jess's dares (npc/dareActs.ts): what can be dared on this farm, what the chooser reads, the panel's dare and what each step does.
  dareKinds(): string[] { return dares.dareKinds(this); }
  daresContext(): object { return dares.daresContext(this); }
  startDare(id: string, kind?: string): void { dares.startDare(this, id, kind); }
  handleDare(e: dares.DareEvent|null): void { dares.handleDare(this, e); }

  // A girl at the bench -----------------------------------------------------
  /** Whether you are within `range` metres of the workbench. */
  nearBench(range: number): boolean {
    const b = this.world.layout.bench;
    return Math.hypot(this.player.position.x - b.x, this.player.position.z - b.z) <= range;
  }

  /** The quad she would work on and the job it needs: { unit, kind }, or why not: { why }. Parked in the bay, switched off, toolbox on the bench. */
  benchWorkPlan(): { why: string; } | { only?: string | undefined; unit: string; kind: string; why?: undefined; } {
    if (this.bench.isOpen) return { why: 'the bench is in use' };
    if (this.girlBench.pending) return { why: 'there is a job left on the bench to finish' };
    if (!this.bench.toolboxHere()) return { why: "the toolbox isn't on the bench" };
    const unit = this.bench.unitInBay();
    if (!unit || unit.barnFind) return { why: 'there is no quad in the painted bay' };
    if (unit.engine.isRunning || unit.engine.state === 'cranking' || this.herOn(unit.quad) || unit.quad.rider) return { why: 'the quad in the bay is in use' };
    const f = unit.quad.faults;
    const e = unit.engine;
    const kind = pickJob(
      { puncture: f.started.puncture, carb: f.started.carb, fouling: e.fouling, wear: e.wear, twoStroke: e.params.strokes === 2, oilLow: (unit.quad.fuel.oil ?? 1) < this.bench.params.oilGood * 0.8, cableFound: f.started.cable && this.notebook.book.hasFault(shortName(unit.name), 'cable', 'cable') },
      (k) => this.bench.canBegin(k, unit),
    );
    return kind ? { unit: unit.id, kind, ...(FINDER_JOBS.includes(kind) && { only: 'amy' }) } : { why: 'there is nothing she could do to it' }; // a sticky cable is Amy's, from her walk-round (#251)
  }

  /** What the girl-at-the-bench module needs to offer (npc/girlBench.ts). */
  girlBenchContext(): Parameters<Game['girlBench']['offers']>[0] {
    const plan = this.benchWorkPlan();
    const b = this.world.layout.bench;
    return {
      bay: 'unit' in plan ? plan : null, // a job she could do, not why there is none
      girls: this.companions.map((g) => ({
        id: g.character.id,
        free: g.availability().free,
        distance: Math.hypot(g.root.position.x - b.x, g.root.position.z - b.z),
        weight: g.params.benchWeight ?? 0,
        slip: g.params.benchSlip ?? 0,
      })),
    };
  }

  /** The debug panel's and the console's way of sending her to the bench: says why not with a toast. */
  startGirlBench(id: string): void {
    const c = needs(this.companions.find((o) => o.character.id === id), `girl ${id}`); // the panel and console name only those there
    const a = c.availability({ asked: true });
    if (!a.free) return this.hud.toast(`${c.name} is busy (${a.why})`);
    if (this.girlBench.active) return this.hud.toast(`${this.girlBench.girl} is at the bench already`);
    const plan = this.benchWorkPlan();
    if (!('unit' in plan)) return this.hud.toast(`${c.name} can't: ${plan.why}`);
    c.interrupt();
    this.handleGirlBench(this.girlBench.begin(id, plan.unit, plan.kind, 'asked', { slips: (c.params.benchSlip ?? 0) >= 0.5 }));
  }

  /** Acts on the girl at the bench (npc/girlBench.ts): she walks over, speaks, is helped, finishes the job on the quad, or hands it to you. */
  handleGirlBench(e: GirlBenchEvent|null): void {
    if (!e) return;
    const c = this.companions.find((o) => o.character.id === e.girl);
    if (!c) return this.girlBench.cancel();
    const gb = this.girlBench;
    const unit = e.unit && this.units.find((u) => u.id === e.unit);
    if (e.type === 'go') {
      c.hold('benchWork', 'working at the bench');
      c.voice.say('benchGirlGo', { force: true });
      const s = workSpot(this.world.layout.bay);
      c.walkTo(new THREE.Vector3(s.x, this.world.heightAt(s.x, s.z), s.z), s.yaw);
    } else if (e.type === 'say') {
      c.voice.say(e.line, { force: true });
    } else if (e.type === 'help') {
      this.favour.add(e.girl, e.quick ? gb.p.favourQuick : gb.p.favourSlow);
    } else if (e.type === 'finish' && unit) {
      this.hud.toast(`${c.name}: ${finishJob(needs(e.job, 'the job she finished'), { engine: unit.engine, faults: unit.quad.faults, fuel: unit.quad.fuel, tyres: unit.quad.tyres, sump: unit.quad.sump }, this.bench.params)}`);
      this.notebook.note(unit, { kind: 'job', job: e.kind, botched: e.botched }, { saw: true });
      c.voice.say(e.botched ? 'benchGirlBotched' : 'benchGirlDone', { force: true });
      if (!e.botched) this.favour.add(e.girl, gb.p.favourDone);
    } else if (e.type === 'handover') {
      c.voice.say('benchHandOver', { force: true });
    } else if (e.type === 'gaveUp') {
      if (e.why === 'waited') c.voice.say('benchGaveUp', { force: true });
    } else if (e.type === 'end') {
      c.release('benchWork');
      c.benchAt = null;
    } else c.benchClothes(e); // her boiler suit on or off, or grease on her clothes (#185) or her hands (#187)
  }

  girlBenchFinished(job: BenchJob): void {
    const pn = this.girlBench.pending;
    if (!pn || pn.job !== job) return;
    this.girlBench.settle();
    const c = this.companions.find((o) => o.character.id === pn.girl);
    this.favour.add(pn.girl, this.girlBench.p.favourFinish);
    c?.voice.say('benchFinished', { force: true });
  }

  // Phone calls -------------------------------------------------------------
  /** What the phone module needs to offer (npc/phoneCalls.ts): who is free, and how keen each is. */
  phoneContext(): { girls: { id: string; free: boolean; weight: number; moodChance: number; moodSeconds: number; }[]; } {
    return {
      girls: this.companions.map((c) => ({
        id: c.character.id,
        free: c.availability().free,
        weight: c.params.phoneWeight ?? 0,
        moodChance: c.params.phoneMoodChance ?? 0,
        moodSeconds: c.params.phoneMoodSeconds ?? 240,
      })),
    };
  }

  /** The debug panel's and the console's way of making her phone ring: says why not with a toast. */
  startPhoneCall(id: string, mood = null): void {
    const c = needs(this.companions.find((o) => o.character.id === id), `girl ${id}`); // the panel and console name only those there
    const a = c.availability({ asked: true });
    if (!a.free) return this.hud.toast(`${c.name} is busy (${a.why})`);
    if (this.phoneCalls.active) return this.hud.toast(`${this.phoneCalls.girl}'s phone is already going`);
    c.interrupt();
    const bad = mood ?? c.chance('phoneCall')() < (c.params.phoneMoodChance ?? 0);
    this.handlePhoneCall(this.phoneCalls.begin(id, 'asked', { mood: bad, moodSeconds: c.params.phoneMoodSeconds ?? 240 }));
  }

  /** Acts on a phone call (npc/phoneCalls.ts): it rings, she goes off to answer, talks, comes back to tell you, and the mood sets in. */
  handlePhoneCall(e: PhoneEvent | null): void {
    if (!e) return;
    const c = this.companions.find((o) => o.character.id === e.girl);
    if (!c) return this.phoneCalls.cancel();
    if (e.type === 'ring') {
      this.phoneAudio.ring({ x: c.root.position.x, y: c.root.position.y + 1, z: c.root.position.z });
      if (!c.callSpot) {
        c.hold('phoneCall', 'on the phone');
        c.voice.say('phoneRing', { force: true });
        const away = this.phoneCalls.p.awayMin + (this.phoneCalls.p.awayMax - this.phoneCalls.p.awayMin) * c.chance('phoneCall')();
        const spot = callSpot({ x: c.root.position.x, z: c.root.position.z }, this.player.position, away, (c.chance('phoneCall')() - 0.5) * 1.6);
        const target = c.keepToField(new THREE.Vector3(spot.x, 0, spot.z));
        c.callSpot = { x: target.x, z: target.z };
        c.walkTo(target, Math.atan2(target.x - this.player.position.x, target.z - this.player.position.z));
      }
    } else if (e.type === 'answer') {
      c.standingIdles?.force('phoneCall');
    } else if (e.type === 'say') {
      c.voice.say(e.line, { force: true });
    } else if (e.type === 'hangUp') {
      c.standingIdles && (c.standingIdles.left = 0);
      c.callSpot = null;
      c.walkToYou(this.player.position);
    } else if (e.type === 'tell') {
      c.voice.say(e.mood ? 'phoneMood' : 'phoneNews', { force: true });
      if (e.mood) this.favour.sulk(e.girl, e.moodSeconds);
    } else if (e.type === 'end') {
      c.callSpot = null;
      c.release('phoneCall');
      if (c.standingIdles?.name === 'phoneCall') c.standingIdles.left = 0;
    }
  }

  // Guiding a trailer back --------------------------------------------------

  /** What guiding needs to know and what she does (npc/ridingJobs.ts), for the girls' chooser, its feature and the panel. */
  trailerGuideContext(ridden: QuadUnit | null): object { return trailerGuideContext(this, ridden); }
  handleTrailerGuide(e: { type: string; girl: string; call?: string; hard?: boolean; why?: string; }): void { handleTrailerGuide(this, e); }

  // Lights to work by -------------------------------------------------------

  /**
   * What lights to work by needs to know (npc/workLight.ts), for girl `c`: how dark it is, where you are and what you're stood at (a
   * quad or a gate), the girls, and the vehicles she could bring.
   */
  workLightContext(c: Companion): Parameters<Game['workLight']['offers']>[0] {
    const p = this.workLight.p;
    const cam = this.camera.position;
    const you = { x: cam.x, z: cam.z, onFoot: !this.player.isRiding };
    const L = this.world.layout;
    const things = [...this.units.map((u) => u.quad).filter((q) => Math.abs(q.speed) < 0.5).map((q) => ({ x: q.position.x, z: q.position.z })), ...(L.gate ? [{ x: L.gate.x, z: L.gate.z }] : [])];
    let workAt = null;
    for (const t of things) if (Math.hypot(t.x - you.x, t.z - you.z) < p.workNear && (!workAt || Math.hypot(t.x - you.x, t.z - you.z) < Math.hypot(workAt.x - you.x, workAt.z - you.z))) workAt = t;
    const lit = (q: Quad) => !q.noHeadlight && !!q.model?.userData.beams?.length;
    return {
      dark: this.daylight?.darkness ?? 0,
      you,
      workAt,
      girls: this.companions.map((g) => ({ id: g.character.id, x: g.root.position.x, z: g.root.position.z, free: g.availability().free, weight: g.params.workLightWeight ?? 0 })),
      vehicles: this.units.map((u) => {
        const q = u.quad;
        const free = !q.rider && !q.driver && !q.passenger && !q.isTipped && !q.isGhostRiding && c.mayRide(q) && c.canDrive(q) && !c.takenByOther(q, 'rider') && !this.herOn(q);
        return { id: u.id, x: q.position.x, z: q.position.z, cab: ['utv', 'tor', 'crag'].includes(this.goKindOf(q) ?? ''), lights: lit(q), free };
      }),
    };
  }

  /** Lights to work by on her wheel: "Light me up" after dark, or "That'll do" while she's at it. */
  workLightWheelOptions(c: Companion): { label: string; run: () => void; }[] {
    const job = this.workLight.job;
    if (job?.girl === c.character.id) return [{ label: 'That\'ll do for light, thanks', run: () => this.handleWorkLight(this.workLight.finish('asked')) }];
    if ((this.daylight?.darkness ?? 0) < this.workLight.p.darkAbove * 0.5 || job) return [];
    return [{ label: 'Light me up', run: () => this.askWorkLight(c) }];
  }

  /** You asked her to light you up (the wheel, the debug panel, the console). Returns why not, or null. */
  askWorkLight(c: Companion): string | null {
    const a = c.availability({ asked: true });
    if (!a.free) return `she is busy (${a.why})`;
    const plan = this.workLight.ask({ id: c.character.id, x: c.root.position.x, z: c.root.position.z }, this.workLightContext(c));
    if ('why' in plan) {
      c.voice.say('workLightCant', { force: true });
      this.hud.toast(`${c.name} can't: ${plan.why}`);
      return plan.why;
    }
    c.voice.say('workLightAsked', { urgent: true, force: true });
    this.handleWorkLight(this.workLight.take({ girl: c.character.id, ...plan }));
    return null;
  }

  /**
   * Lights to work by (npc/workLight.ts). 'bring': she drives the vehicle round to the spot, facing you, lights on; once it's there she
   * moves over to the passenger side or gets out and stands by it, leaving it running. 'done': she gets out or off, and switches off
   * what she brought.
   */
  handleWorkLight(e: LightEvent): void {
    const c = this.companions.find((o) => o.character.id === e.girl);
    const unit = this.units.find((u) => u.id === e.vehicle);
    if (!c || !unit) return;
    const q = unit.quad;
    const kind = this.goKindOf(q);
    if (e.type === 'bring') {
      c.hold('workLight', 'lighting the way for you');
      q.lights?.set('low');
      const spot = this.clampedSpot(e.spot, e.target);
      const then = (result: string | null) => {
        if (!this.workLight.job || this.workLight.job.girl !== e.girl) return;
        if (result !== 'parked' && Math.hypot(q.position.x - spot.x, q.position.z - spot.z) > 5) return this.handleWorkLight(this.workLight.finish('failed'));
        this.workLight.arrived();
        q.lights?.set('low');
        c.voice.say('workLightThere', { chance: 0.9 });
        if (this.workLight.job.passenger && kind && kind !== 'tractor') this.boardCab(c, unit.id, { passenger: true });
        else if (this.workLight.job.passenger && q.hasPillion && c.canRidePillion(q)) c.requestMount(q, { seat: 'pillion' });
        else c.requestStandBeside(q);
      };
      c.requestDrive(q, { park: { route: parkRoute(spot, this.lineUpParams), yaw: spot.yaw, crooked: false, home: true, light: true, then } });
    } else if (e.type === 'done') {
      c.release('workLight');
      if (e.why !== 'failed') c.voice.say('workLightDone', { chance: e.why === 'asked' ? 1 : 0.7 });
      if (kind && c.onHayRide && c.trailer === this.bigs.mountOf(kind)) {
        needs(this.bigs.rideOf(kind), `the ${kind}'s riders`).dismiss(c.character.id); // she is e.girl
        c.leaveTrailer();
      } else if (c.quad === q && c.fsm.is('seated', 'mounting')) c.requestStandBeside(q);
      else if (c.quad === q && c.fsm.is('driving')) c.stopDriving('off');
      // Nobody else on it: off it goes.
      if (q.engine.isRunning && !q.rider && !this.player.isRiding && !this.companions.some((o) => o !== c && this.herOn(q) === o)) {
        q.engine.setIgnition(false);
        q.lights?.set('off');
      }
    }
  }

  // Mowing (set up in farm/jobsHost.ts) -----------------------------------------------

  /** The ride-on mower (a spec with `mower: true`), if this farm has one. */
  get mowerUnit(): MowUnit | null {
    return this.mow?.unit ?? null;
  }

  bladeOf(unit: QuadUnit): ReturnType<Game['mow']['bladeOf']> {
    return this.mow.bladeOf(unit);
  }

  toggleBlade(unit: QuadUnit): unknown {
    return this.mow.toggleBlade(unit);
  }

  // Loading a Tor or Crag's back ------------------------------------------------

  /** What a girl loading a Tor's or Crag's back needs to know, and what she does (npc/ridingJobs.ts), for the chooser and the panel. */
  tidyLoadContext(): ReturnType<typeof tidyLoadContext> { return tidyLoadContext(this); }
  handleTidyLoad(e: { girl: string; vehicle: string; mode: string; }|null|undefined): void { handleTidyLoad(this, e); }

  // Starting the generator --------------------------------------------------

  /** What a girl starting the generator needs to know (npc/generatorStart.ts): the set, the dark, the charger and where the girls are. */
  generatorStartContext(): Parameters<Game['generatorStart']['offers']>[0] {
    const g = this.generator;
    return {
      set: { running: g.running, fuel: g.fuel },
      dark: this.daylight?.darkness ?? 0,
      charging: this.charger.busy,
      at: this.generatorAt,
      girls: this.companions.map((c) => ({ id: c.character.id, x: c.root.position.x, z: c.root.position.z, free: c.availability().free, weight: c.params.generatorWeight ?? 0 })),
    };
  }

  /** She goes to the cord and pulls it, a few goes if it won't catch (a choice she made, or the debug panel's). */
  handleGeneratorStart(e: { type: string, girl: string } | null): void {
    if (!e) return;
    const c = needs(this.companions.find((o) => o.character.id === e.girl), `girl ${e.girl}`); // the generator's events name only girls there
    const m = this.generatorStart;
    const stand = this.world.layout.generator.stand;
    const tries = m.p.tries;
    const pullAgain = (n: number) => {
      const result = this.power.pullGenerator(c.character.id);
      if (result === 'caught') {
        c.voice.say('generatorCaught', { urgent: true, force: true });
        return m.finished();
      }
      if (result === 'dry' || n >= tries || this.generator.running || Math.hypot(c.root.position.x - stand.x, c.root.position.z - stand.z) > 3) return m.finished();
      c.voice.say('generatorCough', { urgent: true, chance: 0.7 });
      this.later.add(m.p.tryGap, () => (this.generator.running || Math.hypot(c.root.position.x - stand.x, c.root.position.z - stand.z) > 3 ? m.finished() : pullAgain(n + 1)));
    };
    const set = c.sneakTo(stand, () => {
      if (this.generator.running) return m.finished();
      m.started();
      pullAgain(1);
    }, tries * m.p.tryGap + 2);
    if (!set) m.finished();
  }

  fallingOutWheelOptions(c: Companion): ReturnType<typeof rows.fallingOutWheelOptions> { return rows.fallingOutWheelOptions(this, c); }

  /** Whether she could see `at` (a person's feet) past a hedge, the barn's walls or a vehicle (npc/girlSight.ts). */
  girlSees(c: Companion, at: { x: number, y: number, z: number }): boolean { return girlSees(this, c, at); }

  updateStorm(dt: number, indoor: number): void { updateStorm(this, dt, indoor); } // npc/storm.ts, run by the weather's feature

  /** Carrying the can, the hose, the toolbox or the winch hook. */
  /** Whichever jerry can you're holding, else the red petrol one. */
  get can(): JerryCan {
    return this.premixCan?.held ? this.premixCan : this.dieselCan?.held ? this.dieselCan : this.petrolCan;
  }

  /** Pouring this can into that quad is a mistake: 'straight' petrol in a two-stroke, 'premix' in a four-stroke. */
  mixWrongFor(quad: Quad, can: { diesel: number; oil: number; }): "petrol" | "diesel" | "straight" | "premix" | null {
    if (quad.engine.params.petrolFussy) return can.diesel < 0.95 ? 'petrol' : null; // the UTV is a diesel too, but fussy about it
    if (quad.engine.params.runsOnDiesel) return null; // the tractor takes red diesel; what else goes in it isn't modelled
    if (can.diesel > 0.05) return 'diesel';
    if (quad.engine.params.strokes === 2) return can.oil < 0.002 ? 'straight' : null;
    return can.oil > 0.004 ? 'premix' : null;
  }

  get handsFull(): boolean {
    return this.petrolCan.held || this.premixCan.held || this.dieselCan.held || this.hose.held || this.toolbox.held || this.leads.held || this.bottles.some((b) => b.held) || this.feedBucket.held || !!this.heldBrushwood || !!this.heldWood || !!this.power.heldBattery() || this.winch?.state === 'carried' || !!this.bigs.carriedChain() || this.towRope?.state === 'carried' || !!this.toolBoard?.held || !!this.spares?.inHand // a new part off the shelf (#2189)
      || (!!this.bench && (!!this.bench.held || !!this.bench.old.inHand)); // an old part held up, or picked up again off the bench (#2190)
  }

  openPassengerMenu(): void { wheel.openPassengerMenu(this); }

  /** You tell her how to do something from the back. She learns if it's the right moment; at the wrong one, or again too soon, she doesn't. */
  coachHer(c: Companion, key: string): void {
    this.applyCoaching(c, key, true);
  }

  // Coaching her and your driving lessons (npc/talkActs.ts): by you or by the other girl, the girls who can teach you, and each step.
  applyCoaching(c: Companion, key: string, byYou: boolean): void { talkActs.applyCoaching(this, c, key, byYou); }
  lessonGirls(ridden: Parameters<typeof talkActs.lessonGirls>[1]): string[] { return talkActs.lessonGirls(this, ridden); }
  lessonOffers(id: string, ridden: QuadUnit | null): object[] { return talkActs.lessonOffers(this, id, ridden); }
  handleLessonEvent(e: talkActs.LessonEvent): void { talkActs.handleLessonEvent(this, e); }

  // Who you favour ----------------------------------------------------------

  favourQuad(unit: QuadUnit, amount: number): void { talkActs.favourQuad(this, unit, amount); } // her favourite quad ridden or washed (npc/talkActs.ts)

  /** What there is to take you to see now: a gate left open, the view up the hill, a quad left running that isn't hers (npc/girlSight.ts). */
  sightsFor(girl: Companion): object { return sightsFor(this, girl); }

  /**
   * A girl who got a sick quad going (npc/keepAlive.ts) goes and sits on the back of it, instead of switching it off, while it runs with nobody
   * on it. `forced` sends her whatever she thinks of it. Returns whether she set off.
   */
  sendToKeepAlive(c: Companion, unit: QuadUnit, forced = false): boolean {
    const q = unit.quad;
    if (!c.fsm.is('idle') || !q.engine.isRunning || q.rider || q.driver || q.passenger || q.isTipped || !c.canRidePillion(q)) return false;
    if (forced) q.startTrouble = Math.max(q.startTrouble, this.keepParams.hardStartCranks);
    else if (!c.keepAlive.wouldGo({ sick: c.quadSickness(q).sick, running: true, unattended: true, distance: c.root.position.distanceTo(q.position) })) return false;
    c.requestMount(q);
    return true;
  }

  // Places to be ------------------------------------------------------------

  // Places to be (npc/talkActs.ts): what the chooser reads, and the barn doorway in the rain, a doze in the sun, or off her spot.
  placesContext(): object { return talkActs.placesContext(this); }
  handlePlaceAction(a: talkActs.PlaceAction): void { talkActs.handlePlaceAction(this, a); }

  /** How bright and warm the sun is on the farm now (0..1): what makes it a day for dozing outside (world/dayReads.ts). */
  sunWarmth(): number { return sunWarmth(this.weather); }


  // Favours she asks for ----------------------------------------------------

  requestContext(ridden: QuadUnit | null): object { return asking.requestContext(this, ridden); }

  // Favours she asks for, done or let lapse, and reminding you of one when you talk to her (npc/talkActs.ts).
  handleRequestEvent(e: talkActs.RequestEvent): void { talkActs.handleRequestEvent(this, e); }
  remindOfFavour(her: Companion): void { talkActs.remindOfFavour(this, her); }

  // Rev-offs -----------------------------------------------------------------

  /** A girl can answer a blip from a running quad she's sat on with nobody at its controls. */
  revOffQuad(c: Companion): GirlQuad | null {
    const q = c.quad;
    return c.fsm.is('seated') && !q.rider && !q.driver && q.engine.isRunning ? q : null;
  }

  /** Blipping her friend's quad from beside it (the rock prank), as an offer for the chooser: she's keen as her rockPrankWeight says. */
  rockPrankOffers(c: Companion): { key: string; girl: string; weight: number; take: () => void; }[] {
    const r = this.rockPrank;
    const p = c.params;
    if (!r || r.quad || r.next > 0 || !p.rockPrankWeight) return [];
    const friend = this.companions.find((o) => o !== c && this.revOffQuad(o) && !o.holdingIdle && c.root.position.distanceTo(o.quad.position) <= p.rockPrankRange);
    return friend ? [{ key: 'rockPrank', girl: c.character.id, weight: p.rockPrankWeight, take: () => this.rockPrankNow(c, friend) }] : [];
  }

  /** She reaches over and gives her friend's quad a handful. */
  rockPrankNow(c: Companion, friend: Companion): void {
    const r = this.rockPrank;
    r.quad = friend.quad;
    r.until = this.revOff.clock + 0.4;
    r.next = 120;
    friend.quad.helperThrottle = 1;
    c.voice.say('rockPrank', { force: true });
    friend.voice.say('rockPrankAmy', { force: true });
  }

  // Names, whose quad, and hearing one (npc/quadTalkFeature.ts) ------------

  /** Who is at the controls of this quad: 'you', the girl driving it, or nobody. */
  quadUser(u: QuadUnit, ridden: QuadUnit | null): string | null {
    if (u === ridden) return 'you';
    return this.companions.find((c) => c.quad === u.quad && c.fsm.is('driving'))?.character.id ?? null;
  }

  // Sheltering in a cab --------------------------------------------------

  /** The cabs as somewhere to get in out of the weather, and her climbing into one (npc/ridingJobs.ts). */
  cabContext(): { id: string; x: number; z: number; open: boolean; seats: number; running: boolean; warm: boolean; }[] { return cabContext(this); }
  boardCab(c: Companion, kind: string, o: { passenger?: boolean; }|undefined): boolean { return boardCab(this, c, kind, o); }

  /** What the cab shelter needs to know about the girls and cabs right now. */
  cabShelterContext(): Parameters<Game['cabShelter']['force']>[1] {
    const cabKinds = ['utv', 'tor', 'crag'];
    return {
      rain: this.weather.rain,
      warmth: this.weather.warmth,
      cabs: this.cabContext(),
      girls: this.companions.map((c) => ({
        id: c.character.id,
        x: c.root.position.x,
        z: c.root.position.z,
        free: c.availability().free,
        interruptible: c.interruptible(), // the rain can get her up off a seat, or away from warming her hands
        cab: (c.onHayRide && this.bigs.allOf(cabKinds).find((b) => c.trailer === b.mount)?.unit?.id) || null, // a cab she is in is one that is here
      })),
    };
  }

  /** Acts on what the cab shelter decided (also the debug panel's button, through `sendToCab`): npc/ridingJobs.ts. */
  handleCabEvent(e: { type: string; girl: string; cab: string; reason?: string; start?: boolean; }): void { handleCabEvent(this, e); }

  // Ready and waiting -----------------------------------------------------

  /** The quad she'll sit on for you: your usual one, then her favourite, then the nearest, anywhere she can get on the back of. */
  readyQuadFor(c: Companion): Quad {
    const fit = (u: QuadUnit) => u.quad.hasPillion && !u.quad.isTipped && !u.quad.rider && !u.quad.driver && !u.quad.passenger && c.mayRide(u.quad) && c.canRidePillion(u.quad) && !this.herOn(u.quad);
    const free = this.girlUnits.filter(fit);
    const byId = (id: string | null | undefined) => free.find((u) => u.id === id);
    return byId(this.headStart.usual())?.quad ?? byId(c.voice.favourite)?.quad ?? free.sort((a, b) => a.quad.position.distanceTo(c.root.position) - b.quad.position.distanceTo(c.root.position))[0]?.quad ?? null;
  }

  askToWait(c: Companion, forced?: boolean): boolean { return asking.askToWait(this, c, forced); }

  // Sulking in the cab ---------------------------------------------------

  /** The girl sulking in this vehicle (a Tor or Crag), if one is in it. */
  sulkerIn(quad: Quad): Girl | null {
    const id = this.sulking.who;
    if (!id || !this.sulking.isIn(id)) return null;
    const c = this.companions.find((o) => o.character.id === id);
    return c && c.quad === quad ? c : null;
  }

  sendToCab(id: string, reason?: string, cab?: unknown): boolean { return asking.sendToCab(this, id, reason, cab); }

  // Warming their hands --------------------------------------------------

  // Warming hands and a head start on your usual quad (npc/warmActs.ts): what the chooser reads and what each event does.
  warmingContext(): object { return warmActs.warmingContext(this); }
  handleWarmingEvent(e: warmActs.WarmingEvent): void { warmActs.handleWarmingEvent(this, e); }
  headStartContext(): object { return warmActs.headStartContext(this); }
  handleHeadStartEvent(e: warmActs.HeadStartEvent): void { warmActs.handleHeadStartEvent(this, e); }

  // Sitting on it while it warms ---------------------------------------------

  /** Where she could sit while this vehicle warms: the back of a quad, or the passenger seat of a Tor, Crag or the UTV. null if there is nowhere. */
  warmSitSpot(c: Companion, unit: QuadUnit): { cab: string; back?: undefined; } | { back: boolean; cab?: undefined; } | null {
    const q = unit.quad;
    const cab = ['utv', ...CAB_KINDS].includes(this.bigs.of(unit)?.kind ?? '') ? unit.id : null;
    if (cab) {
      const mount = this.bigs.mountOf(cab);
      if (!(mount instanceof UtvMount)) throw new TypeError(`${cab} has no seats`);
      const slot = mount.slots.left;
      return slot && !slot.girl && !q.rider && !q.driver && !q.passenger ? { cab } : null;
    }
    if (q.tractor) return null;
    return c.canRidePillion(q) ? { back: true } : null;
  }

  /** She is starting your usual vehicle for you: from beside it as ever, or (mostly) sitting on it while it warms, maybe asking first. */
  warmUpFor(c: Companion, unit: QuadUnit, forced = false): void {
    const q = unit.quad;
    const spot = this.warmSitSpot(c, unit);
    const near = c.root.position.distanceTo(this.player.position);
    const mode = forced ? (spot ? 'sit' : 'beside') : this.warmSit.decide(!!spot, near);
    if (mode === 'ask') {
      c.voice.say('warmSitAsk', { urgent: true, force: true });
      const ask: NonNullable<Game['warmAsk']> = { c, unit, spot, done: false };
      this.warmAsk = ask;
      const pick = (sit: boolean) => () => {
        ask.done = true;
        if (sit) this.warmSitGo(c, unit, spot);
        else c.requestStart(q);
      };
      this.openWheel(`${c.name} asks`, [{ label: 'Go on', run: pick(true) }, { label: 'No, I\'ll take it', run: pick(false) }], null);
      this.player.lookEnabled = false;
      this.player.moveEnabled = false;
      return;
    }
    c.voice.say('headStartGo', { urgent: true, force: true });
    if (mode === 'sit') this.warmSitGo(c, unit, spot);
    else c.requestStart(q);
  }

  warmSitGo(c: Companion, unit: QuadUnit, spot: warmActs.WarmSpot|null): void { warmActs.warmSitGo(this, c, unit, spot); }

  // Practising on her own (npc/warmActs.ts): the quad she'd use, what the chooser reads, her going, and the panel's "go now".
  practiseUnitFor(c: Companion): ActUnit | null { return warmActs.practiseUnitFor(this, c); }
  practiseContext(): object { return warmActs.practiseContext(this); }
  handlePractiseGo(e: warmActs.PractiseEvent): void { warmActs.handlePractiseGo(this, e); }
  practiseNow(c: ActGirl, unit?: ActUnit | null): boolean { return warmActs.practiseNow(this, c, unit); }

  // What the girls make of the quads ------------------------------------------

  strengthIds(): string[] { return talkActs.strengthIds(this); } // the quads with a hidden strength, the only ones they have views about (npc/talkActs.ts)

  /** The truth for a quad and a kind of ground (a share like the strength), which the girls only work out by riding. */
  strengthTruth = (id: string, kind: string): ReturnType<typeof bonusFor> => bonusFor(this.girlUnits.find((u) => u.id === id)?.spec, kind);

  // Comparing notes --------------------------------------------------------

  /** The girls compare which quads shake them most (npc/comparingNotes.ts): each line, Amy's note in her logbook, and the swap to settle it. */
  comparingContext(): object { return talkActs.comparingContext(this); } // the girls, their buzz and whether anyone else is talking (npc/talkActs.ts)

  runComparing(steps: ReturnType<Game['comparing']['update']>): void {
    const byId = Object.fromEntries(this.companions.map((c) => [c.character.id, c]));
    for (const s of steps) {
      if (s.type === 'say') {
        if (s.spec) byId[s.girl]?.voice.sayQuad(s.kind, s.spec, { force: true });
        else byId[s.girl]?.voice.say(s.kind, { force: true });
      } else if (s.type === 'note') {
        const names = (this.comparing.last?.ranking ?? []).flatMap((id) => this.girlUnits.find((u) => u.id === id) ?? []).map((u) => shortName(u.name));
        this.notebook.noteRanking(names.slice(0, 3));
      } else if (s.type === 'swap') {
        // Each goes and sits on the other's pick, if she can.
        for (const [id, spec] of Object.entries(s.picks)) {
          const c = byId[id];
          const q = this.girlUnits.find((u) => u.id === spec)?.quad;
          if (c && q && c.fsm.is('idle') && q.hasPillion && c.mayRide(q) && c.canRidePillion(q) && !c.takenByOther(q)) c.requestBuzzSit(q);
        }
      }
    }
  }

  // Asleep on the back -----------------------------------------------------

  /** She wakes: with a start for a bump, a brake or a rough engine, gently if the ride stopped or you spoke to her. */
  napWoke(c: Companion, how: string): void {
    const start = how === 'jolt' || how === 'brake' || how === 'rough';
    c.voice.say(start ? 'napStart' : 'napGentle', { force: true });
  }

  // Calling them back (npc/callingBack.ts): the bell, the console's `reset`, the panel and the recall's feature call these.
  settleGirl(c: Companion): void { calling.settleGirl(this, c); }
  recallGirls(): void { calling.recallGirls(this); }
  ringBell(): void { calling.ringBell(this); }
  recallArrived(c: Companion, spot: calling.Spot): boolean { return calling.recallArrived(c, spot); }

  /** Tells whichever ride she is in (a cab, the tractor's arch, the tipping trailer) that she is leaving, so it doesn't send her back. */
  leaveRides(c: Companion): void {
    const t = c.trailer;
    if (!t || !c.onHayRide) return;
    const id = c.character.id;
    for (const b of this.bigs.allOf(['utv', ...CAB_KINDS])) if (b.mount === t) needs(b.ride, `the ${b.kind}'s riders`).dismiss(id); // whichever of two she is in (#1342)
    if (this.bigs.of(t)?.kind === 'tractor') this.mudguard.dismiss(id);
    if (t === this.tipTrailer) this.tipRide.dismiss(id);
  }

  // Tea on the rack ----------------------------------------------------------

  /** What tea on the rack needs to know (npc/tea.ts): the girls and the quads with racks. */
  teaContext(ridden: QuadUnit | null): Parameters<Game['tea']['offers']>[0] {
    const girls = this.companions.map((c) => ({ id: c.character.id, free: c.availability().free, x: c.root.position.x, z: c.root.position.z }));
    const quads = this.girlUnits.map((u) => {
      const q = u.quad;
      return { id: u.id, x: q.position.x, z: q.position.z, speed: Math.abs(q.speed), rider: u === ridden, driver: this.quadUser(u, ridden) !== 'you' ? this.quadUser(u, ridden) : null, tipped: q.isTipped, hasRack: !!q.mugAnchor };
    });
    return { girls, quads };
  }

  /** The loose state of this model on its vehicle (vehicle/trailerLoads.ts). */
  looseOf(model: THREE.Object3D<THREE.Object3DEventMap>): ReturnType<typeof looseOf> { return looseOf(model, this.loose.random); }

  /** Acts on tea on the rack (npc/tea.ts): putting a mug down (a choice she made, or the debug panel's), collecting it, losing it. */
  handleTeaEvent(e: TeaEvent): void {
    // The tea's events name only the girls and quads there.
    const girlOf = (id: string) => needs(this.companions.find((o) => o.character.id === id), `girl ${id}`);
    const unitOf = (spec: string) => needs(this.girlUnits.find((u) => u.id === spec), `quad ${spec}`);
    // A girl walks to the back of the quad, pauses, and does it (the same walk-up as for a prank).
    const sendTo = (girl: string, spec: string, act: () => void) => {
      const quad = unitOf(spec).quad;
      const c = girlOf(girl);
      const side = c.nearSide(quad);
      const p = quad.localToWorld(side * 0.85, 0, -0.95);
      const spot = { x: p.x, z: p.z };
      if (c.sneakTo(spot, act)) return true;
      this.tea.cancel(girl);
      return false;
    };
    const c = girlOf(e.girl);
    if (e.type === 'place') {
      // She brings a mug from the house in her hand, walks round to the back of the quad and sets it on the rack.
      const colour = e.girl === 'amy' ? 0x3a6ea5 : 0xb8322a;
      const mug = this.mugs.make(colour);
      mug.position.copy(c.root.position);
      if (!c.startCarry('mug', mug, carryWeight('mug'), { inHand: true })) {
        this.mugs.remove(mug);
        this.tea.cancel(e.girl);
        return;
      }
      c.voice.say('teaGo', { urgent: true, chance: 0.7 });
      const going = sendTo(e.girl, e.spec, () => {
        const u = unitOf(e.spec);
        const free = !u.quad.rider && !u.quad.driver && Math.abs(u.quad.speed) < 0.3;
        const rack = free && u.quad.mugAnchor?.getWorldPosition(new THREE.Vector3());
        if (!rack) {
          c.endCarry();
          this.mugs.remove(mug);
          return this.tea.cancel(e.girl);
        }
        c.putDownCarry(rack, 0, () => {
          if (!this.mugs.putMug(u.quad, mug)) return this.mugs.remove(mug);
          this.teaMugs[e.girl] = mug;
          this.tea.placed(e.girl, e.spec);
          c.voice.say('teaPlace', { urgent: true, chance: 0.9 });
        });
      });
      if (!going) {
        c.endCarry();
        this.mugs.remove(mug);
      }
    } else if (e.type === 'collect') {
      sendTo(e.girl, e.spec, () => {
        const u = unitOf(e.spec);
        const mug = this.teaMugs[e.girl];
        if (u.quad.rider || u.quad.driver || Math.abs(u.quad.speed) > 0.3 || !mug) return this.tea.cancel(e.girl);
        // She lifts it off the rack, has a drink, and that's the end of it.
        delete this.teaMugs[e.girl];
        this.tea.collected(e.girl);
        c.startCarry('mug', mug, carryWeight('mug'), {
          sip: true,
          onSipped: () => {
            const side = c.root.localToWorld(new THREE.Vector3(-0.35, 0, 0.3));
            c.putDownCarry(side, 0, () => this.mugs.remove(mug));
          },
        });
        c.voice.say('teaCollect', { urgent: true, chance: 0.8 });
      });
    } else if (e.type === 'fall') {
      const q = unitOf(e.spec).quad;
      this.mugs.drop(this.teaMugs[e.girl], q.velocity);
      delete this.teaMugs[e.girl];
      c.voice.say(e.shaken ? 'teaShaken' : 'teaFell', { force: true });
    }
  }


  // Lunch and the snack tin ---------------------------------------------------

  /** What lunch (npc/lunch.ts) needs to know: the hour, whether the tin is there, and how hungry each free girl is. */
  lunchContext(): { hour: number; tin: boolean; girls: { id: string; free: boolean; hunger: number; }[]; } {
    return {
      hour: this.daylight?.hour ?? 12,
      tin: !!this.biscuitTin,
      girls: this.companions.map((c) => ({ id: c.character.id, free: c.availability().free, hunger: c.needs.hunger })),
    };
  }

  /** Where a girl eats today: the Tor's tailgate when it is parked and dry, the bales, or the bales in the barn out of the rain. */
  lunchSpot(c: Companion): { where: string, tor?: Quad, spot?: RestSpot | null } {
    const tor = this.bigs.first('tor')?.unit?.quad;
    const here = c.root.position;
    const torParked = !!tor && Math.abs(tor.speed) < 0.3 && Math.hypot(tor.position.x - here.x, tor.position.z - here.z) < 70;
    const taken = new Set(this.companions.map((o) => o.restSpot?.id).filter(Boolean));
    const outside = this.restSpots.filter((s) => s.kind === 'bale' && !taken.has(s.id));
    const barn = this.restSpots.filter((s) => s.kind === 'shelter' && s.seat !== undefined && !taken.has(s.id));
    const where = whereToEat({ rain: this.weather.rain, torParked, balesFree: !!nearestSpot(outside, ['bale'], here, new Set(), 80) });
    if (where === 'tailgate') return { where, tor };
    return { where, spot: nearestSpot(where === 'barn' ? barn : outside, [where === 'barn' ? 'shelter' : 'bale'], here, new Set(), 200) ?? barn[0] ?? null };
  }

  /** Acts on lunch (npc/lunch.ts): she goes for her bag or the tin, takes the bag to where she eats, tucks in, shares with you, finishes. */
  handleLunchEvent(e: LunchEvent|null): void {
    if (!e) return;
    const c = this.companions.find((o) => o.character.id === e.girl);
    if (!c) return this.lunch.cancel(e.girl);
    const id = e.girl;
    const fail = () => this.endLunch(id, 'lost');
    if (e.type === 'fetch') {
      c.hold('lunch', 'having her lunch');
      c.voice.say('lunchOffer', { force: true });
      const car = this.lunchCar(id);
      const bag = lunchBag(this, id, true); // made behind the start card (start/propsAhead.ts)
      this.scene.add(bag);
      this.lunchWhere[id] = { bag };
      const rear = car ? car.model.localToWorld(new THREE.Vector3(0, 0, -2.4)) : c.root.position.clone();
      bag.position.set(rear.x, this.world.heightAt(rear.x, rear.z), rear.z);
      const grab = () => {
        const started = c.startCarry('bag', bag, 0.1, { onRaised: () => this.handleLunchEvent(this.lunch.gotBag(id)) });
        if (!started) fail();
      };
      // Her car is a few metres from the bag; she walks to it, or the bag is by her feet if the car has gone.
      if (!car) grab();
      else if (!c.sneakTo({ x: rear.x, z: rear.z + 0.8 }, grab, this.lunch.p.fetchTimeout - 5)) fail();
    } else if (e.type === 'go') {
      const w = this.lunchWhere[id];
      const pick = this.lunchSpot(c);
      if (!w || (pick.where !== 'tailgate' && !pick.spot)) return fail();
      w.where = pick.where;
      w.spot = pick.spot ?? null;
      if (pick.where === 'tailgate') {
        const q = needs(pick.tor, 'the Tor'); // the tailgate is chosen only with the Tor parked by her
        const gate = needs(q.tailgate, "the Tor's tailgate");
        const stand = q.model.localToWorld(new THREE.Vector3(0.1, 0, TOR_END - 1.3));
        const onGate = q.model.localToWorld(new THREE.Vector3(0.28, TOR_GATE.hingeY + 0.01, TOR_END - 0.18));
        w.q = q;
        const arrive = () => {
          const wasOpen = gate.want;
          gate.want = true;
          w.shut = !wasOpen;
          this.later.add(0.9, () => {
            const back = new THREE.Vector3(0, 0, -1).transformDirection(q.model.matrixWorld);
            if (!c.putDownCarry({ x: onGate.x, y: onGate.y, z: onGate.z }, Math.atan2(back.x, back.z), () => this.handleLunchEvent({ type: 'sat', girl: id }))) fail();
          });
        };
        if (!c.carryTo(stand, arrive)) fail();
      } else {
        const spot = needs(pick.spot, 'where she eats'); // checked above
        const yaw = needs(spot.yaw, 'which way the seat faces'); // every bale and shelter seat has one (npc/sitSpots.ts)
        const stand = c.restStandPoint(spot);
        const side = { x: stand.x + Math.cos(yaw) * 0.7, z: stand.z - Math.sin(yaw) * 0.7 };
        const down = () => {
          if (!c.putDownCarry({ x: side.x, z: side.z }, yaw, () => c.goRest(spot, { stay: Infinity }) || fail())) fail();
        };
        if (!c.carryTo(stand, down)) fail();
      }
    } else if (e.type === 'sat') {
      // Stood at the Tor's tailgate: she is eating as soon as the bag is on it.
      this.eatLunch(id);
    } else if (e.type === 'tin') {
      c.hold('lunch', 'having a biscuit');
      c.voice.say('biscuitGo', { force: true });
      const at = this.biscuitTin.front;
      if (!c.sneakTo({ x: at.x, z: at.z }, () => this.eatLunch(id), this.lunch.p.goTimeout - 5)) fail();
    } else if (e.type === 'eat') {
      if (e.kind === 'biscuit') this.biscuitTin.want(true);
    } else if (e.type === 'say') {
      c.voice.say(e.line, { force: true });
    } else if (e.type === 'join') {
      this.favour.add(id, this.lunch.p.joinFavour);
    } else if (e.type === 'end') {
      this.endLunch(id, e.why, true);
    }
  }

  /** She is in place: the eating starts (lunch.js says what is spoken). */
  eatLunch(id: string): void {
    for (const ev of this.lunch.startedEating(id)) this.handleLunchEvent(ev);
  }

  /** It is over, or it fell through: she lets go, the bag goes, the tailgate is put back and the lid comes down. */
  endLunch(id: string, why: string | undefined, ended = false): void {
    const c = this.companions.find((o) => o.character.id === id);
    const w = this.lunchWhere[id];
    if (!ended) this.lunch.cancel(id);
    delete this.lunchWhere[id];
    if (c) {
      c.release('lunch');
      c.dropCarry();
      if (c.isResting) c.leaveRest();
    }
    if (w?.bag) this.scene.remove(w.bag);
    if (w?.q && w.shut) needs(w.q.tailgate, "the Tor's tailgate").want = false;
    if (!Object.values(this.lunch.sessions).some((s) => s.kind === 'biscuit' && s.phase === 'eat')) this.biscuitTin.want(false);
  }

  /** Debug panel and console: this girl fetches her lunch now (or a biscuit), however hungry she is. */
  debugLunch(id: string, kind = 'lunch'): string {
    const c = this.companions.find((o) => o.character.id === id);
    if (!c) return 'no such girl';
    if (this.lunch.has(id)) return `${c.name} is already at it`;
    if (!c.availability({ asked: true }).free) return `${c.name} is busy: ${c.availability({ asked: true }).why}`;
    c.needs.hunger = Math.max(c.needs.hunger, 0.7);
    this.handleLunchEvent(this.lunch.begin(id, kind));
    return `${c.name} is off for her ${kind === 'lunch' ? 'lunch' : 'biscuit'}`;
  }

  // Flask at the top of the hill ------------------------------------------------

  /** The rock's seat as a rest spot (a girl sits on it like a bale) and the E prompt at it; the rock itself is built with the hill's props. */
  setupFlask(): void {
    const v = this.world.layout.hill?.viewpoint;
    this.flaskSpot = viewpointSpot(this.world.layout);
    if (!v) return;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(v.x, this.world.heightAt(v.x, v.z) + 0.5, v.z);
    proxy.rotation.y = v.yaw;
    this.scene.add(proxy);
    this.interaction.add({
      target: proxy,
      isAvailable: () => !this.handsFull && !this.player.isRiding && !this.flask.active && !!this.flaskGirl(),
      prompt: () => `Sit down with ${needs(this.flaskGirl(), 'a girl for the flask').name} and have a cup of tea from the flask`,
      feedback: 'own',
      interact: () => this.askForFlask(),
    });
  }

  /** The girl you'd share the flask with: the nearest one close enough, stood about or sat on a quad you've left. */
  flaskGirl(): Girl | null {
    const v = this.flaskSpot;
    if (!v || !this.fineForFlask()) return null;
    const near = this.companions
      .filter((c) => c.root.position.distanceTo(this.player.position) <= this.flask.p.askRange)
      .filter((c) => c.availability({ asked: true }).free || (c.fsm.is('seated') && c.quad && Math.abs(c.quad.speed) < 0.5))
      .sort((a, b) => a.root.position.distanceTo(this.player.position) - b.root.position.distanceTo(this.player.position));
    return near[0] ?? null;
  }

  fineForFlask(): boolean {
    return this.flask.fine({ rain: this.weather.rain, darkness: this.daylight?.darkness ?? 0 });
  }

  /** The weather as the flask module wants it. */
  flaskWeather(): { rain: number; darkness: number; cold: boolean; sunny: boolean; } {
    const w = this.weather;
    return { rain: w.rain, darkness: this.daylight?.darkness ?? 0, cold: w.warmth < 0.5, sunny: w.name === 'sunny' || w.name === 'sunny intervals' };
  }

  /** E at the rock: the girl beside you sits down with the flask. */
  askForFlask(girl: Companion | null = this.flaskGirl()): boolean {
    if (!girl || this.flask.active) return false;
    const e = this.flask.begin(girl.character.id, 'asked', { seated: girl.fsm.is('seated') });
    if (!e) return false;
    this.handleFlaskEvent(e);
    return true;
  }

  /** What the flask needs to know (npc/flask.ts) to suggest it: the girls' distance from the rock, and you. */
  flaskContext(ridden: QuadUnit | null): Parameters<Game['flask']['offers']>[0] {
    const v = this.flaskSpot;
    if (!v) return { girls: [], youDistance: Infinity, youSlow: false, weather: this.flaskWeather() };
    const girls = this.companions.map((c) => ({ id: c.character.id, free: c.availability().free, distance: this.mindsHost.waitingAtFoot(c) ? 0 : Math.hypot(c.root.position.x - v.x, c.root.position.z - v.z) }));
    const speed = ridden ? Math.abs(ridden.quad.speed) : 0;
    return { girls, youDistance: Math.hypot(this.player.position.x - v.x, this.player.position.z - v.z), youSlow: speed < 2, weather: this.flaskWeather() };
  }

  /** Acts on the flask (npc/flask.ts): she gets off or goes to the rock, the tea comes out, she speaks, it ends. */
  handleFlaskEvent(e: FlaskEvent): void {
    const c = this.companions.find((o) => o.character.id === e.girl);
    const v = this.flaskSpot;
    if (!c || !v) return this.flask.cancel();
    if (e.type === 'getOff') {
      c.hold('flask', 'having tea at the top of the hill');
      c.voice.say('flaskYes', { force: true });
      c.requestStandBeside(c.quad); // then update sends her up to the rock once she's on her feet
    } else if (e.type === 'go') {
      c.hold('flask', 'having tea at the top of the hill');
      if (e.how) c.voice.say(e.how === 'offer' ? 'flaskOffer' : 'flaskYes', { force: true });
      if (!c.goRest(v, { stay: Infinity })) {
        c.release('flask');
        this.flask.cancel();
      }
    } else if (e.type === 'pouring') c.startCup(this.mugs.makeFlask(), 'flask'); // sat down, nothing in her hands yet
    else if (e.type === 'pour') {
      this.putOutFlask();
    } else if (e.type === 'say') {
      c.voice.say(e.line, { force: true });
    } else if (e.type === 'end') {
      c.release('flask');
      if (c.isResting) c.leaveRest();
      this.clearFlask();
      if (e.why === 'done') {
        this.favour.add(e.girl, this.flask.p.favour + (this.favour.mood(e.girl) === 'favoured' ? this.flask.p.romanceFavour : 0));
        this.achievements.note('flask');
      }
    }
  }

  /** The flask and two mugs on the ground beside the rock, in its own frame. */
  putOutFlask(): void {
    this.clearFlask();
    const v = needs(this.flaskSpot, 'the flask rock'); // put out only once the farm has one
    const group = new THREE.Group();
    group.position.set(v.x, this.world.heightAt(v.x, v.z), v.z);
    group.rotation.y = v.yaw;
    // Her mug is in her hands; yours is on the ground beside the flask, and the flask's cup is the other.
    const flask = this.mugs.makeFlask();
    const mugs = [this.mugs.make(0x3a6ea5), this.mugs.makeFlaskCup()];
    const placed: [THREE.Object3D, number, number][] = [[flask, 1.15, 0.55], [mugs[0], 0.9, 0.7], [mugs[1], 1.35, 0.75]];
    placed.forEach(([o, x, z]) => {
      group.add(o);
      o.position.set(x, 0, z);
    });
    this.scene.add(group);
    group.userData = { mugs, age: 0 }; // the tea cools from the pour (npc/steamFeature.ts)
    this.flaskSet = group;
    const c = this.companions.find((o) => o.character.id === this.flask.girl);
    const mug = c && this.mugs.make(c.character.id === 'amy' ? 0xe6dfd0 : 0xb8322a);
    if (mug) {
      mug.position.copy(c.root.position);
      if (c.startCup(mug)) group.userData.hers = mug;
      else this.mugs.remove(mug);
    }
  }

  clearFlask(): void {
    for (const c of this.companions) this.mugs.remove(c.stopCup()); // her mug, or the flask while she pours
    if (!this.flaskSet) return;
    this.scene.remove(this.flaskSet);
    this.flaskSet = null;
  }

  /** What hangs on the barn's rack, and the coats left out over a quad's rack or a gate (npc/layersHost.ts). */
  showRack(): void {
    this.layers.showRack();
  }

  // Helmets and goggles -----------------------------------------------------

  /** Which open vehicle (its unit) a girl is sat on or driving, or null (npc/headgear.ts is about those). */
  girlRide(c: ActGirl): QuadUnit | null {
    if (!c.quad || !c.fsm.is('mounting', 'driving', 'seated', 'shuffling')) return null;
    const unit = this.units.find((u) => u.quad === c.quad);
    return unit && isOpenVehicle(unit.model) ? unit : null;
  }

  /** What helmets need to know (npc/headgear.ts): the girls, what they're on and the vehicles' speeds. */
  headgearContext(): object { return helmetActs.headgearContext(this); }

  /** Acts on helmets (npc/headgear.ts): a girl going to the hooks to take hers down (a choice she made, or asked) or hang it back up, and a fall. */
  handleHeadgearEvent(e: { type: string; girl: string; place?: string; from?: string; }|null): void { helmetActs.handleHeadgearEvent(this, e); }

  /** Puts each girl's helmet where headgear.js says it is: on her head, on a seat, on the ground, or not out. */
  syncHelmets(): void { helmetActs.syncHelmets(this); }

  hookPrompt(what: string): "Hang your helmet up" | "Put your helmet on" | "Hang your goggles up" | "Put your goggles on" {
    const y = this.headgear.you;
    return what === 'you' ? (y.helmet ? 'Hang your helmet up' : 'Put your helmet on') : y.goggles ? 'Hang your goggles up' : 'Put your goggles on';
  }

  /** E at the hooks, and the debug panel and console: yours on or off. */
  toggleYourGear(what: string): boolean { return helmetActs.toggleYourGear(this, what); }

  // Red diesel by mistake ----------------------------------------------------

  /** Jess takes the diesel can to a low quad and pours it in; Amy, near enough to see, tells her off. */
  /** What the red diesel mistake needs to know (npc/dieselMistake.ts): the girls and the quads' tanks. */
  dieselContext(ridden: QuadUnit | null): Parameters<Game['dieselMistake']['offers']>[0] {
    const girls = this.companions.map((c) => ({ id: c.character.id, free: c.availability().free, x: c.root.position.x, z: c.root.position.z }));
    const quads = this.girlUnits.map((u) => {
      const q = u.quad;
      return { id: u.id, x: q.position.x, z: q.position.z, speed: Math.abs(q.speed), rider: u === ridden, driver: this.quadUser(u, ridden) !== 'you' ? this.quadUser(u, ridden) : null, tipped: q.isTipped, space: q.fuel.space, level: q.fuel.level };
    });
    return { girls, quads };
  }

  /** Acts on the red diesel mistake (npc/dieselMistake.ts): Jess going to pour (a choice she made, or the debug panel's). */
  handleDieselEvent(e: DieselGo | null): void {
    if (!e) return;
    const m = this.dieselMistake;
    // It names only the girls and quads there.
    const c = needs(this.companions.find((o) => o.character.id === e.girl), `girl ${e.girl}`);
    const quad = needs(this.girlUnits.find((u) => u.id === e.spec), `quad ${e.spec}`).quad;
    const p = quad.localToWorld(c.nearSide(quad) * 0.85, 0, -0.95);
    const stay = m.p.pourSeconds + 1.6;
    const set = c.sneakTo({ x: p.x, z: p.z }, () => {
      if (quad.rider || quad.driver || Math.abs(quad.speed) > 0.3 || quad.isTipped) return m.finished();
      m.started();
      this.dieselJob = { spec: e.spec, left: m.p.pourSeconds, rate: m.p.litres / m.p.pourSeconds, girl: e.girl };
      c.voice.say('dieselPour', { urgent: true, chance: 0.9 });
      const amy = this.companions.find((o) => o.character.id === 'amy');
      if (amy && amy !== c && amy.root.position.distanceTo(quad.position) < m.p.amyRange && amy.chance('dieselCaught')() < m.p.amyChance) {
        const reply = () => this.later.add(3.5, () => c.voice.say('dieselCaughtReply', { force: true }));
        this.later.add(2.5, () => this.dieselJob && amy.voice.say('dieselCaught', { force: true }) && reply());
      }
    }, stay);
    if (!set) m.finished();
  }

  // Nicking your quad ---------------------------------------------------------

  /** She takes this quad off for a while; Amy, if she sees it go, objects. */
  startNick(c: prankActs.PrankGirl, quad: ActQuad): void { prankActs.startNick(this, c, quad); }

  /** What nicking your quad needs to know (npc/nicking.ts): what you're riding, where you are, the quads and the girls. */
  nickContext(ridden: QuadUnit | null): object { return prankActs.nickContext(this, ridden); }

  /** Acts on nicking your quad (npc/nicking.ts): Jess taking it (her choice). */
  handleNickEvent(e: { girl: string; spec: string; }): void { prankActs.handleNickEvent(this, e); }

  // The jump ------------------------------------------------------------------

  sendToRamp(c: Companion, line: string | null, o?: { asked?: boolean }): boolean { return asking.sendToRamp(this, c, line, o); }

  /** Whether she could take this quad off for a doughnut or the ramp: hers to ride, nobody on it or claiming it, and not yours. */
  freeToTake(c: Companion, u: QuadUnit): boolean { return c.mayRide(u.quad) && c.canDrive(u.quad) && !c.takenByOther(u.quad) && !this.herOn(u.quad) && u !== this.riddenUnit; }

  // Racing, the drag race and follow the leader (npc/racesHost.ts), for the chooser, the wheel, the panel and the console --------------------

  raceYou(ridden: QuadUnit | null): { riding: string | null; near: boolean; still: boolean; } { return this.racesHost.raceYou(ridden); }
  askForRace(ridden: QuadUnit | null): void { this.racesHost.askForRace(ridden); }
  raceContext(ridden: QuadUnit | null): object { return this.racesHost.raceContext(ridden); }
  handleRaceEvent(e: Parameters<Game['racesHost']['handleRaceEvent']>[0]): void { this.racesHost.handleRaceEvent(e); }
  dragYou(ridden: QuadUnit | null): { riding: string | null; near: boolean; still: boolean; stalled: boolean; throttle: number; across: number; } { return this.racesHost.dragYou(ridden); }
  askForDrag(ridden: QuadUnit | null): void { this.racesHost.askForDrag(ridden); }
  dragRoute(lane: number): ReturnType<Game['racesHost']['dragRoute']> { return this.racesHost.dragRoute(lane); }
  dragContext(ridden: QuadUnit | null): object { return this.racesHost.dragContext(ridden); }
  dragApproach(e: Parameters<Game['racesHost']['dragApproach']>[0], ridden: QuadUnit | null): void { this.racesHost.dragApproach(e, ridden); }
  convoyContext(ridden: QuadUnit | null): object { return this.racesHost.convoyContext(ridden); }
  handleConvoyEvent(e: Parameters<Game['racesHost']['handleConvoyEvent']>[0]): void { this.racesHost.handleConvoyEvent(e); }

  askNear(ridden: QuadUnit): { climb: boolean; pit: boolean; cones: boolean; drag: boolean; } { return asking.askNear(this, ridden); }

  // Asking the girls (npc/askingHer.ts): the contests, the panel, the console and the features call these.
  askedGirls(asked: boolean): { id: string; name: string; free: boolean; why?: string; }[] { return asking.askedGirls(this, asked); }
  askedOptions(ridden: QuadUnit | null, asked: boolean): Record<string, string[]> { return asking.askedOptions(this, ridden, asked); }
  askNow(kind: string, ridden?: QuadUnit | null): string[] { return asking.askNow(this, kind, ridden); }
  askGirls(kind: string): void { asking.askGirls(this, kind); }
  sendToDrive(c: Companion, quad: Quad, options: object): void { asking.sendToDrive(c, quad, options); }

  // The records, the challenges and the timed runs (npc/timedRunsHost.ts), for the chooser, the wheel, the board, the panel and the console --

  noteRecord(kind: string, who: string, value: number, quadId: string): ReturnType<Game['timedRuns']['noteRecord']> { return this.timedRuns.noteRecord(kind, who, value, quadId); }
  noteOutcome(id: string, outcome: string): void { this.timedRuns.noteOutcome(id, outcome); }
  startColdStart(): void { this.timedRuns.startColdStart(); }
  lineUpNow(): { score: number; inBays: number; ok: boolean; why: string; } { return this.timedRuns.lineUpNow(); }
  judgeLineUp(): { score: number; inBays: number; ok: boolean; why: string; } { return this.timedRuns.judgeLineUp(); }
  describeChallenges(): string { return this.timedRuns.describeChallenges(); }
  finishChallenge(kind: string, value: number): ReturnType<Game['timedRuns']['finishChallenge']> { return this.timedRuns.finishChallenge(kind, value); }
  noteChallenge(kind: string, value: number): ReturnType<Game['timedRuns']['noteChallenge']> { return this.timedRuns.noteChallenge(kind, value); }
  askForClimb(): void { this.timedRuns.askForClimb(); }
  climbContext(ridden: QuadUnit | null, kind: string): object { return this.timedRuns.climbContext(ridden, kind); }
  startHillClimb(e: Parameters<Game['timedRuns']['startHillClimb']>[0]): void { this.timedRuns.startHillClimb(e); }
  askForPit(): void { this.timedRuns.askForPit(); }
  askForCones(): void { this.timedRuns.askForCones(); }
  standCones(): void { this.timedRuns.standCones(); }
  startConeCourse(e: Parameters<Game['timedRuns']['startConeCourse']>[0]): void { this.timedRuns.startConeCourse(e); }

  // Pranks -----------------------------------------------------------------

  /** What the prank logic needs to know about the farm right now. */
  prankContext(ridden: QuadUnit | null): object { return prankActs.prankContext(this, ridden); }

  /** Leaves drifting down round you under the trees, dimmed with the daylight (world/autumn.js). */
  updateLeafFall(dt: number): void { updateLeafFall(this, dt); } // world/dayReads.ts, run by the weather's feature

  /** What the conkers need to know (npc/conkers.ts): where you are, and where each girl is and whether she is free to throw. */
  conkerContext(ridden: unknown): ReturnType<typeof prankActs.conkerContext> { return prankActs.conkerContext(this, ridden); }

  /** Jess throwing a conker at you, as an offer for the chooser (npc/conkers.ts). */
  conkerOffers(c: Companion, ridden: QuadUnit | null): object[] { return prankActs.conkerOffers(this, c, ridden); }

  /** The throw and what follows it: her arm goes back, the conker flies, it lands with a thock and a line (npc/conkers.ts). */
  handleConkerEvent(e: ConkerEvent): void { prankActs.handleConkerEvent(this, e); }

  /** Acts on pranks (npc/pranks.ts): starting one (a choice she made), being found out, putting a hidden thing back. */
  handlePrankEvent(e: PrankEvent): void {
    const a = e.prank;
    const girl = this.companions.find((c) => c.character.id === a.girl);
    if (e.type === 'start') this.startPrank(a, girl);
    else if (e.type === 'found') {
      girl?.voice.say('prankGiggle', { force: true });
      this.discoveries.learn(prankDiscovery(a));
      this.noteOutcome(a.girl, 'prankLanded');
    }
    else if (e.type === 'restore') {
      const thing = a.item === 'can' ? this.petrolCan : this.toolbox;
      const item = a.item; // a prank that hid something names it
      const home = item === undefined ? undefined : this.itemHome[item];
      if (item !== undefined && home && !thing.held && !thing.carried) this.restoreItem(girl, thing, item, home);
    }
    if ((e.type === 'resolved' || e.type === 'restore') && a.item !== undefined) delete this.itemHome[a.item];
  }

  /** Time's up: she goes and fetches it back to where it was, or just puts it back if she's busy. */
  restoreItem(girl: Companion | undefined, thing: prankActs.PrankThing, kind: string, home: prankActs.Home): void { prankActs.restoreItem(this, girl, thing, kind, home); }

  /** She sets off to do it; it only happens if it's still fair game when she gets there. */
  startPrank(a: prankActs.Prank, girl: Companion | undefined): void { prankActs.startPrank(this, a, girl); }

  // Things left lying about (items/lostThings.ts) ---------------------------------

  /** What can be left in the field: the thing, where it belongs and what a girl carries it as. */
  lostItems(): Record<string, LostEntry | undefined> {
    const L = this.world.layout;
    const bench = L.bench.height;
    const items = {
      leads: { item: this.leads, home: { x: L.benchLeads.x, z: L.benchLeads.z, yaw: L.benchLeads.yaw, y: bench }, carry: 'leads' },
      oilBottle: { item: this.oilBottle, home: this.bottlesHost.shelfHome('oilBottle'), carry: 'bottle' },
      coolantBottle: { item: this.coolantBottle, home: this.bottlesHost.shelfHome('coolantBottle'), carry: 'bottle' },
      antiGelBottle: { item: this.antiGelBottle, home: this.bottlesHost.shelfHome('antiGelBottle'), carry: 'bottle' },
    };
    return items; // looked up by the name a fetch gives
  }

  grassCoverAt(x: number, z: number): number { return grassCoverAt(this, x, z); } // how much long grass is over (x, z) (items/grassCover.ts)

  /** Whether `item` is lying on the open ground (not held, carried, stood in a bed, on the bench or joined to a quad). */
  onTheGround(item: { held?: unknown, carried?: unknown, model: THREE.Object3D }): boolean {
    if (item.held || item.carried || item.model.parent !== this.scene || !item.model.visible) return false;
    const m = item.model.position;
    return Math.abs(m.y - this.world.heightAt(m.x, m.z)) < 0.12;
  }

  /** What a girl who comes across a thing left lying might do (chooser.js): bring it back, as an offer. */
  lostOffers(c: Companion): { take: () => void; key: "fetchLost"; girl: string; kind: string; weight: number; }[] {
    const id = c.character.id;
    const ctx = {
      girls: [{ id, x: c.root.position.x, z: c.root.position.z, free: c.availability().free, weight: this.lost.weightFor(id) }],
      cover: (x: number, z: number) => this.grassCoverAt(x, z),
    };
    return this.lost.offers(ctx).map((o) => ({ ...o, take: () => this.handleLostEvent(this.lost.take(o)) }));
  }

  /** She walks up to it, and either carries it back to its place in front of her or, if it's Jess in a mood, pockets it until you ask. */
  handleLostEvent(e: FetchEvent): void {
    const c = this.companions.find((o) => o.character.id === e.girl);
    const entry = this.lostItems()[e.kind];
    const at = this.lost.lying[e.kind];
    if (!c || !entry || !at) return this.lost.finish();
    const thing = entry.item;
    const from = c.root.position;
    const d = Math.hypot(from.x - at.x, from.z - at.z) || 1;
    const spot = { x: at.x + ((from.x - at.x) / d) * 0.55, z: at.z + ((from.z - at.z) / d) * 0.55 };
    const act = () => {
      if (thing.held || thing.carried || this.lost.kept[e.kind]) return this.lost.finish();
      thing.model.visible = true;
      thing.lostHidden = false;
      if (e.keep) {
        thing.model.position.y = -50; // out of the world and out of reach until she hands it over
        this.lost.keep(e.kind, e.girl);
        c.voice.say('prankGiggle', { force: true });
        return this.lost.finish();
      }
      const ok = this.carryThing(c, thing, entry.carry, entry.home, () => {
        this.lost.recovered(e.kind);
        this.lost.finish();
      });
      if (!ok) this.lost.finish();
    };
    if (!c.sneakTo(spot, act)) this.lost.finish();
  }

  /** The debug panel and console: leave a thing lying in the grass, a few metres ahead of you. */
  debugLoseThing(kind: string): void {
    const entry = this.lostItems()[kind];
    if (!entry || entry.item.held) return this.hud.toast(entry ? 'Put it down first' : 'Nothing by that name');
    const p = this.player.position;
    const yaw = this.player.yaw;
    entry.item.putDown(new THREE.Vector3(p.x - Math.sin(yaw) * 6, 0, p.z - Math.cos(yaw) * 6), yaw);
    this.lostLook.wait = 0; // looked at on the next frame (items/lostThingsFeature.ts)
  }

  /** You asked Jess for it: it's at your feet. */
  askForLost(c: Companion, kind: string): void {
    if (!this.lost.askFor(kind, c.character.id)) return;
    this.giveLostBack(kind, this.player.position);
    c.voice.say('prankGiggle', { force: true });
  }

  /** A thing Jess kept goes back down: at `where` (your feet), or at its place if she gave in. */
  giveLostBack(kind: string, where: THREE.Vector3): void {
    const entry = this.lostItems()[kind];
    if (!entry) return;
    const home = entry.home;
    const yaw = this.player.yaw;
    const at = where ? new THREE.Vector3(where.x - Math.sin(yaw) * 0.7, 0, where.z - Math.cos(yaw) * 0.7) : new THREE.Vector3(home.x, 0, home.z);
    entry.item.putDown(at, where ? yaw : home.yaw);
    if (!where && home.y !== undefined) entry.item.model.position.y = home.y;
    this.lost.recovered(kind);
  }

  /** The item as a girl carries it: 'can' or 'toolbox'. */
  carryWeightOf(thing: CarriedThing, kind: string): number {
    if (kind !== 'can') return carryWeight(kind);
    if (!thing.params) throw new TypeError('a can with no params');
    const p = thing.params;
    return carryWeight('can', thing.litres, 'capacity' in p && typeof p.capacity === 'number' ? p.capacity : undefined); // a can's size
  }

  /**
   * She's at `thing` (a jerry can or the toolbox, standing on the ground): she picks it up, walks it to `dest` ({ x, z, yaw, y? }) and sets it down,
   * then `onDown()`. False if she can't take it. If she's called away on the way it's set down where she is.
   */
  carryThing(girl: Companion, thing: CarriedThing, kind: string, dest: { x: number, z: number, yaw: number, y?: number }, onDown?: (() => void) | null): boolean {
    const down = (pos: { x: number; z: number; }, yaw: number) => {
      thing.carried = false;
      thing.putDown(pos, yaw);
      if (dest.y !== undefined && Math.hypot(pos.x - dest.x, pos.z - dest.z) < 0.01) thing.model.position.y = dest.y;
      onDown?.();
    };
    const started = girl.startCarry(kind, thing.model, this.carryWeightOf(thing, kind), {
      onLowered: down,
      onRaised: () => {
        // Walks up to it from wherever she is, stopping just short, and bends to set it down.
        const here = girl.root.position;
        const d = Math.hypot(here.x - dest.x, here.z - dest.z) || 1;
        const near = { x: dest.x + ((here.x - dest.x) / d) * 0.55, z: dest.z + ((here.z - dest.z) / d) * 0.55 };
        if (!girl.carryTo(near, () => girl.putDownCarry({ x: dest.x, y: dest.y, z: dest.z }, dest.yaw))) girl.dropCarry();
      },
    });
    if (started) thing.carried = true;
    return started;
  }

  // Talking to her (interaction/girlWheel.ts): her interactable, the workshop's wheels, the passenger feature and the tryst call these.
  openCompanionMenu(c: Companion): void { wheel.openCompanionMenu(this, c); }
  openWheel(title: string, options: wheel.WheelOption[], her: Companion | null = null): void { wheel.openWheel(this, title, options, her); }
  closeMenu(): void { wheel.closeMenu(this); }

  // Riding ---------------------------------------------------------------

  /** Getting on and off (player/getOnOff.ts), for the console, the scenes, the smoke test and the seat moves. */
  mount(unit: RideUnit): void { mount(this, unit); }
  tryDismount(): void { tryDismount(this); }
  findDismountSpot(quad: Quad, candidates: number[][]|undefined, lift: number): THREE.Vector3 | null { return findDismountSpot(this, quad, candidates, lift); }
  hintHandbrake(quad: Quad): void { hintHandbrake(this, quad); }
  getOffBack(): boolean { return getOffBack(this); }
  canSitOnBack(quad: Quad): boolean { return canSitOnBack(this, quad); }
  sitOnBack(unit: RideUnit): void { sitOnBack(this, unit); }
  benchMountOf(quad: Quad): ReturnType<typeof benchMountOf> { return benchMountOf(this, quad); }

  /** A moving quad you can't catch hold of (whether or not anyone is on it). */
  tooFastToMount(quad: Quad): boolean {
    return quad.speed > this.player.params.mountSpeed;
  }

  /** The companion at the controls of this quad and still going, if any. */
  herDriving(quad: Quad): Girl | null {
    return this.companions.find((c) => c.quad === quad && c.fsm.is('driving') && c.drive?.phase !== 'stop') ?? null;
  }

  /** A race, drag race, follow the leader or recall is on, so a girl shouldn't walk out of it. */
  eventOn(): boolean {
    return this.race.active || this.drag.active || this.convoy.active || !!this.recalling;
  }

  /** The panel's and the console's engine swap: true takes the engine out onto the floor by the parts rack, false fits the first spare that suits it. Same as the bench. */
  debugEngineOut(unit: QuadUnit, out: boolean): void {
    if (out && canPull(unit)) this.hud.toast(this.bench.pullEngine(unit));
    else if (!out && unit.engineOut && fitIndex(this.spares.engines, unit) >= 0) this.hud.toast(this.bench.fitEngine(unit, 1));
  }

  // The bucket list ----------------------------------------------------------

  achievementUnlocked(a: Achievement): void {
    this.hud.toast(`\u2713 ${a.name}  (+${a.points})`, 3.5);
    this.audioHub.chime();
    if (this.hud.bucketOpen) this.showBucketList();
  }

  /** A quiet toast and nothing else: it isn't a prize, and the girls don't remark on it. */
  discoveryLearnt(): void {
    this.hud.toast('Added to your notebook', 3);
    if (this.hud.bucketOpen) this.showBucketList();
  }

  /** The bucket list's pages, then (from a fresh spread) the notebook's "Things I've learnt". */
  notebookPages(): Game['bucketPages'] {
    const list = paginate(this.achievements.entries()).map((pg) => ({ ...pg, title: 'Bucket list' }));
    if (list.length % 2) list.push({ lines: [], title: 'Bucket list' });
    const learnt = paginate(this.discoveries.entries(), 7).map((pg) => ({ ...pg, title: 'Things I\'ve learnt' }));
    return [...list, ...learnt];
  }

  showBucketList(): void {
    this.bucketPages = this.notebookPages();
    const shown = this.hud.showBucket(this.bucketPages, this.achievements.score(), this.bucketSpread ?? 0, this.discoveries.score());
    this.bucketSpread = shown.spread;
    this.bucketSpreads = shown.count;
  }

  /** Turns the notebook's page (+1 forward, -1 back). */
  turnBucketPage(by: number): void {
    this.bucketSpread = Math.max(0, Math.min((this.bucketSpread ?? 0) + by, (this.bucketSpreads ?? 1) - 1));
    this.showBucketList();
  }

  toggleBucketList(): void {
    if (this.hud.bucketOpen) this.hud.hideBucket();
    else this.showBucketList();
  }

  // Loop -----------------------------------------------------------------

  /**
   * The vehicles' wear (vehicle/detail/wear.ts) is baked a piece at a time after loading rather than during it (about 150 ms a
   * vehicle): `budgetMs` of it a frame, more behind the start card where nothing moves. Until a vehicle is baked it shows no edges. Returns whether
   * every vehicle is baked.
   */
  bakeWear(budgetMs: number): boolean {
    const start = performance.now();
    for (const unit of this.units) {
      const coat = unit.mud?.coat;
      while (coat?.bakeStep()) if (performance.now() - start > budgetMs) return false;
    }
    for (const t of [this.trailer, this.tipTrailer, this.sprayer, this.harrows]) while (t?.coat?.bakeStep()) if (performance.now() - start > budgetMs) return false; // and the trailers'
    return true;
  }

  frame(): void {
    // Under the fps cap a screen tick that comes too soon is skipped whole: no time passes, and keys pressed wait for the next frame.
    const started = performance.now();
    const due = nextFrameAt(started / 1000, this.frameDueAt, this.graphics.maxFps);
    if (due === null) return;
    this.frameDueAt = due;
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), MAX_FRAME_DT);
    const input = this.input;
    const fs = this.frameState; // what the features on the list are handed (core/feature.ts): filled in as the frame works each out
    fs.dt = dt;
    fs.input = input;
    fs.auto = this.girlsAuto; // and again below, where the frame reads it: a console command can change it in between
    this.padHost.poll(dt);
    // Paused: the farm as it stands behind the card and nothing else, so no time passes. Nothing moves, so it is drawn when the pause
    // starts, the window changes and twice a second; the first frame runs regardless, to place everything behind the start screen.
    this.setPaused(this.isPaused());
    if (this.photos.modeActive && this.paused) this.photos.exitMode(); // the pause card ends photo mode
    const fb = this.frameBreakdown;
    fb.begin(started); // from the frame's start, so what is built ahead below is a stage of its own and never another's (#1783)
    const baked = this.firstFrameDone && this.bakeWear(this.paused ? 24 : 2); // 24 ms behind the card, where nothing moves and "Ready" waits for it (#1429)
    fs.baked = !!baked;
    // The features here run behind the card as well as in play (src/features.ts): the lane's traffic made ahead, then what stands still merged,
    // the start card's finishing and the girls' changes of clothes.
    this.features.run('building ahead: traffic', fs, this.guard, this);
    if (this.paused && this.firstFrameDone) this.card.ahead(baked); // the girls' belts laid, and what arrives in play built, before play (#1818, #1801)
    this.features.run('building ahead: card', fs, this.guard, this);
    fb.lap('building ahead', performance.now());
    if (this.paused && this.firstFrameDone) {
      this.guard.dropFrame(); // a paused frame is not timed, so its stocking is not added to the next one's
      this.bench.hand.sounds.attach(); // the workshop's sounds made behind the card, once the sound is built, not in play (#2191)
      this.dayEnd.update(dt); // a fade to the next day carries on if the pointer lock is let go of
      if (this.redraw || started - (this.pausedDrawAt ?? 0) > 500) {
        this.renderer.render(this.scene, this.camera);
        this.redraw = false;
        this.pausedDrawAt = started;
      }
      this.stutters.paused(this.renderer.info.programs?.length ?? 0); // what is prepared or drawn behind the card is not the first played frame's
      input.endFrame();
      return;
    }
    // Photo mode: the world stands still, so none of the game below runs; the camera flies, the held poses show and the shutter goes.
    if (this.photos.modeActive) {
      this.guard.dropFrame();
      this.photos.modeFrame(dt, input);
      this.renderer.render(this.scene, this.camera);
      this.photos.afterRender();
      input.endFrame();
      return;
    }
    this.features.beginFrame(dt, this.graphics.featureSliceMs); // which of the slower features run this frame, in their slice (#1892)
    this.farmKeeper.update(dt);
    this.dayEnd.update(dt);
    this.features.run('input and prompts: later', fs, this.guard, this);

    if (input.wasPressed('KeyH')) this.hud.toggleHelp();
    if (input.wasPressed('Backquote')) this.debugGui.toggle();
    if ((input.wasPressed('Backslash') || input.wasPressed('IntlBackslash')) && !this.console.visible) this.console.open();
    if (input.wasPressed('KeyJ')) this.toggleHitch();
    if (input.wasPressed('KeyM')) {
      this.farmMap.toggle();
      this.achievements.note('map');
    }
    if (input.wasPressed('Tab')) this.toggleBucketList();
    if (this.hud.bucketOpen) {
      if (input.wasPressed('ArrowRight')) this.turnBucketPage(1);
      if (input.wasPressed('ArrowLeft')) this.turnBucketPage(-1);
    }
    if (input.wasPressed('KeyN')) {
      this.audioHub.params.muted = !this.audioHub.params.muted;
      this.hud.toast(this.audioHub.params.muted ? 'Sound off' : 'Sound on', 1.2);
    }

    // 7: raise the camera, 8: photo mode (photos/photoHost.ts), and 6 to wave, unless you are in a menu or with a girl in the barn.
    const noPhoto =
      this.menu.isOpen || this.bench.isOpen || this.notebook.isOpen || this.bench.manual?.isOpen || this.sparesShelf.isOpen || this.keyBoard.isOpen || this.jobBoardView.isOpen ||
      this.classifiedsView.isOpen || this.moneyTin.isOpen || this.storiesView.isOpen || this.shedView.isOpen || this.photos.view.isOpen || this.tryst;
    if (input.wasPressed('Digit7') && !noPhoto) this.photos.press();
    if (input.wasPressed('Digit8') && !noPhoto) this.photos.enterMode();

    // 6: wave. Close girls wave back, a free girl further off comes over, a driving one pulls up (npc/playerWave.ts).
    if (input.wasPressed('Digit6') && !noPhoto) this.waveAtGirls();

    for (const unit of this.units) {
      unit.quad.setRemote(null);
      unit.quad.pushDir = 0;
    }
    let pouring = false;
    this.washing = null;
    if (this.menu.isOpen) {
      this.menu.handleInput(input);
      if (!this.menu.isOpen) this.closeMenu();
    } else if (this.player.isRiding && this.player.seat === 'pillion') {
      // On the back: Enter to talk to her about the ride, E to get off once she has stopped.
      this.interaction.clear();
      // E at a free seat moves you to it (vehicle/seatMoveHost.ts).
      if (wheel.talkPressed(this, input)) wheel.openPassengerMenu(this);
      else if (input.wasPressed('KeyE') && !this.seatMoveHost.tryMove()) this.getOffBack();
    } else if (this.player.isRiding) {
      this.interaction.clear();
      const ridden = needs(this.riddenUnit, 'the vehicle you are at the controls of'); // riding and not on the back
      ridden.quad.handleFrameInput(dt);
      if (ridden.quad.bike?.takeFall()) throwOff(this, ridden);
      else {
        pressSpace(this, ridden.quad, null); // the parking brake
        if (input.wasPressed('KeyE') && !this.seatMoveHost.tryMove()) this.tryDismount(); // E at a free seat moves you to it instead
        // Enter talks to the girl you are looking at, from the seat too, or opens your own wheel (a race and the rest).
        if (wheel.talkPressed(this, input)) {
          const her = wheel.lookedGirl(this);
          if (her) wheel.openCompanionMenu(this, her);
          else wheel.openYourWheel(this);
        }
      }
    } else if (this.bench.isOpen) {
      this.interaction.clear();
      this.bench.handleInput(input);
    } else if (this.notebook.isOpen || this.bench.manual?.isOpen) {
      this.interaction.clear();
      (this.bench.manual?.isOpen ? this.bench.manual : this.notebook).handleInput(input); // Amy's logbook, or the workshop manual (#221)
    } else if (this.sparesShelf.isOpen || this.keyBoard.isOpen) {
      this.interaction.clear();
      (this.keyBoard.isOpen ? this.keyBoard : this.sparesShelf).handleInput(input); // the parts rack's close-up, or the key board's
    } else if (this.jobBoardView.isOpen) {
      this.interaction.clear();
      this.jobBoardView.handleInput(input);
    } else if (this.storiesView.isOpen) {
      this.interaction.clear();
      this.storiesView.handleInput(input);
    } else if (this.moneyTin.isOpen) {
      this.interaction.clear();
      this.moneyTin.handleInput(input);
    } else if (this.shedView.isOpen) {
      this.interaction.clear();
      this.shedView.handleInput(input);
    } else if (this.classifiedsView.isOpen) {
      this.interaction.clear();
      this.classifiedsView.handleInput(input);
    } else if (this.photos.view.isOpen) {
      this.interaction.clear();
      this.photos.view.handleInput(input);
    } else if (this.tryst) {
      this.interaction.clear();
      input.takeWheelSteps();
    } else {
      input.takeWheelSteps();
      const focused = this.interaction.update(this.player, this.player.params.interactRange);
      // Looking at a quad lets you work its ignition, starter and choke from beside it.
      if (focused?.unit) {
        focused.unit.quad.setRemote(input);
        focused.unit.quad.handleFrameInput(dt);
        this.tools.dipKeys(focused.unit, input, dt, !this.coolantBottle.held && !this.antiGelBottle.held); // Y the dipstick, U the tank (#224)
        this.lastUnit = focused.unit;
      }
      if (focused && !focused.person && input.wasPressed('KeyE')) {
        // Worked out before the act, which changes what you hold: a prompt that only gives a reason (a full can) did nothing, so no sound.
        const cue = normalisePrompt(focused.prompt())?.action ? cueFor(focused) : null;
        if (!focused.interact) throw new TypeError('a thing to use with nothing to do');
        focused.interact();
        if (cue) this.audioHub.useCue(cue);
      }
      pressSpace(this, null, focused); // Space gets you on or in the vehicle you look at (#2119); E is for its parts and the rest

      if (wheel.talkPressed(this, input)) {
        if (focused?.person) wheel.openCompanionMenu(this, focused.person);
        else wheel.openYourWheel(this);
      }
      else if (!focused && input.wasPressed('KeyE') && this.winch) {
        // The winch hook on a tree: E on a trunk hooks it, E on the hooked trunk takes it off.
        const tree = this.towing.winchTreeLooked();
        if (tree && this.winch.state === 'carried') this.winch.hookTree(tree);
        else if (tree && this.winch.anchor === tree) this.winch.unhook(this.camera);
      }
      this.pushOnFoot(input, focused?.unit);
      // Holding E pours fuel or fills the can.
      this.wrongMix = null;
      if (!input.isDown('KeyE')) this.eHeld = 0;
      if (focused?.hold && input.isDown('KeyE') && focused.hold(dt)) pouring = true;
      // The winch hook, tow chain and tow rope are taken with E at where they are kept (items/towKitHost.ts) and put back with G.
      // Putting something down makes its small sound: whatever G did, if your hands are empty of what they held.
      const putting = input.wasPressed('KeyG') && this.handsFull;
      if (input.wasPressed('KeyG')) {
        if (this.winch?.state === 'carried') this.winch.stow();
        else if (this.bigs.carriedChain()) needs(this.bigs.carriedChain(), 'the chain you carry').stow();
        else if (this.towRope.state === 'carried') this.towRope.stow();
      }
      if (this.hose.held && input.wasPressed('KeyG')) this.hose.putBack();
      else if (this.can.held && input.wasPressed('KeyG')) this.tools.putCanDown();
      else if (this.toolbox.held && input.wasPressed('KeyG')) this.tools.putToolboxDown();
      else if (this.leads.held && input.wasPressed('KeyG')) this.tools.putLeadsDown();
      else if (this.bottles.some((b) => b.held) && input.wasPressed('KeyG')) this.tools.putInFront(needs(this.bottles.find((b) => b.held), 'the bottle you hold'));
      else if (this.feedBucket.held && input.wasPressed('KeyG')) this.tools.putFeedBucketDown();
      else if (this.heldBrushwood && input.wasPressed('KeyG')) this.fireHost.putDown();
      else if (this.heldWood && input.wasPressed('KeyG')) this.tractorWork.putWoodDown();
      else if (this.power.heldBattery() && input.wasPressed('KeyG')) this.power.putBatteryDown();
      else if (this.toolBoard.held && input.wasPressed('KeyG')) this.toolBoard.putDown();
      if (putting && !this.handsFull) this.audioHub.useCue('putDown');
    }
    this.features.run('input and prompts: dip', fs, this.guard, this);
    fb.lap('input and prompts', performance.now());
    this.accumulator += dt;
    while (this.accumulator >= FIXED_DT) {
      this.fixedUpdate(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }
    const alpha = this.accumulator / FIXED_DT;
    fb.lap('physics', performance.now());

    this.features.run('vehicles: passenger', fs, this.guard, this);
    for (const unit of this.units) unit.listenerOnBoard = unit === this.boardUnit;
    for (const unit of this.units) unit.update(dt, alpha);
    fb.lap('vehicles', performance.now());
    const ridden = this.riddenUnit;
    fs.ridden = ridden;
    this.talkFloor.left = Math.max(0, this.talkFloor.left - dt);
    this.features.run('farm features: faults', fs, this.guard, this);
    this.skills.update(dt);
    // With the girls' autonomy off (console: girls.autonomy) nothing new starts on their own; what is under way carries on.
    fs.auto = this.girlsAuto;
    this.features.run('farm features: remarks and rides', fs, this.guard, this);
    this.features.run('farm features: practising', fs, this.guard, this);
    this.bell.update(dt);
    this.features.run('farm features: lane', fs, this.guard, this);
    this.racesHost.helpOnGrid(dt);
    this.features.run('farm features: air', fs, this.guard, this);
    fb.lap('farm features', performance.now());
    this.features.run('girls: village', fs, this.guard, this);
    calling.watchNotices(this, dt);
    for (const c of this.companions) {
      c.update(dt, c.quad.unit.vibration, {
        world: this.attentionWorld, // who and what is about, for what she looks at (attention.js)
        position: this.camera.position,
        forward: this.camera.getWorldDirection(this.viewForward),
        talking: (this.menu.isOpen && this.talkingTo === c) || this.tryst?.girl === c,
      });
      c.sounds.ensure();
      c.voice.update(dt, {
        listener: this.camera.position,
        ridden,
        units: this.girlUnits,
        drivers: this.wearWatch.drivers,
        ledger: this.wearWatch.ledger,
        left: this.wearWatch.left,
        drip: this.carbDrip,
        coolantPatches: this.coolantLeak.patches,
        history: this.history,
        menuOpen: this.menu.isOpen, helmet: this.headgear.wearing(c.character.id), room: this.audioHub.room, // her helmet on, and the barn's (voiceRoom.js)
        talkingToHer: this.menu.isOpen && this.talkingTo === c,
        weather: this.weather,
        terraceSlope: this.world.heights.hill ? (x, z) => needs(this.world.heights.hill, 'the hill').terraceSlope(x, z) : null, moor: this.world.moorSense(this.flocks),
        pouring,
        wrongMix: pouring ? this.wrongMix : null,
      });
    }
    fb.lap('girls', performance.now());
    const board = this.boardUnit;
    if (!this.debugCamera) this.player.update(dt, alpha, board ? board.vibration : null);
    this.features.run('player and items: rumble', fs, this.guard, this);
    this.can.pouring = pouring;
    this.petrolCan.update(dt);
    this.premixCan.update(dt);
    this.dieselCan.update(dt);
    this.features.run('player and items: tow', fs, this.guard, this);
    this.workshop.update(dt);
    this.bench.update(dt);
    this.features.run('player and items: power', fs, this.guard, this);
    this.notebook.update(dt);
    this.sparesShelf.update(dt);
    fb.lap('player and items', performance.now());
    this.audioHub.setPouring(pouring && !this.bench.hand.ownSound, dt); // a job by hand's hold makes its own sound (#2191)
    this.features.run('audio: hub', fs, this.guard, this);
    this.rideWind.update(dt, board ? board.quad.speed : 0);
    fb.lap('audio', performance.now());
    this.features.run('world, weather and effects: lights', fs, this.guard, this);
    this.generatorStart.update(dt);
    this.tidyLoad.update(dt);
    this.features.run('world, weather and effects: boards', fs, this.guard, this);
    this.world.update(dt, board ? board.quad.position : this.player.position, this.camera, this.guard);
    this.features.run('world, weather and effects: weather', fs, this.guard, this);
    fb.lap('world, weather and effects', performance.now());
    this.features.run('hud: bucket list', fs, this.guard, this);
    this.photos.update(dt);
    fb.lap('hud', performance.now());

    this.renderer.render(this.scene, this.camera);
    this.photos.afterRender();
    this.features.run('drawing: mirrors', fs, this.guard, this); // after the frame, on its matrices (#1811)
    fb.lap('drawing', performance.now());
    fb.end();
    const frameMs = performance.now() - started;
    this.frameWatch.end(started, frameMs); // the frame's stats, a long frame's cause and the play log (core/frameWatch.ts)
    this.guard.endFrame();
    input.endFrame();
    this.firstFrameDone = true;
  }

  fixedUpdate(dt: number): void {
    this.player.fixedUpdate(dt);
    this.winch?.fixedUpdate(dt, this.winchReel);
    for (const c of this.bigs.chains()) c.fixedUpdate(dt);
    this.towRope?.fixedUpdate(dt);
    if (this.leads.update(dt, this.camera.position) === 'pulledOff') this.hud.toast('The jump leads came off');
    for (const unit of this.units) {
      unit.quad.backRider = !!this.herOnBack(unit.quad);
      unit.fixedUpdate(dt);
    }
    this.physics.step();
    for (const unit of this.units) unit.recordTransform();
  }

  /** You, the girls, the vehicles, the trailers and the things you carry about, for the farm map. */
  mapMarkers(): MapMarker[] { return mapMarkers(this); }


  updateSmokeScale(): void { updateSmokeScale(this); } // core/view.ts: the lane's hosts call it for smoke of their own
}
