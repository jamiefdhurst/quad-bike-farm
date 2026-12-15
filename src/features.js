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
import { doughnutsFeature } from './npc/doughnutsFeature.ts';
import { jumpsFeature } from './npc/jumpsFeature.ts';
import { raceYouFeature } from './npc/raceYouFeature.ts';
import { convoyFeature } from './npc/convoyFeature.ts';
import { raceFeature } from './npc/raceFeature.ts';
import { dragFeature } from './npc/dragFeature.ts';
import { climbFeature } from './npc/climbFeature.ts';
import { pitClimbFeature } from './world/pitClimbFeature.ts';
import { conesFeature } from './npc/conesFeature.ts';
import { jumpRecordsFeature } from './world/jumpRecordsFeature.ts';
import { challengesFeature } from './world/challengesFeature.ts';

/**
 * The points in Game.frame where the list runs, in the order the frame reaches them, each `'<breakdown stage>: <point>'` (core/frameBreakdown.ts).
 * While other features are still lines in frame(), a stage has more than one point, so each feature keeps its place among them; as the lines
 * between two points move onto the list, the points merge, until each stage of the frame is one.
 */
export const FRAME_POINTS = [
  'farm features: faults', // after the girls' favour
  'farm features: controls', // after the oil checks
  'farm features: tractor remarks', // after the horns
  'farm features: big vehicles', // after the gravel pit's remarks
  'farm features: attachments', // after the mowing
  'farm features: goes', // after the log splitter
  'farm features: doughnuts', // after the head start
  'farm features: jumps', // after the tarmac
  'farm features: hut', // after the bonfire
  'farm features: lane', // after the fence
  'farm features: convoy', // after the bell's recall
  'farm features: contests', // after your asking
  'girls: village', // after the money tin
  'world, weather and effects: tidy-up', // after the tidy load on the racks
  'world, weather and effects: boards', // after the lost things
  'world, weather and effects: body wear', // after the weather
];

export const FEATURES = [
  wearLedgerFeature,
  bodgeWatchFeature,
  carbDripFeature,
  coolantLeakFeature,
  quirksFeature,
  stickyStarterFeature,
  handbrakeFeature,
  fourWdFeature,
  girlControlsFeature,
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
  doughnutsFeature,
  jumpsFeature,
  hutFeature,
  trafficFeature,
  neighbourFeature,
  raceYouFeature,
  convoyFeature,
  raceFeature,
  dragFeature,
  climbFeature,
  pitClimbFeature,
  conesFeature,
  jumpRecordsFeature,
  challengesFeature,
  villageFeature,
  tidyUpFeature,
  keyBoardFeature,
  toolBoardFeature,
  yardPickFeature,
  bodyWearFeature,
];
