// A ponytail: some days a girl ties her hair back. Dealt for each day of the farm from a stream of its own (so nobody's outfit moved),
// with each girl's chance in characters.js (ponytailChance). Her own hair is pulled in tight to her head (outfit.js), and the band, the
// tail and a few loose strands are built here as plain arrays: the tail in a frame of its own, x to her right, y up and z back from
// the band. It swings on a damped spring driven by how her head moves (swingStep). Pure. docs/decisions/girls.md, "A ponytail (#488)".

/** The elastic: black most days, now and then a colour. */
export const BAND_COLOURS = ['#151515', '#151515', '#151515', '#b8326a', '#2f6db0', '#d8b64a'];

export const DEFAULT_PONYTAIL_PARAMS = {
  stiffness: 40, // how hard the tail is pulled back to hanging (per second squared): about one swing a second
  damping: 3.5, // how quickly a swing dies away (per second)
  response: 0.12, // radians of swing a metre per second squared of her head's jolt throws it
  maxSwing: 0.6, // radians: the furthest it swings out from her back or to the side
  intoBack: 0.06, // radians: how far it may swing in towards her back before it lies on it
  windAir: 2.5, // m/s of air an ordinary day's wind (wind.js strength 1) puts past her hair
  blow: 0.0045, // radians the tail is blown out a (metre per second) squared of air past it: 0.45 riding at 10 m/s
  flutter: 0.12, // radians the tail flutters either way at `flutterFull` of air, and in proportion below it
  flutterFull: 10, // m/s of air at which it flutters its fullest
  strandBlow: 0.004, // metres a loose strand's end is blown a metre per second of air
  strandMax: 0.045, // metres at most
  wetDark: 0.7, // how much darker soaked hair is (as her own hair goes dark, effects/girlMud.ts)
  wetThin: 0.3, // how much slimmer across the tail is soaked: it clumps flat
  wetHeavy: 0.65, // how much less soaked hair blows and swings: heavy with water, the strands cling
};

export const PONYTAIL_PARAM_RANGES = {
  stiffness: [5, 120, 1],
  damping: [0.5, 12, 0.1],
  response: [0, 0.5, 0.01],
  maxSwing: [0.1, 1.2, 0.05],
  intoBack: [0, 0.3, 0.01],
  windAir: [0, 8, 0.1],
  blow: [0, 0.02, 0.0005],
  flutter: [0, 0.4, 0.01],
  flutterFull: [1, 30, 0.5],
  strandBlow: [0, 0.015, 0.0005],
  strandMax: [0, 0.1, 0.005],
  wetDark: [0, 0.95, 0.05],
  wetThin: [0, 0.7, 0.05],
  wetHeavy: [0, 1, 0.05],
};

/** The tail's shape, in metres. */
export const TAIL = {
  lift: 0.04, // how far it rises back out of the band before it falls
  liftAngle: 0.8, // radians above level it leaves the band at
  gathered: 0.012, // its radius under the band
  full: 0.034, // its radius at its thickest, just past the band
  end: 0.004, // its radius at the end
  taper: 0.5, // how it narrows from its thickest to its end: under 1 it keeps its thickness further down and thins near the end
  wide: 1.15, // across against deep: a tail lies a little flat
  deep: 0.8,
  clear: 0.004, // metres it keeps off her back
  rings: 22,
  sides: 12,
  wisps: 4, // thin strands splaying out of its end
  wispFrom: 0.7, // how far down the tail they start
  bendFrom: 0.01, // metres below the band where it starts to hang from her chest rather than her head (above, it is fixed to her head)
  bendTo: 0.06, // and below which it hangs from her chest alone
  intoHead: 0.05, // radians it may tip in towards her head from where it hangs at rest: her head down, it lies over the back of it
};

/** A short low ponytail at the nape (the tuner's, #1507): it leaves the band nearly straight down and is thinner and shorter, a work tail. */
export const LOW_TAIL = { ...TAIL, lift: 0.012, liftAngle: 0.15, full: 0.026, gathered: 0.011, wisps: 3 };

/**
 * Today's ponytail for a girl: whether she has one, and the band's colour. One draw each, always, so one girl's deal doesn't move
 * the other's.
 */
export function dealPonytail(random: () => number, chance = 0): { ponytail: boolean, band: string } {
  const on = random() < chance;
  const band = BAND_COLOURS[Math.min(BAND_COLOURS.length - 1, Math.floor(random() * BAND_COLOURS.length))];
  return { ponytail: on, band };
}

/** A point, or a direction: [x, y, z]. */
type P3 = number[];

