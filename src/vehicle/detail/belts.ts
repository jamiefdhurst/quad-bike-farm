import * as THREE from 'three';
import { cabMats, mesh, merge, rounded, type KitMats } from './parts.ts';
import { cablePath } from '../../world/kits/cables.ts';
import { sampleMesh, sideBySide, texturePanel, type Kit } from '../../world/kits/catalogue.ts';
import { bevelBox } from './moulded.ts';

type V3 = readonly number[];

/** Where a seat's belt is fixed: the D-loop `top`, the reel `low`, the `buckle`, and the seat point `hip`. */
export interface BeltAnchors { top: V3; low: V3; buckle: V3; hip: V3 }

/** One run of laid webbing: its anchors and the way it faces at each. */
interface Run<P> { points: P[]; faces: P[] }

/** A strip of the worn webbing kept up to date in place: its anchors, and the smoothed points and faces it is drawn through. */
interface Strip { points: THREE.Vector3[]; faces: THREE.Vector3[]; path: THREE.Vector3[]; turned: THREE.Vector3[] }

/** Numbers written in place: a typed array or a plain one. */
type Numbers = { [i: number]: number; readonly length: number };

const vec = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

/** Whether `face` is a face for each point rather than one for them all. */
const isFaceList = (face: V3 | readonly V3[]): face is readonly V3[] => Array.isArray(face[0]);

// Seat belts (TODO 340): webbing as a flat strip, the inertia reel low on the pillar, the D-loop at the shoulder, the tongue, and the
// buckle on its stalk. A belt group has a `stowed` and a `worn` child, as the game's belt poser (poseUtvBelts) expects; the pure
// part is where the webbing runs across someone sat in the seat (`beltRun`, tested).

/**
 * Where a worn belt runs, from the shoulder mount `top` across the chest to the `buckle`, and the lap part from the sill anchor
 * `low` to the buckle: points [x, y, z] in the vehicle's frame, laid over a person sat with their hips at `hip` (the seat point).
 * Returns { diagonal, lap }.
 */
export function beltRun({ top, low, buckle, hip }: BeltAnchors): { diagonal: number[][]; lap: number[][] } {
  const [hx, hy, hz] = hip;
  const across = (t: number) => low[0] + (buckle[0] - low[0]) * t;
  // Over the shoulder (forward of the mount and down), across the chest to the far hip; the lap over the thighs.
  const diagonal = [top, [top[0] + (hx - top[0]) * 0.35, hy + 0.58, hz + 0.08], [hx, hy + 0.42, hz + 0.17], [buckle[0] * 0.6 + hx * 0.4, hy + 0.2, hz + 0.15], buckle];
  const lap = [low, [across(0.3), hy + 0.1, hz + 0.12], [across(0.7), hy + 0.1, hz + 0.13], buckle];
  return { diagonal: cablePath(diagonal, { sag: 0, steps: 4 }), lap: cablePath(lap, { sag: 0, steps: 4 }) };
}

/**
 * A flat strip `width` wide and `thick` thick along `points`, its flat face turned towards `face` ([x, y, z]: the way it lies,
 * forward for a belt across a chest), or a face for each point (a list of them, as long as `points`). Webbing, straps, a fan belt.
 */
