// The weather in the running game: the console's and the panel's switches for it, the time of day moving on, the forecast turning the day,
// the wind on the hedges, trees and the vane, and the snow laid over the farm and the vehicles. The behaviour is weather.ts, forecast.ts,
// daylight.ts, wind.ts and snowCoat.ts; the state (`weather`, `wind`, `forecast`, `daylight`) stays on the game, which a lot of other
// code reads. game.ts builds this and calls updateDaylight(), updateWind() and updateSnowCoat() inside the frame guard.

import { KIND_WARMTH, type Forecast, type Turn } from './forecast.ts';
import { windUniforms, swayMetres } from '../effects/windSway.ts';
import { vaneHeading } from './weatherVane.ts';
import { yardLightLevel } from './yardLights.ts';
import { lightsWanted } from '../npc/girlControls.ts';
import { snowUniforms, topsCover, vehicleSnowAfter, type SnowCoatParams, type SnowUniforms } from './snowCoat.ts';
import { coatTree, putBack, type StandIn } from './snowCoatView.ts';
import { SnowClear, DEFAULT_SNOW_CLEAR_PARAMS, SNOW_CLEAR_PARAM_RANGES, type SnowClearParams } from './snowClear.ts';
import { SnowClearView, type SnowClearUniforms } from './snowClearView.ts';
import { groundBounds } from './groundTiles.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import type { Weather } from './weather.ts';
import type { Daylight } from './daylight.ts';
import type { Wind } from './wind.ts';
import type { Object3D } from 'three';

type XZ = { x: number, z: number };
type Covered = (x: number, z: number) => boolean;

/** A vehicle as the weather reads it: its seat's frost, its lights in the dark, its model under the snow and how fast it goes. */
interface WeatherQuad {
  seatFrost?: number;
  dayFrost?: number;
  lights?: { mode: string, set(act: 'low' | 'off'): void } | null;
  girlLights?: boolean;
  model: Object3D;
  position: XZ;
  speed: number;
}

/** A vehicle's unit: the quad, and the snow on it once the coat is laid. */
export interface WeatherUnit { id: string; quad: WeatherQuad; snowUniforms?: SnowUniforms; snowLevel?: number }

/** Something its own snow shader draws, left out of the world's coat. */
interface OwnCoat { userData: Record<string, unknown> }

/** What the weather's host reads of the game and puts on it. */
export interface WeatherHostGame {
  world: {
    layout: { yard: XZ & { radius: number }, ground: Parameters<typeof groundBounds>[0]['ground'] };
    terrain?: { snowClear: SnowClearUniforms, mesh: OwnCoat } | null;
    snowCoverAt?: (x: number, z: number) => number;
    setWeather(w: Weather): void;
    covered: Covered;
    snowCovered: Covered;
    props?: {
      yardLights?: { userData: { set(level: number): void } } | null,
      vane?: { userData: { heading?: number, set(heading: number): void } } | null,
    } | null;
  };
  snowClearParams?: SnowClearParams;
  snowClear?: SnowClear | null;
  snowClearView?: { update(): void } | null;
  weather: Weather;
  forecast: Forecast;
  forecastParams: { shiftHours: number, tempShiftScale: number };
  forecastRandom: () => number;
  daylight?: Daylight | null;
  wind: Wind;
  units: WeatherUnit[];
  companions: Array<{ quad: unknown, fsm: { is(state: string): boolean } }>;
  workLight: { job?: { vehicle: string } | null };
  wallClock?: { update(hour: number): void } | null;
  station: {
    update(hour: number, temperature: number, kind: string, rain: number, target: number, from: string | null, mix: number): void,
    setForecast(board: ReturnType<Forecast['board']>): void,
  };
  boardUnit?: WeatherUnit | null;
  lightingUnit?: WeatherUnit | null;
  player: { vehicle?: { unit?: WeatherUnit | null } | null };
  vehicleLights: { update(units: WeatherUnit[], at: XZ, board: WeatherUnit | null, lighting: WeatherUnit | null, darkness: number): void };
  camera: { position: XZ };
  generator: { powered: boolean };
  scene: Object3D;
  snowCoatParams: SnowCoatParams;
  worldSnow: { uniforms: SnowUniforms, update(dt: number, cover: number): void };
}

