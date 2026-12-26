// A building's own frame (#1520): its x along its front, its z out through the front door, turned by its `yaw` to any quarter turn. Whatever stands by a
// building, is painted before it or is walked up to is placed in that frame and brought into the world here, so nothing asks which way a building faces.
// Pure: no Three.js, no DOM.

import type { Bounds } from './polygons.ts';

/** A building's middle and the way it is turned: 0 faces south (+z), Math.PI north, Math.PI / 2 east (+x) and -Math.PI / 2 west. */
export interface Framed { x: number; z: number; yaw: number }

/** The cosine and sine of a quarter turn, whole numbers. */
export const quarterTurn = (yaw: number): { cos: number, sin: number } => ({ cos: Math.round(Math.cos(yaw)), sin: Math.round(Math.sin(yaw)) });

/** The world place of a local (x, z) in a building's frame. */
export function frameWorld(b: Framed, lx: number, lz: number): { x: number, z: number } {
  const { cos, sin } = quarterTurn(b.yaw);
  return { x: b.x + lx * cos + lz * sin, z: b.z - lx * sin + lz * cos };
}

/** The world rectangle of a local box: its middle at local (x, z), half sizes `hx` along the front and `hz` across it. */
export function frameRect(b: Framed, lx: number, lz: number, hx: number, hz: number): Bounds {
  const { x, z } = frameWorld(b, lx, lz);
  const [wx, wz] = quarterTurn(b.yaw).sin ? [hz, hx] : [hx, hz];
  return { minX: x - wx, maxX: x + wx, minZ: z - wz, maxZ: z + wz };
}
