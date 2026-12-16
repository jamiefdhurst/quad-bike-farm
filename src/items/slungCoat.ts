import * as THREE from 'three';
import { COAT_COLLAR_COLOUR } from '../npc/coats.js';

// A wax jacket a girl has slung over a gate's top bar or across a quad's front rack and left there (#186, npc/coats.js). Thrown over by its
// shoulders as people do: the back of the coat hangs down one side, its yoke seam across it and its hem at the bottom, with the sleeves
// hanging beside it to their storm cuffs; the two fronts hang down the other side, or on a rack lie folded back across it, the storm flap
// with its brass studs down the opening and a bellows pocket with its flap low on each. The corduroy collar lies over the fold. Waxed cotton
// goes pale where it is folded and creased, so the cloth is shaded paler along the fold and the creases and mottled all over.
//
// Its frame: the bar it hangs over runs along x, at the origin (the top of the bar, or a rack's front rail); the back hangs towards +z, the
// fronts towards -z. On a rack, `flat` m of the fronts lie back along -z, rising `rise` m from the rack's top to the front rail.

const smooth01 = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};
const hash = (a: number, b: number): number => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const SLUNG_COAT = {
  width: 0.5, // across the shoulders
  back: 0.6, // the back's drop from the fold to the hem
  fronts: 0.62, // the fronts' length from the fold to their hem: a little longer, so the back's hem doesn't show under them as a strip
  wrap: 0.032, // the fold's radius round the bar
  thick: 0.006, // the waxed cotton, doubled with its lining
  sleeve: 0.5, // the sleeves' drop
  sleeveRadius: 0.05,
};

/** A point on the cloth's line across the bar, and its distance along it from the top of the bar. */
export interface ProfilePoint {
  z: number;
  y: number;
  s: number;
}

/** How the cloth lies at `x` across and `s` along: [out from the line, down, shade, out to the side]. */
type ClothShape = (x: number, s: number) => [number, number, number, number];

/**
 * The cloth's line across the bar, as [z, y] points along its length from the fronts' hem to the back's hem, and each one's distance `s`
 * from the fold on the back's side (negative on the fronts'). Pure, for the tests.
 */
export function coatProfile({ flat = 0, rise = 0, back = SLUNG_COAT.back, fronts = SLUNG_COAT.fronts, wrap = SLUNG_COAT.wrap, steps = 48 } = {}): ProfilePoint[] {
  const pts: [number, number][] = [];
  const arc = (cz: number, cy: number, a0: number, a1: number, n: number): void => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([cz + wrap * Math.cos(a), cy + wrap * Math.sin(a)]);
    }
  };
  const drop = Math.max(0.02, fronts - flat);
  const hang = (z: number, y0: number, len: number, n: number, way: number): void => {
    for (let i = n; i >= 0; i--) pts.push([z + way * 0.06 * (i / n) ** 2 * len, y0 - (len * i) / n]);
  };
  // The fronts' hang (or on a rack their curl over the back of it), up and over the back fold, along the top, over the bar and down the back.
  hang(-flat - wrap, -rise, drop, Math.round(steps * 0.3), -1);
  arc(-flat, -rise, Math.PI, Math.PI / 2, 6);
  if (flat > 0) for (let i = 1; i < 8; i++) pts.push([-flat + (flat * i) / 8, -rise + wrap + (rise * i) / 8]);
  const top = pts.length; // the top of the bar: where the back's side starts
  arc(0, 0, Math.PI / 2, 0, 6);
  const n = Math.round(steps * 0.45);
  for (let i = 1; i <= n; i++) pts.push([wrap + 0.06 * (i / n) ** 2 * back, (-back * i) / n]);
  // Distance along it, from the top of the bar.
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return pts.map((p, i) => ({ z: p[0], y: p[1], s: lens[i] - lens[top] }));
}

/**
 * A sheet along the profile, `x0..x1` across, `lift` m out from the line, its points moved out by `shape(x, s)` ([out, unused, shade]);
 * outer and inner faces and its edges.
 */
