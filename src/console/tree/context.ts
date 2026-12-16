// What every area's branches of the console tree are built from. Its own file, so the branches import their context without
// importing gameTree.ts, which imports them (a cycle the code-health check counts, type imports included).

import type { GroupNode, Tree } from '../shell.ts';
import type { TuningEntry } from '../../core/tuning.ts';

/** Where something is, as gameHost reads it: metres, and its heading in degrees. */
export interface Spot { x: number, y: number, z: number, heading: number }

/** gameHost's position helpers, which the tree's x, z, y and heading values read and write through. */
export interface TreeHost {
  locate(thing: string): Spot | null;
  put(thing: string, spot: { x: number, z: number, heading?: number }): string;
}

/** What every area's branches are built from: the game as that area reads it, gameHost's position helpers and the tree's makers. */
export interface TreeContext<G> {
  g: G;
  host: TreeHost;
  /** The x, z, y and heading values of something that can be put somewhere. */
  where(thing: string): Tree;
  /** The registered tuning groups as nested folders (gameTree.ts). */
  tuningTree(only?: (name: string) => boolean, strip?: string): GroupNode;
  /** A tuning group's values, each with its range (gameTree.ts). */
  valuesOf(entry: Pick<TuningEntry, 'params' | 'ranges' | 'onChange'>): Tree;
}