/** The time of day, which the forecast's turns are timed by. */
function daylightOf(g: WeatherHostGame): Daylight {
  const d = g.daylight;
  if (!d) throw new TypeError('the weather turns by the time of day, and there is none'); // reading its clock threw
  return d;
}

/** The snow blade's grid, which a farm with ground of its own has. */
function gridOf(g: WeatherHostGame): SnowClear {
  const s = g.snowClear;
  if (!s) throw new TypeError('no snow-clearing grid on a farm with no ground of its own'); // calling it threw
  return s;
}

export class WeatherHost {
  declare g: WeatherHostGame;
  declare snowCoated: boolean;

  constructor(game: WeatherHostGame) {
    this.g = game;
    this.snowCoated = false; // the snow shader laid over the world and the vehicles (once, when it first snows)
    // Snow the RB300's blade clears, a metre a cell over the farm, and the strip it leaves on the ground (snowClear.ts, #1344). Each wheel's
    // grip reads the snow where it is, thinner on a strip the blade has cleared and deeper on its ridge.
    const terrain = game.world?.terrain;
    if (terrain) {
      const params = { ...DEFAULT_SNOW_CLEAR_PARAMS };
      game.snowClearParams = params;
      registerTuning(TUNE.world, 'Snow clearing', params, SNOW_CLEAR_PARAM_RANGES);
      const grid = new SnowClear({ bounds: groundBounds(game.world.layout), params });
      game.snowClear = grid;
      game.snowClearView = new SnowClearView({ grid, uniforms: terrain.snowClear });
      game.world.snowCoverAt = (x: number, z: number): number => this.snowCoverAt(x, z);
    }
  }

  /** The yard's circle in the layout, for how much of it the blade has cleared. */
  yardCircle(): { x: number, z: number, r: number } {
    const y = this.g.world.layout.yard;
    return { x: y.x, z: y.z, r: y.radius };
  }

  /** How much of the yard the snow blade has cleared, 0 to 1 (the panel and the console watch it). */
  yardCleared(): number {
    const { x, z, r } = this.yardCircle();
    return this.g.snowClear?.shareCleared(x, z, r) ?? 0;
  }

  /** Clears the whole yard as the blade would (the panel and `plough yard`). */
  clearYard(): void {
    const { x, z, r } = this.yardCircle();
    gridOf(this.g).clearCircle(x, z, r);
  }

  /** Fills in everything the blade has cleared, and its ridges (the panel and `plough fill`). */
  fillCleared(): void {
    gridOf(this.g).fill();
  }

  /** The snow lying at (x, z), in cover units: the farm's cover, less where the blade has cleared it, more on a ridge (snowClear.ts). */
  snowCoverAt(x: number, z: number): number {
    const g = this.g;
    const cover = g.weather.cover;
    return g.snowClear ? g.snowClear.coverAt(x, z, cover) : cover;
  }

  /** Puts the cold on each vehicle's seat after a change to the frost, the snow or the temperature. */
  seatFrost(): void {
    for (const unit of this.g.units) unit.quad.seatFrost = this.g.weather.seatFrost;
  }

  /** Changes the weather to a kind at once, with the sky, the rain and the frost on the seats following. */
  setKind(kind: string): boolean {
    const g = this.g;
    if (!g.weather.setKind(kind)) return false;
    g.forecast.cancel(); // set by hand: the day no longer turns, and the board has nothing to say
    g.weather.promise = null;
    g.world.setWeather(g.weather);
    this.seatFrost();
    return true;
  }

  /** How hard it is raining now, 0 to 1 (it settles back to what the weather would do in time). */
  setRain(amount: number): void {
    this.g.weather.rain = this.g.weather.target = Math.max(0, Math.min(1, amount));
  }

  /** How hard it is snowing now, 0 to 1 (it settles back to what the weather would do in time). */
  setSnow(amount: number): void {
    this.g.weather.snow = this.g.weather.snowTarget = Math.max(0, Math.min(1, amount));
  }

  /** How far the ground and the seats are under snow, 0 to 1. */
  setSnowCover(amount: number): void {
    this.g.weather.cover = Math.max(0, Math.min(1, amount));
    this.seatFrost();
  }

  /** The day's temperature in degrees C. */
  setTemperature(celsius: number): void {
    // It goes on following the time of day from there: the day's warmest moves so that it is this now.
    if (this.g.daylight) this.g.weather.peak = this.g.daylight.peakFor(celsius);
    this.g.weather.temperature = celsius;
    this.seatFrost();
  }

