import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The shapes of what the girls wear on their heads for the weather (accessories.js): a knitted beanie with a ribbed turn-up (a bobble on
// Jess's), sunglasses pushed up into her hair and a stretchy hair band. Each is built round her head as outfit.js measures it: a middle
// (`C`, the middle of her skull), her frame (`forward`, `right`, `up`) and how far out her head is that way (`radiusAt`), so it sits
// on her rather than on a stand-in. No DOM; outfit.js puts them on her head bone and squashes her hair under them.

export const BEANIE = {
  ribs: 46, // ribs round it
  ribDepth: 0.0016, // metres a rib stands proud of the groove between
  slack: 0.011, // metres the crown stands up off her head: a beanie isn't a swimming cap
  turnUp: 0.048, // metres of turn-up from its fold to its top edge
  turnOut: 0.0045, // how far the turn-up stands out from the hat under it
  frontEl: 0.6, // radians above the middle of her skull its fold sits at the front (across her forehead, clear of her brows)
  sideEl: 0.06, // at the sides (over the tops of her ears)
  backEl: -0.32, // at the back (down over the back of her head)
  rows: 22, // rows from the crown to the turn-up
  turnRows: 7,
  groove: 0.28, // how much darker a groove is than a rib
  fleck: 0.07, // how much each stitch's colour wanders
  bobble: 0.03, // metres: the bobble's radius
};

/** Her head as outfit.js measures it: the middle of her skull and her frame there. */
export interface HeadFrame { C: THREE.Vector3, forward: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3 }

/** A point on her head and the way out there, for a flat piece laid on it. */
export interface HeadPlace { at: THREE.Vector3, out: THREE.Vector3 }

const smooth01 = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** A small hash for stitch-by-stitch variation: 0..1 from two integers. */
export function hash2(i: number, j: number): number {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** The height of the beanie's fold (radians above the middle of her skull) at `phi` round her head (0 her front). */
export function rimElevation(phi: number, p: typeof BEANIE = BEANIE): number {
  const c = Math.cos(phi);
  return p.sideEl + (p.frontEl - p.sideEl) * Math.max(0, c) + (p.backEl - p.sideEl) * Math.max(0, -c);
}

/** The direction from her skull's middle at `phi` round (0 her front, towards `right` positive) and `el` up. */
export function headDir(frame: HeadFrame, phi: number, el: number): THREE.Vector3 {
  const { forward, right, up } = frame;
  return new THREE.Vector3()
    .addScaledVector(forward, Math.cos(el) * Math.cos(phi))
    .addScaledVector(right, Math.cos(el) * Math.sin(phi))
    .addScaledVector(up, Math.sin(el));
}

/** Where a direction is round her head: { phi, el } (headDir's inverse). */
export function dirAngles(frame: HeadFrame, dir: THREE.Vector3): { phi: number, el: number } {
  const { forward, right, up } = frame;
  const f = dir.dot(forward);
  const r = dir.dot(right);
  return { phi: Math.atan2(r, f), el: Math.asin(Math.max(-1, Math.min(1, dir.dot(up)))) };
}

const rgb = (hex: THREE.ColorRepresentation): THREE.Color => new THREE.Color(hex);

/**
 * The beanie, in her root's frame. `frame`: { C, forward, right, up }. `snug(phi, el)`: how far from C the hat lies against her
 * (her head with her hair squashed under it). Returns a geometry with vertex colours: knitted ribs all over, a turn-up folded at its
 * fold and standing out over the hat, its inside lining hidden.
 */
export function beanieGeometry(
  frame: HeadFrame, snug: (phi: number, el: number) => number, colour: THREE.ColorRepresentation, p: typeof BEANIE = BEANIE,
): THREE.BufferGeometry {
  const cols = p.ribs * 4;
  const base = rgb(colour);
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const push = (dir: THREE.Vector3, r: number, shade: number): number => {
    const at = frame.C.clone().addScaledVector(dir, r);
    positions.push(at.x, at.y, at.z);
    colours.push(base.r * shade, base.g * shade, base.b * shade);
    return positions.length / 3 - 1;
  };
  // The crown: one point at the top, where the ribs gather.
  const crown = push(frame.up.clone(), snug(0, Math.PI / 2) + p.slack, 1 - p.groove * 0.5);
  const rows: number[][] = []; // rows[j][i]
  for (let i = 0; i < cols; i++) {
    const phi = (i / cols) * Math.PI * 2;
    const ribWave = 0.5 + 0.5 * Math.cos((i / cols) * p.ribs * Math.PI * 2); // 1 on a rib, 0 in a groove
    const rimEl = rimElevation(phi, p);
    const r0 = snug(phi, rimEl);
    const topEl = rimEl + p.turnUp / r0;
    const col: number[] = [];
    const add = (el: number, out: number, rib: number, row: number): void => {
      const dir = headDir(frame, phi, el);
      const r = snug(phi, el) + out + rib * p.ribDepth * ribWave;
      const shade = (1 - p.groove * (1 - ribWave)) * (1 - p.fleck + 2 * p.fleck * hash2(i, row));
      col.push(push(dir, r, shade));
    };
    // From just under the crown down to the turn-up's top edge: slack at the crown, easing to snug at the turn-up.
    for (let j = 1; j <= p.rows; j++) {
      const t = j / p.rows;
      const el = Math.PI / 2 - (Math.PI / 2 - topEl) * t;
      const slack = p.slack * (1 - smooth01(t * 1.15));
      add(el, slack, Math.min(1, t * 3), j);
    }
    // The turn-up: its top edge stepping out, down its face to the fold, round the fold and a little way up inside (hidden).
    add(topEl - 0.0015 / r0, p.turnOut * 0.75, 1, 100);
    for (let m = 0; m <= p.turnRows; m++) {
      const t = m / p.turnRows;
      const el = topEl - 0.003 / r0 - (topEl - 0.003 / r0 - rimEl) * t;
      add(el, p.turnOut + 0.0012 * Math.sin(Math.PI * t), 1.4, 101 + m);
    }
    add(rimEl - 0.003 / r0, p.turnOut * 0.5, 0.8, 120);
    add(rimEl + 0.002 / r0, -0.0006, 0, 121);
    add(rimEl + 0.03 / r0, -0.0012, 0, 122);
    rows.push(col);
  }
  const n = rows[0].length;
  for (let i = 0; i < cols; i++) {
    const a = rows[i];
    const b = rows[(i + 1) % cols];
    index.push(crown, b[0], a[0]);
    for (let j = 0; j < n - 1; j++) index.push(a[j], b[j], a[j + 1], b[j], b[j + 1], a[j + 1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** The bobble: a ball of yarn ends, fluffy rather than round, centred on the origin. */
export function bobbleGeometry(colour: THREE.ColorRepresentation, radius = BEANIE.bobble): THREE.BufferGeometry {
  // One point where faces meet, so it shades smooth and soft rather than cut like a gem.
  const ico = new THREE.IcosahedronGeometry(radius, 5);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  const geo = mergeVertices(ico);
  const pos = geo.attributes.position;
  const base = rgb(colour).multiplyScalar(1.08);
  const colours: number[] = [];
  const v = new THREE.Vector3();
  // The same point in each face that shares it gets the same tuft: keyed by where it is.
  const tuft = (x: THREE.Vector3): number => hash2(Math.round(x.x * 4000), Math.round(x.y * 4000) * 7 + Math.round(x.z * 4000));
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const h = tuft(v);
    // Soft lumps of gathered yarn, and a fuzz of loose ends that's finer than the lumps.
    const lumpy = 1 + 0.07 * Math.sin(v.x * 150) * Math.sin(v.y * 140 + 1) * Math.sin(v.z * 160 + 2);
    v.multiplyScalar(lumpy * (0.94 + 0.14 * h * h));
    pos.setXYZ(i, v.x, v.y, v.z);
    const s = 0.7 + 0.45 * h; // ends of yarn in and out of the light
    colours.push(base.r * s, base.g * s, base.b * s);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  return geo;
}

export const SUNGLASSES = {
  lensTop: 0.056, // metres across a lens at its top
  lensBottom: 0.047, // and at its bottom: a wayfarer's slant
  lensHigh: 0.041,
  corner: 0.012,
  rim: 0.0042, // the frame round each lens
  bridge: 0.014, // between the lenses
  depth: 0.0042, // the frame's thickness
  arm: 0.115, // metres along each arm
  armThick: 0.0034,
  el: 0.9, // radians above her front they sit, up on her head above her hairline
  sink: 0.0025, // how far into her hair the frame's underside sits
  tuck: 0.008, // how far into her hair an arm's end goes
};

/** A lens's outline as a Shape, centred on (cx, 0), grown by `grow` all round. */
function lensShape(cx: number, grow: number, p: typeof SUNGLASSES = SUNGLASSES): THREE.Shape {
  const top = p.lensTop / 2 + grow;
  const bottom = p.lensBottom / 2 + grow;
  const h = p.lensHigh / 2 + grow;
  const c = Math.min(p.corner + grow, h);
  const s = new THREE.Shape();
  s.moveTo(cx - top + c, h);
  s.lineTo(cx + top - c, h);
  s.quadraticCurveTo(cx + top, h, cx + top, h - c);
  s.lineTo(cx + bottom, -h + c * 1.4);
  s.quadraticCurveTo(cx + bottom, -h, cx + bottom - c * 1.4, -h);
  s.lineTo(cx - bottom + c * 1.4, -h);
  s.quadraticCurveTo(cx - bottom, -h, cx - bottom, -h + c * 1.4);
  s.lineTo(cx - top, h - c);
  s.quadraticCurveTo(cx - top, h, cx - top + c, h);
  return s;
}

/** Where a lens's middle is across the glasses (its right one; the left is the mirror). */
export const lensCentre = (p: typeof SUNGLASSES = SUNGLASSES): number => p.bridge / 2 + p.lensTop / 2;
/** The hinge's point at an end of the frame: its top outside corner (x across, y up the lens). */
export const hingeAt = (p: typeof SUNGLASSES = SUNGLASSES): { x: number, y: number } => ({ x: lensCentre(p) + p.lensTop / 2 + p.rim, y: p.lensHigh / 2 - 0.004 });

/**
 * The frame and the lenses laid flat (x across, y from the lenses' bottoms to their tops, z out of the lenses' faces), the frame from
 * z 0 to `depth` and the lenses in its middle. Returns { frame, lenses } geometries.
 */
export function sunglassesFlat(p: typeof SUNGLASSES = SUNGLASSES): { frame: THREE.BufferGeometry, lenses: THREE.BufferGeometry } {
  const opts = (depth: number): THREE.ExtrudeGeometryOptions => ({ depth, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 10 });
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    const cx = side * lensCentre(p);
    const rim = lensShape(cx, p.rim, p);
    rim.holes.push(new THREE.Path(lensShape(cx, 0, p).getPoints(24)));
    parts.push(new THREE.ExtrudeGeometry(rim, opts(p.depth - 0.0012)));
    // The hinge block on its outer top corner, where the arm folds.
    const h = hingeAt(p);
    const block = new THREE.BoxGeometry(0.006, 0.008, p.depth + 0.002);
    block.translate(side * (h.x - 0.002), h.y, p.depth / 2 - 0.0006);
    parts.push(block);
  }
  // The bridge: across the top between the lenses, a little arched.
  const bridge = new THREE.Shape();
  const bx = p.bridge / 2 + 0.003;
  const top = p.lensHigh / 2 + p.rim * 0.9;
  bridge.moveTo(-bx, top);
  bridge.lineTo(bx, top);
  bridge.lineTo(bx, top - 0.007);
  bridge.quadraticCurveTo(0, top - 0.0035, -bx, top - 0.007);
  bridge.lineTo(-bx, top);
  parts.push(new THREE.ExtrudeGeometry(bridge, opts(p.depth - 0.0012)));
  const frame = mergeAll(parts);
  const lenses = mergeAll([1, -1].map((side) => new THREE.ExtrudeGeometry(lensShape(side * lensCentre(p), 0.0008, p), opts(0.0008))));
  lenses.translate(0, 0, p.depth / 2 - 0.0008);
  return { frame, lenses };
}

/** Geometries merged without the addons (positions and normals only). */
function mergeAll(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const P: number[] = [];
  const N: number[] = [];
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    P.push(...ng.attributes.position.array);
    N.push(...ng.attributes.normal.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return out;
}

/**
 * Lays a flat piece (sunglassesFlat's) on her head: (x, y) on the flat is a way across and a way along from the spot it is centred on,
 * as far round her head as it is along the flat, and z is out from her hair. `place(x, y)`: the point on her head (root frame) and
 * the way out there, as { at, out } of Vector3s.
 */
export function layOnHead(geo: THREE.BufferGeometry, place: (x: number, y: number) => HeadPlace): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const { at, out } = place(v.x, v.y);
    const w = at.clone().addScaledVector(out, v.z);
    pos.setXYZ(i, w.x, w.y, w.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export const HAIR_BAND = {
  width: 0.024, // metres across the band
  thick: 0.0026, // how far it stands off her hair
  tilt: 0.62, // radians its plane leans forward over the top of her head (and back under her hair at the nape)
  across: 7, // points across it
  round: 120, // points round it
  under: 0.08, // how far round from the top (as -cos) it starts going in under her hair: just behind her ears
};

/** Her hair band's plane: its middle line is `a` cos t + `b` sin t round from the top (t 0) through her sides, and `n` is across it. */
export function bandAxes(frame: HeadFrame, p: typeof HAIR_BAND = HAIR_BAND): { a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3 } {
  const a = frame.up.clone().multiplyScalar(Math.cos(p.tilt)).addScaledVector(frame.forward, Math.sin(p.tilt)).normalize();
  const b = frame.right.clone();
  const n = new THREE.Vector3().crossVectors(a, b).normalize();
  return { a, b, n };
}

/** How much of the way round (0 on top, 1 at the nape) is under her hair rather than on it. */
export const bandUnder = (t: number, p: typeof HAIR_BAND = HAIR_BAND): number => smooth01((-Math.cos(t) - p.under) / 0.3);

/**
 * The hair band, in her root's frame. `radius(dir, under)`: how far from C it lies that way (on her hair, or with `under` 0..1 down
 * under it on her scalp). Rounded edges that dip into her hair, so no gap shows under them; its colour with a faint knit of
 * stretch cotton along it.
 */
export function hairBandGeometry(
  frame: HeadFrame, radius: (dir: THREE.Vector3, under: number) => number, colour: THREE.ColorRepresentation, p: typeof HAIR_BAND = HAIR_BAND,
): THREE.BufferGeometry {
  const { a, b, n } = bandAxes(frame, p);
  const base = rgb(colour);
  const positions: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const across: number[] = [];
  for (let k = 0; k < p.across; k++) across.push(-1 + (2 * k) / (p.across - 1));
  const lift = (u: number): number => (Math.abs(u) > 0.99 ? -0.0006 : Math.abs(u) > 0.6 ? p.thick * 0.75 : p.thick);
  // The radii first, smoothed along the band, so a lump in her hair doesn't kink it.
  const raw: number[][] = [];
  for (let i = 0; i < p.round; i++) {
    const t = (i / p.round) * Math.PI * 2;
    const mid = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t));
    const u = bandUnder(t, p);
    raw.push(across.map((s) => radius(mid.clone().addScaledVector(n, (s * p.width) / 2 / 0.1).normalize(), u)));
  }
  const smoothed = raw.map((row, i) =>
    row.map((_, k) => {
      let s = 0;
      for (let d = -7; d <= 7; d++) s += raw[(i + d + p.round) % p.round][k];
      return s / 15;
    }),
  );
  const rows: number[][] = [];
  for (let i = 0; i < p.round; i++) {
    const t = (i / p.round) * Math.PI * 2;
    const mid = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t));
    rows.push(
      across.map((s, k) => {
        const dir = mid.clone().addScaledVector(n, (s * p.width) / 2 / 0.1).normalize();
        const at = frame.C.clone().addScaledVector(dir, smoothed[i][k] + lift(s));
        positions.push(at.x, at.y, at.z);
        const shade = (0.92 + 0.08 * Math.cos(i * 5.3)) * (0.95 + 0.1 * hash2(i, k)) * (Math.abs(s) > 0.6 ? 0.88 : 1);
        colours.push(base.r * shade, base.g * shade, base.b * shade);
        return positions.length / 3 - 1;
      }),
    );
  }
  for (let i = 0; i < p.round; i++) {
    const r0 = rows[i];
    const r1 = rows[(i + 1) % p.round];
    for (let k = 0; k < p.across - 1; k++) index.push(r0[k], r1[k], r0[k + 1], r1[k], r1[k + 1], r0[k + 1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // How far out its underside is at `t` round and `s` across (-1 to 1), for pressing her hair in under it.
  geo.userData.radiusAt = (t: number, s: number): number => {
    const u = ((((t / (Math.PI * 2)) % 1) + 1) % 1) * p.round;
    const i0 = Math.floor(u) % p.round;
    const fu = u - Math.floor(u);
    const w = THREE.MathUtils.clamp(((s + 1) / 2) * (p.across - 1), 0, p.across - 1.001);
    const k = Math.floor(w);
    const fw = w - k;
    const at = (i: number, kk: number): number => smoothed[i % p.round][kk];
    return (at(i0, k) * (1 - fu) + at(i0 + 1, k) * fu) * (1 - fw) + (at(i0, k + 1) * (1 - fu) + at(i0 + 1, k + 1) * fu) * fw;
  };
  return geo;
}
