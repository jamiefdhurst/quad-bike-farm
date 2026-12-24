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
import { canvasTexture } from '../outbuildingProps.ts';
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
    // fold (v 0.5) and climbing toward the rims at each end (u 0 and 1), thinning to a ragged edge and the odd flick above it.
    const reach = (u: number): number => 0.16 + 0.24 * Math.pow(Math.max(0, 1 - Math.min(u, 1 - u) / 0.2), 1.5); // how far up the fold from its bottom
    for (let i = 0; i < 42000; i++) {
      const u = random();
      const v = random();
      const up = Math.abs(v - 0.5) / reach(u); // 0 at the bottom, 1 at the mud's edge
      const ragged = up + (random() - 0.5) * 0.35;
      if (ragged > 1.05) continue;
      const thick = Math.max(0, 1 - ragged);
      const tone = random() * 26;
      ctx.fillStyle = `rgba(${104 + tone},${88 + tone * 0.8},${68 + tone * 0.6},${0.14 + thick * 0.55})`; // dried, a pale earthy grey-brown
      ctx.fillRect(u * w, v * h, 1 + random() * 2.5, 1 + random() * 2);
    }
    for (let i = 0; i < 320; i++) { // flicks above the crust
      const u = random() < 0.5 ? random() * 0.22 : 1 - random() * 0.22;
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
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (side < 0 ? 0.14 : 0.86) + pos.getZ(i) * 0.85, 0.5 - pos.getY(i) * 1.3); // the texture's ends at the sheet's own scale, the ground at its muddiest row
  return geo;
}

/**
 * An end plate at x = `side` * half the length, as a real trough's: the sheet's end welded into a plate flush with the sheet's outside, its top under the rim, and two splayed feet from it to the ground.
 */
function endPlate(side: number): THREE.BufferGeometry[] {
  const { rimY } = FEED_TROUGH;
  const plate = troughProfile(0.001).map(([z, y]): [number, number] => [z, Math.min(y, rimY - 0.002)]); // flush with the sheet's outside, its top under the rim: a centimetre proud, its corners showed past the rim (rounds 3 to 5)
  const feet = [-1, 1].map((s) => endPiece([[s * 0.2, 0], [s * 0.12, 0], [s * 0.11, 0.13], [s * 0.175, 0.17]], side)); // up into the plate, which hides their tops
  return [endPiece(plate, side), ...feet];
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
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, 48, rimR, 5, true);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.3 + (0.4 * (pos.getX(i) + length / 2)) / length, 0.02 + uv.getY(i) * 0.08); // the clean steel along the texture's top edge, above the mud, its grain round the tube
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
  const pellets: Pellet[] = Array.from({ length: 90 }, () => ({ across: (random() * 2 - 1) * 0.85, along: (random() * 2 - 1) * (half - 0.02), turn: random() * Math.PI, size: 0.0045 + random() * 0.003 }));
  const chip = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true).rotateZ(Math.PI / 2).toNonIndexed(); // a pellet: a short cylinder lying down (its ends too small to see)
  const chipUv = chip.getAttribute('uv');
  for (let i = 0; i < chipUv.count; i++) chipUv.setXY(i, 0.3 + chipUv.getX(i) * 0.03, 0.6 + chipUv.getY(i) * 0.03); // a pellet's speck of the feed's colour, not a stripe across it
  const chipPos = chip.getAttribute('position');
  const chipCount = chipPos.count;
  const geo = mergeGeometries([top, ...pellets.map(() => chip.clone())]);
  if (!geo) throw new Error('the feed layer did not merge');
  const pos = geo.getAttribute('position');
  const uvs = geo.getAttribute('uv');
  const lump = (x: number, a: number): number => (1 - a * a) * (0.008 + 0.004 * Math.sin(x * 23 + a * 5) * Math.cos(x * 9 - a * 7)); // heaped a little in the middle, never below where it meets the sides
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
    unitTop.forEach(([x, a], i) => {
      pos.setXYZ(i, x, y + lump(x, a) * Math.min(1, w / 0.1), -a * w); // across as -z, so it faces up
      uvs.setXY(i, x / 0.1, (-a * w) / 0.1); // the feed's texture a tile every 10 cm, as in the bucket
    });
    pellets.forEach((p, k) => {
      const cx = p.along;
      const cz = p.across * Math.max(0, w - 0.014); // kept a pellet's length in from the sides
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
    uvs.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  };
  return { mesh, fill };
}

let troughSteel: THREE.MeshStandardMaterial | null = null;
/** The feed trough's steel (`troughTexture`), a dull shine. Shared; never change or dispose of it. */
function troughMaterial(): THREE.MeshStandardMaterial {
  if (troughSteel) return troughSteel;
  troughSteel = new THREE.MeshStandardMaterial({ map: troughTexture(createRandom(0x7e0c)), metalness: 0.2, roughness: 0.66 }); // more metal than that and the round rim, the bars and the plates took the sky's blue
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
