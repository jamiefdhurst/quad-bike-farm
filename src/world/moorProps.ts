import { timed } from '../core/loadSteps.ts';
// The Moor drawn (#713): the drystone ridge wall with its ladder stile, the trig pillar and the cairn on the ridge, the two cattle grids on Back Lane with
// their bridle gates and signs, the gritstone outcrops and boulders, the peat banks' cut stones, the spring's stone ring, and the plants: heather in older and younger
// stands, bracken on the lower slopes and cotton grass, rushes and tussocks in the wet flushes. The ground under it is painted by moorPaint.js and shaped by moor.js.
// The set pieces are in the group named `moor` (a `SET_PIECE_NAMES` entry: its detail is only drawn near); the wall, the plants and the boulders are in the scene on
// their own, in tiles, the plants with the draw distance, the wall with a plain far strip swapped in by distance (hedgeFar.ts).

import * as THREE from 'three';
import { mergeInto } from './villageProps.ts';
import { tiledInstances, MODEL_TILE, COVER_TILE } from './tiledInstances.ts';
import { tileInstances } from './tiles.ts';
import { buildFarHedges, HedgeSwap } from './hedgeFar.ts';
import { matrixAt } from './hillProps.ts';
import { litFromAbove, cottonHeadModel, tussockModel, rushModel, plantMaterial, moorPlantMaterial, heatherModel, heatherMaterial, lingBends, HEATHER_SHAPES, MOOR_TUSSOCK, brackenModel, brackenMaterial, dressBracken, onSlope, OLD_BRACKEN_DRAWS, type HeatherMaterial, type BrackenMaterial } from './kits/nature.ts';
import { skipDraws, streamFor } from './propStreams.ts';
import { roadNetwork } from './roads.ts';
import { wallPieces } from './moor.ts';
import {
  moorGrids, stileAlong, bridleGateAt, gridRails, railBox, gridSigns, TRIG_HALF, CAIRN_SOLID, BRIDLE_SOLID, GRID_RAIL, GRID_SIGN, ROCK_SOLID, MOOR_GRID_LENGTH, MOOR_GRID_PITCH,
  type GridRail, type MoorGridPlace,
} from './moorPlaces.ts';
export { moorGrids, MOOR_GRID_LENGTH, MOOR_GRID_PITCH, type MoorGridPlace } from './moorPlaces.ts'; // where the grids are: pure, so the farm's list reads them (#1228)
import { brackenStands, moorColours } from './moorCover.ts';
import { MOOR_EDGES, type MoorPatch } from './terrain.ts';
import { paintedEast } from './moorPaint.ts';
import { stoneTexture } from './kits/stone.ts';
import { concreteTexture } from './kits/concrete.ts';
import { galvanisedTexture } from './kits/metal.ts';
import { worldBox } from './outbuildingProps.ts';
import { placeInNumbers } from './kits/inNumbers.ts';
import { buildBridleGate } from './kits/gates.ts';
import * as kit from './roadSigns.ts';
import { enableShadows } from './assets.ts';
import { GRID_BAR, cattleGridMaterials, cattleGridPieces, gridBarGeometry, gridBarPlaces, wetEarthMaterial } from './kits/ground.ts';
import { SPRING, STREAM_HEAD, bankAt, headSection, springEdge, springLevel } from './streamHead.ts';
import type { Hill } from './hill.ts';
import { fencePostPieces, fenceRailGeometry } from './kits/fencing.ts';
import { paletteMaterial } from './kits/palette.ts';
import { WATER_ORDER, fanWater, waterMaterial } from './kits/water.ts';
import type { BuildContext, FarmLayout } from './buildContext.ts';
import type { Moor } from './moor.ts';
import type { MonthDay } from './moorCover.ts';
import type { Road, RoadNetwork } from './roads.ts';
import { snowPlant } from './snowCoat.ts';

/** The Moor's layout, as the farm's has it. */
type MoorPlan = FarmLayout['moor'];

/** The plants' materials by kind. */
interface PlantMaterials {
  heather: HeatherMaterial; bracken: BrackenMaterial; tussock: THREE.MeshLambertMaterial; rush: THREE.MeshLambertMaterial; cotton: THREE.MeshLambertMaterial;
}

/** The plants, coloured for the day: their materials, and the cotton grass's heads once they are scattered and whether they show. */
interface MoorPlants { mats: PlantMaterials; cottonGroup: THREE.Object3D | null; cottonShown: boolean }

/** Where the plants must not grow. */
type Bare = (x: number, z: number) => boolean;

/** m the grids' decks are under the ground's height, so their bars' tops lie level with the tarmac's crown and their sills a few millimetres over it (#1760). */
const GRID_SUNK = 0.015;
const WALL_HEIGHT_FALLBACK = 1.35;
const WHITE = new THREE.Color(0xffffff);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A weathered grey-brown for a lit-white stone: its lightness between `l0` and `l1` (the hill's wall is 0.2 to 0.34). */
const grey = (random: () => number, l0 = 0.2, l1 = 0.36): THREE.Color => new THREE.Color().setHSL(0.09 + random() * 0.04, 0.05 + random() * 0.08, l0 + random() * (l1 - l0));

/** A flat-sided stone: a dodecahedron, its faces a little uneven. One geometry for every outcrop lump, boulder and wall stone. */
function stoneGeometry(random: () => number, detail = 0): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1, detail);
  const pos = geo.getAttribute('position');
  const seen = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    const k = seen.get(key) ?? 0.86 + random() * 0.28;
    seen.set(key, k);
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** The pieces of the wall as matrices of stones (courses and a cope) and the colliders along it. Returns the matrices and colours. */
function wallStones(c: Pick<BuildContext, 'heights' | 'fixedBox' | 'random'>, M: Pick<MoorPlan, 'wall'>): { stones: THREE.Matrix4[], colors: THREE.Color[] } {
  const { heights, fixedBox, random } = c;
  const h = M.wall.height;
  const courses = Math.round((h - 0.1) / 0.28);
  const stones: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  for (const piece of wallPieces(M.wall, 3)) {
    const tx = Math.cos(piece.yaw);
    const tz = -Math.sin(piece.yaw);
    const ends = [heights.heightAt(piece.x - tx * piece.len / 2, piece.z - tz * piece.len / 2), heights.heightAt(piece.x, piece.z), heights.heightAt(piece.x + tx * piece.len / 2, piece.z + tz * piece.len / 2)];
    const top = Math.max(...ends);
    fixedBox(piece.x, top + h / 2 - 0.2, piece.z, piece.len / 2 + 0.05, h / 2 + 0.2, M.wall.thickness / 2, piece.yaw);
    for (let d = -piece.len / 2; d < piece.len / 2; d += 0.42 + random() * 0.14) {
      const x = piece.x + tx * d;
      const z = piece.z + tz * d;
      const ground = heights.heightAt(x, z);
      for (let course = 0; course < courses; course++) {
        const off = (course % 2) * 0.2;
        const px = x + tx * off + (random() - 0.5) * 0.08;
        const pz = z + tz * off + (random() - 0.5) * 0.08;
        // Two stones across a course, each a face on one side of the wall, with the heart between.
        for (const side of [-1, 1]) {
          const along = 0.26 + random() * 0.1;
          const across = 0.14 + random() * 0.04;
          stones.push(matrixAt(px - tz * side * 0.17, ground + 0.15 + course * 0.28, pz + tx * side * 0.17, piece.yaw + (random() - 0.5) * 0.3, along, 0.14 + random() * 0.04, across));
          colors.push(grey(random));
        }
      }
      // The cope: flat stones set on edge along the top.
      stones.push(matrixAt(x, ground + h - 0.07, z, piece.yaw + (random() - 0.5) * 0.3, 0.3 + random() * 0.1, 0.14 + random() * 0.06, 0.26));
      colors.push(grey(random, 0.3, 0.44));
    }
  }
  return { stones, colors };
}

