// The features the game loops over each frame (#1885), in the order Game.frame runs them: the one place a new feature is added. Each is a module
// that says its name, where in the frame it runs, what it reads from the game, its tuning, its setup and its update (core/feature.ts); Game.load
// sets each up in turn and Game.frame runs them through the frame guard. A new per-frame feature goes here, never as a `guard.run` line in
// game.ts. docs/architecture/README.md, "Features and hosts".
import { stockTrafficFeature } from './world/stockTrafficFeature.ts';
import { mergeAheadFeature } from './world/mergeAheadFeature.ts';
import { startCardFeature } from './start/startCardFeature.ts';
import { swapClothesFeature } from './npc/swapClothesFeature.ts';
import { laterFeature } from './core/laterFeature.ts';
import { dipFeature } from './items/dipFeature.ts';
import { oilChecksFeature } from './items/oilChecksFeature.ts';
import { passengerFeature } from './npc/passengerFeature.ts';
import { rideOfferFeature } from './npc/rideOfferFeature.ts';
import { askAlongFeature } from './npc/askAlongFeature.ts';
import { wearLedgerFeature } from './npc/wearLedgerFeature.ts';
import { bodgeWatchFeature } from './npc/bodgeWatchFeature.ts';
import { carbDripFeature } from './vehicle/carbDripFeature.ts';
import { coolantLeakFeature } from './vehicle/coolantLeakFeature.ts';
import { quirksFeature } from './vehicle/quirksFeature.ts';
import { stickyStarterFeature } from './vehicle/stickyStarterFeature.ts';
import { handbrakeFeature } from './vehicle/handbrakeFeature.ts';
import { fourWdFeature } from './vehicle/fourWdFeature.ts';
import { girlControlsFeature } from './npc/girlControlsHost.ts';
import { pillionCoachFeature } from './npc/pillionCoachFeature.ts';
import { lessonsFeature } from './npc/lessonsFeature.ts';
import { requestsFeature } from './npc/requestsFeature.ts';
import { placesFeature } from './npc/placesFeature.ts';
import { conkersFeature } from './npc/conkersFeature.ts';
import { revOffFeature } from './npc/revOffFeature.ts';
import { hornsFeature } from './npc/hornsFeature.ts';
import { tractorWatchFeature } from './npc/tractorWatchFeature.ts';
import { riverWatchFeature } from './npc/riverWatchFeature.ts';
import { quarryWatchFeature } from './npc/quarryWatchFeature.ts';
import { tractorRunawayFeature } from './npc/tractorRunawayFeature.ts';
import { hayRideFeature } from './npc/hayRideFeature.ts';
import { mudguardFeature } from './npc/mudguardFeature.ts';
import { utvFeature } from './npc/utvFeature.ts';
import { cabFeature } from './npc/cabFeature.ts';
import { tipTrailerFeature } from './npc/tipTrailerFeature.ts';
import { sprayerFeature } from './world/sprayerFeature.ts';
import { harrowsFeature } from './world/harrowsFeature.ts';
import { hayFeature } from './world/hayFeature.ts';
import { mowingFeature } from './world/mowingFeature.ts';
import { snowBladeFeature } from './vehicle/snowBladeHost.ts';
import { seatMoveFeature } from './vehicle/seatMoveHost.ts';
import { snowChainsFeature } from './vehicle/snowChainsHost.ts';
import { baleSpikeFeature } from './items/baleSpikeFeature.ts';
import { logSplitterFeature } from './items/logSplitterFeature.ts';
import { tractorGoFeature } from './npc/tractorGoFeature.ts';
import { radiosFeature } from './npc/radiosFeature.ts';
import { arrivalFeature } from './farm/arrivalFeature.ts';
import { goingHomeFeature } from './npc/goingHomeFeature.ts';
import { yourCarFeature } from './npc/yourCarFeature.ts';
import { carsFeature } from './npc/carsFeature.ts';
import { lPlatesFeature } from './npc/lPlatesFeature.ts';
import { drivingTestFeature } from './npc/drivingTestFeature.ts';
import { pushStartFeature } from './npc/pushStartFeature.ts';
import { discoveriesFeature } from './achievements/discoveriesFeature.ts';
import { watchingFeature } from './npc/watchingFeature.ts';
import { quadTalkFeature } from './npc/quadTalkFeature.ts';
import { warmingFeature } from './npc/warmingFeature.ts';
import { readyFeature } from './npc/readyFeature.ts';
import { warmSitFeature } from './npc/warmSitFeature.ts';
import { hutFeature } from './world/hutHost.ts';
import { flockFeature } from './world/flockFeature.ts';
import { wildlifeFeature } from './world/wildlifeFeature.ts';
import { farmBirdsFeature } from './world/farmBirdsHost.ts';
import { catFeature } from './world/catFeature.ts';
import { dogFeature } from './world/dogFeature.ts';
import { farmAnimalsFeature } from './world/farmAnimalsFeature.ts';
import { snowJobFeature } from './world/snowJobFeature.ts';
import { fenceFeature } from './world/fenceFeature.ts';
import { girlBenchFeature } from './npc/girlBenchFeature.ts';
import { phoneCallFeature } from './npc/phoneCallFeature.ts';
import { jumpersFeature } from './npc/jumpersFeature.ts';
import { coatsFeature } from './npc/coatsFeature.ts';
import { sleevesFeature } from './npc/sleevesFeature.ts';
import { headgearFeature } from './npc/headgearFeature.ts';
import { dieselMistakeFeature } from './npc/dieselMistakeFeature.ts';
import { trafficFeature } from './visitors/trafficHost.ts';
import { neighbourFeature } from './visitors/neighbourHost.ts';
import { villageFeature } from './world/villageHost.ts';
import { rumbleFeature } from './input/rumbleFeature.ts';
import { canWaterFeature } from './items/canWaterFeature.ts';
import { hoseFeature } from './items/hoseFeature.ts';
import { winchFeature } from './items/winchFeature.ts';
import { chainFeature } from './items/chainFeature.ts';
import { towRopeFeature } from './items/towRopeFeature.ts';
import { chargerFeature } from './items/chargerFeature.ts';
import { generatorFeature } from './items/generatorFeature.ts';
import { barnFindFeature } from './vehicle/barnFindFeature.ts';
import { kickBackFeature } from './npc/kickBackFeature.ts';
import { audioFeature } from './audio/audioFeature.ts';
import { holdSoundFeature } from './audio/holdSoundFeature.ts';
import { workLightFeature } from './npc/workLightFeature.ts';
import { trailerGuideFeature } from './npc/trailerGuideFeature.ts';
import { tidyUpFeature } from './npc/tidyUpHost.ts';
import { lostThingsFeature } from './items/lostThingsFeature.ts';
import { keyBoardFeature } from './workshop/keyBoard.ts';
import { toolBoardFeature } from './workshop/toolBoard.ts';
import { yardPickFeature } from './workshop/yardPick.ts';
import { yardGlowFeature } from './workshop/yardGlow.ts';
import { tyreValvesFeature } from './workshop/tyreValves.ts';
import { bodyWearFeature } from './vehicle/bodyWearFeature.ts';
import { practisingFeature } from './npc/practisingFeature.ts';
import { dontFixFeature } from './npc/dontFixFeature.ts';
import { seatSlamsFeature } from './npc/seatSlamsFeature.ts';
import { keepAliveFeature } from './npc/keepAliveFeature.ts';
import { headStartFeature } from './npc/headStartFeature.ts';
import { doughnutsFeature } from './npc/doughnutsFeature.ts';
import { tarmacFeature } from './npc/tarmacFeature.ts';
import { jumpsFeature } from './npc/jumpsFeature.ts';
import { teaFeature } from './npc/teaFeature.ts';
import { looseMugsFeature } from './npc/looseMugsFeature.ts';
import { steamFeature } from './npc/steamFeature.ts';
import { rackLoadsFeature } from './items/rackLoadsFeature.ts';
import { flaskFeature } from './npc/flaskFeature.ts';
import { lunchFeature } from './npc/lunchFeature.ts';
import { bonfireFeature } from './npc/bonfireFeature.ts';
import { recallFeature } from './npc/recallFeature.ts';
import { raceYouFeature } from './npc/raceYouFeature.ts';
import { convoyFeature } from './npc/convoyFeature.ts';
import { dashReadingFeature } from './npc/dashReadingFeature.ts';
import { askFeature } from './npc/askFeature.ts';
import { raceFeature } from './npc/raceFeature.ts';
import { dragFeature } from './npc/dragFeature.ts';
import { climbFeature } from './npc/climbFeature.ts';
import { pitClimbFeature } from './world/pitClimbFeature.ts';
import { conesFeature } from './npc/conesFeature.ts';
import { jumpRecordsFeature } from './world/jumpRecordsFeature.ts';
import { challengesFeature } from './world/challengesFeature.ts';
import { faultShoutFeature } from './npc/faultShoutFeature.ts';
import { moneyTinFeature } from './world/moneyTinFeature.ts';
import { marketTalkFeature } from './farm/marketTalkFeature.ts';
import { showDayFeature } from './farm/showDayFeature.ts';
import { briefingFeature } from './npc/briefingFeature.ts';
import { shedTalkFeature } from './farm/shedTalkFeature.ts';
import { smokeSenseFeature } from './npc/smokeSenseFeature.ts';
import { dustCloudsFeature } from './world/dustCloudsFeature.ts';
import { hazeFeature } from './world/hazeFeature.ts';
import { mistFeature } from './world/mistFeature.ts';
import { barnFumesFeature } from './world/barnFumesFeature.ts';
import { muddinessFeature } from './npc/muddinessFeature.ts';
import { soakingFeature } from './npc/soakingFeature.ts';
import { complexionFeature } from './npc/complexionFeature.ts';
import { walkStuckFeature } from './npc/walkStuckFeature.ts';
import { breathFeature } from './effects/breathView.ts';
import { lensFeature } from './effects/lensFeature.ts';
import { screenRainFeature } from './effects/screenRainFeature.ts';
import { cabMistFeature } from './effects/cabMistFeature.ts';
import { daylightFeature } from './world/daylightFeature.ts';
import { weatherFeature } from './npc/weatherFeature.ts';
import { riverSoundFeature } from './world/riverSoundFeature.ts';
import { pitSoundFeature } from './world/pitSoundFeature.ts';
import { woodsSoundFeature } from './world/woodsSoundFeature.ts';
import { favourFeature } from './npc/favourFeature.ts';
import { pranksFeature } from './npc/pranksFeature.ts';
import { cabShelterFeature } from './npc/cabShelterFeature.ts';
import { sulkingFeature } from './npc/sulkingFeature.ts';
import { comparingFeature } from './npc/comparingFeature.ts';
import { strengthOpinionsFeature } from './npc/strengthOpinionsFeature.ts';
import { nickingFeature } from './npc/nickingFeature.ts';
import { daresFeature } from './npc/daresFeature.ts';
import { throttleGrabFeature } from './npc/throttleGrabFeature.ts';
import { backNapsFeature } from './npc/backNapsFeature.ts';
import { rockPrankFeature } from './npc/rockPrankFeature.ts';
import { drownOutFeature } from './npc/drownOutFeature.ts';
import { fallingOutFeature } from './npc/fallingOutFeature.ts';
import { romanceFeature } from './npc/romanceFeature.ts';
import { banterFeature } from './npc/banterFeature.ts';
import { mindsFeature } from './npc/mindsHost.ts';
import { pairFeature } from './npc/pairFeature.ts';
import { achievementsFeature } from './achievements/achievementsFeature.ts';
import { dayStoryFeature } from './farm/dayStoryFeature.ts';
import { hudFeature } from './hud/hudFeature.ts';
import { mirrorsFeature } from './vehicle/mirrorsFeature.ts';

