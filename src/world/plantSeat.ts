// Stands a plant on a slope (#1680). A clump has a level foot, so set at the height under its middle its uphill side was in the ground and its downhill side hung in
// the air. Its foot is sloped with the ground under it instead, each stem moved straight up or down to where it comes out of the ground, and the stems stay upright
// as they grow: tipped over whole with a river's cut bank, a reed taller than you lay out across the water.

import * as THREE from 'three';
import { matrixAt } from './tiledInstances.ts';

type Height = (x: number, z: number) => number;

/** The corners of a footprint `reach` m to each side of (x, z), and how high the ground is at each. */
export const footCorners = (ground: Height, x: number, z: number, reach: number): Array<{ dx: number; dz: number; y: number }> =>
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([i = 0, k = 0]) => ({ dx: i * reach, dz: k * reach, y: ground(x + i * reach, z + k * reach) }));

/**
 * Where a clump `s` times its size and `tall` times its height stands at (x, z), turned by `yaw`, its foot `reach` m to each side at its own size: sloped as the
 * ground falls across its footprint's corners and set from the lowest of them, lifted by what the ground bends there, so no corner of it is under the ground.
 * `sink` m puts it that much into the ground (a cowpat's rim).
 */
export function seatOnSlope(ground: Height, { x, z, yaw, s, tall = s, reach, sink = 0 }: { x: number; z: number; yaw: number; s: number; tall?: number; reach: number; sink?: number }): THREE.Matrix4 {
  const r = reach * s;
  const corners = footCorners(ground, x, z, r);
  const slope = (way: 'dx' | 'dz'): number => corners.reduce((sum, c) => sum + c.y * Math.sign(c[way]), 0) / (4 * r);
  const [ex, ez] = [slope('dx'), slope('dz')];
  const y = Math.max(...corners.map((c) => c.y - ex * c.dx - ez * c.dz));
  const sheared = new THREE.Matrix4().set(1, 0, 0, 0, ex, 1, ez, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  return sheared.multiply(matrixAt(0, 0, 0, yaw, s, tall, s)).setPosition(x, y - sink, z);
}
