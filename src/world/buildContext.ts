// What the props hand every world builder (props.ts `buildProps`): the scene, the farm's layout and ground, a random stream of the builder's own,
// and the hooks for colliders, the draw distance and the scatter. A builder reads it as a Pick of what it uses, so a test hands only those.

import type * as THREE from 'three';
import type * as R from '@dimforge/rapier3d';
import type { LAYOUT } from './layout.ts';
import type { TerrainHeight } from './terrainHeight.ts';
import type { Fields } from './fields.ts';
import type { Track } from './track.ts';
import type { RoadNetwork } from './roads.ts';
import type { Scatter } from './scatter.ts';
import type { DrawDistance } from './tiledInstances.ts';

/** The farm's layout as `layout.ts` builds it. */
export type FarmLayout = typeof LAYOUT;

/** A fixed box collider at (x, y, z) with half sizes (hx, hy, hz), turned `rotY` about the vertical. */
export type FixedBox = (x: number, y: number, z: number, hx: number, hy: number, hz: number, rotY?: number) => R.Collider | void;

/** A trunk the green's winch can hook (items/winchAnchor.ts). */
export interface WinchAnchor { x: number; y: number; z: number; r: number }

/** Something built behind the start screen rather than in the props' first pass (#1107). */
export interface LaterBuild { name: string; build: () => void }

/** The GLTF models the props are given, by name; a builder reads `.scene`. */
import type { LoadedModels } from './assets.ts';
export type { LoadedModels };

export interface BuildContext {
  scene: THREE.Object3D;
  layout: FarmLayout;
  heights: TerrainHeight;
  fields: Fields;
  track: Track;
  roads: RoadNetwork;
  random: () => number;
  streamFor: (name: string) => () => number;
  later: LaterBuild[];
  fixedBox: FixedBox;
  physics: R.World;
  RAPIER: typeof R;
  drawDistance: DrawDistance;
  scatter: Scatter;
  anchors: WinchAnchor[];
  models: LoadedModels;
  autumn: boolean;
  /** A winter's day: the wood's trees from the nature kit dull their leaves as the oaks do (#848). */
  winter?: boolean;
}