/** A tube or a few of them as one: its points, its triangles and a shade for each point (`along` too, for a strand). */
export interface HairMesh { points: P3[], tris: number[][], shade: number[], along?: number[] }

type TailShape = typeof TAIL;
type PonytailParams = typeof DEFAULT_PONYTAIL_PARAMS;

/** The tail's swing: out behind her and to her right, how fast each is moving, and its clock for the flutter. */
export interface Swing { pitch: number, roll: number, vPitch: number, vRoll: number, t?: number }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth01 = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** The tail's radius `u` of the way down it (0 at the band, 1 at its end): gathered under the band, full just past it, then tapering. */
export function tailRadius(u: number, p: Pick<TailShape, 'gathered' | 'full' | 'end' | 'taper'> = TAIL): number {
  u = Math.max(0, Math.min(1, u));
  if (u < 0.08) return lerp(p.gathered, p.full * 0.9, smooth01(u / 0.08));
  if (u < 0.16) return lerp(p.full * 0.9, p.full, (u - 0.08) / 0.08);
  return lerp(p.end, p.full, Math.pow(1 - (u - 0.16) / 0.84, p.taper));
}

/**
 * The tail's middle line in its own frame ([0, y, z] points, 0 at the band): rising back out of the band at `liftAngle`, then falling
 * `drop` metres. `backAt(d)`, `d` metres below the band, is how far back her body's surface is there (null where there's none); the
 * line keeps its radius and `clear` off it, so it lies down her back rather than through it.
 */
export function tailPath(drop: number, backAt: (d: number) => number | null | undefined = () => null, p: TailShape = TAIL): P3[] {
  const n = p.rings;
  const c = [p.lift * Math.cos(p.liftAngle), p.lift * Math.sin(p.liftAngle)];
  const pts: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // A cubic from the band, out along the lift, to hanging straight down a little way back.
    const P = [[0, 0], c, [0.06, -drop * 0.3], [0, -drop]];
    const k = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    const z = P.reduce((s, q, j) => s + q[0] * k[j], 0);
    const y = P.reduce((s, q, j) => s + q[1] * k[j], 0);
    pts.push([0, y, z]);
  }
  // Off her back, then evened out so a push at one ring doesn't kink it, keeping clear after.
  const floor = pts.map(([, y], i) => {
    const b = backAt(-y);
    return b == null ? -Infinity : b + tailRadius(i / n, p) * p.deep + p.clear;
  });
  for (let i = 1; i <= n; i++) pts[i][2] = Math.max(pts[i][2], floor[i]);
  for (let pass = 0; pass < 3; pass++) {
    const z = pts.map((q) => q[2]);
    for (let i = 1; i < n; i++) pts[i][2] = Math.max(floor[i], (z[i - 1] + 2 * z[i] + z[i + 1]) / 4);
  }
  return pts;
}

/**
 * A tube along `path` ([x, y, z] points), its radius `radius(u)` (u 0 to 1 along it), `wide` across (x) and `deep` the other way.
 * `shade(a, u)` darkens it round and along (grooves of hair). Returns { points, tris, shade } with each ring `sides` points and the end
 * closed to a point.
 */
export function tube(path: P3[], radius: (u: number) => number,
  { sides = 8, wide = 1, deep = 1, shade = () => 1, side = [1, 0, 0] }:
  { sides?: number, wide?: number, deep?: number, shade?: (ang: number, u: number) => number, side?: P3 } = {}): HairMesh {
  const points: P3[] = [];
  const shades: number[] = [];
  const tris: number[][] = [];
  const n = path.length - 1;
  for (let i = 0; i <= n; i++) {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(n, i + 1)];
    const t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    // Across the tube: `side` made square to the line; the other way, square to both.
    const s = norm(sub(side, scale(t, dot(side, t))));
    const q = cross(t, s);
    const r = radius(i / n);
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2;
      const cx = Math.cos(ang) * r * wide;
      const cy = Math.sin(ang) * r * deep;
      points.push([path[i][0] + s[0] * cx + q[0] * cy, path[i][1] + s[1] * cx + q[1] * cy, path[i][2] + s[2] * cx + q[2] * cy]);
      shades.push(shade(ang, i / n));
    }
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k;
      const b = i * sides + ((k + 1) % sides);
      tris.push([a, a + sides, b], [b, a + sides, b + sides]);
    }
  }
  // Closed at both ends: a point in the middle of each end ring.
  const ends: [number, boolean][] = [[0, true], [n, false]];
  for (const [i, flip] of ends) {
    const mid = points.length;
    points.push([...path[i]]);
    shades.push(shade(0, i / n));
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k;
      const b = i * sides + ((k + 1) % sides);
      tris.push(flip ? [mid, b, a] : [mid, a, b]);
    }
  }
  return { points, tris, shade: shades };
}

