// The things on the hill through the south gate (world/hill.js): the stream's water, gorse on the banks, bracken in the rough, tussocks all
// over, and the small wood on the west flank with oaks along the pasture's hedges. All procedural but the oaks and bushes, which are the
// farm's own models.

import * as THREE from 'three';
import { frostReeds } from './waterIceView.ts';
import { modelBounds, modelScene } from './assets.ts';
import { tiledInstances, MODEL_TILE, matrixAt } from './tiledInstances.ts';
import { buildFarHedges, wallFarPieces, HedgeSwap } from './hedgeFar.ts';
import { buildElectricFence } from './electricFenceBuild.ts';
import { buildRiverside } from './riverProps.ts';
import { buildHut, type BuiltHut } from './hutBuild.ts';
import { cairnAt, CAIRN } from './hill.ts';
import { hillWoodDeal, gorseSpots, HILL_OAK_TRUNK, MEADOW_OAK, THORN, FLASK_SEAT } from './hillPlaces.ts';
import { laneRuts, inLaneRut, rutSeedOf } from './trackRuts.ts';
import { WATER_COLOUR, WATER_MOVES, WATER_ORDER, fanWater, foamMaterial, waterMaterial, waterPoint } from './kits/water.ts';
import { leadFoam, riffleFoam } from './riverPlaces.ts';
import { drawnEdge, drawnGround, farWater, foamStrips, joinedOnto, stretchesOf, thinned, waterSections, waterStrips } from './riverWater.ts';
import { context2d } from '../core/pageElement.ts';
import { needs } from '../core/needs.ts';
import { STREAM_HEAD, bankAt, headSection, overLip } from './streamHead.ts';
import { skipDraws, streamFor } from './propStreams.ts';
import { litFromAbove, plantMaterial, reedModel, rockGeometry, layStoneUvs, fieldStoneMaterial, STONE_SHAPE_NAMES, type StoneShape } from './kits/nature.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Hill, HillPond } from './hill.ts';
import type { BuildContext } from './buildContext.ts';
import { snowPlant } from './snowCoat.ts';
import { seatOnSlope } from './plantSeat.ts';
import { placeInNumbers } from './kits/inNumbers.ts';

/** The stream's water as the game moves it: its mesh, the frost on it and the rise after rain. */
export interface StreamView {
  mesh: THREE.Mesh;
  /** How far the brook's and the river's water is drawn from its middle at x on a side (-1 north, 1 south); null where it isn't. */
  edgeAt?(x: number, side: number): number | null;
  setFrost(f: number): void;
  update(dt: number, level: number, rise: number, flow: number): void;
}
/** A cross-section of a strip of water: its middle, half its width (or each side's), the water's level and how dark it is, and where the stream rises how much of it shows and of the rise it takes. */
interface Section { x: number; z: number; y: number; half?: number; hn?: number; hs?: number; shade?: number; north?: number; south?: number; shows?: number; lift?: number }

const RIBBON_FAR = [60, 200] as const; // m off, past which water is drawn plainer, and plainer again
const WALL_WIDTH = 0.55; // m across the drystone wall's stones, for its far strip

export { matrixAt }; // its home is tiledInstances.ts now; the props that took it from here still can

/** Builds the hill's props and their colliders. `c` is the props context (props.ts). */
export function buildHill(c: BuildContext): { stream: StreamView, hut: BuiltHut | null, wallSwap: HedgeSwap | null } {
  const hill = c.fields.hill;
  if (!hill) throw new TypeError('the hill\'s props need a hill'); // reading its pasture threw
  const stream = buildStream(c, hill);
  buildWood(c, hill);
  buildGorse(c, hill);
  buildBracken(c, hill);
  buildTussocks(c, hill);
  buildViewpoint(c);
  const hut = buildHut(c);
  buildElectricFence(c);
  let wallSwap: HedgeSwap | null = null;
  if (hill.riverside) buildRiverside(c);
  if (hill.west) {
    // No reeds on the track's side, or on the bank under the veteran oak's limb, where the rope swing hangs (#881).
    const oak = c.layout.fieldLandmarks.find((l) => l.kind === 'pollardOak');
    const underLimb = (x: number, z: number) =>
      !!oak && Math.hypot(x - ((oak.at?.[0] ?? NaN) + Math.cos(oak.limbYaw ?? NaN) * 5), z - ((oak.at?.[1] ?? NaN) + Math.sin(oak.limbYaw ?? NaN) * 5)) < 4.5;
    buildPond(c, hill, (x: number, z: number) => hill.lineDistance(c.layout.hill.paddocks.west.track, x, z) < 3 || underLimb(x, z));
    buildMeadowTrees(c);
    wallSwap = buildWall(c);
    buildThorns(c);
  }
  return { stream, hut, wallSwap };
}

