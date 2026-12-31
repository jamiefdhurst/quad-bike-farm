// Putting a vehicle on the farm at once, and taking one off it (#2006): the console's `spawn` and `remove`, and the Vehicles tab's rows. A spawn is
// dealt an ad of the model in the condition asked for, recorded as bought for nothing (Market.take) and built where you are, through the vehicle
// mover's own build and join (farm/deliveryJoin.ts), so it is the same machine she would have brought. A removal goes the way a collected one does
// (farm/collectionJoin.ts), with no trailer and no money (Market.drop). Building one holds the game up for a moment in play: accepted for these two
// alone (Jamie, 20 December 2026), and tools/builtInPlay.mjs passes what is built with this file on the stack.

import { Quaternion, Euler, type Camera, type Object3D } from 'three';
import type * as RAPIER from '@dimforge/rapier3d';
import { stream } from '../core/random.ts';
import { makeAd, FOR_SALE, colourName, boughtLabel, type Ad, type Bought, type Market, type MarketParams, type MarketSpec } from './classifieds.ts';
import { ALWAYS_TAKEN } from './secondBigs.ts';
import { buildDelivery, joinDelivered, deliveryGame, type DeliveryGame } from './deliveryJoin.ts';
import { holdOn, releaseCollected, dropCollected, type CollectGame, type CollectUnit } from './collectionJoin.ts';
import { kindOf } from '../vehicle/bigFleet.ts';
import { hasAll } from '../core/lateGame.ts';
import type { Random } from '../core/saveData.ts';
import type { DealSpawn, DealUnit } from './vehicleDeal.ts';

/** The conditions a spawn can be in: as an ordinary ad deals it, brand new (#1694), a project that runs badly (#1702) or one sold as a non-runner (#1705). */
export const SPAWN_CONDITIONS = ['normal', 'new', 'project-running', 'project-broken'] as const;
export type SpawnCondition = (typeof SPAWN_CONDITIONS)[number];

export const isSpawnCondition = (c: string): c is SpawnCondition => SPAWN_CONDITIONS.some((x) => x === c);

/** The conditions `model` can come in: a vintage one (the Plover) is never sold new, so it never comes new. */
export const conditionsFor = (model: string): SpawnCondition[] => SPAWN_CONDITIONS.filter((c) => c !== 'new' || !FOR_SALE[model]?.vintage);

/** What a seeded game says for either: it keeps no sale, so nothing put on or taken off would last. */
export const SEEDED_SPAWN = 'A seeded game keeps nothing, so a vehicle put on the farm would not be kept';
export const SEEDED_REMOVE = 'A seeded game keeps nothing, so a vehicle taken off the farm would be back tomorrow';

/** The market's chances that make an ad come in `condition`: the ad's last roll decides which kind it is (classifieds.ts makeAd), so these settle it. */
function forced(condition: SpawnCondition, P: MarketParams): MarketParams {
  const project = condition === 'project-running' || condition === 'project-broken';
  return { ...P, newAdChance: condition === 'new' ? 1 : 0, projectAdChance: project ? 1 : 0, projectNonRunnerChance: condition === 'project-broken' ? 1 : 0 };
}

/** An ad for `model` in `condition`: its colour, readings and wear dealt from `random` as any ad's are. */
export function spawnAd(random: Random, model: string, condition: SpawnCondition, spec: Pick<MarketSpec, 'hoursRange' | 'odoRange'>, P: MarketParams): Ad {
  return makeAd(random, model, spec, 0, forced(condition, P));
}

/** Why `model` can't be spawned in `condition`, or null: a model or condition that isn't one lists the ones that are. */
export function whySpawnNot(model: string, condition: string, specsById: Record<string, unknown>): string | null {
  const models = Object.keys(FOR_SALE).filter((m) => specsById[m]);
  if (!models.includes(model)) return `There is no "${model}" for sale. There are ${models.join(', ')}`;
  const can = conditionsFor(model);
  if (!isSpawnCondition(condition) || !can.includes(condition)) {
    const why = isSpawnCondition(condition) ? `The ${model} is never sold new` : `"${condition}" is not a condition`;
    return `${why}. It can be ${can.join(', ')}`;
  }
  return null;
}

/** Where on the ground a point is. */
export interface XZ { x: number, z: number }

/**
 * The free ground in the yard nearest `you`: points `step` apart inside the yard's circle, nearest you first, the first that `free` passes. Null if none
 * does.
 */
export function nearestFreeSpot(you: XZ, yard: XZ & { radius: number }, free: (x: number, z: number) => boolean, step = 1.5): XZ | null {
  const n = Math.floor(yard.radius / step);
  const spots: XZ[] = [];
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) if (Math.hypot(i * step, j * step) <= yard.radius) spots.push({ x: yard.x + i * step, z: yard.z + j * step });
  }
  spots.sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z));
  return spots.find((p) => free(p.x, p.z)) ?? null;
}

