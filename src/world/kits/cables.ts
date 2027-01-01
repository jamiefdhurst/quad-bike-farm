import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleMaterial, sampleMesh, type Kit } from './catalogue.ts';

// Cables and hoses for the vehicle models (TODO 87), and the hoses and leads the world's models run (#2238: here in the world's kits, as a
// world model may not reach up into the vehicles' folder, LAYERS in eslint.config.js): throttle and brake cables from the bars, wiring looms, fuel and coolant hoses,
// hydraulic pipes. A cable runs through the points it's clipped to and sags a little between them under its own weight (`cablePath`,
// pure, tested); it is swept into a tube along that. Points are [x, y, z] in the frame of the part it's fixed to.

/**
 * The centre line through `anchors`, smooth (a centripetal Catmull-Rom curve, so it doesn't overshoot at tight clips) with each span
 * sagging by `sag` of its length at its middle. `steps` points per span. Returns [[x, y, z], ...] starting and ending on the anchors.
 */
export function cablePath(anchors: readonly (readonly number[])[], { sag = 0.04, steps = 8 }: { sag?: number; steps?: number } = {}): number[][] {
  if (anchors.length < 2) throw new Error('A cable needs two ends');
  const pts = anchors.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const spans = pts.length - 1;
  // Where along the curve each anchor falls, by the curve's own parameter (it is spaced by chord length to the power 0.5).
  const out: number[][] = [];
  const lengths: number[] = [];
  for (let i = 0; i < spans; i++) lengths.push(pts[i].distanceTo(pts[i + 1]));
  for (let i = 0; i < spans; i++) {
    for (let k = i === 0 ? 0 : 1; k <= steps; k++) {
      const u = (i + k / steps) / spans;
      const p = curve.getPoint(u);
      const s = k / steps;
      p.y -= 4 * s * (1 - s) * sag * lengths[i];
      out.push([p.x, p.y, p.z]);
    }
  }
  return out;
}

/** A point of a path: a vector or [x, y, z]. */
export type Point = THREE.Vector3 | readonly number[];

const v3 = (p: Point): THREE.Vector3 => (p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2]));

/**
 * A round tube swept along points, with parallel-transported frames so it
 * doesn't twist. `radius` can be a number or a function of (t 0..1, index).
 */
