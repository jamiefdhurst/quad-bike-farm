// The screening plant's conveyors (#1594): a belt carried round a drum at each end, its top run troughed over idlers and its return run hung on rollers of
// its own under the frame and over the trestles' cross beams, slack between them. Everything is worked out along the slope: `s` metres up it from the tail
// and `n` metres square off it from the top of the belt, so nothing meets anything else however steep the conveyor climbs.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Parts } from './parts.ts';
import { ribbonGeometry } from './kits/cables.ts';
import { bolts, pole, steel } from './kits/wornSteel.ts';
import { FRAME, type P3 } from './screeningPlantPaint.ts';
import type { PlantMaterials } from './screeningPlantModel.ts';

type P2 = readonly number[];

/** The conveyors' sizes in metres, `n` off the top of the belt. */
export const BELT = {
  width: 0.84, thick: 0.012,
  drum: 0.17, // the drums' radius
  trough: (20 * Math.PI) / 180, // how far the belt's sides are tipped up, and where they start
  flat: 0.2,
  web: 0.462, // the middle of each side channel's web
  top: 0.06, // the channels' top and bottom
  foot: -0.26,
  roller: 0.038, // the return rollers' radius
  crossBeam: 0.68, // the trestles' cross beams, straight down from the belt: under the return run and its rollers
};
const DRUM_N = -(BELT.drum + BELT.thick + 0.001); // the drums' middle, a millimetre inside the belt
const RETURN_N = 2 * DRUM_N + BELT.thick / 2; // the middle of the return run's thickness, where it leaves a drum

/** A conveyor's line from its tail `a` to its head `b` ([x, y], the top of its belt). */
function slopeOf(a: P2, b: P2): { ang: number; len: number; at(s: number, n: number): number[]; sAt(x: number): number; lineY(x: number): number } {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  return {
    len, ang: Math.atan2(uy, ux),
    at: (s, n) => [a[0] + ux * s - uy * n, a[1] + uy * s + ux * n],
    sAt: (x) => (x - a[0]) / ux,
    lineY: (x) => a[1] + (uy / ux) * (x - a[0]),
  };
}

/** A ribbon's texture coordinates turned to the belt's tile: along its run first, in metres, its grooves along it. */
function beltUv(geo: THREE.BufferGeometry, width: number, from = 0): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) + from, uv.getX(i) * width);
  return geo;
}

/** The belt's top run from `s0` to `s1`, troughed by `deep(s)` (0 flat, 1 all the way): a strip with its top, its underside and its edges. */
function topRun(line: ReturnType<typeof slopeOf>, s0: number, s1: number, deep: (s: number) => number): THREE.BufferGeometry {
  const half = BELT.width / 2;
  const n = Math.max(2, Math.ceil((s1 - s0) / 0.15));
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const around = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [2, 1], [1, 1], [0, 1]]; // once round the section: over the top, down an edge, back underneath
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    const tip = BELT.trough * deep(s);
    const wing = half - BELT.flat;
    const across = [[-BELT.flat - wing * Math.cos(tip), wing * Math.sin(tip)], [-BELT.flat, 0], [BELT.flat, 0], [BELT.flat + wing * Math.cos(tip), wing * Math.sin(tip)]];
    for (const [k, under] of around) {
      const [x, y] = line.at(s, across[k][1] - under * BELT.thick);
      pos.push(x, y, across[k][0]);
      uv.push(s, [0, wing, half + BELT.flat, BELT.width][k]);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) {
    const [a, b] = [i * 8 + k, i * 8 + ((k + 1) % 8)];
    idx.push(a, b, a + 8, b, b + 8, a + 8);
  }
  for (const [at, turn] of [[0, 1], [n * 8, 0]]) for (const [p, q, r, t] of [[0, 1, 6, 7], [1, 2, 5, 6], [2, 3, 4, 5]]) { // its two cut ends
    idx.push(...(turn ? [at + p, at + r, at + q, at + p, at + t, at + r] : [at + p, at + q, at + r, at + p, at + r, at + t]));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const flat = geo.toNonIndexed(); // each face lit by itself, so the edges are edges
  flat.computeVertexNormals();
  return flat;
}

/** A torn end's tongues: where across the belt, how wide, how far each hangs (m), how far it curls back, and how ragged its tip is. */
const TONGUES = [
  { z: -0.325, w: 0.18, long: 0.34, curl: 0.5, rag: 0.07 },
  { z: -0.125, w: 0.2, long: 0.5, curl: 0.12, rag: -0.09 },
  { z: 0.09, w: 0.21, long: 0.24, curl: 0.7, rag: 0.1 },
  { z: 0.31, w: 0.21, long: 0.44, curl: 0.3, rag: -0.06 },
];

