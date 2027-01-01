// The one road mesh builder (#664): what every road laid over the ground is made of. A road is drawn from its points (world/roads.ts): a strip of
// carriageway in the road's tarmac, its markings laid on it as decals, and a kerb or a worn verge edge. The lane, the village's street and its
// pavements all come through here, and so will Back Lane and the A-road.
//
// A road with `draw: 'ground'` (the farm road) is not a mesh: it is painted into the ground (world/groundTexture.js) so the mud, the rain, the
// frost and the snow that lie on the ground lie on it. It is still drawn from the same road data, and the same tarmac look.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dashes, bayCurve, BAY_TAPER, type RoadPoint, type Road, type RoadNetwork } from './roads.ts';
import { mouthPoint, mouthDistance, mouthLift, mouthCrown, mouthReach, mouthRows, mouthKerbs, kerbBacking, giveWaySlabs, triangleSlabs, approachSlabs, MOUTH_COLS, type RoadMouth, type PaintSlab } from './roadMouth.ts';
import { canvasTexture, paintPixels } from './outbuildingProps.ts';
import { paletteMaterial } from './kits/palette.ts';
import { chippingGeometry } from './kits/nature.ts';
import { roadGritMaterial } from './kits/stone.ts';
import { paintTone, layRepairs } from './roadRepairs.ts';
import type { RoadWear } from './roadWear.ts';
import { streamFor } from './propStreams.ts';
import { context2d } from '../core/pageElement.ts';

/** A point of a run of road: where it is and which way it runs, and how far along where it says. */
export type RunPoint = RoadPoint & { s?: number };

/** A run of points to lay a strip along, and the ground it lies on. */
export interface RoadRun { samples: readonly RunPoint[]; heights: { heightAt(x: number, z: number): number } }

/** A crowned road's camber: `height` m up in the middle, nothing `half` m out. */
export interface Crown { height: number; half: number }

/** A mark of paint on a road: `len` m along it about `s`, from offset `a` to `b` across. */
export interface RoadMark { s: number; len: number; a: number; b: number }

/** A bellmouth: `width` m wider at its mouth, easing out over `length` samples. */
interface Flare { width: number; length: number }

/** Which of a run's samples a strip or a kerb leaves out. */
type Skip = ((p: RunPoint, i: number) => boolean | null) | null;

/** What a road drawn as a mesh reads of it (world/roads.ts, with what the caller adds: its edge breaks, lay-bys and grass strip). */
export interface MeshRoad {
  samples: RunPoint[];
  halfWidth: number;
  lift?: number;
  camber?: number;
  bellmouth?: Flare | null;
  mouth?: RoadMouth | null;
  farMouth?: RoadMouth | null; // at its other end, for a road with a mouth at each
  junctions?: { end: string }[];
  markings: { centre?: string, edge?: boolean, giveWay?: boolean | string, giveWayAt?: number, giveWayDash?: number[], triangle?: boolean, dashFrom?: number, warning?: number };
  dash?: number[];
  lineWidth?: number;
  edgeBreaks?: { s: number, half: number, across?: number }[]; // `across`, the sign of roadStrip's offsets, where only that side's line stops
  gap?: { from: number, to: number } | null; // samples between which its own surface stops, for a ford's bed laid in it edge to edge
  strip?: { half?: number, rects?: number[][], texture?: THREE.Texture, bare?: { from: number, to: number }[] } | null; // `bare`: the samples it doesn't grow between, under a word on the road
  bays?: { s: number, length: number, side: number, bay: number }[];
  layBys?: { s: number, length: number, side: number, width: number }[];
}

/** How a tarmac is drawn: see tarmacPixels. */
export interface TarmacLook { size?: number; seed?: number; patches?: number; base?: number[]; bands?: number; crumble?: number }

/**
 * The tarmac as pixels, `size` square RGBA: speckle, a darker band down each wheel track, a pale gritty edge, and `patches` repairs (darker or paler
 * rectangles, a few cm of crack at their sides). Seeded, so a road looks the same every time. Pure, so it can be tested; roadTexture() puts it on a canvas.
 */
export function tarmacPixels({ size = 128, seed = 99, patches = 0, base = [0x43, 0x44, 0x46], bands = 0, crumble = 0 }: TarmacLook = {}): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);
  let s = seed;
  const rand = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = (rand() - 0.5) * 26;
      const u = x / size;
      const track = Math.exp(-(((u - 0.27) / 0.09) ** 2)) + Math.exp(-(((u - 0.73) / 0.09) ** 2)); // the wheel tracks, worn darker
      const edge = Math.max(0, 1 - Math.min(u, 1 - u) / 0.06) * 14; // the edges, paler and gritty
      const k = n - track * 9 + edge;
      const i = (y * size + x) * 4;
      data[i] = base[0] + k;
      data[i + 1] = base[1] + k;
      data[i + 2] = base[2] + k;
      data[i + 3] = 255;
    }
  }
  // Repairs: a rectangle across the middle of the road laid a shade off the surface round it, with a dark seam round its edge.
  for (let p = 0; p < patches; p++) {
    const w = Math.floor(size * (0.3 + rand() * 0.35));
    const h = Math.floor(size * (0.08 + rand() * 0.18));
    const x0 = Math.floor(size * 0.12 + rand() * (size * 0.76 - w));
    const y0 = Math.floor(rand() * (size - h));
    const shade = (rand() < 0.5 ? -1 : 1) * (7 + rand() * 7);
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const seam = x === x0 || x === x0 + w - 1 || y === y0 || y === y0 + h - 1;
        const i = (y * size + x) * 4;
        for (let c = 0; c < 3; c++) data[i + c] += seam ? -16 : shade;
      }
    }
  }
  // Tar bands: thin dark seams across the road where cracks were sealed, one a little off square. Crumbling edges: the verge's green and grit creeping in
  // along each side in irregular bites up to `crumble` of the width. Both draw after the rest, so a road that has neither is the same pixels.
  for (let b = 0; b < bands; b++) {
    const y0 = Math.floor(rand() * size);
    const lean = (rand() - 0.5) * 0.12;
    for (let x = 0; x < size; x++) {
      const y = (y0 + Math.round(x * lean) + size) % size;
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] -= 22;
    }
  }
  if (crumble > 0) {
    for (let y = 0; y < size; y++) {
      for (const side of [0, 1]) {
        const bite = Math.floor(rand() * rand() * crumble * size);
        for (let k = 0; k < bite; k++) {
          const x = side ? size - 1 - k : k;
          const i = (y * size + x) * 4;
          data[i] = 0x4a + rand() * 14;
          data[i + 1] = 0x52 + rand() * 18;
          data[i + 2] = 0x38 + rand() * 10;
        }
      }
    }
  }
  return data;
}

/**
 * Gravel and mud washed out across a gateway onto the road, `size` square RGBA: grey and brown grit over churned mud, darker in ruts, its edges fading to
 * nothing in noise so it lies on the ground without a border. Seeded, pure.
 */