function sheet(profile: ProfilePoint[], x0: number, x1: number, cols: number, shape: ClothShape, inside = 0.62, lift = 0): THREE.BufferGeometry {
  const P: number[] = [];
  const C: number[] = [];
  const index: number[] = [];
  const n = profile.length;
  // The outward normal of the line at each point: away from the bar.
  const normals = profile.map((_p, i): [number, number] => {
    const a = profile[Math.max(0, i - 1)];
    const b = profile[Math.min(n - 1, i + 1)];
    const tz = b.z - a.z;
    const ty = b.y - a.y;
    const l = Math.hypot(tz, ty) || 1;
    return [-ty / l, tz / l];
  });
  const layer = (out: boolean): number => {
    const start = P.length / 3;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= cols; j++) {
        const x = x0 + ((x1 - x0) * j) / cols;
        const [bulge, dy = 0, shade, dx = 0] = shape(x, profile[i].s);
        const k = lift + bulge + (out ? SLUNG_COAT.thick : 0);
        P.push(x + dx, profile[i].y + dy + normals[i][1] * k, profile[i].z + normals[i][0] * k);
        const g = out ? shade : shade * inside;
        C.push(g, g, g);
      }
    }
    return start;
  };
  const o = layer(true);
  const inn = layer(false);
  const w = cols + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * w + j;
      index.push(o + a, o + a + 1, o + a + w, o + a + 1, o + a + w + 1, o + a + w);
      index.push(inn + a, inn + a + w, inn + a + 1, inn + a + 1, inn + a + w, inn + a + w + 1);
    }
  }
  // Its four edges, outer to inner.
  const edge = (ids: number[]): void => {
    for (let k = 0; k < ids.length - 1; k++) index.push(o + ids[k], inn + ids[k], o + ids[k + 1], o + ids[k + 1], inn + ids[k], inn + ids[k + 1]);
  };
  edge(Array.from({ length: n }, (_, i) => i * w));
  edge(Array.from({ length: n }, (_, i) => i * w + cols));
  edge(Array.from({ length: w }, (_, j) => j));
  edge(Array.from({ length: w }, (_, j) => (n - 1) * w + j));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Shades of the colour as vertex colours: `geo`'s grey shades times the colour. */
function tinted(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const col = geo.attributes.color;
  for (let i = 0; i < col.count; i++) col.setXYZ(i, c.r * col.getX(i), c.g * col.getX(i), c.b * col.getX(i));
  return geo;
}

/**
 * The coat (`color`, a wax jacket's from coats.js) slung over a bar: { flat, rise } for a rack (see the header), and `back` shorter where it
 * would reach the ground. Returns a group, its origin on the bar's top.
 */