export function ribbonGeometry(points: readonly V3[], width: number, thick: number, face: V3 | readonly V3[] = [0, 0, 1], { uv = false }: { uv?: boolean } = {}): THREE.BufferGeometry {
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

/** A seat belt's worn webbing in the seat's own shape (beltRun), before anyone is laid in it: yours, as you can't see yourself. */
export function seatBeltWornGeometry({ top, low, buckle, hip, lapOnly = false }: BeltAnchors & { lapOnly?: boolean }): THREE.BufferGeometry {
  const run = beltRun({ top, low, buckle, hip });
  const worns = [ribbonGeometry(run.lap, 0.046, 0.003, [0, 1, 0.4])];
  if (!lapOnly) worns.push(ribbonGeometry(run.diagonal, 0.046, 0.003, [0, 0.3, 1]));
  return merge(worns);
}

/** The loop at the shoulder: a flat plate on the pillar with a slot the webbing runs through at the origin, and the cap over its bolt above. `out` is which way the pillar is. */
function loopGeometry(out: number): THREE.BufferGeometry {
  const plate = new THREE.Shape(([[-0.034, -0.014], [0.034, -0.014], [0.034, 0.012], [0.016, 0.048], [-0.016, 0.048], [-0.034, 0.012]] as const).map(([x, y]) => new THREE.Vector2(x, y)));
  plate.holes.push(new THREE.Path(([[-0.026, -0.005], [-0.026, 0.005], [0.026, 0.005], [0.026, -0.005]] as const).map(([x, y]) => new THREE.Vector2(x, y))));
  const flat = new THREE.ExtrudeGeometry(plate, { depth: 0.007, bevelEnabled: false }).translate(0, 0, -0.0035).rotateY(Math.PI / 2);
  return merge([flat, new THREE.CylinderGeometry(0.013, 0.015, 0.016, 12).rotateZ(out * Math.PI / 2).translate(-out * 0.004, 0.03, 0)]);
}

/**
 * A lap-and-diagonal belt for one seat, named `belt_<name>` with `stowed` (hanging down the pillar from the D-loop, the tongue
 * loose at the reel) and `worn` (across the person) children, the worn one hidden. `top`: the D-loop on the pillar; `low`: the
 * reel and sill anchor; `buckle`: the buckle's top on the seat's inner side; `hip`: the seat point. `lapOnly` gives a plain lap belt
 * (a back seat's middle, an old Tor's). The D-loop, reel and buckle are added to the group itself, outside both.
 */
export function buildSeatBelt(name: string, { top, low, buckle, hip, lapOnly = false, mats = {} }: BeltAnchors & { lapOnly?: boolean; mats?: KitMats }): THREE.Group {
  const m = { ...cabMats(), ...mats };
  const web = mats.webbing ?? m.webbing;
  const group = new THREE.Group();
  group.name = `belt_${name}`;
  group.userData.keep = true;
  const stowed = new THREE.Group();
  stowed.name = 'stowed';
  const worn = new THREE.Group();
  worn.name = 'worn';
  worn.visible = false;
  group.add(stowed, worn);
  const out = Math.sign(top[0] - hip[0]) || 1; // which way the pillar is
  group.userData.beltRun = { top, low, buckle, hip, lapOnly, out }; // for laying it over whoever sits there (npc/beltSurface.ts fitBeltTo)
  const face = [out, 0, 0]; // hanging down the pillar it lies flat against it
  const foot = low[1] + 0.03; // in to the top of the reel
  const hangs = lapOnly ? low[1] + 0.05 : foot + 0.09; // the tongue: lying flat on the strap a little way up it, or on the end of a lap belt's short one
  const up = lapOnly ? 0 : (hangs - foot) / (top[1] - foot);
  if (!lapOnly) mesh(ribbonGeometry([top, [low[0], foot, low[2]]], 0.046, 0.003, face), web, stowed, 'beltWebbing');
  mesh(new THREE.BoxGeometry(0.006, 0.05, 0.03).translate(low[0] + (top[0] - low[0]) * up - out * 0.003, hangs, low[2] + (top[2] - low[2]) * up), m.steel, stowed, 'beltTongue');
  mesh(seatBeltWornGeometry({ top, low, buckle, hip, lapOnly }), web, worn, 'beltWorn');
  // The fixed parts: the D-loop at the shoulder, the reel at the bottom of the pillar, the buckle on its stalk.
  if (!lapOnly) mesh(loopGeometry(out).translate(top[0], top[1], top[2]), m.plastic, group, 'beltLoop');
  if (lapOnly) mesh(ribbonGeometry([[low[0], low[1] - 0.13, low[2] - 0.02], [low[0], low[1] - 0.03, low[2]], [low[0], low[1] + 0.05, low[2]]], 0.046, 0.003, face), web, group, 'beltReel'); // no reel: its end comes up beside the cushion
  else mesh(bevelBox(0.06, 0.09, 0.05, 0.008).translate(low[0], low[1], low[2]), m.plastic, group, 'beltReel');
  mesh(bevelBox(0.035, 0.07, 0.03, 0.006).translate(buckle[0], buckle[1] - 0.03, buckle[2]), m.plastic, group, 'beltBuckle');
  mesh(bevelBox(0.024, 0.012, 0.022, 0.003).translate(buckle[0], buckle[1] + 0.008, buckle[2]), mats.button ?? m.red, group, 'beltButton');
  mesh(ribbonGeometry([[buckle[0], buckle[1] - 0.06, buckle[2]], [buckle[0], buckle[1] - 0.16, buckle[2] - 0.02]], 0.03, 0.004, [out, 0, 0]), m.plastic, group, 'beltStalk');
  return group;
}

/** The worn webbing's width and thickness, and the points a span between two of its anchors is smoothed into. */
export const WORN_WIDTH = 0.046;
export const WORN_THICK = 0.003;
export const WORN_STEPS = 4;
/** Metres added to the laid webbing's bounding sphere, so it isn't culled as she leans out of where it was laid. */
export const WORN_ROOM = 0.3;

/**
 * The worn webbing laid over someone (beltFit.js fitWornBelt): `diagonal` (or null for a lap belt) and `lap`, each { points, faces } of
 * anchors ([x, y, z]), smoothed between them.
 */
export function wornBeltGeometry({ diagonal, lap }: { diagonal: Run<V3> | null; lap: Run<V3> }): THREE.BufferGeometry {
  const v = (list: readonly V3[]) => list.map(vec);
  const strip = (s: Run<V3>) => ({ points: v(s.points), faces: v(s.faces) });
  return new WornBelt({ diagonal: diagonal && strip(diagonal), lap: strip(lap) }).geometry();
}

/**
 * The worn webbing kept up to date in place as she moves (#1781). `diagonal` (or null) and `lap` are { points, faces } of anchors as
 * Vector3s, which the caller moves; `write` smooths through them as cablePath does (sag 0, curvePoint) and writes the strips' corners into the
 * geometry `geometry()` made, so following her makes no new geometry, arrays or vectors.
 */
export class WornBelt {
  strips: Strip[];
  count: number;

  constructor({ diagonal, lap }: { diagonal: Run<THREE.Vector3> | null; lap: Run<THREE.Vector3> }) {
    this.strips = (diagonal ? [lap, diagonal] : [lap]).map(({ points, faces }) => {
      const n = (points.length - 1) * WORN_STEPS + 1;
      return {
        points,
        faces,
        path: Array.from({ length: n }, () => new THREE.Vector3()),
        turned: Array.from({ length: n }, () => new THREE.Vector3()),
      };
    });
    this.count = this.strips.reduce((sum, s) => sum + s.path.length * 4, 0);
  }

  /** A geometry of the right size, written as the anchors are now: made once each time she is laid in the belt. */
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3));
    const idx: number[] = [];
    let base = 0;
    for (const s of this.strips) {
      ribbonIndex(idx, base, s.path.length);
      base += s.path.length * 4;
    }
    g.setIndex(idx);
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3));
    this.write(g);
    // Sized once, with room for her to lean: a sphere worked out again every frame walked every point through a vector.
    g.computeBoundingSphere();
    if (g.boundingSphere) g.boundingSphere.radius += WORN_ROOM;
    return g;
  }

  /** Writes the strips as the anchors are now into `g` (one `geometry()` made). */
  write(g: THREE.BufferGeometry): void {
    const pos = g.attributes.position;
    let at = 0;
    for (const s of this.strips) {
      const spans = s.points.length - 1;
      let j = 0;
      for (let i = 0; i < spans; i++) {
        for (let k = i === 0 ? 0 : 1; k <= WORN_STEPS; k++) {
          const u = (i + k / WORN_STEPS) / spans;
          curvePoint(s.points, u, s.path[j]);
          curvePoint(s.faces, u, s.turned[j]); // the faces eased along with the points, one for each
          j++;
        }
      }
      at = ribbonCorners(pos.array, at, s.path, WORN_WIDTH, WORN_THICK, s.turned);
    }
    pos.needsUpdate = true;
    if (!g.index) throw new TypeError('WornBelt.write: the geometry has no index (one geometry() made has)');
    flatNormals(pos.array, g.index.array, g.attributes.normal.array);
    g.attributes.normal.needsUpdate = true;
  }
}

