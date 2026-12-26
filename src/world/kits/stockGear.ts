// The kit of stock gear (#1399): what a farm's animals eat and drink from, built once and stood wherever a place keeps stock. The pig's trough was
// the farm's second trough, after the neighbour's water trough (#911), so the trough came here by the rule of two (looks.md).
//
//   troughModel({ kind: 'water', P, hx, m })  the neighbour's galvanised water trough: box sides on a floor, a rolled rim, the water a little under the
//                                             lip and a ball cock at one end, added to her yard's piece `P` in its own frame, as her yard merges it
//   troughModel({ kind: 'feed', random, setIn }) the pig's galvanised feed trough: 1.2 m of folded sheet with a round bottom between two end plates that
//                                             stand it on the ground as feet, a rolled rim round its top, two cross-bars so she can't stand in it,
//                                             scuffed and muddy at its ends; its pellets a layer that `fill(level)` sets, 0 empty to 1 full
//
//   milkChurn(random)                         an old milk churn (#1514), and `troughMud()` the trodden mud at a yard trough's foot
//   ringFeederModel({ P, m, kind, random })   a steel ring feeder round a round bale (#1490): 'bars' is the neighbour's yard's (#911), 'sheeted' the one
//                                             out in a field, with a sheet round its foot and what is left of its bale; `fieldGearMaterials()` is what
//                                             a trough and a feeder in a field are made of
//
// The pig's trough's steel is one mesh; the pellets are another, kept out of the still merge (`userData.creature`, staticMerge.ts) as they go down
// while the pig eats, and moved by rewriting their positions in place, never by building them again.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { galvanisedTexture } from './metal.ts';
import { canvasTexture } from '../outbuildingProps.ts';
import { dairyMaterials, piece } from '../dairyKit.ts';
import { createRandom } from '../../core/random.ts';
import type { Random } from '../../core/saveData.ts';
import type { Piece } from '../dairyKit.ts';
import { materialBall, sampleMaterial, sampleMesh, sampleRandom, sideBySide, type Kit } from './catalogue.ts';
import { paletteMaterial } from './palette.ts';
import { streamFor } from '../propStreams.ts';

/** The pig's feed trough in metres (#1399): 1.2 m long, its rim 0.3 m up, its sheet folded round a bottom 6 cm off the ground. */
export const FEED_TROUGH = {
  length: 1.2,
  halfWidth: 0.21, // the sheet's top edges, under the rim
  rimY: 0.3,
  bottomY: 0.06, // the outside of the bottom, over the arch between the end plates' feet
  radius: 0.19, // the round of the bottom
  sheet: 0.004, // the sheet steel's thickness
  rimR: 0.013, // the rolled rim's tube
  plateHalf: 0.228, // the end plates' half width at the ground, their legs splayed a little wider than the sheet's top
  feedTop: 0.235, // where a full trough's pellets lie
};

/** The materials the water trough takes from the yard it stands in. */
export interface WaterTroughMaterials { galv: THREE.Material; glass: THREE.Material; rubber: THREE.Material }

/** What to build: the neighbour's water trough into her yard's piece, or the pig's feed trough on its own. */
export type TroughOptions =
  | { kind: 'water', P: Piece, hx: number, m: WaterTroughMaterials, finished?: boolean, piped?: boolean }
  | { kind: 'feed', random: Random, setIn: number }; // setIn: how far it is stood into the ground, which the feed spilt round it lies on

/** A trough as built: its group, and how full of feed it looks (the water trough's level never changes). */
export interface TroughModel { group: THREE.Group; fill(level: number): void }

/**
 * The neighbour's water trough (#911), as her yard has always drawn it: the calls and their order are hers, so the
 * yard's merge comes out the same. `finished` (#1490), for one you walk up to in a field, carries the rolled rim round its ends and puts a valve on the
 * ball cock for a pipe to come to. `piped` (#1514), for one on a yard, is finished too, its ball valve under a cover at the -x end, the pipe that feeds it up out of the
 * ground behind (-z), and its water one sheet the length of it (`scummedWaterMaterial` in `m.glass`), its scum gathered at the end away from the valve.
 */
function waterTrough(P: Piece, hx: number, m: WaterTroughMaterials, finished = false, piped = false): void {
  const L = hx * 2;
  P.box(L - 0.06, 0.05, 0.56, m.galv, 0, 0.025, 0, 1); // the floor, between the walls
  for (const s of [-1, 1]) P.box(L, 0.45, 0.04, m.galv, 0, 0.25, s * 0.3, 1);
  for (const s of [-1, 1]) P.box(0.04, 0.45, 0.56, m.galv, s * (hx - 0.02), 0.25, 0, 1); // the ends, between the long walls
  if (piped) P.add(new THREE.PlaneGeometry(L - 0.07, 0.57).rotateX(-Math.PI / 2), m.glass, 0, 0.41, 0);
  else P.box(L - 0.1, 0.02, 0.5, m.glass, 0, 0.4, 0, 1); // the water, a little under the lip
  const rim = finished || piped ? 0.026 : 0.022;
  for (const s of [-1, 1]) P.tube(rim, L + 0.04, m.galv, 0, 0.485, s * 0.3, 'x', rim, 6); // the rolled rim
  if (!finished && !piped) {
    P.box(0.04, 0.3, 0.04, m.galv, -hx + 0.2, 0.62, -0.25, 0.3); // the ball cock's arm, up from the end
    P.between([-hx + 0.2, 0.46, -0.25], [-hx + 0.5, 0.5, -0.05], 0.012, m.galv, 5);
    P.add(new THREE.SphereGeometry(0.075, 8, 6), m.rubber, -hx + 0.5, 0.455, -0.05); // the float
    return;
  }
  for (const s of [-1, 1]) { // the rim carried round the ends, its corners closed
    P.tube(rim, 0.6, m.galv, s * (hx - 0.014), 0.485, 0, 'z', rim, 6);
    for (const t of [-1, 1]) P.add(new THREE.SphereGeometry(piped ? 0.028 : 0.032, 8, 6), m.galv, s * (hx + 0.006), 0.485, t * 0.3);
  }
  if (piped) {
    const x = -hx + 0.19;
    P.box(0.44, 0.13, 0.65, m.galv, x, 0.525, 0, 0.7); // the cover, down over the rim
    P.box(0.46, 0.012, 0.67, m.galv, x, 0.593, 0, 0.7); // its lid, turned over at the edges
    for (const s of [-1, 1]) P.box(0.47, 0.03, 0.006, m.galv, x, 0.577, s * 0.337, 0.7);
    for (const s of [-1, 1]) P.tube(0.012, 0.012, m.galv, x + s * 0.17, 0.603, 0, 'y', 0.01, 6); // the bolts that hold it down
    P.tube(0.017, 0.6, m.galv, x, 0.23, -0.4, 'y', 0.017, 8); // the pipe, up out of the ground
    P.add(new THREE.SphereGeometry(0.027, 8, 6), m.galv, x, 0.53, -0.4); // its elbow
    P.tube(0.017, 0.1, m.galv, x, 0.53, -0.36, 'z', 0.017, 8); // and in through the back of the cover
    P.tube(0.03, 0.025, m.galv, x, 0.53, -0.335, 'z', 0.03, 6); // its nut
    P.box(0.05, 0.02, 0.09, m.galv, x, 0.3, -0.36, 0.3); // a clip to the trough's back
    return;
  }
  P.box(0.075, 0.07, 0.11, m.galv, -hx + 0.2, 0.53, -0.25, 0.3); // the valve, its nut and its spout down into the water
  P.tube(0.022, 0.03, m.galv, -hx + 0.2, 0.53, -0.32, 'z', 0.022, 6);
  P.tube(0.012, 0.13, m.galv, -hx + 0.2, 0.44, -0.225, 'y', 0.012, 8);
  P.between([-hx + 0.2, 0.525, -0.22], [-hx + 0.5, 0.45, -0.05], 0.01, m.galv, 8); // the arm that works it, down into the float
  P.add(new THREE.SphereGeometry(0.06, 18, 12), m.rubber, -hx + 0.5, 0.43, -0.05);
}