export function buildSlungCoat(color: THREE.ColorRepresentation, { flat = 0, rise = 0, back = SLUNG_COAT.back, fronts = SLUNG_COAT.fronts } = {}): THREE.Group {
  const C = SLUNG_COAT;
  const g = new THREE.Group();
  g.name = 'slungCoat';
  const profile = coatProfile({ flat, rise, back, fronts });
  const half = C.width / 2;
  const sMin = profile[0].s;
  const sMax = profile[profile.length - 1].s;
  // The cloth: soft folds deepening towards the hems, the opening down the fronts, pale where it is folded or creased, mottled wax.
  // Where it hangs free (not lying on a rack's top): how far down from where it leaves the bar or the rack, 0..1.
  const hangOf = (s: number): number => (s > 0 ? smooth01((s - C.wrap) / (sMax - C.wrap)) : smooth01((-s - flat - C.wrap * 2) / Math.max(0.05, -sMin - flat - C.wrap * 2)));
  const cloth: ClothShape = (x, s) => {
    const down = hangOf(s);
    const side = s > 0 ? 0.6 : 2.1;
    // A few big soft folds falling from the bar, with smaller ones between, deepening towards the hem.
    const fold = Math.sin(x * 11 + side) * 0.6 + Math.sin(x * 23 + 1.3 + side) * 0.4;
    const edge = smooth01((Math.abs(x) - (half - 0.05)) / 0.05); // its sides turn back in a little
    const out = 0.009 + (0.006 + 0.024 * down) * fold - 0.014 * edge * down;
    // The hem hangs unevenly, and it flares out a little as it falls.
    const dy = -0.022 * down * down * (0.5 + 0.5 * Math.sin(x * 9 + side * 2));
    const dx = x * 0.07 * down;
    // Waxed cotton: pale where it is folded over the bar and along the creases' ridges, darker in their hollows, mottled with wear.
    const crease = fold * (0.07 + 0.12 * down);
    const streak = 0.09 * Math.sin(x * 71 + Math.sin(s * 9) * 2) * down; // fine creases running down it
    const worn = 0.2 * (1 - smooth01(Math.abs(s - (flat > 0 ? -flat / 2 : 0)) / (flat > 0 ? flat / 2 + 0.05 : 0.07)));
    const mottle = 0.1 * (hash(Math.round(x * 90), Math.round(s * 90)) - 0.5);
    const hem = (s > 0 ? s > sMax - 0.03 : s < sMin + 0.03) ? -0.14 : 0;
    const yoke = s > 0.15 && s < 0.162 ? -0.18 : 0; // the yoke's seam across the back
    const opening = s < -0.04 && Math.abs(x) < 0.006 ? -0.45 : 0; // the line down between the two fronts
    return [out, dy, 0.9 + worn + crease + streak + mottle + hem + yoke + opening, dx];
  };
  const wax = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, side: THREE.DoubleSide }); // the wax's dull sheen
  const body = new THREE.Mesh(tinted(sheet(profile, -half, half, 48, cloth), color), wax);
  body.name = 'slungCoatBody';
  g.add(body);

  // Patches laid on the cloth, a little out: from s0 to s1 along it and x0 to x1 across, `lift` m off it, shaded.
  const along = (s0: number, s1: number): ProfilePoint[] => {
    const [a, b] = [Math.min(s0, s1), Math.max(s0, s1)];
    const n = Math.max(3, Math.ceil((b - a) / 0.01));
    return Array.from({ length: n + 1 }, (_, i) => ({ ...pointAt(profile, a + ((b - a) * i) / n), s: a + ((b - a) * i) / n }));
  };
  const patch = (name: string, s0: number, s1: number, x0: number, x1: number, lift: number, shade: number, mat: THREE.Material = wax, col: THREE.ColorRepresentation = color): THREE.Mesh | null => {
    const prof = along(s0, s1);
    if (prof.length < 2) return null;
    // On the cloth as it lies there (its folds too), `lift` further out: the coat's own thickness and a little more.
    const geo = sheet(
      prof,
      x0,
      x1,
      4,
      (x, s) => {
        const [o, dy, , dx] = cloth(x, s);
        return [o, dy, shade * (0.96 + 0.08 * hash(Math.round(x * 80), Math.round(s * 80))), dx];
      },
      0.7,
      lift + SLUNG_COAT.thick,
    );
    const m = new THREE.Mesh(tinted(geo, col), mat);
    m.name = name;
    g.add(m);
    return m;
  };
  // The storm flap down the right front's edge, a shade darker, with brass studs.
  const frontEnd = sMin + 0.02;
  patch('slungCoatFlap', -0.05, frontEnd, 0.004, 0.038, 0.005, 0.62);
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.35, metalness: 0.75 });
  const studGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 10);
  for (let s = -0.09; s > frontEnd + 0.03; s -= 0.085) {
    const p = pointAt(profile, s);
    const stud = new THREE.Mesh(studGeo, brass);
    const n = outward(profile, s);
    const [o, dy, , dx] = cloth(0.021, s);
    const off = o + SLUNG_COAT.thick * 2 + 0.005 + 0.0015; // on the flap, just bedded into it
    stud.position.set(0.021 + dx, p.y + dy + n[1] * off, p.z + n[0] * off);
    stud.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, n[1], n[0]));
    stud.name = 'slungCoatStud';
    g.add(stud);
  }
  // A bellows pocket low on each front, its flap nearer the shoulders (the fronts hang from them).
  const fl = fronts;
  for (const sx of [-1, 1]) {
    patch('slungCoatPocket', -fl * 0.55, -fl * 0.86, sx * 0.07, sx * 0.21, 0.007, 0.86);
    patch('slungCoatPocketFlap', -fl * 0.5, -fl * 0.6, sx * 0.065, sx * 0.215, 0.011, 0.74);
  }
  // The corduroy collar lying over the fold, ribbed.
  const cord = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const collar = patch('slungCoatCollar', -0.065, 0.05, -0.085, 0.085, 0.008, 1, cord, COAT_COLLAR_COLOUR);
  if (collar) {
    const col = collar.geometry.attributes.color;
    const pos = collar.geometry.attributes.position;
    const base = new THREE.Color(COAT_COLLAR_COLOUR);
    for (let i = 0; i < col.count; i++) {
      const k = 0.85 + 0.15 * Math.sin(pos.getX(i) * 520); // the cord's ribs, across it
      col.setXYZ(i, base.r * k, base.g * k, base.b * k);
    }
  }
  // The sleeves hanging down the back's side from the shoulders, crumpled, to their storm cuffs.
  for (const sx of [-1, 1]) {
    // From the shoulder seam a little down the back's side (higher, they stood up over the bar), to just short of the hem.
    const from = C.wrap * 1.6 + 0.03;
    const len = Math.min(C.sleeve * (sx < 0 ? 1 : 0.86), sMax - from - 0.02); // the two unlike, one caught up shorter
    const rows: Ring[] = [];
    const n = 16;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const s = from + u * len;
      const p = pointAt(profile, s);
      const nz = outward(profile, s);
      // Flattened where it hangs against the coat, a crease at the elbow halfway down.
      const elbow = 1 - 0.18 * Math.exp(-(((u - 0.5) / 0.06) ** 2));
      const r = C.sleeveRadius * (1 - 0.18 * u) * (1 + 0.05 * Math.sin(u * 13 + sx)) * elbow * smooth01(0.35 + u * 4);
      const cuff = u > 1 - 0.05 / len;
      const cx = sx * (half - 0.035 + 0.02 * u) + cloth(sx * half, s)[3];
      const ring: Ring = [];
      for (let j = 0; j < 16; j++) {
        const a = (j / 16) * Math.PI * 2;
        const across = Math.cos(a) * r;
        const depth = Math.sin(a) * r * 0.6 + r * 0.6 + SLUNG_COAT.thick;
        const shade = (0.9 - 0.12 * Math.max(0, -Math.sin(a)) + 0.06 * (hash(i, j) - 0.5)) * (cuff ? 0.8 : 1);
        ring.push([cx + across, p.y + nz[1] * depth, p.z + nz[0] * depth, shade]);
      }
      rows.push(ring);
    }
    g.add(tube(rows, color, wax, 'slungCoatSleeve'));
  }
  for (const m of g.children) m.castShadow = true;
  return g;
}

