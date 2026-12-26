// The cheap far version of a set piece (the village, the neighbour's farm): its buildings as plain boxes with gabled roofs in flat colours, all
// merged into one mesh with no shadows, windows, fixtures or vehicles (the garage's has its doors, canopy and boards too, garageFar.ts). FarDetail (farDetail.ts) swaps it for the full piece by distance.
// This is the pattern for simplifying other things far away: build the far group with `buildFarVersion`, name it, and hang it on the full group's
// `userData.farVersion`. See docs/decisions/performance.md, "A far version of the village and the neighbour's farm (#400)".

import * as THREE from 'three';
import { farGlowMaterial } from './kits/palette.ts';

const EAVE = 0.3; // m the roof overhangs the wall at the eaves and the gable
const SINK = 0.3; // m the walls go into the ground, so no gap shows where it isn't quite level

/** A building of a far version: where its floor is, its size, its ridge running along x or, `turned`, along z, and its wall's and roof's colours. */
export interface FarHouse { x: number; z: number; y: number; halfX: number; halfZ: number; turned?: boolean; wallHeight: number; ridge: number; wall: THREE.ColorRepresentation | undefined; roof: THREE.ColorRepresentation }
/** A plain block of a far version (a wall, a row of trees): its middle, half sizes, foot and height, and colour. */
export interface FarWall { x: number; z: number; hx: number; hz: number; y: number; height: number; color: THREE.ColorRepresentation }
/** A box standing on nothing (a canopy, a post, a board): its middle, half sizes along and across it, its turn, its foot's and top's heights, and colour. */
export interface FarBlock { x: number; z: number; hx: number; hz: number; yaw: number; y0: number; y1: number; color: THREE.ColorRepresentation }
/** A flat upright rectangle (a door, a sign), from `a` to `b` on the ground and `y0` to `y1` up, its `b` end `rise` higher (a roof's edge). */
export interface FarPanel { a: { x: number, z: number }; b: { x: number, z: number }; y0: number; y1: number; rise?: number; color: THREE.ColorRepresentation }
/** A sheet on the ground (a yard's concrete, a ramp), as high as `y` at each corner. */
export interface FarFloor { minX: number; maxX: number; minZ: number; maxZ: number; y(x: number, z: number): number; color: THREE.ColorRepresentation }
/** What a far version is made of. `strips` is hedges already made into triangles (`farHedgeTriangles`), which go last. */
export interface FarShapes { buildings?: FarHouse[]; walls?: FarWall[]; blocks?: FarBlock[]; panels?: FarPanel[]; floors?: FarFloor[]; strips?: { positions: Float32Array, colors: Float32Array } }

const rgb = (hex: THREE.ColorRepresentation | undefined) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

/**
 * Triangles for the shapes the far version is made of, as flat arrays: `positions` (x, y, z a vertex) and `colors` (r, g, b a vertex).
 * A building is `{ x, z, y, halfX, halfZ, wallHeight, ridge, wall, roof }` (y the floor's level, the ridge running along x, or z if `turned`, colours any
 * THREE.Color input); a wall is `{ x, z, hx, hz, y, height, color }`. They are made in the order the kinds are named here.
 */