/**
 * The points in Game.frame where the list runs, in the order the frame reaches them, each `'<breakdown stage>: <point>'` (core/frameBreakdown.ts).
 * While other features are still lines in frame(), a stage has more than one point, so each feature keeps its place among them; as the lines
 * between two points move onto the list, the points merge, until each stage of the frame is one.
 */
export const FRAME_POINTS = [
  'building ahead: traffic', // after the wear bake, paused or not
  'building ahead: card', // after the start card's work ahead
  'input and prompts: later', // after the end of the day
  'input and prompts: dip', // after the keys
  'vehicles: passenger', // after the physics
  'farm features: faults', // after the talk floor's clock
  'farm features: remarks and rides', // after the girls' skills
  'farm features: practising', // after the push start
  'farm features: lane', // after the bell
  'farm features: air', // after the help on the grid
  'girls: village', // the first of the girls
  'player and items: rumble', // after you move
  'player and items: tow', // after the cans
  'player and items: power', // after the bench
  'audio: hub', // after the notebook and the spares shelf
  'world, weather and effects: lights', // after the ride's wind
  'world, weather and effects: boards', // after the tidy load on the racks
  'world, weather and effects: weather', // after the world's own update
  'hud: bucket list', // first of the HUD's
  'drawing: mirrors', // after the frame is drawn
];

