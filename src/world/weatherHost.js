// The weather in the running game: the console's and the panel's switches for it, the time of day moving on, the forecast turning the day,
// the wind on the hedges, trees and the vane, and the snow laid over the farm and the vehicles. The behaviour is weather.js, forecast.js,
// daylight.js, wind.js and snowCoat.js; the state (`weather`, `wind`, `forecast`, `daylight`) stays on the game, which a lot of other
// code reads. game.js builds this and calls updateDaylight(), updateWind() and updateSnowCoat() inside the frame guard.

import { KIND_WARMTH } from './forecast.js';
import { windUniforms, swayMetres } from '../effects/windSway.js';
import { vaneHeading } from './weatherVane.js';
import { yardLightLevel } from './yardLights.js';
import { lightsWanted } from '../npc/girlControls.js';
import { snowUniforms, topsCover, uncoatMaterial, vehicleSnowAfter } from './snowCoat.js';
import { coatTree } from './snowCoatView.js';
import { SnowClear, DEFAULT_SNOW_CLEAR_PARAMS, SNOW_CLEAR_PARAM_RANGES } from './snowClear.js';
import { SnowClearView } from './snowClearView.js';
import { groundBounds } from './groundTiles.js';
import { registerTuning } from '../core/tuning.js';

export class WeatherHost {
  constructor(game) {
    this.g = game;
    this.snowCoated = false; // the snow shader laid over the world and the vehicles (once, when it first snows)
    this.snowMaterials = []; // every material coated, to take it off again after the shaders are prepared (#1805)
    // Snow the RB300's blade clears, a metre a cell over the farm, and the strip it leaves on the ground (snowClear.js, #1344). Each wheel's
    // grip reads the snow where it is, thinner on a strip the blade has cleared and deeper on its ridge.
    if (game.world?.terrain) {
      game.snowClearParams = { ...DEFAULT_SNOW_CLEAR_PARAMS };
      registerTuning('Snow clearing', game.snowClearParams, SNOW_CLEAR_PARAM_RANGES);
      game.snowClear = new SnowClear({ bounds: groundBounds(game.world.layout), params: game.snowClearParams });
      game.snowClearView = new SnowClearView({ grid: game.snowClear, uniforms: game.world.terrain.snowClear });
      game.world.snowCoverAt = (x, z) => this.snowCoverAt(x, z);
    }
  }

  /** The yard's circle in the layout, for how much of it the blade has cleared. */
  yardCircle() {
    const y = this.g.world.layout.yard;
    return { x: y.x, z: y.z, r: y.radius };
  }

  /** How much of the yard the snow blade has cleared, 0 to 1 (the panel and the console watch it). */
  yardCleared() {
    const { x, z, r } = this.yardCircle();
    return this.g.snowClear?.shareCleared(x, z, r) ?? 0;
  }

  /** Clears the whole yard as the blade would (the panel and `plough yard`). */
  clearYard() {
    const { x, z, r } = this.yardCircle();
    this.g.snowClear.clearCircle(x, z, r);
  }

  /** Fills in everything the blade has cleared, and its ridges (the panel and `plough fill`). */
  fillCleared() {
    this.g.snowClear.fill();
  }

  /** The snow lying at (x, z), in cover units: the farm's cover, less where the blade has cleared it, more on a ridge (snowClear.js). */
  snowCoverAt(x, z) {
    const g = this.g;
    const cover = g.weather.cover;
    return g.snowClear ? g.snowClear.coverAt(x, z, cover) : cover;
  }

  /** Puts the cold on each vehicle's seat after a change to the frost, the snow or the temperature. */
  seatFrost() {
    for (const unit of this.g.units) unit.quad.seatFrost = this.g.weather.seatFrost;
  }

  /** Changes the weather to a kind at once, with the sky, the rain and the frost on the seats following. */
  setKind(kind) {
    const g = this.g;
    if (!g.weather.setKind(kind)) return false;
    g.forecast.cancel(); // set by hand: the day no longer turns, and the board has nothing to say
    g.weather.promise = null;
    g.world.setWeather(g.weather);
    this.seatFrost();
    return true;
  }

  /** How hard it is raining now, 0 to 1 (it settles back to what the weather would do in time). */
  setRain(amount) {
    this.g.weather.rain = this.g.weather.target = Math.max(0, Math.min(1, amount));
  }

  /** How hard it is snowing now, 0 to 1 (it settles back to what the weather would do in time). */
  setSnow(amount) {
    this.g.weather.snow = this.g.weather.snowTarget = Math.max(0, Math.min(1, amount));
  }

  /** How far the ground and the seats are under snow, 0 to 1. */
  setSnowCover(amount) {
    this.g.weather.cover = Math.max(0, Math.min(1, amount));
    this.seatFrost();
  }

  /** The day's temperature in degrees C. */
  setTemperature(celsius) {
    // It goes on following the time of day from there: the day's warmest moves so that it is this now.
    if (this.g.daylight) this.g.weather.peak = this.g.daylight.peakFor(celsius);
    this.g.weather.temperature = celsius;
    this.seatFrost();
  }

  /** Sets the time of day (hours after midnight; past 24 is the same night going on), with the temperature and the frost following at once. */
  setTime(hour) {
    const g = this.g;
    if (!g.daylight) return;
    g.daylight.hour = hour;
    g.weather.temperature = Math.round(g.daylight.temperature(g.weather.peak) * 10) / 10;
    this.seatFrost();
  }

