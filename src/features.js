// The features the game loops over each frame (#1885), in the order Game.frame runs them: the one place a new feature is added. Each is a module
// that says its name, where in the frame it runs, what it reads from the game, its tuning, its setup and its update (core/feature.ts); Game.load
// sets each up in turn and Game.frame runs them through the frame guard. A new per-frame feature goes here, never as a `guard.run` line in
// game.js. docs/architecture/README.md, "Features and hosts".
import { girlControlsFeature } from './npc/girlControlsHost.js';
import { snowBladeFeature } from './vehicle/snowBladeHost.js';
import { seatMoveFeature } from './vehicle/seatMoveHost.js';
import { snowChainsFeature } from './vehicle/snowChainsHost.js';
import { hutFeature } from './world/hutHost.js';
import { trafficFeature } from './world/trafficHost.js';
import { neighbourFeature } from './world/neighbourHost.js';
import { villageFeature } from './world/villageHost.js';
import { tidyUpFeature } from './npc/tidyUpHost.js';
import { keyBoardFeature } from './workshop/keyBoard.js';
import { toolBoardFeature } from './workshop/toolBoard.js';
import { yardPickFeature } from './workshop/yardPick.js';

/**
 * The points in Game.frame where the list runs, in the order the frame reaches them, each `'<breakdown stage>: <point>'` (core/frameBreakdown.ts).
 * While other features are still lines in frame(), a stage has more than one point, so each feature keeps its place among them; as the lines
 * between two points move onto the list, the points merge, until each stage of the frame is one.
 */
export const FRAME_POINTS = [
  'farm features: controls', // after the four-wheel drive
  'farm features: attachments', // after the mowing
  'farm features: hut', // after the bonfire
  'farm features: lane', // after the fence
  'girls: village', // after the money tin
  'world, weather and effects: tidy-up', // after the tidy load on the racks
  'world, weather and effects: boards', // after the lost things
];

export const FEATURES = [
  girlControlsFeature,
  snowBladeFeature,
  seatMoveFeature,
  snowChainsFeature,
  hutFeature,
  trafficFeature,
  neighbourFeature,
  villageFeature,
  tidyUpFeature,
  keyBoardFeature,
  toolBoardFeature,
  yardPickFeature,
];