/**
 * One torn end of the top run at `s`, `dir` 1 for the lower piece's (torn off facing up the slope) and -1 for the upper's: the belt split into tongues that
 * bend over and hang down, each its own length, none as far as the return run (`floorY(x)`) but the one that lies along it.
 */
function tornEnd(line: ReturnType<typeof slopeOf>, s: number, dir: number, floorY: (x: number) => number): THREE.BufferGeometry[] {
  return TONGUES.map(({ z, w, long, curl: bent, rag }, i) => {
    const [x0, y0] = line.at(s, -BELT.thick / 2);
    let way = dir > 0 ? line.ang : line.ang - Math.PI; // the way it runs, turning down to -90 degrees
    const down = -Math.PI / 2;
    const turn = down - way;
    let [x, y] = [x0 + Math.cos(way) * 0.015, y0 + Math.sin(way) * 0.015]; // square off the belt's end, then over
    const lies = i === (dir > 0 ? 1 : 3); // not the same one from both ends, or they would meet
    const curl = lies ? 0 : bent;
    const pts: number[][] = [[x0, y0, z], [x, y, z]];
    const bend = 0.14 + i * 0.012;
    const total = bend + long;
    for (let d = 0.02; d <= total; d += 0.02) {
      const from = way;
      way = d < bend ? down - turn * (1 - d / bend) : down + (curl * Math.sign(turn) * (d - bend)) / long;
      const mid = (from + way) / 2;
      [x, y] = [x + Math.cos(mid) * 0.02, y + Math.sin(mid) * 0.02];
      if (y < floorY(x) + 0.05) break;
      if (Math.round(d / 0.02) % 2 === 0) pts.push([x, y, z]);
    }
    if (lies) { // long enough to come down on the return run, bend round and lie along it
      const R = 0.085;
      const cx = x + dir * R;
      const lean = Math.atan2(floorY(cx + 0.05) - floorY(cx - 0.05), 0.1);
      const off = 0.0112 / Math.cos(lean);
      const cy = floorY(cx) + off + R / Math.cos(lean);
      while (pts.length > 4 && pts[pts.length - 1][1] < cy + 0.02) pts.pop();
      pts.push([x, cy, z]);
      const round = Math.PI / 2 + dir * lean;
      for (let k = 1; k <= 7; k++) pts.push([cx - dir * Math.cos((round * k) / 7) * R, cy - Math.sin((round * k) / 7) * R, z]);
      const [lx] = pts[pts.length - 1];
      for (const dx of [0.06, 0.12, 0.18, 0.24]) pts.push([lx + dir * dx, floorY(lx + dir * dx) + off, z]);
    }
    const faces = pts.map((_, k) => { // square to its run, on the side that was the belt's top
      const [a, b] = [pts[Math.max(0, k - 1)], pts[Math.min(pts.length - 1, k + 1)]];
      return [-(b[1] - a[1]) * dir, (b[0] - a[0]) * dir, 0];
    });
    const geo = beltUv(ribbonGeometry(pts, w, BELT.thick, faces, { uv: true }), w, s);
    // Its tip torn off on the slant.
    const pos = geo.getAttribute('position');
    const [e, f] = [pts[pts.length - 1], pts[pts.length - 2]];
    const l = Math.hypot(e[0] - f[0], e[1] - f[1]);
    for (let c = 0; c < 4; c++) {
      const k = (pts.length - 1) * 4 + c;
      const back = Math.min(l * 0.9, Math.abs(rag)) * ((pos.getZ(k) > z) === rag > 0 ? 1 : 0);
      pos.setXYZ(k, pos.getX(k) - ((e[0] - f[0]) / l) * back, pos.getY(k) - ((e[1] - f[1]) / l) * back, pos.getZ(k));
    }
    return capped(geo);
  });
}