/**
 * The point `u` (0 to 1) along a centripetal Catmull-Rom curve through `points` (Vector3s), into `out`: three.js's CatmullRomCurve3
 * getPoint, step for step, but with its cubic in plain numbers. Three's keeps the cubic's terms in a closure, and every point it gave boxed
 * twelve numbers onto the heap (#1781).
 */
export function curvePoint(points: readonly THREE.Vector3[], u: number, out: THREE.Vector3): THREE.Vector3 {
  const l = points.length;
  const p = (l - 1) * u;
  let i = Math.floor(p);
  let w = p - i;
  if (w === 0 && i === l - 1) {
    i = l - 2;
    w = 1;
  }
  const a = points[i];
  const b = points[i + 1];
  const first = i === 0 ? null : points[i - 1];
  const last = i + 2 < l ? points[i + 2] : null;
  // Beyond either end, the end's own span carried on as far again (as three's does).
  const x0 = first ? first.x : points[0].x - points[1].x + points[0].x;
  const y0 = first ? first.y : points[0].y - points[1].y + points[0].y;
  const z0 = first ? first.z : points[0].z - points[1].z + points[0].z;
  const x3 = last ? last.x : points[l - 1].x - points[l - 2].x + points[l - 1].x;
  const y3 = last ? last.y : points[l - 1].y - points[l - 2].y + points[l - 1].y;
  const z3 = last ? last.z : points[l - 1].z - points[l - 2].z + points[l - 1].z;
  let dt0 = Math.pow(sq(x0 - a.x, y0 - a.y, z0 - a.z), 0.25);
  let dt1 = Math.pow(sq(a.x - b.x, a.y - b.y, a.z - b.z), 0.25);
  let dt2 = Math.pow(sq(b.x - x3, b.y - y3, b.z - z3), 0.25);
  if (dt1 < 1e-4) dt1 = 1;
  if (dt0 < 1e-4) dt0 = dt1;
  if (dt2 < 1e-4) dt2 = dt1;
  return out.set(hermite(x0, a.x, b.x, x3, dt0, dt1, dt2, w), hermite(y0, a.y, b.y, y3, dt0, dt1, dt2, w), hermite(z0, a.z, b.z, z3, dt0, dt1, dt2, w));
}

