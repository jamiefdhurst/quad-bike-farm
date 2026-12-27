// The farm's day as the game loads (#1890, from Game.load): its date, its time of day, its weather, temperature, forecast and wind, and the
// rain, thunder, snow and leaves that show them. Each is called at the point in the load its block was, and draws from the stream it drew
// from, so a seed deals the same day as before: the date before the world is built (autumn turns the trees), the time of day once the
// vehicles' history is dealt, and the weather after every vehicle. Tested on a stand-in game in
// tests/worldLoadParts.test.js.

import type { Scene } from 'three';
import { stream } from '../core/random.ts';
import { hasAll } from '../core/lateGame.ts';
import { registerTuning, TUNE } from '../core/tuning.ts';
import { VehicleLights } from '../effects/vehicleLights.ts';
import { Rain } from '../effects/rain.ts';
import { Snow } from '../effects/snow.ts';
import { Daylight, DEFAULT_DAYLIGHT_PARAMS, DAYLIGHT_PARAM_RANGES } from './daylight.ts';
import { dateToday, daylightParams, weatherWeights, temperatureBandWeights, groundFor, isAutumn } from './seasons.ts';
import { Weather, pickWeatherKind, pickTemperature } from './weather.ts';
import { Forecast, DEFAULT_FORECAST_PARAMS, FORECAST_PARAM_RANGES } from './forecast.ts';
import { Wind, pickHeading, DEFAULT_WIND_PARAMS, WIND_PARAM_RANGES } from './wind.ts';
import { Thunderstorm, DEFAULT_THUNDER_PARAMS, THUNDER_PARAM_RANGES } from './thunder.ts';
import { DEFAULT_SNOW_COAT_PARAMS, SNOW_COAT_PARAM_RANGES } from './snowCoat.ts';
import { WorldSnow } from './snowCoatView.ts';
import { WeatherHost, type WeatherHostGame } from './weatherHost.ts';
import { DEFAULT_AUTUMN_PARAMS, AUTUMN_PARAM_RANGES } from './autumn.ts';
import { LeafFall } from './autumnView.ts';

type FarmDate = ReturnType<typeof dateToday>;
type DayWeather = Weather & { season: string };

/** What the farm remembers of itself before it is loaded (farm/farmSave.ts openFarm): its seed and which day it is, if it has them. */
export interface FarmPeek {
  farmSeed?: number | null;
  day?: number;
}

interface DateGame {
  seed: number;
  date?: FarmDate;
  season?: string;
  autumn?: boolean;
}
const isDateGame = (g: object): g is DateGame => hasAll(g, ['seed']);

/** The farm's date and season (world/seasons.ts), from its own calendar, started on a date dealt from its seed; `?season=` forces one. */
export function setUpDate(game: object, farmPeek: FarmPeek, search: string): void {
  if (!isDateGame(game)) throw new Error('the date needs the game\'s seed');
  const date = dateToday({ farmSeed: farmPeek.farmSeed ?? game.seed, day: farmPeek.day, forced: new URLSearchParams(search).get('season') });
  game.date = date;
  game.season = date.season;
  game.autumn = isAutumn(date.season);
}

interface TimeGame {
  seed: number;
  date: FarmDate;
  scene: Scene;
  daylight?: Daylight;
  vehicleLights?: VehicleLights;
}
const isTimeGame = (g: object): g is TimeGame => hasAll(g, ['seed', 'date', 'scene']);

/**
 * The time of day (world/daylight.ts): its own start each game, morning or afternoon (`?time=16.5` starts it then), running on into the
 * night; and the real light from the lit vehicles' lamps, a fixed pool (effects/vehicleLights.ts).
 */
export function setUpTimeOfDay(game: object, search: string): void {
  if (!isTimeGame(game)) throw new Error('the time of day needs the seed, the date and the scene');
  const forcedTime = new URLSearchParams(search).get('time');
  const start = forcedTime !== null && Number.isFinite(+forcedTime) ? +forcedTime : null;
  game.daylight = new Daylight(daylightParams(DEFAULT_DAYLIGHT_PARAMS, game.date), { random: stream(game.seed, 'daylight'), start });
  registerTuning(TUNE.world, 'Time of day', game.daylight.p, DAYLIGHT_PARAM_RANGES);
  game.vehicleLights = new VehicleLights(game.scene);
}

interface WeatherGame {
  seed: number;
  season: string;
  date: FarmDate;
  daylight: Daylight;
  world: { dustParams: { seasonDust: number }; props: { moor?: { setDate(date: FarmDate): void } | null, village?: { setDate(date: FarmDate): void } | null }; daylight?: Daylight };
  weather?: DayWeather;
  forecastParams?: typeof DEFAULT_FORECAST_PARAMS;
  forecastRandom?: () => number;
  forecast?: Forecast;
  wind?: Wind;
}
const isWeatherGame = (g: object): g is WeatherGame => hasAll(g, ['seed', 'season', 'date', 'daylight', 'world']);

/**
 * This game's weather (`?weather=rain` forces one, `?temp=-3` the temperature as the game starts), whether the day turns to something else and
 * what the barn's forecast board says (world/forecast.ts), and the day's wind (world/wind.ts), each on its own stream, so a seed has the same
 * weather whatever vehicles the farm has bought and wherever they were left (#1893).
 */
