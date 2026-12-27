// Scenes: a feature set up in one go so it can be looked at in play in half a minute. A scene is console `lines` (weather, time, where you
// are) and then, where it has to place or dress a girl or move a flock, a `setup` from sceneSetups.ts that uses the game's own methods.
// The console's `scene` command and the Girls tab's Scenes folder run the same list. A new item that can only be judged by eye adds its
// scene to the file for its area in scenes/ (vehicles, workshop, world or girls), which this gathers (#1886).

import { NotNow } from './parkClear.ts';
import { SETUPS, type SceneGame } from './sceneSetups.ts';
import { VEHICLE_SCENES } from './scenes/vehicles.ts';
import { WORKSHOP_SCENES } from './scenes/workshop.ts';
import { WORLD_SCENES } from './scenes/world.ts';
import { GIRL_SCENES } from './scenes/girls.ts';
import type { PrintedLine } from '../console/shell.ts';

/** A scene, as the console and the panel run it. */
export interface Scene {
  id: string; // what the console calls it
  label: string; // the panel's button text (no ": " in it: buttonText.ts cuts there)
  lines: string[]; // console lines, run first, in order
  setup?: string; // a function in SETUPS, run after the lines
}

/** The scenes' setups: each takes the game and `say` and returns the lines to show; `prepare` runs before any scene. */
export interface SceneSetups<G> {
  prepare?: (game: G) => void;
  [name: string]: ((game: G, say: (line: string) => void) => string[]) | ((game: G) => void) | undefined;
}

/** The console's shell, as a scene runs its lines through it. */
export interface SceneShell { history: unknown[], run(line: string): PrintedLine[] }

/** What a scene prints, marked when it broke. */
export type SceneOut = string[] & { failed?: boolean };

/** The areas' scenes, the girls' last so "end" comes at the bottom. */
export const SCENES: Scene[] = [...VEHICLE_SCENES, ...WORKSHOP_SCENES, ...WORLD_SCENES, ...GIRL_SCENES];

/** Runs a scene's lines, then its setup, stopping at the first failure. Returns what to print. `game` is the game (the setups need it). */
export function runScene<G extends SceneGame>(scene: Scene, shell: SceneShell, game: G, setups: SceneSetups<G> = SETUPS): SceneOut {
  const keep = shell.history.length;
  const out: SceneOut = [];
  const say = (line: string): void => {
    const r = shell.run(line);
    const bad = r.find((l) => l.kind === 'error');
    if (bad) throw new Error(`${scene.id} stopped at "${line}": ${bad.text}`);
    out.push(...r.map((l) => l.text));
  };
  try {
    setups.prepare?.(game);
    for (const line of scene.lines) say(line);
    const setup = scene.setup ? setups[scene.setup] : undefined;
    if (scene.setup) {
      if (!setup) throw new TypeError(`${scene.id}'s setup "${scene.setup}" is not one`); // as calling undefined did
      const lines = setup(game, say);
      if (!lines) throw new TypeError(`${scene.id}'s setup "${scene.setup}" gave no lines`); // as spreading nothing did
      out.push(...lines);
    }
  } catch (e) {
    out.push(e instanceof Error ? e.message : String(e));
    if (!(e instanceof NotNow)) out.failed = true; // the smoke test tells a scene that broke from one that printed something (tools/smokeActions.mjs)
  }
  shell.history.length = keep; // the scene's own lines are not what was typed
  return out;
}
