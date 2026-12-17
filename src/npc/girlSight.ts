// What the girls can see (#1890, from game.js): whether a girl can see you past the hedges, the buildings and the vehicles (npc/sight.ts), and
// what there is on the farm to take you to see (npc/sights.ts). The game keeps `girlSees` and `sightsFor`, as banter's feature and each
// girl's mind ask it. Tested on a stand-in game in tests/worldLoadParts.test.js.

import { hasAll } from '../core/lateGame.ts';
import { canSee, type HedgeLine } from './sight.ts';
import type { Building } from './detour.ts';
import { gatesFoundOpen } from './sights.ts';
import { leftRunningSituation } from './leftRunning.ts';

interface Point {
  x: number;
  y: number;
  z: number;
}
interface Collidable {
  physics: { collider: { handle: number } };
}
interface Towed {
  obstacle?: { collider: { handle: number } } | null;
}
interface SightGame {
  units: { quad: Collidable }[];
  trailer?: Towed | null;
  tipTrailer?: Towed | null;
  sprayer?: Towed | null;
  harrows?: Towed | null;
  physics: { castRay(ray: object, len: number, solid: boolean, ...rest: unknown[]): unknown };
  RAPIER: { Ray: new (origin: Point, dir: Point) => object };
}
const isSightGame = (g: object): g is SightGame => hasAll(g, ['units', 'physics', 'RAPIER']);

/** Whether a vehicle or trailer, as the physics has it, is between two eyes. */
export function vehicleBlocksSight(game: object, a: Point, b: Point): boolean {
  if (!isSightGame(game)) throw new Error('sight needs the vehicles and the physics');
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.01) return false;
  const towed = [game.trailer, game.tipTrailer, game.sprayer, game.harrows].map((t) => t?.obstacle?.collider.handle);
  const mine = new Set([...game.units.map((u) => u.quad.physics.collider.handle), ...towed]);
  const hit = game.physics.castRay(new game.RAPIER.Ray(a, { x: dx / len, y: dy / len, z: dz / len }), len, true, undefined, undefined, undefined, undefined, (c: { handle: number }) => mine.has(c.handle));
  return !!hit;
}

interface SeesGame {
  player: { params: { eyeHeight: number } };
  world: { fields: { hedges: HedgeLine[] }; sightBuildings: Building[] };
}
const isSeesGame = (g: object): g is SeesGame => hasAll(g, ['player', 'world']);

/** Whether girl `c` can see you, stood at `at` (your feet). */
export function girlSees(game: object, c: { root: { position: Point } }, at: Point): boolean {
  if (!isSeesGame(game)) throw new Error('a girl\'s sight needs you and the world');
  const eye = { x: c.root.position.x, y: c.root.position.y + 1.4, z: c.root.position.z };
  const to = { x: at.x, y: at.y + game.player.params.eyeHeight, z: at.z };
  return canSee(eye, to, {
    hedges: game.world.fields.hedges,
    buildings: game.world.sightBuildings,
    blockedBy: (p: Point, q: Point) => vehicleBlocksSight(game, p, q),
  });
}

interface SightQuad {
  position: { x: number; z: number };
  rider?: unknown;
  driver?: unknown;
  passenger?: unknown;
}
interface LeftWatch {
  culprit(id: string): string | null | undefined;
  times(who: string): number;
  p: Parameters<typeof leftRunningSituation>[2];
}
interface SightsGame {
  world: { fields?: { hill?: { waitSpot?: { x: number; z: number } | null } | null }; props?: { gates?: Parameters<typeof gatesFoundOpen>[0] } };
  girlUnits: { id: string; quad: SightQuad; engine: { isRunning: boolean } }[];
  wearWatch?: { left: LeftWatch } | null;
}
const isSightsGame = (g: object): g is SightsGame => hasAll(g, ['world', 'girlUnits']);

/** What there is to take you to see now (npc/sights.ts): a gate left open, the view up the hill, a quad left running that isn't hers. */
export function sightsFor(game: object, girl: { quad?: object | null }): object {
  if (!isSightsGame(game)) throw new Error('the sights need the world and the girls\' quads');
  const hill = game.world.fields?.hill;
  const running = [];
  const left = game.wearWatch?.left;
  for (const unit of game.girlUnits) {
    const q = unit.quad;
    const who = left?.culprit(unit.id);
    if (!left || !who || q === girl.quad || q.rider || q.driver || q.passenger || !unit.engine.isRunning) continue;
    running.push({ x: q.position.x, z: q.position.z, line: leftRunningSituation(who, left.times(who), left.p) });
  }
  return {
    gates: gatesFoundOpen(game.world.props?.gates ?? []),
    view: hill?.waitSpot ? { x: hill.waitSpot.x, z: hill.waitSpot.z, look: { x: hill.waitSpot.x, z: hill.waitSpot.z + 50 } } : null,
    running,
  };
}
