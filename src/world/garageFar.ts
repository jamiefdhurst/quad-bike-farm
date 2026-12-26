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
const PAVING = '#b4b0a6';
const EAVE = 0.3; // m a far roof oversails its walls (farVersion.ts)
const PROUD = 0.2; // m a panel stands off its wall, more than the full one's: from 400 m off a depth is only good to about 10 cm

/** The garage's far shapes, all but its box and roof: `lit` what glows of it after dark, a little proud of the rest; null on a village with no garage on a corner. */
export function garageFarShapes(S: Pick<VillageShape, 'v' | 'garage' | 'forecourt' | 'corner'>, heightAt: (x: number, z: number) => number): { shapes: FarShapes, lit: FarShapes } | null {
  const b = S.garage;
  if (!b || !S.corner) return null;
  const floor = heightAt(b.x, b.z);
  /** A rectangle on one of the garage's walls, its middle at (lx, lz) in the building's frame, `out` the way it faces from the front. */
  const onWall = (lx: number, lz: number, w: number, from: number, to: number, out: 0 | 1 | -1, color: string): FarPanel => {
    const frame: Framed = { ...frameWorld(b, lx, lz), yaw: b.yaw + (out * Math.PI) / 2 };
    const [p, q] = [frameWorld(frame, -w / 2, PROUD), frameWorld(frame, w / 2, PROUD)];
    return { a: p, b: q, y0: floor + from, y1: floor + to, color };
  };
  const panels: FarPanel[] = [
    ...[-4.4, 3.0].flatMap((x) => [onWall(x, b.halfZ, 4.1, 0, 3.2, 0, '#1f2326'), onWall(x, b.halfZ + 0.12, 3.6, 0.1, 2.55, 0, '#8f989d')]), // each roller door in its dark frame
    onWall(6.5, b.halfZ, 1.1, 0.1, 2.2, 0, '#35506a'),
    onWall(-0.5, b.halfZ, 8.1, 3.32, 4.16, 0, NAVY), // the name over them
    onWall(-b.halfX, 0, 6.5, 3.23, 3.97, -1, NAVY), // and on the end the lane sees first
    onWall(-b.halfX - 0.12, 0, 2.7, 3.48, 3.76, -1, '#7d838c'), // (its letters, a pale line from here)
    onWall(-b.halfX - 0.12, 1.7, 1.05, 1.3, 2.6, -1, '#8f9896'), // the window under it
  ];
  // The pale board under each slope's edge, on that end: a panel that climbs to the ridge.
  const climb = (b.ridge - b.wallHeight) / b.halfZ;
  for (const s of [-1, 1]) {
    const foot = floor + b.wallHeight - climb * EAVE;
    const lx = -b.halfX - EAVE - 0.02;
    panels.push({ a: frameWorld(b, lx, s * (b.halfZ + EAVE)), b: frameWorld(b, lx, 0), y0: foot - 0.25, y1: foot, rise: climb * (b.halfZ + EAVE), color: '#c2c9ca' });
  }
  const { row, posts, pumps, board } = forecourtParts(b, S);
  const isle = heightAt(row.x, row.z);
  const on = (p: { x: number, z: number }, hx: number, hz: number, from: number, to: number, color: string, yaw = row.yaw, foot = isle): FarBlock => ({ x: p.x, z: p.z, hx, hz, yaw, y0: foot + from, y1: foot + to, color });
  const stand = heightAt(board.x, board.z);
  const blocks = [
    on(row, row.half + CANOPY.over, CANOPY.deep / 2, CANOPY.y - 0.31, CANOPY.y + 0.41, '#26344c'),
    ...posts.flatMap((p) => [on(p, 0.2, 0.2, 0, 1.9, NAVY), on(p, 0.17, 0.17, 1.9, CANOPY.y - 0.31, '#d8d6d0')]),
    ...pumps.map((p) => on(p, 0.3, 0.2, 0.2, 2, PALE)),
    on(frameWorld(b, 1.2 - b.halfX, 0), 0.14, 0.14, b.ridge - 0.3, b.ridge + 1.1, '#2b3033', b.yaw, floor), // the flue
    on(board, 0.06, 0.06, 0, 2, '#1f2326', board.yaw, stand),
    on(board, 0.55, 0.08, 1.95, 4.05, '#303c44', board.yaw, stand),
  ];
  // The concrete up to the gullies at the garage's front, its way in up to the lane, and the footway beside the lane from the bridge to the corner.
  const f = S.forecourt;
  const { apronIn: way, apronOut: out, footway, flat } = S.corner;
  const y = (x: number, z: number): number => heightAt(x, z) + PROUD;
  const [walk] = footway[1];
  /** What runs down the lane, in `n` lengths, as the land there isn't one slope. */
  const strip = (minX: number, maxX: number, from: number, to: number, n: number, color: string) => Array.from({ length: n }, (_, i) => ({ minX, maxX, minZ: from + ((to - from) * i) / n, maxZ: from + ((to - from) * (i + 1)) / n, y, color }));
  const floors = [
    { minX: f.minX, maxX: b.outer.minX - 0.6, minZ: f.minZ, maxZ: f.maxZ, y, color: CONCRETE },
    ...strip(walk.back[0], way.maxX, way.minZ, way.maxZ, 2, CONCRETE),
    ...strip(out.minX, out.maxX, out.minZ, out.maxZ, 1, CONCRETE),
    ...strip(walk.kerb[0], walk.back[0], S.v.garage.footway.minZ, flat.maxZ, 3, PAVING),
  ];
  // The wall's lengths, not the piers they end on, each as high as its middle.
  const walls = S.corner.walls.filter((w) => w.thick !== CORNER_WALL.pier).map(({ sides: [{ from, to }], high, thick, foot }): FarWall => {
    const [x, z] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const [fx, fz] = foot(x, z);
    const top = heightAt(fx, fz) + FOOTWAY.lift + high;
    const y = Math.min(isle, top - high);
    return { x, z, hx: Math.max(thick, Math.abs(to[0] - from[0])) / 2, hz: Math.max(thick, Math.abs(to[1] - from[1])) / 2, y, height: top - y, color: '#8c877a' };
  });
  /** One of the price board's two faces, lit: brought straight up or down the lane (`out`) clear of the board, so from there it stays inside its outline. */
  const face = (out: 1 | -1): FarPanel => {
    const [p, q] = [-0.45, 0.45].map((x) => frameWorld(board, x, 0));
    return { a: { x: p.x, z: p.z + out * 0.35 }, b: { x: q.x, z: q.z + out * 0.35 }, y0: stand + 2.05, y1: stand + 3.95, color: '#3e4d3c' };
  };
  const lit = {
    panels: [
      onWall(-b.halfX - 0.35, 1.7, 0.9, 1.4, 2.5, -1, '#e0bf80'), // the window in its end
      onWall(-b.halfX - 0.35, 0, 2.7, 3.48, 3.76, -1, '#85888e'), // the name over it
      face(1), face(-1),
    ],
    blocks: [on(row, row.half + CANOPY.over - 0.8, 1.8, CANOPY.y - 0.37, CANOPY.y - 0.3, '#f4ecd2')], // the lights under the canopy
  };
  return { shapes: { panels, blocks, floors, walls }, lit };
}