export function washPixels({ size = 64, seed = 21 }: { size?: number, seed?: number } = {}): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);
  let s = seed;
  const rand = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const edge = Math.min(u, 1 - u, v, 1 - v) * 2; // 0 at the border, 1 in the middle
      const rut = Math.exp(-(((u - 0.3) / 0.07) ** 2)) + Math.exp(-(((u - 0.7) / 0.07) ** 2));
      const grit = rand();
      const i = (y * size + x) * 4;
      const mud = 0.55 + rut * 0.3 - grit * 0.15;
      data[i] = grit > 0.82 ? 150 : 92 * mud + 20;
      data[i + 1] = grit > 0.82 ? 146 : 76 * mud + 18;
      data[i + 2] = grit > 0.82 ? 138 : 58 * mud + 12;
      data[i + 3] = Math.max(0, Math.min(255, (edge * 3.2 - 0.35 - rand() * 0.55) * 255));
    }
  }
  return data;
}

/** The wash as a canvas: see washPixels (painted a pixel at a time, as it is small and made once for each gate). */
export function washTexture(opts: { size?: number, seed?: number } = {}): THREE.CanvasTexture {
  const size = opts.size ?? 64;
  return canvasTexture(size, size, (ctx) => {
    const px = washPixels({ ...opts, size });
    for (let i = 0; i < size * size; i++) {
      ctx.fillStyle = `rgba(${px[i * 4]},${px[i * 4 + 1]},${px[i * 4 + 2]},${px[i * 4 + 3] / 255})`;
      ctx.fillRect(i % size, Math.floor(i / size), 1, 1);
    }
  });
}

/** The grass strip down the middle of a little-used lane as pixels, `size` square RGBA: blades in two greens with the odd bare grit fleck. Seeded, pure. */
export function grassStripPixels({ size = 64, seed = 7 }: { size?: number, seed?: number } = {}): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);
  let s = seed;
  const rand = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < size * size; i++) {
    const t = rand();
    const grit = rand() < 0.04;
    data[i * 4] = grit ? 0x70 : 0x3a + t * 26;
    data[i * 4 + 1] = grit ? 0x6a : 0x54 + t * 34;
    data[i * 4 + 2] = grit ? 0x5a : 0x26 + t * 16;
    data[i * 4 + 3] = 255;
  }
  return data;
}

/** The grass strip as a canvas: see grassStripPixels. */
export function grassStripTexture(opts: { size?: number, seed?: number } = {}): HTMLCanvasElement {
  const size = opts.size ?? 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = context2d(c, 'The grass strip');
  paintPixels(g, size, size, (data) => data.set(grassStripPixels({ ...opts, size })));
  return c;
}

/** The tarmac as a canvas (the textures of the lane and the village street): see tarmacPixels. */
export function roadTexture(opts: TarmacLook = {}): HTMLCanvasElement {
  const size = opts.size ?? 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = context2d(c, 'The tarmac');
  const img = g.createImageData(size, size);
  img.data.set(tarmacPixels({ ...opts, size }));
  g.putImageData(img, 0, 0);
  return c;
}

export { dashes };

/** How much a crowned road is raised `o` m from its middle (a parabola: `height` at the middle, nothing at `half`). */
export const crownAt = (crown: Crown, o: number): number => (Math.abs(o) >= crown.half ? 0 : crown.height * (1 - (o / crown.half) ** 2));

/**
 * A point on a run of samples `s` along (in samples, about metres): where it is and which way it runs. `samples` are { x, z, tx, tz }.
 */
export function pointOn(samples: readonly RoadPoint[], s: number): RoadPoint {
  const i = Math.max(0, Math.min(samples.length - 2, Math.floor(s)));
  const f = s - i;
  const a = samples[i];
  const b = samples[i + 1];
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, tx: a.tx + (b.tx - a.tx) * f, tz: a.tz + (b.tz - a.tz) * f };
}

/**
 * A strip along a run of `samples` ({ x, z, tx, tz }) from offset `a` to `b` across (positive is the right of the way it runs, looking along it
 * with z towards you), lying `lift` m over the ground (`heights.heightAt`), `cols` points across. The meshes come back (the caller adds them).
 *   from, to   the sample range it covers; `skip(p, i)` drops samples (a gap for a car park's mouth)
 *   uv         texture repeats across, from `uvFrom` (a patch that shows the texture's middle, not its pale edge)
 *   crown      { height, half }: the road's camber, raised `height` m in the middle and falling to nothing `half` m out each side
 */
