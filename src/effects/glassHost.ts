// The glass you look through, set up as the game loads (#1890, from Game.load), at the point it was: mud on the lens of your view riding an
// open vehicle (effects/lensMud.js), rain on the windscreens (effects/screenRain.js) and mist inside a cab's (effects/cabMist.js). Their
// tuning, streams and the lens's canvas stay on the game, as the features, the start and the panel read them there; each screen is made
// the first time it is wanted (vehicle/glass.ts). Tested on a stand-in game in tests/worldLoadParts.test.js.

import { createRandom } from '../core/random.ts';
import { hasAll } from '../core/lateGame.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { DEFAULT_LENS_PARAMS, LENS_PARAM_RANGES, createLens } from './lensMud.js';
import { LensMudView } from './lensMudView.js';
import { DEFAULT_SCREEN_RAIN_PARAMS, SCREEN_RAIN_PARAM_RANGES } from './screenRain.js';
import { DEFAULT_CAB_MIST_PARAMS, CAB_MIST_PARAM_RANGES } from './cabMist.js';

interface GlassGame {
  seed: number;
  lensParams?: typeof DEFAULT_LENS_PARAMS;
  lens?: ReturnType<typeof createLens>;
  lensRandom?: () => number;
  lensView?: LensMudView;
  screenRainParams?: typeof DEFAULT_SCREEN_RAIN_PARAMS;
  screenRainRandom?: () => number;
  cabMistParams?: typeof DEFAULT_CAB_MIST_PARAMS;
}
const isGlassGame = (g: object): g is GlassGame => hasAll(g, ['seed']);

/** The lens, the screens' rain and the cabs' mist: their tuning, each on a stream of the game's seed, and the canvas the lens draws on. */
export function setUpGlass(game: object): void {
  if (!isGlassGame(game)) throw new Error('the glass needs the game\'s seed');
  game.lensParams = { ...DEFAULT_LENS_PARAMS };
  registerTuning(TUNE.driving, 'Mud on the lens', game.lensParams, LENS_PARAM_RANGES);
  game.lens = createLens();
  game.lensRandom = createRandom(game.seed ^ 0x1e45);
  game.lensView = new LensMudView();
  game.screenRainParams = { ...DEFAULT_SCREEN_RAIN_PARAMS };
  registerTuning(TUNE.driving, 'Rain on the windscreen', game.screenRainParams, SCREEN_RAIN_PARAM_RANGES);
  game.screenRainRandom = createRandom(game.seed ^ 0x5c4e);
  game.cabMistParams = { ...DEFAULT_CAB_MIST_PARAMS };
  registerTuning(TUNE.driving, 'Mist inside the cab', game.cabMistParams, CAB_MIST_PARAM_RANGES);
}