function sq(dx: number, dy: number, dz: number) {
  return dx * dx + dy * dy + dz * dz;
}

/** One axis of the curve's span from x1 to x2 at `w`, as three's CubicPoly works it out (initNonuniformCatmullRom, then calc). */
function hermite(x0: number, x1: number, x2: number, x3: number, dt0: number, dt1: number, dt2: number, w: number) {
  let t1 = (x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1;
  let t2 = (x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2;
  t1 *= dt1;
  t2 *= dt1;
  const c2 = -3 * x1 + 3 * x2 - 2 * t1 - t2;
  const c3 = 2 * x1 - 2 * x2 + t1 + t2;
  const w2 = w * w;
  const w3 = w2 * w;
  return x1 + t1 * w + c2 * w2 + c3 * w3;
}

/**
 * Vertex normals as three.js's computeVertexNormals makes them (each triangle's area-weighted normal added to its corners, then made unit
 * length), worked on the flat arrays so it makes nothing: through Vector3s it allocated as it went (#1781).
 */
export function flatNormals(pos: ArrayLike<number>, index: ArrayLike<number>, out: Numbers & { fill(value: number): unknown }): void {
  out.fill(0);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3;
    const b = index[t + 1] * 3;
    const c = index[t + 2] * 3;
    const cbx = pos[c] - pos[b];
    const cby = pos[c + 1] - pos[b + 1];
    const cbz = pos[c + 2] - pos[b + 2];
    const abx = pos[a] - pos[b];
    const aby = pos[a + 1] - pos[b + 1];
    const abz = pos[a + 2] - pos[b + 2];
    const nx = cby * abz - cbz * aby;
    const ny = cbz * abx - cbx * abz;
    const nz = cbx * aby - cby * abx;
    out[a] += nx;
    out[a + 1] += ny;
    out[a + 2] += nz;
    out[b] += nx;
    out[b + 1] += ny;
    out[b + 2] += nz;
    out[c] += nx;
    out[c + 1] += ny;
    out[c + 2] += nz;
  }
  for (let v = 0; v < out.length; v += 3) {
    const len = Math.sqrt(out[v] * out[v] + out[v + 1] * out[v + 1] + out[v + 2] * out[v + 2]) || 1;
    out[v] /= len;
    out[v + 1] /= len;
    out[v + 2] /= len;
  }
}

// A buckled belt -------------------------------------------------------------------------------------

let weave: THREE.CanvasTexture | null = null;
/** The webbing's texture: a fine diagonal twill in dark grey, with a row of stitching just inside each edge. u across the strip, v along it. */
export function webbingMaterial(base = 0x2b2d30): THREE.MeshStandardMaterial {
  if (!weave) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    if (!g) throw new TypeError('webbingMaterial: no 2D context');
    g.fillStyle = '#2b2d30';
    g.fillRect(0, 0, 64, 128);
    g.strokeStyle = 'rgba(190,194,198,0.22)';
    g.lineWidth = 1.2;
    for (let i = -128; i < 192; i += 5) {
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(64, i + 64);
      g.stroke();
    }
    g.fillStyle = 'rgba(214,218,220,0.55)';
    for (const x of [6, 58]) for (let y = 0; y < 128; y += 8) g.fillRect(x - 0.7, y, 1.4, 5); // the edge stitching, dashes
    g.fillStyle = 'rgba(0,0,0,0.5)';
    for (const x of [2, 62]) g.fillRect(x - 1, 0, 2, 128); // the darker selvedge
    weave = new THREE.CanvasTexture(c);
    weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
    weave.colorSpace = THREE.SRGBColorSpace;
    weave.anisotropy = 4;
  }
  return new THREE.MeshStandardMaterial({ color: base === 0x2b2d30 ? 0xffffff : base, map: weave, roughness: 0.92 });
}

