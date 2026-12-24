// The kit of stock gear (#1399): what a farm's animals eat and drink from, built once and stood wherever a place keeps stock. The pig's trough was
// the farm's second trough, after the neighbour's water trough (#911), so the trough came here by the rule of two (looks.md).
//
//   troughModel({ kind: 'water', P, hx, m })  the neighbour's galvanised water trough: box sides on a floor, a rolled rim, the water a little under the
//                                             lip and a ball cock at one end, added to her yard's piece `P` in its own frame, as her yard merges it
//   troughModel({ kind: 'feed', random })     the pig's galvanised feed trough: 1.2 m of folded sheet with a round bottom between two end plates that
//                                             stand it on the ground as feet, a rolled rim round its top, two cross-bars so she can't stand in it,
//                                             scuffed and muddy at its ends; its pellets a layer that `fill(level)` sets, 0 empty to 1 full
//
// The trough's steel is one mesh; the pellets are another, kept out of the still merge (`userData.creature`, staticMerge.ts) as they go down
// while the pig eats, and moved by rewriting their positions in place, never by building them again.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { galvanisedTexture } from './metal.ts';
import { feedMaterial } from '../orchardKit.ts';
import { dairyMaterials, piece } from '../dairyKit.ts';
import { createRandom } from '../../core/random.ts';
import type { Random } from '../../core/saveData.ts';
import type { Piece } from '../dairyKit.ts';
import { sampleMaterial, sampleRandom, sideBySide, type Kit } from './catalogue.ts';

/** The pig's feed trough in metres (#1399): 1.2 m long, its rim 0.3 m up, its sheet folded round a bottom 6 cm off the ground. */
export const FEED_TROUGH = {
  length: 1.2,
  halfWidth: 0.21, // the sheet's top edges, under the rim
  rimY: 0.3,
  bottomY: 0.06, // the outside of the bottom, over the arch between the end plates' feet
  radius: 0.19, // the round of the bottom
  sheet: 0.004, // the sheet steel's thickness
  rimR: 0.013, // the rolled rim's tube
  plateHalf: 0.214, // the end plates' half width, their edges just outside the sheet's widest
  feedTop: 0.235, // where a full trough's pellets lie
};

/** The materials the water trough takes from the yard it stands in. */
export interface WaterTroughMaterials { galv: THREE.Material; glass: THREE.Material; rubber: THREE.Material }

/** What to build: the neighbour's water trough into her yard's piece, or the pig's feed trough on its own. */
export type TroughOptions =
  | { kind: 'water', P: Piece, hx: number, m: WaterTroughMaterials }
  | { kind: 'feed', random: Random };

/** A trough as built: its group, and how full of feed it looks (the water trough's level never changes). */
export interface TroughModel { group: THREE.Group; fill(level: number): void }

/** The neighbour's water trough (#911), as her yard has always drawn it: the calls and their order are hers, so the yard's merge comes out the same. */
function waterTrough(P: Piece, hx: number, m: WaterTroughMaterials): void {
  const L = hx * 2;
  P.box(L - 0.06, 0.05, 0.56, m.galv, 0, 0.025, 0, 1); // the floor, between the walls
  for (const s of [-1, 1]) P.box(L, 0.45, 0.04, m.galv, 0, 0.25, s * 0.3, 1);
  for (const s of [-1, 1]) P.box(0.04, 0.45, 0.56, m.galv, s * (hx - 0.02), 0.25, 0, 1); // the ends, between the long walls
  P.box(L - 0.1, 0.02, 0.5, m.glass, 0, 0.4, 0, 1); // the water, a little under the lip
  for (const s of [-1, 1]) P.tube(0.022, L + 0.04, m.galv, 0, 0.485, s * 0.3, 'x', 0.022, 6); // the rolled rim
  P.box(0.04, 0.3, 0.04, m.galv, -hx + 0.2, 0.62, -0.25, 0.3); // the ball cock's arm, up from the end
  P.between([-hx + 0.2, 0.46, -0.25], [-hx + 0.5, 0.5, -0.05], 0.012, m.galv, 5);
  P.add(new THREE.SphereGeometry(0.075, 8, 6), m.rubber, -hx + 0.5, 0.455, -0.05); // the float
}