export function sweepGeometry(
  points: readonly Point[],
  radius: number | ((t: number, i: number) => number),
  { radial = 8, closed = false, caps = true }: { radial?: number; closed?: boolean; caps?: boolean } = {},
): THREE.BufferGeometry {
  const pts = points.map(v3);
  const n = pts.length;
  const rad = typeof radius === 'function' ? radius : () => radius;
  const T = pts.map((p, i) => {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const next = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    return next.clone().sub(prev).normalize();
  });
  const ref = Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const N = new THREE.Vector3().crossVectors(T[0], ref).normalize();
  const B = new THREE.Vector3();
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) N.addScaledVector(T[i], -N.dot(T[i])).normalize();
    B.crossVectors(T[i], N);
    const r = rad(n > 1 ? i / (n - 1) : 0, i);
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const c = Math.cos(a) * r;
      const s = Math.sin(a) * r;
      pos.push(pts[i].x + c * N.x + s * B.x, pts[i].y + c * N.y + s * B.y, pts[i].z + c * N.z + s * B.z);
    }
  }
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const i2 = (i + 1) % n;
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial;
      const a = i * radial + k;
      const b = i2 * radial + k;
      const c = i2 * radial + k2;
      const d = i * radial + k2;
      idx.push(a, d, b, b, d, c);
    }
  }
  if (!closed && caps) {
    // Flat end caps on their own vertices so they shade flat.
    const ends: [number, boolean][] = [[0, true], [n - 1, false]];
    for (const [ring, flip] of ends) {
      const base = pos.length / 3;
      const p = pts[ring];
      pos.push(p.x, p.y, p.z);
      for (let k = 0; k < radial; k++) pos.push(pos[(ring * radial + k) * 3], pos[(ring * radial + k) * 3 + 1], pos[(ring * radial + k) * 3 + 2]);
      for (let k = 0; k < radial; k++) {
        const a = base + 1 + k;
        const b = base + 1 + ((k + 1) % radial);
        if (flip) idx.push(base, b, a);
        else idx.push(base, a, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** A cable or thin pipe of radius `r` through `anchors`. Options as `cablePath`, plus `radial` sides. */
export function cableGeometry(anchors: readonly (readonly number[])[], r: number, { sag = 0.04, steps = 8, radial = 6 }: { sag?: number; steps?: number; radial?: number } = {}): THREE.BufferGeometry {
  return sweepGeometry(cablePath(anchors, { sag, steps }), r, { radial });
}

/** How a hose is drawn: its sag, the points between anchors, its sides, and whether it is ribbed. */
// `uvs` lays texture coordinates in metres (sweptUVs). The sweep has no seam column, so one facet in `radial` carries v from its last ring point
// back to 0, the texture squeezed across it: unseen on a mottled stuff, it would show on a striped one (gardenHoseMaterial).
// `uvs: 'tube'` lays them as THREE.TubeGeometry does instead, for a material made for one (roundUVs).
export interface HoseOpts { sag?: number; steps?: number; radial?: number; ribbed?: boolean; uvs?: boolean | 'tube' }

/**
 * A hose of radius `r` through `anchors`: rubber that sags less than a cable, optionally `ribbed` (a corrugated coolant or air hose),
 * with a worm-drive clamp at each end. Returns { hose, clamps } to take a rubber and a steel material.
 */
export function hoseGeometry(anchors: readonly (readonly number[])[], r: number, opts?: HoseOpts & { clamps?: true }): { hose: THREE.BufferGeometry; clamps: THREE.BufferGeometry };
export function hoseGeometry(anchors: readonly (readonly number[])[], r: number, opts: HoseOpts & { clamps: false }): { hose: THREE.BufferGeometry; clamps: null };
export function hoseGeometry(
  anchors: readonly (readonly number[])[],
  r: number,
  { sag = 0.015, steps = 10, radial = 10, ribbed = false, clamps = true, uvs = false }: HoseOpts & { clamps?: boolean } = {},
): { hose: THREE.BufferGeometry; clamps: THREE.BufferGeometry | null } {
  const path = cablePath(anchors, { sag, steps });
  const radius = ribbed ? (_t: number, i: number) => r * (i % 2 ? 0.88 : 1) : r;
  const swept = ribbed ? densify(path, 3) : path;
  let hose = sweepGeometry(swept, radius, { radial, caps: uvs !== 'tube' }); // a tube's ends are open, as THREE.TubeGeometry's are
  if (uvs === 'tube') hose = roundUVs(hose, swept, radial);
  else if (uvs) hose.setAttribute('uv', new THREE.Float32BufferAttribute(sweptUVs(swept, r, radial, hose.getAttribute('position').count), 2));
  return { hose, clamps: clamps ? hoseClamps(path, r, radial) : null };
}

/** A worm-drive clamp's band at each end of a hose of radius `r` along `path`, in one geometry. */
function hoseClamps(path: readonly number[][], r: number, radial: number): THREE.BufferGeometry {
  const bands: THREE.BufferGeometry[] = [];
  for (const [at, next] of [[path[0], path[1]], [path[path.length - 1], path[path.length - 2]]]) {
    const a = new THREE.Vector3(at[0], at[1], at[2]);
    const dir = new THREE.Vector3(next[0], next[1], next[2]).sub(a).normalize();
    const c = a.clone().addScaledVector(dir, r * 1.2);
    const band = new THREE.CylinderGeometry(r * 1.18, r * 1.18, r * 0.7, radial).translate(0, 0, 0);
    band.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    band.translate(c.x, c.y, c.z);
    band.deleteAttribute('uv');
    bands.push(band);
  }
  return mergeGeometries(bands);
}

/**
 * Texture coordinates in metres for a tube swept along `path` (quadGeometry.ts sweepGeometry's rings of `radial`, then its end caps): u along
 * the path, v round it, for a hose drawn in a tiled material (the scrap bin's coil, #2227). The caps' points take their ring's.
 */
function sweptUVs(path: readonly number[][], r: number, radial: number, count: number): number[] {
  const uv: number[] = [];
  let along = 0;
  path.forEach((p, i) => {
    if (i) along += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]);
    for (let k = 0; k < radial; k++) uv.push(along, (k / radial) * 2 * Math.PI * r);
  });
  const rings = uv.length / 2;
  for (let i = rings; i < count; i++) { // the caps: their middle, then their ring again
    const ring = i - rings < radial + 1 ? 0 : path.length - 1;
    const k = (i - rings) % (radial + 1);
    uv.push(uv[(ring * radial + Math.max(0, k - 1)) * 2], uv[(ring * radial + Math.max(0, k - 1)) * 2 + 1]);
  }
  return uv;
}

/**
 * Texture coordinates as THREE.TubeGeometry lays them, for a material made for a tube (the garden hose's ribs and stripe, #2238): u from 0 to 1
 * along the whole path, v from 0 to 1 round it. The sweep has no seam column, so the hose is drawn unindexed, its smooth normals kept, and
 * each facet that closes the ring takes v 1 where its points have 0, rather than the texture squeezed back across that one facet.
 */
function roundUVs(hose: THREE.BufferGeometry, path: readonly number[][], radial: number): THREE.BufferGeometry {
  const uv = sweptUVs(path, 1 / (2 * Math.PI), radial, hose.getAttribute('position').count); // v round it in turns
  const total = uv[(path.length - 1) * radial * 2] || 1;
  for (let i = 0; i < uv.length; i += 2) uv[i] /= total;
  hose.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const flat = hose.toNonIndexed();
  const v = flat.getAttribute('uv');
  for (let t = 0; t < v.count; t += 3) {
    const vs = [v.getY(t), v.getY(t + 1), v.getY(t + 2)];
    if (Math.max(...vs) - Math.min(...vs) < 0.5) continue;
    for (let k = 0; k < 3; k++) if (vs[k] < 0.5) v.setY(t + k, vs[k] + 1);
  }
  return flat;
}

/** Each span cut into `n`, so a ribbed hose has ribs closer than its path's points. */
function densify(path: number[][], n: number): number[][] {
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n]);
  }
  return out;
}