/** Half a vehicle's footprint, across and along, with a hand's breadth round it: a big one's (a tractor, a UTV, a cab or a car), the mower's with its collector on, or a quad's. */
export const footprint = (model: string): { hx: number, hz: number } => (kindOf({ model }) ? { hx: 1.5, hz: 2.9 } : { hx: 0.9, hz: model === 'clipper' ? 1.8 : 1.5 });

/** The game, as a spawn reads it beyond what the mover's build and join do. */
export interface SpawnGame {
  seed: number;
  farm: { seeded: boolean, day: number };
  specsById: Record<string, (MarketSpec & { label?: string }) | undefined>;
  marketParams: MarketParams;
  market: Pick<Market, 'take' | 'bought' | 'sold'>;
  units: { id: string }[];
  player: { position: XZ, yaw: number };
  world: { heightAt(x: number, z: number): number, layout?: { yard?: (XZ & { radius?: number }) | null } | null, terrain?: { collider: { handle: number } } | null };
  physics?: RAPIER.World | null;
  RAPIER?: typeof RAPIER | null;
  renderer?: { compile(object: Object3D, camera: Camera, scene?: Object3D | null): unknown } | null;
  camera?: Camera | null;
  scene?: Object3D | null;
}

/** What a spawn or a removal did: what the console prints, and the unit and record for a test and the smoke run. */
export interface Done { said: string, unit?: DealUnit | CollectUnit, record?: Bought }

/** How a spawn builds the vehicle and hands it to the farm (the mover's own, unless a test gives stand-ins), and whether a seeded game may have one (the smoke run's). */
export interface SpawnOptions {
  build?: (record: Bought, spawn: DealSpawn) => DealUnit | null;
  join?: (unit: DealUnit, record: Bought) => void;
  evenSeeded?: boolean;
}

/** Each game's luck for its spawns: the day's seed, never the farm's, drawn afresh on every call, so two spawns of one model can differ. */
const luck = new WeakMap<object, Random>();
const luckOf = (game: SpawnGame): Random => {
  const r = luck.get(game) ?? stream(game.seed, 'spawn');
  luck.set(game, r);
  return r;
};

/** A vehicle's coat that bakes its worn edges a piece at a time (vehicle/detail/wear.ts, as the real one does; a test's stand-in has none). */
const bakes = (coat: object): coat is { bakeStep(): boolean } => 'bakeStep' in coat && typeof coat.bakeStep === 'function';

/** A vehicle that draws the crack in its own plastics, as the real one does (a test's stand-in doesn't). */
const draws = (quad: object): quad is { syncPlastics(): void } => 'syncPlastics' in quad && typeof quad.syncPlastics === 'function';

/** Whether a box of `model`'s footprint, turned to `yaw`, stands at (x, z) clear of everything solid but the ground. Always clear in a game without physics. */
export function freeFor(game: Pick<SpawnGame, 'physics' | 'RAPIER'> & { world: Pick<SpawnGame['world'], 'heightAt' | 'terrain'> }, model: string, yaw: number): (x: number, z: number) => boolean {
  const { physics, RAPIER: R } = game;
  if (!physics || !R) return () => true;
  const { hx, hz } = footprint(model);
  const hy = 0.9;
  const shape = new R.Cuboid(hx, hy, hz);
  const q = new Quaternion().setFromEuler(new Euler(0, yaw, 0));
  const rot = { x: q.x, y: q.y, z: q.z, w: q.w };
  const ground = game.world.terrain?.collider.handle;
  const notGround = (c: RAPIER.Collider): boolean => c.handle !== ground;
  return (x, z) => !physics.intersectionWithShape({ x, y: game.world.heightAt(x, z) + 0.25 + hy, z }, rot, shape, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, notGround);
}

/**
 * Puts one of `model` on the farm now in `condition` (#2006): an ad dealt in that condition, recorded as bought for nothing, built on the yard's free ground
 * nearest you, facing the way you face, and handed to the farm as the mover hands one over. Its worn edges are baked and its shaders made at once too,
 * so nothing more is built for it in the frames after. Returns what it did, or why not.
 */