/**
 * The trough's own steel (#1399): the metal kit's spangled galvanised laid once over its length (u along it, v round the fold), knocked back to a dull
 * grey, scuffed bright where it has been kicked and knocked, a few specks of rust, and mud splashed thick up both ends (u near 0 and 1), thickest
 * low on the fold, thinning toward the middle. The end plates and their feet take the ends' corners, so they are muddy too. One tile, never repeated, so no seam shows.
 */
function troughTexture(random: Random): THREE.CanvasTexture {
  const base = galvanisedTexture(random, 'spangle');
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.drawImage(base.image, 0, 0, w, h);
    ctx.fillStyle = 'rgba(92,96,98,0.42)'; // gone dull with weather
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) { // faint streaks along it
      ctx.fillStyle = `rgba(${random() < 0.5 ? '228,232,234' : '52,54,56'},${0.03 + random() * 0.06})`;
      ctx.fillRect(random() * w, random() * h, 40 + random() * 180, 2 + random() * 5);
    }
    for (let i = 0; i < 90; i++) { // scuffs: short faint bright scratches
      ctx.fillStyle = `rgba(214,218,220,${0.1 + random() * 0.14})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 3 + random() * 7, 0.6 + random() * 0.6, random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 9000; i++) { // grime and the feed's dust along the bottom of the fold, its whole length (a used trough)
      const v = 0.5 + (random() - 0.5) * (0.12 + random() * 0.14);
      ctx.fillStyle = `rgba(${96 + random() * 20},${84 + random() * 16},${66 + random() * 12},${0.06 + random() * 0.14})`;
      ctx.fillRect(random() * w, v * h, 1 + random() * 2, 1 + random() * 1.5);
    }
    for (let i = 0; i < 12; i++) { // the odd speck of rust where it has been knocked through
      ctx.fillStyle = `rgba(${118 + random() * 20},${82 + random() * 14},${56 + random() * 10},${0.25 + random() * 0.2})`;
      ctx.fillRect(random() * w, random() * h, 1 + random(), 1 + random());
    }
    // Mud as a crust thrown up from the ground (look round 4: three rounds of blotches read as dots): fine grains, thickest at the bottom of the
    // fold (v 0.5) and climbing the sides over the last 20 cm at each end (u 0 and 1) nearly to the rim, thinning to a ragged edge and the odd
    // flick above it. The sides you see from the fence are v 0 to 0.25: a reach under 0.25 stays under the trough (round 6's ends read clean).
    const reach = (u: number): number => 0.2 + 0.29 * Math.pow(Math.max(0, 1 - Math.min(u, 1 - u) / 0.17), 1.3); // how far up the fold from its bottom
    for (let i = 0; i < 60000; i++) {
      const u = random();
      const v = random();
      const up = Math.abs(v - 0.5) / reach(u); // 0 at the bottom, 1 at the mud's edge
      const ragged = up + (random() - 0.5) * 0.35;
      if (ragged > 1.05) continue;
      const thick = Math.max(0, 1 - ragged);
      const tone = random() * 26;
      ctx.fillStyle = `rgba(${90 + tone},${74 + tone * 0.8},${56 + tone * 0.6},${0.18 + thick * 0.6})`; // dried, an earthy grey-brown, darker than the steel
      ctx.fillRect(u * w, v * h, 1 + random() * 2.5, 1 + random() * 2);
    }
    for (let i = 0; i < 320; i++) { // flicks above the crust
      const u = random() < 0.5 ? random() * 0.19 : 1 - random() * 0.19;
      const v = 0.5 + (random() < 0.5 ? -1 : 1) * reach(u) * (1 + random() * 0.4);
      ctx.fillStyle = `rgba(104,88,68,${0.3 + random() * 0.3})`;
      ctx.fillRect(u * w, v * h, 1 + random() * 2.5, 1 + random());
    }
  });
}

/** The folded sheet in cross-section, from one rim round the bottom to the other, `inset` in from its outer face: [z, y] in the trough's frame. */
function troughProfile(inset: number): Array<[number, number]> {
  const { halfWidth: hw, rimY, bottomY, radius: r } = FEED_TROUGH;
  const cy = bottomY + r;
  const pts: Array<[number, number]> = [[-(hw - inset), rimY]];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * Math.PI;
    pts.push([Math.cos(a) * (r - inset), cy + Math.sin(a) * (r - inset)]);
  }
  pts.push([hw - inset, rimY]);
  return pts;
}

/**
 * One face of the folded sheet along the trough's length, through `pts`: its u along the trough (0 to 1, so the texture's muddy ends are its ends)
 * and its v round the fold. `outward` winds it to face away from the trough's inside.
 */
function sheetFace(pts: ReadonlyArray<[number, number]>, outward: boolean): THREE.BufferGeometry {
  const half = FEED_TROUGH.length / 2;
  let total = 0;
  pts.forEach(([z, y], k) => {
    if (k > 0) total += Math.hypot(z - pts[k - 1][0], y - pts[k - 1][1]);
  });
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let s = 0;
  pts.forEach(([z, y], k) => {
    if (k > 0) s += Math.hypot(z - pts[k - 1][0], y - pts[k - 1][1]);
    position.push(-half, y, z, half, y, z);
    uv.push(0, s / total, 1, s / total);
  });
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = k * 2;
    if (outward) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    else index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** The end plate's outline in (z, y): its top under the rim, its sides splayed down to two feet, and a low arch between them under the round. */
function plateOutline(): THREE.Vector2[] {
  const { rimY, halfWidth: hw, plateHalf: ph } = FEED_TROUGH;
  const pts = [new THREE.Vector2(hw + 0.002, rimY - 0.002), new THREE.Vector2(-(hw + 0.002), rimY - 0.002), new THREE.Vector2(-ph, 0)];
  for (let k = 0; k <= 8; k++) { // the arch, from one foot's inside to the other's: feet 8 cm wide on the ground
    const a = Math.PI - (k / 8) * Math.PI;
    pts.push(new THREE.Vector2(Math.cos(a) * 0.15, Math.sin(a) * 0.042));
  }
  pts.push(new THREE.Vector2(ph, 0));
  return pts;
}

/**
 * An end plate at x = `side` * half the length, as a real trough's (#1399): one pressed plate the sheet is welded into, flush with the sheet's
 * end, its legs part of it, and its sides and arch folded in 16 mm as a flange. Its cut edges were a strip of stretched texture that read as card
 * (rounds 4 to 6); the fold has its own texture across it, and the plate's edge is out of sight behind it. Its mud is the texture's muddy end at
 * the sheet's own scale, thickest at the ground.
 */
function endPlate(side: number): THREE.BufferGeometry {
  const half = FEED_TROUGH.length / 2;
  const xo = side * (half + 0.003); // the plate's outer face, under the rim's centre line
  const flange = 0.016;
  const outline = plateOutline();
  const uAt = (z: number): number => (side < 0 ? 0.005 + (z + FEED_TROUGH.plateHalf) * 0.833 : 0.995 - (z + FEED_TROUGH.plateHalf) * 0.833); // 1 m is 0.833 of the texture's length
  const vAt = (y: number): number => 0.5 - y * 1.42; // and 0.705 m its height round the fold: the ground on its muddiest row
  const position: number[] = [];
  const uv: number[] = [];
  const tri = (a: number[], b: number[], c: number[], ta: number[], tb: number[], tc: number[]): void => {
    position.push(...a, ...b, ...c);
    uv.push(...ta, ...tb, ...tc);
  };
  const faces = THREE.ShapeUtils.triangulateShape(outline, []);
  const inner = (z: number): number => (side < 0 ? 0.25 : 0.375) + (z + FEED_TROUGH.plateHalf) * 0.833; // the inside: the steel past the mud, with the feed's grime low down
  for (const [x, facing] of [[xo, side], [xo - side * 0.004, -side]]) { // its outer face, and its inner face into the trough
    for (const [ia, ib0, ic0] of faces) {
      const [a, b, c] = [outline[ia], outline[ib0], outline[ic0]];
      const nx = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y); // which way x the triangle faces as given
      const [q, r] = nx * facing > 0 ? [b, c] : [c, b];
      const u = facing === side ? uAt : inner;
      tri([x, a.y, a.x], [x, q.y, q.x], [x, r.y, r.x], [u(a.x), vAt(a.y)], [u(q.x), vAt(q.y)], [u(r.x), vAt(r.y)]);
    }
  }
  const xi = xo - side * flange;
  const last = outline.length - 1;
  const edges: Array<[number, number]> = [[1, 2], [last, 0]]; // the flange along both legs' sides and the arch; not its top, under the rim, nor its feet, on the ground
  for (let k = 3; k < last - 1; k++) edges.push([k, k + 1]);
  for (const [i, j] of edges) {
    const [p, q] = [outline[i], outline[j]];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const [nz, ny] = [(q.y - p.y) / len, -(q.x - p.x) / len]; // across the edge in the plate's plane, for the fold's texture
    const A = [xo, p.y, p.x]; const B = [xo, q.y, q.x]; const C = [xi, q.y, q.x]; const D = [xi, p.y, p.x];
    const tA = [uAt(p.x), vAt(p.y)]; const tB = [uAt(q.x), vAt(q.y)];
    const tC = [uAt(q.x + nz * flange), vAt(q.y + ny * flange)]; const tD = [uAt(p.x + nz * flange), vAt(p.y + ny * flange)];
    tri(A, B, C, tA, tB, tC); tri(A, C, D, tA, tC, tD); // both faces of the fold
    tri(A, C, B, tA, tC, tB); tri(A, D, C, tA, tD, tC);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** The rolled rim: a tube round the top, along the sheet's edges and over the end plates, turning each corner in a round. */
function rim(): THREE.BufferGeometry {
  const { halfWidth: hw, rimY, length, rimR } = FEED_TROUGH;
  const hx = length / 2 + 0.003; // over the end plates' tops
  const c = 0.008; // the corners' round, tight as a rolled edge's, so it hugs the sheet's and the plate's corners
  const pts: THREE.Vector3[] = [];
  const corners = [[hx - c, hw - c, 0], [hx - c, -(hw - c), Math.PI / 2], [-(hx - c), -(hw - c), Math.PI], [-(hx - c), hw - c, (3 * Math.PI) / 2]] as const;
  for (const [cx, cz, a0] of corners) {
    for (let k = 0; k <= 4; k++) { // a quarter round at each corner, going round clockwise from above
      const a = a0 + (k / 4) * (Math.PI / 2);
      pts.push(new THREE.Vector3(cx + Math.sin(a) * c, rimY + 0.001, cz + Math.cos(a) * c));
    }
  }
  // Swept by hand, a ring at each of those points and none along the straight runs between them: TubeGeometry spaced its 48 rings evenly round
  // the loop, about 7 cm apart, and so cut each corner across, and the end plates' top corners showed past it (rounds 3 to 6).
  const radial = 6;
  const n = pts.length;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    const t = pts[(i + 1) % n].clone().sub(pts[(i + n - 1) % n]).normalize();
    const out = new THREE.Vector3(-t.z, 0, t.x); // across the run, level
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      position.push(p.x + Math.sin(a) * out.x * rimR, p.y + Math.cos(a) * rimR, p.z + Math.sin(a) * out.z * rimR);
      uv.push(0.3 + (0.4 * (p.x + length / 2)) / length, 0.02 + (j / radial) * 0.08); // the clean steel along the texture's top edge, above the mud
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** The two cross-bars over the top, a third of the way in from each end, set into the rim so the pig can't climb in. */
function crossBars(): THREE.BufferGeometry[] {
  const { halfWidth: hw, rimY, length } = FEED_TROUGH;
  return [-1, 1].map((s) => {
    const geo = new THREE.CylinderGeometry(0.009, 0.009, hw * 2 + 0.012, 8, 1);
    geo.rotateX(Math.PI / 2);
    geo.translate((s * length) / 6, rimY + 0.008, 0);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.42 + s * 0.08 + uv.getX(i) * 0.06, 0.02 + uv.getY(i) * 0.1); // a patch of the clean steel, its grain along the bar
    return geo;
  });
}

/** A bead of weld where each cross-bar meets the rim, on its inside: four squashed beads, the bars no longer bare rods laid on it. */
function welds(): THREE.BufferGeometry[] {
  const { halfWidth: hw, rimY, length } = FEED_TROUGH;
  return [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([s, e]) => {
    const geo = new THREE.SphereGeometry(1, 6, 4);
    geo.scale(0.014, 0.008, 0.011);
    geo.translate((s * length) / 6, rimY + 0.004, e * (hw - 0.011));
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.47 + uv.getX(i) * 0.02, 0.03 + uv.getY(i) * 0.03); // the rim's clean steel
    return geo;
  });
}

/** Half the width inside the trough at height `y`: the bottom's round, then the sheet's flare up to the rim. */
export function troughWidthAt(y: number): number {
  const { halfWidth: hw, rimY, bottomY, radius: r, sheet } = FEED_TROUGH;
  const cy = bottomY + r;
  const ri = r - sheet;
  if (y <= cy) return Math.sqrt(Math.max(0, ri * ri - (cy - y) * (cy - y)));
  return ri + ((y - cy) / (rimY - cy)) * (hw - r);
}

/** How a pellet sits on the layer: across the trough (-1 to 1), along it (m), its turn, and its size. */
interface Pellet { across: number; along: number; turn: number; size: number }

/** The pellets as one mesh: the layer's lumpy top across the trough and loose pellets on it, rewritten in place by `level`. */
function feedLayer(random: Random, setIn: number): { mesh: THREE.Mesh, fill(level: number): void } {
  const { length, sheet, bottomY, feedTop } = FEED_TROUGH;
  const half = length / 2 - 0.006;
  const cols = 40;
  const rows = 8;
  const top = new THREE.PlaneGeometry(1, 1, cols, rows).toNonIndexed(); // the layer's top: x along, y across, laid flat below
  const topCount = top.getAttribute('position').count;
  const unitTop: Array<[number, number]> = [];
  const tp = top.getAttribute('position');
  for (let i = 0; i < topCount; i++) unitTop.push([tp.getX(i) * 2 * half, tp.getY(i) * 2]);
  const pellet = (across: number, along: number): Pellet => ({ across, along, turn: random() * Math.PI, size: 0.005 + random() * 0.0015 });
  const pellets: Pellet[] = Array.from({ length: 90 }, () => pellet((random() * 2 - 1) * 0.85, (random() * 2 - 1) * (half - 0.02))); // loose on top of the packed layer
  const chip = new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, true).rotateZ(Math.PI / 2).toNonIndexed(); // a pellet: a short cylinder lying down (its ends too small to see)
  const chipUv = chip.getAttribute('uv');
  for (let i = 0; i < chipUv.count; i++) chipUv.setXY(i, 0.2 + chipUv.getX(i) * 0.06, 0.5 + chipUv.getY(i) * 0.04); // a patch of the packed pellets, so a loose one is their colour on average
  const chipPos = chip.getAttribute('position');
  const chipNormal = chip.getAttribute('normal');
  const chipCount = chipPos.count;
  const spilt: Pellet[] = Array.from({ length: 36 }, (_, k) => { // spilt over the rim onto the ground round it, close in under its sides: both long sides in turn, spread along them, and a few off each end
    const side = k % 2 ? 1 : -1;
    if (k >= 30) return pellet((random() * 2 - 1) * 0.15, side * (half + 0.02 + random() * 0.08));
    return pellet(side * (FEED_TROUGH.plateHalf + 0.005 + Math.pow(random(), 2) * 0.14), -(half + 0.05) + ((Math.floor(k / 2) + random()) / 15) * 2 * (half + 0.05));
  });
  const geo = mergeGeometries([top, ...pellets.map(() => chip.clone()), ...spilt.map(() => chip.clone())]);
  if (!geo) throw new Error('the feed layer did not merge');
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const uvs = geo.getAttribute('uv');
  // Heaped a little along the middle where it was poured, in drifts along it, and lumpy at a pellet's scale; round 8's 3.6 cm crown read as a
  // cushion, and the merged mesh's face normals banded it in stripes, so its normals now come from the surface itself, smooth.
  const lump = (x: number, a: number): number => (1 - a * a) * (0.012 + 0.005 * Math.sin(x * 4.3 + 1) + 0.004 * Math.sin(x * 23 + a * 5) * Math.cos(x * 9 - a * 7))
    + 0.0025 * Math.sin(x * 71 + a * 13) * Math.sin(x * 47 - a * 29) * (1 - a * a * a * a);
  const edge = (x: number, a: number): number => 0.005 * Math.sin(x * 6.1 + a * 2) + 0.003 * Math.sin(x * 15.7 - a) + 0.002 * Math.sin(x * 37 + a * 3); // where it meets the sides, up and down along them as it was poured
  let shown = -1;
  const mesh = new THREE.Mesh(geo, pigFeedMaterial());
  mesh.name = 'trough feed';
  mesh.receiveShadow = true;
  mesh.userData.creature = true; // goes down as the pig eats, so never in the still merge (staticMerge.ts)
  const place = (k: number, p: Pellet, cx: number, cy: number, cz: number): void => {
    const c = Math.cos(p.turn);
    const s = Math.sin(p.turn);
    for (let i = 0; i < chipCount; i++) {
      const vx = chipPos.getX(i) * p.size * 2; // a pellet is longer than it is wide
      const vy = chipPos.getY(i) * p.size;
      const vz = chipPos.getZ(i) * p.size;
      const j = topCount + k * chipCount + i;
      pos.setXYZ(j, cx + vx * c - vz * s, cy + vy, cz + vx * s + vz * c);
      const nx = chipNormal.getX(i);
      const nz = chipNormal.getZ(i);
      nor.setXYZ(j, nx * c - nz * s, chipNormal.getY(i), nx * s + nz * c); // the round's own smooth normals, turned with it
    }
  };
  spilt.forEach((p, k) => place(pellets.length + k, p, p.along, setIn + p.size * 0.5, p.across)); // on the ground, above the trough's feet by as much as they are stood into it (all buried at first in place), and there whether the trough is full or empty
  const scratch = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; // reused, as it is rewritten while she eats
  const fill = (level: number): void => {
    const l = Math.max(0, Math.min(1, level));
    if (shown >= 0 && Math.abs(l - shown) < 0.004) return;
    shown = l;
    if (l <= 0.004) { // empty: the layer and the pellets in it folded away to nothing at the bottom, the spilt ones left
      for (let i = 0; i < topCount + pellets.length * chipCount; i++) pos.setXYZ(i, 0, bottomY + sheet, 0);
      pos.needsUpdate = true;
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      return;
    }
    const y = bottomY + sheet + 0.004 + l * (feedTop - bottomY - sheet);
    const w = troughWidthAt(y) - 0.003;
    const at = (x: number, a: number): [number, number, number] => { // a point on the layer: along, across (-1 to 1)
      const ye = Math.max(bottomY + sheet + 0.002, y + edge(x, a) * Math.min(1, w / 0.1));
      const we = troughWidthAt(ye) - 0.003;
      return [x, ye + lump(x, a) * Math.min(1, we / 0.1), -a * we]; // across as -z, so it faces up
    };
    const n = scratch[0];
    const da = scratch[1];
    const dx = scratch[2];
    const back = scratch[3];
    unitTop.forEach(([x, a], i) => {
      const [px, py, pz] = at(x, a);
      pos.setXYZ(i, px, py, pz);
      da.fromArray(at(x, Math.min(1, a + 0.01))).sub(back.fromArray(at(x, Math.max(-1, a - 0.01)))); // either side of it, never past the edge
      dx.fromArray(at(x + 0.005, a)).sub(back.fromArray(at(x - 0.005, a)));
      n.crossVectors(da, dx).normalize();
      if (n.y < 0) n.negate();
      nor.setXYZ(i, n.x, n.y, n.z);
      uvs.setXY(i, x / 0.08, (-a * w) / 0.08); // the pellets' tile every 8 cm, at their own size
    });
    pellets.forEach((p, k) => {
      const a = -p.across * Math.max(0, w - 0.014) / w; // kept a pellet's length in from the sides
      const [cx, cy, cz] = at(p.along, a);
      place(k, p, cx, cy + p.size * 0.35, cz);
    });
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    uvs.needsUpdate = true;
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  };
  return { mesh, fill };
}

/**
 * Sow nuts packed as they lie in a trough (#1399): fawn pellets 5 mm across and about 10 long, lying every way and over each other, each
 * with its shadow under it and the light on its top, the dark between them. One tile 8 cm square that repeats without a seam, so a pellet is
 * its real size; the hens' mixed feed, 2 mm specks at a 10 cm tile, read as sand or sawdust here (rounds 8 and 9).
 */
function pigFeedTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4a3420';
    ctx.fillRect(0, 0, w, h);
    const r = 8; // half a pellet's width in pixels, 3.2 to the millimetre
    for (let i = 0; i < 420; i++) {
      const x = random() * w;
      const y = random() * h;
      const turn = random() * Math.PI;
      const long = r * (1.6 + random() * 0.7);
      const tone = random() * 34;
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h], [w, h], [-w, -h], [w, -h], [-w, h]]) { // drawn again across each edge, so the tile has no seam
        const cx = x + ox;
        const cy = y + oy;
        if (cx < -long - 4 || cx > w + long + 4 || cy < -long - 4 || cy > h + long + 4) continue;
        ctx.fillStyle = 'rgba(34,22,12,0.55)'; // its shadow on what it lies on
        ctx.beginPath();
        ctx.ellipse(cx + 2.5, cy + 3, long, r, turn, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgb(${142 + tone},${106 + tone * 0.8},${66 + tone * 0.6})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, long, r, turn, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(240,214,170,0.4)'; // the light along its top
        ctx.beginPath();
        ctx.ellipse(cx - 1.5, cy - 2.5, long * 0.75, r * 0.4, turn, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

let pigFeed: THREE.MeshStandardMaterial | null = null;
/** The pig's feed in her trough (`pigFeedTexture`), bumped by its own shading so the pellets take the light. Shared; never change or dispose of it. */
function pigFeedMaterial(): THREE.MeshStandardMaterial {
  if (pigFeed) return pigFeed;
  const page = typeof document !== 'undefined';
  const map = page ? pigFeedTexture(createRandom(0x50f1)) : null;
  pigFeed = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, color: page ? 0xffffff : 0x9a7444, roughness: 0.9 });
  pigFeed.name = 'pig feed';
  return pigFeed;
}

let troughSteel: THREE.MeshStandardMaterial | null = null;
/** The feed trough's steel (`troughTexture`), a dull shine. Shared; never change or dispose of it. */
function troughMaterial(): THREE.MeshStandardMaterial {
  if (troughSteel) return troughSteel;
  troughSteel = new THREE.MeshStandardMaterial({ map: troughTexture(createRandom(0x7e0c)), metalness: 0.2, roughness: 0.66 }); // more metal than that and the round rim, the bars and the plates took the sky's blue
  return troughSteel;
}

/** The pig's feed trough on its own, its foot on y = 0, along x. */
function feedTrough(random: Random, setIn: number): TroughModel {
  const group = new THREE.Group();
  group.name = 'pigTrough';
  const parts = [
    sheetFace(troughProfile(0), true),
    sheetFace(troughProfile(FEED_TROUGH.sheet), false),
    endPlate(-1),
    endPlate(1),
    rim(),
    ...crossBars(),
    ...welds(),
  ].map((g) => (g.index ? g.toNonIndexed() : g));
  const steelGeo = mergeGeometries(parts.map((g) => {
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    return g;
  }));
  if (!steelGeo) throw new Error('the trough did not merge');
  const steel = new THREE.Mesh(steelGeo, troughMaterial());
  steel.name = 'trough';
  steel.castShadow = true; // its two faces of sheet 4 mm apart shadowed each other in a fine grid (look round 1), so it takes no shadows itself
  group.add(steel);
  const feed = feedLayer(random, setIn);
  group.add(feed.mesh);
  feed.fill(0);
  return { group, fill: feed.fill };
}

/** A trough: the neighbour's water trough into her yard's piece, or the pig's feed trough (#1399). */
export function troughModel(o: TroughOptions): TroughModel {
  if (o.kind === 'water') {
    waterTrough(o.P, o.hx, o.m, o.finished, o.piped);
    return { group: o.P.group, fill: () => {} };
  }
  return feedTrough(o.random, o.setIn);
}

/** The feed trough on the bench as full, half eaten and empty (tools/bench.mjs `--pose`). */
export const BENCH_POSES: ReadonlyArray<{ name: string, pose(model: THREE.Object3D): void }> = [
  ['full', 1], ['half', 0.45], ['low', 0.12], ['empty', 0],
].map(([name, level]) => ({
  name: String(name),
  pose: (model: THREE.Object3D) => {
    const fill: unknown = model.userData.fill;
    if (typeof fill === 'function') fill(Number(level));
  },
}));

/** The feed trough as the bench and the catalogue stand it, its fill on its group for the poses. */
export function feedTroughSample(level = 1): THREE.Group {
  const t = troughModel({ kind: 'feed', random: sampleRandom(), setIn: 0 });
  t.group.userData.fill = t.fill;
  t.fill(level);
  return t.group;
}

/** The materials a ring feeder takes: its galvanised tube and sheet, and the hay in it. */
export interface RingFeederMaterials { galv: THREE.Material; hay: THREE.Material }

const TAU = Math.PI * 2;

/** A cylinder's wall seen from inside: the same open tube turned inside out. */
function insideOut(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of ['position', 'normal', 'uv']) {
    const a = g.getAttribute(name);
    for (let t = 0; t < a.count; t += 3) {
      for (let k = 0; k < a.itemSize; k++) {
        const b = a.getComponent(t + 1, k);
        a.setComponent(t + 1, k, a.getComponent(t + 2, k));
        a.setComponent(t + 2, k, b);
      }
    }
  }
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/** What is left of a round bale the herd has been at (#1490): slumped, wider at its foot, its sides pulled into hollows and its top torn and uneven, its foot at y 0. */
function eatenBale(random: Random): THREE.BufferGeometry {
  const profile = [[0.8, 0.02], [0.8, 0.12], [0.77, 0.3], [0.74, 0.5], [0.7, 0.66], [0.62, 0.79], [0.48, 0.87], [0.28, 0.9], [0.1, 0.9], [0.001, 0.9]];
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 44);
  const phase = [random() * TAU, random() * TAU, random() * TAU, random() * TAU];
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const eaten = 1 - 0.34 * Math.exp(-((Math.atan2(Math.sin(a - phase[3]), Math.cos(a - phase[3])) / 0.75) ** 2)) * Math.min(1, y / 0.35); // the side they have been at
    const pulled = eaten + 0.09 * Math.sin(a * 3 + phase[0] + y * 2) + 0.05 * Math.sin(a * 7 + phase[1] - y * 5) + 0.03 * Math.sin(a * 13 + phase[3] + y * 11) + 0.02 * Math.sin(a * 19 - y * 23);
    const torn = y * (0.1 * Math.sin(a * 2 + phase[2]) + 0.05 * Math.sin(a * 5 + phase[1])) * r;
    pos.setXYZ(i, x * pulled, y + torn, z * pulled);
    uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 1.6);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * A steel ring feeder round a round bale, about the piece's middle. The neighbour's yard's (#911) is `kind` 'bars', the calls and their order as her
 * yard has always drawn it, so its merge comes out the same. The one out in a field is 'sheeted' (#1490): 2.1 m across in three sections bolted
 * together, a sheet round its foot to keep the hay in, upright bars to feed between, and a slumped bale with wisps pulled out over the sheet.
 */
export function ringFeederModel({ P, m, kind = 'bars', random }: { P: Piece, m: RingFeederMaterials, kind?: 'bars' | 'sheeted', random?: Random }): THREE.Group {
  const hoop = (R: number, r: number, y: number, seg: number): void => {
    P.add(new THREE.TorusGeometry(R, r, 5, seg), m.galv, 0, y, 0, 0, Math.PI / 2, 0);
  };
  if (kind === 'bars') {
    const R = 1.0;
    for (const y of [0.22, 0.6, 0.98]) hoop(R, 0.032, y, 22);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      P.tube(0.022, 1.0, m.galv, Math.cos(a) * R, 0.53, Math.sin(a) * R, 'y', 0.022, 5); // on the feet, 3 cm up
    }
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) P.box(0.1, 0.06, 0.4, m.galv, Math.cos(a) * R, 0.03, Math.sin(a) * R, 0.5, a); // the feet
    P.tube(0.7, 1.15, m.hay, 0.05, 0.58, 0.04, 'y', 0.68, 14); // the bale, half eaten and lopsided
    P.tube(0.62, 0.04, m.hay, 0.05, 1.17, 0.04, 'y', 0.6, 14);
    return P.group;
  }
  if (!random) throw new TypeError('A sheeted ring feeder needs a stream for its bale');
  const R = 1.05;
  const wall = (r: number): THREE.BufferGeometry => {
    const geo = new THREE.CylinderGeometry(r, r, 0.56, 36, 1, true);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 0.28); // two metres a tile, a whole number of them round
    return geo;
  };
  P.add(wall(R + 0.004), m.galv, 0, 0.28, 0); // the sheet round its foot, its foot 0 to 3 cm in the mud
  P.add(insideOut(wall(R - 0.004)), m.galv, 0, 0.28, 0);
  for (const [y, r] of [[0.03, 0.026], [0.56, 0.026], [1.12, 0.03]]) hoop(R, r, y, 36);
  const bars = 18;
  for (let i = 0; i < bars; i++) {
    const a = ((i + 0.5) / bars) * TAU;
    P.tube(0.02, 0.58, m.galv, Math.cos(a) * R, 0.84, Math.sin(a) * R, 'y', 0.02, 6); // from inside the sheet's hoop up into the top one
  }
  for (let i = 0; i < 3; i++) { // the plates its three sections are bolted together by, standing off the sheet
    const a = (i / 3) * TAU;
    P.box(0.03, 1.08, 0.09, m.galv, Math.cos(a) * (R + 0.024), 0.57, Math.sin(a) * (R + 0.024), 0.5, -a);
    for (const y of [0.18, 0.42, 0.98]) {
      const bolt = new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6);
      bolt.rotateZ(Math.PI / 2);
      P.add(bolt, m.galv, Math.cos(a) * (R + 0.044), y, Math.sin(a) * (R + 0.044), -a);
    }
  }
  P.add(eatenBale(random), m.hay, 0.06, 0, -0.04);
  /** A stalk through `pts`, tapering to nothing it catches on. */
  const stalk = (pts: number[][], r: number): void => {
    P.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 4, r, 3), m.hay, 0, 0, 0);
  };
  for (let i = 0; i < 13; i++) { // locks of hay pulled out over the sheet and left hanging down it, a dozen stalks from one place
    const a = random() * TAU;
    const long = 0.16 + random() * 0.22;
    for (let j = 0; j < 12; j++) {
      const from = a + (random() - 0.5) * 0.16;
      const to = from + (random() - 0.5) * 0.16;
      const drop = long * (0.45 + random() * 0.65);
      const out = 0.045 + random() * 0.035;
      const at = (turn: number, r: number, y: number): number[] => [Math.cos(turn) * (R + r), y, Math.sin(turn) * (R + r)];
      stalk([at(from, -0.13, 0.55 + random() * 0.06), at(from, 0, 0.6 + random() * 0.015), at((from + to) / 2, out, 0.57), at(to, out * 0.8, 0.57 - drop)], 0.0022 + random() * 0.0016);
    }
  }
  for (let i = 0; i < 70; i++) { // and the bale's own loose ends, standing out of its torn top and lying on the ground inside the ring
    const a = random() * TAU;
    const low = i % 3 === 0;
    const r = low ? 0.86 + random() * 0.12 : random() * 0.3;
    const y = low ? 0.05 : 0.8;
    const turn = random() * TAU;
    const len = 0.12 + random() * 0.16;
    const x = 0.06 * (low ? 0 : 1) + Math.cos(a) * r;
    const z = Math.sin(a) * r - (low ? 0 : 0.04);
    stalk([[x, y - 0.06, z], [x + Math.cos(turn) * len * 0.4, y + 0.05 + random() * 0.05, z + Math.sin(turn) * len * 0.4], [x + Math.cos(turn) * len * (low ? 0.6 : 1), y + (low ? 0 : 0.03), z + Math.sin(turn) * len * (low ? 0.6 : 1)]], 0.0026);
  }
  return P.group;
}

/** Hay as it hangs together in a bale: stalks lying every way but mostly along it, pale over dark, a metre a tile. */
function baleHayTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#746440';
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (let i = 0; i < 5200; i++) {
      const lit = i / 5200; // the later ones lie on top and catch the light
      const x = random() * w;
      const y = random() * h;
      const turn = (random() - 0.5) * (random() < 0.7 ? 0.9 : 3);
      const len = 14 + random() * 46;
      ctx.strokeStyle = `rgba(${86 + lit * 80 + random() * 32},${76 + lit * 72 + random() * 28},${40 + lit * 38 + random() * 22},${0.45 + random() * 0.4})`;
      ctx.lineWidth = 1 + random() * 1.6;
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { // across the edges too, so the tile has no seam
        const ex = Math.cos(turn) * len;
        const ey = Math.sin(turn) * len;
        if (x + ox + ex < -len || x + ox > w + len || y + oy + Math.abs(ey) < -len || y + oy > h + len) continue;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + ex / 2, y + oy + ey / 2 + (i % 7) - 3, x + ox + ex, y + oy + ey);
        ctx.stroke();
      }
    }
  });
}

let fieldGear: (WaterTroughMaterials & RingFeederMaterials) | null = null;
/**
 * What a trough and a ring feeder out in a field are made of (#1490), shared by every one: galvanised steel gone dull, dark water, black rubber and
 * pipe, and hay. Each texture from a stream of its own; never change one.
 */
export function fieldGearMaterials(): WaterTroughMaterials & RingFeederMaterials {
  if (fieldGear) return fieldGear;
  const page = typeof document !== 'undefined';
  const galv = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : 0x949899, map: page ? galvanisedTexture(streamFor('field gear galvanised'), 'field') : null, roughness: 0.6, metalness: 0.35 });
  const hay = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : 0xb09a5c, map: page ? baleHayTexture(streamFor('field gear hay')) : null, roughness: 1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x232b27, roughness: 0.12, metalness: 0.2 });
  fieldGear = { galv, hay, glass, rubber: paletteMaterial('rubber') };
  return fieldGear;
}

let scummed: THREE.MeshStandardMaterial | null = null;
/** Water that has stood in a trough (#1514): dark and brown-green, a film of scum gathered along its edges and at its far end, bits of straw and a leaf or two on it. One sheet the trough's length. Shared; never change it. */
export function scummedWaterMaterial(): THREE.MeshStandardMaterial {
  if (scummed) return scummed;
  const page = typeof document !== 'undefined';
  const random = streamFor('trough water');
  const map = page ? canvasTexture(1024, 320, (ctx, w, h) => {
    ctx.fillStyle = '#2b3126';
    ctx.fillRect(0, 0, w, h);
    const daub = (x: number, y: number, r: number, colour: string, a: number): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${colour},${a})`);
      g.addColorStop(0.6, `rgba(${colour},${a * 0.6})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (let i = 0; i < 70; i++) daub(random() * w, random() * h, 30 + random() * 80, random() < 0.5 ? '18,22,18' : '70,72,48', 0.16);
    for (let i = 0; i < 480; i++) { // the scum: thick at the end away from the valve and in along the sides, the middle clear
      const x = w * (1 - random() ** 2.4);
      const side = random() ** 3 * 0.5;
      const y = h * (random() < 0.5 ? side : 1 - side);
      daub(x, y, 5 + random() * 20, random() < 0.6 ? '112,122,62' : '134,132,88', 0.22 + random() * 0.24);
    }
    for (let i = 0; i < 260; i++) { // froth in small rings against the steel
      const x = w * (1 - random() ** 1.6);
      const y = random() < 0.5 ? random() ** 2 * h * 0.18 : h - random() ** 2 * h * 0.18;
      ctx.strokeStyle = `rgba(196,196,160,${0.25 + random() * 0.3})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + random() * 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 26; i++) { // straw blown in
      const [x, y, a, len] = [random() * w, random() * h, random() * Math.PI, 18 + random() * 40];
      ctx.strokeStyle = `rgba(${188 + random() * 30},${164 + random() * 24},${98 + random() * 20},0.85)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  }) : null;
  scummed = new THREE.MeshStandardMaterial({ map, color: page ? 0xffffff : 0x3a4030, roughness: 0.28, metalness: 0.05 });
  scummed.name = 'scummed trough water';
  return scummed;
}

/** m: the patch of mud the stock tread round a trough on a yard (`troughMud`), its back edge under the trough. */
export const TROUGH_MUD = { w: 4, d: 2.2 };
let trodden: THREE.MeshStandardMaterial | null = null;
/** The mud at a trough's foot on concrete (#1514): slopped wet by it, trodden thin and dry further out, cattle's cloven prints all through it and a few dry ones walked away. */
function troughMudMaterial(): THREE.MeshStandardMaterial {
  if (trodden) return trodden;
  const page = typeof document !== 'undefined';
  const random = streamFor('trough mud');
  const map = page ? canvasTexture(1024, 563, (ctx, w, h) => {
    const m = w / TROUGH_MUD.w; // a metre, in pixels
    ctx.clearRect(0, 0, w, h);
    const near = (x: number, y: number): number => { // 1 at the trough, 0 at the patch's edge, its back edge too where that is past the trough's ends
      const past = Math.min(1, Math.max(0, (Math.abs(x - w / 2) / m - 0.65) / 0.25));
      const out = Math.min(1, Math.max(0, (y / m - 0.22) / 0.3));
      return Math.max(0, 1 - Math.hypot((x / w - 0.5) / 0.46, (y / h) / 0.92)) * (1 - past * (1 - out));
    };
    const daub = (x: number, y: number, r: number, colour: string, a: number): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${colour},${a})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (let i = 0; i < 2600; i++) {
      const [x, y] = [random() * w, random() * h];
      const k = near(x, y);
      if (random() > k * 1.5) continue;
      const wet = k > 0.55 && random() < 0.7;
      daub(x, y, (0.03 + random() * 0.11) * m * (0.5 + k), wet ? '52,42,30' : '98,82,60', 0.1 + k * 0.34);
    }
    const hoof = (x: number, y: number, a: number, s: number, alpha: number): void => { // two claws side by side, their points forward, the mud pushed up round them
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      for (const [grow, colour] of [[1.3, `rgba(134,116,88,${alpha * 0.45})`], [1.1, `rgba(60,48,34,${alpha * 0.4})`], [0.94, `rgba(34,27,19,${alpha * 0.8})`]] as const) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = colour;
          ctx.beginPath();
          ctx.moveTo(side * s * 0.04, s * 0.4 * grow);
          ctx.quadraticCurveTo(side * s * 0.5 * grow, s * 0.52 * grow, side * s * 0.42 * grow, 0);
          ctx.quadraticCurveTo(side * s * 0.38 * grow, -s * 0.42, side * s * 0.17, -s * 0.6 * grow); // the toe
          ctx.quadraticCurveTo(side * s * 0.19, -s * 0.2, side * s * 0.04, s * 0.4 * grow); // the cleft, wider to the front
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    };
    for (let i = 0; i < 260; i++) {
      const [x, y] = [random() * w, (0.2 + random() * 0.8) * h];
      const k = near(x, y);
      if (k < 0.1 || random() > 0.25 + k) continue;
      hoof(x, y, (random() - 0.5) * (random() < 0.8 ? 0.9 : 5), (0.095 + random() * 0.035) * m, 0.12 + random() * (0.25 + k * 0.5)); // most facing the water
    }
  }) : null;
  trodden = new THREE.MeshStandardMaterial({ map, color: page ? 0xffffff : 0x5a4a36, transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  trodden.name = 'trough mud';
  return trodden;
}

/** The water trough on its pipe, 1.8 m long, with scummed water in it. On y = 0, its pipe at the back (-z). */
export const pipedTrough = (): THREE.Group =>
  troughModel({ kind: 'water', P: piece(0, 'waterTrough'), hx: 0.9, m: { ...fieldGearMaterials(), glass: scummedWaterMaterial() }, piped: true }).group;

/** The mud at a trough's foot, lying flat a few millimetres over the concrete it is stood on, its back edge at z 0 and the rest out along +z (#1514). */
export function troughMud(): THREE.Mesh {
  const mud = new THREE.Mesh(new THREE.PlaneGeometry(TROUGH_MUD.w, TROUGH_MUD.d).rotateX(-Math.PI / 2).translate(0, 0.006, TROUGH_MUD.d / 2), troughMudMaterial());
  mud.name = 'trough mud';
  return mud;
}

/** m: a ten-gallon milk churn: how tall it is with its lid on, and its body's radius. */
export const CHURN = { height: 0.76, radius: 0.18 };
/**
 * An old ten-gallon milk churn (#1514) as its body, its lid and its handles, for galvanised steel gone dull: a foot ring, a straight body with a hoop round it and dents in its sides, a sloping
 * shoulder up to a rolled rim, a domed mushroom lid knocked a little askew with a handle over it, and a handle each side of the shoulder. On y = 0, its handles along x.
 */
export function milkChurn(random: Random): [body: THREE.BufferGeometry, lid: THREE.BufferGeometry, handles: THREE.BufferGeometry] {
  const SEG = 36;
  const turned = (profile: ReadonlyArray<readonly [number, number]>, seg: number): THREE.BufferGeometry => {
    const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const uv = geo.getAttribute('uv');
    const pos = geo.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.13, pos.getY(i)); // about a metre a tile, its one join at the back
    return geo.rotateY(Math.PI);
  };
  const body = turned([[0.001, 0.014], [0.168, 0.014], [0.17, 0], [0.183, 0], [0.185, 0.04], [0.177, 0.05], [0.176, 0.08], [0.176, 0.11], [0.176, 0.14], [0.176, 0.17], [0.176, 0.2], [0.176, 0.23], [0.184, 0.238], [0.184, 0.254], [0.176, 0.262], [0.176, 0.29], [0.176, 0.32], [0.176, 0.35],
    [0.176, 0.375], [0.176, 0.4], [0.176, 0.43], [0.18, 0.468], [0.172, 0.49], [0.118, 0.585], [0.108, 0.605], [0.108, 0.65], [0.126, 0.658], [0.128, 0.674], [0.11, 0.68], [0.001, 0.68]], SEG);
  // Two knocks you can see from standing, one each side of its front, and a few small ones anywhere.
  const dents = [0, 1, 2, 3, 4].map((k) => (k < 2
    ? { a: Math.PI / 2 + (k ? 1 : -1) * (0.25 + random() * 0.55), y: k ? 0.31 + random() * 0.08 : 0.12 + random() * 0.07, deep: 0.022 + random() * 0.01, r: 0.055 + random() * 0.02 }
    : { a: random() * TAU, y: 0.1 + random() * 0.34, deep: 0.006 + random() * 0.008, r: 0.04 + random() * 0.03 }));
  const pos = body.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const r = Math.hypot(x, z);
    if (r < 0.16 || y < 0.05 || y > 0.47) continue;
    let by = 0;
    for (const d of dents) {
      const round = Math.atan2(Math.sin(Math.atan2(z, x) - d.a), Math.cos(Math.atan2(z, x) - d.a)) * r;
      by += d.deep * Math.exp(-(round * round + (y - d.y) ** 2) / (d.r * d.r));
    }
    pos.setXYZ(i, x * (1 - by / r), y, z * (1 - by / r));
  }
  body.computeVertexNormals();
  // The turned skin's two edges are the same line, so each point on them takes the light both sides of it do.
  const normal = body.getAttribute('normal');
  const rows = pos.count / (SEG + 1);
  for (let i = 0; i < rows; i++) {
    const n = new THREE.Vector3().fromBufferAttribute(normal, i).add(new THREE.Vector3().fromBufferAttribute(normal, i + SEG * rows)).normalize();
    for (const at of [i, i + SEG * rows]) normal.setXYZ(at, n.x, n.y, n.z);
  }
  const lid = turned([[0.131, 0.682], [0.131, 0.66], [0.14, 0.66], [0.143, 0.676], [0.136, 0.694], [0.11, 0.716], [0.06, 0.732], [0.001, 0.737]], SEG);
  const loop = (r: number): THREE.BufferGeometry => new THREE.TorusGeometry(r, 0.008, 6, 10, Math.PI);
  const askew = new THREE.Matrix4().makeTranslation(0, 0.672, 0).multiply(new THREE.Matrix4().makeRotationZ((random() - 0.5) * 0.07)).multiply(new THREE.Matrix4().makeTranslation(0, -0.668, 0));
  const handles: THREE.BufferGeometry | null = mergeGeometries([
    loop(0.045).scale(1, 0.8, 1).rotateY(random() * Math.PI).translate(0, 0.722, 0).applyMatrix4(askew),
    ...[0, Math.PI].map((side) => loop(0.053).scale(1, 0.85, 1).rotateZ(-1.094).translate(0.151, 0.517, 0) // both ends in the shoulder's slope
      .rotateY(side)),
  ]);
  if (!handles) throw new Error('the churn\'s handles did not merge');
  return [body, lid.applyMatrix4(askew), handles];
}

/** What the stock gear kit holds (#1399, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Stock gear',
  about: 'What a farm\'s animals eat and drink from, and the churns their milk went in: troughs and the mud at their feet, ring feeders and milk churns',
  helpers: {
    pipedTrough: 'the piped water trough built 1.8 m long in its own steel and water (`troughModel`\'s kind "piped")',
    troughWidthAt: 'half the width inside the feed trough at a height, for where its pellets lie',
    feedTroughSample: 'the feed trough built and filled, for the bench and the catalogue',
  },
  pieces: [
    {
      name: 'troughModel', about: 'A galvanised trough: the neighbour\'s water trough with its ball cock, or the pig\'s round-bottomed feed trough with a rolled rim, cross-bars and pellets that go down',
      takes: '{ kind: \'water\', P, hx, m: { galv, glass, rubber }, finished, piped } or { kind: \'feed\', random }', kinds: ['feed', 'water', 'piped'],
      sample: (kind?: string): THREE.Object3D => {
        if (kind === 'piped') return pipedTrough();
        if (kind !== 'water') return feedTroughSample(1);
        const P = piece(0, 'waterTrough');
        const dm = dairyMaterials(sampleRandom(), sampleMaterial());
        return sideBySide([troughModel({ kind: 'water', P, hx: 0.9, m: dm }).group]); // (her yard's; a field's is `finished`)
      },
    },
    { name: 'milkChurn', about: 'An old ten-gallon milk churn with a foot ring, a hoop, a rolled rim, a domed lid and three handles, dented, its geometries for dull galvanised steel', takes: 'random', sample: (): THREE.Object3D => new THREE.Group().add(...milkChurn(sampleRandom()).map((geo) => new THREE.Mesh(geo, fieldGearMaterials().galv))) },
    { name: 'troughMud', about: 'The mud at a trough\'s foot on concrete, wet by it and trodden thin, with cattle\'s hoof prints through it', takes: 'nothing', sample: (): THREE.Object3D => troughMud() },
    { name: 'scummedWaterMaterial', about: 'Water that has stood in a trough, scum along its edges and straw on it, one sheet the trough\'s length', takes: 'nothing', sample: (): THREE.Object3D => sampleMesh(new THREE.PlaneGeometry(1.7, 0.57).rotateX(-Math.PI / 2), scummedWaterMaterial()) },
    {
      name: 'ringFeederModel', about: 'A steel ring feeder round a round bale: the neighbour\'s yard\'s in bars, or a field\'s with a sheet round its foot and a slumped, pulled-at bale',
      takes: '{ P, m: { galv, hay }, kind, random }', kinds: ['sheeted', 'bars'],
      sample: (kind?: string): THREE.Object3D => ringFeederModel({ P: piece(0, 'ringFeeder'), m: fieldGearMaterials(), kind: kind === 'bars' ? 'bars' : 'sheeted', random: sampleRandom() }),
    },
    {
      name: 'fieldGearMaterials', about: 'What a trough or a ring feeder out in a field is made of: dull galvanised steel, dark water, rubber and hay, shared', takes: 'nothing',
      sample: (): THREE.Object3D => sideBySide([fieldGearMaterials().galv, fieldGearMaterials().hay].map((m) => materialBall(m))),
    },
  ],
};