/** A ribbon with its two ends closed, each face lit by itself, all of them turned outwards (the kit's webbing is drawn from both sides, and isn't). */
function capped(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = geo.getAttribute('position').count;
  const round = [...(geo.index?.array ?? [])];
  const idx = [0, 1, 2, 0, 2, 3, n - 4, n - 2, n - 3, n - 4, n - 1, n - 2];
  for (let i = 0; i < round.length; i += 3) idx.push(round[i], round[i + 2], round[i + 1]);
  geo.setIndex(idx);
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/** A conveyor as it is built, for what stands round it: where its tail's drum is, and its belt's middle along it. */
export interface Conveyor { tailDrum: number[]; headDrum: number[]; ang: number }

/**
 * A conveyor from `a` to `b` ([x, y], the top of its belt): side channels in bolted lengths with a drum at each end, a belt troughed over idlers every metre,
 * a slack return run on rollers of its own, and trestles at each x in `legs`, standing on `ground(x, z)`. With `torn` ([from, to] fractions along it, #1003)
 * the top run is torn through there, both ends hanging.
 */
export function conveyor(
  p: Parts, m: PlantMaterials, a: P2, b: P2, legs: readonly number[], ground: (x: number, z: number) => number, { torn = null }: { torn?: P2 | null } = {},
): Conveyor {
  const line = slopeOf(a, b);
  const { ang, len, at } = line;
  const put = (mat: THREE.Material, side: string, size: P3, s: number, n: number, z: number): void => {
    const [x, y] = at(s, n);
    steel(p, mat, FRAME, side, size, [x, y, z], [0, 0, ang]);
  };
  const round = (mat: THREE.Material, r: number, width: number, s: number, n: number, z: number, sides: number): void => {
    const [x, y] = at(s, n);
    p.wheel(mat, r, width, x, y, z, sides);
  };

  // The side channels, in lengths of 2.4 m or so bolted end to end by a plate across each joint: a web, and a flange top and bottom turned out.
  const run = len + 0.24;
  const lengths = Math.ceil(run / 2.45);
  const one = run / lengths;
  const deep = BELT.top - BELT.foot;
  for (const sz of [-1, 1]) {
    for (let i = 0; i < lengths; i++) {
      const s = -0.12 + (i + 0.5) * one;
      put(m.frame, ['sideA', 'sideB', 'sideC'][(i + (sz > 0 ? 1 : 0)) % 3], [one, deep - 0.02, 0.014], s, BELT.foot + deep / 2, sz * BELT.web);
      for (const n of [BELT.top - 0.007, BELT.foot + 0.007]) put(m.frame, 'beam', [one, 0.014, 0.05], s, n, sz * (BELT.web + 0.023));
    }
    for (let i = 1; i < lengths; i++) {
      const s = -0.12 + i * one;
      put(m.frame, 'plate', [0.26, 0.2, 0.012], s, BELT.foot + deep / 2, sz * (BELT.web + 0.012));
      bolts(p, m.rustDark, [-0.09, -0.04, 0.04, 0.09].flatMap((ds) => [-0.06, 0.06].map((dn) => [...at(s + ds, BELT.foot + deep / 2 + dn), sz * (BELT.web + 0.017)])), [0, 0, sz], 0.022);
    }
  }

  // The drums, each on a shaft through the channels into a bearing bolted to them, with the screw that took up the belt's slack behind the tail's.
  for (const s of [0, len]) {
    round(m.rustDark, BELT.drum - 0.004, 0.87, s, DRUM_N, 0, 20); // a little under the belt, which goes round it in flats
    round(m.rustDark, 0.03, 1.12, s, DRUM_N, 0, 8);
    for (const sz of [-1, 1]) {
      put(m.rustDark, 'small', [0.2, 0.11, 0.075], s, DRUM_N, sz * 0.505);
      round(m.rustDark, 0.05, 0.09, s, DRUM_N, sz * 0.51, 10);
      bolts(p, m.rustDark, [-0.075, 0.075].map((ds) => [...at(s + ds, DRUM_N), sz * 0.5425]), [0, 0, sz], 0.024);
    }
  }
  for (const sz of [-1, 1]) {
    const [c, d] = [at(0.09, DRUM_N), at(0.42, DRUM_N)];
    pole(p, m.rustDark, FRAME, [...c, sz * 0.495], [...d, sz * 0.495], 0.011, { sides: 6 });
    put(m.rustDark, 'small', [0.02, 0.07, 0.045], 0.4, DRUM_N, sz * 0.489);
  }

  // The belt. The top run is flat where it meets a drum and troughed between.
  const LAP = 0.03; // m: how far past each drum's top the part that goes round it runs on, to meet the top run square
  const [t0, t1] = torn ? torn.map((t) => t * len) : [len - LAP, len];
  const ramp = (s: number): number => { const k = Math.max(0, Math.min(1, Math.min(s, len - s) / 0.8)); return k * k * (3 - 2 * k); };
  const ends = (s: number): number => (torn ? Math.min(1, Math.min(Math.abs(s - t0), Math.abs(s - t1)) / 0.3) : 1); // and flattens where it is torn
  p.add(m.belt, topRun(line, LAP, t0, (s) => ramp(s) * (torn ? ends(s) : 1)));
  if (torn) p.add(m.belt, topRun(line, t1, len - LAP, (s) => ramp(s) * ends(s)));

  // The return run's rollers: one just below each trestle and others between, but none under the tear, where the belt has dropped furthest.
  const sLegs = legs.map((x) => line.sAt(x));
  const posts = [0, ...sLegs.map((s) => s - 0.3), len];
  const rollers: number[] = [];
  for (let i = 0; i + 1 < posts.length; i++) {
    if (i > 0) rollers.push(posts[i]);
    const gap = posts[i + 1] - posts[i];
    if (torn && t0 < posts[i + 1] && t1 > posts[i]) {
      if (posts[i + 1] - t1 > 3) rollers.push(t1 + 1.6);
      continue;
    }
    const n = Math.ceil(gap / 2.3);
    for (let k = 1; k < n; k++) rollers.push(posts[i] + (gap * k) / n);
  }
  for (const s of rollers) {
    const n = RETURN_N - BELT.thick / 2 - 0.0015 - BELT.roller;
    round(m.rustDark, BELT.roller, 0.868, s, n, 0, 10);
    for (const sz of [-1, 1]) put(m.frame, 'small', [0.06, -0.17 - (n - 0.055), 0.016], s, (n - 0.055 - 0.17) / 2, sz * 0.4475); // its hangers, up inside the channels
  }
  const held = [0, ...rollers, len];
  const sagOf = (i: number): number => {
    const [s0, s1] = [held[i], held[i + 1]];
    const under = !!torn && t0 < s1 && t1 > s0;
    const room = Math.min(...[0.25, 0.5, 0.75].map((t) => { const [x, y] = at(s0 + (s1 - s0) * t, RETURN_N); return y - Math.max(ground(x, 0), ground(x, 0.4), ground(x, -0.4)) - 0.1; }));
    return Math.max(0.02, Math.min(under ? 0.27 : 0.052 * (s1 - s0), room));
  };
  const back: number[][] = [];
  for (let i = 0; i + 1 < held.length; i++) {
    const sag = sagOf(i);
    const n = Math.max(6, Math.ceil((held[i + 1] - held[i]) / 0.2));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n;
      const [x, y] = at(held[i] + (held[i + 1] - held[i]) * t, RETURN_N);
      back.push([x, y - 4 * sag * t * (1 - t)]);
    }
  }
  const returnTop = (x: number): number => { // the top of the return run there, straight between the points it is drawn through
    const i = Math.max(1, back.findIndex((q) => q[0] >= x));
    const [q, r] = [back[i - 1], back[i]];
    return q[1] + ((r[1] - q[1]) * (x - q[0])) / (r[0] - q[0]) + BELT.thick / 2 / Math.cos(ang);
  };
  const rad = BELT.drum + 0.001 + BELT.thick / 2;
  const wrap = (s: number, from: number): number[][] => Array.from({ length: 11 }, (_, k) => { // half-way round a drum
    const t = from + (Math.PI * k) / 10;
    return at(s + Math.cos(t) * rad, DRUM_N + Math.sin(t) * rad);
  });
  const loop = [at(LAP, -BELT.thick / 2), ...wrap(0, Math.PI / 2).slice(0, 10), ...back, ...wrap(len, -Math.PI / 2).slice(1), at(len - LAP, -BELT.thick / 2)];
  const faces = loop.map((_, i) => {
    const [c, d] = [loop[Math.max(0, i - 1)], loop[Math.min(loop.length - 1, i + 1)]];
    return [d[1] - c[1], -(d[0] - c[0]), 0]; // out of the loop
  });
  p.add(m.belt, capped(beltUv(ribbonGeometry(loop.map(([x, y]) => [x, y, 0]), BELT.width, BELT.thick, faces, { uv: true }), BELT.width)));
  if (torn) p.add(m.belt, mergeGeometries([...tornEnd(line, t0, 1, returnTop), ...tornEnd(line, t1, -1, returnTop)]));

  // The idlers the top run lies on: a flat roller between two tipped up under its sides, each on brackets off a bar from channel to channel.
  for (let s = 0.9; s < len - 0.84; s += 1.0) {
    if (torn && (s > t0 ? Math.min(s - t0, Math.abs(s - t1)) < (s < t1 ? 0.2 : 0.46) : t0 - s < 0.46)) continue; // clear of where the belt lets go of them
    const roller = (r: number, length: number, n: number, z: number, tip: number): void => {
      const geo = new THREE.CylinderGeometry(r, r, length, 8).rotateX(Math.PI / 2).rotateX(-tip).rotateZ(ang);
      const [x, y] = at(s, n);
      p.add(m.dark, geo, x, y, z);
    };
    const r = 0.04;
    const off = BELT.thick + 0.0015 + r;
    roller(r, 0.37, -off, 0, 0);
    for (const sz of [-1, 1]) {
      const mid = 0.112;
      roller(r, 0.2, mid * Math.sin(BELT.trough) - off * Math.cos(BELT.trough), sz * (BELT.flat + mid * Math.cos(BELT.trough) + off * Math.sin(BELT.trough)), sz * BELT.trough);
      put(m.frame, 'small', [0.035, 0.1, 0.01], s, -0.105, sz * 0.206);
      put(m.frame, 'small', [0.035, 0.13, 0.01], s, -0.085, sz * 0.437);
    }
    put(m.frame, 'beamB', [0.06, 0.03, 0.915], s, -0.155, 0);
  }

  // Under each torn end a last flat roller, hung between the channels, that the belt folds down over.
  for (const s of torn ? [t0 - 0.03, t1 + 0.03] : []) {
    const n = -(BELT.thick + 0.0015 + 0.04);
    round(m.dark, 0.04, 0.868, s, n, 0, 12);
    for (const sz of [-1, 1]) put(m.frame, 'small', [0.06, 0.1, 0.016], s, n - 0.005, sz * 0.4475);
  }

  // The trestles: an A of two legs on footings, a cross beam under the return run, posts from it up to the channels, and braces.
  for (const x of legs) {
    const top = line.lineY(x) - BELT.crossBeam;
    const feet = [-1, 1].map((sz) => ground(x, sz * 0.95) - 0.1);
    steel(p, m.frame, FRAME, 'beam', [0.12, 0.13, 1.3], [x, top, 0], [0, 0, 0], { ends: 'beam' });
    for (const [i, sz] of [-1, 1].entries()) {
      pole(p, m.frame, FRAME, [x, feet[i], sz * 0.95], [x, top, sz * 0.56], 0.057, { sides: 10 });
      p.box(m.concrete, 0.4, 0.14, 0.4, x, feet[i] + 0.04, sz * 0.95, 0, 1);
      steel(p, m.frame, FRAME, 'small', [0.2, 0.016, 0.2], [x, feet[i] + 0.117, sz * 0.95]);
      bolts(p, m.rustDark, [[-0.075, -0.075], [0.075, -0.075], [-0.075, 0.075], [0.075, 0.075]].map(([dx, dz]) => [x + dx, feet[i] + 0.124, sz * 0.95 + dz]), [0, 1, 0]);
      const up = line.lineY(x) + (BELT.foot + 0.1) / Math.cos(ang);
      steel(p, m.frame, FRAME, 'small', [0.1, up - top, 0.036], [x, (up + top) / 2, sz * 0.489]);
      bolts(p, m.rustDark, [-0.03, 0.03].map((dx) => [x + dx, up - 0.03 + dx * Math.tan(ang), sz * 0.506]), [0, 0, sz], 0.022);
    }
    const inAt = (f: number): number => 0.95 - 0.39 * f;
    const yAt = (i: number, f: number): number => feet[i] + (top - feet[i]) * f;
    pole(p, m.rustDark, FRAME, [x, yAt(0, 0.4), -inAt(0.4)], [x, yAt(1, 0.4), inAt(0.4)], 0.03, { sides: 6 });
    const ends3 = [[yAt(0, 0.16), -inAt(0.16)], [yAt(1, 0.84), inAt(0.84)]]; // one across the face of them, on a lug at each end with its bolt through
    pole(p, m.rustDark, FRAME, [x + 0.088, ends3[0][0], ends3[0][1]], [x + 0.088, ends3[1][0], ends3[1][1]], 0.022, { sides: 6, open: false });
    for (const [ly, lz] of ends3) steel(p, m.frame, FRAME, 'small', [0.014, 0.13, 0.085], [x + 0.061, ly, lz], [Math.sign(lz) * -0.3, 0, 0]);
    bolts(p, m.rustDark, ends3.map(([ly, lz]) => [x + 0.109, ly, lz]), [1, 0, 0], 0.022);
  }
  return { tailDrum: at(0, DRUM_N), headDrum: at(len, DRUM_N), ang };
}
