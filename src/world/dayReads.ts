// The farm's day and its places as the game reads them (#1890, from game.js): the line on the date for the panel and the console, loading
// it again as another season, how warm the sun is, the leaves falling round you and where you are at the gravel pit. The game keeps a
// one-line delegate where a feature or a stand-in game calls it there. Tested on stand-ins in tests/worldLoadParts.test.js.

import type { Camera } from 'three';
import { hasAll } from '../core/lateGame.ts';
import { groundFor } from './seasons.js';
import { leavesInAir, DEFAULT_AUTUMN_PARAMS } from './autumn.ts';
import type { LeafFall } from './autumnView.js';
import { formatValue } from './records.js';
import type { Records } from './records.js';
import type { createQuarry } from './quarry.js';
import type { dateToday } from './seasons.js';
import type { Daylight } from './daylight.ts';

interface Point {
  x: number;
  z: number;
}

interface SeasonGame {
  date: ReturnType<typeof dateToday>;
  season: string;
  daylight: { p: { sunrise: number; sunset: number } };
}
const isSeasonGame = (g: object): g is SeasonGame => hasAll(g, ['date', 'season', 'daylight']);

/** One line about the farm's date and season, for the debug panel and the console. */
export function seasonText(game: object): string {
  if (!isSeasonGame(game)) throw new Error('the date\'s line needs the date, the season and the time of day');
  const d = game.date;
  return `${d.dom} ${d.monthName}, year ${d.year}: ${game.season} (${groundFor(game.season).label}); daylight ${game.daylight.p.sunrise}-${game.daylight.p.sunset}`;
}

/** The season is part of how the world is built (the trees, the wood's floor), so a different one means loading again with ?season= (the debug panel and console). */
export function reloadAsSeason(season: string): void {
  const params = new URLSearchParams(location.search);
  params.set('season', season);
  location.search = params.toString();
}

/** How bright and warm the sun is on the farm now (0..1): what makes it a day for dozing outside. */
export function sunWarmth(w: { def: { sky: { sunIntensity: number } }; rain: number; sunUp: number }): number {
  return Math.min(1, w.def.sky.sunIntensity / 2.6) * (1 - w.rain) * w.sunUp;
}

interface LeafGame {
  camera: Camera;
  daylight?: Daylight | null;
  autumn: boolean;
  autumnParams: typeof DEFAULT_AUTUMN_PARAMS;
  world: { fields: { woods: Parameters<typeof leavesInAir>[1] } };
  leafFall: LeafFall;
  weather: { rain: number };
  wind?: { strength: number } | null;
}
const isLeafGame = (g: object): g is LeafGame => hasAll(g, ['camera', 'autumn', 'autumnParams', 'world', 'leafFall', 'weather']);

/** Leaves drifting down round you under the trees, dimmed with the daylight (world/autumn.js). */
export function updateLeafFall(game: object, dt: number): void {
  if (!isLeafGame(game)) throw new Error('the leaves need the camera, the season, the world, the weather and the leaves');
  const cam = game.camera.position;
  const d = game.daylight;
  const light = d ? d.p.nightLight + (1 - d.p.nightLight) * d.sun.light : 1;
  const count = game.autumn ? leavesInAir(game.autumnParams, game.world.fields.woods, cam.x, cam.z) : 0;
  game.leafFall.update(dt, game.camera, game.weather.rain > 0.5 ? count * 0.4 : count, game.wind?.strength ?? 1, light);
}

interface QuarryGame {
  world: { fields: { quarry: ReturnType<typeof createQuarry> | null } };
  boardUnit?: { quad: { position: Point } } | null;
  camera: { position: Point };
  pitClimb: { running: boolean; run: { time: number }; youArmed: boolean };
  records: Records;
}
const isQuarryGame = (g: object): g is QuarryGame => hasAll(g, ['world', 'camera', 'pitClimb', 'records']);

/** Where you are at the gravel pit and how it is dealt, with the pit climb, for the panel and the console. */
export function describeQuarry(game: object): string {
  if (!isQuarryGame(game)) throw new Error('the gravel pit\'s line needs the world, the camera, the pit climb and the records');
  const quarry = game.world.fields.quarry;
  if (!quarry) return 'no gravel pit on this farm';
  const at = game.boardUnit ? game.boardUnit.quad.position : game.camera.position;
  const { a, s } = quarry.polar(at.x, at.z);
  const where = !quarry.inQuarry(at.x, at.z) ? 'you are away from it' : quarry.inPit(at.x, at.z) ? `you are down in it, ${(quarry.rimAt(a) - s).toFixed(0)} m in from the lip` : `you are ${(s - quarry.rimAt(a)).toFixed(0)} m from the lip`;
  const p = quarry.pit;
  const wall = quarry.frameAt(p.climbAt, 10);
  const dx = wall.x - p.x;
  const dz = wall.z - p.z;
  const side = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : dz > 0 ? 'south' : 'north';
  const pc = game.pitClimb;
  const climb = pc.running ? `timing ${pc.run.time.toFixed(1)} s` : pc.youArmed ? 'you are asked for' : 'idle';
  const best = game.records.best('pit');
  return `${where}; ${p.depth.toFixed(1)} m deep, ${(p.rx * 2).toFixed(0)} by ${(p.rz * 2).toFixed(0)} m; climb wall on the ${side} side, ${p.buttresses.length} buttresses; haul roads ${quarry.roadLength.toFixed(0)} m (to the lip and down the ${p.road.dir > 0 ? 'clockwise' : 'anticlockwise'} side) and ${quarry.rampPoints[quarry.rampPoints.length - 1].at.toFixed(0)} m (the other way); ${p.heaps.length} heaps; pit climb ${climb}${best ? `, best ${formatValue('pit', best.value)}` : ''}`;
}