/** Far strips for the wall, a piece for each stretch of its collider, in the same tiles as the stones. */
function wallFar(c: Pick<BuildContext, 'heights'>, M: Pick<MoorPlan, 'wall'>): THREE.Group {
  const { heights } = c;
  const pieces = wallPieces(M.wall, 3).map((p, i) => {
    const tx = Math.cos(p.yaw);
    const tz = -Math.sin(p.yaw);
    const a: [number, number] = [p.x - tx * p.len / 2, p.z - tz * p.len / 2];
    const b: [number, number] = [p.x + tx * p.len / 2, p.z + tz * p.len / 2];
    return {
      x: p.x, z: p.z, cx: p.x, cz: p.z, along: [tx, tz], length: p.len, width: M.wall.thickness, top: Math.max(heights.heightAt(...a), heights.heightAt(p.x, p.z), heights.heightAt(...b)) + M.wall.height,
      gap: i === 0, kind: 'wall', groundA: heights.heightAt(...a), groundB: heights.heightAt(...b),
    };
  });
  return buildFarHedges(pieces, { name: 'ridge wall far' });
}

/** The trig pillar: a white concrete pillar 1.2 m high on a plinth, narrowing to a flat top with a brass plate, and a brass bracket on its face. */
export function buildTrigPillar(random: () => number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'trigPillar';
  const concrete = new THREE.MeshStandardMaterial({ map: concreteTexture(random, 'poured'), color: 0xe8e6de, roughness: 0.9 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08d3e, metalness: 0.75, roughness: 0.38 });
  const plinth = new THREE.Mesh(worldBox(0.72, 0.14, 0.72, 0.5), concrete);
  plinth.position.y = 0.05;
  g.add(plinth);
  // The shaft: square, 0.46 across at the foot and 0.3 at the top, 1.0 m tall, set on the plinth.
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.325, 1.0, 4, 1).rotateY(Math.PI / 4), concrete);
  shaft.position.y = 0.7;
  g.add(shaft);
  const cap = new THREE.Mesh(worldBox(0.38, 0.05, 0.38, 0.5), concrete);
  cap.position.y = 1.225;
  g.add(cap);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16), brass);
  plate.position.y = 1.2575; // sunk into the cap
  g.add(plate);
  const dimple = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.012, 8), new THREE.MeshStandardMaterial({ color: 0x3a2f14, roughness: 0.5 }));
  dimple.position.y = 1.267;
  g.add(dimple);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 6), brass);
    bolt.position.set(Math.cos(a) * 0.075, 1.2625, Math.sin(a) * 0.075);
    g.add(bolt);
  }
  const bracket = new THREE.Mesh(worldBox(0.12, 0.09, 0.012, 0.5), brass); // the flush bracket plate low on the face
  bracket.position.set(0, 0.42, 0.285);
  g.add(bracket);
  return g;
}

/** A cairn: a heap of fist to head sized stones piled to a point, `radius` m across at the foot and `height` m high. */
export function buildCairn(random: () => number, radius = 1.5, height = 1.6): THREE.Group {
  const g = new THREE.Group();
  g.name = 'cairn';
  const geo = stoneGeometry(random, 0);
  const mat = new THREE.MeshStandardMaterial({ map: stoneTexture(random, 'gritstone'), roughness: 0.95, flatShading: true });
  const rings = 7;
  for (let ring = 0; ring < rings; ring++) {
    const t = ring / (rings - 1);
    const rr = radius * (1 - t) * 0.92;
    const n = Math.max(1, Math.round(3 + rr * 9));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + random() * 0.6;
      const size = 0.17 + random() * 0.14;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(a) * rr * (ring ? 1 : 0.3), 0.1 + t * (height - 0.28) + random() * 0.05, Math.sin(a) * rr * (ring ? 1 : 0.3));
      m.scale.set(size * (1.1 + random() * 0.5), size * (0.7 + random() * 0.3), size * (1 + random() * 0.4));
      m.rotation.set(random() * 0.6, random() * Math.PI * 2, random() * 0.6);
      g.add(m);
    }
  }
  return g;
}

/**
 * A cattle grid across the lane (#1760), its deck along the road: the Ground kit's, as the drive's is (#1480), steel bars kerb to kerb over a pit, its walls the concrete
 * sills and the kerbs, painted white on top. Local +x is the way along the road and the grid's middle is the origin, the road's surface. `pit` deals what lies in it.
 * The ground and the tarmac are not drawn over the pit (terrain.ts, props.ts `buildBackLane`), but the height everything rolls and stands on is as it was.
 */