/** The profile's point at distance `s` along it. */
function pointAt(profile: ProfilePoint[], s: number): { z: number, y: number } {
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1];
    const b = profile[i];
    if (s >= a.s && s <= b.s) {
      const t = (s - a.s) / (b.s - a.s || 1);
      return { z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t };
    }
  }
  return s < profile[0].s ? profile[0] : profile[profile.length - 1];
}

/** The outward line of the profile at `s`, [z, y]. */
function outward(profile: ProfilePoint[], s: number): [number, number] {
  const a = pointAt(profile, s - 0.01);
  const b = pointAt(profile, s + 0.01);
  const l = Math.hypot(b.z - a.z, b.y - a.y) || 1;
  return [-(b.y - a.y) / l, (b.z - a.z) / l];
}

/** A ring round a sleeve: [x, y, z, shade] for each point. */
type Ring = [number, number, number, number][];

/** Rings of [x, y, z, shade] into a closed tube with its end capped dark. */
function tube(rings: Ring[], color: THREE.ColorRepresentation, mat: THREE.Material, name: string): THREE.Mesh {
  const P: number[] = [];
  const C: number[] = [];
  const index: number[] = [];
  const n = rings[0].length;
  for (const ring of rings) {
    for (const [x, y, z, k] of ring) {
      P.push(x, y, z);
      C.push(k, k, k);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let j = 0; j < n; j++) {
      const a = r * n + j;
      const b = r * n + ((j + 1) % n);
      index.push(a, a + n, b, b, a + n, b + n);
    }
  }
  const last = rings[rings.length - 1];
  const mid = last.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n], [0, 0, 0]);
  const ci = P.length / 3;
  P.push(...mid);
  C.push(0.3, 0.3, 0.3);
  const start = (rings.length - 1) * n;
  for (let j = 0; j < n; j++) index.push(start + j, start + ((j + 1) % n), ci);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(tinted(geo, color), mat);
  m.name = name;
  return m;
}
