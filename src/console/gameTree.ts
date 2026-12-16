// The game as the console sees it: a tree of values (vehicle.farm300.temperature, girl.amy.favour, weather.rain, tune.<group>.<key>...)
// built over the live game. Every value reads and writes through the same fields and methods the debug panel uses.
// Each area's branches are built in a file of its own in tree/ (#1886), so a pull request adding a value changes only its area's file;
// this puts them together in the order the console lists them, and builds the tune folder from the registered tuning groups.

import { group, slug, type GroupNode, type Tree } from './shell.ts';
import { getTuningGroups, type TuningEntry, type TuningRange } from '../core/tuning.ts';
import { num, flag, choice, ro } from './tree/values.ts';
import { vehiclesBranches, type VehiclesTreeGame } from './tree/vehicles.ts';
import { girlsBranches, type GirlsTreeGame } from './tree/girls.ts';
import { youBranches, type YouTreeGame } from './tree/you.ts';
import { weatherBranches, type WeatherTreeGame } from './tree/weather.ts';
import { farmBranches, type FarmTreeGame } from './tree/farm.ts';
import { animalsBranches, type AnimalsTreeGame } from './tree/animals.ts';
import { placesBranches, type PlacesTreeGame } from './tree/places.ts';
import { barnBranches, type BarnTreeGame } from './tree/barn.ts';
import type { Spot, TreeHost, TreeContext } from './tree/context.ts';

/** The game as the whole tree reads it: each area's own. */
export type TreeGame = VehiclesTreeGame & GirlsTreeGame & YouTreeGame & WeatherTreeGame & FarmTreeGame & AnimalsTreeGame & PlacesTreeGame & BarnTreeGame;

/** A folder of the tune tree being built: its sub-folders by name, and the groups whose values go straight in it. */
interface TuneFolder { folders: Record<string, TuneFolder>, groups: TuningEntry[] }

/**
 * The registered tuning groups as nested folders. "Red quad/Engine" becomes red-quad then engine. `only` picks groups by name and
 * `strip` is the part of the name to leave off ("Red quad/"); a group whose whole name is stripped puts its values straight in.
 */
export function tuningTree(only: (name: string) => boolean = () => true, strip = ''): GroupNode {
  const root: TuneFolder = { folders: {}, groups: [] };
  for (const g of getTuningGroups()) {
    if (!only(g.name)) continue;
    const rest = strip && g.name.startsWith(strip) ? g.name.slice(strip.length) : g.name;
    let at = root;
    for (const part of rest.split('/').filter(Boolean).map(slug)) at = at.folders[part] ??= { folders: {}, groups: [] };
    at.groups = [...at.groups, g];
  }
  return foldersOf(root);
}

function foldersOf(map: TuneFolder): GroupNode {
  return group(() => {
    const out: Tree = {};
    for (const [name, sub] of Object.entries(map.folders)) out[name] = foldersOf(sub);
    for (const g of map.groups) Object.assign(out, valuesOf(g));
    return out;
  });
}

const isChoices = (range: TuningRange): range is readonly string[] => typeof range[0] === 'string';

/** The values of one registered group: every ranged number or choice, and every boolean. Its params are read and written by name. */
function valuesOf({ params, ranges, onChange }: Pick<TuningEntry, 'params' | 'ranges' | 'onChange'>): Tree {
  const out: Tree = {};
  const changed = (): void => onChange?.();
  const get = (key: string): unknown => Reflect.get(params, key);
  const set = (key: string, v: unknown): void => {
    Reflect.set(params, key, v);
    changed();
  };
  for (const [key, range] of Object.entries(ranges)) {
    if (isChoices(range)) out[key] = choice(range, () => get(key), (v) => set(key, v));
    else if (typeof get(key) === 'number') out[key] = num(() => Number(get(key)), (v) => set(key, v), range[0], range[1]);
  }
  for (const [key, v] of Object.entries(params)) if (typeof v === 'boolean') out[key] = flag(() => get(key), (b) => set(key, b));
  return out;
}

export function buildGameTree(g: TreeGame, host: TreeHost): GroupNode {
  const at = (thing: string): Spot => {
    const p = host.locate(thing);
    if (!p) throw new TypeError(`cannot tell where ${thing} is`);
    return p;
  };
  const where = (thing: string): Tree => ({
    x: num(() => at(thing).x, (v) => host.put(thing, { x: v, z: at(thing).z }), -500, 500, 'm', 'east'),
    z: num(() => at(thing).z, (v) => host.put(thing, { x: at(thing).x, z: v }), -500, 500, 'm', 'south'),
    y: ro(() => at(thing).y, 'm', 'height'),
    heading: num(() => at(thing).heading, (v) => host.put(thing, { ...at(thing), heading: v }), -360, 360, '°', '0 faces +z, 90 faces +x'),
  });
  const ctx: TreeContext<TreeGame> = { g, host, where, tuningTree, valuesOf };
  const { vehicles } = vehiclesBranches(ctx);
  const { girls, gAll } = girlsBranches(ctx);
  const { player, waving, kit, lens, audio } = youBranches(ctx);
  const { weather } = weatherBranches(ctx);
  const { farm } = farmBranches(ctx);
  const { wildlife, cat, dog } = animalsBranches(ctx);
  const { fence, lane, road, neighbour, river, pit, mot, village } = placesBranches(ctx);
  const { generator, lying, boosterPack, spares, photos, towRope } = barnBranches(ctx);

  return group(() => ({
    vehicle: vehicles,
    girl: girls,
    girls: gAll,
    player,
    weather,
    farm,
    wildlife,
    cat,
    dog,
    fence,
    lane,
    road,
    neighbour,
    river,
    pit,
    village,
    mot,
    generator,
    lying,
    boosterPack,
    spares,
    photos,
    waving,
    towRope,
    lens,
    kit,
    audio,
    tune: tuningTree(),
  }));
}