/** Several tubes as one: { points, tris, shade }. */
export function merge(parts: HairMesh[]): HairMesh {
  const out: HairMesh = { points: [], tris: [], shade: [] };
  for (const part of parts) {
    const base = out.points.length;
    out.points.push(...part.points);
    out.shade.push(...part.shade);
    for (const t of part.tris) out.tris.push(t.map((i) => i + base));
  }
  return out;
}

/** Grooves of hair down a tube: darker every so often round it, a little lighter towards the end. */
export function hairShade(ang: number, u: number): number {
  return 0.8 + 0.14 * (0.5 + 0.5 * Math.cos(ang * 5 + u * 3)) + 0.06 * u;
}

/**
 * The tail, its wisps and the band, in the tail's frame. `drop`: metres from the band to its end; `backAt` as tailPath. Returns
 * { hair: { points, tris, shade }, band: { points, tris, shade }, path }.
 */
export function buildTail(drop: number, backAt: ((d: number) => number | null | undefined) | undefined, p: TailShape = TAIL):
  { hair: HairMesh, band: HairMesh, path: P3[] } {
  const path = tailPath(drop, backAt, p);
  const main = tube(path, (u) => tailRadius(u, p), { sides: p.sides, wide: p.wide, deep: p.deep, shade: hairShade });
  // The wisps: thin strands out of the tail's last third, splaying a little and running on past its end.
  const n = path.length - 1;
  const from = Math.round(p.wispFrom * n);
  const wisps: HairMesh[] = [];
  for (let w = 0; w < p.wisps; w++) {
    const across = (w / Math.max(1, p.wisps - 1) - 0.5) * 2; // -1 to 1
    const start = path[from];
    const r0 = tailRadius(p.wispFrom, p) * 0.55;
    const s = [start[0] + across * r0 * p.wide, start[1], start[2] + (w % 2 ? 1 : -1) * r0 * 0.4 * p.deep];
    const end = path[n];
    const tip = [end[0] + across * 0.014, end[1] - 0.02 - 0.008 * (w % 2), end[2] + 0.004 + 0.003 * (w % 3)];
    const line: P3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const along = path[Math.min(n, from + Math.round(t * (n - from)))];
      const k = t * t;
      // Following the tail at first, then off towards the tip.
      line.push([lerp(s[0] + along[0] - start[0], tip[0], k), lerp(along[1], tip[1], k), lerp(s[2] + along[2] - start[2], tip[2], k)]);
    }
    wisps.push(tube(line, (u) => lerp(0.0028, 0.0006, u), { sides: 4, shade: (ang, u) => hairShade(ang, u) * 1.02 }));
  }
  // The band: a ring round the tail just past where it leaves her head.
  const at = Math.max(1, Math.round(0.03 * n));
  const centre = path[at];
  const tng = norm(sub(path[at + 1], path[at - 1]));
  const ring: P3[] = [];
  const major = tailRadius(at / n, p) * 1.05 + 0.002;
  const s = [1, 0, 0];
  const q = cross(tng, s);
  for (let k = 0; k <= 14; k++) {
    const ang = (k / 14) * Math.PI * 2;
    const a = Math.cos(ang) * major * p.wide;
    const b = Math.sin(ang) * major * p.deep;
    ring.push([0, 1, 2].map((j) => centre[j] + s[j] * a + q[j] * b));
  }
  ring.push(ring[1]); // round once more, so the closed tube's ends meet inside itself
  const band = tube(ring, () => 0.0045, { sides: 6, side: tng, shade: (ang) => 0.85 + 0.15 * Math.cos(ang) });
  return { hair: merge([main, ...wisps]), band, path };
}

/**
 * How much a point of the tail, `y` metres above the band in the tail's frame, hangs from her chest rather than her head (0 to 1): the
 * band, the lift out of it and the first centimetre stay on her head however she turns it, so they never swing into her skull (#1243).
 */
export function hangShare(y: number, p: Pick<TailShape, 'bendFrom' | 'bendTo'> = TAIL): number {
  return smooth01((-y - p.bendFrom) / (p.bendTo - p.bendFrom));
}

/**
 * How far, in radians, the hang `q` ([x, y, z, w], in the tail's frame) tips the tail in towards her head past `intoHead`, about the
 * tail's own across axis (x): 0 when it doesn't. Turning it back by this about x (a positive turn tips it in) keeps it off her skull
 * when she puts her head down and her chest's "down" swings forward under it (#1243).
 */