  /** Sets the time of day (hours after midnight; past 24 is the same night going on), with the temperature and the frost following at once. */
  setTime(hour: number): void {
    const g = this.g;
    if (!g.daylight) return;
    g.daylight.hour = hour;
    g.weather.temperature = Math.round(g.daylight.temperature(g.weather.peak) * 10) / 10;
    this.seatFrost();
  }

  /**
   * The time of day moving on (world/daylight.ts): the temperature with it, so the frost on the ground and the seats forms as the night
   * cools and thaws as the morning warms. The sky follows in world.update.
   */
  updateDaylight(dt: number): void {
    const g = this.g;
    const d = g.daylight;
    if (!d) return;
    d.update(dt);
    const w = g.weather;
    w.temperature = Math.round(d.temperature(w.peak) * 10) / 10;
    w.sunUp = d.sun.light;
    w.dark = d.darkness; // for what the girls say about it (companionVoice.watchWeather)
    for (const unit of g.units) {
      unit.quad.dayFrost = w.seatFrost;
      // A girl driving a cab in the dark puts its lights on, and puts them off again once she has parked (but not the work light's).
      const q = unit.quad;
      if (!q.lights) continue;
      const driving = g.companions.some((c) => c.quad === q && c.fsm.is('driving'));
      const act = lightsWanted(driving, d.darkness, q.lights.mode, !q.girlLights || g.workLight.job?.vehicle === unit.id);
      if (act) q.lights.set(act);
      q.girlLights = driving ? q.girlLights || act === 'low' : q.girlLights && !act;
    }
    const turn = g.forecast.update(d.hour);
    if (turn) this.turn(turn);
    g.wallClock?.update(d.hour);
    g.station.update(d.hour, w.temperature, w.kind, w.rain, w.target, w.from, w.mix);
    g.station.setForecast(g.forecast.board(d.hour));
    const board = g.boardUnit ?? g.player.vehicle?.unit ?? null;
    g.vehicleLights.update(g.units, g.camera.position, board, g.lightingUnit ?? null, d.darkness);
  }

  /** The weather turns to another kind (forecast.ts): the sky eases across, the rain follows and the day's warmest moves; the girls notice. */
  turn(turn: Turn): void {
    const g = this.g;
    const seconds = (g.forecastParams.shiftHours * 3600) / daylightOf(g).p.clockRate;
    const warmth = ((KIND_WARMTH[turn.to] ?? 0) - (KIND_WARMTH[turn.from] ?? 0)) * g.forecastParams.tempShiftScale;
    g.weather.beginShift(turn.to, seconds, { warmth, note: { ...turn } });
    console.info(`The weather turns from ${turn.from} to ${turn.to} (${turn.told ? 'as the board said' : 'not on the board'}) over ${Math.round(seconds)} s`);
  }

  /** Turns the weather now, as it would at its time (the debug panel and the console). Returns false if this kind has nowhere to turn. */
  turnNow(): boolean {
    const g = this.g;
    const turn = g.forecast.turnNow(g.weather.kind, daylightOf(g).hour, g.forecastRandom);
    if (!turn) return false;
    this.turn(turn);
    return true;
  }

  /**
   * The wind (world/wind.ts): ticks the day's wind and gusts, leans the hedges and trees with it and turns the weather vane into it, and lights
   * the yard's floodlights after dark.
   */
  updateWind(dt: number): void {
    const g = this.g;
    const wind = g.wind;
    wind.update(dt, g.weather.wind);
    const p = wind.p;
    windUniforms.uWindDir.value = [Math.sin(wind.heading), Math.cos(wind.heading)];
    windUniforms.uWindPush.value = wind.strength;
    windUniforms.uWindTime.value += dt;
    swayMetres.hedge.value = p.swayHedge;
    swayMetres.tree.value = p.swayTree;
    g.world.props?.yardLights?.userData.set(yardLightLevel(g.daylight?.darkness ?? 0, g.generator.powered)); // the yard's floodlights come on after dark, off the generator like the barn's bulb (#817)
    const vane = g.world.props?.vane;
    if (vane) {
      const heading = vaneHeading(vane.userData.heading ?? wind.heading + Math.PI, wind.heading, wind.strength, dt, windUniforms.uWindTime.value); // into the wind
      vane.userData.heading = heading;
      vane.userData.set(heading);
    }
  }

