// The garage from afar (#1518): what tells you it is one when it is still a few fingers wide, as flat shapes for its far version (farVersion.ts): the doors
// dark in the front, the name over them and on its end, the canopy on its posts, the pumps, the price board, the concrete and the walls round it. Its walls and
// roof are the village's far version's own box (`farVillage`). Pure: no Three.js, no DOM. The full one is villageBuildings.ts's and garageCornerProps.ts's.

import { frameWorld, type Framed } from './buildingFrame.ts';
import { forecourtParts, CANOPY } from './villagePlaces.ts';
import { FOOTWAY } from './laneFootway.ts';
import { CORNER_WALL } from './garageCorner.ts';
import type { FarShapes, FarPanel, FarBlock, FarWall } from './farVersion.ts';
import type { VillageShape } from './village.ts';

const NAVY = '#1b2a44';
const PALE = '#dcdcd4';
const CONCRETE = '#98948a';
const PROUD = 0.2; // m a panel stands off its wall, more than the full one's: from 400 m off a depth is only good to about 10 cm

/** The garage's far shapes, all but its box and roof: null on a village with no garage on a corner. */
export function garageFarShapes(S: Pick<VillageShape, 'v' | 'garage' | 'forecourt' | 'corner'>, heightAt: (x: number, z: number) => number): FarShapes | null {
  const b = S.garage;
  if (!b || !S.corner) return null;
  const floor = heightAt(b.x, b.z);
  /** A rectangle on one of the garage's walls, its middle at (lx, lz) in the building's frame, `out` the way it faces from the front. */
  const onWall = (lx: number, lz: number, w: number, from: number, to: number, out: 0 | 1 | -1, color: string): FarPanel => {
    const frame: Framed = { ...frameWorld(b, lx, lz), yaw: b.yaw + (out * Math.PI) / 2 };
    const [p, q] = [frameWorld(frame, -w / 2, PROUD), frameWorld(frame, w / 2, PROUD)];
    return { a: p, b: q, y0: floor + from, y1: floor + to, color };
  };
  const panels = [
    ...[-4.4, 3.0].flatMap((x) => [onWall(x, b.halfZ, 4.1, 0, 3.2, 0, '#1f2326'), onWall(x, b.halfZ + 0.05, 3.6, 0.1, 2.55, 0, '#74787a')]), // each roller door in its dark frame
    onWall(6.5, b.halfZ, 1.1, 0.1, 2.2, 0, '#35506a'),
    onWall(-0.5, b.halfZ, 8.1, 3.32, 4.16, 0, NAVY), // the name over them
    onWall(-b.halfX, 0, 6.5, 3.23, 3.97, -1, NAVY), // and on the end the lane sees first
  ];
  const { row, posts, pumps, board } = forecourtParts(b, S);
  const isle = heightAt(row.x, row.z);
  const on = (p: { x: number, z: number }, hx: number, hz: number, from: number, to: number, color: string, yaw = row.yaw, foot = isle): FarBlock => ({ x: p.x, z: p.z, hx, hz, yaw, y0: foot + from, y1: foot + to, color });
  const stand = heightAt(board.x, board.z);
  const blocks = [
    on(row, row.half + CANOPY.over, CANOPY.deep / 2, CANOPY.y - 0.31, CANOPY.y + 0.41, NAVY),
    ...posts.map((p) => on(p, 0.2, 0.2, 0, CANOPY.y - 0.31, '#d8d6d0')),
    ...pumps.map((p) => on(p, 0.3, 0.2, 0.2, 2, PALE)),
    on(board, 0.06, 0.06, 0, 2, '#1f2326', board.yaw, stand),
    on(board, 0.55, 0.08, 1.95, 4.05, '#3a4658', board.yaw, stand),
  ];
  const f = S.forecourt; // (up to the gullies at the garage's front)
  const ground = { minX: f.minX, maxX: b.outer.minX - 0.6, minZ: f.minZ, maxZ: f.maxZ, y: isle + PROUD, color: CONCRETE };
  // The wall's lengths, not the piers they end on, each as high as its middle.
  const walls = S.corner.walls.filter((w) => w.thick !== CORNER_WALL.pier).map(({ sides: [{ from, to }], high, thick, foot }): FarWall => {
    const [x, z] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const [fx, fz] = foot(x, z);
    const top = heightAt(fx, fz) + FOOTWAY.lift + high;
    const y = Math.min(isle, top - high);
    return { x, z, hx: Math.max(thick, Math.abs(to[0] - from[0])) / 2, hz: Math.max(thick, Math.abs(to[1] - from[1])) / 2, y, height: top - y, color: '#8c877a' };
  });
  return { panels, blocks, floors: [ground], walls };
}