export function tipIntoHead(q: number[], p: Pick<TailShape, 'intoHead'> = TAIL): number {
  const [qx, qy, qz, qw] = q;
  // Where the tail's "down" (0, -1, 0) goes, as y and z.
  const dy = -(1 - 2 * (qx * qx + qz * qz));
  const dz = -(2 * (qy * qz + qx * qw));
  const into = Math.atan2(-dz, -dy); // towards her head (z forward of the band) is in
  return Math.max(0, into - p.intoHead);
}

/**
 * The tail bent to hang: each point of `rest` (x, y, z flat) turned by the quaternion `q` ([x, y, z, w], the hang in the tail's own
 * frame) as far as its `share` (hangShare), into `out`. Also used for normals, with `unit` to keep them a unit long.
 */
export function bendTail<A extends { [i: number]: number }>(rest: ArrayLike<number>, share: ArrayLike<number>, q: number[], out: A, unit = false): A {
  const [qx, qy, qz, qw] = q;
  for (let i = 0, n = share.length; i < n; i++) {
    const x = rest[i * 3];
    const y = rest[i * 3 + 1];
    const z = rest[i * 3 + 2];
    const k = share[i];
    let ox = x;
    let oy = y;
    let oz = z;
    if (k > 0) {
      // v + 2w(u x v) + 2u x (u x v), u the quaternion's vector part.
      const tx = 2 * (qy * z - qz * y);
      const ty = 2 * (qz * x - qx * z);
      const tz = 2 * (qx * y - qy * x);
      const rx = x + qw * tx + (qy * tz - qz * ty);
      const ry = y + qw * ty + (qz * tx - qx * tz);
      const rz = z + qw * tz + (qx * ty - qy * tx);
      ox = x + (rx - x) * k;
      oy = y + (ry - y) * k;
      oz = z + (rz - z) * k;
      if (unit) {
        const l = Math.hypot(ox, oy, oz) || 1;
        ox /= l;
        oy /= l;
        oz /= l;
      }
    }
    out[i * 3] = ox;
    out[i * 3 + 1] = oy;
    out[i * 3 + 2] = oz;
  }
  return out;
}

/**
 * A loose strand hanging from `root` ([x, y, z]) `length` metres, curling a little towards `curl` (a direction) as it falls, each
 * point kept at least `clear` outside `surface(pt)` (the distance it must be pushed out, or 0). Returns { points, tris, shade }.
 */
export function strand(root: P3, down: P3, curl: P3, length: number,
  { r0 = 0.0022, r1 = 0.0005, steps = 6, out = () => [0, 0, 0] }: { r0?: number, r1?: number, steps?: number, out?: (pt: P3) => P3 } = {}): HairMesh {
  const line: P3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = [root[0] + down[0] * length * t + curl[0] * length * t * t, root[1] + down[1] * length * t + curl[1] * length * t * t, root[2] + down[2] * length * t + curl[2] * length * t * t];
    const push = out(pt);
    line.push([pt[0] + push[0], pt[1] + push[1], pt[2] + push[2]]);
  }
  const t = tube(line, (u) => lerp(r0, r1, u), { sides: 4, shade: hairShade });
  // How far along it each point is (0 at the root, 1 at the end): a ring's `sides` points, then the two ends' middles.
  t.along = [...Array.from({ length: (steps + 1) * 4 }, (_, i) => Math.floor(i / 4) / steps), 0, 1];
  return t;
}

/**
 * The air past her hair, in m/s ([x, y, z] in the world): the day's wind, blowing towards `heading` (radians from +z towards +x, as
 * wind.js) at `strength` (wind.js), less her own velocity `vel`, so riding into it or riding fast streams it back.
 */
export function airPast(heading: number, strength: number, vel: P3, p: Pick<PonytailParams, 'windAir'> = DEFAULT_PONYTAIL_PARAMS): P3 {
  const w = strength * p.windAir;
  return [Math.sin(heading) * w - vel[0], -vel[1], Math.cos(heading) * w - vel[2]];
}

/** What soaking does to her hair (`wet`, soaking.js's hair, 0 to 1): `shade` its colour, `thin` the tail across, `light` how much it still blows and swings. */
export function wetHair(wet: number, p: Pick<PonytailParams, 'wetDark' | 'wetThin' | 'wetHeavy'> = DEFAULT_PONYTAIL_PARAMS):
  { shade: number, thin: number, light: number, roughness: number } {
  const w = Math.max(0, Math.min(1, wet));
  return { shade: 1 - p.wetDark * w, thin: 1 - p.wetThin * w, light: 1 - p.wetHeavy * w, roughness: 0.85 - 0.4 * w };
}