export function buildMoorGrid(c: Pick<BuildContext, 'random'>, halfRoad: number, pit: () => number = streamFor('moor grid pit')): THREE.Group {
  const { random } = c;
  const group = new THREE.Group();
  group.name = 'moorGrid';
  const size = { length: MOOR_GRID_LENGTH, width: 2 * halfRoad + 0.5, pitch: MOOR_GRID_PITCH };
  const mats = cattleGridMaterials(concreteTexture(random, 'poured'));
  galvanisedTexture(random, 'bright').dispose(); // the steel and the pit's floor are the palette's now, but these are still drawn, so what comes after is dealt as it was
  concreteTexture(random, 'poured').dispose();
  for (const p of cattleGridPieces(size, pit)) {
    if (p.name === 'gridBars') continue; // stood one by one below
    const mesh = new THREE.Mesh(p.geo, mats[p.role]);
    if (p.name) mesh.name = p.name;
    group.add(mesh);
  }
  const places = gridBarPlaces(size);
  const bars = new THREE.InstancedMesh(gridBarGeometry(size.width), mats.steel, places.length);
  places.forEach((x, i) => bars.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, GRID_BAR.y, 0)));
  bars.name = 'gridBars';
  group.add(bars);
  return group;
}

/** m over the ground each rail's middle is: the lowest a lamb can't get under. Down in the ditch there is one more for every `DITCH_STEP` m it is deep. */
const RAIL_UP = [0.2, 0.46, 0.78, 1.1];
const DITCH_STEP = 0.2;

/** The post and rail that closes the common's line by a grid (moorPlaces.ts `gridRails`), standing on the ground as it is, its rails along the ground's fall, in the gate's own `timber`. */
export function buildGridRails(rails: readonly GridRail[], heightAt: (x: number, z: number) => number, timber: THREE.Material = paletteMaterial('timber')): THREE.Group {
  const group = new THREE.Group();
  group.name = 'moorGridRails';
  const posts: Array<[number, number]> = [];
  for (const { from, to, ditch, onGate } of rails) {
    const flat = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const turn = Math.atan2(to[0] - from[0], to[1] - from[1]); // local z along the run
    for (const at of onGate ? [to] : [from, to]) {
      if (posts.some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < 0.05)) continue;
      posts.push(at);
      for (const p of fencePostPieces('short')) {
        const post = new THREE.Mesh(p.geo, timber);
        post.position.set(at[0], heightAt(...at), at[1]);
        post.rotation.y = turn;
        group.add(post);
      }
    }
    const [y0, y1] = [heightAt(...from), heightAt(...to)];
    let low = 0; // how far the ground drops under the straight line between the two
    for (let t = 0; t <= 1; t += 0.05) low = Math.max(low, y0 + (y1 - y0) * t - heightAt(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t));
    const ups = [...RAIL_UP];
    if (ditch) for (let up = RAIL_UP[0] - DITCH_STEP; up > DITCH_STEP * 0.5 - low; up -= DITCH_STEP) ups.push(up);
    for (const up of ups) {
      const rail = new THREE.Mesh(fenceRailGeometry(Math.hypot(flat, y1 - y0) + 0.04, 'stout'), timber);
      rail.rotation.order = 'YXZ';
      rail.rotation.set(-Math.atan2(y1 - y0, flat), turn, 0);
      rail.position.set((from[0] + to[0]) / 2, (y0 + y1) / 2 + up, (from[1] + to[1]) / 2);
      group.add(rail);
    }
  }
  return group;
}

/** The spring's earth under its water, above it, and mossed: as bright as the turf it runs out into. */
const [wetBed, mud, moss] = [[0.3, 0.3, 0.3], [0.5, 0.5, 0.48], [1.25, 1.45, 0.72]];
/** A mesh of wet earth from its corners, each with its tint and how much of it shows, laid on the ground. */
function earthMesh(name: string, pos: number[], uv: number[], color: number[], index: number[]): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, wetEarthMaterial());
  mesh.name = name;
  mesh.renderOrder = WATER_ORDER.onBed;
  return mesh;
}

/**
 * The wet earth the spring's water lies in: its bed, and a low lip all round it that runs out into the slope, so the level water meets earth on the downhill side too,
 * where the ground falls away from under it. Its crest is lowest on the east, where the water seeps over and away to the stream, and moss greens it on the outside.
 * `at` is the pool's middle and `level` its water's height.
 */