/** Where the sheet has a row of points along its length (0 one end, 1 the other): close at the ends, where the mud is, so it fades in over a hand's width. */
const STATIONS = [0, 0.03, 0.07, 0.11, 0.16, 0.22, 0.35, 0.5, 0.65, 0.78, 0.84, 0.89, 0.93, 0.97, 1];

/** Splashed mud, 0 clean to 1 caked: thick up each end of the trough and along its foot, thinning toward the middle and the rim (#1399). */
export function troughMud(x: number, y: number, z = 0): number {
  const end = Math.max(0, Math.min(1, (Math.abs(x) - (FEED_TROUGH.length / 2 - 0.26)) / 0.22)); // the last quarter metre of each end
  const low = Math.max(0, 1 - y / 0.2);
  const splash = 0.5 + 0.5 * Math.sin(x * 41 + z * 57 + y * 23) * Math.cos(x * 17 - z * 29 + y * 61); // blotchy, not a smooth fade
  return Math.max(0, Math.min(1, (end * (0.55 + 0.45 * low) + low * 0.3) * (0.6 + 0.8 * splash)));
}

/** Vertex colours for the steel: white (the texture as it is) where clean, the mud's brown where it is caked. */
function mudColours(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const colour: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const m = troughMud(pos.getX(i), pos.getY(i), pos.getZ(i));
    colour.push(1 - m * 0.6, 1 - m * 0.7, 1 - m * 0.8); // to a dark earthy brown where it is caked
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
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
  const along = STATIONS.map((t) => -half + t * half * 2);
  const n = along.length;
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let s = 0;
  pts.forEach(([z, y], k) => {
    if (k > 0) s += Math.hypot(z - pts[k - 1][0], y - pts[k - 1][1]);
    for (const x of along) {
      position.push(x, y, z);
      uv.push((x + half) / 0.45, s / 0.45);
    }
  });
  for (let k = 0; k + 1 < pts.length; k++) {
    for (let j = 0; j + 1 < n; j++) {
      const a = k * n + j;
      const c = a + n;
      if (outward) index.push(a, a + 1, c, a + 1, c + 1, c);
      else index.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** A flat outline in (z, y) as a plate `depth` thick standing across the trough at its end (`side` -1 or 1), its uvs on the texture's muddy ends. */
function endPiece(outline: ReadonlyArray<[number, number]>, side: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  outline.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const depth = 0.006;
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);
  geo.translate(side * (FEED_TROUGH.length / 2 + 0.001), 0, 0);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (side < 0 ? 0.04 : 0.96) + pos.getZ(i) * 0.12, pos.getY(i) / 0.5); // the ends of the texture
  return geo;
}

/**
 * An end plate at x = `side` * half the length, as a real trough's: the sheet's end welded into a plate cut to the sheet's outside a centimetre proud of it,
 * its top straight across under the rim, and two splayed feet from it to the ground.
 */
function endPlate(side: number): THREE.BufferGeometry[] {
  const { halfWidth: hw, rimY } = FEED_TROUGH;
  const round = troughProfile(-0.01).slice(1, -1); // the bottom's round, a centimetre outside the sheet
  const plate: Array<[number, number]> = [[-hw, rimY + 0.003], ...round, [hw, rimY + 0.003]];
  const feet = [-1, 1].map((s) => endPiece([[s * 0.2, 0], [s * 0.12, 0], [s * 0.11, 0.13], [s * 0.175, 0.17]], side)); // up into the plate, which hides their tops
  return [endPiece(plate, side), ...feet];
}

/** The rolled rim: a tube round the top, along the sheet's edges and over the end plates, its corners a little rounded. */
function rim(): THREE.BufferGeometry {
  const { halfWidth: hw, rimY, length, rimR } = FEED_TROUGH;
  const hx = length / 2 + 0.002;
  const c = 0.014; // the corners' round
  const y = rimY + 0.001;
  const path = new THREE.Shape(); // in (x, z) from above
  path.moveTo(-hx + c, -hw);
  path.lineTo(hx - c, -hw);
  path.quadraticCurveTo(hx, -hw, hx, -hw + c);
  path.lineTo(hx, hw - c);
  path.quadraticCurveTo(hx, hw, hx - c, hw);
  path.lineTo(-hx + c, hw);
  path.quadraticCurveTo(-hx, hw, -hx, hw - c);
  path.lineTo(-hx, -hw + c);
  path.quadraticCurveTo(-hx, -hw, -hx + c, -hw);
  const flat = path.getPoints(3);
  if (flat.length > 1 && flat[0].distanceTo(flat[flat.length - 1]) < 1e-6) flat.pop();
  const pts = flat.map((q) => new THREE.Vector3(q.x, y, q.y));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, 44, rimR, 5, true);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 0.05);
  return geo;
}