/** A wobble about 0, -1 to 1, from three sines that don't line up: the flutter of hair in moving air. */
export function flutterAt(t: number, phase = 0): number {
  return (Math.sin(t * 7.3 + phase) + 0.6 * Math.sin(t * 12.7 + 1.9 * phase + 1) + 0.4 * Math.sin(t * 19.1 + 2.3 * phase + 2)) / 2;
}

/**
 * How far the air blows a loose strand's end, in metres along the air, from `air` ([x, y, z], in the strand's own frame, m/s): more the
 * faster it is, up to `strandMax`, fluttering, and less soaked (`light` from wetHair).
 */
export function strandPush(air: P3, t: number, light = 1, p: Pick<PonytailParams, 'strandMax' | 'strandBlow'> = DEFAULT_PONYTAIL_PARAMS): P3 {
  const speed = Math.hypot(air[0], air[1], air[2]);
  if (speed < 1e-6) return [0, 0, 0];
  const reach = Math.min(p.strandMax, p.strandBlow * speed) * light * (1 + 0.3 * flutterAt(t, 2));
  return air.map((a) => (a / speed) * reach);
}

/**
 * The loose strands bent by the air: each point of `rest` moved by `push` ([x, y, z], strandPush) times its `weight` (0 at the root,
 * 1 at a full-length strand's end), and out from her head along `out` (unit, each point's) by a third as much, so blown back past her
 * temple it rides over her head rather than into it. Into `outArr`.
 */
export function bendStrands<A extends { [i: number]: number }>(rest: ArrayLike<number>, weight: ArrayLike<number>, out: ArrayLike<number>, push: P3, outArr: A): A {
  const len = Math.hypot(push[0], push[1], push[2]) / 3;
  for (let i = 0, n = weight.length; i < n; i++) {
    const k = weight[i];
    for (let j = 0; j < 3; j++) outArr[i * 3 + j] = rest[i * 3 + j] + k * (push[j] + out[i * 3 + j] * len);
  }
  return outArr;
}

/**
 * One step of the tail's swing: a damped spring back to hanging, thrown by the band's acceleration `accel` ([x across, z back], metres
 * per second squared, in the tail's frame; it swings away from where the head is going). `s` { pitch, roll, vPitch, vRoll, t } in
 * radians: `pitch` its end swung out behind her (negative in towards her back), `roll` to her right. `air` ([x across, z back], m/s,
 * the tail's frame) blows it out the way the air goes and makes it flutter; `light` (wetHair) is how much of that, and of the swing, a
 * soaked tail still takes. Returns the new state.
 */
export function swingStep(s: Swing, accel: number[], dt: number, p: PonytailParams = DEFAULT_PONYTAIL_PARAMS, air: number[] = [0, 0], light = 1): Required<Swing> {
  let { pitch, roll, vPitch, vRoll, t = 0 } = s;
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  const speed = Math.hypot(air[0], air[1]);
  const flap = p.flutter * Math.min(1, speed / p.flutterFull) * light;
  const throwBy = (p.response * p.stiffness * (0.4 + 0.6 * light)) / 9.81;
  for (let i = 0; i < steps; i++) {
    t += h;
    // Where the air holds it: out the way it blows (as the square of its speed, as drag goes), with a flutter on top.
    const toPitch = p.blow * air[1] * speed * light + flap * flutterAt(t);
    const toRoll = p.blow * air[0] * speed * light + flap * flutterAt(t, 3.1);
    vPitch += (-p.stiffness * (pitch - toPitch) - p.damping * vPitch - throwBy * accel[1]) * h;
    vRoll += (-p.stiffness * (roll - toRoll) - p.damping * vRoll - throwBy * accel[0]) * h;
    pitch += vPitch * h;
    roll += vRoll * h;
    // Against her back it stops; out at the limit it stops too.
    if (pitch < -p.intoBack) [pitch, vPitch] = [-p.intoBack, Math.max(0, vPitch)];
    if (pitch > p.maxSwing) [pitch, vPitch] = [p.maxSwing, Math.min(0, vPitch)];
    if (Math.abs(roll) > p.maxSwing) [roll, vRoll] = [Math.sign(roll) * p.maxSwing, 0];
  }
  return { pitch, roll, vPitch, vRoll, t: t % 1e5 };
}

export const STILL = { pitch: 0, roll: 0, vPitch: 0, vRoll: 0, t: 0 };

function sub(a: P3, b: P3): P3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function scale(a: P3, k: number): P3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}
function dot(a: P3, b: P3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: P3, b: P3): P3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norm(a: P3): P3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