export const FEATURES = [
  stockTrafficFeature,
  mergeAheadFeature,
  startCardFeature,
  swapClothesFeature,
  laterFeature,
  dipFeature,
  passengerFeature,
  rideOfferFeature,
  askAlongFeature,
  favourFeature,
  wearLedgerFeature,
  bodgeWatchFeature,
  carbDripFeature,
  coolantLeakFeature,
  quirksFeature,
  stickyStarterFeature,
  oilChecksFeature,
  handbrakeFeature,
  fourWdFeature,
  girlControlsFeature,
  pillionCoachFeature,
  lessonsFeature,
  requestsFeature,
  placesFeature,
  pranksFeature,
  conkersFeature,
  revOffFeature,
  hornsFeature,
  tractorWatchFeature,
  riverWatchFeature,
  quarryWatchFeature,
  tractorRunawayFeature,
  hayRideFeature,
  mudguardFeature,
  utvFeature,
  cabFeature,
  tipTrailerFeature,
  sprayerFeature,
  harrowsFeature,
  hayFeature,
  mowingFeature,
  snowBladeFeature,
  seatMoveFeature,
  snowChainsFeature,
  baleSpikeFeature,
  logSplitterFeature,
  tractorGoFeature,
  radiosFeature,
  arrivalFeature,
  goingHomeFeature,
  yourCarFeature,
  carsFeature,
  lPlatesFeature,
  drivingTestFeature,
  pushStartFeature,
  discoveriesFeature,
  watchingFeature,
  quadTalkFeature,
  warmingFeature,
  cabShelterFeature,
  sulkingFeature,
  readyFeature,
  warmSitFeature,
  practisingFeature,
  dontFixFeature,
  comparingFeature,
  strengthOpinionsFeature,
  seatSlamsFeature,
  keepAliveFeature,
  headStartFeature,
  doughnutsFeature,
  tarmacFeature,
  jumpsFeature,
  nickingFeature,
  teaFeature,
  looseMugsFeature,
  steamFeature,
  rackLoadsFeature,
  flaskFeature,
  lunchFeature,
  bonfireFeature,
  hutFeature,
  girlBenchFeature,
  phoneCallFeature,
  daresFeature,
  jumpersFeature,
  coatsFeature,
  sleevesFeature,
  headgearFeature,
  dieselMistakeFeature,
  flockFeature,
  wildlifeFeature,
  farmBirdsFeature,
  catFeature,
  dogFeature,
  farmAnimalsFeature,
  snowJobFeature,
  fenceFeature,
  trafficFeature,
  neighbourFeature,
  recallFeature,
  raceYouFeature,
  convoyFeature,
  dashReadingFeature,
  askFeature,
  raceFeature,
  dragFeature,
  climbFeature,
  pitClimbFeature,
  conesFeature,
  jumpRecordsFeature,
  challengesFeature,
  smokeSenseFeature,
  dustCloudsFeature,
  faultShoutFeature,
  hazeFeature,
  mistFeature,
  barnFumesFeature,
  throttleGrabFeature,
  backNapsFeature,
  rockPrankFeature,
  drownOutFeature,
  fallingOutFeature,
  romanceFeature,
  banterFeature,
  mindsFeature,
  muddinessFeature,
  soakingFeature,
  complexionFeature,
  walkStuckFeature,
  breathFeature,
  moneyTinFeature,
  villageFeature,
  marketTalkFeature,
  showDayFeature,
  briefingFeature,
  shedTalkFeature,
  lensFeature,
  screenRainFeature,
  cabMistFeature,
  pairFeature,
  rumbleFeature,
  canWaterFeature,
  hoseFeature,
  winchFeature,
  chainFeature,
  towRopeFeature,
  chargerFeature,
  generatorFeature,
  barnFindFeature,
  kickBackFeature,
  holdSoundFeature,
  audioFeature,
  workLightFeature,
  trailerGuideFeature,
  tidyUpFeature,
  lostThingsFeature,
  keyBoardFeature,
  toolBoardFeature,
  yardPickFeature,
  yardGlowFeature,
  tyreValvesFeature,
  daylightFeature,
  weatherFeature,
  bodyWearFeature,
  riverSoundFeature,
  pitSoundFeature,
  woodsSoundFeature,
  achievementsFeature,
  dayStoryFeature,
  hudFeature,
  mirrorsFeature,
];