export function dealWeather(game: object, search: string): void {
  if (!isWeatherGame(game)) throw new Error('the weather needs the seed, the season, the date, the time of day and the world');
  const params = new URLSearchParams(search);
  const random = stream(game.seed, 'weather');
  const forced = params.get('weather');
  const kind = forced ?? pickWeatherKind(random, weatherWeights(game.season));
  const forcedTemp = params.get('temp');
  // The picked temperature is the day's warmest; ?temp= sets it as it is when the game starts.
  const celsius = forcedTemp !== null && forcedTemp !== '' && Number.isFinite(+forcedTemp) ? game.daylight.peakFor(+forcedTemp) : pickTemperature(kind, stream(game.seed, 'temperature'), temperatureBandWeights(game.season));
  const weather = Object.assign(new Weather(kind, random, celsius), { season: game.season }); // the season for the girls' remark on the time of year (companionVoice.watchWeather)
  game.weather = weather;
  weather.groundWet = groundFor(game.season).wet; // the ground never dries below the season's damp: winter's mud, spring's soft going
  weather.wet = Math.max(weather.wet, weather.groundWet);
  game.world.dustParams.seasonDust = groundFor(game.season).dust;
  game.world.props.moor?.setDate(game.date); // the Moor's plants for the farm's date (#713)
  game.world.props.village?.setDate(game.date); // and the pub's board for its day of the week (#1543)
  weather.temperature = Math.round(game.daylight.temperature(celsius) * 10) / 10;
  // A forced weather stays put.
  const forecastParams = (game.forecastParams = { ...DEFAULT_FORECAST_PARAMS });
  registerTuning(TUNE.world, 'Forecast', forecastParams, FORECAST_PARAM_RANGES);
  game.forecastRandom = stream(game.seed, 'forecast');
  game.forecast = new Forecast(kind, game.daylight.hour, game.forecastRandom, forecastParams, { frozen: forced !== null });
  weather.promise = game.forecast.promise();
  const windRandom = stream(game.seed, 'wind');
  game.wind = new Wind(windRandom, pickHeading(windRandom), { ...DEFAULT_WIND_PARAMS });
  registerTuning(TUNE.world, 'Wind', game.wind.p, WIND_PARAM_RANGES);
  game.wind.update(0, weather.wind);
  game.world.daylight = game.daylight;
}

interface SkyGame {
  seed: number;
  scene: Scene;
  weather: DayWeather;
  world: { setWeather(w: DayWeather): void };
  rain?: Rain;
  thunderParams?: typeof DEFAULT_THUNDER_PARAMS;
  thunder?: Thunderstorm;
  snow?: Snow;
  snowCoatParams?: typeof DEFAULT_SNOW_COAT_PARAMS;
  worldSnow?: WorldSnow;
}
const isSkyGame = (g: object): g is SkyGame => hasAll(g, ['seed', 'scene', 'weather', 'world']);

/**
 * What falls and flashes: the rain, lightning and thunder in a storm (world/thunder.ts), the snow, and the snow coat on roofs, hedges,
 * trees, props and parked vehicles (world/snowCoat.ts), which costs nothing until it first snows.
 */
export function setUpSky(game: object): void {
  if (!isSkyGame(game)) throw new Error('the sky needs the seed, the scene, the weather and the world');
  game.world.setWeather(game.weather);
  game.rain = new Rain(game.scene, stream(game.seed, 'rainDrops'));
  game.thunderParams = { ...DEFAULT_THUNDER_PARAMS };
  registerTuning(TUNE.world, 'Thunderstorm', game.thunderParams, THUNDER_PARAM_RANGES);
  game.thunder = new Thunderstorm(game.thunderParams, stream(game.seed, 'thunder'));
  game.snow = new Snow(game.scene, stream(game.seed, 'snowFlakes'));
  game.snowCoatParams = { ...DEFAULT_SNOW_COAT_PARAMS };
  registerTuning(TUNE.world, 'Snow coat', game.snowCoatParams, SNOW_COAT_PARAM_RANGES);
  game.worldSnow = new WorldSnow(game.snowCoatParams);
}

/** The game as the weather's host reads it (weatherHost.ts), with what this puts on it. */
interface HostGame extends WeatherHostGame {
  scene: Scene;
  seed: number;
  weatherHost?: WeatherHost;
  autumnParams?: typeof DEFAULT_AUTUMN_PARAMS;
  leafFall?: LeafFall;
}
const isHostGame = (g: object): g is HostGame => hasAll(g, ['scene', 'weather', 'seed']);

/**
 * The weather's host (world/weatherHost.ts): its switches, the time of day, the wind, the snow coat and the snow the blade clears. A snowy
 * game is coated as it loads. Then the leaves coming down under the trees on an autumn day (world/autumn.js).
 */
export function setUpWeatherHost(game: object): void {
  if (!isHostGame(game)) throw new Error('the weather\'s host needs the scene, the weather and the seed');
  game.weatherHost = new WeatherHost(game);
  if (game.weather.cover > 0 || game.weather.snow > 0) game.weatherHost.coatSnow();
  game.autumnParams = { ...DEFAULT_AUTUMN_PARAMS };
  registerTuning(TUNE.world, 'Autumn', game.autumnParams, AUTUMN_PARAM_RANGES);
  game.leafFall = new LeafFall(game.scene, stream(game.seed, 'leafFall'));
}
