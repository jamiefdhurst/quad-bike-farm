// The console tree's branches for the day: the weather, the time, the season, ice, wind and mist. A file for each area (#1886);
// gameTree.ts puts them together.

import { SEASONS } from '../../world/seasons.ts';
import { reloadAsSeason, seasonText } from '../../world/dayReads.ts';
import { group, type GroupNode } from '../shell.ts';
import { WEATHER_KINDS } from '../../world/weather.ts';
import { num, ro, flag, text, choice } from './values.ts';
import type { TreeContext } from './context.ts';

/** Ice on the puddles, the ponds or the river: how thick each sheet is, and the console's buttons. */
interface Ice { thickness: number[], setAll(v: number): unknown, isIce(i: number): boolean, breakAll(): unknown }
/** The mist or the rainbow: how strong it is now, and what holds it (null when the day decides). */
interface Held { forced: unknown }

/** The game as the day's branches read it. */
export interface WeatherTreeGame {
  weather: {
    kind: unknown, rain: number, snow: number, cover: number, wet: number, temperature: number, frost: number, chill: number, damp: number, band: unknown,
    wind: number, storm: number, from: unknown,
  };
  weatherHost: {
    setKind(kind: string): unknown, setRain(v: number): unknown, setSnow(v: number): unknown, setSnowCover(v: number): unknown, yardCleared(): number,
    setTemperature(v: number): unknown, setTime(v: number): unknown, turnNow(): unknown,
  };
  worldSnow?: { look: { tops: number, wet: number } } | null;
  world: {
    streamLevel: { level: number };
    roadWet: { value: number, set(v: number): unknown };
    wear: { laneMean(): number, setLane(v: number): unknown };
    puddleIce: Ice;
    pondIce: Ice;
    riverIce: Ice;
  };
  setStreamLevel(level: number): unknown;
  season: unknown;
  autumn: unknown;
  wind: { strength: number, heading: number, setHeading(rad: number): unknown, gust: number, blowGust(): unknown };
  thunder: { flash: number, strike(): unknown };
  daylight: { hour: number, darkness: number, text(): unknown };
  forecast: { describe(hour: number): unknown };
  mistHost: {
    mist: Held & { level: number }, setMist(v: number | null): unknown,
    rainbow: Held & { strength: number }, setRainbow(v: number | null): unknown,
  };
}