export function spawnVehicle(game: SpawnGame, model: string, condition: string = 'normal', options: SpawnOptions = {}): Done {
  const { evenSeeded = false } = options;
  if (game.farm.seeded && !evenSeeded) return { said: SEEDED_SPAWN };
  const why = whySpawnNot(model, condition, game.specsById);
  const spec = game.specsById[model];
  if (why || !spec || !isSpawnCondition(condition)) return { said: why ?? `There is no "${model}" for sale` };
  const yard = game.world.layout?.yard;
  const you = game.player.position;
  const yaw = game.player.yaw + Math.PI; // the way you face: your camera looks down -z at your yaw, and a vehicle faces +z at its own
  const spot = nearestFreeSpot(you, { x: yard?.x ?? you.x, z: yard?.z ?? you.z, radius: yard?.radius ?? 20 }, freeFor(game, model, yaw));
  if (!spot) return { said: 'There is no free ground on the yard for it' };
  const ad = spawnAd(luckOf(game), model, condition, spec, game.marketParams);
  const record = game.market.take(ad, game.farm.day, [...game.units.map((u) => u.id), ...ALWAYS_TAKEN, ...game.market.sold]);
  if (!record) return { said: `You can't take on more than ${game.marketParams.maxBought} bought vehicles` };
  const own = (): DeliveryGame => deliveryGame(game, 'the console\'s spawn');
  const { build = (r, s) => buildDelivery(own(), r, s), join = (u, r) => joinDelivered(own(), u, r) } = options;
  const unit = build(record, { ...spot, yaw, where: 'in the yard' });
  if (!unit) {
    game.market.bought.splice(game.market.bought.indexOf(record), 1);
    return { said: `The ${model} could not be built` };
  }
  join(unit, record);
  const coat = unit.mud?.coat;
  if (coat && bakes(coat)) while (coat.bakeStep()); // its worn edges now too, not a piece a frame as the load's are (Game.bakeWear)
  if (draws(unit.quad)) unit.quad.syncPlastics(); // and the crack in its plastics if it came with one, not in the next frame (bodgeWatchFeature.ts)
  if (game.renderer && game.camera) game.renderer.compile(unit.quad.model, game.camera, game.scene); // its programs now, with this on the stack
  const name = boughtLabel({ id: model, label: spec.label }) ?? model;
  return { said: `The ${colourName(record.colour)} ${name} (${record.unitId}) is on the yard, ${condition}`, unit, record };
}

/** The game, as a removal reads it beyond what the collection does. */
export interface RemoveGame extends CollectGame {
  units: (CollectUnit & { spec?: { car?: unknown, owner?: unknown } | null, label?: string, barnFind?: unknown })[];
  farm: { seeded: boolean };
  market: Pick<Market, 'drop'>;
  trafficHost?: { collector?: { land(spilled: unknown): void } | null } | null;
  rustyUnit?: unknown;
  ploverUnit?: unknown;
  saveFarm?(): unknown;
  refreshMarketViews?(): unknown;
}

/** What a removal says for each of the collection's holds it refuses: you on it, a girl driving it or on it, or it tied to something. Rolling is no hold here. */
const HOLD_SAYS: Record<string, string> = {
  you: 'You are on it: get off first',
  driving: 'A girl is driving it',
  girl: 'A girl is on it',
  loaded: 'It is towing or being towed, or held by a winch, a lead or the bale trailer: unhook it first',
};

/** Why `unit` can't be taken off the farm, or null: your own car, a girl's car, a barn find, one on the mover's trailer, or one you or a girl are on or towing. */
export function whyRemoveNot(game: RemoveGame, unit: RemoveGame['units'][number], { evenSeeded = false } = {}): string | null {
  if (game.farm.seeded && !evenSeeded) return SEEDED_REMOVE;
  if (unit.delivering || unit.collecting) return 'It is on the mover\'s trailer';
  const owner = unit.spec?.car ? unit.spec.owner : null;
  if (owner === 'you') return 'That is your own car';
  if (typeof owner === 'string') return `That is ${owner[0].toUpperCase()}${owner.slice(1)}'s car`;
  if (unit.barnFind || unit === game.rustyUnit || unit === game.ploverUnit) return 'The barn finds stay: they come with the farm'; // dealt again each load, and the bench and the barn hold them
  const hold = holdOn(game, unit);
  return hold && hold in HOLD_SAYS ? HOLD_SAYS[hold] : null;
}

/**
 * Takes the vehicle `id` off the farm now (#2006): off everything that lets you or the girls use it, out of the physics and the scene, and out of the save,
 * as a collected one goes, with no trailer and no money. Anything in its back drops out behind it, as when the mover takes one. Returns what it did, or why not.
 */
export function removeVehicle(game: RemoveGame, id: string, { evenSeeded = false } = {}): Done {
  const unit = game.units.find((u) => u.id === id);
  if (!unit) return { said: `There is no "${id}" on the farm. There are ${game.units.map((u) => u.id).join(', ')}` };
  const why = whyRemoveNot(game, unit, { evenSeeded });
  if (why) return { said: why };
  const { spilled } = releaseCollected(game, unit);
  dropCollected(game, unit);
  game.market.drop(unit.id);
  game.trafficHost?.collector?.land(spilled); // the collection lands what fell out of its back, as when she takes one
  game.saveFarm?.();
  game.refreshMarketViews?.();
  return { said: `The ${unit.label ?? unit.id} (${unit.id}) has gone from the farm`, unit };
}

/** The running game, which has all a spawn and a removal read: the console's host and the panel hand it over as itself. */
const isFarmGame = (g: object): g is SpawnGame & RemoveGame =>
  hasAll(g, ['seed', 'farm', 'specsById', 'marketParams', 'market', 'units', 'player', 'world', 'companions', 'bigs', 'girlUnits', 'stockedIds', 'interaction', 'podRack', 'trafficHost']);
export function farmGame(g: object): SpawnGame & RemoveGame {
  if (!isFarmGame(g)) throw new TypeError('the console\'s spawn and remove need the running game');
  return g;
}