/** Faint pale streaks along the stream, so the water's drift shows (the ribbon scrolls this across it). */
function flowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const g = context2d(canvas, 'the stream');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 128, 32);
  for (let i = 0; i < 26; i++) {
    const x = (i * 53) % 128;
    const y = (i * 29) % 32;
    g.fillStyle = `rgba(255,255,255,${0.12 + ((i * 7) % 5) * 0.04})`;
    g.fillRect(x, y, 14 + ((i * 11) % 22), 1.5);
    g.fillRect(x - 128, y, 14 + ((i * 11) % 22), 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const STREAM_CLEAR = new THREE.Color(WATER_COLOUR);
const STREAM_SPATE = new THREE.Color(0x6a5636); // after rain it runs browner with the peat and mud it carries

/**
 * The stream's water: a ribbon along its line, level across, following the channel's fall along it, a little past the side hedges.
 * Returns the view: `update(dt, level, rise, flow)` lifts the surface by `rise` metres, browns it with `level` and drifts the streaks at `flow`.
 */
function buildStream({ scene, heights, layout }: BuildContext, hill: Hill): StreamView {
  const p = hill.pasture;
  // The pasture's stream is a run of cross-sections { x, z, half, y }; the brook beyond the hedge is one or more (it is left out where it goes under the
  // lane in a culvert, and runs on under a bridge).
  const runs: Section[][] = [];
  const xs: number[] = [];
  const west = hill.stream.west ? Math.min(hill.stream.west.minX, p.minX) : null; // west past Back Lane's ford (#686) to the spring
  const full = (west ?? p.minX - 6) + (west === null ? 3 : STREAM_HEAD.to);
  if (west !== null) for (let d = STREAM_HEAD.from; d < STREAM_HEAD.to - 0.1; d += d < 2 ? STREAM_HEAD.step / 4 : STREAM_HEAD.step) xs.push(west + d);
  for (let x = full; x <= p.maxX + 3; x += 1) xs.push(x);
  const section = (x: number): Section & { half: number } => {
    const c = { x, z: hill.streamZ(x), half: hill.halfAt(x) * 0.95, y: heights.heightAt(x, hill.streamZ(x)) + hill.waterDepthAt(x) };
    if (west === null || x >= full) return c;
    const h = headSection(x - west, { half: c.half, depth: hill.waterDepthAt(x) }, bankAt(heights.heightAt, x, c.z, c.half)); // rising from the spring's seep
    const spring = layout.moor?.spring.at;
    const lip = spring ? overLip(heights.heightAt, [spring[0] ?? NaN, spring[1] ?? NaN], x - west) : -Infinity;
    return { ...c, half: h.half, y: Math.max(heights.heightAt(x, c.z) + h.depth, lip), shows: h.shows, lift: h.lift };
  };
  const brook = heights.brook;
  // The brook's and the river's (riverWater.ts, #1678): each run a few strips side by side, so it thins away over a bar and its edge is a curve.
  const sections = brook ? waterSections(brook, (x, z) => heights.heightAt(x, z)) : [];
  runs.push(joinedOnto(xs.map(section), sections[0]?.[0]));
  const water = sections.flatMap((run) => stretchesOf(run, 120)).map((run) => [waterStrips(run), waterStrips(thinned(run, 2.5)), farWater(thinned(run, 6))]);
  const map = flowTexture();
  const mat = waterMaterial({ map, shaded: true });
  const clear = mat.opacity;
  // The broken water over the river's riffles (#1000): pale flecks on a strip laid just over the water, one mesh for them all, drifting faster than the pools.
  const foamMap = brook?.steps ? foamTexture() : null;
  const foamRuns = foamMap ? [leadFoam(brook, heights.heightAt), ...riffleFoam(brook, heights.heightAt)].filter((run) => run.length > 1) : [];
  const foamMat = foamMap ? foamMaterial(foamMap) : null;
  // Four numbers a colour for both, as a material whose meshes differ in that is fetched again at each.
  // The streaks are laid by the metre on the stream and on past the hedge, broadening to the river's own over the first 15 m of it, so they drift on without a join (#1675).
  const narrow = hill.halfAt(p.maxX) * 1.9;
  const across = (x: number, full: number): number => narrow + (Math.max(narrow, full) - narrow) * Math.max(0, Math.min(1, (x - p.maxX - 3) / 15));
  const bed = drawnGround((x, z) => heights.heightAt(x, z));
  const middle = (x: number): number => heights.heightAt(x, hill.streamZ(x)); // the stream's two edges are out at its banks, so it is as deep as its middle
  const ribbons = [ribbonMesh(scene, [runs], mat, 'stream', (c, v) => [c.x / 6, 0.5 + (v ? c.hs ?? 0 : -(c.hn ?? 0)) / narrow], (c) => [1, 1, 1, c.shows ?? 1], middle)];
  for (const levels of water) {
    const [strips] = levels;
    const full = Math.max(0.1, ...strips.flatMap((run) => run.map((c) => Math.abs(c.hn) + Math.abs(c.hs)))); // the streaks laid once across the whole width, as they were on one strip
    ribbons.push(ribbonMesh(scene, levels, mat, 'brook', (c, v) => [c.x / 6, 0.5 + (v ? c.hs : -c.hn) / across(c.x, full)], (c, v) => [c.shade, c.shade, c.shade, v ? c.as : c.an], bed));
  }
  if (foamRuns.length && foamMat) { // (there is foam only with its texture, and so its material)
    const riffles = ribbonMesh(scene, [foamRuns.flatMap(foamStrips), foamRuns.flatMap((run) => foamStrips(thinned(run, 1.5))), foamRuns.map((run) => thinned(run, 2).map((c) => ({ ...c, an: c.a * 0.5, as: c.a * 0.5 })))], foamMat, 'riffles', (c, v) => [c.x / 4, (v ? c.hs : -c.hn) / 4], (c, v) => [1, 1, 1, v ? c.as : c.an], bed);
    ribbons.push(riffles);
    riffles.mesh.renderOrder = WATER_ORDER.foam; // over the water it lies on, whichever is nearer the camera
  }
  const mesh = ribbons[0].mesh;
  let lastRise = 0;
  let frost = 0;
  return {
    mesh,
    edgeAt: drawnEdge(sections),
    /** The frost, 0..1: under a hard one the open water reads darker, so it is never taken for ice (#248). */
    setFrost(f: number) {
      frost = f;
    },
    update(dt: number, level: number, rise: number, flow: number) {
      WATER_MOVES.uWaterTime.value += dt;
      WATER_MOVES.uWaterRun.value += dt * 0.72 * flow; // m, as fast as the streaks, which are 6 m to a picture
      map.offset.x -= dt * 0.12 * flow;
      if (foamMap) foamMap.offset.x -= dt * 0.175 * flow;
      mat.color.copy(STREAM_CLEAR).lerp(STREAM_SPATE, level).multiplyScalar(1 - 0.5 * frost);
      mat.opacity = clear + (1 - clear) * level;
      WATER_MOVES.uWaterRise.value = rise;
      if (Math.abs(rise - lastRise) < 0.003) return;
      lastRise = rise;
      for (const { geo, base, lift } of ribbons) {
        const attr = geo.getAttribute('position');
        for (let i = 0; i < base.length; i++) {
          attr.setY(i * 2, base[i] + rise * lift[i]);
          attr.setY(i * 2 + 1, base[i] + rise * lift[i]);
        }
        attr.needsUpdate = true;
      }
    },
  };
}

/**
 * One mesh of water strips: each run of cross-sections { x, z, half or hn and hs, y } is a strip level across, two vertices a section, so the rise after
 * rain lifts them all alike. `uvAt(c, 0 or 1)` and `colourAt(c, 0 or 1)` (three numbers, or four with how much shows) give each side's texture and colour.
 * `levels` is the same water from close to, from `RIBBON_FAR[0]` m off and from `RIBBON_FAR[1]`, each of it plainer: only one is drawn, by how far off you are.
 */
function ribbonMesh<S extends Section>(
  scene: THREE.Object3D, levels: S[][][], material: THREE.Material, name: string, uvAt: (c: S, v: number) => number[], colourAt: (c: S, v: number) => number[], groundAt: (x: number, z: number) => number,
): { mesh: THREE.Mesh, geo: THREE.BufferGeometry, base: number[], lift: number[] } {
  const pos: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const water: number[] = [];
  const index: number[] = [];
  const base: number[] = [];
  const lift: number[] = [];
  let at = 0;
  const starts: number[] = [];
  for (const runs of levels) {
    starts.push(index.length);
    for (const run of runs) {
      for (const c of run) {
        pos.push(c.x, c.y, c.z - (c.hn ?? c.half ?? NaN), c.x, c.y, c.z + (c.hs ?? c.half ?? NaN)); // (each section has one or the other)
        base.push(c.y);
        lift.push(c.lift ?? 1);
        uv.push(...uvAt(c, 0), ...uvAt(c, 1));
        colour.push(...colourAt(c, 0), ...colourAt(c, 1));
        const [n, s] = [c.hn ?? c.half ?? 0, c.hs ?? c.half ?? 0];
        for (const across of [-n, s]) water.push(...waterPoint(across, c.north ?? n, c.south ?? s, c.y - groundAt(c.x, c.z + across)));
      }
      for (let i = 0; i < run.length - 1; i++) {
        const a = (at + i) * 2;
        index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
      at += run.length;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('water', new THREE.Float32BufferAttribute(water, 4));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, colour.length / (pos.length / 3)));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Lit as nearly level where it falls over a riffle (#1675): the steep face mirrored the dark ground below it, and read as a gap or a crease in the water.
  const normal = geo.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) {
    const [nx, nz] = [normal.getX(i) * WATER_TILT, normal.getZ(i) * WATER_TILT];
    normal.setXYZ(i, nx, Math.sqrt(1 - nx * nx - nz * nz), nz);
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.name = name;
  if (levels.length > 1) {
    geo.computeBoundingBox();
    const box = geo.boundingBox ?? new THREE.Box3();
    const eye = new THREE.Vector3();
    const show = (level: number): void => geo.setDrawRange(starts[level] ?? 0, (starts[level + 1] ?? index.length) - (starts[level] ?? 0));
    show(0);
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      const off = box.distanceToPoint(eye.setFromMatrixPosition(camera.matrixWorld));
      show(off < RIBBON_FAR[0] ? 0 : off < RIBBON_FAR[1] ? 1 : 2);
    };
  }
  scene.add(mesh);
  return { mesh, geo, base, lift };
}

/** Pale broken water for the riffles (#1000): flecks and short streaks along the flow on nothing, so the water's own colour shows between them. */
function foamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const size = canvas.width = canvas.height = 256;
  const g = context2d(canvas, 'the riffles');
  // 4 m to a repeat: crests 10 to 50 cm long and a few cm across, crooked and of all sizes, thick in some places and gone in others, with flecks of foam
  // between them. Rows of streaks all one size read as roof tiles (#1678).
  for (let i = 0; i < 1100; i++) {
    const [u, v] = [(i * 0.61803) % 1, (i * 0.7548 + (i % 13) * 0.031) % 1];
    const thick = 0.5 + 0.28 * Math.sin(Math.PI * 2 * (u + 2 * v)) + 0.22 * Math.sin(Math.PI * 2 * (3 * u - v) + 2);
    if (((i * 29) % 100) / 100 > thick) continue;
    const fleck = i % 3 === 0;
    const [rx, ry] = fleck ? [0.8 + (i % 4) * 0.4, 0.7 + (i % 3) * 0.3] : [3 + ((i * 13) % 14), 0.9 + ((i * 5) % 5) * 0.45];
    g.fillStyle = `rgba(255,255,255,${(fleck ? 0.55 : 0.4) + ((i * 11) % 7) * 0.07})`;
    const [x, y, turn] = [u * size, v * size, (((i * 17) % 11) - 5) * 0.05];
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (x + dx < -rx || x + dx > size + rx || y + dy < -rx || y + dy > size + rx) continue;
      g.beginPath();
      g.ellipse(x + dx, y + dy, rx, ry, turn, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * The small wood on the west flank: oaks of all sizes with bushes under them, trunks you can't ride through. And a few oaks standing in the
 * pasture's hedges, as old hedgerow trees do.
 */
function buildWood({ models, layout, heights, physics, RAPIER, random, anchors, scatter }: BuildContext, hill: Hill): void {
  // The oaks (dealt, then the hedgerow oaks along the pasture's far and side hedges) and the hazel and holly under them, as the placement list deals
  // them (hillPlaces.ts).
  const { oaks, bushes: under } = hillWoodDeal(layout.hill.wood, hill.pasture, layout.hill.hedgeOaks, random);
  const mats: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []];
  for (const { x, z, s, model, yaw } of oaks) {
    mats[model].push(matrixAt(x, heights.heightAt(x, z) - 0.15, z, yaw, s));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * s, HILL_OAK_TRUNK * s).setTranslation(x, heights.heightAt(x, z) + 2.5 * s, z));
    anchors.push({ x, y: heights.heightAt(x, z), z, r: HILL_OAK_TRUNK * s });
  }
  scatter.oaks(mats);

  // Hazel and holly under the oaks: the farm's bush, smaller.
  const bushSize = modelBounds(modelScene(models, 'bush')).getSize(new THREE.Vector3());
  const bushes = under.map(({ x, z, h, yaw }) => matrixAt(x, heights.heightAt(x, z) - 0.2, z, yaw, h / bushSize.y));
  scatter.bushes(models, bushes);
}

/** One gorse clump's geometry: seven lumps stuck together, nearly black-green with the odd yellow flower. */
export function gorseGeometry(random: () => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const colors: number[] = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + random();
    const r = k === 0 ? 0 : 0.3 + random() * 0.25;
    const geo = new THREE.IcosahedronGeometry(0.4 + random() * 0.2, 1);
    const g = geo.attributes.position;
    // Each lump's faces (three vertices at a time) all one colour: nearly black-green, the odd one yellow with flower.
    for (let i = 0; i < g.count; i += 3) {
      const flower = random() < 0.07;
      const v = random() * 0.04;
      const col = flower ? [0.78, 0.66, 0.08] : [0.07 + v, 0.13 + v, 0.05];
      for (let j = i; j < i + 3; j++) {
        const jitter = 0.85 + random() * 0.3;
        const lift = 0.45 + (k === 0 ? 0.25 : 0); // the middle lump stands taller
        pos.push(Math.cos(a) * r + g.getX(j) * jitter, lift + g.getY(j) * 1.1 * jitter, Math.sin(a) * r + g.getZ(j) * jitter);
        colors.push(...col);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A gorse clump's collider: a cylinder `radius` across and `halfHeight` half as tall, its middle `y` up from the ground. */
export interface GorseCollider { radius: number, halfHeight: number, y: number }

/** How far a clump is sunk into the ground, m. */
const GORSE_SINK = 0.1;

/**
 * A gorse clump's collider for its scale `s` and its stretches across (`wx`, `wz`), given the model's drawn box at scale 1 (#899): a cylinder
 * standing on the ground, as wide as the clump's mean half-width but for its spiky fringe and as tall as its top but for the shoots' tips, so you
 * bump off the clump you see and not a stump inside it (it was half the clump's width and height).
 */
export function gorseCollider(box: THREE.Box3, s: number, wx: number, wz: number): GorseCollider {
  const radius = (((box.max.x - box.min.x) / 2) * s * wx + ((box.max.z - box.min.z) / 2) * s * wz) / 2;
  const top = box.max.y * s - GORSE_SINK;
  return { radius: radius * 0.9, halfHeight: (top * 0.92) / 2, y: (top * 0.92) / 2 };
}

/**
 * Gorse: dense, dark, spiny clumps flecked with yellow flower, on the steep banks (hill.gorseAt). Each clump is a few lumps stuck together,
 * with a collider the size of the clump you see (#899), which you bump off rather than ride through.
 */
function buildGorse({ scene, heights, physics, RAPIER, random }: BuildContext, hill: Hill): void {
  const geo = gorseGeometry(random);
  geo.computeBoundingBox();
  const box = needs(geo.boundingBox, 'the gorse\'s box');
  const matrices: THREE.Matrix4[] = [];
  for (const { x, z, s, yaw, wx, wz } of gorseSpots(hill, random)) { // as the placement list deals them (hillPlaces.ts)
    const ground = heights.heightAt(x, z);
    matrices.push(matrixAt(x, ground - GORSE_SINK, z, yaw, s * wx, s, s * wz));
    const c = gorseCollider(box, s, wx, wz);
    physics.createCollider(RAPIER.ColliderDesc.cylinder(c.halfHeight, c.radius).setTranslation(x, ground + c.y, z));
  }
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  scene.add(tiledInstances(geo, material, matrices, { tileSize: MODEL_TILE, castShadow: true, name: 'gorse' }));
}

/** A plant of fronds: each frond a curved, tapering strip, each face twice (once each way round) so it lights the same from both sides. */
export function frondGeometry(random: () => number, fronds: number, length: number, width: number, droop: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const colors: number[] = [];
  for (let f = 0; f < fronds; f++) {
    const yaw = (f / fronds) * Math.PI * 2 + random() * 0.8;
    const lean = 0.5 + random() * 0.5;
    const len = length * (0.75 + random() * 0.5);
    const segs = 4;
    const pts: Array<{ x: number, y: number, z: number, sx: number, sz: number, t: number }> = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const out = len * t * lean;
      const up = len * (t * (1 - lean * 0.3) - droop * t * t);
      const w = width * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.08)) * (1 - t * 0.6);
      pts.push({ x: Math.cos(yaw) * out, y: up, z: Math.sin(yaw) * out, sx: -Math.sin(yaw) * w, sz: Math.cos(yaw) * w, t });
    }
    for (let i = 0; i < segs; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const v = [
        [a.x - a.sx, a.y, a.z - a.sz, a.t],
        [a.x + a.sx, a.y, a.z + a.sz, a.t],
        [b.x + b.sx, b.y, b.z + b.sz, b.t],
        [b.x - b.sx, b.y, b.z - b.sz, b.t],
      ];
      for (const tri of [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]]) {
        for (const k of tri) {
          pos.push(v[k][0], v[k][1], v[k][2]);
          const t = v[k][3];
          colors.push(0.2 + t * 0.12, 0.34 + t * 0.12, 0.1 + t * 0.04);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const normals = geo.getAttribute('normal');
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  return geo;
}

/** `list` without the ones in `trodden`, by their place in it. */
const grown = <T>(list: T[], trodden: Set<number>): T[] => list.filter((_, i) => !trodden.has(i));

/** Bracken in thick patches over the rough (hill.brackenAt), knee to waist high, some turning russet. No collider: you ride through it. */
function buildBracken({ scene, heights, random, drawDistance }: BuildContext, hill: Hill): void {
  const p = hill.pasture;
  const geo = frondGeometry(random, 4, 0.9, 0.16, 0.45);
  const count = 4500;
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const trodden = new Set<number>(); // on the ground worn round the moor gate: dealt like the rest, so those stand where they did, and left out (#1648)
  for (let tries = 0; matrices.length < count && tries < count * 12; tries++) {
    const x = p.minX + random() * (p.maxX - p.minX);
    const z = p.minZ + random() * (p.maxZ - p.minZ);
    if (random() > hill.brackenAt(x, z)) continue;
    const s = 0.7 + random() * 0.6;
    matrices.push(matrixAt(x, heights.heightAt(x, z) - 0.03, z, random() * 6.28, s, s * (0.8 + random() * 0.4), s));
    // Most green; some turning, the way it does from late summer.
    const turning = random() < 0.25;
    const col = new THREE.Color();
    if (turning) col.setHSL(0.07 + random() * 0.03, 0.5, 0.5);
    else col.setHSL(0.23 + random() * 0.04, 0.35 + random() * 0.15, 0.5 + random() * 0.15);
    colors.push(col);
    if (heights.gateWornAt(x, z) > 0.2) trodden.add(matrices.length - 1);
  }
  const material = snowPlant(new THREE.MeshLambertMaterial({ vertexColors: true })); // (every normal points up)
  scene.add(drawDistance.add(tiledInstances(geo, material, grown(matrices, trodden), { colors: grown(colors, trodden), name: 'bracken' }), 'roughDistance'));
}

/** Tussocks of long, coarse grass all over the pasture, the two fields beside the lane and along the lane's banks: rough grazing, never mown. */
function buildTussocks({ scene, heights, random, drawDistance, layout }: BuildContext, hill: Hill): void {
  const geo = frondGeometry(random, 9, 0.38, 0.025, 0.55);
  const ruts = laneRuts(rutSeedOf(layout), hill);
  const count = 20000;
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const trodden = new Set<number>();
  // Where they grow and how thick (the fields beside the lane are grazed a little closer).
  const areas: Array<{ r: Hill['laneRect'], k: number, lane?: boolean, in: (x: number, z: number) => boolean }> = [
    { r: hill.laneRect, k: 1, lane: true, in: (x, z) => hill.inLane(x, z) }, { r: hill.pasture, k: 1, in: (x, z) => hill.inPasture(x, z) },
  ];
  if (hill.west) {
    if (!hill.east) throw new TypeError('the hill has a west field but no east one'); // reading its size threw
    areas.push({ r: hill.west, k: 0.5, in: (x, z) => hill.inWest(x, z) }, { r: hill.east, k: 0.5, in: (x, z) => hill.inEast(x, z) });
  }
  const weights = areas.map((a) => (a.r.maxX - a.r.minX) * (a.r.maxZ - a.r.minZ) * a.k);
  const total = weights.reduce((a, b) => a + b, 0);
  for (let tries = 0; matrices.length < count && tries < count * 4; tries++) {
    let pick = random() * total;
    let i = 0;
    while (i < areas.length - 1 && pick > weights[i]) pick -= weights[i++];
    const { r, lane: inLane, in: inside } = areas[i];
    const x = r.minX + random() * (r.maxX - r.minX);
    const z = r.minZ + random() * (r.maxZ - r.minZ);
    // On the ground worn round the moor gate (#1648) one is still dealt, so the rest stand where they did, and left out at the end.
    const worn = heights.gateWornAt(x, z) > 0.2;
    if (!inside(x, z) || heights.puddleAt(x, z) > 0 || (!worn && heights.mudAt(x, z) > 0.2) || hill.inWood(x, z, 2) || hill.nearHut(x, z)) continue;
    // In the lane, on the banks and up the middle between the wheel tracks, not in them: where the farm dealt them (#833).
    if (inLane && inLaneRut(ruts, hill, x, z)) continue;
    const s = 0.7 + random() * 0.8;
    matrices.push(matrixAt(x, heights.heightAt(x, z) - 0.02, z, random() * 6.28, s, s * (0.7 + random() * 0.7), s));
    colors.push(new THREE.Color().setHSL(0.15 + random() * 0.07, 0.3 + random() * 0.2, 0.7 + random() * 0.3));
    if (worn) trodden.add(matrices.length - 1);
  }
  const material = snowPlant(new THREE.MeshLambertMaterial({ vertexColors: true })); // (every normal points up)
  scene.add(drawDistance.add(tiledInstances(geo, material, grown(matrices, trodden), { colors: grown(colors, trodden), name: 'tussocks' }), 'roughDistance'));
}

/** How much of the slope of falling water its light is taken from. */
const WATER_TILT = 0.3;

/** What a pond's old plain reeds took to make (`frondGeometry`), and a clump of its reeds now as the kit takes it. */
export const OLD_POND_REED_DRAWS = 18;
export const POND_REED = { height: 1.55, blades: 5, seeds: 0.2, dead: 0 } as const;

/**
 * A pond: its water a fan out to the edge of where the dished ground holds it, level, and reeds standing round the shore. `source` is the
 * hill or the wood (its `pond` and `waterAt`); `keepClear(x, z)` says where reeds mustn't grow (the way down to drink).
 */
export function buildPond(
  { scene, heights, random, drawDistance }: Pick<BuildContext, 'scene' | 'heights' | 'random' | 'drawDistance'>,
  source: { pond: Pick<HillPond, 'x' | 'z' | 'rx' | 'rz' | 'water'> | null | undefined, waterAt(x: number, z: number): number },
  keepClear: (x: number, z: number) => boolean,
  { reeds: withReeds = true }: { reeds?: boolean } = {},
): void {
  const hill = source;
  const pond = hill.pond;
  if (!pond) throw new TypeError('no pond to build'); // reading where it is threw
  const level = heights.heightAt(pond.x, pond.z) + pond.water;
  const pos = [pond.x, level, pond.z];
  const index: number[] = [];
  const edge: number[] = [];
  const steps = 48;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    // March out along this bearing to where the water runs out.
    let r = 0;
    while (r < 1.3 && hill.waterAt(pond.x + Math.cos(a) * r * pond.rx, pond.z + Math.sin(a) * r * pond.rz) > 0.05) r += 0.02;
    edge.push(r);
    pos.push(pond.x + Math.cos(a) * r * 0.97 * pond.rx, level, pond.z + Math.sin(a) * r * 0.97 * pond.rz);
  }
  for (let i = 0; i < steps; i++) index.push(0, 1 + ((i + 1) % steps), 1 + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.setAttribute('water', fanWater(pos.map((v, i) => (i % 3 === 2 ? v - pond.z : v)), Math.min(pond.rx, pond.rz), pond.water));
  const mesh = new THREE.Mesh(geo, waterMaterial({ still: true }));
  mesh.renderOrder = WATER_ORDER.water;
  mesh.receiveShadow = true;
  mesh.name = 'pond';
  scene.add(mesh);

  // Reeds: tall, stiff clumps just in and just out of the water's edge, thinner on the track's side so there is a way down to drink.
  skipDraws(random, OLD_POND_REED_DRAWS); // its old fronds', so the clumps stand where they did
  const ground = drawnGround((x, z) => heights.heightAt(x, z));
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  for (let tries = 0; matrices.length < 260 && tries < 4000; tries++) {
    const i = Math.floor(random() * steps);
    const a = (i / steps) * Math.PI * 2;
    const r = edge[i] * (0.9 + random() * 0.45);
    const x = pond.x + Math.cos(a) * r * pond.rx;
    const z = pond.z + Math.sin(a) * r * pond.rz;
    if (keepClear(x, z)) continue;
    const s = 0.8 + random() * 0.6;
    const [yaw, tall] = [random() * 6.28, s * (0.8 + random() * 0.6)];
    matrices.push(seatOnSlope(ground, { x, z, yaw, s, tall, reach: 0.16 }));
    colors.push(new THREE.Color().setHSL(0.17 + random() * 0.05, 0.1 + random() * 0.15, 0.72 + random() * 0.2)); // over the reed's own colours
  }
  // The Old Pit's pond has the river's textured reeds, rushes and sedge instead (#1003, quarryProps.ts): its plain clumps are still dealt, so
  // everything the pit draws after them stands where it did, but not drawn.
  if (!withReeds) return;
  // The river's reed (#1680), a smaller clump of it, as there are 260 here: no more triangles than the plain fronds it takes the place of.
  const reeds = reedModel(streamFor('pondReeds'), POND_REED);
  const material = snowPlant(frostReeds(litFromAbove(plantMaterial()))); // white with the frost (#248)
  scene.add(drawDistance.add(placeInNumbers({ geometry: reeds, material }, matrices, { colors, name: 'reeds' }), 'roughDistance'));
}

/** Oaks round the pond with hazel under them: the farm's own oaks, trunks you cannot ride through. */
function buildMeadowTrees({ models, layout, heights, physics, RAPIER, random, anchors, scatter }: BuildContext): void {
  const west = layout.hill.paddocks.west;
  const mats: [THREE.Matrix4[], THREE.Matrix4[]] = [[], []];
  for (const [x, z] of west.trees) {
    const s = MEADOW_OAK.min + random() * MEADOW_OAK.span; // the placement list takes the largest (hillPlaces.ts)
    mats[random() < 0.5 ? 0 : 1].push(matrixAt(x, heights.heightAt(x, z) - 0.15, z, random() * Math.PI * 2, s));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(2.5 * s, HILL_OAK_TRUNK * s).setTranslation(x, heights.heightAt(x, z) + 2.5 * s, z));
    anchors.push({ x, y: heights.heightAt(x, z), z, r: 0.32 * s });
  }
  scatter.oaks(mats);
  const bushSize = modelBounds(modelScene(models, 'bush')).getSize(new THREE.Vector3());
  const bushes: THREE.Matrix4[] = [];
  for (const [tx, tz] of west.trees) {
    if (random() < 0.4) continue;
    const x = tx + (random() - 0.5) * 6;
    const z = tz + (random() - 0.5) * 6;
    bushes.push(matrixAt(x, heights.heightAt(x, z) - 0.2, z, random() * Math.PI * 2, (1.4 + random() * 1.2) / bushSize.y));
  }
  scatter.bushes(models, bushes);
}

/**
 * The drystone wall across the sheep field (layout.hill.paddocks.east.wall): three courses of grey stones and a capping row, a gap in it, a collider
 * along each side. The stones are in tiles (`MODEL_TILE`) and a plain grey strip stands for each tile far off; returns the swap between them
 * (hedgeFar.ts, "Hedges and walls far away (#667)"), or null with no wall.
 */
function buildWall({ scene, layout, heights, fixedBox, random }: BuildContext): HedgeSwap | null {
  const w = layout.hill.paddocks.east.wall;
  if (!w) return null;
  const spans: Array<[number, number]> = [[w.from, w.gap.at - w.gap.half], [w.gap.at + w.gap.half, w.to]];
  const stones: THREE.Matrix4[] = [];
  for (const [a, b] of spans) {
    for (let x = a; x < b; x += 0.45 + random() * 0.15) {
      const ground = heights.heightAt(x, w.z);
      for (let course = 0; course < 3; course++) {
        const y = ground + 0.18 + course * 0.28;
        stones.push(matrixAt(x + (random() - 0.5) * 0.1, y, w.z + (random() - 0.5) * 0.12, random() * 0.3, 0.3 + random() * 0.12, 0.15 + random() * 0.05, 0.22 + random() * 0.06));
      }
      // The top: flat capstones, set on edge now and then.
      stones.push(matrixAt(x, ground + w.height - 0.02, w.z, (random() - 0.5) * 0.4, 0.34 + random() * 0.1, 0.12 + random() * 0.08, 0.26));
    }
    // A collider a few metres at a time, following the ground.
    const pieces = Math.max(1, Math.ceil((b - a) / 3));
    for (let k = 0; k < pieces; k++) {
      const pa = a + ((b - a) * k) / pieces;
      const pb = a + ((b - a) * (k + 1)) / pieces;
      let top = -Infinity;
      for (let x = pa; x <= pb + 1e-6; x += 1) top = Math.max(top, heights.heightAt(x, w.z));
      fixedBox((pa + pb) / 2, top + w.height / 2 - 0.2, w.z, (pb - pa) / 2, w.height / 2 + 0.2, 0.25);
    }
  }
  const col = new THREE.Color();
  const colors = stones.map(() => col.clone().setHSL(0.1 + random() * 0.05, 0.05 + random() * 0.08, 0.2 + random() * 0.14)); // the material is lit white, so this reads as weathered grey
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const near = tiledInstances(new THREE.IcosahedronGeometry(1, 0), material, stones, {
    colors, tileSize: MODEL_TILE, castShadow: true, name: 'drystone wall',
  });
  const far = buildFarHedges(wallFarPieces(near, spans, { z: w.z, height: w.height, width: WALL_WIDTH, groundAt: (x: number, z: number) => heights.heightAt(x, z) }), { name: 'drystone wall far' });
  scene.add(near, far);
  return new HedgeSwap(near, far);
}

/** Thorn bushes in the sheep field: the farm's bush, big, with a trunk's worth of collider. */
function buildThorns({ models, layout, heights, physics, RAPIER, random, scatter }: BuildContext): void {
  const bushSize = modelBounds(modelScene(models, 'bush')).getSize(new THREE.Vector3());
  const mats: THREE.Matrix4[] = [];
  for (const [x, z] of layout.hill.paddocks.east.thorns) {
    const h = THORN.min + random() * THORN.span; // the placement list takes the largest (hillPlaces.ts)
    const y = heights.heightAt(x, z);
    mats.push(matrixAt(x, y - 0.25, z, random() * Math.PI * 2, h / bushSize.y));
    physics.createCollider(RAPIER.ColliderDesc.cylinder(h * 0.4, h * THORN.trunk).setTranslation(x, y + h * 0.4, z));
  }
  scatter.bushes(models, mats, { castShadow: true }); // standing on their own in the field, so they cast
}

/**
 * One field stone (#899) of `shape` from the nature kit, at `detail`, sized to `size` ([across, up, along] m, its foot sunk `sink` into the ground),
 * turned by `yaw` and stood at `at` in its group's frame: a geometry to merge with the rest of a pile.
 */
function fieldStone(random: () => number, shape: StoneShape, detail: number, size: readonly number[], at: readonly number[], yaw: number, sink: number): THREE.BufferGeometry {
  const geo = rockGeometry(random, detail, shape);
  geo.computeBoundingBox();
  const b = needs(geo.boundingBox, 'a stone\'s box');
  const scale = new THREE.Vector3((size[0] ?? 1) / (b.max.x - b.min.x), (size[1] ?? 1) / (b.max.y - b.min.y), (size[2] ?? 1) / (b.max.z - b.min.z));
  geo.translate(-(b.max.x + b.min.x) / 2, -b.min.y, -(b.max.z + b.min.z) / 2);
  geo.scale(scale.x, scale.y, scale.z);
  layStoneUvs(geo, (at[0] ?? 0) + (at[2] ?? 0) * 1.7);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(at[0] ?? 0, (at[1] ?? 0) - sink, at[2] ?? 0), q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

/** The cairn's courses, foot to top (#899): how many stones, how far out from its middle, how big each is, and how high its foot sits. */
const CAIRN_COURSES = [
  { n: 5, r: 0.36, size: [0.5, 0.3, 0.42], y: 0 },
  { n: 4, r: 0.24, size: [0.44, 0.26, 0.36], y: 0.22 },
  { n: 3, r: 0.14, size: [0.36, 0.22, 0.3], y: 0.42 },
  { n: 2, r: 0.07, size: [0.3, 0.2, 0.26], y: 0.6 },
  { n: 1, r: 0, size: [0.2, 0.32, 0.18], y: 0.76 },
];

/**
 * The flat rock at the top of the pasture (layout.hill.viewpoint) where the girls sit with the flask, and the cairn beside it (#899): field stones
 * from the nature kit, the seat a broad slab whose top is at `height` with two smaller stones by it, and the cairn a pile of fifteen stones of the
 * four shapes laid in courses to a standing top stone, all in one mesh of the field stones' material, from a stream of their own.
 */
function buildViewpoint({ scene, layout, heights, physics, RAPIER }: BuildContext): void {
  const v = layout.hill.viewpoint;
  if (!v) return;
  const random = streamFor('flaskRock');
  const ground = heights.heightAt(v.x, v.z);
  const group = new THREE.Group();
  group.name = 'viewpoint';
  group.position.set(v.x, ground, v.z);
  group.rotation.y = v.yaw;
  // The seat: a broad slab (sitSpots.ts ROCK is the shape she sits on), its foot sunk 10 cm in the turf; and two smaller stones by it.
  const parts = [
    fieldStone(random, 'slab', 3, [1.5, v.height + 0.1, 1.0], [0, 0, 0], 0.1, 0.1),
    fieldStone(random, 'block', 1, [0.7, 0.3, 0.6], [0.95, 0, 0.15], 0.6, 0.08),
    fieldStone(random, 'boulder', 1, [0.56, 0.24, 0.5], [-0.9, 0, -0.2], 2.1, 0.08),
  ];
  // The cairn on its own patch of ground, on the knoll's slope.
  const cairn = cairnAt(v);
  const rise = heights.heightAt(cairn.x, cairn.z) - ground;
  CAIRN_COURSES.forEach((course, layer) => {
    for (let k = 0; k < course.n; k++) {
      const a = (k / course.n) * Math.PI * 2 + layer * 0.6 + random() * 0.4;
      const grow = 0.85 + random() * 0.3;
      const shape = layer === CAIRN_COURSES.length - 1 ? 'block' : (STONE_SHAPE_NAMES[(k + layer * 2) % STONE_SHAPE_NAMES.length] ?? 'slab');
      const size = course.size.map((s, i) => s * (i === 1 ? 1 : grow));
      const at = [cairn.local.x + Math.cos(a) * course.r, rise + course.y, cairn.local.z + Math.sin(a) * course.r];
      parts.push(fieldStone(random, shape, 1, size, at, a + Math.PI / 2 + (random() - 0.5) * 0.6, layer ? 0.06 : 0.1));
    }
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts), fieldStoneMaterial());
  mesh.name = 'flaskRock';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  scene.add(group);
  physics.createCollider(RAPIER.ColliderDesc.cuboid(FLASK_SEAT.hx, v.height / 2, FLASK_SEAT.hz).setTranslation(v.x, ground + v.height / 2, v.z).setRotation({ x: 0, y: Math.sin(v.yaw / 2), z: 0, w: Math.cos(v.yaw / 2) }));
  physics.createCollider(RAPIER.ColliderDesc.cylinder(CAIRN.height / 2, CAIRN.r * 0.9).setTranslation(cairn.x, ground + rise + CAIRN.height / 2, cairn.z));
}
