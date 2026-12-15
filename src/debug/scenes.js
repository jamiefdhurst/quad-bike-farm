// Scenes: a feature set up in one go so it can be looked at in play in half a minute. A scene is console `lines` (weather, time, where you
// are) and then, where it has to place or dress a girl or move a flock, a `setup` from sceneSetups.js that uses the game's own methods.
// The console's `scene` command and the Girls tab's Scenes folder run the same list. A new item that can only be judged by eye adds its
// scene to the file for its area in scenes/ (vehicles, workshop, world or girls), which this gathers (#1886).

import { SETUPS } from './sceneSetups.js';
import { VEHICLE_SCENES } from './scenes/vehicles.js';
import { WORKSHOP_SCENES } from './scenes/workshop.js';
import { WORLD_SCENES } from './scenes/world.js';
import { GIRL_SCENES } from './scenes/girls.js';

/**
 * @typedef {object} Scene
 * @property {string} id       what the console calls it
 * @property {string} label    the panel's button text (no ": " in it: buttonText.js cuts there)
 * @property {string[]} lines  console lines, run first, in order
 * @property {string} [setup]  a function in SETUPS, run after the lines
 */

/** @type {Scene[]} The areas' scenes, the girls' last so "end" comes at the bottom. */
export const SCENES = [...VEHICLE_SCENES, ...WORKSHOP_SCENES, ...WORLD_SCENES, ...GIRL_SCENES];

/** Runs a scene's lines, then its setup, stopping at the first failure. Returns what to print. `game` is the game (the setups need it). */
export function runScene(scene, shell, game, setups = SETUPS) {
  const keep = shell.history.length;
  const out = [];
  const say = (line) => {
    const r = shell.run(line);
    const bad = r.find((l) => l.kind === 'error');
    if (bad) throw new Error(`${scene.id} stopped at "${line}": ${bad.text}`);
    out.push(...r.map((l) => l.text));
  };
  try {
    setups.prepare?.(game);
    for (const line of scene.lines) say(line);
    if (scene.setup) out.push(...setups[scene.setup](game, say));
  } catch (e) {
    out.push(e.message);
    out.failed = true; // the smoke test tells a scene that broke from one that printed something (tools/smokeActions.mjs)
  }
  shell.history.length = keep; // the scene's own lines are not what was typed
  return out;
}
