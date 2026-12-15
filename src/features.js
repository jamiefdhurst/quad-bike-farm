// The features the game loops over each frame (#1885), in the order Game.frame runs them: the one place a new feature is added. Each is a module
// that says its name, where in the frame it runs, what it reads from the game, its tuning, its setup and its update (core/feature.ts); Game.load
// sets each up in turn and Game.frame runs them through the frame guard. A new per-frame feature goes here, never as a `guard.run` line in
// game.js. docs/architecture/README.md, "Features and hosts".
import { wearLedgerFeature } from './npc/wearLedgerFeature.ts';
import { bodgeWatchFeature } from './npc/bodgeWatchFeature.ts';
import { carbDripFeature } from './vehicle/carbDripFeature.ts';
import { coolantLeakFeature } from './vehicle/coolantLeakFeature.ts';
import { quirksFeature } from './vehicle/quirksFeature.ts';
import { stickyStarterFeature } from './vehicle/stickyStarterFeature.ts';
import { handbrakeFeature } from './vehicle/handbrakeFeature.ts';
import { fourWdFeature } from './vehicle/fourWdFeature.ts';
import { girlControlsFeature } from './npc/girlControlsHost.js';
import { tractorWatchFeature } from './npc/tractorWatchFeature.ts';
import { tractorRunawayFeature } from './npc/tractorRunawayFeature.ts';
import { hayRideFeature } from './npc/hayRideFeature.ts';
import { mudguardFeature } from './npc/mudguardFeature.ts';
import { utvFeature } from './npc/utvFeature.ts';
import { cabFeature } from './npc/cabFeature.ts';
import { tipTrailerFeature } from './npc/tipTrailerFeature.ts';
import { snowBladeFeature } from './vehicle/snowBladeHost.js';
import { seatMoveFeature } from './vehicle/seatMoveHost.js';
import { snowChainsFeature } from './vehicle/snowChainsHost.js';
import { tractorGoFeature } from './npc/tractorGoFeature.ts';
import { hutFeature } from './world/hutHost.js';
import { trafficFeature } from './world/trafficHost.js';
import { neighbourFeature } from './world/neighbourHost.js';
import { villageFeature } from './world/villageHost.js';
import { tidyUpFeature } from './npc/tidyUpHost.js';
import { keyBoardFeature } from './workshop/keyBoard.js';
import { toolBoardFeature } from './workshop/toolBoard.js';
import { yardPickFeature } from './workshop/yardPick.js';
import { bodyWearFeature } from './vehicle/bodyWearFeature.ts';
import { practisingFeature } from './npc/practisingFeature.ts';
import { dontFixFeature } from './npc/dontFixFeature.ts';
import { seatSlamsFeature } from './npc/seatSlamsFeature.ts';
import { keepAliveFeature } from './npc/keepAliveFeature.ts';
import { headStartFeature } from './npc/headStartFeature.ts';
import { doughnutsFeature } from './npc/doughnutsFeature.ts';
import { tarmacFeature } from './npc/tarmacFeature.ts';
import { jumpsFeature } from './npc/jumpsFeature.ts';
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
import { breathFeature } from './effects/breathView.js';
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
import { mindsFeature } from './npc/mindsHost.js';
import { pairFeature } from './npc/pairFeature.ts';

/**
 * The points in Game.frame where the list runs, in the order the frame reaches them, each `'<breakdown stage>: <point>'` (core/frameBreakdown.ts).
 * While other features are still lines in frame(), a stage has more than one point, so each feature keeps its place among them; as the lines
 * between two points move onto the list, the points merge, until each stage of the frame is one.
 */
export const FRAME_POINTS = [
  'farm features: faults', // after the talk floor's clock
  'farm features: controls', // after the oil checks
  'farm features: pranks', // after places to be
  'farm features: tractor remarks', // after the horns
  'farm features: big vehicles', // after the gravel pit's remarks
  'farm features: attachments', // after the mowing
  'farm features: goes', // after the log splitter
  'farm features: sulking', // after the warming
  'farm features: practising', // after the warm sit
  'farm features: hut', // after the bonfire
  'farm features: dares', // after the phone call
  'farm features: lane', // after the fence
  'farm features: air', // after the help on the grid
  'girls: village', // the first of the girls
  'world, weather and effects: tidy-up', // after the tidy load on the racks
  'world, weather and effects: boards', // after the lost things
  'world, weather and effects: weather', // after the world's own update
];

export const FEATURES = [
  favourFeature,
  wearLedgerFeature,
  bodgeWatchFeature,
  carbDripFeature,
  coolantLeakFeature,
  quirksFeature,
  stickyStarterFeature,
  handbrakeFeature,
  fourWdFeature,
  girlControlsFeature,
  pranksFeature,
  tractorWatchFeature,
  tractorRunawayFeature,
  hayRideFeature,
  mudguardFeature,
  utvFeature,
  cabFeature,
  tipTrailerFeature,
  snowBladeFeature,
  seatMoveFeature,
  snowChainsFeature,
  tractorGoFeature,
  cabShelterFeature,
  sulkingFeature,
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
  hutFeature,
  daresFeature,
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
  tidyUpFeature,
  keyBoardFeature,
  toolBoardFeature,
  yardPickFeature,
  daylightFeature,
  weatherFeature,
  bodyWearFeature,
  riverSoundFeature,
  pitSoundFeature,
  woodsSoundFeature,
];