export function weatherBranches({ g }: Pick<TreeContext<WeatherTreeGame>, 'g'>): { weather: GroupNode } {
  const w = (): WeatherTreeGame['weather'] => g.weather;
  const weather = group(() => ({
    kind: choice(Object.keys(WEATHER_KINDS), () => w().kind, (v) => g.weatherHost.setKind(v)),
    rain: num(() => w().rain, (v) => g.weatherHost.setRain(v), 0, 1, '', 'falling now'),
    snow: num(() => w().snow, (v) => g.weatherHost.setSnow(v), 0, 1, '', 'snowing now'),
    snowCover: num(() => w().cover, (v) => g.weatherHost.setSnowCover(v), 0, 1, '', 'how far the ground and seats are under snow'),
    snowTops: ro(() => g.worldSnow?.look.tops ?? 0, '', 'how far roofs, hedge tops, branches and props are under snow (the ground\'s cover times a little more; it shows once a snowy game or snowCover has coated them)'),
    yardCleared: ro(() => g.weatherHost.yardCleared(), '', 'how much of the yard the RB300\'s snow blade has cleared, 0 to 1 (`plough yard` clears it, `plough fill` fills it in again)'),
    snowMelt: ro(() => g.worldSnow?.look.wet ?? 0, '', 'how damp the bare roofs and walls look from a melt, 0 to 1'),
    stream: num(() => g.world.streamLevel.level, (v) => g.setStreamLevel(v), 0, 1, '', 'how high the stream stands, low to full (the ford deepens and runs faster)'),
    wet: num(() => w().wet, (v) => (w().wet = v), 0, 1, '', 'how wet the ground is'),
    temperature: num(() => w().temperature, (v) => g.weatherHost.setTemperature(v), -15, 35, '°C'),
    season: choice(SEASONS, () => g.season, (v) => reloadAsSeason(v), 'the season of the farm\'s date (spring, summer, autumn, winter); setting it loads the game again with ?season= (it shapes the weather, the daylight, the ground and the trees)'),
    date: text(() => seasonText(g), 'the farm\'s date, its season and the length of the daylight'),
    autumn: text(() => (g.autumn ? 'an autumn day: turned leaves, conkers, a slippery wood' : 'not an autumn day (set season)'), 'whether it is autumn (decided as the farm loads)'),
    frost: ro(() => w().frost),
    roadWet: num(() => g.world.roadWet.value, (v) => g.world.roadWet.set(v), 0, 1, '', 'how wet and shiny the tarmac is (it takes rain at once and dries in the sun and wind, in patches)'),
    lane: num(() => g.world.wear.laneMean(), (v) => g.world.wear.setLane(v), 0, 1, '', 'how rutted the green lane and the boundary track are, 0 sound to 1 a bog (the lane wears and recovers on its own as well)'),
    puddleIce: num(() => g.world.puddleIce.thickness[0] ?? 0, (v) => g.world.puddleIce.setAll(v), 0, 1, '', 'how thick the ice is on every puddle (0 open water; it then follows the temperature again)'),
    breakIce: flag(() => !g.world.puddleIce.thickness.some((_, i) => g.world.puddleIce.isIce(i)), (v) => v && g.world.puddleIce.breakAll(), 'on: every puddle\'s ice breaks now'),
    pondIce: num(() => Math.max(0, ...g.world.pondIce.thickness), (v) => g.world.pondIce.setAll(v), 0, 1, '', 'how thick the ice is on the ponds (0 open water; it then follows the temperature again)'),
    breakPondIce: flag(() => !g.world.pondIce.thickness.some((_, i) => g.world.pondIce.isIce(i)), (v) => v && g.world.pondIce.breakAll(), 'on: the ice on every pond breaks now'),
    riverIce: num(() => Math.max(0, ...g.world.riverIce.thickness), (v) => g.world.riverIce.setAll(v), 0, 1, '', 'how far the ice has grown out from the river\'s and the stream\'s banks (0 none; never the middle; it then follows the temperature again)'),
    chill: ro(() => w().chill),
    damp: ro(() => w().damp),
    band: text(() => w().band),
    wind: ro(() => w().wind),
    windNow: ro(() => g.wind.strength),
    windHeading: num(() => Math.round(((g.wind.heading * 180) / Math.PI + 360) % 360), (v) => g.wind.setHeading((v * Math.PI) / 180), 0, 360, '°', 'the way the wind blows towards, in degrees from south (z) round towards east (x)'),
    strike: flag(() => g.thunder.flash > 0.05, (v) => v && g.thunder.strike(), 'on: a flash of lightning now, somewhere in the hills (thunder follows)'),
    storm: ro(() => w().storm),
    gust: flag(() => g.wind.gust > 0.05, (v) => v && g.wind.blowGust(), 'on: a gust now'),
    time: num(() => g.daylight.hour, (v) => g.weatherHost.setTime(v), 0, 30, 'h', 'time of day, hours after midnight (past 24 is the same night going on)'),
    clock: text(() => g.daylight.text()),
    forecast: text(() => g.forecast.describe(g.daylight.hour), 'what the barn board says and what the day will do'),
    turn: flag(() => !!g.weather.from, (v) => v && g.weatherHost.turnNow(), 'on: the weather turns now (to what the forecast has, else something believable)'),
    darkness: ro(() => g.daylight.darkness),
    mist: num(() => g.mistHost.mist.level, (v) => g.mistHost.setMist(v), 0, 1, '', 'mist in the barley hollow (setting it holds it there; mistAuto lets the day decide)'),
    mistAuto: flag(() => g.mistHost.mist.forced === null, (v) => v && g.mistHost.setMist(null), 'on: the day decides the mist again'),
    rainbow: num(() => g.mistHost.rainbow.strength, (v) => g.mistHost.setRainbow(v), 0, 1, '', 'a rainbow opposite the sun, which has to be up (setting it holds it there; rainbowAuto lets the weather decide)'),
    rainbowAuto: flag(() => g.mistHost.rainbow.forced === null, (v) => v && g.mistHost.setRainbow(null), 'on: a shower with the sun out decides the rainbow again'),
  }), 'the day');

  return { weather };
}