function springLip(heightAt: (x: number, z: number) => number, at: readonly [number, number], level: number): THREE.Mesh {
  const [cx, cz] = at;
  const [pos, uv, color, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  let rings = 0;
  for (let i = 0; i < SPRING.sides; i++) {
    const a = (i / SPRING.sides) * Math.PI * 2;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const edge = springEdge(a);
    const east = Math.max(0, dx) ** 4; // 1 on the way the stream goes
    const crest = level + 0.035 - 0.025 * east + 0.008 * Math.sin(7 * a);
    const ground = (r: number): number => heightAt(cx + dx * r, cz + dz * r);
    const out = 0.42 + 0.35 * east + 0.05 * Math.sin(3 * a);
    const worn = 0.9 + 0.1 * Math.sin(4 * a + 2) + 0.06 * Math.sin(9 * a); // no two places round it the same brown
    const under = (r: number): number => ground(r) + 0.03; // clear of the ground as it is drawn, whose creases stand a little over its heights
    rings = 0;
    const ring = (r: number, y: number, tint: readonly number[], shows = 1): void => {
      pos.push(cx + dx * r, y, cz + dz * r);
      uv.push((dx * r) / 0.9, (dz * r) / 0.9);
      color.push(...tint.map((t) => t * worn), shows);
      rings++;
    };
    ring(0, Math.min(level - 0.015, Math.max(level - 0.14, under(0))), wetBed);
    ring(edge - 0.2, Math.min(level - 0.015, Math.max(level - 0.12, under(edge - 0.2))), wetBed);
    ring(edge, level, [0.36, 0.36, 0.35]);
    ring(edge + 0.07, crest, mud);
    for (const k of [0.25, 0.5, 0.75, 0.9, 1]) { // down the outside, never under the slope
      const r = edge + 0.07 + out * k;
      const fall = THREE.MathUtils.lerp(crest, ground(edge + 0.07 + out), k * k * (3 - 2 * k));
      ring(r, Math.max(fall, under(r)), mud.map((m, n) => THREE.MathUtils.lerp(m, moss[n] ?? m, Math.min(1, k * 1.8) * (1 - 0.8 * east))), 1 - THREE.MathUtils.smoothstep(k, 0.3, 0.95));
    }
    for (let k = 0; k + 1 < rings; k++) {
      const [p, q] = [i * rings + k, ((i + 1) % SPRING.sides) * rings + k]; // the last side shares the first's corners, or the light breaks in a line down the seep
      index.push(p, q, p + 1, q, q + 1, p + 1);
    }
  }
  return earthMesh('springLip', pos, uv, color, index);
}

/**
 * The runnel the stream rises in (streamHead.ts): a wet dark bed under the trickle from the spring at (`cx`, `cz`), between low banks mossed on the outside, sunk into the
 * channel's own bed by the time the water fills it.
 */
function springRunnel(heightAt: (x: number, z: number) => number, [cx, cz]: readonly [number, number], stream: Pick<Hill, 'streamZ' | 'halfAt' | 'waterDepthAt'>, west: number): THREE.Mesh {
  const [pos, uv, color, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  const H = STREAM_HEAD;
  const sides = [-1, 1].flatMap((side) => [[side, 1, 0.34], [side, 0.45, 0.2], [side, 0, 0.07], [side, -1, -0.02]]); // from the outside in on each side: which, where between the bank's crest (0) and its foot (1) or down in the bed (-1), and how far past the water
  const across = [...sides.slice(0, 4), ...sides.slice(4).reverse()];
  let rows = 0;
  for (let d = H.lipTo; d <= H.banksTo; d += 0.25) {
    const x = west + d;
    const z = stream.streamZ(x);
    const bed = heightAt(x, z);
    const w = headSection(d, { half: stream.halfAt(x) * 0.95, depth: stream.waterDepthAt(x) }, bankAt(heightAt, x, z, stream.halfAt(x)));
    const shows = THREE.MathUtils.smoothstep(d, H.lipTo, H.lipTo + 0.5) * (1 - THREE.MathUtils.smoothstep(d, H.banksFrom, H.banksTo)); // faded out, not cut off
    across.forEach(([side, foot, out], k) => {
      const r = side * (w.half + out + (foot > 0 ? 0.07 * Math.sin(d * 1.9 + side * 2) * foot : 0));
      const ground = heightAt(x, z + r);
      const y = foot < 0 ? bed + 0.035 : foot === 1 ? ground + 0.02 : Math.max(ground + 0.03, bed + w.depth + 0.025 * (1 - foot));
      pos.push(x, y, z + r);
      uv.push((x - cx) / 0.9, (z + r - cz) / 0.9);
      const tint = foot < 0 ? wetBed : foot === 0 ? mud : mud.map((m, n) => THREE.MathUtils.lerp(m, moss[n] ?? m, foot === 1 ? 0.9 : 0.55));
      const worn = 0.92 + 0.08 * Math.sin(d * 5.1 + k * 2);
      color.push(...tint.map((t) => t * worn), foot === 1 ? 0 : shows);
    });
    rows++;
  }
  const n = across.length;
  for (let i = 0; i + 1 < rows; i++) {
    for (let k = 0; k + 1 < n; k++) {
      const p = i * n + k;
      index.push(p, p + 1, p + n, p + n, p + 1, p + n + 1);
    }
  }
  return earthMesh('springRunnel', pos, uv, color, index);
}

/**
 * The spring: a small pool lying level in a lip of wet earth, with a ring of dressed stones round it but for the east, where the stream leaves. Returns the pool and its
 * lip, which are drawn only as near as the plants round them.
 */
function buildSpring(c: Pick<BuildContext, 'heights' | 'random' | 'drawDistance'>, M: Pick<MoorPlan, 'spring'>, group: THREE.Group): THREE.Group {
  const { heights, random } = c;
  const [sx = NaN, sz = NaN] = M.spring.at;
  const geo = stoneGeometry(random, 0);
  const mat = new THREE.MeshStandardMaterial({ map: stoneTexture(random, 'gritstone'), roughness: 0.95, flatShading: true });
  const x = sx + SPRING.down;
  const level = springLevel(heights.heightAt, [x, sz]);
  const surface = new THREE.CircleGeometry(1, SPRING.sides).rotateX(-Math.PI / 2);
  const at = surface.getAttribute('position');
  for (let i = 1; i < at.count; i++) {
    const r = springEdge(Math.atan2(at.getZ(i), at.getX(i))) + 0.06; // on into the lip, short of its crest
    at.setXYZ(i, at.getX(i) * r, 0, at.getZ(i) * r);
  }
  const water = fanWater(Array.from(at.array), SPRING.radius, 0.25);
  for (let i = 0; i < water.count; i++) water.setY(i, water.getY(i) + 0.2); // it ends under the lip, so it needn't thin out to nothing at its rim as a pond does
  surface.setAttribute('water', water);
  const pool = new THREE.Mesh(surface, waterMaterial({ still: true })); // the farm's one water (#563)
  pool.name = 'springPool';
  pool.renderOrder = WATER_ORDER.water;
  pool.position.set(x, level, sz);
  const hollow = new THREE.Group();
  hollow.add(pool, springLip((px, pz) => heights.heightAt(px, pz), [x, sz], level));
  for (const o of hollow.children) o.userData.tile = { minX: x - 1.5, maxX: x + 1.5, minZ: sz - 1.5, maxZ: sz + 1.5 };
  const west = heights.hill?.stream.west?.minX;
  if (heights.hill && west !== undefined) {
    const runnel = springRunnel(heights.heightAt, [x, sz], heights.hill, west);
    runnel.userData.tile = { minX: west, maxX: west + STREAM_HEAD.banksTo, minZ: sz - 1.5, maxZ: sz + 1.5 };
    hollow.add(runnel);
  }
  group.add(c.drawDistance.add(hollow, 'roughDistance'));
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + random() * 0.3;
    if (Math.cos(a) > 0.7) continue; // the east side is open: the stream leaves that way
    const size = 0.2 + random() * 0.12;
    const m = new THREE.Mesh(geo, mat);
    const [mx, mz] = [sx + Math.cos(a) * 0.95, sz + Math.sin(a) * 0.95];
    m.position.set(mx, heights.heightAt(mx, mz) + size * 0.12, mz); // each bedded in the slope where it stands
    m.scale.set(size * 1.3, size * 0.8, size);
    m.rotation.y = random() * Math.PI;
    group.add(m);
  }
  return hollow;
}

/** Where the plants must not grow: on the lane, in the stream's bed and its banks, on the pillar's and the spring's ground. */
function bareAt(c: Pick<BuildContext, 'layout'>, M: Pick<MoorPlan, 'trig' | 'spring'>, net: RoadNetwork, lane: Road | null): Bare {
  const stream = c.layout.hill?.stream;
  const west = stream?.west?.minX ?? -Infinity;
  const zAt = (x: number): number => (stream ? stream.z + stream.wander * Math.sin(x * 0.05 + 1.1) : Infinity);
  const [trigX = NaN, trigZ = NaN] = M.trig.at;
  const [springX = NaN, springZ = NaN] = M.spring.at;
  return (x, z) => {
    if (!lane) throw new TypeError('The moor\'s plants need Back Lane');
    return !!net.nearest(x, z, lane.halfWidth + 2.2) || (x > west - 4 && Math.abs(z - zAt(x)) < 3.2)
      || Math.hypot(x - trigX, z - trigZ) < 1.6 || Math.hypot(x - springX, z - springZ) < 1.4;
  };
}

/**
 * The plants, coloured for the day by `setDate`: { mats, cottonGroup, cottonShown }. Only drawn within the rough's draw distance, so with the props'
 * `later` list (props.ts) they are scattered behind the start screen on their own stream (#1107): `cottonGroup` is null until then, and the cotton
 * grass takes `cottonShown` when it comes.
 */
function buildPlants(
  c: Pick<BuildContext, 'scene' | 'heights' | 'random' | 'drawDistance'> & Partial<Pick<BuildContext, 'streamFor' | 'later'>>, M: Pick<MoorPlan, 'bounds'>, moor: Moor, bare: Bare,
): MoorPlants {
  // The tussocks, rushes and cotton grass are cut from the plants' atlas (#1430), each kind with a material of its own for the day's tint, and the
  // heather and the bracken from pages of their own (#2210).
  const mats: PlantMaterials = { heather: heatherMaterial(reachOf(c.drawDistance)), bracken: brackenMaterial(reachOf(c.drawDistance)), tussock: snowPlant(litFromAbove(plantMaterial())), rush: snowPlant(litFromAbove(plantMaterial())), cotton: moorPlantMaterial() };
  const plants: MoorPlants = { mats, cottonGroup: null, cottonShown: true };
  const build = (): void => {
    const random = c.streamFor ? c.streamFor('moor plants') : c.random;
    const cotton = scatterPlants({ ...c, random }, M, moor, bare, mats);
    plants.cottonGroup = cotton;
    cotton.visible = plants.cottonShown;
  };
  if (c.later) c.later.push({ name: 'moor plants', build: () => timed('props · moor plants', build) });
  else build();
  return plants;
}

/** The draws the old shapes took: the tussock's 9 blades, 3 each (#1430), and one for each corner of the heather's dome (#2210); the bracken's is the kit's, as the hill's took the same. */
const OLD_DRAWS = { tussock: 27, heather: 42 };

/** How far out from a clump's middle the ground's rise is read, m: about half way to its edge. */
const SLOPE_STEP = 1;

/**
 * The heather's clumps (#2210) as `tiledInstances` has them, a tile of ground all one of the kit's shapes, so three shapes cost no more draw calls than one: the older, leggier
 * one where the stand is old (told by how light the clumps are, as their ages were), the other two turn about by where the tile is. Each clump is given the slope it stands on and how
 * the ground bends there, or a wide one's edge would hang over a hump and be buried in a dip.
 */
function heatherTiles(set: Instances, heightAt: (x: number, z: number) => number, material: THREE.Material): THREE.Group {
  const shape = streamFor('moor heather shapes');
  const geometries = HEATHER_SHAPES.map((s) => heatherModel(shape, s));
  const group = new THREE.Group();
  group.name = 'moor heather';
  const colors = set.matrices.map((m, i) => {
    const [x, z] = [m.elements[12], m.elements[14]];
    const [h, e, w, n, t] = [heightAt(x, z), heightAt(x + SLOPE_STEP, z), heightAt(x - SLOPE_STEP, z), heightAt(x, z + SLOPE_STEP), heightAt(x, z - SLOPE_STEP)];
    return new THREE.Color(lingBends(set.colors[i].r, (e + w) / 2 - h, (n + t) / 2 - h), (e - w) / (2 * SLOPE_STEP), (n - t) / (2 * SLOPE_STEP));
  });
  for (const tile of tileInstances(set.matrices.map((m) => ({ x: m.elements[12], z: m.elements[14] })), COVER_TILE)) {
    const light = tile.indices.reduce((sum, i) => sum + set.colors[i].r, 0) / tile.indices.length;
    const [i, j] = tile.key.split(',').map(Number);
    const kind = light < 0.835 ? 2 : Math.abs(i * 7 + j * 3) % 2;
    group.add(...placeInNumbers({ geometry: geometries[kind], material }, tile.indices.map((k) => set.matrices[k]), { colors: tile.indices.map((k) => colors[k]) }).children);
  }
  return group;
}

/** How far out the plants are drawn, as it is set now (Graphics' `roughDistance`), m: with no end to it, further than the Moor goes. */
const reachOf = (drawDistance: BuildContext['drawDistance']): { readonly value: number } => ({
  get value() { const d = drawDistance.params.roughDistance; return typeof d !== 'number' ? 75 : d > 0 ? d : 1e5; },
});

/** Splits instances, with their colours, into those `pick` takes and the rest, each in the order it had. */
interface Instances { matrices: THREE.Matrix4[], colors: THREE.Color[] }
function splitBy(set: Instances, pick: (m: THREE.Matrix4, i: number) => boolean): Instances[] {
  const bag = (): Instances => ({ matrices: [], colors: [] });
  const out = [bag(), bag()];
  set.matrices.forEach((m, i) => { const o = out[pick(m, i) ? 0 : 1]; o.matrices.push(m); o.colors.push(set.colors[i]); });
  return out;
}

/**
 * Scatters the heather, bracken, tussocks and cotton grass over the common; returns the cotton grass's heads, which show only in their season.
 * The tussocks', rushes' and cotton grass's shapes are the nature kit's, from a stream of their own (#1430), so where they stand is as it was.
 */
function scatterPlants(
  c: Pick<BuildContext, 'scene' | 'heights' | 'random' | 'drawDistance'>, M: Pick<MoorPlan, 'bounds'>, moor: Moor, bare: Bare, mats: PlantMaterials,
): THREE.Object3D {
  const { scene, heights, random, drawDistance } = c;
  const b = M.bounds;
  const scatter = (
    count: number, accept: (x: number, z: number) => boolean, make: (x: number, z: number, m: THREE.Matrix4[], col: THREE.Color[]) => void,
  ): { matrices: THREE.Matrix4[], colors: THREE.Color[] } => {
    const matrices: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    for (let tries = 0; matrices.length < count && tries < count * 14; tries++) {
      const x = b.minX + random() * (b.maxX - b.minX);
      const z = b.minZ + random() * (b.maxZ - b.minZ);
      if (!moor.onCommon(x, z) || bare(x, z) || !accept(x, z)) continue; // the common only: never the farm's side of the lane
      make(x, z, matrices, colors);
    }
    return { matrices, colors };
  };
  const light = (l0: number, l1: number): THREE.Color => new THREE.Color().setHSL(0, 0, l0 + random() * (l1 - l0));

  // Heather: clumps 0.35 to 0.7 m, in older (bigger, darker) and younger stands.
  const heather = scatter(44000, (x, z) => random() < moor.heatherAt(x, z), (x, z, m, col) => {
    const age = moor.heatherAge(x, z);
    const s = 0.5 + age * 0.3 + random() * 0.25;
    m.push(matrixAt(x, heights.heightAt(x, z) - 0.04, z, random() * 6.28, s * 1.2, s * (0.8 + random() * 0.4), s * 1.2));
    col.push(light(0.8 - age * 0.18, 1));
  });
  skipDraws(random, OLD_DRAWS.heather);
  scene.add(drawDistance.add(heatherTiles(heather, heights.heightAt, mats.heather), 'roughDistance'));

  const shapes = streamFor('moor plant shapes');

  // Bracken on the lower slopes: a patch of a bed at each place, tipped to the slope it stands on.
  skipDraws(random, OLD_BRACKEN_DRAWS);
  const bracken = scatter(6500, (x, z) => random() < moor.brackenAt(x, z), (x, z, m, col) => {
    const s = 0.7 + random() * 0.6;
    m.push(matrixAt(x, heights.heightAt(x, z) - 0.03, z, random() * 6.28, s, s * (0.8 + random() * 0.4), s));
    col.push(onSlope(light(0.7, 1).r, heights.heightAt, x, z));
  });
  scene.add(drawDistance.add(placeInNumbers({ geometry: brackenModel(streamFor('moor bracken shape')), material: mats.bracken }, bracken.matrices, { colors: bracken.colors, name: 'moor bracken' }), 'roughDistance'));

  // Cotton grass, rushes and tussocks in the flushes, and the white heads of the cotton grass on stalks over them.
  skipDraws(random, OLD_DRAWS.tussock);
  const tufts = scatter(6500, (x, z) => random() < moor.wetAt(x, z) * 0.9, (x, z, m, col) => {
    const s = 0.7 + random() * 0.9;
    m.push(matrixAt(x, heights.heightAt(x, z) - 0.02, z, random() * 6.28, s, s * (0.7 + random() * 0.8), s));
    col.push(light(0.65, 1));
  });
  const [rushes, tussocks] = splitBy(tufts, (_m, i) => i % 3 === 0); // a third of them soft rushes, standing up dark among the grass
  scene.add(drawDistance.add(placeInNumbers({ geometry: tussockModel(shapes, MOOR_TUSSOCK), material: mats.tussock }, tussocks.matrices, { colors: tussocks.colors, name: 'moor tussocks' }), 'roughDistance'));
  scene.add(drawDistance.add(placeInNumbers({ geometry: rushModel(shapes, { height: 0.8, stems: 28, onStem: true }), material: mats.rush }, rushes.matrices, { colors: rushes.colors, name: 'moor rushes' }), 'roughDistance'));
  const heads: THREE.Matrix4[] = [];
  for (const m of tufts.matrices) {
    if (random() < 0.5) continue;
    const x = (m.elements[12] ?? NaN) + (random() - 0.5) * 0.3;
    const z = (m.elements[14] ?? NaN) + (random() - 0.5) * 0.3;
    const s = 0.05 + random() * 0.03;
    heads.push(matrixAt(x, heights.heightAt(x, z) + 0.32 + random() * 0.22, z, 0, s, s * 1.3, s));
  }
  const cottonGroup = drawDistance.add(placeInNumbers({ geometry: cottonHeadModel(), material: mats.cotton }, heads, { name: 'moor cotton grass' }), 'roughDistance');
  scene.add(cottonGroup);
  return cottonGroup;
}

/**
 * The Moor's things. `c` is the props context (props.ts). Returns { group, hedgeSwap, setDate(date), grids, parts } or null on a farm with no moor.
 * `setDate` colours the plants for the farm's date (moorCover.js): purple heather in August and September, bracken standing green in summer and down in a brown mat in winter (the hill's too), white cotton grass in June.
 */
export function buildMoorProps(c: BuildContext): {
  group: THREE.Group, hedgeSwap: HedgeSwap, setDate(date: MonthDay): void, tintGround(patch: MoorPatch): void, describe(): string, readonly month: number, grids: MoorGridPlace[], plants: MoorPlants,
} {
  const { scene, layout, heights, fixedBox, random, physics, RAPIER } = c;
  const M = layout.moor;
  const moor = heights.moor;
  const net = roadNetwork(layout);
  const lane = net.road('backLane');
  const group = new THREE.Group();
  group.name = 'moor';
  const wallH = M.wall.height ?? WALL_HEIGHT_FALLBACK;

  // The ridge wall: courses of weathered stones either side of a heart, a cope, with a collider all along it.
  const { stones, colors } = wallStones(c, M);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const near = tiledInstances(stoneGeometry(random), stoneMat, stones, { colors, tileSize: MODEL_TILE, castShadow: true, name: 'ridge wall' });
  const far = wallFar(c, M);
  scene.add(near, far);

  // The ladder stile over it, turned to the wall's line there.
  // Where the stile, the pillar, the cairn, the grids' bridle gates and signs and the rocks' colliders stand is moorPlaces.ts, which the farm's list reads (#1228).
  const [stx = NaN, stz = NaN] = M.stile.at;
  const stileTangent = stileAlong(M);
  const stile = kit.buildLadderStile(random, wallH, M.wall.thickness);
  stile.position.set(stx, heights.heightAt(stx, stz), stz);
  stile.rotation.y = Math.atan2(stileTangent.x, stileTangent.z); // local z along the wall
  group.add(stile);

  // The trig pillar and the cairn on the ridge.
  const trig = buildTrigPillar(random);
  const [tx = NaN, tz = NaN] = M.trig.at;
  trig.position.set(tx, heights.heightAt(tx, tz) - 0.02, tz);
  trig.rotation.y = 0.35;
  group.add(trig);
  fixedBox(tx, heights.heightAt(tx, tz) + 0.62, tz, TRIG_HALF, 0.62, TRIG_HALF);
  const cairn = buildCairn(random, M.cairn.radius, M.cairn.height);
  const [cx = NaN, cz = NaN] = M.cairn.at;
  cairn.position.set(cx, heights.heightAt(cx, cz) - 0.05, cz);
  group.add(cairn);
  physics.createCollider(RAPIER.ColliderDesc.cylinder(M.cairn.height * CAIRN_SOLID.hh, M.cairn.radius * CAIRN_SOLID.r).setTranslation(cx, heights.heightAt(cx, cz) + M.cairn.height * CAIRN_SOLID.hh, cz));

  // The cattle grids, each with its bridle gate and rails in its line, a warning sign each way and a sheep sign.
  const grids = lane ? moorGrids(lane, layout) : [];
  const signs = { grid: kit.buildCattleGridSign(), sheep: kit.buildWarningSign('sheep') };
  for (const gr of grids) {
    if (!lane) throw new TypeError('A cattle grid needs Back Lane');
    const deck = buildMoorGrid(c, lane.halfWidth, streamFor(`moor grid pit ${gr.id}`));
    const along = Math.atan2(-gr.tz, gr.tx); // local x along the lane
    const y0 = heights.heightAt(gr.x - gr.tx * 1.8, gr.z - gr.tz * 1.8);
    const y1 = heights.heightAt(gr.x + gr.tx * 1.8, gr.z + gr.tz * 1.8);
    deck.position.set(gr.x, (y0 + y1) / 2 - GRID_SUNK, gr.z);
    deck.rotation.order = 'YZX'; // along the lane, then tilted with its fall
    deck.rotation.set(0, along, Math.atan2(y1 - y0, 3.6));
    group.add(deck);
    // The bridle gate in the grid's line, on the common's side between its kerb and the hedge, shut and latched, hung from the grid's end so the latch is worked clear of the bars.
    const gp = bridleGateAt(lane, gr);
    const edge = (d: number): number => heights.heightAt(gp.x + gp.tx * d, gp.z + gp.tz * d);
    const [near, farther] = [edge(-BRIDLE_SOLID.half), edge(BRIDLE_SOLID.half)];
    const gate = buildBridleGate(random, (farther - near) / (2 * BRIDLE_SOLID.half));
    const gy = (near + farther) / 2;
    gate.position.set(gp.x, gy, gp.z);
    gate.rotation.y = Math.atan2(gp.tx, gp.tz); // its length along the line
    group.add(gate);
    fixedBox(gp.x, gy + 0.55, gp.z, BRIDLE_SOLID.half, 0.8, BRIDLE_SOLID.thick, gp.turn);
    // And post and rail closing the rest of the line, to the hedge on both sides.
    const rails = gridRails(lane, gr);
    let wood: THREE.Material | undefined;
    gate.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.Material && o.material.name === 'bridleTimber') wood = o.material; });
    const fence = buildGridRails(rails, heights.heightAt, wood);
    mergeInto(fence); // one draw a grid
    group.add(fence);
    for (const r of rails) {
      const { x, z, half, turn } = railBox(r);
      const ground = Array.from({ length: 11 }, (_, i) => heights.heightAt(r.from[0] + ((r.to[0] - r.from[0]) * i) / 10, r.from[1] + ((r.to[1] - r.from[1]) * i) / 10));
      const [lo, hi] = [Math.min(...ground) - 0.1, Math.max(...ground) + 1.15];
      fixedBox(x, (lo + hi) / 2, z, half, (hi - lo) / 2, GRID_RAIL.thick, turn);
    }
    // The signs: the grid warning about 24 m out each way and the sheep sign about 40 m out, on the verge, each facing the traffic that comes to it; the four are merged to a mesh a material.
    const posts = new THREE.Group();
    for (const at of gridSigns(lane, gr)) {
      const sg = signs[at.kind].clone();
      sg.position.set(at.x, heights.heightAt(at.x, at.z), at.z);
      sg.rotation.y = Math.atan2(at.dir * at.tx, at.dir * at.tz);
      posts.add(sg);
      fixedBox(at.x, heights.heightAt(at.x, at.z) + 1, at.z, GRID_SIGN.post, 1.1, GRID_SIGN.post);
    }
    mergeInto(posts);
    group.add(posts);
  }

  // The gritstone outcrops and boulders, lichened, with a collider for each outcrop and the bigger boulders.
  const lumpGeo = stoneGeometry(random, 0);
  const lumps: THREE.Matrix4[] = [];
  const lumpColors: THREE.Color[] = [];
  const lichen = (): THREE.Color => new THREE.Color(0.72, 0.8, 0.5);
  const lump = (x: number, z: number, sx: number, sy: number, sz: number, yaw: number, lift = 0): void => {
    lumps.push(matrixAt(x, heights.heightAt(x, z) + sy * 0.5 + lift, z, yaw, sx, sy, sz));
    lumpColors.push(random() < 0.3 ? grey(random, 0.45, 0.7).multiply(lichen()) : grey(random, 0.4, 0.75));
  };
  for (const o of moor.outcrops) {
    const n = 7 + Math.floor(random() * 5);
    for (let i = 0; i < n; i++) {
      const a = random() * Math.PI * 2;
      const d = Math.sqrt(random()) * o.r * 0.7;
      const big = 1 - d / (o.r * 0.9);
      const w = o.r * (0.28 + 0.2 * random()) * (0.6 + 0.6 * big);
      lump(o.x + Math.cos(a) * d, o.z + Math.sin(a) * d, w, o.h * (0.5 + 0.7 * big) * (0.7 + random() * 0.5), w * (0.8 + random() * 0.4), random() * Math.PI, o.h * 0.25 * big);
    }
    physics.createCollider(RAPIER.ColliderDesc.cylinder(o.h * 0.5, o.r * ROCK_SOLID.outcrop).setTranslation(o.x, heights.heightAt(o.x, o.z) + o.h * 0.4, o.z));
  }
  for (const b of moor.boulders) {
    lump(b.x, b.z, b.size * 0.8, b.size * 0.6, b.size * 0.7, b.yaw);
    if (b.size > ROCK_SOLID.over) physics.createCollider(RAPIER.ColliderDesc.cylinder(b.size * 0.25, b.size * ROCK_SOLID.boulder).setTranslation(b.x, heights.heightAt(b.x, b.z) + b.size * 0.25, b.z));
  }
  const rockMat = new THREE.MeshStandardMaterial({ map: stoneTexture(random, 'gritstone'), color: 0xffffff, roughness: 0.96, flatShading: true });
  scene.add(c.drawDistance.add(tiledInstances(lumpGeo, rockMat, lumps, { colors: lumpColors, tileSize: MODEL_TILE, castShadow: true, name: 'moor rocks' }), 'roughDistance')); // cut off with the plants (#821)

  // The peat banks: dark turves cut and left to dry on the lip of each, a few stacked on end.
  const turfGeo = worldBox(0.3, 0.12, 0.16, 0.3);
  const turfMat = new THREE.MeshStandardMaterial({ color: 0x241b13, roughness: 1 });
  const turves: THREE.Matrix4[] = [];
  for (const p of M.peat) {
    const [pax = NaN, paz = NaN] = p.a;
    const [pbx = NaN, pbz = NaN] = p.b;
    const len = Math.hypot(pbx - pax, pbz - paz);
    const ux = (pbx - pax) / len;
    const uz = (pbz - paz) / len;
    for (let d = 2; d < len - 2; d += 1.1 + random() * 1.4) {
      const x = pax + ux * d - uz * (1.6 + random());
      const z = paz + uz * d + ux * (1.6 + random());
      const stack = 1 + Math.floor(random() * 3);
      for (let k = 0; k < stack; k++) turves.push(matrixAt(x + (random() - 0.5) * 0.1, heights.heightAt(x, z) + 0.06 + k * 0.12, z, Math.atan2(-uz, ux) + (random() - 0.5) * 0.5, 1, 1, 1));
    }
  }
  scene.add(placeInNumbers({ geometry: turfGeo, material: turfMat }, turves, { tileSize: MODEL_TILE, name: 'peat turves' })); // the kit's box (worldBox), through the kit

  const hollow = buildSpring(c, M, group);
  enableShadows(group);
  enableShadows(hollow, false);
  scene.add(group);

  const bare = bareAt(c, M, net, lane);
  const plants = buildPlants(c, M, moor, bare);
  let shown: MonthDay | null = null;
  const farStands = { top: new THREE.Color(), leaf: new THREE.Color() };
  /** Has the ground (terrain.ts) show the heather's stands in the day's colour past where the plants are drawn (#2210). */
  const tintGround = (patch: MoorPatch): void => {
    patch.rect.value.set(M.bounds.minX - 15, M.bounds.minZ, M.bounds.maxX, M.bounds.maxZ + 6);
    patch.colour.value = farStands.top;
    patch.leaf.value = farStands.leaf;
    const { y: top, w: foot } = patch.rect.value;
    const east = paintedEast(layout);
    const step = (foot - top) / MOOR_EDGES;
    for (let i = 0; i <= MOOR_EDGES; i++) { // the furthest west it is between the places either side, so the line drawn between them never crosses the verge at a bend
      let least = Infinity;
      for (let off = -step; off <= step; off += step / 16) least = Math.min(least, east(top + step * i + off));
      patch.edge.value[i] = least;
    }
    patch.peat.value.forEach((v, i) => { const p = M.peat[i]; if (p) v.set(p.a[0], p.a[1], p.b[0], p.b[1]); });
    const reach = reachOf(c.drawDistance);
    Object.defineProperty(patch.reach, 'value', { get: () => reach.value });
  };
  const setDate = (date: MonthDay): void => {
    shown = date;
    const k = moorColours(date);
    plants.mats.heather.color.setHex(k.heatherLeaf);
    plants.mats.heather.userData.tops.value.setHex(k.heatherTops);
    farStands.top.setHex(k.heatherTops);
    farStands.leaf.setHex(k.heatherLeaf);
    dressBracken(k.bracken, brackenStands(date)); // the hill's beds with them, as they share the material
    plants.mats.tussock.color.setHex(k.tussock).lerp(WHITE, 0.75); // the texture's green and straw are the blades' own: the day's colour only leans them
    plants.mats.cotton.color.setHex(0xf4f2ea);
    plants.cottonShown = k.cotton > 0.05;
    if (plants.cottonGroup) plants.cottonGroup.visible = plants.cottonShown;
  };
  /** One line for the console and the panel: which month the plants are dressed for and what stands on the common. */
  const describe = (): string => `${grids.length} cattle grids, ${M.flushes.length} flushes, ${moor.outcrops.length} outcrops, ${M.peat.length} peat banks; plants dressed for ${shown ? MONTHS[shown.month] : 'no date yet'}`;
  return { group, hedgeSwap: new HedgeSwap(near, far), setDate, tintGround, describe, get month() { return shown?.month ?? 0; }, grids, plants };
}
