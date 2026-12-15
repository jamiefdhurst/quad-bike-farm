// The game as the console sees it: a tree of values (vehicle.farm300.temperature, girl.amy.favour, weather.rain, tune.<group>.<key>...)
// built over the live game. Every value reads and writes through the same fields and methods the debug panel uses.
// Each area's branches are built in a file of its own in tree/ (#1886), so a pull request adding a value changes only its area's file;
// this puts them together in the order the console lists them, and builds the tune folder from the registered tuning groups.

import { group, slug } from './shell.js';
import { getTuningGroups } from '../core/tuning.js';
import { num, flag, choice, ro } from './tree/values.js';
import { vehiclesBranches } from './tree/vehicles.js';
import { girlsBranches } from './tree/girls.js';
import { youBranches } from './tree/you.js';
import { weatherBranches } from './tree/weather.js';
import { farmBranches } from './tree/farm.js';
import { animalsBranches } from './tree/animals.js';
import { placesBranches } from './tree/places.js';
import { barnBranches } from './tree/barn.js';

/**
 * @typedef {object} TreeContext  What every area's branches are built from.
 * @property {import('../game.js').Game} g
 * @property {object} host  gameHost's position helpers
 * @property {(thing: string) => object} where  the x, z, y and heading values of something that can be put somewhere
 * @property {typeof tuningTree} tuningTree
 * @property {typeof valuesOf} valuesOf
 */

/**
 * The registered tuning groups as nested folders. "Red quad/Engine" becomes red-quad then engine. `only` picks groups by name and
 * `strip` is the part of the name to leave off ("Red quad/"); a group whose whole name is stripped puts its values straight in.
 */
export function tuningTree(only = () => true, strip = '') {
  const root = {};
  for (const g of getTuningGroups()) {
    if (!only(g.name)) continue;
    const rest = strip && g.name.startsWith(strip) ? g.name.slice(strip.length) : g.name;
    let at = root;
    for (const part of rest.split('/').filter(Boolean).map(slug)) at = at[part] ??= {};
    at.$groups = [...(at.$groups ?? []), g];
  }
  return foldersOf(root);
}

function foldersOf(map) {
  return group(() => {
    const out = {};
    for (const [name, sub] of Object.entries(map)) {
      if (name === '$groups') continue;
      out[name] = foldersOf(sub);
    }
    for (const g of map.$groups ?? []) Object.assign(out, valuesOf(g));
    return out;
  });
}

/** The values of one registered group: every ranged number or choice, and every boolean. */
function valuesOf({ params, ranges, onChange }) {
  const out = {};
  const changed = () => onChange?.();
  for (const [key, range] of Object.entries(ranges)) {
    if (typeof range[0] === 'string') out[key] = choice(range, () => params[key], (v) => ((params[key] = v), changed()));
    else if (typeof params[key] === 'number') out[key] = num(() => params[key], (v) => ((params[key] = v), changed()), range[0], range[1]);
  }
  for (const [key, v] of Object.entries(params)) if (typeof v === 'boolean') out[key] = flag(() => params[key], (b) => ((params[key] = b), changed()));
  return out;
}

/** @param {import('../game.js').Game} g @param {object} host  gameHost's position helpers */
export function buildGameTree(g, host) {
  const where = (thing) => ({
    x: num(() => host.locate(thing).x, (v) => host.put(thing, { x: v, z: host.locate(thing).z }), -500, 500, 'm', 'east'),
    z: num(() => host.locate(thing).z, (v) => host.put(thing, { x: host.locate(thing).x, z: v }), -500, 500, 'm', 'south'),
    y: ro(() => host.locate(thing).y, 'm', 'height'),
    heading: num(() => host.locate(thing).heading, (v) => host.put(thing, { ...host.locate(thing), heading: v }), -360, 360, '°', '0 faces +z, 90 faces +x'),
  });
  const ctx = { g, host, where, tuningTree, valuesOf };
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