export function roadStrip(
  { samples, heights }: RoadRun, a: number, b: number, lift: number, material: THREE.Material,
  { from = 0, to = Infinity, skip = null, uv = 1, uvFrom = 0, cols = 5, crown = null, along = 4 }: {
    along?: number, from?: number, to?: number, skip?: Skip, uv?: number, uvFrom?: number, cols?: number, crown?: Crown | null,
  } = {},
): THREE.Mesh[] {
  const runs: number[][] = [];
  let run: number[] | null = null;
  samples.forEach((p, i) => {
    const ok = i >= from && i <= to && !(skip && skip(p, i));
    if (ok) (run ??= []).push(i);
    else if (run) {
      runs.push(run);
      run = null;
    }
  });
  if (run) runs.push(run);
  const meshes: THREE.Mesh[] = [];
  for (const r of runs) {
    if (r.length < 2) continue;
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    r.forEach((i, k) => {
      const p = samples[i];
      const nx = -p.tz;
      const nz = p.tx;
      for (let c = 0; c < cols; c++) {
        const t = c / (cols - 1);
        const o = a + (b - a) * t;
        const x = p.x + nx * o;
        const z = p.z + nz * o;
        pos.push(x, heights.heightAt(x, z) + lift + (crown ? crownAt(crown, o) : 0), z);
        uvs.push(uvFrom + t * uv, i / along); // `along` samples to a length of its texture
      }
      if (k > 0) {
        for (let c = 0; c < cols - 1; c++) {
          const i0 = (k - 1) * cols + c;
          const i1 = k * cols + c;
          idx.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    m.userData.keep = true; // it follows the ground: merging would only bake what it is
    m.frustumCulled = false;
    meshes.push(m);
  }
  return meshes;
}

/**
 * Paint on a road, laid on the ground like the road itself and merged into one mesh: each mark is { s, len, a, b }, `len` m along the road about
 * sample position `s` and from offset `a` to `b` across. Null for no marks.
 */
export function paintMarks({ samples, heights }: RoadRun, marks: readonly RoadMark[], material: THREE.Material, lift: number, crown: Crown | null = null): THREE.Mesh | null {
  if (!marks.length) return null;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const m of marks) {
    const base = pos.length / 3;
    const [from, to] = [m.s - m.len / 2, m.s + m.len / 2];
    // Over a rise it is cut at each of the road's own samples, so it lies on the tarmac all the way: laid straight from end to end it went under and left only a stub showing.
    const groundAt = (s: number): number => { const p = pointOn(samples, s); return heights.heightAt(p.x, p.z); };
    const [low, high] = [groundAt(from), groundAt(to)];
    const between = samples.map((p) => p.s ?? NaN).filter((s) => s > from + 0.05 && s < to - 0.05);
    const cuts = [from, ...(between.some((s) => groundAt(s) - low - (high - low) * ((s - from) / m.len) > 0.01) ? between : []), to];
    for (const along of cuts) {
      const p = pointOn(samples, along);
      for (const o of [m.a, m.b]) {
        const x = p.x - p.tz * o;
        const z = p.z + p.tx * o;
        pos.push(x, heights.heightAt(x, z) + lift + (crown ? crownAt(crown, o) : 0), z);
      }
    }
    for (let k = base; k < base + (cuts.length - 1) * 2; k += 2) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.userData.keep = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** A vertical face along a run of samples at offset `off`, from `y0` to `y1` over the ground: a kerb. `from`, `skip` as for roadStrip. */
export function kerbFace(
  { samples, heights }: RoadRun, off: number, y0: number, y1: number, material: THREE.Material, { from = 0, skip = null }: { from?: number, skip?: Skip } = {},
): THREE.Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  let n = 0;
  samples.forEach((p, i) => {
    if (i < from || (skip && skip(p, i))) {
      n = 0;
      return;
    }
    const x = p.x + -p.tz * off;
    const z = p.z + p.tx * off;
    const g = heights.heightAt(x, z);
    // Twice, a pair for the face each way: with one pair for both, their normals cancelled out and the kerb was lit in patches or black (#1531).
    pos.push(x, g + y0, z, x, g + y1, z, x, g + y0, z, x, g + y1, z);
    if (n > 0) {
      const a = pos.length / 3 - 8;
      idx.push(a, a + 1, a + 4, a + 4, a + 1, a + 5, a + 6, a + 3, a + 2, a + 7, a + 3, a + 6);
    }
    n++;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.userData.keep = true;
  m.frustumCulled = false;
  return m;
}

/** A strip laid in several runs as the one mesh, so its gaps cost no draw call. */
function asOne(runs: THREE.Mesh[]): THREE.Mesh[] {
  const [first, ...rest] = runs;
  if (rest.length) first.geometry = mergeGeometries(runs.map((m) => m.geometry), false);
  return runs.slice(0, 1);
}

const POLY = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };

/**
 * A road with `draw: 'mesh'` from the network (world/roads.ts) laid over the ground: its carriageway in the tarmac texture, `lift` m up, and its
 * centre line as dashes (`markings.centre: 'dashed'`, `dash: [on, off]`) and edge lines (`markings.edge`). A road with a kerb has its pavements and kerb built by its own set piece
 * (the village), through roadStrip and kerbFace above. Adds the meshes to `scene` and returns them.
 */
export function buildRoadMesh(
  { scene, road, points, heights, texture, joining = [], mouths = [], wear = null }: {
    scene: THREE.Object3D, road: MeshRoad | null | undefined, points?: RunPoint[] | null, heights: RoadRun['heights'], texture: THREE.Texture, joining?: readonly JoiningGiveWay[],
    mouths?: ReadonlyArray<{ from: number, to: number, side: number, reach: readonly [number, number] }>, // where side roads laid as meshes open onto it: metres along it, and how far in and out its edge is patched
    wear?: RoadWear | null, // how it has worn along its length, and its repairs (roadWear.ts, #1758)
  },
): THREE.Mesh[] {
  if (!road) throw new TypeError('no road to draw'); // reading it threw
  const run = points ?? road.samples;
  const ctx = { samples: run, heights };
  const meshes: THREE.Mesh[] = [];
  const lift = road.lift ?? 0.07;
  const crown = road.camber ? { height: road.camber, half: road.halfWidth } : null;
  const body = new THREE.MeshStandardMaterial({ map: texture, color: 0xffffff, roughness: 0.92, vertexColors: !!wear, ...POLY });
  const bell = road.bellmouth ?? null;
  const junctionEnds = road.junctions ?? [];
  const bellEnd = bell ? (junctionEnds[0]?.end ?? 'start') : null;
  // The carriageway. A road with a mouth onto another (roadMouth.ts, #1531) is laid from there: the end that is the junction is the start of `run` or, for a
  // road that ends on another, its reverse.
  const gap = road.gap;
  const inGap = (_p: RunPoint, i: number): boolean => !!gap && i > gap.from && i < gap.to;
  const mouth = (bell && road.mouth) || null;
  const fromMouth = mouth && bellEnd === 'end' ? reversed(run) : run;
  const far = (mouth && road.farMouth) || null; // and a road with one at each end (Back Lane, #1756), from there to there
  if (mouth) meshes.push(mouthedStrip({ samples: fromMouth, heights }, mouth, lift, body, crown, { far, skip: inGap, kerbed: true }));
  else meshes.push(...asOne(roadStrip(ctx, -road.halfWidth, road.halfWidth, lift, body, { crown, skip: inGap, cols: wear?.cols ?? 5 })));
  // The road's edge patched across a joining road's mouth (`joining`'s `mouth`, #1475): a strip of its own tarmac let in over the edge and a little
  // past it, a hair over the carriageway, so no seam of the ground shows where the two meet. In the carriageway's mesh, so no draw call of its own.
  const patches = joining.flatMap((j) => (j.mouth ? roadStrip(ctx, ...edgePatch(road.halfWidth, j.mouth.side), lift + 0.004, body, { from: j.mouth.from, to: j.mouth.to, cols: 3, uv: (MOUTH_PATCH[0] + MOUTH_PATCH[1]) / (2 * road.halfWidth), uvFrom: 0.4, crown }) : []));
  // The same across a side road that is a mesh itself (the A-road's junctions, #1532), whose own paint keeps closer: a patch no further out than `reach` says.
  // It shows the tarmac just inside its inner side, mirrored, so the texture runs on over that side without a seam and its crumbled edge is left out.
  for (const { from, to, side, reach } of mouths) {
    const near = run.map((p, i) => (Math.abs((p.s ?? i) - (from + to) / 2) <= (to - from) / 2 ? i : -1)).filter((i) => i >= 0);
    if (!near.length) continue;
    const [first, last] = [Math.max(0, near[0] - 1), Math.min(run.length - 1, near[near.length - 1] + 1)]; // a length more at each end, for it to come in over
    const [a, b] = edgePatch(road.halfWidth, side, reach);
    const u = (o: number): number => (o + road.halfWidth) / (2 * road.halfWidth); // the carriageway's own texture at an offset
    const inner = side > 0 ? a : b;
    const laid = roadStrip(ctx, a, b, lift + 0.004, body, { from: first, to: last, cols: 3, uv: (a - b) / (2 * road.halfWidth), uvFrom: u(2 * inner - a), crown });
    for (const { geometry } of laid) { // its two ends come in to the road's own edge, or each stood out past it as a step beyond the kerb (#1756)
      const at = geometry.getAttribute('position');
      for (const row of [0, at.count - 3]) {
        const [out, middle] = [row + (side > 0 ? 2 : 0), row + 1];
        const t = (2 * (reach[1] - 0.008)) / (reach[0] + reach[1]);
        at.setXYZ(out, at.getX(out) + (at.getX(middle) - at.getX(out)) * t, at.getY(out) + (at.getY(middle) - at.getY(out)) * t, at.getZ(out) + (at.getZ(middle) - at.getZ(out)) * t);
      }
    }
    patches.push(...laid);
  }
  if (patches.length && meshes.length) {
    meshes[0].geometry = mergeGeometries([meshes[0].geometry, ...patches.map((m) => m.geometry)], false);
    meshes[0].geometry.computeBoundingSphere();
  }
  // A road that carries on another's (`warning`: the street's end, #1531) has its centre and edge lines laid with its give-way line, in the same raised paint.
  const raised = !!mouth && !!road.markings.warning;
  if (road.markings.centre === 'dashed' && !raised) {
    const [on, off] = road.dash ?? [3, 6];
    const line = new THREE.MeshStandardMaterial({ color: 0xcfcfc4, roughness: 0.9, ...POLY });
    const marks = paintMarks(ctx, dashes({ on, off, from: bell ? bell.length : 0, to: run[run.length - 1].s ?? run.length, width: road.lineWidth ?? 0.14 }), line, lift + 0.02, crown);
    if (marks) meshes.push(marks);
  }
  if (road.markings.edge && !raised) {
    const line = new THREE.MeshStandardMaterial({ color: 0xcfcfc4, roughness: 0.9, ...POLY });
    // The edge lines stop for a side road's mouth: `edgeBreaks` are the junctions' s and half-widths, and a road's own bellmouth.
    const breaks = road.edgeBreaks ?? [];
    const skip = (across: number) => (p: RunPoint, i: number): boolean | null => breaks.some((b) => (b.across === undefined || b.across === across) && Math.abs((p.s ?? i) - b.s) < b.half) || (bell && junctionEnds.some((j) => (j.end === 'start' ? i < bell.length : i > run.length - 1 - bell.length)));
    // Each from its lower offset to its higher, or it is wound the other way and faces the ground (as the east one did until #1532).
    const [near, far] = [road.halfWidth - 0.3, road.halfWidth - 0.2];
    for (const [from, to] of [[-far, -near], [near, far]]) meshes.push(...roadStrip(ctx, from, to, lift + 0.02, line, { cols: 2, crown, skip: skip(Math.sign(from)) }));
  }
  // A strip of grass down the middle where the lane is least used (`strip: { half, rects }`: the rectangles, [minX, minZ, maxX, maxZ], it grows in).
  const strip = road.strip;
  if (strip && strip.texture) {
    const { half = NaN, rects } = strip; // (a strip without them was drawn nowhere: NaN wide, and its first sample threw)
    if (!rects) throw new TypeError('a grass strip with nowhere to grow');
    const grass = new THREE.MeshStandardMaterial({ map: strip.texture, color: 0xffffff, roughness: 1, ...POLY });
    const bare = strip.bare ?? [];
    const inside = (p: RunPoint): boolean => rects.some(([x0, z0, x1, z1]) => p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1);
    meshes.push(...asOne(roadStrip(ctx, -half, half, lift + 0.015, grass, { skip: (p, i) => !inside(p) || inGap(p, i) || bare.some((b) => i > b.from && i < b.to) })));
  }
  // Passing places: each widens the carriageway on its side by up to `bay` m over `length` m (the road's `bays`, roads.ts), in the carriageway's mesh (`bayGeometry`), with the grit that gathers along its outer edge, all of them in one mesh.
  const first = meshes[0];
  if (road.bays?.length && first) {
    first.geometry = mergeGeometries([first.geometry, ...road.bays.map((b) => bayGeometry(ctx, road.halfWidth, b, lift, crown))], false);
    first.geometry.computeBoundingSphere();
    meshes.push(laid(mergeGeometries(road.bays.map((b) => gritGeometry(ctx, road.halfWidth, b, lift)), false), roadGritMaterial()));
  }
  // A bus bay (`layBys`, the A-road's) is a plain strip `width` m deep, a hair above the road's own so the two meet without a seam.
  for (const b of road.layBys ?? []) {
    const from = Math.floor(b.s - b.length / 2);
    const to = Math.ceil(b.s + b.length / 2);
    const [a, z] = b.side > 0 ? [-(road.halfWidth + b.width), -road.halfWidth + 0.1] : [road.halfWidth - 0.1, road.halfWidth + b.width]; // roadStrip's offsets run the other way round from a side's
    meshes.push(...roadStrip(ctx, a, z, lift + 0.004, body, { from, to, cols: 3 }));
  }
  // Give-way lines (`markings.giveWay`: true for both ends, 'start' or 'end' for one): a double row of dashes across the road, `markings.giveWayAt` m (3 if none) in from the end, or out from the main road's edge for a road with a mouth, for
  // traffic leaving onto another road, and a white triangle painted in the way in (`giveWayMarks`).
  // The give-way lines of the roads painted into the ground that join this one (`joining`, joiningGiveWays) go in the same mesh, a hair over their
  // ground, so they cost no draw call of their own (#1475).
  if (road.markings.giveWay || joining.length) {
    const line = new THREE.MeshStandardMaterial({ color: 0xcfcfc4, roughness: 0.9, ...POLY });
    const clear = road.markings.giveWayAt ?? 0;
    const slabs = mouth ? [
      ...giveWaySlabs(mouth, clear), ...triangleSlabs(mouth, clear),
      ...(raised ? approachSlabs(mouth, fromMouth, clear, { ...road.markings, edge: road.markings.edge ? [-1, 1] : [], dash: road.dash ?? [3, 6], width: road.lineWidth ?? 0.14 }) : []),
    ] : [];
    const top = mouth && raisedPaint(slabs, topOf(meshes[0].geometry, raised ? null : mouth), line);
    const parts = [
      top ?? null,
      far ? raisedPaint([...giveWaySlabs(far, clear), ...triangleSlabs(far, clear)], topOf(meshes[0].geometry, far), line) : null,
      mouth ? null : road.markings.giveWay ? paintMarks(ctx, giveWayMarks(road, run), line, lift + 0.02) : null,
      ...joining.map((j) => paintMarks({ samples: j.points, heights }, giveWayMarks(j.road, j.points), line, JOINING_LIFT)),
    ].filter((m): m is THREE.Mesh => !!m);
    if (parts.length > 1) parts[0].geometry = mergeGeometries(parts.map((m) => m.geometry), false);
    if (parts.length) meshes.push(parts[0]);
  }
  if (mouth && !far) meshes.push(...mouthKerbMeshes(mouth, heights, lift));
  for (const m of mouth && far ? [mouth, far] : []) {
    const kerbs = mouthKerbMeshes(m, heights, lift);
    for (const k of kerbs) k.frustumCulled = true; // the two are a long way apart, so each is drawn only where it is seen
    meshes.push(...kerbs);
  }
  // Last, as the paint is laid by the road's own surface: how it has worn, and its repairs let into its one mesh.
  if (wear) {
    const way = run.map((p, i) => ({ ...p, s: p.s ?? i }));
    for (const m of meshes) if (m.material === body) paintTone(m.geometry, way, wear);
    if (first) layRepairs(first.geometry, way, wear.repairs);
  }
  for (const m of meshes) scene.add(m);
  return meshes;
}

/** m a side of the squares a long road is drawn by (`inStretches`). */
const STRETCH = 250;

/**
 * A long road's carriageway drawn by the squares of the farm it crosses, each only where it is in view: as one mesh all of it was drawn from everywhere,
 * and its repairs with it (#1758). The stretches share the one set of points, so they cost no more graphics memory. Last of all, once nothing else is cut
 * in it. Returns the meshes, `mesh` itself the first.
 */
export function inStretches(mesh: THREE.Mesh): THREE.Mesh[] {
  const whole = mesh.geometry;
  const index = whole.index;
  if (!index) return [mesh];
  const at = whole.getAttribute('position');
  const squares = new Map<string, number[]>();
  for (let i = 0; i < index.count; i += 3) {
    const v = index.getX(i);
    const key = `${Math.floor(at.getX(v) / STRETCH)},${Math.floor(at.getZ(v) / STRETCH)}`;
    const list = squares.get(key) ?? [];
    if (!list.length) squares.set(key, list);
    list.push(v, index.getX(i + 1), index.getX(i + 2));
  }
  return [...squares.values()].map((list, n) => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(whole.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(list);
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (const v of list) box.expandByPoint(p.fromBufferAttribute(at, v)); // its own points only: three's would take every stretch's
    geometry.boundingBox = box;
    geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const stretch = n ? mesh.clone() : mesh;
    stretch.geometry = geometry;
    stretch.frustumCulled = true;
    if (n) mesh.parent?.add(stretch);
    return stretch;
  });
}

/**
 * A road painted into the ground whose give-way line is drawn with the road it joins: the road and its points a metre apart, and its `mouth` on the
 * road it joins, the samples between its bellmouth's outer ends and the side it opens on (1 for roadStrip's positive offsets), where that road's edge is patched.
 */
export interface JoiningGiveWay { road: Pick<MeshRoad, 'markings' | 'halfWidth'>, points: RunPoint[], mouth?: { from: number, to: number, side: number } | null }

/** How far a road's edge patch across a joining road's mouth reaches in over its edge and out past it (m): out to 0.15 m short of the drive's give-way line. */
export const MOUTH_PATCH = [0.3, 0.25];

/** The offsets across a road `halfWidth` m each side of its middle of its edge patch on `side` (roadStrip's a and b). */
export function edgePatch(halfWidth: number, side: number, [inner, outer]: readonly number[] = MOUTH_PATCH): [number, number] {
  return side > 0 ? [halfWidth - inner, halfWidth + outer] : [-(halfWidth + outer), -(halfWidth - inner)];
}

/** How far over its ground a joining road's give-way line is laid (m): under the drive's tarmac layer (4 cm up, groundDetail.ts), which only scales what is under it, so it wears the line rather than hiding it. */
const JOINING_LIFT = 0.02;

/**
 * The roads painted into the ground (`draw: 'ground'`) that meet road `id` and have a give-way line (the drive at the lane, #1475), each with its
 * points, for `buildRoadMesh`'s `joining`.
 */
export function joiningGiveWays(net: Pick<RoadNetwork, 'roads' | 'pointsAlong'>, id: string): Array<JoiningGiveWay & { road: Road }> {
  return net.roads
    .filter((r) => r.draw === 'ground' && r.markings.giveWay && r.junctions.some((j) => j.onto === id))
    .map((r) => {
      const host = net.pointsAlong(id, { step: 1 });
      const nearest = (x: number, z: number): number => host.reduce((best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(host[best].x - x, host[best].z - z) ? i : best), 0);
      // From where each corner's curve is as far out as the patch reaches (square ends past it stood out over the verge), a sample further in.
      const ends = r.fillets.map((f) => {
        const b = f.r - Math.sqrt(f.r ** 2 - (f.r - MOUTH_PATCH[1]) ** 2);
        return nearest(f.x + f.vx * b, f.z + f.vz * b);
      });
      const corner = r.fillets[0];
      const p = corner ? host[nearest(corner.x, corner.z)] : null;
      const side = corner && p ? Math.sign((corner.x - p.x) * -p.tz + (corner.z - p.z) * p.tx) : 0;
      return { road: r, points: net.pointsAlong(r.id, { step: 1 }), mouth: ends.length && side ? { from: Math.min(...ends) + 1, to: Math.max(...ends) - 1, side } : null };
    });
}

/** m a passing place's tarmac runs in over the road's edge, past the crumbled edge the road's texture has there. */
export const BAY_LAP = 0.3;
const BAY_ROWS = 2; // rows of a passing place's tarmac to a sample of the road, so its tapered ends are curves

/** Where a passing place's rows of points are, m along the road: its two ends, and every half metre of the road's between them, each of the road's own rows among them. */
function bayRows(b: { s: number, length: number }): number[] {
  const [first, last] = [b.s - b.length / 2, b.s + b.length / 2];
  const rows = [first];
  for (let s = (Math.floor(first * BAY_ROWS) + 1) / BAY_ROWS; s < last; s += 1 / BAY_ROWS) rows.push(s);
  return [...rows, last];
}

const GRIT = { in: 0.6, out: 0.22, long: 0.9 }; // m the grit along a passing place's outer edge lies in over its tarmac and out over the verge, where it is full width, and to a length of its texture

/** The grit along a passing place's outer edge, over the tarmac and out over the verge's edge, drawn in to nothing at its two ends. */
function gritGeometry({ samples, heights }: RoadRun, halfWidth: number, b: { s: number, length: number, side: number, bay: number }, lift: number): THREE.BufferGeometry {
  const sign = b.side > 0 ? -1 : 1;
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  bayRows(b).forEach((s, k) => {
    const p = pointOn(samples, s);
    const out = bayCurve(b, s, 0, BAY_TAPER);
    const edge = halfWidth + b.bay * out;
    const wide = Math.sqrt(out);
    [edge - GRIT.in * wide, edge, edge + GRIT.out * wide].forEach((o, c) => {
      const [x, z] = [p.x - p.tz * sign * o, p.z + p.tx * sign * o];
      pos.push(x, heights.heightAt(x, z) + (c < 2 ? lift + 0.012 : 0.03), z);
      uvs.push([0, GRIT.in, GRIT.in + GRIT.out][c] / (GRIT.in + GRIT.out), s / GRIT.long);
      if (k > 0 && c > 0) {
        const [i0, i1] = [(k - 1) * 3 + c - 1, k * 3 + c - 1];
        idx.push(...(sign > 0 ? [i0, i0 + 1, i1, i0 + 1, i1 + 1, i1] : [i0, i1, i0 + 1, i0 + 1, i1, i1 + 1]));
      }
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A passing place's tarmac (#1744): from BAY_LAP inside the road's edge out to its own, which runs on the one curve (`bayCurve`) from the road's edge at the
 * bay's ends to its full depth. Over the road it lies on the road's own flats, a hair up, in the road's own texture at the same place; from there the texture runs
 * back in over its clean tarmac and out again, its crumbled edge only along the bay's outer side, all at the road's own scale.
 */
export function bayGeometry({ samples, heights }: RoadRun, halfWidth: number, b: { s: number, length: number, side: number, bay: number }, lift: number, crown: Crown | null = null): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const sign = b.side > 0 ? -1 : 1; // roadStrip's offsets run the other way round from a side's
  const u = (o: number): number => (sign * o + halfWidth) / (2 * halfWidth); // the carriageway's texture, o m out on the bay's side
  const rows = bayRows(b);
  const inner = halfWidth - BAY_LAP;
  const top = (p: RoadPoint, o: number): number => heights.heightAt(p.x - p.tz * sign * o, p.z + p.tx * sign * o) + lift + (crown ? crownAt(crown, o) : 0);
  // The road's strip is flat from a point half way out to its edge, and from one sample to the next.
  const roadTop = (s: number, o: number): number => {
    const i = Math.max(0, Math.min(samples.length - 2, Math.floor(s)));
    const t = (o - halfWidth / 2) / (halfWidth / 2);
    const [y0, y1] = [samples[i], samples[i + 1]].map((p) => top(p, halfWidth / 2) * (1 - t) + top(p, halfWidth) * t);
    return y0 + (y1 - y0) * (s - i);
  };
  const cols = 6;
  rows.forEach((s, k) => {
    const p = pointOn(samples, s);
    const edge = halfWidth + b.bay * bayCurve(b, s, 0, BAY_TAPER);
    const fold = inner + (edge - halfWidth) / 2; // where the texture turns back out: both halves at the road's own scale, and no fold at the bay's ends
    const [a, z] = [Math.min(fold, halfWidth), Math.max(fold, halfWidth)];
    for (const o of [inner, a, z, z + (edge - z) / 3, z + ((edge - z) * 2) / 3, edge]) {
      pos.push(p.x - p.tz * sign * o, (o <= halfWidth ? roadTop(s, o) : top(p, o)) + 0.004, p.z + p.tx * sign * o);
      uvs.push(u(o <= fold ? 2 * inner - o : halfWidth - (edge - o)), s / 4);
    }
    if (k > 0) {
      for (let c = 0; c < cols - 1; c++) {
        const [i0, i1] = [(k - 1) * cols + c, k * cols + c];
        if (sign > 0) idx.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1);
        else idx.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A mesh over the ground as the roads' are: lit, shadowed, never merged or left out by its bounds. */
function laid(g: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(g, material);
  m.receiveShadow = true;
  m.userData.keep = true;
  m.frustumCulled = false;
  return m;
}

/**
 * A mouth's own tarmac, its rows (roadMouth.ts `mouthRows`) from under the main road's edge to `met`, the row of the plain strip it joins (five points, in the
 * mouth's order across). Where it is `kerbed` the texture's crumbled, grassy edge is left out along the kerbs, whose foot is clean tarmac. The texture runs on along it, `v(d)` at `d` m out, and across it the other way where the strip is read from its other end (`flip`).
 */
function mouthPiece(heights: RoadRun['heights'], mouth: RoadMouth, lift: number, crown: Crown | null, met: readonly number[][], v: { at(d: number): number, met: number, flip: boolean, kerbed: boolean }): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const last = MOUTH_COLS - 1;
  const rows = mouthRows(mouth);
  const across = (t: number): number => (v.flip ? 1 - t : t);
  rows.forEach((row, r) => {
    const inner = v.kerbed ? 1 - 0.16 * Math.min(1, (rows.length - r) / 4) : 1;
    for (let c = 0; c <= last; c++) {
      const t = c / last;
      const o = (t - 0.5) * 2 * row.half[t < 0.5 ? 0 : 1];
      const { x, z } = mouthPoint(mouth, o, row.d);
      pos.push(x, heights.heightAt(x, z) + mouthLift(mouth, lift, row.d) - row.down + (crown ? crownAt(crown, o) * mouthCrown(mouth, row.d) : 0), z);
      uvs.push(across(0.5 + (t - 0.5) * inner), v.at(row.d));
    }
  });
  for (let c = 0; c <= last; c++) {
    const k = Math.min(3, Math.floor((c / last) * 4));
    const f = (c / last) * 4 - k;
    pos.push(...[0, 1, 2].map((i) => met[k][i] * (1 - f) + met[k + 1][i] * f));
    uvs.push(across(c / last), v.met);
  }
  for (let r = 1; r <= rows.length; r++) {
    for (let c = 0; c < last; c++) {
      const [a, b] = [(r - 1) * MOUTH_COLS + c, r * MOUTH_COLS + c];
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * The carriageway of a road that stops at another's edge (#1531), `samples` read from there: its mouth (`mouthPiece`), then the plain strip from
 * the first sample clear of the corners. The mouth's last row is that sample's, on the strip's own five points, so the two meet. With a mouth at its other end too
 * (`far`, #1756) the strip stops as far short of that, and `skip` leaves samples out of it between (the ford's).
 */
export function mouthedStrip(
  { samples, heights }: RoadRun, mouth: RoadMouth, lift: number, material: THREE.Material, crown: Crown | null, { far = null, skip = null, kerbed = false }: { far?: RoadMouth | null, skip?: Skip, kerbed?: boolean } = {},
): THREE.Mesh {
  const clear = (m: RoadMouth) => (p: RunPoint): boolean => mouthDistance(m, p.x, p.z) >= mouthReach(m) + 0.4;
  const from = samples.findIndex(clear(mouth));
  let to = samples.length - 1;
  while (far && !clear(far)(samples[to])) to--;
  const strips = roadStrip({ samples, heights }, -mouth.halfWidth, mouth.halfWidth, lift, material, { from, to, crown, skip });
  const own = strips[0].geometry.getAttribute('position');
  const points = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, first: number, step: number): number[][] => [0, 1, 2, 3, 4].map((k) => [at.getX(first + k * step), at.getY(first + k * step), at.getZ(first + k * step)]);
  const met = mouthDistance(mouth, samples[from].x, samples[from].z); // the texture runs on from the strip's own, by the metres between
  const parts = [mouthPiece(heights, mouth, lift, crown, points(own, 0, 1), { at: (d) => (from + d - met) / 4, met: from / 4, flip: false, kerbed }), ...strips.map((s) => s.geometry)];
  if (far) {
    const end = strips[strips.length - 1].geometry.getAttribute('position');
    const farMet = mouthDistance(far, samples[to].x, samples[to].z);
    parts.push(mouthPiece(heights, far, lift, crown, points(end, end.count - 1, -1), { at: (d) => (to + farMet - d) / 4, met: to / 4, flip: true, kerbed }));
  }
  return laid(mergeGeometries(parts, false), material);
}

/** The height of a carriageway's own triangles at (x, z), for paint laid on it: all of them, or only those within 16 m of a mouth. */
export function topOf(g: THREE.BufferGeometry, near: RoadMouth | null = null): (x: number, z: number) => number {
  const p = g.getAttribute('position').array;
  const index = g.index?.array ?? [];
  const tris: number[][] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    if (near && Math.hypot(p[a] - near.x, p[a + 2] - near.z) > 16) continue;
    tris.push([p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]]);
  }
  // (A thousandth of a triangle's slack: a line's end lies on the strip's own, whose numbers are only good to a tenth of a millimetre.)
  return (x, z) => {
    let top = -Infinity;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of tris) {
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den;
      const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
      if (u >= -1e-3 && v >= -1e-3 && u + v <= 1.001) top = Math.max(top, u * ay + v * by + (1 - u - v) * cy);
    }
    if (top === -Infinity) throw new Error(`paint off the road at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    return top;
  };
}

/** A rectangle left out of a road's surface, in the frame of something let into it: where that stands, its turn, and how far the hole reaches each way. */
export interface RoadHole { x: number; z: number; yaw: number; minX: number; maxX: number; minZ: number; maxZ: number }

/** Cuts holes through a road's surface (a drain's, #1759): every triangle that reaches into one is trimmed back to its edges, the rest of it lying exactly as it did. */
export function cutHoles(g: THREE.BufferGeometry, holes: readonly RoadHole[]): void {
  const names = Object.keys(g.attributes);
  const data = names.map((n) => Array.from(g.getAttribute(n).array));
  const sizes = names.map((n) => g.getAttribute(n).itemSize);
  const first = names.indexOf('position');
  let index = Array.from(g.index?.array ?? []);
  /** The corner `t` of the way from `a` to `b`. */
  const between = (a: number, b: number, t: number): number => {
    data.forEach((d, k) => { for (let i = 0; i < sizes[k]; i++) d.push(d[a * sizes[k] + i] * (1 - t) + d[b * sizes[k] + i] * t); });
    return data[first].length / 3 - 1;
  };
  for (const h of holes) {
    const [sin, cos] = [Math.sin(h.yaw), Math.cos(h.yaw)];
    const at = data[first];
    /** How far a corner is out past each of the hole's four sides. */
    const out = (v: number): number[] => {
      const [dx, dz] = [at[v * 3] - h.x, at[v * 3 + 2] - h.z];
      const [x, z] = [dx * cos - dz * sin, dx * sin + dz * cos];
      return [h.minX - x, x - h.maxX, h.minZ - z, z - h.maxZ];
    };
    const kept: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const tri = index.slice(i, i + 3);
      const far = tri.map(out);
      if ([0, 1, 2, 3].some((k) => far.every((d) => d[k] >= 0))) {
        kept.push(...tri);
        continue;
      }
      // What is left of it in from each side so far; what each side cuts off stays in the road.
      let inside = tri;
      for (let k = 0; k < 4 && inside.length; k++) {
        const [stays, off]: number[][] = [[], []];
        inside.forEach((a, j) => {
          const b = inside[(j + 1) % inside.length];
          const [da, db] = [out(a)[k], out(b)[k]];
          (da > 0 ? off : stays).push(a);
          if (da > 0 === db > 0) return;
          const c = between(a, b, da / (da - db));
          stays.push(c);
          off.push(c);
        });
        for (let j = 1; j < off.length - 1; j++) kept.push(off[0], off[j], off[j + 1]);
        inside = stays;
      }
    }
    index = kept;
  }
  names.forEach((n, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(data[k], sizes[k])));
  g.setIndex(index);
}

/** How thick a side road's painted lines are laid (m): a few millimetres of thermoplastic, with sides you can see from the seat. */
export const PAINT_THICK = 0.008;
/** How far over the road the village street's own flat lines are laid (m). */
export const FLAT_PAINT = 0.004;

/** Slabs of paint (roadMouth.ts) `PAINT_THICK` proud of the road's own surface (`top`), with sides down to it, in one mesh. */
export function raisedPaint(slabs: readonly PaintSlab[], top: (x: number, z: number) => number, material: THREE.Material): THREE.Mesh {
  const pos: number[] = [];
  const normals: number[] = [];
  const [a, b, c, side, n] = Array.from({ length: 5 }, () => new THREE.Vector3());
  /** A flat face through four corners in order, turned to look the way of `out`. */
  const face = (corners: THREE.Vector3[], out: THREE.Vector3): void => {
    n.crossVectors(b.subVectors(corners[1], corners[0]), c.subVectors(corners[2], corners[0])).normalize();
    const order = n.dot(out) < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    if (n.dot(out) < 0) n.negate();
    for (const i of order) {
      pos.push(corners[i].x, corners[i].y, corners[i].z);
      normals.push(n.x, n.y, n.z);
    }
  };
  const up = new THREE.Vector3(0, 1, 0);
  for (const { left, right, ends = true, runsOn = false } of slabs) {
    const [l, r] = [left, right].map((line) => line.map(({ x, z }) => new THREE.Vector3(x, top(x, z), z)));
    const e = l.length - 1;
    // (A line that runs on into flat paint comes down to it, or its end would show as a dark crack across the line.)
    const over = (p: THREE.Vector3): THREE.Vector3 => p.clone().setY(p.y + (runsOn && (p === l[e] || p === r[e]) ? FLAT_PAINT : PAINT_THICK));
    /** A side of the slab from `p` to `q`, looking away from `inside`. */
    const wall = (p: THREE.Vector3, q: THREE.Vector3, inside: THREE.Vector3): void => face([p, q, over(q), over(p)], side.subVectors(p, inside).setY(0));
    for (let i = 0; i < l.length - 1; i++) {
      face([over(l[i]), over(r[i]), over(r[i + 1]), over(l[i + 1])], up);
      wall(l[i], l[i + 1], r[i]);
      wall(r[i], r[i + 1], l[i]);
    }
    if (!ends) continue;
    wall(l[0], r[0], a.copy(l[1]));
    if (runsOn) {
      // And a patch of it laid over where they meet, as two lines that only met left a dark crack between them.
      const lap = (line: THREE.Vector3[], by: number): THREE.Vector3 => line[e].clone().add(a.subVectors(line[e], line[e - 1]).setLength(1).multiplyScalar(by)).setY(line[e].y + FLAT_PAINT + 0.002);
      face([lap(l, -0.06), lap(r, -0.06), lap(r, 0.06), lap(l, 0.06)], up);
      continue;
    }
    wall(l[e], r[e], a.copy(l[e - 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i));
  return laid(g, material);
}

/** `samples` the other way round (as a road that ends on another is read from its junction): the order and the way each points. */
export function reversed(samples: readonly RunPoint[]): RunPoint[] {
  const end = samples[samples.length - 1].s ?? samples.length - 1;
  return samples.map((p) => ({ ...p, tx: -p.tx, tz: -p.tz, s: end - (p.s ?? 0) })).reverse();
}

/**
 * The marks of a road's give-way lines, `{ s, len, a, b }` each (paintMarks): two rows of dashes across at 3 m from the end that is its junction, and the
 * painted triangle, its wide edge at the line's back and its point towards the driver, 5 m long, in the way in (the left of the way you come in by).
 * `markings.giveWay` is true (the two ends), 'start' or 'end'.
 */
export function giveWayMarks(road: Pick<MeshRoad, 'markings' | 'halfWidth'>, run: readonly RunPoint[]): RoadMark[] {
  const gw = road.markings.giveWay;
  const gap = road.markings.giveWayAt ?? 3;
  const total = run[run.length - 1].s ?? run.length;
  const ends = gw === true ? ['start', 'end'] : [gw];
  const marks: RoadMark[] = [];
  for (const end of ends) {
    const at = (d: number): number => (end === 'start' ? d : total - d); // s of a point `d` m from the junction end
    const dash = road.markings.giveWayDash;
    for (const off of [0, 0.45]) {
      if (dash) {
        // `giveWayDash: [on, off]`: whole dashes, as many as fit 0.2 m inside each edge, the row centred across the road.
        const [on, gapAcross] = dash;
        const n = Math.floor((2 * road.halfWidth - 0.4 + gapAcross) / (on + gapAcross));
        const first = -(n * (on + gapAcross) - gapAcross) / 2;
        // Each dash a third as deep as it is long, 0.2 m for 0.6 m as the real ones are: 0.3 m read as near-squares from the seat (#1475).
        for (let i = 0; i < n; i++) marks.push({ s: at(gap + off), len: on / 3, a: first + i * (on + gapAcross), b: first + i * (on + gapAcross) + on });
      } else {
        for (let a = -road.halfWidth + 0.2; a < road.halfWidth - 0.4; a += 0.6) marks.push({ s: at(gap + off), len: 0.3, a, b: a + 0.35 });
      }
    }
    // The way in keeps left as it comes to the junction: that is the +offset side of a road whose junction is its start, the -offset side where it is its end.
    const lane = end === 'start' ? 1 : -1;
    if (road.markings.triangle !== false && road.halfWidth >= 2) {
      const mid = lane * road.halfWidth * 0.5;
      for (let d = 0; d < 5; d += 0.35) {
        const w = 0.9 * (1 - d / 5); // half the width, narrowing to the point
        marks.push({ s: at(gap + 3.5 + d + 0.175), len: 0.35, a: mid - w, b: mid + w });
      }
    }
  }
  return marks;
}

const v3 = ([x, y, z]: number[]): THREE.Vector3 => new THREE.Vector3(x, y, z);

/**
 * The kerbs round a side road's two corners (roadMouth.ts `mouthKerbs`), in concrete, and the gravel they are backed with (`kerbBacking`), each one mesh.
 */
export function mouthKerbMeshes(mouth: RoadMouth, heights: RoadRun['heights'], lift: number): THREE.Mesh[] {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  mouthKerbs(mouth).forEach(({ stations, long, joint }, n) => {
    const cut = n * 0.37; // each stone from its own part of the concrete
    const rings = stations.map(({ front, back, d, up }) => {
      const y = heights.heightAt(front.x, front.z) + mouthLift(mouth, lift, d);
      return [[front.x, y - 0.04, front.z], [front.x, y + up - 0.015, front.z], [front.x + (back.x - front.x) * 0.12, y + up, front.z + (back.z - front.z) * 0.12], [back.x, y + up, back.z], [back.x, heights.heightAt(back.x, back.z) - 0.06, back.z]];
    });
    const v = [0, 0.13, 0.15, 0.26, 0.42]; // m round it from the foot of its face
    // Its front, the rounded edge, the top and the back, each with corners of its own so the edges stay crisp.
    const middle = v3(rings[0][1]).add(v3(rings[rings.length - 1][4])).multiplyScalar(0.5);
    const quad = (p: number[], q: number[], r: number[], s: number[], uv: number[]): void => {
      const i = pos.length / 3;
      pos.push(...p, ...q, ...r, ...s);
      uvs.push(...uv);
      // Turned to face out of the stone.
      const n = new THREE.Vector3().subVectors(v3(r), v3(p)).cross(new THREE.Vector3().subVectors(v3(s), v3(q)));
      const out = n.dot(new THREE.Vector3().addVectors(v3(p), v3(r)).multiplyScalar(0.5).sub(middle)) > 0;
      idx.push(...(out ? [i, i + 1, i + 2, i, i + 2, i + 3] : [i, i + 2, i + 1, i, i + 3, i + 2]));
    };
    for (let k = 1; k < rings.length; k++) {
      const [a, b] = [cut + (long * (k - 1)) / (rings.length - 1), cut + (long * k) / (rings.length - 1)];
      for (let j = 0; j < 4; j++) quad(rings[k - 1][j], rings[k - 1][j + 1], rings[k][j + 1], rings[k][j], [a, v[j], a, v[j + 1], b, v[j + 1], b, v[j]]);
    }
    if (!joint) for (const ring of [rings[0], rings[rings.length - 1]]) quad(ring[0], ring[1], ring[3], ring[4], [cut, 0, cut, 0.13, cut + 0.12, 0.13, cut + 0.12, 0]);
  });
  const parts = [{ pos, uvs, idx, material: paletteMaterial('concrete') }, gravelBacking(mouth, heights, lift)];
  return parts.map((p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uvs, 2));
    g.setIndex(p.idx);
    g.computeVertexNormals();
    return laid(g, p.material);
  });
}

/** The gravel behind the kerbs as one part, its loose chips in it. */
function gravelBacking(mouth: RoadMouth, heights: RoadRun['heights'], lift: number): { pos: number[], uvs: number[], idx: number[], material: THREE.Material } {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const random = streamFor('kerbBacking');
  for (const { side, rows } of kerbBacking(mouth)) {
    const base = pos.length / 3;
    const w = rows[0].length;
    for (const row of rows) {
      const [{ p: front, d, up }] = row;
      const y = heights.heightAt(front.x, front.z) + mouthLift(mouth, lift, d) + up;
      for (const { p, keep } of row) {
        const low = heights.heightAt(p.x, p.z) - 0.05;
        pos.push(p.x, low + (y - low) * keep, p.z);
        uvs.push(p.x, p.z);
      }
    }
    for (let r = 1; r < rows.length; r++) {
      for (let c = 0; c < w - 1; c++) {
        const [a, b] = [base + (r - 1) * w + c, base + r * w + c];
        idx.push(...(side > 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1]));
      }
    }
    const outer = rows.map((row) => row[w - 1].p);
    for (const { x, y, z } of edgeChips(outer, rows.map((row) => row[1].p), random, 60).map((c) => ({ ...c, y: heights.heightAt(c.x, c.z) }))) {
      const size = 0.012 + random() ** 2 * 0.02;
      const chip = chippingGeometry().scale(size, size * 0.6, size * (0.7 + random() * 0.4)).rotateY(random() * Math.PI).translate(x, y + size * 0.2, z);
      const from = pos.length / 3;
      pos.push(...chip.getAttribute('position').array);
      uvs.push(...chip.getAttribute('uv').array);
      for (let i = 0; i < chip.getAttribute('position').count; i++) idx.push(from + i);
    }
  }
  return { pos, uvs, idx, material: paletteMaterial('gravel') };
}

/** `n` places for loose chips about the ragged edge of a bed of gravel: from a little inside `edge` to 0.3 m out of it, `inner` the way in. */
export function edgeChips(edge: ReadonlyArray<{ x: number, z: number }>, inner: ReadonlyArray<{ x: number, z: number }>, random: () => number, n: number): Array<{ x: number, z: number }> {
  return Array.from({ length: n }, () => {
    const i = Math.floor(random() * edge.length);
    const [e, q] = [edge[i], inner[i]];
    const long = Math.hypot(e.x - q.x, e.z - q.z) || 1;
    const out = -0.08 + random() ** 2 * 0.38;
    const by = (random() - 0.5) * 0.16;
    const [ux, uz] = [(e.x - q.x) / long, (e.z - q.z) / long];
    return { x: e.x + ux * out - uz * by, z: e.z + uz * out + ux * by };
  });
}