/** The two cross-bars over the top, a third of the way in from each end, set into the rim so the pig can't climb in. */
function crossBars(): THREE.BufferGeometry[] {
  const { halfWidth: hw, rimY, length } = FEED_TROUGH;
  return [-1, 1].map((s) => {
    const geo = new THREE.CylinderGeometry(0.009, 0.009, hw * 2 + 0.012, 6, 1);
    geo.rotateX(Math.PI / 2);
    geo.translate((s * length) / 6, rimY + 0.008, 0);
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
function feedLayer(random: Random): { mesh: THREE.Mesh, fill(level: number): void } {
  const { length, sheet, bottomY, feedTop } = FEED_TROUGH;
  const half = length / 2 - 0.006;
  const cols = 16;
  const rows = 4;
  const top = new THREE.PlaneGeometry(1, 1, cols, rows).toNonIndexed(); // the layer's top: x along, y across, laid flat below
  const topCount = top.getAttribute('position').count;
  const unitTop: Array<[number, number]> = [];
  const tp = top.getAttribute('position');
  for (let i = 0; i < topCount; i++) unitTop.push([tp.getX(i) * 2 * half, tp.getY(i) * 2]);
  const pellets: Pellet[] = Array.from({ length: 48 }, () => ({ across: (random() * 2 - 1) * 0.85, along: (random() * 2 - 1) * (half - 0.02), turn: random() * Math.PI, size: 0.006 + random() * 0.004 }));
  const chip = new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1).rotateZ(Math.PI / 2).toNonIndexed(); // a pellet: a short cylinder lying down
  const chipPos = chip.getAttribute('position');
  const chipCount = chipPos.count;
  const geo = mergeGeometries([top, ...pellets.map(() => chip.clone())]);
  if (!geo) throw new Error('the feed layer did not merge');
  const pos = geo.getAttribute('position');
  const lump = (x: number, a: number): number => 0.006 * Math.sin(x * 23 + a * 5) * Math.cos(x * 9 - a * 7) - 0.012 * a * a; // a heap, highest in the middle
  let shown = -1;
  const mesh = new THREE.Mesh(geo, feedMaterial());
  mesh.name = 'trough feed';
  mesh.receiveShadow = true;
  mesh.userData.creature = true; // goes down as the pig eats, so never in the still merge (staticMerge.ts)
  const fill = (level: number): void => {
    const l = Math.max(0, Math.min(1, level));
    mesh.visible = l > 0.004;
    if (!mesh.visible || Math.abs(l - shown) < 0.004) return;
    shown = l;
    const y = bottomY + sheet + 0.004 + l * (feedTop - bottomY - sheet);
    const w = troughWidthAt(y) - 0.003;
    unitTop.forEach(([x, a], i) => pos.setXYZ(i, x, y + lump(x, a) * Math.min(1, w / 0.1), -a * w)); // across as -z, so it faces up
    pellets.forEach((p, k) => {
      const cx = p.along;
      const cz = p.across * w;
      const cy = y + lump(cx, -p.across) * Math.min(1, w / 0.1) + p.size * 0.4;
      const c = Math.cos(p.turn);
      const s = Math.sin(p.turn);
      for (let i = 0; i < chipCount; i++) {
        const vx = chipPos.getX(i) * p.size * 2.2; // a pellet is longer than it is wide
        const vy = chipPos.getY(i) * p.size * 1.1;
        const vz = chipPos.getZ(i) * p.size * 1.1;
        pos.setXYZ(topCount + k * chipCount + i, cx + vx * c - vz * s, cy + vy, cz + vx * s + vz * c);
      }
    });
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  };
  return { mesh, fill };
}

let troughSteel: THREE.MeshStandardMaterial | null = null;
/** The feed trough's steel: galvanised gone dull and knocked, a dull shine; its mud is the mesh's vertex colours (`troughMud`). Shared; never change or dispose of it. */
function troughMaterial(): THREE.MeshStandardMaterial {
  if (troughSteel) return troughSteel;
  const map = galvanisedTexture(createRandom(0x7e0c), 'dull'); // streaked, rust where it has been knocked; the mud is in its vertex colours
  map.wrapS = map.wrapT = THREE.RepeatWrapping; // round the fold the sheet's v runs past one tile
  troughSteel = new THREE.MeshStandardMaterial({ map, vertexColors: true, metalness: 0.45, roughness: 0.55 });
  return troughSteel;
}

/** The pig's feed trough on its own, its foot on y = 0, along x. */
function feedTrough(random: Random): TroughModel {
  const group = new THREE.Group();
  group.name = 'pigTrough';
  const parts = [
    sheetFace(troughProfile(0), true),
    sheetFace(troughProfile(FEED_TROUGH.sheet), false),
    ...endPlate(-1),
    ...endPlate(1),
    rim(),
    ...crossBars(),
  ].map((g) => (g.index ? g.toNonIndexed() : g));
  const steelGeo = mergeGeometries(parts.map((g) => {
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    mudColours(g);
    return g;
  }));
  if (!steelGeo) throw new Error('the trough did not merge');
  const steel = new THREE.Mesh(steelGeo, troughMaterial());
  steel.name = 'trough';
  steel.castShadow = true; // its two faces of sheet 4 mm apart shadowed each other in a fine grid (look round 1), so it takes no shadows itself
  group.add(steel);
  const feed = feedLayer(random);
  group.add(feed.mesh);
  feed.fill(0);
  return { group, fill: feed.fill };
}

/** A trough: the neighbour's water trough into her yard's piece, or the pig's feed trough (#1399). */
export function troughModel(o: TroughOptions): TroughModel {
  if (o.kind === 'water') {
    waterTrough(o.P, o.hx, o.m);
    return { group: o.P.group, fill: () => {} };
  }
  return feedTrough(o.random);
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
  const t = troughModel({ kind: 'feed', random: sampleRandom() });
  t.group.userData.fill = t.fill;
  t.fill(level);
  return t.group;
}

/** What the stock gear kit holds (#1399, world/kits/catalogue.ts). */
export const KIT: Kit = {
  name: 'Stock gear',
  about: 'What a farm\'s animals eat and drink from: troughs',
  helpers: {
    troughWidthAt: 'half the width inside the feed trough at a height, for where its pellets lie',
    troughMud: 'how muddy the feed trough is at a point, for its vertex colours',
    feedTroughSample: 'the feed trough built and filled, for the bench and the catalogue',
  },
  pieces: [
    {
      name: 'troughModel', about: 'A galvanised trough: the neighbour\'s water trough with its ball cock, or the pig\'s round-bottomed feed trough with a rolled rim, cross-bars and pellets that go down',
      takes: '{ kind: \'water\', P, hx, m: { galv, glass, rubber } } or { kind: \'feed\', random }', kinds: ['feed', 'water'],
      sample: (kind?: string): THREE.Object3D => {
        if (kind !== 'water') return feedTroughSample(1);
        const P = piece(0, 'waterTrough');
        const dm = dairyMaterials(sampleRandom(), sampleMaterial());
        return sideBySide([troughModel({ kind: 'water', P, hx: 0.9, m: dm }).group]);
      },
    },
  ],
};