/** How long a path is: for checking a cable reaches without stretching. */
export function pathLength(path: readonly (readonly number[])[]): number {
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]);
  return len;
}

type Xyz = readonly number[];

// A flat ribbon: webbing, a strap, a conveyor's belt (#1594: moved here from the vehicles' belts.ts, as the cables were, so a world model can take it).

/** Numbers written in place: a typed array or a plain one. */
type Numbers = { [i: number]: number; readonly length: number };

/** Whether `face` is a face for each point rather than one for them all. */
const isFaceList = (face: Xyz | readonly Xyz[]): face is readonly Xyz[] => Array.isArray(face[0]);

const vec = (p: Xyz): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);

/**
 * A flat strip `width` wide and `thick` thick along `points`, its flat face turned towards `face` ([x, y, z]: the way it lies,
 * forward for a belt across a chest), or a face for each point (a list of them, as long as `points`). Webbing, straps, a fan belt.
 */
export function ribbonGeometry(points: readonly Xyz[], width: number, thick: number, face: Xyz | readonly Xyz[] = [0, 0, 1], { uv = false }: { uv?: boolean } = {}): THREE.BufferGeometry {
  const pts = points.map(vec);
  const faces = isFaceList(face) ? face.map(vec) : vec(face);
  const pos = new Float32Array(pts.length * 12);
  ribbonCorners(pos, 0, pts, width, thick, faces);
  const idx: number[] = [];
  ribbonIndex(idx, 0, pts.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (uv) {
    const uvs: number[] = [];
    let along = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i) along += pts[i].distanceTo(pts[i - 1]);
      for (const a of [-1, 1, 1, -1]) uvs.push(a < 0 ? 0 : 1, along); // across the strip, then along it in metres (the weave texture's repeat sets its scale)
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const _T = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3();
const _face = new THREE.Vector3();
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/**
 * A ribbon's corners, four a point of `pts` (Vector3s), written into `out` (flat x, y, z) from `at`: ribbonGeometry's shape made in place,
 * so a strip that moves every frame makes nothing new (#1781). `faces` is one Vector3 or one for each point. Returns where it stopped.
 */
export function ribbonCorners(out: Numbers, at: number, pts: readonly THREE.Vector3[], width: number, thick: number, faces: THREE.Vector3 | readonly THREE.Vector3[]): number {
  const each = faces instanceof THREE.Vector3 ? null : faces;
  if (!each && faces instanceof THREE.Vector3) _face.copy(faces).normalize();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    if (each) _face.copy(each[i]).normalize();
    _T.subVectors(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]).normalize();
    _side.crossVectors(_T, _face);
    if (_side.lengthSq() < 1e-8) _side.set(1, 0, 0);
    _side.normalize();
    _up.crossVectors(_side, _T).normalize();
    const p = pts[i];
    for (let c = 0; c < 4; c++) {
      const s = (CORNERS[c][0] * width) / 2;
      const u = (CORNERS[c][1] * thick) / 2;
      out[at++] = p.x + _side.x * s + _up.x * u;
      out[at++] = p.y + _side.y * s + _up.y * u;
      out[at++] = p.z + _side.z * s + _up.z * u;
    }
  }
  return at;
}