/** The steel tongue plate: a rounded plate with a long slot for the webbing across its top and the latch's hole low down. Its top is at y 0, the plate hangs down. */
export function tongueGeometry({ w = 0.038, h = 0.082, t = 0.004 }: { w?: number; h?: number; t?: number } = {}): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const r = 0.008;
  shape.moveTo(-w / 2 + r, 0);
  shape.lineTo(w / 2 - r, 0);
  shape.quadraticCurveTo(w / 2, 0, w / 2, -r);
  shape.lineTo(w / 2 - 0.006, -h + 0.016);
  shape.quadraticCurveTo(w / 2 - 0.006, -h, w / 2 - 0.014, -h);
  shape.lineTo(-w / 2 + 0.014, -h);
  shape.quadraticCurveTo(-w / 2 + 0.006, -h, -w / 2 + 0.006, -h + 0.016);
  shape.lineTo(-w / 2, -r);
  shape.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
  const slot = new THREE.Path();
  slot.absellipse(0, -0.016, w * 0.36, 0.0045, 0, Math.PI * 2, false); // the webbing's slot
  const hole = new THREE.Path();
  hole.absellipse(0, -h + 0.024, 0.0065, 0.0065, 0, Math.PI * 2, false); // the latch's hole
  shape.holes.push(slot, hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -t / 2);
  return g;
}

/**
 * A three-point belt with a proper buckle, for the UTV (and anything else that wants one): flat woven webbing with stitched edges, a steel
 * D-loop on the cage at the shoulder, a spring-loaded inertia reel at the foot of the belt, a steel tongue with its slot for the webbing and
 * its latch hole, and a buckle on a short strap out of the seat's crease, a black housing with a slot, a red release button and an arrow.
 * Worn, the webbing runs shoulder to chest to the tongue and the lap part from the reel across the lap to it, and the tongue stands
 * clicked into the buckle's slot; stowed, the webbing hangs from the loop down the seat back with the tongue parked on a stop button.
 * The group is `belt_<name>` with `stowed` and `worn` children (poseUtvBelts); the fixed parts (loop, reel, buckle, its strap) are on it.
 *   top: the D-loop; low: the reel; buckle: the buckle housing's top centre; hip: the seat point.
 */