  /**
   * The time of day moving on (world/daylight.js): the temperature with it, so the frost on the ground and the seats forms as the night
   * cools and thaws as the morning warms. The sky follows in world.update.
   */
  updateDaylight(dt) {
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

  /** The weather turns to another kind (forecast.js): the sky eases across, the rain follows and the day's warmest moves; the girls notice. */
  turn(turn) {
    const g = this.g;
    const seconds = (g.forecastParams.shiftHours * 3600) / g.daylight.p.clockRate;
    const warmth = ((KIND_WARMTH[turn.to] ?? 0) - (KIND_WARMTH[turn.from] ?? 0)) * g.forecastParams.tempShiftScale;
    g.weather.beginShift(turn.to, seconds, { warmth, note: { ...turn } });
    console.info(`The weather turns from ${turn.from} to ${turn.to} (${turn.told ? 'as the board said' : 'not on the board'}) over ${Math.round(seconds)} s`);
  }

  /** Turns the weather now, as it would at its time (the debug panel and the console). Returns false if this kind has nowhere to turn. */
  turnNow() {
    const g = this.g;
    const turn = g.forecast.turnNow(g.weather.kind, g.daylight.hour, g.forecastRandom);
    if (!turn) return false;
    this.turn(turn);
    return true;
  }

  /**
   * The wind (world/wind.js): ticks the day's wind and gusts, leans the hedges and trees with it and turns the weather vane into it, and lights
   * the yard's floodlights after dark.
   */
  updateWind(dt) {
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
      vane.userData.heading = vaneHeading(vane.userData.heading ?? wind.heading + Math.PI, wind.heading, wind.strength, dt, windUniforms.uWindTime.value); // into the wind
      vane.userData.set(vane.userData.heading);
    }
  }

  /** Lays the snow shader over the world and over each vehicle (once). The ground and the vehicles are left out of the world's, which they don't share. */
  coatSnow() {
    if (this.snowCoated) return;
    this.snowCoated = true;
    const g = this.g;
    const p = g.snowCoatParams;
    const covered = (x, z) => g.world.covered(x, z);
    g.world.terrain.mesh.userData.snowOwn = true; // the terrain shader draws the ground's own
    for (const unit of g.units) {
      unit.snowUniforms = snowUniforms(p);
      unit.snowLevel = covered(unit.quad.position.x, unit.quad.position.z) ? 0 : topsCover(g.weather.cover, p);
      unit.snowUniforms.uSnowTops.value = unit.snowLevel;
      unit.quad.model.userData.snowOwn = true;
      coatTree(unit.quad.model, unit.snowUniforms, { covered: () => false, p, coated: this.snowMaterials });
    }
    coatTree(g.scene, g.worldSnow.uniforms, { covered, p, coated: this.snowMaterials });
  }

  /**
   * The snow's programs prepared behind the start card on a day without snow (#1805): the coat is laid, `prepare` (the shader preparation)
   * asked for every program, and the coat taken off again, so the first snow in play links none. Snow that came meanwhile keeps its coat.
   */
  async prepareSnowShaders(prepare) {
    if (this.snowCoated) return 0;
    this.coatSnow();
    // Laid only for the programs: what is made meanwhile (a girl refitted) is not coated, so coatAhead still asks for its. A material cloned
    // from a coated one meanwhile would carry `userData.snowCoat` and never be coated: nothing in the game clones one behind the card.
    this.coatForPrep = true;
    const n = this.snowMaterials.length;
    try {
      await prepare();
    } finally {
      this.coatForPrep = false;
      const w = this.g.weather;
      if (w.cover <= 0 && w.snow <= 0) this.uncoatSnow();
    }
    return n;
  }

  /**
   * The snow coat laid on `root` (made in play, after the coat's programs were prepared) only for its programs to be asked for: gives back what
   * takes it off again, or null while it is snowing, as nothing made since is coated (#1805). The coat laid behind the card only for its
   * programs (prepareSnowShaders) doesn't count: what is made meanwhile has no coat, and would have none when it first snows.
   */
  coatAhead(root) {
    if (this.snowCoated && !this.coatForPrep) return null;
    const list = [];
    coatTree(root, this.g.worldSnow.uniforms, { covered: null, p: this.g.snowCoatParams, coated: list });
    return list.length ? () => list.forEach(uncoatMaterial) : null;
  }

  /** Takes the snow coat off everything `coatSnow` laid it on, as if it had never snowed. */
  uncoatSnow() {
    for (const m of this.snowMaterials.splice(0)) uncoatMaterial(m);
    for (const unit of this.g.units) {
      delete unit.snowUniforms;
      delete unit.snowLevel;
    }
    this.snowCoated = false;
  }

  /** The world's snow follows the ground's cover; a vehicle's settles while it snows, slides off as it moves and thaws indoors (snowCoat.js). */
  updateSnowCoat(dt) {
    const g = this.g;
    const w = g.weather;
    // The blade's strips fill in as it snows and go with the melt; the ground's shader gets the rows that changed (snowClear.js).
    g.snowClear?.update(dt, w.snow, w.cover);
    g.snowClearView?.update();
    if (!this.snowCoated) {
      if (w.cover <= 0 && w.snow <= 0) return;
      this.coatSnow();
    }
    g.worldSnow.update(dt, w.cover);
    const p = g.snowCoatParams;
    for (const unit of g.units) {
      if (!unit.snowUniforms) continue;
      const q = unit.quad;
      unit.snowLevel = vehicleSnowAfter(unit.snowLevel, dt, { snow: w.snow, cover: w.cover, speed: q.speed, indoors: !!g.world.covered(q.position.x, q.position.z) }, p);
      unit.snowUniforms.uSnowTops.value = unit.snowLevel;
      unit.snowUniforms.uSnowWet.value = g.worldSnow.uniforms.uSnowWet.value;
      unit.snowUniforms.uSnowEdge.value = p.holdEdge;
    }
  }
}