  /** Lays the snow shader over the world and over each vehicle (once). The ground and the vehicles are left out of the world's, which they don't share. */
  coatSnow(): void {
    if (this.snowCoated) return;
    this.snowCoated = true;
    const g = this.g;
    const p = g.snowCoatParams;
    const covered = (x: number, z: number): boolean => g.world.snowCovered(x, z);
    const terrain = g.world.terrain;
    if (!terrain) throw new TypeError('no ground to lay the snow on'); // reading its mesh threw
    terrain.mesh.userData.snowOwn = true; // the terrain shader draws the ground's own
    for (const unit of g.units) {
      const uniforms = snowUniforms(p);
      unit.snowUniforms = uniforms;
      const level = covered(unit.quad.position.x, unit.quad.position.z) ? 0 : topsCover(g.weather.cover, p);
      unit.snowLevel = level;
      uniforms.uSnowTops.value = level;
      unit.quad.model.userData.snowOwn = true;
      coatTree(unit.quad.model, uniforms, { covered: () => false, p });
    }
    coatTree(g.scene, g.worldSnow.uniforms, { covered, p });
  }

  /**
   * The snow coat on stand-in copies of the materials under `root`, swapped onto its meshes only while their programs are asked for (#1805), as
   * coatSnow would lay it (`covered`: where it is indoors; null measures nothing), so the first snow in play links nothing. Gives back what puts
   * the game's own materials back, or null while it is snowing (nothing made since is coated) or when nothing takes the coat. The game's materials
   * are never touched: taking a coat off again changed their shape, and that slowed every draw of them.
   */
  standInCoat(root: Object3D, covered: Covered | null = (x: number, z: number): boolean => this.g.world.snowCovered(x, z)): (() => void) | null {
    if (this.snowCoated) return null;
    const g = this.g;
    const p = g.snowCoatParams;
    const own = [g.world.terrain?.mesh, ...g.units.map((u) => u.quad.model)].filter((o): o is OwnCoat => !!o); // left out of the world's coat, as coatSnow does
    const marks = own.map((o) => o.userData.snowOwn);
    const swaps: StandIn[] = [];
    try {
      for (const o of own) o.userData.snowOwn = true;
      for (const unit of g.units) if (under(unit.quad.model, root)) coatTree(unit.quad.model, snowUniforms(p), { covered: () => false, p, standIns: swaps });
      coatTree(root, g.worldSnow.uniforms, { covered, p, standIns: swaps });
    } finally {
      own.forEach((o, i) => (o.userData.snowOwn = marks[i]));
    }
    return swaps.length ? () => putBack(swaps) : null;
  }

  /** The coat's stand-ins for a garment made in play (outfit.js readyGarmentShaders), with nothing measured. */
  coatAhead(root: Object3D): (() => void) | null {
    return this.standInCoat(root, null);
  }

  /** The world's snow follows the ground's cover; a vehicle's settles while it snows, slides off as it moves and thaws indoors (snowCoat.ts). */
  updateSnowCoat(dt: number): void {
    const g = this.g;
    const w = g.weather;
    // The blade's strips fill in as it snows and go with the melt; the ground's shader gets the rows that changed (snowClear.ts).
    g.snowClear?.update(dt, w.snow, w.cover);
    g.snowClearView?.update();
    if (!this.snowCoated) {
      if (w.cover <= 0 && w.snow <= 0) return;
      this.coatSnow();
    }
    g.worldSnow.update(dt, w.cover);
    const p = g.snowCoatParams;
    for (const unit of g.units) {
      const uniforms = unit.snowUniforms;
      if (!uniforms) continue;
      const q = unit.quad;
      const level = vehicleSnowAfter(unit.snowLevel ?? NaN, dt, { snow: w.snow, cover: w.cover, speed: q.speed, indoors: !!g.world.covered(q.position.x, q.position.z) }, p); // (laid with its uniforms)
      unit.snowLevel = level;
      uniforms.uSnowTops.value = level;
      uniforms.uSnowWet.value = g.worldSnow.uniforms.uSnowWet.value;
      uniforms.uSnowEdge.value = p.holdEdge;
    }
  }
}

const under = (from: Object3D, root: Object3D): boolean => {
  for (let o: Object3D | null = from; o; o = o.parent) if (o === root) return true;
  return false;
};