export function buildBuckledBelt(
  name: string,
  { top, low, buckle, hip, faceZ = null, stowedRun = null, mats = {} }: BeltAnchors & { faceZ?: number | null; stowedRun?: readonly V3[] | null; mats?: KitMats },
): THREE.Group {
  const m = { ...cabMats(), ...mats };
  const web = mats.webbing ?? webbingMaterial();
  const group = new THREE.Group();
  group.name = `belt_${name}`;
  group.userData.keep = true;
  const stowed = new THREE.Group();
  stowed.name = 'stowed';
  const worn = new THREE.Group();
  worn.name = 'worn';
  worn.visible = false;
  group.add(stowed, worn);
  const tongueAt = [buckle[0], buckle[1] + 0.075, buckle[2]]; // where the tongue's slot is when it is clicked in: just above the housing
  // Stowed: down from the loop over the seat back's face to the parked tongue, which hangs on the webbing's end just above the reel.
  const fz = faceZ ?? low[2] + 0.025; // the seat back's face, where it hangs when the loop is behind the seat
  const park = [low[0], low[1] - 0.02, fz]; // the tongue parked low, so the webbing hangs the whole way down the seat back
  const over = faceZ === null ? [(top[0] + park[0]) / 2, (top[1] + park[1]) / 2, (top[2] + park[2]) / 2 + 0.012] : [top[0], top[1] - 0.03, (top[2] + fz) / 2 + 0.03]; // over the top of the seat back
  // `stowedRun`, when the caller gives it, is the webbing's whole path from the D-loop down the seat back to the reel (the top anchor to the
  // bottom one), lying flat on the face; the tongue then hangs on the webbing just above the reel.
  const run0 = stowedRun ?? [top, over, [park[0], Math.min(top[1] - 0.07, park[1] + 0.5), fz - 0.002], park];
  mesh(ribbonGeometry(run0, 0.046, 0.0032, [0, 0, 1], { uv: true }), web, stowed, 'beltWebbing');
  const end = run0[run0.length - 1];
  const parked = mesh(tongueGeometry(), m.steel, stowed, 'beltTongue');
  parked.position.set(end[0], end[1] + (stowedRun ? 0.09 : -0.012), end[2] + 0.003);
  if (!stowedRun) mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 12).rotateX(Math.PI / 2), m.plastic, stowed, 'beltStop').position.set(park[0], park[1] - 0.095, park[2] + 0.004); // the button the tongue parks on
  // Worn: the run from the loop to the tongue and from the reel to it, ending in the tongue's slot.
  const run = beltRun({ top, low, buckle: tongueAt, hip });
  mesh(ribbonGeometry(run.lap, 0.046, 0.0032, [0, 1, 0.4], { uv: true }), web, worn, 'beltLap');
  mesh(ribbonGeometry(run.diagonal, 0.046, 0.0032, [0, 0.3, 1], { uv: true }), web, worn, 'beltSash');
  const tongue = mesh(tongueGeometry(), m.steel, worn, 'beltTongueWorn');
  tongue.position.set(tongueAt[0], tongueAt[1], tongueAt[2]);
  tongue.rotation.x = -0.35; // laid back with the lap, its bottom into the buckle's slot
  // The fixed parts. The D-loop: a flat steel plate bolted to the cage's bar with the webbing through a slot, and the bolt's head.
  const loop = mesh(tongueGeometry({ w: 0.056, h: 0.05, t: 0.005 }), m.steel, group, 'beltLoop');
  loop.position.set(top[0], top[1] + 0.012, top[2]);
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8).rotateX(Math.PI / 2), m.chrome, group, 'beltLoopBolt').position.set(top[0], top[1] + 0.022, top[2] + 0.004);
  // The reel: a black housing with a rounded cover on the face, the webbing's slot at its top, and two bolts.
  mesh(rounded(0.066, 0.1, 0.044, 0.012), m.plastic, group, 'beltReel').position.set(low[0], low[1], low[2]);
  mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 18).rotateX(Math.PI / 2), m.greyPlastic, group, 'beltReelCover').position.set(low[0], low[1] - 0.01, low[2] + 0.025);
  mesh(rounded(0.05, 0.008, 0.01, 0.003), m.dark, group, 'beltReelSlot').position.set(low[0], low[1] + 0.05, low[2] + 0.012);
  for (const dy of [-0.034, 0.034]) mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 6).rotateX(Math.PI / 2), m.chrome, group).position.set(low[0], low[1] + dy, low[2] + 0.026);
  // The buckle: a strap from the seat's crease, a black housing with the tongue's slot on its top, the red release button on its face
  // with an arrow, and a stamped steel frame round its lower part.
  const sx = buckle[0];
  mesh(ribbonGeometry([[sx, buckle[1] - 0.14, buckle[2] - 0.02], [sx, buckle[1] - 0.07, buckle[2] - 0.005]], 0.03, 0.005, [1, 0, 0], { uv: true }), web, group, 'beltStalk');
  mesh(rounded(0.04, 0.078, 0.026, 0.008), m.plastic, group, 'beltBuckle').position.set(sx, buckle[1] - 0.04, buckle[2]);
  mesh(rounded(0.043, 0.036, 0.029, 0.006), m.steel, group, 'beltBuckleFrame').position.set(sx, buckle[1] - 0.063, buckle[2]);
  mesh(rounded(0.03, 0.0035, 0.006, 0.0015), m.dark, group, 'beltBuckleSlot').position.set(sx, buckle[1] + 0.0005, buckle[2]);
  mesh(rounded(0.024, 0.02, 0.008, 0.004), mats.button ?? m.red, group, 'beltButton').position.set(sx, buckle[1] - 0.026, buckle[2] + 0.0135);
  const arrow = new THREE.Shape([new THREE.Vector2(0, 0.007), new THREE.Vector2(0.006, -0.004), new THREE.Vector2(-0.006, -0.004)]);
  mesh(new THREE.ShapeGeometry(arrow), m.chrome, group, 'beltButtonArrow').position.set(sx, buckle[1] - 0.027, buckle[2] + 0.0176);
  return group;
}