export function farTriangles({ buildings = [], walls = [], blocks = [], panels = [], floors = [], strips }: FarShapes): { positions: number[], colors: number[] } {
  const positions: number[] = [];
  const colors: number[] = [];
  const tri = (a: number[], b: number[], c: number[], col: number[]) => {
    positions.push(...a, ...b, ...c);
    colors.push(...col, ...col, ...col);
  };
  const quad = (a: number[], b: number[], c: number[], d: number[], col: number[]) => {
    tri(a, b, c, col);
    tri(a, c, d, col);
  };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: number[]) => {
    quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], col);
    quad([x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1], col);
    quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], col);
    quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], col);
    quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], col);
  };
  for (const b of buildings) {
    const wall = rgb(b.wall);
    const roof = rgb(b.roof);
    const x0 = b.x - b.halfX;
    const x1 = b.x + b.halfX;
    const z0 = b.z - b.halfZ;
    const z1 = b.z + b.halfZ;
    const eave = b.y + b.wallHeight;
    const top = b.y + b.ridge;
    box(x0, x1, b.y - SINK, eave, z0, z1, wall);
    // `u` along the ridge and `v` across it, a quarter turn round on one that faces the lane.
    const [long, across] = b.turned ? [b.halfZ, b.halfX] : [b.halfX, b.halfZ];
    const at = (u: number, y: number, v: number) => (b.turned ? [b.x + v, y, b.z - u] : [b.x + u, y, b.z + v]);
    // The gable ends, in wall colour, up to the ridge.
    tri(at(-long, eave, -across), at(-long, eave, across), at(-long, top, 0), wall);
    tri(at(long, eave, across), at(long, eave, -across), at(long, top, 0), wall);
    // The two slopes, overhanging a little and dropping a little below the eaves at the edge.
    const drop = (EAVE * (top - eave)) / across;
    for (const side of [-1, 1]) {
      const v = side * (across + EAVE);
      quad(at(-long - EAVE, eave - drop, v), at(long + EAVE, eave - drop, v), at(long + EAVE, top, 0), at(-long - EAVE, top, 0), roof);
    }
  }
  for (const w of walls) box(w.x - w.hx, w.x + w.hx, w.y - SINK, w.y + w.height, w.z - w.hz, w.z + w.hz, rgb(w.color));
  for (const { x, z, hx, hz, yaw, y0, y1, color } of blocks) {
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    const at = (lx: number, y: number, lz: number) => [x + lx * hx * cos + lz * hz * sin, y, z - lx * hx * sin + lz * hz * cos];
    const col = rgb(color);
    const round = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    round.forEach(([ax, az], i) => {
      const [bx, bz] = round[(i + 1) % 4];
      quad(at(ax, y0, az), at(bx, y0, bz), at(bx, y1, bz), at(ax, y1, az), col);
    });
    quad(at(-1, y1, 1), at(1, y1, 1), at(1, y1, -1), at(-1, y1, -1), col);
  }
  for (const { a, b, y0, y1, rise = 0, color } of panels) quad([a.x, y0, a.z], [b.x, y0 + rise, b.z], [b.x, y1 + rise, b.z], [a.x, y1, a.z], rgb(color));
  for (const { minX, maxX, minZ, maxZ, y, color } of floors) {
    const at = (x: number, z: number) => [x, y(x, z), z];
    quad(at(minX, maxZ), at(maxX, maxZ), at(maxX, minZ), at(minX, minZ), rgb(color));
  }
  if (strips) {
    for (const v of strips.positions) positions.push(v);
    for (const v of strips.colors) colors.push(v);
  }
  return { positions, colors };
}

/** A named group holding the far version: one mesh, flat vertex colours, lit like the rest, casting no shadow. */
export function buildFarVersion(name: string, shapes: FarShapes): THREE.Group {
  const { positions, colors } = farTriangles(shapes);
  const group = new THREE.Group();
  group.name = name;
  if (!positions.length) return group;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.name = `${name}Mesh`;
  group.add(mesh);
  return group;
}

/** What is lit in a far version after dark, as one mesh of its own colours: `setLit(k)` with k 0 to 1. It is a call, so it is shown only once it is lit (`FarShare`). */
export function buildFarGlow(name: string, shapes: FarShapes): { mesh: THREE.Mesh, setLit(k: number): void } {
  const { positions, colors } = farTriangles(shapes);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const glow = farGlowMaterial();
  const mesh = new THREE.Mesh(geo, glow);
  mesh.name = name;
  mesh.visible = false;
  return { mesh, setLit: (k) => { glow.color.setScalar(k); } };
}

/**
 * Whether the full version is the one to draw at `distance` (m from the piece's nearest edge): within `full`, and having been the full one
 * already it holds `margin` m further out, so a walker on the line doesn't flicker between the two. A `full` of 0 always draws the full one.
 */
export function drawFull(distance: number, full: number, wasFull: boolean, margin: number): boolean {
  if (!(full > 0)) return true;
  return distance < (wasFull ? full + margin : full);
}