/** The triangles of a ribbon of `n` points whose corners start at vertex `base`, pushed onto `idx`. */
export function ribbonIndex(idx: number[], base: number, n: number): number[] {
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < 4; k++) {
      const a = base + i * 4 + k;
      const b = base + i * 4 + ((k + 1) % 4);
      idx.push(a, b, a + 4, b, b + 4, a + 4);
    }
  }
  return idx;
}

const SAMPLE_RUN = [[0, 0.1, 0], [0.15, 0.25, 0.1], [0.3, 0.1, 0.2], [0.45, 0.2, 0.2]];

/** What the cables kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Cables',
  about: 'Throttle and brake cables, wiring looms, hoses and flat ribbons run through points, as geometry for the model\'s own materials',
  helpers: {
    cablePath: 'a cable\'s path, as points',
    pathLength: 'a path\'s length, a number',
    ribbonCorners: 'a ribbon\'s corners, as numbers',
    ribbonIndex: 'a ribbon\'s index, as numbers',
    sweepGeometry: 'the round tube every cable and hose here is swept as, and the quads\' bent tubes too: geometry for the caller\'s material',
  },
  pieces: [
    {
      name: 'cableGeometry', about: 'A cable of radius `r` sagging through its anchors',
      takes: 'anchors, r, { sag, steps, radial }', sample: () => sampleMesh(cableGeometry(SAMPLE_RUN, 0.006)),
    },
    {
      name: 'hoseGeometry', about: 'A hose through its anchors, optionally ribbed, with a clamp at each end: rubber and steel in one group',
      takes: 'anchors, r, { sag, steps, radial, ribbed, clamps, uvs }', sample: (): THREE.Object3D => {
        const { hose, clamps } = hoseGeometry(SAMPLE_RUN, 0.015, { ribbed: true });
        const g = new THREE.Group();
        g.add(sampleMesh(hose), sampleMesh(clamps, sampleMaterial()));
        return g;
      },
    },
    {
      name: 'ribbonGeometry', about: 'A flat ribbon (webbing, a strap, a conveyor\'s belt) along a path, its face turned towards `face`, optionally with UVs for the weave',
      takes: 'points, width, thick, face, { uv }', sample: () => sampleMesh(ribbonGeometry([[0, 0, 0], [0, 0.4, 0.05], [0, 0.8, 0]], 0.046, 0.003)),
    },
  ],
};
