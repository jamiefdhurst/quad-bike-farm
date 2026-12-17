// What the bucket list needs to know about the game this frame, read off the running game (achievements.ts says what each field means).
// Kept apart from achievements.ts so that stays pure; the places are plain boxes in the farm's layout.

import { atFord } from '../world/hill.ts';
import type { FordLayout } from '../world/hill.ts';
import type { RideSnap, Snapshot } from './achievements.ts';

const NOT_QUADS = ['hartley', 'yak', 'tor', 'crag', 'rusty'];

interface Point { x: number, z: number }
interface Box { minX: number, maxX: number, minZ: number, maxZ: number }
interface Footprint { x: number, z: number, halfX: number, halfZ: number }
/** The parts of the farm's layout the places are boxes in (world/layout.ts). */
export interface PlacesLayout {
  hill: { pasture: Box, wood: Box } & FordLayout['hill'];
  dutchBarn: Footprint;
  fieldShed: Footprint;
  quarry?: Box | null;
  road: {
    z: number, halfWidth: number, fromX: number, toX: number,
    grid: { x?: number, length: number },
    pad?: { x: number, radius: number } | null,
  };
  jumpRamp: { x: number, z: number, yaw: number, length: number };
}

/** A vehicle on the farm, as the bucket list counts it. */
interface SnapQuad { position: Point, speed: number, airborne: boolean, isTipped: boolean, yaw: number, bog: { stuck: boolean } }
interface SnapUnit { id: string, model: string, quad: SnapQuad, engine: { isRunning: boolean } }
interface SnapGirl { quad?: unknown, character: { id: string }, fsm: { is(...states: string[]): boolean } }
interface Pull { state: string, target?: unknown }
/** What the bucket list reads of the game each frame. */
export interface SnapshotGame {
  world: { layout: PlacesLayout };
  boardUnit?: SnapUnit | null;
  player: { position: Point, seat: string };
  companions: SnapGirl[];
  units: SnapUnit[];
  winch?: Pull | null;
  bigs?: { chains(): Pull[] } | null;
  favour: { mood(id: string): string };
  startPlaces?: string[];
  weather: { name: string, rain: number };
  washing?: unknown;
}

const inBox = (p: Point, minX: number, maxX: number, minZ: number, maxZ: number): boolean => p.x >= minX && p.x <= maxX && p.z >= minZ && p.z <= maxZ;

/** Which of the listed places a point is in (PLACES in achievements.ts). */
export function placesAt(p: Point, layout: PlacesLayout): string[] {
  const out: string[] = [];
  const h = layout.hill;
  if (atFord(p, layout)) out.push('ford');
  if (inBox(p, h.pasture.minX, h.pasture.maxX, h.pasture.minZ, h.pasture.maxZ)) out.push('pasture');
  if (inBox(p, h.wood.minX, h.wood.maxX, h.wood.minZ, h.wood.maxZ)) out.push('wood');
  const db = layout.dutchBarn;
  if (inBox(p, db.x - db.halfX - 2, db.x + db.halfX + 2, db.z - db.halfZ - 2, db.z + db.halfZ + 2)) out.push('dutchBarn');
  const fs = layout.fieldShed;
  if (inBox(p, fs.x - fs.halfX - 2, fs.x + fs.halfX + 2, fs.z - fs.halfZ - 2, fs.z + fs.halfZ + 2)) out.push('fieldShed');
  const q = layout.quarry;
  if (q && inBox(p, q.minX, q.maxX, q.minZ, q.maxZ)) out.push('gravelPit');
  const r = layout.road;
  // The drive's grid says where it is; today's starts at the road's end.
  const [gx0, gx1] = r.grid.x === undefined ? [r.fromX, r.fromX + r.grid.length + 0.5] : [r.grid.x - r.grid.length / 2 - 0.5, r.grid.x + r.grid.length / 2 + 0.5];
  if (inBox(p, gx0, gx1, r.z - r.halfWidth, r.z + r.halfWidth)) out.push('cattleGrid');
  if (r.pad ? p.x >= r.pad.x - r.pad.radius && Math.abs(p.z - r.z) <= r.pad.radius : p.x >= r.toX - 8 && Math.abs(p.z - r.z) <= r.halfWidth + 1) out.push('farEnd'); // the drive's is its lane end
  return out;
}

/**
 * The places that count for the bucket list: where you are, less any you started the day in and have not left yet (you arrive in your car on the
 * pad at the end of the farm road: that is not following the road to its end). Returns them and what is left of `started`.
 */
export function earnedPlaces(here: string[], started: string[] = []): { places: string[], started: string[] } {
  const still = started.filter((pl) => here.includes(pl));
  return { places: here.filter((pl) => !still.includes(pl)), started: still };
}

export function achievementSnapshot(game: SnapshotGame, _ridden?: unknown): Snapshot {
  const layout = game.world.layout;
  const board = game.boardUnit;
  const pos = board ? board.quad.position : game.player.position;
  let riding: RideSnap | null = null;
  if (board) {
    const q = board.quad;
    const ramp = layout.jumpRamp;
    const lipX = ramp.x + Math.sin(ramp.yaw) * ramp.length;
    const lipZ = ramp.z + Math.cos(ramp.yaw) * ramp.length;
    const seat = game.player.seat === 'rider' ? 'rider' : 'pillion';
    riding = {
      id: board.id,
      seat,
      speed: Math.abs(q.speed),
      airborne: q.airborne,
      tipped: q.isTipped,
      yaw: q.yaw,
      nearRamp: Math.hypot(q.position.x - lipX, q.position.z - lipZ),
      running: board.engine.isRunning,
      girlsOnBoard: game.companions.filter((c) => c.quad === q && c.fsm.is('mounting', 'seated', 'shuffling')).length,
      driver: seat === 'pillion' ? (game.companions.find((c) => c.quad === q && c.fsm.is('driving'))?.character.id ?? null) : null,
    };
  }
  const idOf = (quad: unknown): string | undefined => game.units.find((u) => u.quad === quad)?.id;
  const pulling: { id: string | undefined, by: string }[] = [];
  if (game.winch?.state === 'hooked' && game.winch.target) pulling.push({ id: idOf(game.winch.target), by: 'winch' });
  for (const c of game.bigs?.chains() ?? []) if (c.state === 'hooked' && c.target) pulling.push({ id: idOf(c.target), by: 'chain' });
  const quads = game.units.filter((u) => !NOT_QUADS.includes(u.model));
  return {
    riding,
    quadIds: quads.map((u) => u.id),
    running: game.units.filter((u) => u.engine.isRunning).map((u) => u.id),
    stuck: game.units.filter((u) => u.quad.bog.stuck).map((u) => u.id),
    pulling,
    tippedIds: game.units.filter((u) => u.quad.isTipped).map((u) => u.id),
    favoured: game.companions.filter((c) => game.favour.mood(c.character.id) === 'favoured').map((c) => c.character.id),
    places: (() => {
      const e = earnedPlaces(placesAt(pos, layout), game.startPlaces);
      game.startPlaces = e.started;
      return e.places;
    })(),
    weather: game.weather.name,
    rain: game.weather.rain,
    washing: !!game.washing,
  };
}