/**
 * Whether a seat's worn belt is drawn, belted or not (`belted`): not while it is being laid over a girl for the first time, when the
 * seat's own shape would go through her, so the belt stays stowed the few frames that takes (#1818). A belt laid over her before, being
 * laid again for a hood or a layer, goes on being drawn and followed as it was until the new lay is done.
 */
export function beltShown(belt: THREE.Object3D | null | undefined, belted: unknown): boolean {
  return !!belted && !(belt?.userData.laying && !belt.userData.follow);
}

const SAMPLE_BELT = { top: [0.2, 1.0, -0.2], low: [0.2, 0.2, -0.2], buckle: [-0.1, 0.4, 0], hip: [-0.05, 0.3, -0.05] } satisfies BeltAnchors;

/** What the belts kit holds (#1895, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Belts',
  about: 'Seat belts for the vehicles: webbing ribbons, the tongue, a stowed and a worn belt with its loop, reel and buckle',
  helpers: {
    beltRun: 'a belt\'s run, as points',
    ribbonCorners: 'a ribbon\'s corners, as numbers',
    ribbonIndex: 'a ribbon\'s index, as numbers',
    wornBeltGeometry: 'laid over the girl wearing it from her fitting, not built by a place',
    WornBelt: 'the worn belt laid over a girl each frame, not built by a place',
    curvePoint: 'a point on a curve',
    flatNormals: 'normals, as numbers',
    beltShown: 'whether a belt shows, a yes or no',
  },
  pieces: [
    {
      name: 'buildSeatBelt', about: 'A plain lap-and-diagonal belt with `stowed` and `worn` children (the worn one hidden) and its fixed loop, reel and buckle',
      takes: 'name, { top, low, buckle, hip, lapOnly, mats }', sample: (): THREE.Object3D => {
        const belt = buildSeatBelt('sample', SAMPLE_BELT);
        for (const child of belt.children) child.visible = true;
        return belt;
      },
    },
    {
      name: 'buildBuckledBelt', about: 'A three-point belt with woven stitched webbing, a steel tongue, D-loop, inertia reel and a buckle with its red button',
      takes: 'name, { top, low, buckle, hip, faceZ, stowedRun, mats }', sample: (): THREE.Object3D => {
        const belt = buildBuckledBelt('sample', SAMPLE_BELT);
        for (const child of belt.children) child.visible = true;
        return belt;
      },
    },
    {
      name: 'ribbonGeometry', about: 'A flat ribbon of webbing along a path, its face turned towards `face`, optionally with UVs for the weave',
      takes: 'points, width, thick, face, { uv }', sample: () => sampleMesh(ribbonGeometry([[0, 0, 0], [0, 0.4, 0.05], [0, 0.8, 0]], 0.046, 0.003), webbingMaterial()),
    },
    {
      name: 'seatBeltWornGeometry', about: 'The worn webbing of a seat belt in the seat\'s own shape, before anyone is laid in it',
      takes: '{ top, low, buckle, hip, lapOnly }', sample: () => sampleMesh(seatBeltWornGeometry(SAMPLE_BELT)),
    },
    {
      name: 'webbingMaterial', about: 'The belt webbing\'s material: a dark grey twill with stitched edges, u across the strip and v along it',
      takes: 'base colour', sample: () => texturePanel(webbingMaterial().map ?? new THREE.Texture(), 0.5, 1),
    },
    {
      name: 'tongueGeometry', about: 'The steel tongue plate with its webbing slot and latch hole, its top at y 0 and the plate hanging down',
      takes: '{ w, h, t }', sample: () => sideBySide([sampleMesh(tongueGeometry()), sampleMesh(tongueGeometry({ w: 0.056, h: 0.05, t: 0.005 }))]),
    },
  ],
};
