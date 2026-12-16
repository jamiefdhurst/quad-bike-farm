// The glass you look through (#1890, from game.js): mud on the lens of your view riding an open vehicle (effects/lensMud.js), rain on a
// vehicle's windscreen (effects/screenRain.js) and mist inside a cab's (effects/cabMist.js). Their tuning, streams and the lens's canvas are
// set up as the game loads, at the point they were, and stay on the game, as the features, the start and the panel read them there. Each
// screen is made the first time it is wanted, here, through the game's delegate, which the features and the start call. Tested on
// stand-in vehicles in tests/worldLoadParts.test.js.

import type { Object3D } from 'three';
import { createRandom } from '../core/random.ts';
import { hasAll } from '../core/lateGame.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { DEFAULT_LENS_PARAMS, LENS_PARAM_RANGES, createLens, wipeLens, addSplat } from '../effects/lensMud.js';
import { LensMudView } from '../effects/lensMudView.js';
import { DEFAULT_SCREEN_RAIN_PARAMS, SCREEN_RAIN_PARAM_RANGES, createScreenRain, updateScreenRain } from '../effects/screenRain.js';
import { ScreenRainView } from '../effects/screenRainView.js';
import { DEFAULT_CAB_MIST_PARAMS, CAB_MIST_PARAM_RANGES, createCabMist, CabMistTalk } from '../effects/cabMist.js';
import { CabMistView } from '../effects/cabMistView.js';
import { wiperGeometry } from './wiperModel.js';

type Lens = ReturnType<typeof createLens>;
type ScreenGlass = ReturnType<typeof createScreenRain>;
type MistGrid = ReturnType<typeof createCabMist>;

/** A vehicle's windscreen for the rain: its panes, its wipers as the drops see them, and the drops' view. */
export interface ScreenRain {
  glass: ScreenGlass;
  wipers: ReturnType<typeof wiperGeometry>;
  blade: number;
  view: ScreenRainView;
}
/** A cab's mist: its grid over the rain glass, its drawing, its wipers as the grid sees them and the girls' talk. */
export interface CabMist {
  grid: MistGrid;
  view: CabMistView;
  wipers: ReturnType<typeof wiperGeometry>;
  blade: number;
  acc: number;
  dirty: boolean;
  talk: CabMistTalk;
  slots: number[];
}
interface GlassQuad {
  model: Object3D;
  wipers?: unknown;
}
interface GlassUnit {
  quad: GlassQuad;
  screenRain?: ScreenRain | null;
  cabMist?: CabMist | null;
}

interface GlassGame {
  seed: number;
  lensParams?: typeof DEFAULT_LENS_PARAMS;
  lens?: Lens;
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

interface ScreenGame {
  screenRainParams: typeof DEFAULT_SCREEN_RAIN_PARAMS;
  screenRainRandom: () => number;
}
const isScreenGame = (g: object): g is ScreenGame => hasAll(g, ['screenRainParams', 'screenRainRandom']);

/** A vehicle's windscreen for the rain. Null for a model with no rain glass. */
export function makeScreenRain(game: object, q: GlassQuad): ScreenRain | null {
  if (!isScreenGame(game)) throw new Error('a windscreen needs the rain\'s tuning');
  const glass = q.model.getObjectByName('rainGlass');
  if (!glass) return null;
  return { glass: createScreenRain(glass.userData.panes), wipers: wiperGeometry(q.model), blade: 0, view: new ScreenRainView(glass, game.screenRainParams.maxDrops) };
}

/** The debug panel and console: the screen of `unit` soaked as in a downpour, or wiped clean. Whether it has one. */
export function debugScreenRain(game: object, unit: GlassUnit | null | undefined, what: string): boolean {
  if (!isScreenGame(game)) throw new Error('a windscreen needs the rain\'s tuning');
  const sr = unit?.quad.wipers ? (unit.screenRain ??= makeScreenRain(game, unit.quad)) : null;
  if (!sr) return false;
  if (what === 'clear') sr.glass.drops.length = 0;
  else for (let i = 0; i < 4; i++) updateScreenRain(sr.glass, 1, { rain: 1, speed: 0 }, game.screenRainRandom, game.screenRainParams);
  sr.view.update(sr.glass);
  return true;
}

interface MistGame {
  cabMistParams: typeof DEFAULT_CAB_MIST_PARAMS;
}
const isMistGame = (g: object): g is MistGame => hasAll(g, ['cabMistParams']);

/** A cab's mist. Null for a model with no rain glass. */
export function makeCabMist(game: object, q: GlassQuad): CabMist | null {
  if (!isMistGame(game)) throw new Error('a cab\'s mist needs its tuning');
  const glass = q.model.getObjectByName('rainGlass');
  if (!glass) return null;
  const grid = createCabMist(glass.userData.panes, game.cabMistParams);
  return { grid, view: new CabMistView(q.model, grid), wipers: wiperGeometry(q.model), blade: 0, acc: 0, dirty: true, talk: new CabMistTalk(), slots: [0.2, 0.5, 0.8] };
}

/** The debug panel and console: the cab's glass misted over, or cleared. Whether it has a cab. */
export function debugCabMist(game: object, unit: GlassUnit | null | undefined, what: string): boolean {
  const ms = unit?.quad.model.userData.cabin ? (unit.cabMist ??= makeCabMist(game, unit.quad)) : null;
  if (!ms) return false;
  ms.grid.cells.forEach((_, k) => { ms.grid.cells[k] = what === 'clear' ? 0 : ms.grid.on[k] ? 1 : 0; });
  ms.grid.rest = what === 'clear' ? 0 : 1;
  ms.view.update();
  return true;
}

interface LensGame {
  lens: Lens;
  lensRandom: () => number;
  lensParams: typeof DEFAULT_LENS_PARAMS;
}
const isLensGame = (g: object): g is LensGame => hasAll(g, ['lens', 'lensRandom', 'lensParams']);

/** The debug panel and console: a splat of mud on the lens now, a wipe, or `clear` to clean it off. */
export function debugLens(game: object, what: string): void {
  if (!isLensGame(game)) throw new Error('the lens needs its mud, its stream and its tuning');
  if (what === 'splat') for (let i = 0; i < 3; i++) addSplat(game.lens, game.lensRandom, game.lensParams, 'mud');
  else if (what === 'clear') game.lens.splats.length = 0;
  else wipeLens(game.lens, game.lensParams);
}
