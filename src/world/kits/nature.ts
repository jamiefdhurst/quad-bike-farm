// The nature kit (#1688): rocks, stones and plants, which every place takes from here rather than building its own (the rule of two, looks.md).
// The rocks came from the Old Pit (#1004) and the plants from the river's wet edge (#999).
//
// The wet edge's and the grazed meadow's plants (#999), built once for every wet edge: a reed with flat streaked blades and a buff plume, a soft rush,
// a sedge, a meadow tussock, a spear thistle, a broad-leaved dock, a cowpat and a loose stone. They share one texture (`plantAtlas`): a reed blade
// greening to straw at its tip, a plume, a rush stem, a sedge blade, a thistle's spiny leaf, a dock's leaf and a white patch, which a part with only a
// colour of its own maps to, so its vertex colour shows. One material for the lot (`plantMaterial`), lit like the world. The Old Pit's relics (#1003)
// added a young birch (`birchModel`), with a bark column and a spray of birch leaves in the atlas, and use the reeds, rushes, sedge and tussocks too.
// The rocks come in four shapes (`STONE_SHAPES`, #899) with soil at the foot and moss on the north side in their material.
// The field landmarks' crowns (#955) are leaf sprays from the atlas's oak, ash and alder columns (`leafCrown`, `twigSprays`), each kind of
// tree's leaves in a material of its own (`treeLeafMaterial`) so autumn tints them as it tints the farm's oaks.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../outbuildingProps.ts';
import { lumpyNoise, paintPixels } from '../canvasPage.ts';
import { seeded, skipDraws, streamFor } from '../propStreams.ts';
import { stoneTexture, wornStoneTexture } from './stone.ts';
import { simplifyGeometry, sliceTriangles } from '../treeFar.ts';
import type { Random } from '../../core/saveData.ts';
import type { Point3 } from '../parts.ts';
import { materialBall, sampleMesh, sampleRandom, texturePanel, type Kit } from './catalogue.ts';
import { snowPlant } from '../snowCoat.ts';
import { keepsFullFarOff } from '../leafCutOut.ts';

const TAU = Math.PI * 2;

/** A column of the plants' atlas. */
export type AtlasColumn = 'blade' | 'plume' | 'rush' | 'sedge' | 'thistle' | 'dock' | 'bark' | 'white' | 'birch'
  | 'ashBark' | 'beechBark' | 'deadBark' | 'silverBark' | 'birchSpray' | 'ash' | 'beech' | 'hazel' | 'holly' | 'oak' | 'alder';
/** A column of the Moor's page of the atlas (#1430). */
export type MoorColumn = 'cotton' | 'dockLeaf' | 'nettleSprig' | 'dockSprig' | 'grassSprig' | 'thistleSprig' | 'parsleySprig';
/** A column of either page. */
export type PlantColumn = AtlasColumn | MoorColumn;

/** How wide the atlas is in pixels (256 tall). Widened from 512 to 1024 for the landmark trees' leaves (#955), every pixel before it where it was. */
export const ATLAS_WIDTH = 1024;
/** The share of the atlas the first 512 px are: the columns before #955 were laid out on a 512 px atlas, as fractions of it. */
const FIRST = 512 / ATLAS_WIDTH;
/** A column given in pixels, as [u0, u1]. */
const px = (x0: number, x1: number): readonly [number, number] => [x0 / ATLAS_WIDTH, x1 / ATLAS_WIDTH];
/** A column of the first 512 px, given as the fractions of that atlas it was laid out in. */
const first = (u0: number, u1: number): readonly [number, number] => [u0 * FIRST, u1 * FIRST];
/** How far in from its column's edges a strip's and a bark's uvs keep, the 3 px and 2 px they kept on the 512 px atlas. */
const STRIP_INSET = 0.006 * FIRST;
const BARK_INSET = 0.004 * FIRST;

/**
 * The atlas's columns, as [u0, u1] across it; v runs 0 at a blade's foot to 1 at its tip. `white` is a patch of plain white for coloured parts. The first
 * 256 px are the first atlas's, pixel for pixel; the next 256 the wood's trees (#848): three barks and a silver birch's, and the grown birch's, ash's,
 * beech's, hazel's and holly's leaves, each a spray from its twig's foot to its tip. Then the landmark trees' leaves (#955), the oak's and the
 * alder's, 128 px each so a leaf keeps its shape close up; 768 to 1024 is the crack willow's (`WILLOW_ATLAS`, #564). A column is added to the right of
 * the last; the atlas is full now, so for the next it is widened again the way #955 widened it (`ATLAS_WIDTH` doubled, `FIRST` halved), which leaves every pixel drawn where it was.
 */
export const ATLAS: Record<AtlasColumn, readonly [number, number]> = {
  blade: first(0, 0.0625), plume: first(0.0625, 0.125), rush: first(0.125, 0.1875), sedge: first(0.1875, 0.25), thistle: first(0.25, 0.3125),
  dock: first(0.3125, 0.375), bark: first(0.375, 0.4), white: first(0.4, 0.45), birch: first(0.45, 0.5),
  ashBark: first(0.5, 0.55), beechBark: first(0.55, 0.6), deadBark: first(0.6, 0.65), silverBark: first(0.65, 0.7), birchSpray: first(0.7, 0.75), ash: first(0.75, 0.8125),
  beech: first(0.8125, 0.875), hazel: first(0.875, 0.9375), holly: first(0.9375, 1),
  oak: px(512, 640), alder: px(640, 768),
};

/**
 * The crack willow's two columns (#564), in the 256 px the landmark trees' leaves left: a spray of its narrow leaves, and a tile of its bark that meets itself
 * on every side. 16 px are left empty beside the leaves, and the bark is painted 12 px past its tile, so neither runs into the other when drawn small.
 */
export const WILLOW_ATLAS = { leaves: px(768, 864), bark: px(892, 1012) } as const;

/** How wide the Moor's page is in pixels: 256 until the weeds' sprigs (#1422), each column the same share of it as before, so no uv moved. */
export const MOOR_PAGE_WIDTH = 1024;
/** How tall the Moor's page is in pixels: 256 until the weeds' sprigs (#1422), as a sprig is tall and fine. */
export const MOOR_PAGE_HEIGHT = 512;
/**
 * The Moor's page of the atlas (#1430): its own texture, as the first page's 768 to 1024 is held for the next tree's leaves. A white patch where the
 * first page's is (`WHITE_UV` falls in it, so a part `coloured` shows its vertex colour on either page) and a cotton grass head; the rest the weeds'
 * (#1422): each kind's whole sprig as seen from the side, which a weed's cards carry, and a dock's leaf as seen from above.
 */
export const MOOR_PAGE: Record<MoorColumn | 'white', readonly [number, number]> = {
  cotton: [0, 32 / 256], dockLeaf: [128 / 1024, 192 / 1024], white: [48 / 256, 64 / 256],
  nettleSprig: [256 / 1024, 408 / 1024], dockSprig: [408 / 1024, 560 / 1024], grassSprig: [560 / 1024, 712 / 1024], thistleSprig: [712 / 1024, 864 / 1024],
  parsleySprig: [864 / 1024, 1],
};
const isMoorColumn = (col: PlantColumn): col is MoorColumn => col === 'cotton' || col === 'dockLeaf' || col.endsWith('Sprig');
/** Where a column is across its page. */
export const columnSpan = (col: PlantColumn): readonly [number, number] => (isMoorColumn(col) ? MOOR_PAGE[col] : ATLAS[col]);

/**
 * The plants' texture (`draw` given a 2D context, so a test can draw it on a stand-in). 1024 by 256: six columns of 32 px, the white patch and the
 * young birch's bark and leaves in the first quarter, the wood's barks and leaves in the second (#848), the landmark trees' leaves after them (#955).
 * Each is drawn after the last, so a new column moves nothing already drawn.
 */
export function drawPlantAtlas(g: CanvasRenderingContext2D, w = ATLAS_WIDTH, h = 256): void {
  const col = (k: AtlasColumn): number => ATLAS[k][0] * w;
  const cw = (w * FIRST) / 16; // the first atlas's column, 32 px of a 1024 px atlas
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; })();
  g.clearRect(0, 0, w, h);
  // Canvas y runs down and the texture's v up, so a blade's tip (v 1) is at the top.
  const blade = (k: AtlasColumn, foot: string, mid: string, tip: string, rib: string): void => {
    const x0 = col(k);
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, foot);
    grad.addColorStop(0.6, mid);
    grad.addColorStop(0.86, mid);
    grad.addColorStop(1, tip);
    g.fillStyle = grad;
    g.fillRect(x0, 0, cw, h);
    for (let i = 0; i < 7; i++) { // the veins along it
      g.fillStyle = `rgba(255,255,230,${0.06 + rnd() * 0.06})`;
      g.fillRect(x0 + 2 + i * 4 + rnd(), 0, 1, h);
    }
    g.fillStyle = rib;
    g.fillRect(x0 + cw / 2 - 1, 0, 2, h); // the midrib
    for (let i = 0; i < 26; i++) { // flecks and the odd brown spot
      g.fillStyle = `rgba(${90 + rnd() * 40},${60 + rnd() * 30},${30},${0.2 + rnd() * 0.3})`;
      g.fillRect(x0 + rnd() * cw, rnd() * h, 1 + rnd() * 2, 2 + rnd() * 4);
    }
  };
  blade('blade', '#4f6a2c', '#6f8a3c', '#c2ab72', 'rgba(210,220,160,0.55)');
  blade('rush', '#2f4a22', '#3f5f2a', '#7c7a46', 'rgba(140,170,100,0.35)');
  blade('sedge', '#5f6e2a', '#90a04a', '#b8a35e', 'rgba(70,80,30,0.5)');
  // The reed's and the sedge's leaves over that, as they are close to (#1680): a reed's long streaks, pale and dark in turn, all its length, and a sedge's keel, a
  // dark line with the leaf lit on one side of it and shaded on the other. From a count of their own, so every column after them is painted as it was.
  for (let i = 0; i < 5; i++) {
    const at = col('blade') + cw * (0.14 + i * 0.18);
    g.fillStyle = i % 2 ? 'rgba(226,234,196,0.34)' : 'rgba(44,62,30,0.34)';
    for (let k = 0; k < 4; k++) g.fillRect(at + ((k * 5 + i * 3) % 4) * 0.5, (h * ((k * 7 + i * 3) % 11)) / 12 - h * 0.1, 1.6, h * (0.3 + ((k * 3 + i) % 4) * 0.09));
  }
  g.fillStyle = 'rgba(40,52,16,0.16)';
  g.fillRect(col('sedge'), 0, cw / 2, h);
  g.fillStyle = 'rgba(232,238,170,0.12)';
  g.fillRect(col('sedge') + cw / 2, 0, cw / 2, h);
  g.fillStyle = 'rgba(48,58,20,0.5)';
  g.fillRect(col('sedge') + cw / 2 - 1, 0, 2, h);
  // The reed's plume (#1680): a nodding panicle of purple-brown spikelets off fine branches, paler where the silk shows, see-through between them.
  {
    const x0 = col('plume');
    g.strokeStyle = '#6b5148';
    g.lineWidth = 1;
    for (let i = 0; i < 22; i++) { // the branches, each up and out from the stalk
      const v = 0.04 + i * 0.037;
      const reach = Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.12)) * cw * 0.4 * (i % 2 ? 1 : -1);
      g.beginPath(); g.moveTo(x0 + cw / 2, h * (1 - v)); g.lineTo(x0 + cw / 2 + reach, h * (1 - Math.min(0.98, v + 0.13))); g.stroke();
    }
    for (let i = 0; i < 420; i++) {
      const v = rnd();
      const spread = (0.2 + 0.8 * Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.06))) * cw * 0.48 * (0.45 + 0.55 * Math.abs(Math.sin(v * 27))); // in tufts off each branch, so its edge is ragged
      const x = x0 + cw / 2 + (rnd() - 0.5) * 2 * spread;
      const y = h * (1 - v);
      const l = 78 + rnd() * 52;
      g.fillStyle = rnd() < 0.3 ? `rgba(${l + 74},${l + 54},${l + 42},0.95)` : `rgba(${l + 24},${l - 8},${l - 2},0.95)`;
      g.fillRect(x, y, 1.8, 4 + rnd() * 5);
    }
    g.fillStyle = '#6a5444';
    g.fillRect(x0 + cw / 2 - 1, 0, 2, h);
  }
  // The thistle's leaf: dark green, white-veined, with a ragged edge of spines (the rest of the column see-through).
  {
    const x0 = col('thistle');
    g.fillStyle = '#3f5a2a';
    g.beginPath();
    g.moveTo(x0 + cw / 2, h);
    for (let i = 0; i <= 12; i++) {
      const v = i / 12;
      const half = Math.sin(Math.PI * Math.min(1, v * 1.05 + 0.03)) * cw * (i % 2 ? 0.48 : 0.28);
      g.lineTo(x0 + cw / 2 + half, h * (1 - v));
    }
    for (let i = 12; i >= 0; i--) {
      const v = i / 12;
      const half = Math.sin(Math.PI * Math.min(1, v * 1.05 + 0.03)) * cw * (i % 2 ? 0.48 : 0.28);
      g.lineTo(x0 + cw / 2 - half, h * (1 - v));
    }
    g.fill();
    g.fillStyle = 'rgba(225,230,200,0.6)';
    g.fillRect(x0 + cw / 2 - 1, 0, 2, h);
    for (let i = 1; i < 12; i++) { g.fillStyle = 'rgba(240,240,220,0.85)'; g.fillRect(x0 + (i % 2 ? cw - 3 : 1), h * (1 - i / 12), 2, 3); } // the spines' pale tips
  }
  // The dock's leaf: broad and oval, dark green with a reddish midrib and side veins.
  {
    const x0 = col('dock');
    const grad = g.createLinearGradient(x0, 0, x0 + cw, 0);
    grad.addColorStop(0, '#3d5a24');
    grad.addColorStop(0.5, '#4f7030');
    grad.addColorStop(1, '#3a5422');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(x0 + cw / 2, h / 2, cw * 0.48, h * 0.49, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(150,70,50,0.8)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(x0 + cw / 2, h); g.lineTo(x0 + cw / 2, 4); g.stroke();
    g.strokeStyle = 'rgba(170,190,120,0.35)';
    g.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      const y = h * (i / 10);
      g.beginPath(); g.moveTo(x0 + cw / 2, y); g.lineTo(x0 + 3, y - 14); g.moveTo(x0 + cw / 2, y); g.lineTo(x0 + cw - 3, y - 14); g.stroke();
    }
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(120,70,40,${0.15 + rnd() * 0.25})`; g.fillRect(x0 + 4 + rnd() * (cw - 8), 10 + rnd() * (h - 20), 2, 2); } // rust spots
  }
  g.fillStyle = '#ffffff';
  g.fillRect(ATLAS.white[0] * w, 0, (ATLAS.white[1] - ATLAS.white[0]) * w, h);
  // A young birch's bark (#1003): white, grey at the foot, with dark lenticels across it and the odd black scar.
  {
    const x0 = ATLAS.bark[0] * w;
    const bw = (ATLAS.bark[1] - ATLAS.bark[0]) * w;
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#7d766a');
    grad.addColorStop(0.25, '#d9d6cc');
    grad.addColorStop(1, '#a4714f'); // a young twig's red-brown at the top
    g.fillStyle = grad;
    g.fillRect(x0, 0, bw, h);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(40,36,32,${0.4 + rnd() * 0.4})`;
      g.fillRect(x0 + rnd() * bw * 0.6, rnd() * h, 2 + rnd() * bw * 0.5, 1);
    }
  }
  // A spray of birch leaves (#1003): small toothed diamond-shaped leaves alternating along a thin twig, see-through between them.
  {
    const x0 = ATLAS.birch[0] * w;
    const bw = (ATLAS.birch[1] - ATLAS.birch[0]) * w;
    g.fillStyle = '#6a4a34';
    g.fillRect(x0 + bw / 2 - 0.5, 0, 1, h);
    for (let i = 0; i < 9; i++) {
      const y = h * (1 - (i + 0.7) / 10);
      const side = i % 2 ? 1 : -1;
      const l = 0.8 + rnd() * 0.2;
      g.fillStyle = rnd() < 0.15 ? '#a89a3c' : `rgb(${70 + rnd() * 25},${104 + rnd() * 30},${38 + rnd() * 14})`;
      g.beginPath(); // a leaf a hand's width long on a spray, pointed, broadest near its stalk
      g.moveTo(x0 + bw / 2, y);
      g.lineTo(x0 + bw / 2 + side * bw * 0.3 * l, y - 22 * l);
      g.lineTo(x0 + bw / 2 + side * bw * 0.49 * l, y - 8 * l);
      g.lineTo(x0 + bw / 2 + side * bw * 0.2 * l, y + 6 * l);
      g.closePath();
      g.fill();
    }
  }
  drawWoodColumns(g, w, h, rnd);
}

/** A point on a sprig's card, in metres from the middle of its foot, y up. */
export type Pt = [number, number];
/** A point along a painted line and which way the line runs there (radians from +x, y up). */
export interface Along { p: Pt; a: number }

/** Fills `pts` (metres on the card) in `fill`. */
function fillPts(g: CanvasRenderingContext2D, pts: readonly Pt[], fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}

/** A line from (x, y) setting off at `ang`, `len` long, turning down by `droop` radians by its end, as `n` pieces: a stem's, a leaf's or a blade's axis. */
export function bentLine(x: number, y: number, ang: number, len: number, droop: number, n = 8): Along[] {
  const down = Math.cos(ang) >= 0 ? -1 : 1; // a line heading right turns clockwise to fall, one heading left the other way
  const out: Along[] = [{ p: [x, y], a: ang }];
  let px = x;
  let py = y;
  for (let i = 1; i <= n; i++) {
    const a = ang + down * droop * ((i - 0.5) / n);
    px += (Math.cos(a) * len) / n;
    py += (Math.sin(a) * len) / n;
    out.push({ p: [px, py], a: ang + down * droop * (i / n) });
  }
  return out;
}

/** Where `line` is `t` of the way along (0 to 1). */
export function sprigAt(line: readonly Along[], t: number): Along {
  const f = Math.max(0, Math.min(1, t)) * (line.length - 1);
  const i = Math.min(line.length - 2, Math.floor(f));
  const k = f - i;
  const a = line[i] ?? line[0];
  const b = line[i + 1] ?? a;
  return { p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k], a: a.a + (b.a - a.a) * k };
}

/** A band along `line`, `w0` wide at its start and `w1` at its end (0 to a point): a stem, a stalk or a grass blade. */
export function band(g: CanvasRenderingContext2D, line: readonly Along[], w0: number, w1: number, fill: string): void {
  const left: Pt[] = [];
  const right: Pt[] = [];
  line.forEach(({ p: [x, y], a }, i) => {
    const w = (w0 + ((w1 - w0) * i) / (line.length - 1)) / 2;
    left.push([x - Math.sin(a) * w, y + Math.cos(a) * w]);
    right.push([x + Math.sin(a) * w, y - Math.cos(a) * w]);
  });
  fillPts(g, [...left, ...right.reverse()], fill);
}

/** How a painted leaf is coloured and cut: its fill, its upper half's lighter tone, its midrib, how many teeth a side and how deep (a share of its width). */
export interface LeafPaint { fill: string; light: string; rib: string; teeth?: number; cut?: number }

/**
 * A leaf along `line`, `half(t)` wide either side at `t` of the way to its tip, its edge cut into `teeth` points leaning to its tip, its upper half
 * lighter as the light falls on it and its midrib drawn in. Returns its teeth's points, for a thistle's spines.
 */
export function leaf(g: CanvasRenderingContext2D, line: readonly Along[], half: (t: number) => number, { fill, light, rib, teeth = 0, cut = 0.25 }: LeafPaint): Pt[] {
  const steps = Math.max(16, teeth * 2);
  const edge = (side: number): Pt[] => {
    const pts: Pt[] = [];
    for (let i = 0; i <= steps; i++) {
      const tip = teeth > 0 && i % 2 === 1;
      const t = Math.min(1, i / steps + (tip ? 0.5 / steps : 0)); // a tooth's point a little nearer the tip than its notch
      const { p: [x, y], a } = sprigAt(line, t);
      const w = half(t) * (teeth > 0 && !tip ? 1 - cut : 1) * side;
      pts.push([x - Math.sin(a) * w, y + Math.cos(a) * w]);
    }
    return pts;
  };
  const upper = edge(1);
  const lower = edge(-1);
  fillPts(g, [...upper, ...lower.reverse()], fill);
  fillPts(g, [...upper, ...line.map((l) => l.p).reverse()], light);
  band(g, line.slice(0, -1), Math.max(0.002, half(0.3) * 0.12), 0.0008, rib);
  return teeth > 0 ? [...upper, ...lower].filter((_, i) => i % 2 === 1) : [];
}

/** A filled round blob of radius `r` at (x, y): a seed, a floret. Circular on the card whatever the column's squeeze, as it is drawn in metres. */
export function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, r, r, 0, 0, TAU);
  g.fill();
}

const pick = (rnd: () => number, list: readonly string[]): string => list[Math.floor(rnd() * list.length)] ?? list[0] ?? '#ffffff';

/** A heart-based, pointed leaf's half width at `t`: broad near its foot, drawn to a point. A nettle's. */
const heart = (len: number, k: number) => (t: number): number => len * k * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t), 0.62)), 0.85);

/** How a leaf's side veins are painted: how many pairs, the dark of the vein, the light on the pad of leaf beside it, and the vein's width in metres. */
interface Veins { pairs: number; sunk: string; pad: string; width: number }

/** A line through `pts`, each point given the way the line runs there. */
const through = (pts: readonly Pt[]): Along[] => pts.map((p, i) => {
  const from = pts[Math.max(0, i - 1)] ?? p;
  const to = pts[Math.min(pts.length - 1, i + 1)] ?? p;
  return { p, a: Math.atan2(to[1] - from[1], to[0] - from[0]) };
});

/**
 * Side veins over a `leaf` painted along `line` with the same `half` (#1567): pairs leaving the midrib and curving up towards the tip, each sunk between
 * two raised pads of leaf, so it is drawn as a dark line with the light catching the pad on its tip side.
 */
function sideVeins(g: CanvasRenderingContext2D, line: readonly Along[], half: (t: number) => number, { pairs, sunk, pad, width }: Veins): void {
  const beside = (t: number, off: number): Pt => { const { p: [x, y], a } = sprigAt(line, t); return [x - Math.sin(a) * off, y + Math.cos(a) * off]; };
  const step = 0.8 / pairs;
  for (let i = 0; i < pairs; i++) {
    for (const side of [-1, 1]) {
      const t = 0.05 + (i + 0.22 * Math.sin(i * 2.7 + side)) * step; // never ruled evenly, nor quite opposite
      const vein = (at: number): Along[] => through([beside(at, 0), beside(at + step * 0.45, side * half(at + step * 0.45) * 0.45), beside(at + step * 1.3, side * half(at + step * 1.3) * 0.84)]);
      band(g, vein(t + step * 0.42), width * 2.4, width, pad);
      band(g, vein(t), width, width * 0.6, sunk);
    }
  }
}

/** A stem along `line` with a light edge and a dark groove down it, `w0` wide at its foot and `w1` at its top, so it is round and not a flat stripe (#1567). */
function groovedStem(g: CanvasRenderingContext2D, line: readonly Along[], w0: number, w1: number, fill: string, lit: string, groove: string): void {
  const shifted = (k: number): Along[] => line.map(({ p: [x, y], a }, i) => {
    const w = (w0 + ((w1 - w0) * i) / (line.length - 1)) * k;
    return { p: [x - Math.sin(a) * w, y + Math.cos(a) * w], a };
  });
  band(g, line, w0, w1, fill);
  band(g, shifted(0.28), w0 * 0.36, w1 * 0.36, lit);
  band(g, shifted(-0.16), w0 * 0.2, w1 * 0.2, groove);
}

/**
 * A nettle sprig: five square stems from one foot, leaning a little apart, each with pairs of coarsely toothed, heart-based pointed leaves all the
 * way up, the pairs turned a right angle each node so one pair is held out to the sides, drooping at their tips, and the next hangs towards you,
 * the leaves smaller and closer higher up, a tuft of young leaves at the top and thin beaded catkins drooping from the upper nodes. Each leaf has its
 * side veins sunk between raised pads (#1567). After the Wildlife Trusts' and Woodland Trust's stinging nettle pages, and photographs of *Urtica dioica*
 * on Wikimedia Commons.
 */
function paintNettle(g: CanvasRenderingContext2D, rnd: () => number): void {
  const dark = { fill: ['#2a4422', '#2f4b26'], light: ['#3a592e', '#406033'], rib: '#5d7c4a', sunk: 'rgba(26,44,20,0.7)', pad: 'rgba(96,130,74,0.2)' };
  const lit = { fill: ['#294823', '#2e4f27', '#33552b', '#2b4b25'], light: ['#375a2e', '#3c6032', '#35572c'], rib: '#61804b', sunk: 'rgba(34,66,28,0.72)', pad: 'rgba(120,156,92,0.24)' };
  for (let s = 0; s < 5; s++) {
    const tone = s < 2 ? dark : lit; // the two behind darker
    const foot = (rnd() - 0.5) * 0.1;
    const h = 0.62 + rnd() * 0.2;
    const stem = bentLine(foot, 0, Math.PI / 2 - (foot * 2.2 + (rnd() - 0.5) * 0.25), h, (rnd() - 0.5) * 0.2, 8);
    if (s < 2) groovedStem(g, stem, 0.011, 0.006, '#3a4a28', '#4e6236', '#27341b');
    else groovedStem(g, stem, 0.012, 0.007, pick(rnd, ['#55703a', '#5c7040', '#66603c']), '#86a05c', '#3a4c28');
    const veined = (line: readonly Along[], l: number, k: number, teeth: number): void => {
      leaf(g, line, heart(l, k), { fill: pick(rnd, tone.fill), light: pick(rnd, tone.light), rib: tone.rib, teeth, cut: 0.26 });
      sideVeins(g, line, heart(l, k), { pairs: l > 0.07 ? 5 : 3, sunk: tone.sunk, pad: tone.pad, width: Math.max(0.0013, l * 0.018) });
      band(g, line.slice(0, -1), Math.max(0.0022, l * 0.03), 0.001, tone.rib); // the midrib again, over where the side veins leave it
    };
    const nodes = 7;
    const start = rnd() * 0.6; // each stem's lowest leaves at a height of their own, so the clump has no level foot
    for (let n = 0; n < nodes; n++) {
      const f = Math.pow((n + 0.7 + start) / (nodes + 0.8), 0.8);
      const { p: [x, y], a } = sprigAt(stem, f);
      const len = (0.135 - 0.07 * f) * (0.85 + rnd() * 0.3) * (n === 0 ? 0.72 : 1); // the lowest leaves are the oldest, small and going
      if (f > 0.4 && f < 0.92 && rnd() < 0.6) { // catkins from the axils behind the leaves, thin strings of tiny flowers curving over and down
        for (const side of [-1, 1]) {
          const string = bentLine(x, y, Math.PI / 2 - side * (1.4 + rnd() * 0.4), 0.05 + rnd() * 0.035, 1.3, 6);
          for (let t = 0.1; t <= 1; t += 0.11) { const { p } = sprigAt(string, t); dot(g, p[0], p[1], 0.002 + rnd() * 0.0012, pick(rnd, ['#66803f', '#738b4c', '#5b7238'])); }
        }
      }
      if (n % 2 === 0) { // a pair held out either side, up at the stem and drooping to their tips
        for (const side of [-1, 1]) {
          const up = 0.1 + f * 0.3 + rnd() * 0.5;
          veined(bentLine(x, y, a - side * (Math.PI / 2 - up), len * (0.9 + rnd() * 0.2), 0.8 + rnd() * 0.7 - f * 0.3, 8), len, 0.36, 9);
        }
      } else { // the next pair turned towards you and away: one hangs foreshortened in front of the stem
        veined(bentLine(x, y, -Math.PI / 2 + (rnd() - 0.5) * 1.3, len * 0.75, 0.2, 8), len * 0.75, 0.42, 8);
      }
    }
    const { p: [tx, ty], a: ta } = sprigAt(stem, 1);
    for (const off of [-1.35, 1.25, -0.4, 0.5]) { // the young leaves at the top, held up and out round the growing tip
      const l = (Math.abs(off) > 1 ? 0.042 : 0.03) + rnd() * 0.012;
      veined(bentLine(tx, ty - 0.006, ta + off + (rnd() - 0.5) * 0.3, l, 0.6, 6), l, 0.27, 6);
    }
  }
}

/**
 * A broad-leaved dock's leaf seen from above, its foot at the bottom: a big oblong blade with a heart-shaped foot on a short red stalk, a blunt tip and
 * a wavy edge, a pale or red midrib and side veins curving to the tip with the leaf raised between them, rust spots and a hole or two where it has been
 * eaten (#1567). A dock's rosette is these lying out from its root. After the RHS's and NatureSpot's pages and photographs of *Rumex obtusifolius* on Wikimedia Commons.
 */
function paintDockLeaf(g: CanvasRenderingContext2D, rnd: () => number): void {
  const len = DOCK_LEAF.h * 0.97;
  const line = bentLine(0, 0, Math.PI / 2, len, 0.05, 16);
  const from = 0.07; // the blade starts this far up its stalk, so the heart of the rosette is stalks and shade
  const blade = Array.from({ length: 17 }, (_, i) => sprigAt(line, from + ((1 - from) * i) / 16));
  const half = (t: number): number => DOCK_LEAF.w * 0.45 * Math.min(1, (t / 0.07) ** 0.5, (Math.max(0, 1.004 - t) / 0.16) ** 0.6) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.07 + t * 0.93) ** 0.76), 0.5) * (1 + 0.05 * Math.sin(t * 23) + 0.03 * Math.sin(t * 41 + 1));
  leaf(g, blade, half, { fill: '#41632f', light: '#52763a', rib: '#9a6a4a', teeth: 22, cut: 0.05 });
  sideVeins(g, blade, half, { pairs: 8, sunk: 'rgba(40,66,30,0.36)', pad: 'rgba(140,170,98,0.2)', width: 0.0021 });
  for (let i = 0; i < 34; i++) { // rust spots and paler patches, small and uneven
    const t = 0.12 + rnd() * 0.8;
    const { p: [x, y] } = sprigAt(blade, t);
    dot(g, x + (rnd() - 0.5) * 1.7 * half(t), y, 0.002 + rnd() * 0.0035, i % 3 ? 'rgba(112,58,38,0.5)' : 'rgba(150,170,96,0.35)');
  }
  band(g, blade.slice(0, -1), 0.0075, 0.002, '#8d9a62');
  band(g, blade.slice(0, 7), 0.0085, 0.003, '#8a5c40'); // red low down, going green up the leaf
  band(g, line.slice(0, 4), 0.017, 0.009, '#7c4a34'); // the stalk and foot of the midrib, red
  g.globalCompositeOperation = 'destination-out';
  for (const [t, off, r] of [[0.62, 0.55, 0.009], [0.67, 0.68, 0.006], [0.36, -0.6, 0.007]] as const) { const { p: [x, y] } = sprigAt(blade, t); dot(g, x + off * half(t), y, r, '#000000'); } // where it has been eaten
  g.globalCompositeOperation = 'source-over';
}

/**
 * A broad-leaved dock's seed spike in late summer: a stout red-brown stem with a narrow leaf or two low on it, then from about two fifths of its
 * height an open spire of short upright branches, each with whorls of rusty seeds spaced along it and gaps between. Its rosette is `DOCK_LEAF`'s
 * cards. After NatureSpot's and the RHS's broad-leaved dock pages and AHDB's on its biology.
 */
function paintDock(g: CanvasRenderingContext2D, rnd: () => number): void {
  const greens = ['#38522a', '#3f582c', '#455e30'];
  const lights = ['#53683a', '#5a6e40'];
  // Rusty brown, not orange: a spike goes from green-brown to dark chocolate, so each branch is dealt a run of these and the spire is mottled, not one even orange.
  const rusts = [['#6a4a30', '#5a3e28', '#4a3222', '#72543a'], ['#6e3e28', '#5c3222', '#48281c', '#7a4a32'], ['#5e5232', '#4e4228', '#63482e', '#3e3220']];
  const h = 0.93;
  const stem = bentLine(0.005, 0, Math.PI / 2 - 0.03, h, 0.06, 10);
  band(g, stem, 0.014, 0.005, '#66402a');
  for (const [f, side] of [[0.1, 1], [0.2, -1], [0.32, 1]] as const) { // narrow leaves low on the stem
    const { p: [x, y], a } = sprigAt(stem, f);
    const l = 0.2 - f * 0.25;
    const line = bentLine(x, y, a - side * 0.8, l, 0.5, 6);
    const half = (t: number): number => l * 0.17 * Math.sin(Math.PI * t ** 0.8) * (1 + 0.12 * Math.sin(t * 19));
    leaf(g, line, half, { fill: pick(rnd, greens), light: pick(rnd, lights), rib: '#8a4a32' });
    sideVeins(g, line, half, { pairs: 6, sunk: 'rgba(38,62,28,0.6)', pad: 'rgba(130,156,92,0.2)', width: 0.0018 });
  }
  const whorls = (line: readonly Along[], from: number, step: number, r: number, rust = rusts[Math.floor(rnd() * rusts.length)] ?? []): void => {
    for (let t = from; t <= 1; t += step) {
      const { p: [x, y] } = sprigAt(line, t);
      const near = r * (1.15 - 0.45 * t); // finer to the tip
      for (let k = 0; k < 8; k++) { // three-winged seeds, each dark with the light on its upper edge
        const [sx, sy, size] = [x + (rnd() - 0.5) * near * 3.4, y + (rnd() - 0.5) * step * 0.16, near * (0.5 + rnd() * 0.3)];
        dot(g, sx, sy, size, pick(rnd, rust));
        dot(g, sx - size * 0.2, sy + size * 0.35, size * 0.55, 'rgba(146,112,80,0.5)');
      }
    }
  };
  for (let f = 0.44; f < 0.96; f += 0.06) { // short branches held up close to the stem, so the spire is open and narrow
    const { p: [x, y], a } = sprigAt(stem, f);
    const up = (f - 0.44) / 0.52;
    for (const side of [-1, 1]) {
      if (rnd() > 0.8) continue;
      const br = bentLine(x, y, a + side * (0.3 + rnd() * 0.2), (0.08 - up * 0.045) * (0.8 + rnd() * 0.4), 0, 4);
      band(g, br, 0.003, 0.0018, '#5a3a24');
      whorls(br, 0.3, 0.33, 0.007);
    }
  }
  whorls(stem, 0.46, 0.035, 0.0075);
}

/**
 * A rough grass tuft, cock's-foot or the like: a fountain of narrow keeled blades from a tight crown, the middle ones nearly upright and the outer
 * ones arching out and over, each tapering to a point, a few gone to straw, and three stiff flowering stalks with lumpy one-sided heads standing
 * out of it. After the Woodland Trust's and Wildlife Trusts' cock's-foot pages.
 */
function paintGrass(g: CanvasRenderingContext2D, rnd: () => number): void {
  const back = ['#3c5228', '#42562c', '#465a32'];
  const front = ['#4c6630', '#566e3c', '#44602c', '#526a36', '#5e7444'];
  const straw = ['#9a8c60', '#8e8256', '#a49668'];
  for (let i = 0; i < 80; i++) {
    const behind = i < 32;
    const u = rnd() * 2 - 1;
    const out = Math.sign(u) * Math.pow(Math.abs(u), 0.8) * 1.15; // from upright, more of them near it
    const len = (0.42 - 0.13 * Math.abs(out)) * (0.7 + rnd() * 0.4);
    const blade = bentLine((rnd() - 0.5) * 0.05, 0, Math.PI / 2 - out, len, 0.15 + Math.abs(out) * 0.95 + rnd() * 0.3, 8);
    band(g, blade, 0.009 + rnd() * 0.004, 0, rnd() < 0.12 ? pick(rnd, straw) : pick(rnd, behind ? back : front));
  }
  for (let i = 0; i < 16; i++) { // last year's blades, dead and buff, flopped over at its foot
    const out = (rnd() - 0.5) * 2.6;
    band(g, bentLine((rnd() - 0.5) * 0.08, 0, Math.PI / 2 - out, 0.12 + rnd() * 0.12, 0.6 + rnd() * 0.6, 6), 0.008, 0, pick(rnd, straw));
  }
  for (let i = 0; i < 3; i++) { // the flowering stalks, standing out of the tuft
    const stalk = bentLine((rnd() - 0.5) * 0.03, 0, Math.PI / 2 + (i - 1) * 0.22 + (rnd() - 0.5) * 0.1, 0.42 + rnd() * 0.05, 0.12, 6);
    band(g, stalk, 0.0035, 0.002, '#8fa060');
    band(g, stalk.slice(-3), 0.005, 0.004, '#6f7f48'); // thicker and darker under the head, so it carries it
    for (const [t, r] of [[0.93, 0.013], [0.97, 0.015], [1, 0.013]] as const) { // dense one-sided clusters bunched together at its top, a clenched fist
      const { p: [x, y] } = sprigAt(stalk, t);
      for (let k = 0; k < 22; k++) dot(g, x + (rnd() - 0.2) * r * 1.6, y + (rnd() - 0.5) * r * 1.6, 0.0048, pick(rnd, ['#6f7f4a', '#7a8a5a', '#7d6f7e', '#87905e']));
    }
  }
}

/**
 * A spear thistle in flower: a few deeply lobed grey-green leaves lying out at its foot, a stout winged stem with long narrow lobed leaves held up
 * off it, smaller higher up, every lobe tipped with a pale yellow spine, and two side shoots, each head a spiny green egg of bracts crowned with a
 * brush of magenta florets. After NatureSpot's spear thistle page and AHDB's on its biology.
 */
function paintThistle(g: CanvasRenderingContext2D, rnd: () => number): void {
  const fills = ['#3d5530', '#4b6638', '#5f7d47'];
  const lights = ['#6e8c54', '#7f9c62', '#98b07a'];
  const spiny = (line: readonly Along[], len: number): void => {
    const half = (t: number): number => len * 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.7);
    const tips = leaf(g, line, half, { fill: pick(rnd, fills), light: pick(rnd, lights), rib: '#c8d0a0', teeth: 6, cut: 0.6 });
    for (const [x, y] of tips) {
      const { p: [cx, cy] } = sprigAt(line, 0.5);
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy) || 1;
      fillPts(g, [[x - dy / d * 0.002, y + dx / d * 0.002], [x + dx / d * 0.014, y + dy / d * 0.014], [x + dy / d * 0.002, y - dx / d * 0.002]], '#d4c46a');
    }
  };
  for (let i = 0; i < 4; i++) { // the rosette, lying out at its foot
    const side = i % 2 ? 1 : -1;
    const up = 0.12 + rnd() * 0.25;
    const len = 0.2 + rnd() * 0.06;
    spiny(bentLine(0, 0.01, side > 0 ? up : Math.PI - up, len, 0.25, 8), len);
  }
  const stem = bentLine(0, 0, Math.PI / 2 - 0.03, 0.8, 0.05, 10);
  band(g, stem, 0.016, 0.009, '#5a6b33');
  for (let t = 0.05; t < 0.95; t += 0.035) { // the spiny wings down the stem
    const { p: [x, y], a } = sprigAt(stem, t);
    const side = Math.round(t * 1000) % 2 ? 1 : -1;
    fillPts(g, [[x, y], [x + side * 0.012, y - 0.004], [x + Math.cos(a) * 0.02, y + Math.sin(a) * 0.02]], '#4b6638');
  }
  const heads: Along[] = [sprigAt(stem, 1)];
  for (const [f, side] of [[0.66, 1], [0.78, -1]] as const) {
    const shoot = bentLine(sprigAt(stem, f).p[0], sprigAt(stem, f).p[1], Math.PI / 2 - side * (0.45 + rnd() * 0.2), 0.16 + rnd() * 0.05, -0.1, 4);
    band(g, shoot, 0.008, 0.006, '#5a6b33');
    heads.push(sprigAt(shoot, 1));
  }
  for (let k = 0; k < 6; k++) { // the leaves up the stem, turn about, smaller higher up
    const f = 0.12 + k * 0.11;
    const { p: [x, y], a } = sprigAt(stem, f);
    const side = k % 2 ? 1 : -1;
    const len = 0.17 * (1 - f * 0.5);
    spiny(bentLine(x, y, a - side * (0.75 + rnd() * 0.3), len, 0.35, 8), len);
  }
  heads.forEach(({ p: [x, y], a }, n) => {
    const stage = n === 2 ? 'bud' : n === 1 && rnd() < 0.5 ? 'over' : 'open'; // a bud, open heads and the odd one gone over to grey down
    const size = stage === 'bud' ? 0.65 : 0.85 + rnd() * 0.25;
    const cx = x + Math.cos(a) * 0.02 * size;
    const cy = y + Math.sin(a) * 0.022 * size;
    const egg: Pt[] = [];
    for (let i = 0; i < 26; i++) {
      const t = (i / 26) * TAU;
      const r = i % 2 ? 1.3 : 1; // the bracts' spines standing out of its outline
      egg.push([cx + Math.cos(t) * 0.022 * r * size, cy + Math.sin(t) * 0.027 * r * size]);
    }
    fillPts(g, egg, '#5f7036');
    for (let i = 0; i < 9; i++) dot(g, cx + (rnd() - 0.5) * 0.03, cy + (rnd() - 0.5) * 0.035, 0.003, '#a8ac6a'); // the bracts' pale tips
    if (stage === 'bud') return;
    const brush = stage === 'over' ? ['#d8d2c8', '#c8c0b4', '#e4e0d8'] : ['#9a4a92', '#a4559c', '#8e4288']; // one mauve, lighter and darker
    for (let i = 0; i < 16; i++) { // the brush of florets, splaying out of its top
      const ang = Math.PI / 2 + (i / 15 - 0.5) * 1.6;
      band(g, bentLine(cx, cy + 0.02, ang, 0.035 + rnd() * 0.012, 0, 2), 0.005, 0.002, pick(rnd, brush));
    }
  });
}

/**
 * Cow parsley in flower: a skirt of fern-like leaves arching up and out at its foot, each cut into pairs of toothed leaflets with light between them, three
 * grooved green stems that branch from a small leaf at each joint, and on each branch a head of rays, every ray ending in a small dome of white flowers of
 * its own with sky between it and the next (#1567). A stem is about two pixels of the page wide and a branch over one, which with the wash under them (`SPRIG_WASH`) still show at 10 m. After the Woodland
 * Trust's, Kent Wildlife Trust's and Plantlife's cow parsley pages, and photographs of *Anthriscus sylvestris* on Wikimedia Commons.
 */
function paintParsley(g: CanvasRenderingContext2D, rnd: () => number): void {
  const greens = ['#35572a', '#3f642e', '#4a6f34', '#5d7436'];
  const lights = ['#4d7438', '#5a8040', '#668a48', '#82904a'];
  const leaflet = (line: readonly Along[], l: number): void => {
    const half = (q: number): number => l * 0.27 * Math.sin(Math.PI * Math.min(1, q + 0.04) ** 0.75);
    leaf(g, line, half, { fill: pick(rnd, greens), light: pick(rnd, lights), rib: '#2c4a24', teeth: 4, cut: 0.5 });
  };
  const fern = (line: readonly Along[], len: number): void => { // a broad triangle, twice cut, its leaflets in pairs with gaps between
    const pairs = len > 0.2 ? 6 : 4;
    for (let i = 0; i < pairs; i++) {
      const t = 0.27 + (0.66 * i) / pairs;
      const { p: [x, y], a } = sprigAt(line, t);
      const full = len * 0.5 * (1 - t) ** 0.8;
      for (const side of [-1, 1]) {
        const ang = a + side * (0.95 + rnd() * 0.15);
        const dip = -Math.sin(ang) + 0.3; // one hanging towards the ground is cut short of it, or the card's bottom edge cuts it off level (#1567)
        const l = dip > 0.3 ? Math.min(full, Math.max(0.012, ((y - 0.022) * 0.72) / dip)) : full;
        const pinna = bentLine(x, y, ang, l, 0.25, 6);
        if (l > 0.05) for (const k of [0.3, 0.58]) { // the bigger ones cut again
          const { p: [px, py], a: pa } = sprigAt(pinna, k);
          for (const s2 of [-1, 1]) leaflet(bentLine(px, py, pa + s2 * 0.85, l * 0.42 * (1.2 - k), 0.1, 5), l * 0.42 * (1.2 - k));
        }
        leaflet(l > 0.05 ? pinna.slice(3) : pinna, l * (l > 0.05 ? 0.42 : 1));
        band(g, pinna, 0.0026, 0.0012, '#527a3a');
      }
    }
    leaflet(bentLine(sprigAt(line, 0.88).p[0], sprigAt(line, 0.88).p[1], sprigAt(line, 0.88).a, len * 0.16, 0, 4), len * 0.16);
    band(g, line, 0.0055, 0.0025, '#5d8640');
  };
  const umbel = (cx: number, cy: number, r: number, tilt: number): void => {
    const heads: Pt[] = [];
    for (const [row, n] of [[1, 5], [0, 6]] as const) { // the far side of the plate, then the near, set between
      for (let j = 0; j < n; j++) {
        const u = (j / (n - 1)) * 2 - 1;
        const ex = u * r * (row ? 0.8 : 1);
        const ey = r * (0.42 + 0.3 * Math.sqrt(1 - u * u * 0.9)) + row * r * 0.3 + (rnd() - 0.5) * 0.005 + ex * tilt;
        heads.push([cx + ex, cy + ey]);
      }
    }
    for (const [ex, ey] of heads) band(g, through([[cx, cy], [cx + (ex - cx) * 0.6, cy + (ey - cy) * 0.52], [ex, ey]]), 0.0022, 0.0032, '#587c40');
    for (const [ex, ey] of heads) {
      const w = 0.0088 + rnd() * 0.002;
      for (let k = 0; k < 4; k++) dot(g, ex + (k / 3 - 0.5) * 1.5 * w, ey - 0.0035, 0.0038, '#aab88c'); // the green-grey underside of the little head
      for (let k = 0; k < 9; k++) dot(g, ex + (rnd() - 0.5) * 2.1 * w, ey + rnd() * 0.009, 0.002 + rnd() * 0.0012, pick(rnd, ['#fbfaf2', '#f0f0e2', '#dcdec8', '#c0c8a4']));
    }
  };
  const small: Array<[Along, number]> = [];
  for (let s = 0; s < 3; s++) {
    const foot = (s - 1) * 0.02;
    const h = 0.79 + rnd() * 0.1;
    const stem = bentLine(foot, 0, Math.PI / 2 - (s - 1) * 0.17 + (rnd() - 0.5) * 0.06, h, (rnd() - 0.5) * 0.14, 10);
    const arms: Array<[Along, number]> = [[sprigAt(stem, 1), 0.074 + rnd() * 0.01]];
    const first = s % 2 ? 1 : -1;
    for (const [f, side, l] of [[0.62, first, 0.25], [0.78, -first, 0.15]] as const) {
      const at = sprigAt(stem, f);
      const branch = bentLine(at.p[0], at.p[1], at.a - side * (0.5 + rnd() * 0.2), l * (0.9 + rnd() * 0.2), -0.3, 5);
      groovedStem(g, branch, 0.008, 0.0062, '#4f7836', '#719a4e', '#3c5e2a');
      arms.push([sprigAt(branch, 1), 0.056 + rnd() * 0.012]);
      small.push([{ p: at.p, a: at.a - side * 1.1 }, 0.1]);
    }
    groovedStem(g, stem, 0.0128, 0.0095, '#4c7534', '#719a4e', '#385a28');
    band(g, stem.slice(0, 5), 0.009, 0.002, 'rgba(112,62,78,0.55)'); // flushed purple low down
    small.push([{ p: sprigAt(stem, 0.46).p, a: sprigAt(stem, 0.46).a + first * 0.7 }, 0.18]);
    for (const [{ p: [x, y], a }, r] of arms) umbel(x, y, r, (Math.PI / 2 - a) * -0.35);
  }
  for (const [{ p: [x, y], a }, len] of small) fern(bentLine(x, y, a, len, 0.5, 8), len); // a small leaf at each joint
  // The skirt, over the stems' feet: a few whole fronds of uneven length with ground to be seen between them, none reaching the ground at its sides or as high
  // as the short cards that lie out round the foot are cut (`SPRIG`'s `lowV`), so no card ends its leaves on a straight line.
  for (const [side, up, len] of [[1, 0.62, 0.27], [-1, 0.78, 0.31], [1, 1.12, 0.29], [-1, 1.3, 0.25], [-1, 0.6, 0.2], [1, 0.5, 0.17]] as const) {
    const at = up + (rnd() - 0.5) * 0.1;
    fern(bentLine(0, 0.03, side > 0 ? at : Math.PI - at, len, 0.4, 8), len);
  }
}

/** What each sprig's clear ground is washed with, too faint to be drawn (`alphaTest`), from its foot to its top: what the smaller mipmaps mix a leaf's edge with (#1567). */
const SPRIG_WASH: Partial<Record<WeedKind | 'dockLeaf', readonly [string, string]>> = {
  nettle: ['#33552b', '#3b5f32'], parsley: ['#48702f', '#8ba06a'], dock: ['#5e4430', '#5e4430'], dockLeaf: ['#4a6c35', '#4a6c35'],
};
/** How strong that wash is: under the material's `alphaTest` with room to spare, and strong enough to carry its colour and to hold a thin stem at 10 m. */
const WASH = 0.16;
/** How dark each sprig's foot is and how far up it goes (a share of its height). Cow parsley's leaves are all at its foot, so its shade is lighter and lower (#1567). */
const FOOT_SHADE: Partial<Record<WeedKind | 'dockLeaf', readonly [number, number]>> = { nettle: [0.5, 0.14], parsley: [0.45, 0.08], dockLeaf: [0.55, 0.16] };

/**
 * The weeds' sprigs on the Moor's page (#1422), each in its own column drawn in metres on its card (`SPRIG`), with its own seeded numbers so the
 * page is the same every load: each kind's whole sprig as it is seen from the side, several leaves on a stem, painted after photographs of it.
 */
function drawWeedSprigs(g: CanvasRenderingContext2D, w: number, h: number): void {
  const paint: Record<WeedKind | 'dockLeaf', (g: CanvasRenderingContext2D, rnd: () => number) => void> = { // a painter may take no numbers
    nettle: paintNettle, dock: paintDock, grass: paintGrass, thistle: paintThistle, parsley: paintParsley, dockLeaf: paintDockLeaf,
  };
  const g0 = SPRIG_GUTTER * (w / MOOR_PAGE_WIDTH);
  for (const kind of [...WEED_KINDS, 'dockLeaf'] as const) {
    const s = kind === 'dockLeaf' ? DOCK_LEAF : SPRIG[kind];
    const [u0, u1] = MOOR_PAGE[s.col];
    const x0 = u0 * w;
    const cw = (u1 - u0) * w;
    let seed = 1422 + kind.length * 97;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath();
    g.rect(x0 + g0, g0, cw - 2 * g0, h - g0); // a clear gutter round each, so no card's edge takes in its neighbour's paint as a line
    g.clip();
    g.setTransform((cw - 2 * g0) / s.w, 0, 0, -(h - g0) / s.h, x0 + cw / 2, h); // metres on the card, from the middle of its foot, y up
    paint[kind](g, rnd);
    const wash = SPRIG_WASH[kind];
    if (wash) { // under the paint, so its own pixels are as they were painted
      const ground = g.createLinearGradient(0, s.h * 0.6, 0, s.h * 0.85);
      ground.addColorStop(0, wash[0]);
      ground.addColorStop(1, wash[1]);
      g.globalCompositeOperation = 'destination-over';
      g.globalAlpha = WASH;
      g.fillStyle = ground;
      g.fillRect(-s.w, 0, 2 * s.w, s.h);
      g.globalAlpha = 1;
    }
    // A darker foot on every sprig, painted only over what is there: where it meets the ground it is in its own shade and the dirt splashed up
    // on it, so it sits in the ground rather than stood on it.
    const [deep, high] = FOOT_SHADE[kind] ?? [0.6, 0.22];
    const shade = g.createLinearGradient(0, 0, 0, s.h * high);
    shade.addColorStop(0, `rgba(30,26,16,${deep})`);
    shade.addColorStop(1, 'rgba(30,26,16,0)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = shade;
    g.fillRect(-s.w / 2, 0, s.w, s.h * high);
    g.restore();
  }
}

/** How many times as long as it is wide a leaf spray of the wood's trees is (#848): its column is painted for that shape. */
export const SPRAY_SHAPE = 2;

/** The wood's columns (#848): bark you can see the grain of from the saddle, and leaves on a twig you'd know the tree by. */
function drawWoodColumns(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number): void {
  const span = (k: AtlasColumn): [number, number] => [ATLAS[k][0] * w, (ATLAS[k][1] - ATLAS[k][0]) * w];
  // Bark: a ground colour darkening to the foot, then what makes each one.
  const ground = (k: AtlasColumn, foot: string, top: string): [number, number] => {
    const [x0, bw] = span(k);
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, foot);
    grad.addColorStop(0.3, top);
    grad.addColorStop(1, top);
    g.fillStyle = grad;
    g.fillRect(x0, 0, bw, h);
    return [x0, bw];
  };
  { // Ash: pale grey, its ridges interlacing in a net of shallow fissures, lichen in patches.
    const [x0, bw] = ground('ashBark', '#6e6c62', '#8f8d83');
    for (let i = 0; i < 9; i++) {
      let x = x0 + rnd() * bw;
      g.strokeStyle = `rgba(52,50,44,${0.45 + rnd() * 0.3})`;
      g.lineWidth = 1 + rnd() * 1.4;
      g.beginPath();
      g.moveTo(x, h);
      for (let y = h; y > 0; y -= 10 + rnd() * 14) {
        x = Math.max(x0 + 1, Math.min(x0 + bw - 1, x + (rnd() - 0.5) * 9));
        g.lineTo(x, y);
      }
      g.lineTo(Math.max(x0 + 1, Math.min(x0 + bw - 1, x + ((i * 4) % 9) - 4)), -2); // on off the top, where the next length of bark is laid back down from: stopped short, they left a pale ring round the trunk
      g.stroke();
    }
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${150 + rnd() * 30},${160 + rnd() * 30},${120 + rnd() * 20},${0.25 + rnd() * 0.3})`; g.fillRect(x0 + rnd() * bw, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
  }
  { // Beech: smooth silver-grey, mottled, with faint rings round it, the odd dark eye where a branch was, and green algae at the foot.
    const [x0, bw] = ground('beechBark', '#5f6a52', '#a3a29a');
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '200,200,192' : '110,110,104'},${0.12 + rnd() * 0.18})`; g.beginPath(); g.ellipse(x0 + rnd() * bw, rnd() * h, 2 + rnd() * 6, 3 + rnd() * 9, 0, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(70,70,66,0.07)'; g.fillRect(x0, rnd() * h, bw, 1); } // faint: stronger, they read as seams
    for (let i = 0; i < 1; i++) { // one, faint: on a trunk the column repeats up, and more stack into a zip
      const x = x0 + 6 + rnd() * (bw - 12);
      const y = 30 + rnd() * (h * 0.5 - 30); // the upper half of the column, so it never sits at a trunk's foot
      g.strokeStyle = 'rgba(48,46,42,0.35)';
      g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(x, y, 4, 2.2, 0, 0, Math.PI * 2); g.stroke(); // no brow: drawn on every face of the trunk, a brow read as a letter
    }
  }
  { // Dead wood: bleached silver-grey where the bark has gone, split along the grain, the last brown bark in patches, beetle holes.
    const [x0, bw] = ground('deadBark', '#7d7466', '#b4ad9e');
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(60,54,46,${0.4 + rnd() * 0.4})`;
      const [x, y, long] = [x0 + rnd() * bw, rnd() * h, 20 + rnd() * 80];
      g.fillRect(x, i % 3 ? y : 0, 1, long); // a third of them from the very top, or the trunk has a bare ring where the column turns back down
    }
    for (let i = 0; i < 3; i++) { // the last of the bark: ragged plates, low down, split along the grain, not spots
      const cx = x0 + rnd() * bw;
      const cy = h * (0.55 + rnd() * 0.4);
      const pw = 6 + rnd() * 8;
      const ph = 30 + rnd() * 40;
      g.fillStyle = `rgba(${78 + rnd() * 16},${64 + rnd() * 12},${50},0.85)`;
      g.beginPath();
      for (let j = 0; j < 12; j++) {
        const a = (j / 12) * TAU;
        const r = 0.7 + rnd() * 0.3;
        g.lineTo(cx + Math.cos(a) * pw * r, cy + Math.sin(a) * ph * r);
      }
      g.closePath();
      g.fill();
      for (let j = 0; j < 4; j++) { g.fillStyle = 'rgba(40,34,28,0.7)'; g.fillRect(cx + (rnd() - 0.5) * pw, cy - ph * 0.8, 1, ph * 1.4); }
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(30,26,22,0.8)'; g.fillRect(x0 + rnd() * bw, rnd() * h, 1.2, 1.2); }
  }
  { // Silver birch: white, black lenticels across it and black diamonds below the boughs, the foot black and cracked into ridges.
    const [x0, bw] = span('silverBark');
    const grad = g.createLinearGradient(0, h, 0, 0);
    // The black only at the very foot, then breaking up into fissures in the white: a fade up the trunk read as a pole dipped in ink.
    grad.addColorStop(0, '#2c2924');
    grad.addColorStop(0.04, '#3a352e');
    grad.addColorStop(0.07, '#d0cdc3');
    grad.addColorStop(1, '#ebe8df');
    g.fillStyle = grad;
    g.fillRect(x0, 0, bw, h);
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(210,205,190,${0.3 + rnd() * 0.3})`; g.fillRect(x0 + rnd() * bw, h * (0.94 + rnd() * 0.06), 1.5, 4 + rnd() * 8); } // the foot's grey ridges
    for (let i = 0; i < 14; i++) { // black fissures rising out of it into the white, ragged, thinning upwards
      const x = x0 + rnd() * bw;
      const top = h * (0.84 + rnd() * 0.1);
      g.fillStyle = `rgba(36,33,29,${0.75 + rnd() * 0.2})`;
      g.beginPath(); g.moveTo(x - 2 - rnd() * 3, h * 0.95); g.lineTo(x + (rnd() - 0.5) * 3, top); g.lineTo(x + 2 + rnd() * 3, h * 0.95); g.closePath(); g.fill();
    }
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(28,26,24,${0.55 + rnd() * 0.4})`;
      g.fillRect(x0 + rnd() * bw * 0.7, h * (0.05 + rnd() * 0.75), 3 + rnd() * bw * 0.4, 1 + rnd() * 1.2);
    }
    for (let i = 0; i < 6; i++) {
      const x = x0 + 4 + rnd() * (bw - 8);
      const y = h * (0.1 + rnd() * 0.62);
      g.fillStyle = 'rgba(24,22,20,0.9)';
      g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 5, y); g.lineTo(x, y + 7); g.lineTo(x - 5, y); g.closePath(); g.fill();
    }
  }
  // Leaves: a spray, a twig up the middle from its foot (v 0) to its tip with side shoots off it, crowded with leaves so a crown of them reads as
  // leaf, not as twigs; the gaps see-through. A spray is twice as long as it is wide (`SPRAY_SHAPE`) and its column eight times, so each is painted
  // on a column `SPRAY_SHAPE` times as wide as it is and squeezed into it: on the spray the leaves come out their own shape. Clipped to its column.
  const s = h / 256; // sizes are for a 256 px tall atlas
  const vw = h / SPRAY_SHAPE; // the column's width as painted, before it is squeezed
  const leafy = (k: AtlasColumn, stem: string, shoots: number, leavesPerShoot: number, leaf: (x: number, y: number, angle: number) => void): void => {
    const [x0, bw] = span(k);
    const mid = vw / 2;
    g.save();
    g.beginPath();
    g.rect(x0, 0, bw, h);
    g.clip();
    g.translate(x0, 0);
    g.scale(bw / vw, 1);
    g.strokeStyle = stem;
    g.lineWidth = 2.2 * s;
    g.beginPath(); g.moveTo(mid, h); g.lineTo(mid + 3 * s, h * 0.5); g.lineTo(mid, 3 * s); g.stroke();
    for (let i = 0; i < shoots; i++) {
      const side = i % 2 ? 1 : -1;
      const y0 = h * (0.95 - (i / shoots) * 0.85);
      const reach = vw * (0.3 + rnd() * 0.14) * (1 - (i / shoots) * 0.35); // longer low down, so the spray is a leaf-shaped fan
      const rise = h * (0.05 + rnd() * 0.04);
      g.lineWidth = 1.3 * s;
      g.beginPath(); g.moveTo(mid, y0); g.lineTo(mid + side * reach, y0 - rise); g.stroke();
      for (let j = 0; j < leavesPerShoot; j++) {
        const t = (j + 0.5) / leavesPerShoot;
        const lr = j % 2 ? 1 : -1;
        leaf(mid + side * reach * t, y0 - rise * t, side * (0.6 + rnd() * 0.4) + lr * (0.45 + rnd() * 0.3));
      }
    }
    for (let j = 0; j < 3; j++) leaf(mid + (rnd() - 0.5) * 6 * s, h * (0.06 + j * 0.05), (rnd() - 0.5) * 0.8); // and the leaves at its tip
    g.restore();
  };
  const leafAt = (x: number, y: number, len: number, wide: number, angle: number, fill: string, vein: string, teeth = 0): void => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, 0);
    const n = 10;
    for (let i = 0; i <= n; i++) { // up one side and back down the other, with teeth on the edge if it has them
      const t = i / n;
      const half = Math.sin(Math.PI * Math.pow(t, 0.8)) * wide * (teeth && i % 2 ? 1.12 : 1);
      g.lineTo(half, -len * t);
    }
    for (let i = n; i >= 0; i--) {
      const t = i / n;
      const half = Math.sin(Math.PI * Math.pow(t, 0.8)) * wide * (teeth && i % 2 ? 1.12 : 1);
      g.lineTo(-half, -len * t);
    }
    g.fill();
    g.strokeStyle = vein;
    g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.95); g.stroke();
    g.restore();
  };
  const tone = (r: number, gr: number, b: number, spread = 0.3): string => {
    const t = 1 - spread / 2 + rnd() * spread;
    return `rgb(${Math.round(r * t)},${Math.round(gr * t)},${Math.round(b * t)})`;
  };
  // The grown birch: a hanging twig with fine twiglets off it, crowded with small toothed triangular leaves, fresh light green, the spray thin enough
  // that light comes through it.
  // Not `leafy`'s paired shoots, which read as an ash's: thin wandering twiglets, and single leaves on short stalks off them at any angle.
  {
    const [x0, bw] = span('birchSpray');
    g.save();
    g.beginPath();
    g.rect(x0, 0, bw, h);
    g.clip();
    g.translate(x0, 0);
    g.scale(bw / vw, 1);
    for (let t = 0; t < 7; t++) {
      let x = vw / 2 + (rnd() - 0.5) * vw * 0.3;
      let y = h - rnd() * h * 0.25;
      const drift = (rnd() - 0.5) * 1.2;
      g.strokeStyle = '#4e3e32';
      g.lineWidth = 0.9 * s;
      for (let i = 0; i < 14 && y > 6 * s; i++) {
        const nx = Math.max(6 * s, Math.min(vw - 6 * s, x + (drift + (rnd() - 0.5)) * 7 * s));
        const ny = y - (12 + rnd() * 8) * s;
        g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        [x, y] = [nx, ny];
        // A fresh yellowish green, paler than the oaks': a crowd of small leaves the light comes through, not dark tufts.
        if (rnd() < 0.85) leafAt(x, y, (10 + rnd() * 4) * s, 5.5 * s, (rnd() - 0.5) * 3.4, tone(138, 172, 74, 0.4), 'rgba(214,232,160,0.45)', 1);
      }
    }
    g.restore();
  }
  // Sizes below are as painted, on a 1.6 m spray (an ash's; the others are shorter, so their leaves come out smaller): 256 px is the spray's length.
  // Ash: compound leaves, each shoot a stalk of narrow pointed leaflets in pairs, mid to yellowish green and see-through between them (an ash's
  // crown is light), and a bunch of keys near the tip.
  leafy('ash', '#76804a', 10, 8, (x, y, a) => leafAt(x, y, (15 + rnd() * 5) * s, 3.6 * s, a, tone(104, 140, 62), 'rgba(210,225,160,0.45)', 1));
  {
    g.save();
    g.translate(span('ash')[0], 0);
    g.scale(span('ash')[1] / vw, 1);
    for (let j = 0; j < 5; j++) leafAt(vw * 0.55 + j * 2 * s, h * 0.2, 14 * s, 3 * s, 2.6 + j * 0.15, '#a79a62', 'rgba(120,100,50,0.6)'); // the keys, hanging
    g.restore();
  }
  // Beech: a zigzag of oval pointed leaves, crowded and overlapping, fresh glossy green with straight veins and a wavy edge, a light gloss on each.
  leafy('beech', '#5a4434', 13, 8, (x, y, a) => {
    leafAt(x, y, (23 + rnd() * 5) * s, 10 * s, a, tone(66, 108, 38), 'rgba(160,190,110,0.5)');
    g.fillStyle = 'rgba(235,245,210,0.16)';
    g.save(); g.translate(x, y); g.rotate(a); g.fillRect(1.5 * s, -15 * s, 2.4 * s, 8 * s); g.restore();
  });
  // Hazel: broad round leaves ending in a point, double-toothed, soft mid green and downy (paler), a nut in its frilled husk.
  leafy('hazel', '#6a5440', 8, 4, (x, y, a) => leafAt(x, y, (30 + rnd() * 6) * s, 13 * s, a, tone(98, 134, 54), 'rgba(185,205,135,0.5)', 1));
  {
    g.save();
    g.translate(span('hazel')[0], 0);
    g.scale(span('hazel')[1] / vw, 1);
    g.fillStyle = '#9a9050';
    g.beginPath(); g.ellipse(vw * 0.58, h * 0.5, 5 * s, 6 * s, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // Holly: stiff leaves crowded on the stem, their wavy edges spined, dark glossy green with a bright gloss down each, and red berries in clusters.
  leafy('holly', '#41602e', 10, 5, (x, y, a) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = tone(44, 84, 38, 0.35);
    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 1; i <= 5; i++) g.lineTo((i % 2 ? 11 : 6.5) * s, -i * 6 * s); // the spined edge, in and out
    g.lineTo(0, -34 * s);
    for (let i = 5; i >= 1; i--) g.lineTo(-(i % 2 ? 11 : 6.5) * s, -i * 6 * s);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(225,240,220,0.3)';
    g.fillRect(-1.5 * s, -28 * s, 3.2 * s, 19 * s);
    g.restore();
  });
  {
    g.save();
    g.translate(span('holly')[0], 0);
    g.scale(span('holly')[1] / vw, 1);
    for (let i = 0; i < 7; i++) { // a cluster or two tight on the stem, not over the whole spray
      g.fillStyle = i % 3 ? '#a81c14' : '#d03626';
      g.beginPath(); g.arc(vw * (0.45 + rnd() * 0.1), h * (0.55 + (i < 4 ? 0 : 0.18) + rnd() * 0.04), 3.2 * s, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  drawLandmarkLeaves(g, h, rnd, span, leafAt, tone);
  drawWillowColumns(g, w, h, rnd, leafAt, tone);
}

/**
 * The landmark trees' leaves (#955), after everything before them so nothing drawn before moves: each column a spray `SPRAY_SHAPE` times as long as
 * it is wide, foot at the bottom and tip at the top, painted at its own size (128 by 256) with the wood's `leafAt` and `tone`.
 */
function drawLandmarkLeaves(
  g: CanvasRenderingContext2D, h: number, rnd: () => number, span: (k: AtlasColumn) => [number, number],
  leafAt: (x: number, y: number, len: number, wide: number, angle: number, fill: string, vein: string, teeth?: number) => void,
  tone: (r: number, gr: number, b: number, spread?: number) => string,
): void {
  const s = h / 256;
  const vw = h / SPRAY_SHAPE;
  const inColumn = (k: AtlasColumn, draw: () => void): void => {
    const [x0, bw] = span(k);
    g.save();
    g.beginPath();
    g.rect(x0, 0, bw, h);
    g.clip();
    g.translate(x0, 0);
    g.scale(bw / vw, 1);
    draw();
    g.restore();
  };
  const twig = (pts: Array<[number, number]>, width: number, colour: string): void => {
    g.strokeStyle = colour;
    g.lineWidth = width * s;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  // Oak: a leaf with four or five rounded lobes a side and two small ears at its foot, dark glossy green above, a fifth of them turned to show
  // the pale grey-green underside; crowded in rosettes at the ends of short shoots, as an oak's are, so a spray is clusters with gaps between.
  const oakLeaf = (x: number, y: number, len: number, wide: number, angle: number, fill: string): void => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, 0);
    const n = 28;
    const half = (t: number): number => {
      const body = Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.85 + (t < 0.12 ? 0.35 * Math.sin((t / 0.12) * Math.PI) : 0); // the ears at the foot
      return wide * body * (0.6 + 0.4 * Math.sqrt(Math.abs(Math.sin(t * Math.PI * 4.6)))); // broad round lobes, narrow cuts between: never points
    };
    for (let i = 0; i <= n; i++) g.lineTo(half(i / n), -len * (i / n));
    for (let i = n; i >= 0; i--) g.lineTo(-half(i / n) * 0.95, -len * (i / n));
    g.fill();
    g.strokeStyle = 'rgba(190,205,150,0.35)';
    g.lineWidth = 0.8 * s;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.92); g.stroke();
    g.fillStyle = 'rgba(230,240,210,0.14)'; // the gloss
    g.fillRect(wide * 0.12, -len * 0.75, wide * 0.3, len * 0.4);
    g.restore();
  };
  inColumn('oak', () => {
    const mid = vw / 2;
    twig([[mid, h], [mid + 4 * s, h * 0.55], [mid - 2 * s, h * 0.2]], 2.6, '#4e3f30');
    // Every leaf kept off the column's edges, so none is cut straight where the column ends and the spray's outline is all leaf.
    const rosette = (x: number, y: number, dir: number, n: number): void => {
      for (let j = 0; j < n; j++) {
        const a = dir + ((j / (n - 1)) - 0.5) * 2.6 + (rnd() - 0.5) * 0.3;
        const under = rnd() < 0.1; // a few turned to show their undersides, only a little paler: more, or paler, and the crown is speckled white
        oakLeaf(x, y, (25 + rnd() * 8) * s, (10 + rnd() * 3) * s, a, under ? tone(76, 98, 56, 0.2) : tone(48, 80, 31, 0.4));
      }
    };
    // A clump, not a frond: short shoots crowded up the top two thirds, each ending in a full rosette, so the card reads as a rounded mass of
    // leaves (a frond of shoots either side of a stem read as a fern from across the field).
    for (let i = 0; i < 9; i++) {
      const side = i % 3 - 1;
      const y0 = h * (0.7 - (i / 9) * 0.45);
      const end: [number, number] = [mid + side * vw * (0.1 + rnd() * 0.05), y0 - h * (0.03 + rnd() * 0.04)];
      twig([[mid, y0 + h * 0.04], end], 1.6, '#57463a');
      rosette(end[0], end[1], side * 0.8 + (rnd() - 0.5) * 0.6, 8);
    }
    rosette(mid - 2 * s, h * 0.2, 0, 9); // and the shoot's own tip
  });
  // Alder: round blunt leaves, broadest above the middle, the tip never pointed but cut in with a notch, the edge finely toothed, a dark
  // shining green; alternate on the shoots, and the woody cones in threes and fours hanging on short stalks among them.
  const alderLeaf = (x: number, y: number, len: number, wide: number, angle: number, fill: string): void => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, 0);
    const n = 18;
    const tooth = (t: number): boolean => Math.round(t * n) % 2 === 1; // the fine teeth
    const half = (t: number): number => wide * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.62 + 0.02)), 0.7) * (tooth(t) ? 1.06 : 1);
    for (let i = 0; i <= n; i++) g.lineTo(half((i / n) * 0.9), -len * (i / n) * 0.9);
    g.lineTo(wide * 0.45, -len);
    g.lineTo(0, -len * 0.86); // the notch
    g.lineTo(-wide * 0.45, -len);
    for (let i = n; i >= 0; i--) g.lineTo(-half((i / n) * 0.9), -len * (i / n) * 0.9);
    g.fill();
    g.strokeStyle = 'rgba(150,170,120,0.4)';
    g.lineWidth = 0.7 * s;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.84);
    for (let k = 1; k < 5; k++) { g.moveTo(0, -len * k * 0.17); g.lineTo(wide * 0.6, -len * (k * 0.17 + 0.12)); g.moveTo(0, -len * k * 0.17); g.lineTo(-wide * 0.6, -len * (k * 0.17 + 0.12)); }
    g.stroke();
    g.restore();
  };
  inColumn('alder', () => {
    const mid = vw / 2;
    twig([[mid, h], [mid - 3 * s, h * 0.5], [mid + 2 * s, 6 * s]], 2.4, '#3f3328');
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1;
      const y0 = h * (0.93 - (i / 7) * 0.8);
      const reach = vw * (0.15 + rnd() * 0.08) * (1 - (i / 7) * 0.3); // short, so no leaf reaches the column's edge and is cut straight there
      const end: [number, number] = [mid + side * reach, y0 - h * 0.07];
      twig([[mid, y0], end], 1.4, '#4a3b2e');
      for (let j = 0; j < 3; j++) {
        const t = (j + 0.6) / 3;
        const lr = j % 2 ? 1 : -1;
        alderLeaf(mid + side * reach * t, y0 - h * 0.07 * t, (26 + rnd() * 6) * s, (13 + rnd() * 2) * s, side * 0.7 + lr * (0.5 + rnd() * 0.3), rnd() < 0.12 ? tone(92, 112, 70, 0.2) : tone(50, 80, 36, 0.35));
      }
    }
    alderLeaf(mid + 2 * s, 34 * s, 28 * s, 14 * s, (rnd() - 0.5) * 0.4, tone(50, 80, 36, 0.35));
    for (let c = 0; c < 3; c++) { // the cones: a stalk off the twig with three or four on it, dark brown with their scales showing
      const x = mid + (c - 1) * vw * 0.22;
      const y = h * (0.3 + c * 0.2);
      twig([[mid, y - 10 * s], [x, y]], 1, '#3a2e24');
      for (let k = 0; k < 3 + (c % 2); k++) {
        const cx = x + (k - 1.5) * 5 * s;
        const cy = y + 6 * s + (k % 2) * 4 * s;
        g.fillStyle = '#3b2a1d';
        g.beginPath(); g.ellipse(cx, cy, 3.4 * s, 5 * s, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(140,100,60,0.55)';
        for (let d = 0; d < 3; d++) g.fillRect(cx - 2 * s, cy - 3 * s + d * 2.4 * s, 4 * s, 0.9 * s);
      }
    }
  });
}

/**
 * The crack willow's columns (#564), last of all so nothing drawn before moves. The spray is a shoot bowing over to one side with long narrow pointed leaves
 * set alternately up it and its side shoots, all swept forward towards the tip, a third of them turned to show the pale grey underside: what makes the whole
 * crown silvery. The bark is a mature tree's: thick ridges that fork and join, with deep dark fissures between them.
 */
function drawWillowColumns(
  g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number,
  leafAt: (x: number, y: number, len: number, wide: number, angle: number, fill: string, vein: string, teeth?: number) => void,
  tone: (r: number, gr: number, b: number, spread?: number) => string,
): void {
  const s = h / 256;
  const inside = ([u0, u1]: readonly [number, number], margin: number, draw: () => void): void => {
    g.save();
    g.beginPath();
    g.rect((u0 - margin / ATLAS_WIDTH) * w, 0, (u1 - u0 + (2 * margin) / ATLAS_WIDTH) * w, h);
    g.clip();
    g.translate(u0 * w, 0);
    g.scale(((u1 - u0) * w) / (128 * s), s); // painted as 128 by 256
    draw();
    g.restore();
  };
  inside(WILLOW_ATLAS.leaves, 0, () => {
    const leaf = (x: number, y: number, a: number, size: number): void => {
      const under = rnd() < 0.32;
      leafAt(x, y, (38 + rnd() * 14) * size, (3.4 + rnd() * 0.8) * size, a, under ? tone(184, 198, 166, 0.16) : tone(132, 156, 96, 0.34), under ? 'rgba(222,230,206,0.6)' : 'rgba(198,214,158,0.55)');
    };
    const shoot = (x0: number, y0: number, x1: number, y1: number, bow: number, n: number, size: number): void => {
      const at = (t: number): [number, number] => [x0 + (x1 - x0) * t + bow * Math.sin(Math.PI * t), y0 + (y1 - y0) * t];
      g.strokeStyle = '#7d7a45';
      for (let i = 0; i < 8; i++) { // stout at its foot, so a spray seen small still reaches the twig it grows from
        g.lineWidth = (4.4 - 2.9 * (i / 7)) * size;
        g.beginPath(); g.moveTo(...at(i / 8)); g.lineTo(...at((i + 1.1) / 8)); g.stroke();
      }
      const lie = Math.atan2(x1 - x0, y0 - y1);
      for (let i = 0; i < n; i++) {
        const t = 0.04 + 0.94 * (i / (n - 1));
        const [x, y] = at(t);
        leaf(x, y, lie + (i % 2 ? 1 : -1) * (0.26 + rnd() * 0.5) * (1 - 0.35 * t), size * (1 - 0.22 * t));
      }
      const [x, y] = at(1);
      leaf(x, y, lie, size * 0.75);
    };
    shoot(64, 256, 66, 36, 7, 19, 1);
    shoot(65, 196, 31, 112, -3, 9, 0.9);
    shoot(68, 168, 98, 84, 3, 9, 0.9);
    shoot(69, 118, 44, 50, -2, 7, 0.8);
  });
  inside(WILLOW_ATLAS.bark, 12, () => {
    g.fillStyle = '#50463a';
    g.fillRect(-16, 0, 160, 256);
    // Everything is drawn again a tile to each side and above and below, so the tile meets itself.
    const tiled = (draw: () => void): void => {
      for (const dx of [-128, 0, 128]) for (const dy of [-256, 0, 256]) { g.save(); g.translate(dx, dy); draw(); g.restore(); }
    };
    // Ridges: lighter plates of uneven width running up the trunk, each wandering its own way, breaking off and starting again, so the fissures between
    // them open and close.
    for (let i = 0; i < 15; i++) {
      const x0 = (i + 0.2 + rnd() * 0.6) * (128 / 15);
      const [a, b] = [rnd() * 6.28, rnd() * 6.28];
      const wide = 5 + rnd() * 4.5;
      const mid = (y: number): number => x0 + Math.sin((y / 256) * Math.PI * 2 + a) * 3 + Math.sin((y / 256) * Math.PI * 6 + b) * 1.6;
      const first = rnd() * 60;
      for (let y = first; y < first + 246;) {
        const run = Math.min(24 + rnd() * 50, first + 262 - y);
        for (const [share, fill] of [[1, tone(106, 97, 82, 0.3)], [0.4, 'rgba(146,137,120,0.4)']] as const) {
          const edge = Array.from({ length: 9 }, (_, k): [number, number] => [y + (run * k) / 8, ((wide * share) / 2) * Math.min(1, 1.5 * Math.sin(Math.PI * (k / 8)) + 0.12) * (0.85 + rnd() * 0.3)]);
          tiled(() => {
            g.fillStyle = fill;
            g.beginPath();
            edge.forEach(([yy, half], k) => (k ? g.lineTo(mid(yy) + half, yy) : g.moveTo(mid(yy) + half, yy)));
            for (const [yy, half] of [...edge].reverse()) g.lineTo(mid(yy) - half, yy);
            g.fill();
          });
        }
        y += run * 0.9;
      }
    }
    for (let i = 0; i < 260; i++) { // grain, and algae in the damp
      const fill = i % 5 ? `rgba(${rnd() < 0.5 ? '30,26,20' : '168,158,138'},${0.12 + rnd() * 0.16})` : `rgba(104,122,66,${0.1 + rnd() * 0.16})`;
      const [x, y, wide, tall] = [rnd() * 128, rnd() * 256, 1 + rnd() * 2, 4 + rnd() * 14];
      tiled(() => { g.fillStyle = fill; g.fillRect(x, y, wide, tall); });
    }
  });
}

/**
 * The Moor's page (#1430), each column clipped to itself.
 * `cotton` is a cotton grass head: a ball of fine white hairs, squeezed across as the column is eight times taller than wide, so round on a square card.
 */
export function drawMoorPage(g: CanvasRenderingContext2D, w = MOOR_PAGE_WIDTH, h = MOOR_PAGE_HEIGHT): void {
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#ffffff';
  g.fillRect((WHITE_UV[0] - 0.008) * w, (WHITE_UV[1] - 0.016) * h, 0.016 * w, 0.032 * h); // round the one point it is read at (`coloured`), not its whole column: at 10 m the dock's leaf and the nettle on either side took it in as a white line (#1567)
  const seededRnd = (seed: number): (() => number) => { let v = seed; return () => ((v = (v * 16807) % 2147483647) - 1) / 2147483646; };
  const inColumn = (k: MoorColumn, draw: (bw: number) => void): void => {
    const x0 = MOOR_PAGE[k][0] * w;
    const bw = (MOOR_PAGE[k][1] - MOOR_PAGE[k][0]) * w;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0); // from the canvas's own corner, whatever the columns before left set
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.beginPath();
    g.rect(x0, 0, bw, h);
    g.clip();
    g.translate(x0, 0);
    draw(bw);
    g.restore();
  };
  inColumn('cotton', () => {
    g.scale(w / 256, h / 256); // drawn as it was on the 256 px page (#1422), so the Moor's cotton looks as it did
    const bw = 32;
    const h0 = 256;
    const rnd = seededRnd(1432);
    const tones = ['#ffffff', '#f6f4ec', '#ece8dc', '#faf8f2'];
    for (let i = 0; i < 700; i++) { // short fine hairs every way, packed into a round soft ball with a fuzzy edge
      const a = rnd() * TAU;
      const r0 = Math.sqrt(rnd()) * 0.6;
      const r1 = Math.min(0.85, r0 + 0.12 + rnd() * 0.22);
      g.strokeStyle = tones[Math.floor(rnd() * tones.length)];
      g.lineWidth = (0.8 + rnd() * 0.8) * 1;
      g.beginPath();
      g.moveTo(bw / 2 + Math.cos(a) * r0 * bw / 2, h0 / 2 + Math.sin(a) * r0 * h0 / 2);
      g.lineTo(bw / 2 + Math.cos(a) * r1 * bw / 2, h0 / 2 + Math.sin(a) * r1 * h0 / 2);
      g.stroke();
    }
  });
  drawWeedSprigs(g, w, h);
}

let atlas: THREE.CanvasTexture | null = null;
/** The one atlas texture, made on first use. */
export function plantAtlas(): THREE.CanvasTexture {
  atlas ??= canvasTexture(ATLAS_WIDTH, 256, (g, w, h) => drawPlantAtlas(g, w, h));
  return atlas;
}

let moorPage: THREE.CanvasTexture | null = null;
/** The Moor's page of the atlas (#1430), made on first use. */
export function moorPlantAtlas(): THREE.CanvasTexture {
  if (!moorPage) {
    moorPage = canvasTexture(MOOR_PAGE_WIDTH, MOOR_PAGE_HEIGHT, (g, w, h) => drawMoorPage(g, w, h));
    moorPage.wrapS = moorPage.wrapT = THREE.ClampToEdgeWrapping; // a card's top row would take in the page's bottom row, a line over every weed (#1422)
  }
  return moorPage;
}

/** The Moor's plants' material (#1430): `plantMaterial` on the Moor's page, so the same shader. The normals of what it is on are leaned up, or straight up. */
export function moorPlantMaterial(): THREE.MeshLambertMaterial {
  const page = typeof document !== 'undefined';
  return snowPlant(litFromAbove(new THREE.MeshLambertMaterial({ map: page ? moorPlantAtlas() : null, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide })));
}

/** The plants' material: the atlas, cut out where it is see-through, both faces, tinted by each instance's colour and each part's vertex colour. */
export function plantMaterial(): THREE.MeshLambertMaterial {
  const page = typeof document !== 'undefined'; // with no page to draw on (a test in Node, as the workshop kit's), the material without its atlas
  return new THREE.MeshLambertMaterial({ map: page ? plantAtlas() : null, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
}

/** The heather's page in pixels (#2210): its own, as the Moor's other page is full. Three pictures of a sprig, a whole
 * little bush from its woody foot; three of the rim, a low billow as wide at the ground as over it; and three of a bare branch along the ground. */
const LING_PAGE = { w: 1024, h: 512, cell: 341, sprig: { h: 192, from: 320, n: 3 }, rim: { h: 192, from: 128, n: 3 }, branch: { h: 128, n: 3 }, gutter: 6 } as const;
/** A texel of the heather's page is not a colour but what it is: how light it is, how much of it is flower and how much bare wood, as `heatherMaterial` reads it. */
const lingInk = (light: number, flower = 0, wood = 0): string => `rgb(${[light, flower, wood].map((v) => Math.round(255 * Math.max(0, Math.min(1, v)))).join(',')})`;

/** One shoot of ling painted from (x, y) the way `lie` (radians from straight up), turning up as it goes or, if it `hangs`, only at its end: a thin stem closely set with tiny leaves, and `flower` of its upper part in bells. */
function paintLingShoot(g: CanvasRenderingContext2D, rnd: Random, { x, y, len, lie, light, flower, hangs = false }: { x: number, y: number, len: number, lie: number, light: number, flower: number, hangs?: boolean }): void {
  const at = (t: number): [number, number] => hangs
    ? [x + Math.sin(lie) * len * t, y + len * (Math.cos(lie) * t + 0.3 * t * t)]
    : [x + Math.sin(lie) * len * (t - 0.35 * t * t), y + len * t * (0.8 + 0.2 * Math.cos(lie))];
  const needles = (from: number, to: number, ink: string, wide: number): void => {
    g.strokeStyle = ink;
    g.lineWidth = wide;
    g.beginPath();
    for (let d = from * len; d < to * len; d += 2.1) {
      const t = d / len;
      const [px, py] = at(t);
      const reach = (2.1 + rnd() * 1.3) * (1 - 0.5 * t * t);
      g.moveTo(px - reach, py + reach * 0.9);
      g.lineTo(px, py);
      g.lineTo(px + reach, py + reach * 0.9);
    }
    g.stroke();
  };
  g.strokeStyle = lingInk(light * 0.7, 0, 0.5);
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(...at(0));
  g.lineTo(...at(0.5));
  g.lineTo(...at(0.96));
  g.stroke();
  needles(0.02, 0.45, lingInk(light * 0.62), 1.5);
  needles(0.35, 1, lingInk(light * (0.85 + rnd() * 0.2)), 1.4);
  if (!flower) return;
  for (let t = 0.97 - 0.5 * flower; t < 0.95; t += 2.6 / len) { // the bells, up one side more than the other, with leaves showing between
    const [px, py] = at(t);
    g.fillStyle = lingInk(light * (0.8 + rnd() * 0.35), 0.75 + rnd() * 0.25);
    g.beginPath();
    g.ellipse(px + (rnd() - 0.42) * 6 * (1.1 - 0.6 * t), py, 1.3 + rnd() * 0.9, 1.7 + rnd() * 0.9, 0, 0, TAU);
    g.fill();
  }
}

/** Paints the heather's page (`LING_PAGE`) onto a canvas, its own seeded numbers, so the page is the same every load. */
function drawLingPage(g: CanvasRenderingContext2D, w: number, h: number): void {
  const rnd = streamFor('ling page');
  const inside = (x: number, y: number, cw: number, ch: number, draw: () => void): void => { // y up from the cell's own foot
    g.save();
    g.beginPath();
    g.rect(x + LING_PAGE.gutter, h - y - ch + LING_PAGE.gutter, cw - 2 * LING_PAGE.gutter, ch - LING_PAGE.gutter);
    g.clip();
    g.transform(1, 0, 0, -1, x, h - y);
    draw();
    g.restore();
  };
  g.clearRect(0, 0, w, h);
  g.lineCap = 'round';
  const { cell: W, sprig: S, rim: R, branch: B } = LING_PAGE;
  for (let k = 0; k < S.n; k++) { // a sprig: bare wiry stems fanning from a narrow foot, each ending in short shoots at its own height, heavier to one side
    inside(k * W, S.from, W, S.h, () => {
      const heavy = (rnd() - 0.5) * 0.7;
      for (const [light, n] of [[0.42, 9], [0.68, 9], [0.95, 8]] as const) { // from the ones behind, in the shade, to the ones in front
        for (let i = 0; i < n; i++) {
          const u = Math.max(-1, Math.min(1, ((i + rnd()) / n) * 2 - 1 + heavy * 0.3)); // how far out to the side it goes
          const tall = S.h * (0.95 - 0.3 * u * u + 0.1 * u * heavy) * (0.5 + 0.5 * rnd() ** 0.6);
          const [x0, x1] = [W / 2 + u * 15 + (rnd() - 0.5) * 8, W / 2 + u * (W / 2 - 30)];
          const at = (t: number): [number, number] => [x0 + (x1 - x0) * (0.25 * t + 0.75 * t ** 1.5), (tall - 24) * t];
          g.strokeStyle = lingInk(light * 0.7 + 0.1, 0, 1);
          g.lineWidth = 1.5 + rnd() * 1.3;
          g.beginPath();
          g.moveTo(x0, 0);
          for (let t = 0.12; t <= 1; t += 0.11) g.lineTo(at(t)[0] + (rnd() - 0.5) * 2.5, at(t)[1]);
          g.stroke();
          const many = 9 + Math.floor(rnd() * 4);
          for (let j = 0; j <= many; j++) {
            const last = j === many;
            const t = last ? 1 : 0.34 + 0.64 * ((j + rnd() * 0.8) / many);
            const [x, y] = at(t);
            paintLingShoot(g, rnd, {
              x, y, len: last ? 24 + rnd() * 8 : 15 + rnd() * 17, lie: u * 0.35 * t + (last ? (rnd() - 0.5) * 0.3 : (j % 2 ? 1 : -1) * (0.25 + rnd() * 0.7)),
              light: light * (0.34 + 0.62 * t) * (0.85 + rnd() * 0.3), flower: t > 0.55 && rnd() < 0.8 ? 0.4 + rnd() * 0.6 : 0,
            });
          }
        }
      }
    });
  }
  for (let k = 0; k < R.n; k++) { // the rim: shoots crowded all over a low lumpy billow, standing at its top, leaning out at its sides and hanging over its foot, which is ragged and in the dark
    inside(k * W, R.from, W, R.h, () => {
      const lumps = [0.5, 0.3, 0.2].map((a, i) => ({ a, f: 1.7 + i * 2.3 + rnd(), p: rnd() * TAU }));
      const lumpy = (u: number, k: number): number => lumps.reduce((s, l) => s + l.a * Math.sin(u * l.f * k + l.p * k), 0);
      const footAt = (u: number): number => 13 + 6 * lumpy(u, 4); // never a straight line along the ground
      const topAt = (u: number): number => R.h * (0.8 * (1 - 0.5 * Math.abs(u) ** 3) + 0.16 * lumpy(u, 1));
      for (const [light, n] of [[0.24, 240], [0.52, 130], [0.84, 105], [1, 70]] as const) { // from the dark inside it out to the shoots in the sun
        for (let i = 0; i < n; i++) {
          const u = (rnd() * 2 - 1) * 0.9;
          const high = light < 0.3 ? rnd() * 0.85 : Math.sqrt((i + rnd()) / n); // how far up the billow here; the lit ones are mostly high
          const y = footAt(u) + (topAt(u) - 24 - footAt(u)) * high;
          const low = 1 - high;
          paintLingShoot(g, rnd, {
            x: W / 2 + u * (W / 2 - 24), y, len: low > 0.7 ? 9 + rnd() * 7 : 16 + rnd() * 16, lie: u * (0.4 + 1.3 * low * low) + (rnd() - 0.5) * (0.5 + low), hangs: low > 0.6,
            light: light * (0.34 + 0.66 * high) * (0.82 + rnd() * 0.36), flower: high > 0.45 && light > 0.4 && rnd() < 0.8 ? 0.4 + rnd() * 0.6 : 0,
          });
        }
      }
    });
  }
  for (let k = 0; k < B.n; k++) { // a branch from the root at the left, seen from the side: it runs low, kinks, forks and turns up, with a few thin shoots on it
    inside(k * W, 0, W, B.h, () => {
      const branch = (x: number, y: number, way: number, len: number, wide: number): void => {
        let [px, py, a] = [x, y, way];
        for (let d = 0; d < len && px < W - 24 && py < B.h - 30; d += 11) {
          const [nx, ny] = [px + Math.cos(a) * 11, Math.max(3, py + Math.sin(a) * 11)];
          g.strokeStyle = lingInk(0.5 + rnd() * 0.3, 0, 1);
          g.lineWidth = wide * (1 - 0.5 * (d / len));
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(nx, ny);
          g.stroke();
          if (wide > 1.6 && d > 20 && rnd() < 0.5) branch(nx, ny, a + 0.35 + rnd() * 0.7, 30 + rnd() * 60, wide * 0.6);
          if (wide < 3 && rnd() < 0.4) paintLingShoot(g, rnd, { x: nx, y: ny, len: 14 + rnd() * 12, lie: (rnd() - 0.5) * 1.6, light: 0.3 + rnd() * 0.25, flower: 0 });
          [px, py] = [nx, ny];
          a += (rnd() - 0.5) * 0.7 - (a - way) * 0.3;
        }
      };
      for (const way of [0.02, 0.09, 0.2]) branch(8, 5 + way * 30, way, W - 40, 4.4 - way * 5);
    });
  }
}

let lingPage: THREE.CanvasTexture | null = null;
/** The heather's page, made on first use: numbers and not colours, each texel carrying how much of it there is (`premultiplyAlpha`), so the smaller mipmaps mix only what is painted. */
function lingAtlas(): THREE.CanvasTexture {
  if (!lingPage) {
    lingPage = canvasTexture(LING_PAGE.w, LING_PAGE.h, drawLingPage);
    lingPage.colorSpace = THREE.NoColorSpace;
    lingPage.premultiplyAlpha = true;
    lingPage.wrapS = lingPage.wrapT = THREE.ClampToEdgeWrapping;
  }
  return lingPage;
}

/** One step of how the ground bends under a clump, m of rise a metre out. */
const LING_BEND = 0.02;
/** A clump's light (0 to 1) with how the ground bends under it in the same number, for its instance's colour (`heatherMaterial`): `alongX` and `alongZ` are its rise a metre out over a flat slope's. */
export function lingBends(light: number, alongX: number, alongZ: number): number {
  const [a, b] = [alongX, alongZ].map((v) => Math.max(1, Math.min(15, 8 + Math.round(v / LING_BEND))));
  return light + 4 * (a + 16 * b);
}

/** What `heatherMaterial` takes its colours of the day from: the leaves are the material's own colour, and these are the shoots' tops (in flower, or gone over). */
export interface HeatherMaterial extends THREE.MeshLambertMaterial { userData: { tops: { value: THREE.Color } } & Record<string, unknown> }

/**
 * The heather's material (#2210), coloured a part at a time: bare wood always dark, the leaves the material's colour, the tops of the shoots `userData.tops`, so a stand in
 * flower is purple over its top and brown-green below. An instance's colour is not a colour but [how light it is, the ground's rise a metre along x, and along z]: a clump is
 * wide and stands level, so each corner is put up or down by the slope under it. An older, darker clump is browner and flowers less.
 * `reach` is how far out the clumps are drawn, m, read each frame.
 * The first number also holds how the ground bends along x and along z, in whole fours over its light (`lingBends`), so the clump bends with it.
 */
export function heatherMaterial(reach: { readonly value: number } = { value: 75 }): HeatherMaterial {
  const page = typeof document !== 'undefined';
  const tops = { value: new THREE.Color('#8a6a54') };
  const mat = litFromAbove(new THREE.MeshLambertMaterial({ map: page ? lingAtlas() : null, color: '#65503f', vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  const prior = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer): void => {
    prior.call(mat, shader, renderer);
    shader.uniforms.uLingTops = tops;
    shader.uniforms.uLingReach = reach;
    shader.vertexShader = `uniform float uLingReach;\nvarying float vLingKind;\n${shader.vertexShader}`
      .replace('#include <color_vertex>', `vColor = vec4(color.rg, 1.0, 1.0);
  vLingKind = 0.5;
#ifdef USE_INSTANCING_COLOR
  vColor.b = mod(instanceColor.r, 4.0);
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#if defined(USE_INSTANCING) && defined(USE_INSTANCING_COLOR)
  vec2 lingAt = instanceMatrix[3].xz;
  float lingHash = fract(52.9829 * fract(dot(fract(lingAt * 0.731), vec2(0.6711, 0.5837))));
  float lingFar = distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz, cameraPosition) * 75.0 / uLingReach; // as it would be drawn to the usual 75 m
  float lingOut = 36.0 + 30.0 * lingHash; // (all gone by the 75 m the tiles are drawn to) the clumps go one by one over the last of the draw distance, each sinking away, so no line shows where they end
  transformed *= 1.0 - smoothstep(lingOut, lingOut + 9.0, lingFar);
  transformed.y *= mix(1.28, 0.84, clamp((vColor.b - 0.66) * 3.0, 0.0, 1.0)); // an older stand is taller
  vColor.g *= mix(0.5, 1.0, smoothstep(0.1, 0.5, lingHash));
  vLingKind = fract(lingHash * 7.13);
  vec2 lingOver = (mat3(instanceMatrix) * transformed).xz;
  float lingBend = floor(instanceColor.r / 4.0);
  vec2 lingBends = lingBend < 0.5 ? vec2(0.0) : (vec2(mod(lingBend, 16.0), floor(lingBend / 16.0)) - 8.0) * ${LING_BEND};
  transformed.y += (dot(lingOver, instanceColor.gb) + dot(lingOver * lingOver, lingBends)) / length(instanceMatrix[1].xyz);
#endif`);
    shader.fragmentShader = `uniform vec3 uLingTops;\nvarying float vLingKind;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 ling = texture2D(map, vMapUv);
  vec3 lingIs = ling.rgb / max(ling.a, 0.01); // light, flower, wood
  vec2 lingTexel = vMapUv * vec2(textureSize(map, 0));
  float lingMip = max(0.0, 0.5 * log2(max(dot(dFdx(lingTexel), dFdx(lingTexel)), dot(dFdy(lingTexel), dFdy(lingTexel)))));
  vec3 lingUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 lingFace = cross(dFdx(vViewPosition), dFdy(vViewPosition));
  vec3 lingAlong = vViewPosition - lingUp * dot(vViewPosition, lingUp); // as seen level, so looking down on a clump thins nothing
  float lingTurned = abs(dot(lingFace, lingAlong)) / max(length(lingFace) * length(lingAlong), 1e-20);
  ling.a *= smoothstep(0.2, 0.36, lingTurned + 0.12 * sin(vMapUv.x * 97.0) * sin(vMapUv.y * 53.0)); // a card turned nearly along your view is a thin stretched strip: it goes, and the ones across it stand for it
  float lingOld = clamp((1.0 - vColor.b) * 2.6, 0.0, 1.0);
  vec3 lingCol = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.94, 0.78, 0.7), lingOld);
  float lingGone = 1.0 - smoothstep(-0.05, 0.05, uLingTops.b - uLingTops.g); // out of flower no two clumps match: brown, olive and a grey green, and some with few dead flowers
  lingCol *= mix(vec3(1.0), mix(mix(vec3(1.22, 0.9, 0.72), vec3(1.05, 1.0, 0.72), smoothstep(0.3, 0.55, vLingKind)), vec3(1.02, 1.03, 0.98), smoothstep(0.6, 0.85, vLingKind)), lingGone);
  float lingTop = min(1.0, lingIs.g * 1.5) * vColor.g * (1.0 - 0.3 * lingOld) * (1.0 - 0.45 * lingGone * smoothstep(0.3, 0.8, vLingKind));
  lingCol = mix(lingCol, uLingTops * (1.05 + 0.3 * min(lingMip, 2.0)), lingTop); // (far off, where they are smaller than a pixel, they are still what catches the light)
  lingCol = mix(lingCol, vec3(0.055, 0.036, 0.026), lingIs.b * 0.8);
  diffuseColor = vec4(lingCol * lingIs.r * 1.35, ling.a * (1.0 + lingMip * 0.25)); // what the smaller mipmaps thin out, put back, or a far clump is bare
#endif`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.r * (0.55 + 0.45 * vColor.b);');
  };
  mat.customProgramCacheKey = (): string => 'heather';
  snowPlant(fadesEdgeOn(mat));
  return Object.assign(mat, { userData: { ...mat.userData, tops } });
}

/** How one clump of heather differs from another: how tall, how far its stems reach, and how much of its middle is bare. */
export interface HeatherShape { height: number; reach: number; bare: number }
/** The Moor's clumps (#2210): young and tight, middling, and old and leggy, its stems spread and its middle open. */
export const HEATHER_SHAPES: readonly HeatherShape[] = [{ height: 0.42, reach: 1.36, bare: 0 }, { height: 0.46, reach: 1.42, bare: 0.03 }, { height: 0.5, reach: 1.52, bare: 0.08 }];

/**
 * A clump of ling (#2210): a few bare branches running out low from its root, sprigs standing on them, each a little bush fanning up from its own foot, and round them the rim, low
 * billows as wide at the ground as over it, lying back a little against the clump, ragged and dark at the foot, so its edge comes down to the ground all the way
 * round, with a few more running out to it, as a rim seen along itself is nothing.
 * At most 80 triangles, lit from above: the branches' cards first (`userData.stems` of them), then the sprigs, then the rim (`userData.rim`). About 3 m across and knee high before its
 * instance scales it.
 */
export function heatherModel(random: Random, { height, reach, bare }: HeatherShape = HEATHER_SHAPES[1]): THREE.BufferGeometry {
  const [STEMS, SPRIGS, SPOKES, RIM] = [5, 20, 5, 10];
  const pos: number[] = [];
  const uv: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const { w, h, cell: W, sprig: S, rim: R, branch: B, gutter } = LING_PAGE;
  /** One card standing from `a` to `b` along its foot, its top `up` from there, cut from the page `tall` pixels high from (x, y). */
  const card = (a: THREE.Vector3, b: THREE.Vector3, up: THREE.Vector3, [x, y, tall]: readonly number[], flip: boolean, light: readonly [number, number], flower: number): void => {
    const [u0, u1, v0, v1] = [(x + gutter) / w, (x + W - gutter) / w, y / h, (y + tall - gutter) / h];
    const [l, r] = flip ? [u1, u0] : [u0, u1];
    const corners = [a, b, b.clone().add(up), a.clone().add(up)];
    const at = [[l, v0], [r, v0], [r, v1], [l, v1]];
    const n = new THREE.Vector3((random() - 0.5) * 0.8, 1, (random() - 0.5) * 0.8).normalize(); // no two lit quite alike
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...corners[i].toArray());
      uv.push(...at[i]);
      colors.push(light[i < 2 ? 0 : 1], flower, 1);
      normals.push(n.x, n.y, n.z);
    }
  };
  const turn = random() * TAU;
  const stems = Array.from({ length: STEMS }, (_, i) => {
    const way = turn + ((i + (random() - 0.5) * 0.5) / STEMS) * TAU;
    return { out: new THREE.Vector3(Math.cos(way), 0, Math.sin(way)), len: reach * (0.6 + random() * 0.25) };
  });
  stems.forEach((s, i) => card(s.out.clone().multiplyScalar(0.02).setY(0.01), s.out.clone().multiplyScalar(s.len).setY(0.01), new THREE.Vector3((random() - 0.5) * 0.14, 0.27, (random() - 0.5) * 0.14), [(i % B.n) * W, 0, B.h], false, [0.9, 1], 0));
  const wave = random() * TAU;
  const edge = (way: number): number => 1 + 0.1 * Math.sin(way * 2 + wave) + 0.06 * Math.sin(way * 3 - wave * 2); // in and out round the clump, never a ring
  for (let i = 0; i < SPRIGS; i++) {
    const s = stems[i % STEMS];
    const t = bare + (0.7 - bare) * ((Math.floor(i / STEMS) + random()) / Math.ceil(SPRIGS / STEMS)) ** 0.62; // from the root out to the rim, further apart as they go
    const spread = reach * t;
    const way = Math.atan2(s.out.z, s.out.x) + (random() - 0.5) * (TAU / STEMS) * 1.1; // round its branch to half way to the next
    const out = spread * edge(way);
    const size = (1 - 0.3 * t * t) * (0.84 + random() * 0.36);
    const foot = new THREE.Vector3(Math.cos(way) * out, -0.01 - 0.02 * t, Math.sin(way) * out);
    const face = random() * Math.PI;
    const half = new THREE.Vector3(Math.cos(face), 0, Math.sin(face)).multiplyScalar(0.48 * size);
    const lean = (random() - 0.5) * 0.45;
    const up = new THREE.Vector3(-Math.sin(face) * Math.sin(lean) + Math.cos(way) * 0.16 * t, Math.cos(lean), Math.cos(face) * Math.sin(lean) + Math.sin(way) * 0.16 * t).normalize().multiplyScalar(height * size * 1.2);
    const light = 0.82 + random() * 0.32;
    card(foot.clone().sub(half), foot.clone().add(half), up, [Math.floor(random() * S.n) * W, S.from, S.h], random() < 0.5, [light * 0.62, light], random() < 0.2 ? 0.25 : 0.7 + random() * 0.3);
  }
  /** One of the billows, its foot's middle at `foot` and lying along `face`. */
  const billow = (i: number, foot: THREE.Vector3, face: number, lean: THREE.Vector3, size: number): void => {
    const half = new THREE.Vector3(Math.cos(face), 0, Math.sin(face)).multiplyScalar(0.46 * size);
    const light = 0.72 + random() * 0.3;
    card(foot.clone().sub(half), foot.clone().add(half), lean.multiplyScalar(height * size + 0.025), [(i % R.n) * W, R.from, R.h], random() < 0.5, [light * 0.85, light], random() < 0.2 ? 0.25 : 0.7 + random() * 0.3);
  };
  for (let i = 0; i < SPOKES; i++) { // running out to the edge, which is all there is to see of it where you look along the rim
    const way = turn + ((i + 0.5 + (random() - 0.5) * 0.4) / SPOKES) * TAU;
    const out = reach * 0.68 * edge(way);
    billow(i, new THREE.Vector3(Math.cos(way) * out, -0.025, Math.sin(way) * out), way + (random() - 0.5) * 0.3, new THREE.Vector3(0, 1, 0), 0.9 + random() * 0.3);
  }
  for (let i = 0; i < RIM; i++) {
    const way = turn + ((i + (random() - 0.5) * 0.4) / RIM) * TAU;
    const out = reach * (0.75 + (random() - 0.5) * 0.1) * edge(way); // close up against the sprigs, none of them standing off alone
    const back = 0.06 + random() * 0.22;
    billow(i, new THREE.Vector3(Math.cos(way) * out, -0.025, Math.sin(way) * out), way + Math.PI / 2 + (random() - 0.5) * 0.5, new THREE.Vector3(-Math.cos(way) * Math.sin(back), Math.cos(back), -Math.sin(way) * Math.sin(back)), 0.85 + random() * 0.35);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.userData.stems = STEMS;
  geo.userData.rim = RIM;
  return geo;
}

/** The bracken's page in pixels (#2210): a row of living fronds and under it a row of the same gone over, two whole ones and a spray of small ones, with the stalks below them in the fourth column. `vMapUv.y` half a page down is the same card dead. */
const BRACKEN_PAGE = { w: 2048, h: 1024, cell: 512, gutter: 6 } as const;
/** As the heather's, a texel is not a colour but what it is: how light, how much of it is stalk or rib, and how soon it turns (1 is litter, brown all year). */
const brackenInk = (light: number, rib = 0, turns = 0.5): string => lingInk(light, rib, turns);

/** A leaflet from (x, y) the way `a`, toothed down both sides, its foot in the shade of the rest. */
function paintLeaflet(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, wide: number, light: number, turns: number): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const shape = (k: number, from: number): void => {
    const at = (t: number, o: number): [number, number] => [x + c * len * t - s * o, y + s * len * t + c * o];
    g.beginPath();
    g.moveTo(...at(from, 0));
    for (const side of [1, -1]) {
      for (let i = 0; i <= 6; i++) {
        const t = side > 0 ? i / 6 : 1 - i / 6;
        const half = (wide / 2) * k * Math.min(1, t * 6 + 0.4) * (1 - t) ** 0.55 * (i % 2 ? 1.12 : 0.74);
        g.lineTo(...at(from + (1 - from) * t, side * half));
      }
    }
    g.fill();
  };
  g.fillStyle = brackenInk(light * 0.62, 0, turns);
  shape(1, 0);
  g.fillStyle = brackenInk(light, 0, turns);
  shape(0.72, 0.16);
}

/** One side branch of a frond, set with leaflets, arching a little towards the tip. */
function paintPinna(g: CanvasRenderingContext2D, rnd: Random, x: number, y: number, a: number, len: number, room: number, light: number): void {
  const bend = Math.cos(a) < 0 ? -0.28 : 0.28; // both sides of the frond turn up
  const at = (t: number): [number, number, number] => { const b = a + bend * t; return [x + Math.cos(a + bend * t * 0.5) * len * t, y + Math.sin(a + bend * t * 0.5) * len * t, b]; };
  const n = Math.max(4, Math.round(len / 11));
  for (let i = n; i >= 1; i--) {
    const t = i / (n + 0.4);
    const [px, py, b] = at(t);
    const pl = Math.min(len * 0.24, room * 0.66) * (1 - t) ** 0.6 + 3;
    for (const side of [1, -1]) paintLeaflet(g, px, py, b + side * (1.2 - 0.35 * t), pl * (0.88 + rnd() * 0.24), 11.5, light * (0.8 + rnd() * 0.3) * (0.82 + 0.2 * t), 0.25 + 0.4 * t + rnd() * 0.15);
  }
  const [tx, ty, tb] = at(0.93);
  paintLeaflet(g, tx, ty, tb, len * 0.09 + 4, 7, light, 0.7);
  g.strokeStyle = brackenInk(light * 0.95, 0.7, 0.4);
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(x, y);
  for (const t of [0.3, 0.6, 0.92]) { const [px, py] = at(t); g.lineTo(px, py); }
  g.stroke();
}

/** A whole living frond standing up its cell from its foot: a broad triangle, its lowest pair of branches the longest. */
function paintFrond(g: CanvasRenderingContext2D, rnd: Random, W: number, light = 1): void {
  const tall = W * 0.95;
  const sway = (rnd() - 0.5) * 16;
  const pairs = 13 + Math.floor(rnd() * 3);
  const spine = (t: number): [number, number] => [W / 2 + sway * Math.sin(t * Math.PI), 10 + tall * t];
  const stepAt = (k: number): number => 0.045 + 0.95 * (1 - (1 - k / pairs) ** 1.25);
  for (let k = 0; k < pairs; k++) {
    const t = stepAt(k);
    const room = (stepAt(k + 1) - t) * tall;
    const [x, y] = spine(t);
    for (const side of [1, -1]) {
      const up = 0.16 + 0.6 * t + (rnd() - 0.5) * 0.12;
      paintPinna(g, rnd, x, y + (rnd() - 0.5) * 5, side > 0 ? up : Math.PI - up, (W / 2 - 14) * (1 - t) ** 0.9 * (0.9 + rnd() * 0.1) + 5, room, light * (0.78 + 0.18 * t + rnd() * 0.08));
    }
  }
  g.strokeStyle = brackenInk(light * 0.84, 0.35, 0.4);
  g.lineCap = 'round';
  for (let t = 0; t < 0.97; t += 0.06) {
    g.lineWidth = 3 * (1 - t) ** 0.7 + 0.5;
    g.beginPath();
    g.moveTo(...spine(t));
    g.lineTo(...spine(t + 0.06));
    g.stroke();
  }
}

/** A dead frond lying from (x, y) the way `a`: its rib kinked, its branches curled up on themselves, some of them gone. */
function paintDeadFrond(g: CanvasRenderingContext2D, rnd: Random, x0: number, y0: number, a0: number, len: number, light: number): void {
  const pairs = 13;
  let [x, y, a] = [x0, y0, a0];
  for (let k = 0; k < pairs; k++) {
    const t = k / pairs;
    const [nx, ny] = [x + (Math.cos(a) * len) / pairs, y + (Math.sin(a) * len) / pairs];
    for (const side of [1, -1]) {
      if (rnd() < 0.1) continue;
      let b = a + side * (0.75 + rnd() * 0.75);
      const curl = side * (rnd() - 0.35) * 0.3;
      const reach = len * 0.44 * (1 - t) ** 0.85 * (0.6 + rnd() * 0.4) + 6;
      let [px, py] = [x, y];
      const lit = light * (0.7 + rnd() * 0.45);
      for (let d = 0; d < reach; d += 7) {
        const [qx, qy] = [px + Math.cos(b) * 7, py + Math.sin(b) * 7];
        const little = (15 * (1 - d / reach) + 5) * (0.75 + rnd() * 0.5);
        for (const s of [1, -1]) { // the leaflets, rolled narrow and hanging any way
          if (rnd() < 0.12) continue;
          paintLeaflet(g, px, py, b + s * (0.7 + rnd() * 0.9), little, 5 + rnd() * 2.5, lit * (0.55 + rnd() * 0.6), 0.3 + rnd() * 0.5);
        }
        [px, py] = [qx, qy];
        b += curl * 0.35 + (rnd() - 0.5) * 0.12;
      }
    }
    g.strokeStyle = brackenInk(light * 0.9, 0.6, 0.9);
    g.lineWidth = 3.2 * (1 - t) + 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(nx, ny);
    g.stroke();
    [x, y] = [nx, ny];
    a += (rnd() - 0.5) * 0.34;
  }
}

/** A stalk from (x, y), `len` long the way `a`, bowed by `bow`. */
function paintStalk(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, bow: number, wide: number, light: number, turns: number): void {
  g.strokeStyle = brackenInk(light, 1, turns);
  g.lineWidth = wide;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 - Math.sin(a) * bow, y + Math.sin(a) * len * 0.5 + Math.cos(a) * bow, x + Math.cos(a) * len, y + Math.sin(a) * len);
  g.stroke();
}

/** Paints the bracken's page (`BRACKEN_PAGE`), from a stream of its own, so it is the same every load. */
function drawBrackenPage(g: CanvasRenderingContext2D, w: number, h: number): void {
  const rnd = streamFor('bracken page');
  const { cell: W, gutter } = BRACKEN_PAGE;
  const inside = (col: number, row: number, draw: () => void): void => { // y up from the cell's own foot; row 0 is the living one, at the top
    g.save();
    g.beginPath();
    g.rect(col * W + gutter, row * W + gutter, W - 2 * gutter, W - 2 * gutter);
    g.clip();
    g.transform(1, 0, 0, -1, col * W, (row + 1) * W);
    draw();
    g.restore();
  };
  g.clearRect(0, 0, w, h);
  g.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    if (k < 2) inside(k, 0, () => paintFrond(g, rnd, W));
    else {
      inside(k, 0, () => { // a spray of smaller ones side by side, each behind the next and at its own length, all inside the cell or a card would show its straight side
        for (const [x, tilt, size, light] of [[0.3, 0.13, 0.5, 0.55], [0.7, -0.12, 0.52, 0.6], [0.5, 0.03, 0.66, 0.72], [0.28, 0.2, 0.44, 0.86], [0.72, -0.2, 0.44, 0.9], [0.48, -0.06, 0.52, 1]]) {
          g.save();
          g.translate(W * x, 4);
          g.rotate(tilt);
          g.scale(size, size * 1.35);
          g.translate(-W / 2, 0);
          paintFrond(g, rnd, W, light);
          g.restore();
        }
      });
    }
    inside(k, 1, () => { // three together, the ones behind in the shade, with a bent stalk or two: a piece of the mat
      paintDeadFrond(g, rnd, W * 0.2, 60, 0.95, W * 0.72, 0.42);
      paintDeadFrond(g, rnd, W * 0.82, 50, 2.1, W * 0.72, 0.55);
      for (let i = 0; i < 2; i++) paintStalk(g, rnd() * W, 20 + rnd() * 90, 0.3 + rnd() * 2.5, 120 + rnd() * 160, (rnd() - 0.5) * 130, 3 + rnd() * 2, 0.5 + rnd() * 0.35, 0.9);
      paintDeadFrond(g, rnd, W * 0.5, 14, 1.57 + (rnd() - 0.5) * 0.2, W * 0.9, 0.92);
    });
  }
  inside(3, 0, () => { // below the fronds: the shade, the stalks going down into it, and last year's litter round their feet
    for (let i = 0; i < 30; i++) { // thick at the top of it and thinning to nothing at its sides and foot, so no card's edge shows
      const out = (rnd() + rnd() - 1) * 0.86;
      paintPinna(g, rnd, W * (0.5 + out / 2), W * (0.3 + 0.3 * Math.abs(out) + (0.62 - 0.3 * Math.abs(out)) * rnd()), rnd() * TAU, 60 + rnd() * 70, 34, 0.36 + rnd() * 0.3);
    }
    for (let i = 0; i < 9; i++) paintStalk(g, W * (0.06 + (0.88 * (i + rnd())) / 9), 4 + rnd() * 14, 1.57 + (rnd() - 0.5) * 0.45, W * (0.7 + rnd() * 0.25), (rnd() - 0.5) * 60, 4 + rnd() * 3.5, 0.5 + rnd() * 0.4, 0.35);
    for (let i = 0; i < 9; i++) paintDeadFrond(g, rnd, W * (0.24 + rnd() * 0.52), 56 + rnd() * 50, rnd() * TAU, 45 + rnd() * 40, 0.3 + rnd() * 0.25);
  });
  inside(3, 1, () => { // and the litter the mat lies on: a third of a low heap, its middle at the cell's corner and only its outer edge torn
    const edge = (along: number): number => W * (0.5 + 0.06 * Math.sin(along * 0.031) + 0.05 * Math.sin(along * 0.083 + 1) + 0.12 * rnd());
    g.fillStyle = brackenInk(0.3, 0, 0.95);
    g.beginPath();
    g.moveTo(0, 0);
    for (let d = 0; d <= W * 0.46; d += 9) g.lineTo(edge(d), d);
    for (let d = W * 0.46; d >= 0; d -= 9) g.lineTo(d, edge(d + 300));
    g.fill();
    for (let i = 0; i < 150; i++) paintDeadFrond(g, rnd, W * 0.66 * rnd(), W * 0.66 * rnd(), rnd() * TAU, 60 + rnd() * 80, 0.44 + 0.55 * (i / 150) * (0.4 + rnd() * 0.6)); // from the shade up
    for (let i = 0; i < 12; i++) paintStalk(g, rnd() * W * 0.7, rnd() * W * 0.7, rnd() * Math.PI, 90 + rnd() * 170, (rnd() - 0.5) * 90, 3 + rnd() * 3, 0.55 + rnd() * 0.4, 0.95);
  });
}

let brackenPage: THREE.CanvasTexture | null = null;
/** The bracken's page, made on first use, its numbers carrying how much of each texel is painted, as the heather's does. */
function brackenAtlas(): THREE.CanvasTexture {
  if (!brackenPage) {
    brackenPage = canvasTexture(BRACKEN_PAGE.w, BRACKEN_PAGE.h, drawBrackenPage);
    brackenPage.colorSpace = THREE.NoColorSpace;
    brackenPage.premultiplyAlpha = true;
    brackenPage.anisotropy = 4; // its fronds are mostly seen from low over them
    brackenPage.wrapS = brackenPage.wrapT = THREE.ClampToEdgeWrapping;
  }
  return brackenPage;
}

/** How bracken stands on a day (`brackenStands` in moorCover.ts): `grown` of its full height, `fallen` how much of it is down in the mat, and `turned` how many of its fronds have gone over, each 0 to 1. */
export interface BrackenStand { grown: number; fallen: number; turned: number }
/** How far `y` up a patch stands that its place sizes `tall`, so a bed's top is level by a hand or two: the sizes dealt run from a half to one and a half. */
export const brackenHeight = (y: number, tall: number): number => y * Math.sqrt(tall);
/** How far down a frond has come, 0 standing to 1 in the mat: `turn` (0 to 1) is its own, so they go over one at a time. */
export const brackenDown = (turn: number, fallen: number): number => { const t = Math.max(0, Math.min(1, (fallen - turn * 0.8) / 0.2)); return t * t * (3 - 2 * t); };

/** The bracken's one material, which every bed on the farm shares, and what dresses it for a day. */
export interface BrackenMaterial extends THREE.MeshLambertMaterial { userData: { stand: { value: THREE.Vector3 }, reach: { value: { readonly value: number } } } & Record<string, unknown> }
let brackenShared: BrackenMaterial | null = null;
/** Dresses every bed of bracken for a day: its colour and how it stands. */
export function dressBracken(colour: number, { grown, fallen, turned }: BrackenStand): void {
  const mat = brackenMaterial();
  mat.color.setHex(colour);
  mat.userData.stand.value.set(grown, fallen, turned);
}
/**
 * The bracken's material (#2210), one for the Moor's beds and the hill's, so both follow the date. The day's colour is the living fronds' until they turn and the dead ones' after;
 * a frond turns through yellow to brown in its own time, then comes down from `position` to where it lies in the mat (`fallen`) and changes to its dead picture. An instance's
 * colour is [how light it is, the ground's rise a metre along x, and along z], as the heather's is. `reach`, given once by who draws it, is how far out the beds are drawn, m.
 */
export function brackenMaterial(reach?: { readonly value: number }): BrackenMaterial {
  if (brackenShared) {
    if (reach) brackenShared.userData.reach.value = reach;
    return brackenShared;
  }
  const page = typeof document !== 'undefined';
  const stand = { value: new THREE.Vector3(1, 0, 0) };
  const far = { value: reach ?? { value: 75 } };
  const mat = litFromAbove(new THREE.MeshLambertMaterial({ map: page ? brackenAtlas() : null, color: '#62933f', vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  const prior = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer): void => {
    prior.call(mat, shader, renderer);
    shader.uniforms.uBracken = stand;
    shader.uniforms.uBrackenReach = { get value() { return far.value.value; } };
    shader.vertexShader = `uniform vec3 uBracken;\nuniform float uBrackenReach;\nattribute vec4 fallen;\nvarying vec2 vFrond;\n${shader.vertexShader}`
      .replace('#include <color_vertex>', `vColor = vec4(color.rgb, 1.0);
#ifdef USE_INSTANCING_COLOR
  vColor.r *= 0.5 + 0.5 * instanceColor.r;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  float brackenDown = clamp((uBracken.y - fallen.w * 0.8) / 0.2, 0.0, 1.0);
  brackenDown *= brackenDown * (3.0 - 2.0 * brackenDown);
  transformed = mix(transformed * vec3(0.5 + 0.5 * uBracken.x, uBracken.x, 0.5 + 0.5 * uBracken.x), fallen.xyz, brackenDown);
  vFrond = vec2(fallen.w, step(0.5, brackenDown));
  vColor.rgb *= mix(1.0, (0.62 + 0.38 * smoothstep(0.02, 0.24, fallen.y)) / color.r, brackenDown); // down in the mat its light goes by how high it lies there
#ifdef USE_MAP
  vMapUv.y -= 0.5 * vFrond.y;
#endif
#ifdef USE_INSTANCING
  float brackenTall = length(instanceMatrix[1].xyz);
  transformed.y /= sqrt(brackenTall);
  vec2 brackenAt = instanceMatrix[3].xz;
  float brackenHash = fract(52.9829 * fract(dot(fract(brackenAt * 0.731), vec2(0.6711, 0.5837))));
  float brackenFar = distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz, cameraPosition) * 75.0 / uBrackenReach;
  float brackenOut = 42.0 + 24.0 * brackenHash; // one by one over the last of the draw distance, so no line shows where they end
  transformed *= 1.0 - smoothstep(brackenOut, brackenOut + 9.0, brackenFar);
  vFrond.x = fract(vFrond.x + brackenHash);
#ifdef USE_INSTANCING_COLOR
  transformed.y += dot((mat3(instanceMatrix) * transformed).xz, instanceColor.gb) / brackenTall;
#endif
#endif`);
    shader.fragmentShader = `uniform vec3 uBracken;\nvarying vec2 vFrond;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 frond = texture2D(map, vMapUv);
  vec3 frondIs = frond.rgb / max(frond.a, 0.01); // light, rib, how soon it turns
  vec2 frondTexel = vMapUv * vec2(textureSize(map, 0));
  float frondMip = max(0.0, 0.5 * log2(max(dot(dFdx(frondTexel), dFdx(frondTexel)), dot(dFdy(frondTexel), dFdy(frondTexel)))));
  vec3 frondLive = mix(diffuseColor.rgb, vec3(0.15, 0.31, 0.05), uBracken.z) * mix(vec3(0.72, 0.8, 0.78), vec3(1.2, 1.02, 0.95), vFrond.x);
  vec3 frondDead = mix(vec3(0.26, 0.135, 0.05), diffuseColor.rgb, uBracken.z) * mix(vec3(0.8, 0.62, 0.56), vec3(1.32, 1.24, 1.12), fract(vFrond.x * 7.3));
  float frondGone = max(clamp(uBracken.z * 2.3 - 1.1 * fract(vFrond.x * 3.7) + 1.5 * frondIs.b - 1.2, 0.0, 1.0) * step(0.001, uBracken.z), max(vFrond.y, smoothstep(0.85, 0.95, frondIs.b)));
  vec3 frondCol = mix(mix(frondLive, vec3(0.5, 0.33, 0.045), smoothstep(0.0, 0.5, frondGone)), frondDead, smoothstep(0.45, 1.0, frondGone));
  frondCol = mix(frondCol, frondCol * vec3(1.3, 1.12, 0.9), frondIs.g);
  diffuseColor = vec4(frondCol * frondIs.r * 1.25, frond.a * mix(1.0, 0.72, min(1.0, frondMip * 0.5))); // in the smaller mipmaps the gaps between its branches would close and leave one solid leaf
#endif`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.r;');
  };
  mat.customProgramCacheKey = (): string => 'bracken';
  snowPlant(fadesEdgeOn(mat), 2.6);
  brackenShared = Object.assign(mat, { userData: { ...mat.userData, stand, reach: far } });
  return brackenShared;
}

/** An instance's colour as `brackenMaterial` reads it, not a colour but [how light it is, the ground's rise a metre along x, and along z]. */
export const onSlope = (light: number, heightAt: (x: number, z: number) => number, x: number, z: number): THREE.Color =>
  new THREE.Color(light, (heightAt(x + 1, z) - heightAt(x - 1, z)) / 2, (heightAt(x, z + 1) - heightAt(x, z - 1)) / 2);
/** The draws the old plant of bracken took from the Moor's and the hill's streams for its four fronds. */
export const OLD_BRACKEN_DRAWS = 12;

/** How tall a patch of bracken stands at midsummer and how deep its mat lies in winter, m, before its instance scales it. */
export const BRACKEN_TOP = { standing: 0.95, fallen: 0.32 } as const;

/**
 * A patch of a bracken bed (#2210), not one plant: twelve whole fronds, each a broad triangle on a card of its own held out near flat and arching over at the tip, over three
 * cards of stalks standing in the shade, and sprays of smaller ones: nine lapping round the rim, leaning out and down to the ground, and two in the middle. At most 64 triangles, as the plant it takes the place of was. `fallen` is where each corner lies when
 * the bed has gone down, and in its fourth number when that frond goes (0 first to 1 last). About 4 m across, so neighbouring patches run into one bed.
 */
export function brackenModel(random: Random): THREE.BufferGeometry {
  const [FRONDS, RIM, FILL, UNDER] = [12, 9, 2, 3];
  const { w, h, cell: W, gutter } = BRACKEN_PAGE;
  const pos: number[] = [];
  const down: number[] = [];
  const uv: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const spot = (col: number, x: number, y: number): [number, number] => [(col * W + gutter + x * (W - 2 * gutter)) / w, 1 - (W - gutter - y * (W - 2 * gutter)) / h];
  type Corner = [THREE.Vector3, number, number]; // where, and where on its picture (0 to 1 each way)
  /** A frond's five corners: its foot at `foot`, out the way `way`, rising `up` for its first half and turning to `over` for the rest, tipped sideways by `roll`. */
  const frond = (foot: THREE.Vector3, way: number, len: number, up: number, over: number, roll: number): Corner[] => {
    const along = (rise: number): THREE.Vector3 => new THREE.Vector3(Math.cos(way) * Math.cos(rise), Math.sin(rise), Math.sin(way) * Math.cos(rise));
    const side = new THREE.Vector3(-Math.sin(way), 0, Math.cos(way)).applyAxisAngle(along(up), roll).multiplyScalar(len * 0.5);
    const mid = foot.clone().addScaledVector(along(up), len * 0.52);
    const tip = mid.clone().addScaledVector(along(over), len * 0.48);
    return [[foot.clone().sub(side), 0, 0], [foot.clone().add(side), 1, 0], [mid.clone().addScaledVector(side, 0.64), 0.82, 0.52], [mid.clone().addScaledVector(side, -0.64), 0.18, 0.52], [tip, 0.5, 1]];
  };
  const put = (col: number, stood: Corner[], lies: Corner[], tris: readonly (readonly number[])[], goes: number, shade: (y: number) => number): void => {
    const lit = stood.map(() => new THREE.Vector3(0, 0.55, 0)); // its own face, leaned up and smoothed over the bend: each catches the light its own way and none goes black
    for (const tri of tris) {
      const [a, b, c] = tri.map((i) => stood[i][0]);
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (col < 3) for (const i of tri) lit[i].addScaledVector(n, n.y < 0 ? -1 : 1); // (the stalks, which lie as one heap of litter in winter, straight from above, or a seam would show in it)
    }
    for (const tri of tris) {
      for (const i of tri) {
        const [at, u, v] = stood[i];
        const n = lit[i].clone().normalize();
        pos.push(at.x, at.y, at.z);
        down.push(lies[i][0].x, lies[i][0].y, lies[i][0].z, goes);
        uv.push(...spot(col, u, v));
        normals.push(n.x, n.y, n.z);
        const s = shade(at.y);
        colors.push(s, s, s);
      }
    }
  };
  const turn = random() * TAU;
  const flat = (foot: THREE.Vector3, half: THREE.Vector3, up: THREE.Vector3): Corner[] => [[foot.clone().sub(half), 0, 0], [foot.clone().add(half), 1, 0], [foot.clone().add(half).add(up), 1, 1], [foot.clone().sub(half).add(up), 0, 1]];
  const QUAD = [[0, 1, 2], [0, 2, 3]] as const;
  const upright = (y: number): number => 0.34 + 0.7 * Math.min(1, Math.max(0, y) / 0.85); // in the shade low down
  const HEAP = { high: 0.27, reach: 1.45 };
  const fall = random() * TAU;
  const heapAt = (v: THREE.Vector3): number => HEAP.high * Math.max(0, 1 - Math.hypot(v.x, v.z) / HEAP.reach);
  for (let i = 0; i < UNDER; i++) {
    const way = turn + ((i + random() * 0.5) / UNDER) * TAU;
    const foot = new THREE.Vector3(Math.cos(way) * 0.45, -0.03, Math.sin(way) * 0.45);
    const half = new THREE.Vector3(-Math.sin(way + 0.5), 0, Math.cos(way + 0.5)).multiplyScalar(0.6);
    const rim = (k: number): THREE.Vector3 => new THREE.Vector3(Math.cos(fall + (k * TAU) / 6), 0, Math.sin(fall + (k * TAU) / 6)).multiplyScalar(HEAP.reach).setY(0.01); // (no lower, or the ground cuts it off along a straight line short of its torn edge)
    const heap: Corner[] = [[new THREE.Vector3(0, HEAP.high, 0), 0, 0], [rim(i * 2), 1, 0], [rim(i * 2 + 1), 1, 1], [rim(i * 2 + 2), 0, 1]]; // down, the three close up into one low heap of litter
    put(3, flat(foot, half, new THREE.Vector3((random() - 0.5) * 0.2, 0.6, (random() - 0.5) * 0.2)), heap, QUAD, 0.4, (y) => (y > 0.3 ? 0.8 : 0.55));
  }
  for (let i = 0; i < RIM + FILL; i++) { // sprays: round the rim their feet are up under the canopy and their tips down on the ground
    const rim = i < RIM;
    const way = turn + ((i + random() * 0.4) / RIM) * TAU;
    const faces = rim ? way + (random() - 0.5) * 0.5 : random() * TAU;
    const [out, side] = [new THREE.Vector3(Math.cos(faces), 0, Math.sin(faces)), new THREE.Vector3(-Math.sin(faces), (random() - 0.5) * 0.35, Math.cos(faces))];
    const foot = new THREE.Vector3(Math.cos(way), 0, Math.sin(way)).multiplyScalar(rim ? 0.95 + random() * 0.15 : 0.3);
    const sort = i % 3; // round the rim a third lie down to the ground, a third lean out over it and a third are short and held out flatter, so it has bays and no hem
    const high = !rim ? 0.4 : [0.42, 0.46, 0.36][sort] + random() * 0.14;
    const half = side.clone().multiplyScalar(rim ? 0.58 + random() * 0.12 : 0.6);
    const run = !rim ? 0.9 : [0.85, 0.95, 0.55][sort] + random() * 0.25;
    const drop = [-high - 0.03, -high * 0.6, -high * 0.35 - 0.05][sort];
    const stood = flat(foot.clone().addScaledVector(out, rim ? 0 : -0.5).setY(high), half, out.clone().multiplyScalar(run).setY(rim ? drop : 0.25));
    const hump = heapAt(foot) + 0.07 + random() * 0.1;
    const lies = flat(foot.clone().addScaledVector(out, rim ? -0.05 : -0.5).setY(hump), half.clone().setY(half.y * 0.5), out.clone().multiplyScalar(run * 0.95).setY(rim ? -hump - 0.02 : (random() - 0.5) * 0.2));
    put(2, stood, lies, QUAD, random(), upright);
  }
  for (let i = 0; i < FRONDS; i++) {
    const way = i * 2.39996 + turn;
    const out = 1.02 * Math.sqrt((i + 0.5) / FRONDS);
    const len = 0.64 + 0.42 * ((i * 0.618 + 0.3) % 1);
    const faces = i % 3 ? way + (random() - 0.5) * 2 : random() * TAU;
    const at = new THREE.Vector3(Math.cos(way) * out, 0, Math.sin(way) * out);
    const back = new THREE.Vector3(Math.cos(faces), 0, Math.sin(faces)).multiplyScalar(-len * 0.45); // over its foot, not all to one side of it
    const up = 0.08 + random() * 0.5;
    const stood = frond(at.clone().add(back).setY(0.4 + 0.34 * ((i * 0.382) % 1)), faces, len, up, up - 0.3 - random() * 0.35, (random() - 0.5) * 1.1);
    const lay = faces + (random() - 0.5) * 1.4;
    const arch = 0.1 + random() * 0.35; // humped over what is under it, its foot and its tip down
    const lies = frond(at.clone().add(back).setY(heapAt(at) * 0.8 + 0.03 + random() * 0.05), lay, len * 0.95, arch, -arch - random() * 0.3, (random() - 0.5) * 0.8);
    put(i % 2, stood, lies, [[0, 1, 2], [0, 2, 3], [3, 2, 4]], random(), upright);
  }
  const level = (list: number[], size: number, top: number, least: number): void => { // the highest at `top`, and none down in the ground
    let most = 0;
    for (let i = 1; i < list.length; i += size) most = Math.max(most, list[i]);
    for (let i = 1; i < list.length; i += size) list[i] = Math.max(least, list[i] > 0 ? (list[i] * top) / most : list[i]);
  };
  level(pos, 3, BRACKEN_TOP.standing, -0.03);
  level(down, 4, BRACKEN_TOP.fallen, -0.03);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('fallen', new THREE.Float32BufferAttribute(down, 4));
  return geo;
}

/** The gorse's page in pixels (#2114), four cells by two, each 6 px clear of its edge: two sprays in flower, the same two out of it beside them, then the mass round its foot, the shade inside it and the grass at its edge. */
const GORSE_PAGE = { w: 2048, h: 1024, cell: 512, gutter: 6 } as const;
/** Which picture a card of gorse is cut from, as [column, row] on its page. The material takes a spray that isn't in flower from the next column along. */
const GORSE_CELLS = { spray: [0, 0], tuft: [0, 1], foot: [2, 0], shade: [2, 1], grass: [3, 0] } as const;
type GorseCell = keyof typeof GORSE_CELLS;

/** One shoot of gorse from (x, y) the way `a` (radians from straight up): a stem closely set with stiff spines, dark at its foot and light at its tip, `flowers` of them in bunches up it, or dead and brown. */
function paintGorseShoot(g: CanvasRenderingContext2D, rnd: Random, x: number, y: number, a: number, len: number, light: number, { flowers = 0, dead = false }: { flowers?: number, dead?: boolean } = {}): void {
  const bend = -a * 0.25; // turning up as it goes
  const at = (t: number): [number, number, number] => { const b = a + bend * t; return [x + Math.sin(a + bend * t * 0.5) * len * t, y - Math.cos(a + bend * t * 0.5) * len * t, b]; };
  const ink = (t: number, k = 1): string => {
    const v = light * (0.42 + 0.72 * t) * k;
    const [r, gr, b] = dead ? [128, 98, 66] : [88 + 30 * t, 104 + 24 * t, 58];
    return `rgb(${[r, gr, b].map((c) => Math.round(Math.min(255, c * v))).join(',')})`;
  };
  const n = Math.round(len / 1.35);
  for (let i = 0; i < n; i++) {
    const t = (i + rnd()) / n;
    const [px, py, b] = at(t);
    const way = b + (rnd() < 0.5 ? 1 : -1) * (0.1 + rnd() * 1.2); // all round the shoot, so no two alike and no herringbone
    const long = (8 + rnd() * 9) * (1.15 - 0.45 * t);
    const [s, c, half] = [Math.sin(way), Math.cos(way), 0.8 + rnd() * 0.7]; // a thorn, coming to a point
    g.fillStyle = ink(t, 0.8 + rnd() * 0.45);
    g.beginPath();
    g.moveTo(px - c * half, py - s * half);
    g.lineTo(px + s * long, py - c * long);
    g.lineTo(px + c * half, py + s * half);
    g.fill();
  }
  const own = seeded(Math.round(x * 31 + y * 17)); // not the shoot's own stream, so the same shoots can be painted without them
  for (let i = own() * 4; i < flowers; i++) {
    const [px, py] = at(0.4 + 0.5 * own());
    const [fx, fy, k] = [px + (own() - 0.5) * 14, py + (own() - 0.5) * 7, 0.62 + 0.42 * own()];
    const lie = own() * TAU;
    const petal = (fill: string, turn: number, r: number, wide: number): void => {
      g.fillStyle = fill;
      g.beginPath();
      g.ellipse(fx + Math.sin(lie + turn) * r * 0.7, fy - Math.cos(lie + turn) * r * 0.7, r * wide, r, lie + turn, 0, TAU);
      g.fill();
    };
    petal('rgb(168,104,0)', 0, 5 * k, 0.9); // the shade under it, its two wings, and the keel between them
    petal('rgb(240,178,0)', -0.75, 4.4 * k, 0.5);
    petal('rgb(252,204,24)', 0.75, 4.4 * k, 0.5);
    petal('rgb(206,140,0)', 0, 3 * k, 0.28);
  }
}

/** Paints the gorse's page: each cell its foot at the bottom middle, clear round it, in its own colours. */
function drawGorsePage(g: CanvasRenderingContext2D): void {
  let rnd = streamFor('gorsePage');
  const { w, h, cell: W, gutter } = GORSE_PAGE;
  g.clearRect(0, 0, w, h);
  g.lineCap = 'round';
  const inside = (cell: GorseCell, draw: () => void, along = 0): void => {
    const [col, row] = [GORSE_CELLS[cell][0] + along, GORSE_CELLS[cell][1]];
    g.save();
    g.beginPath();
    g.rect(col * W + gutter, row * W + gutter, W - 2 * gutter, W - 2 * gutter);
    g.clip();
    g.translate(col * W, row * W);
    draw();
    g.restore();
  };
  /** Shoots over a shape, from its top down so each stands in front of the feet of those above it: `half` is the shape's half-width at a height up the cell, 0 to 1. */
  const mass = (count: number, low: number, high: number, half: (up: number) => number, light: readonly [number, number], flowers: number, deadShare: number): void => {
    const feet = Array.from({ length: count }, () => { const up = low + (high - low) * rnd(); return { up, x: (rnd() * 2 - 1) * half(up) }; }).sort((a, b) => b.up - a.up);
    for (const { up, x } of feet) {
      const [dead, out] = [rnd() < deadShare, rnd() < flowers];
      const k = light[0] + (light[1] - light[0]) * rnd();
      paintGorseShoot(g, rnd, W * (0.5 + x), W * (1 - up), x * 1.9 + (rnd() - 0.5) * 0.7, W * (0.12 + rnd() * 0.1), k, { dead, flowers: !dead && out ? 13 : 0 });
    }
  };
  const fan = (wide: number) => (up: number): number => wide * Math.sin(Math.PI * Math.min(1, 0.12 + up * 0.95)) ** 0.7;
  for (const flowers of [1, 0]) { // the same shoots, with their flowers and without
    rnd = streamFor('gorseSprays');
    inside('spray', () => {
      mass(60, 0.07, 0.7, fan(0.33), [0.4, 0.62], 0, 0.15); // behind, in the shade of the rest
      mass(110, 0.06, 0.78, fan(0.34), [0.75, 1.12], 0.48 * flowers, 0.05);
    }, 1 - flowers);
    inside('tuft', () => {
      mass(70, 0.07, 0.6, fan(0.38), [0.4, 0.62], 0, 0.15);
      mass(120, 0.06, 0.72, fan(0.38), [0.72, 1.15], 0.42 * flowers, 0.06);
    }, 1 - flowers);
  }
  inside('foot', () => { // as wide at the ground as above it: old brown wood low down, green over it, and the grazed grass growing into it
    const wide = (up: number): number => 0.47 - 0.25 * Math.max(0, up - 0.45);
    for (let i = 0; i < 900; i++) { // the litter and the dead spines under it
      const up = 0.34 * rnd();
      paintGorseShoot(g, rnd, W * (0.5 + (rnd() + rnd() - 1) * 0.47 * (0.75 + 0.25 * Math.sin(up * 40))), W * (1 - up), (rnd() - 0.5) * 2.4, 26 + rnd() * 24, 0.3 + rnd() * 0.35, { dead: rnd() < 0.7 });
    }
    mass(70, 0.2, 0.68, wide, [0.4, 0.6], 0, 0.2);
    mass(130, 0.2, 0.74, wide, [0.7, 1.08], 0.07, 0.1);
    for (let i = 0; i < 560; i++) { // grass, in tufts, most of it bitten short
      const x = W * (0.06 + 0.88 * rnd());
      const tuft = Math.max(0, 0.5 + 0.35 * Math.sin(x * 0.041 + 1) + 0.35 * Math.sin(x * 0.103));
      if (rnd() > 0.35 + tuft) continue;
      const from = W * (0.02 + 0.16 * rnd());
      const top = W * (0.19 + 0.13 * tuft * rnd() + (rnd() < 0.08 ? 0.09 * rnd() : 0));
      const k = 0.5 + rnd() * 0.55;
      g.strokeStyle = `rgb(${Math.round((rnd() < 0.15 ? 150 : 106) * k)},${Math.round(132 * k)},${Math.round(58 * k)})`;
      g.lineWidth = 1.4 + rnd() * 1.2;
      g.beginPath();
      g.moveTo(x, W - from);
      g.quadraticCurveTo(x + (rnd() - 0.5) * 10, W - (from + top) / 2, x + (rnd() - 0.5) * 64, W - Math.max(from + 10, top));
      g.stroke();
    }
  });
  inside('grass', () => { // tufts of it, a few blades let grow, dense at the foot and nothing there cut off along a line
    for (let i = 0; i < 620; i++) {
      const [tuft, long] = [Math.floor(rnd() * 7), rnd()];
      const x = W * (0.16 + 0.112 * tuft + 0.03 * Math.sin(tuft * 5)) + (rnd() + rnd() - 1) * W * 0.055;
      const from = W * (0.02 + 0.1 * rnd());
      const top = from + W * (0.1 + (0.08 + 0.26 * ((tuft * 0.618) % 1)) * rnd() + (long < 0.05 ? 0.3 * rnd() : 0));
      const k = (0.44 + 0.42 * (i / 620)) * (0.8 + rnd() * 0.35);
      g.strokeStyle = `rgb(${Math.round((rnd() < 0.14 ? 176 : 124) * k)},${Math.round(148 * k)},${Math.round(70 * k)})`;
      g.lineWidth = 1.8 + rnd() * 1.8;
      const lean = (rnd() - 0.5) * 90;
      g.beginPath();
      g.moveTo(x, W - from);
      g.quadraticCurveTo(x + lean * 0.2, W - (from + top) * 0.55, x + lean, W - top);
      g.stroke();
    }
  });
  inside('shade', () => {
    for (let i = 0; i < 16; i++) { // the old stems
      const x = W * (0.5 + (rnd() - 0.5) * 0.5);
      g.strokeStyle = `rgb(${Math.round(92 + rnd() * 30)},${Math.round(74 + rnd() * 22)},${Math.round(54 + rnd() * 16)})`;
      g.lineWidth = 4 + rnd() * 6;
      g.beginPath();
      g.moveTo(x, W);
      g.quadraticCurveTo(x + (rnd() - 0.5) * 60, W * 0.6, W * (0.5 + (x / W - 0.5) * 1.6), W * (0.2 + rnd() * 0.25));
      g.stroke();
    }
    mass(300, 0, 0.82, (up) => 0.46 - 0.3 * Math.max(0, up - 0.45), [0.5, 0.85], 0, 0.28);
  });
}

let gorsePage: THREE.CanvasTexture | null = null;
/** The gorse's page, made on first use, its colours carrying how much of each texel is painted, as the heather's numbers do: clear black mixed into a spine's edge is what made the cards go dark far off. */
function gorseAtlas(): THREE.CanvasTexture {
  if (!gorsePage) {
    gorsePage = canvasTexture(GORSE_PAGE.w, GORSE_PAGE.h, drawGorsePage);
    gorsePage.colorSpace = THREE.NoColorSpace; // turned to light in the shader, once the paint is taken apart from how much of it there is
    gorsePage.premultiplyAlpha = true;
    gorsePage.anisotropy = 4;
    gorsePage.wrapS = gorsePage.wrapT = THREE.ClampToEdgeWrapping;
  }
  return gorsePage;
}

/** Whether a spray of gorse is in flower: by how far it faces `south` (-1 to 1, in the world and not in the model), how high `up` the clump it is (0 to 1), its `own` chance and its `clump`'s (0 to 1). `gorseMaterial` has the same sum. */
export const GORSE_BLOOM = { base: 0.3, south: 0.4, up: 0.1, clump: 0.6 } as const;
export const gorseBloom = (south: number, up: number, own: number, clump = 0.5): boolean => own < GORSE_BLOOM.base + GORSE_BLOOM.south * south + GORSE_BLOOM.up * up + GORSE_BLOOM.clump * (clump - 0.5);

let gorseShared: THREE.MeshLambertMaterial | null = null;
/**
 * The gorse's one material (#2114). A corner's colour is [how light it is, its spray's own chance of flowering, how high its spray stands], and blue is -1 on what never flowers. Each spray flowers by how far
 * it faces south where its clump stands, so a clump keeps whatever turn it was dealt. Each clump has a little of its own colour, by where it stands.
 */
export function gorseMaterial(): THREE.MeshLambertMaterial {
  if (gorseShared) return gorseShared;
  const page = typeof document !== 'undefined';
  const mat = litFromAbove(new THREE.MeshLambertMaterial({ map: page ? gorseAtlas() : null, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  const prior = mat.onBeforeCompile;
  const B = GORSE_BLOOM;
  mat.onBeforeCompile = (shader, renderer): void => {
    prior.call(mat, shader, renderer);
    shader.vertexShader = `varying vec2 vGorse;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
  vec3 gorseWay = vec3(normal.x, 0.0, normal.z);
  float gorseOwn = 0.5;
#ifdef USE_INSTANCING
  gorseWay = instanceMatrix[0].xyz * (gorseWay.x / length(instanceMatrix[0].xz)) + instanceMatrix[2].xyz * (gorseWay.z / length(instanceMatrix[2].xz));
  gorseOwn = fract(52.9829 * fract(dot(fract(instanceMatrix[3].xz * 0.731), vec2(0.6711, 0.5837))));
#endif
  float gorseSouth = gorseWay.z / max(length(gorseWay.xz), 0.05);
  vGorse = vec2(color.r, gorseOwn);
#ifdef USE_MAP
  if (color.b >= 0.0 && color.g >= ${B.base.toFixed(3)} + ${B.south.toFixed(3)} * gorseSouth + ${B.up.toFixed(3)} * color.b + ${B.clump.toFixed(3)} * (gorseOwn - 0.5)) vMapUv.x += ${(GORSE_PAGE.cell / GORSE_PAGE.w).toFixed(5)}; // not in flower
#endif`);
    shader.fragmentShader = `varying vec2 vGorse;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 gorse = texture2D(map, vMapUv);
  vec3 gorseIs = pow(gorse.rgb / max(gorse.a, 0.01), vec3(2.2));
  vec2 gorseTexel = vMapUv * vec2(textureSize(map, 0));
  float gorseMip = max(0.0, 0.5 * log2(max(dot(dFdx(gorseTexel), dFdx(gorseTexel)), dot(dFdy(gorseTexel), dFdy(gorseTexel)))));
  gorseIs *= mix(vec3(0.8, 0.94, 0.94), vec3(1.26, 1.06, 0.84), vGorse.y) * (1.15 + 0.15 * min(gorseMip, 4.0)); // far off the lit tips are lost among the shade between them
  diffuseColor = vec4(gorseIs, gorse.a * (1.0 + 0.12 * gorseMip));
#endif`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vGorse.x;');
  };
  mat.customProgramCacheKey = (): string => 'gorse';
  snowPlant(fadesEdgeOn(mat, undefined, [0.1, 0.4]), undefined, true); // (a spray turned nearly edge on draws its flowers out into streaks, and there are others behind it)
  gorseShared = mat;
  return gorseShared;
}

/** Triangles in a clump of gorse, at most (#2114). */
export const GORSE_CLUMP_TRIANGLES = 200;
/** The box a clump fills at scale 1, m: what the hill's old clump of seven lumps did, so what you bump into is still what you see. Its foot goes down into the ground to `foot`. */
export const GORSE_BOX = { minX: -0.8869807720184326, maxX: 0.9759248495101929, minZ: -1.0269381999969482, maxZ: 0.8790804147720337, top: 1.3162670135498047, foot: -0.22 } as const;
/** How a clump's hundred cards are shared out, in the order they are laid: the shade inside it, the mass round its foot, the grass at its edge, and the sprays over its billows. */
export const GORSE_CARDS = { shade: 12, foot: 18, grass: 10, sprays: 60 } as const;

/**
 * A clump of gorse (#2114), its foot at the origin: seven billows run together, each of spiny sprays standing up and out of it with their feet down in the dark. There is no solid heart: behind them stand
 * upright cards of old stems and shaded growth, and round the ground a ring of its lowest growth, as wide there as above, with the grass grown up into it. Fitted to `GORSE_BOX`. For `gorseMaterial`.
 */
export function gorseModel(random: Random): THREE.BufferGeometry {
  const [pos, uv, nrm, col]: [number[], number[], number[], number[]] = [[], [], [], []];
  const wobble = (k: number): THREE.Vector3 => new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(k);
  const UPWARD = new THREE.Vector3(0, 1, 0);
  /** A card from `foot` along `along`, facing as near `face` as it can, lit as what faces `out` is, its light from `dark` at its foot to `light` at its tip, and `high` how high it stands, 0 to 1, or -1 if it never flowers. */
  const card = (cell: GorseCell, foot: THREE.Vector3, along: THREE.Vector3, face: THREE.Vector3, len: number, wide: number, out: THREE.Vector3, [dark, light]: readonly [number, number], high = -1): void => {
    const side = new THREE.Vector3().crossVectors(along, face).normalize().multiplyScalar((random() < 0.5 ? -1 : 1) * wide / 2); // either way round, so two beside each other aren't the same picture
    const [c, r] = GORSE_CELLS[cell];
    const { w, h, cell: W, gutter } = GORSE_PAGE;
    const own = random();
    const n = new THREE.Vector3(out.x * 0.5, 0.45 + 0.5 * Math.max(0, out.y), out.z * 0.5).normalize();
    for (const [x, t] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const) {
      const p = foot.clone().addScaledVector(along, len * t).addScaledVector(side, x);
      pos.push(p.x, p.y, p.z);
      uv.push((c * W + gutter + ((x + 1) / 2) * (W - 2 * gutter)) / w, 1 - (r * W + gutter + (1 - t) * (W - 2 * gutter)) / h);
      nrm.push(n.x, n.y, n.z);
      col.push(t ? light : dark, own, high);
    }
  };
  const turn = random() * TAU;
  const around = (a: number, r: number, y = 0): THREE.Vector3 => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  for (let i = 0; i < GORSE_CARDS.shade; i++) { // four crossing in the middle, and the rest round them, each side on to you from somewhere
    const mid = i < 4;
    const a = turn + (mid ? (i / 4) * Math.PI : ((i - 4) / (GORSE_CARDS.shade - 4)) * TAU) + random() * 0.3;
    const out = around(a, 1);
    card('shade', around(a, mid ? 0.05 : 0.46, -0.16), UPWARD.clone().addScaledVector(out, mid ? 0 : 0.05).normalize(), out, mid ? 1.12 : 0.84, mid ? 1.05 : 0.8, out, [0.24, mid ? 0.46 : 0.4]);
  }
  for (let i = 0; i < GORSE_CARDS.foot; i++) {
    const a = turn + ((i + random() * 0.35) / GORSE_CARDS.foot) * TAU;
    const out = around(a, 1);
    const k = 0.7 + random() * 0.22;
    card('foot', around(a, 0.68 + random() * 0.15, -0.13), UPWARD.clone().addScaledVector(out, random() * 0.16).normalize(), around(a + (random() - 0.5) * 0.7, 1), 0.46 + random() * 0.3, 0.68, out, [k, k * 0.92]);
  }
  for (let i = 0; i < GORSE_CARDS.grass; i++) { // standing at its very edge, upright, as a card leant out over the turf is edge on to anyone stood there
    const a = turn + ((i + random() * 0.5) / GORSE_CARDS.grass) * TAU;
    const out = around(a, 1);
    card('grass', around(a, 0.8 + random() * 0.15, -0.05), UPWARD.clone().addScaledVector(out, random() * 0.15).normalize(), around(a + (random() - 0.5) * 0.6, 1), 0.26 + random() * 0.3, 0.6 + random() * 0.24, UPWARD, [0.95, 0.9]);
  }
  const lumps = [{ c: new THREE.Vector3(0.12, 0.58, -0.08), r: 0.58, h: 0.6 }, ...Array.from({ length: 6 }, (_, i) => {
    const r = 0.38 + random() * 0.1;
    return { c: around(turn + ((i + random() * 0.4) / 6) * TAU, 0.44 + random() * 0.14, 0.26 + random() * 0.46), r, h: r * (0.95 + random() * 0.15) };
  })];
  const within = (p: THREE.Vector3, l: { c: THREE.Vector3, r: number, h: number }): number => Math.hypot((p.x - l.c.x) / l.r, (p.y - l.c.y) / l.h, (p.z - l.c.z) / l.r);
  const laid: THREE.Vector3[] = [];
  const spot = (i: number): { out: THREE.Vector3, at: THREE.Vector3, gap: number } => { // somewhere on the outside of a billow, clear of the others and of the ground
    for (let tries = 0; ; tries++) {
      const l = lumps[i % 3 ? 1 + Math.floor(random() * 6) : 0] ?? lumps[0];
      const up = -0.45 + 1.45 * random();
      const out = around(random() * TAU, Math.sqrt(1 - up * up), up);
      const at = new THREE.Vector3(l.c.x + out.x * l.r, l.c.y + out.y * l.h, l.c.z + out.z * l.r);
      const gap = Math.min(...lumps.filter((o) => o !== l).map((o) => within(at, o))); // under 1, it is inside the next billow
      if ((gap > 0.8 && at.y > 0.16) || tries > 200) return { out, at, gap };
    }
  };
  for (let i = 0; i < GORSE_CARDS.sprays; i++) {
    let [best, far] = [spot(i), -1];
    for (let k = 0; k < 14; k++) { // the one of a few that is furthest from those there are, so no side is left bare
      const next = spot(i);
      const near = Math.min(...laid.map((p) => p.distanceTo(next.at)), 9);
      if (near > far) [best, far] = [next, near];
    }
    const { out, at, gap } = best;
    laid.push(at);
    const low = Math.max(0, 1 - at.y / 0.55); // near the ground they stand straighter and squarer, so none hangs a corner down over the turf
    const along = UPWARD.clone().multiplyScalar(0.72 + 0.5 * low).addScaledVector(out.clone().setY(Math.max(0, out.y)), 0.55 * (1 - 0.3 * low)).add(wobble(0.55 * (1 - 0.7 * low))).normalize();
    const face = out.clone().setY(out.y * (1 - low)).add(wobble(0.9 * (1 - 0.6 * low)));
    const len = 0.42 + random() * 0.16;
    at.y = Math.max(at.y, len * 0.9 * along.y - 0.06 + 0.1); // its foot no lower than the ground
    const light = (0.62 + 0.38 * Math.min(1, (gap - 0.8) / 0.5)) * (0.8 + 0.22 * Math.min(1, at.y)) * (0.9 + random() * 0.22); // in the shade where two billows meet
    card(i % 2 ? 'spray' : 'tuft', at.clone().addScaledVector(along, 0.1 - len), along, face, len, len * (1 + random() * 0.15), at.clone().setY(at.y * 0.8).normalize(), [light * 0.36, light], Math.min(1, at.y));
  }
  const most = (axis: number, sign: number): number => { let m = -Infinity; for (let i = axis; i < pos.length; i += 3) m = Math.max(m, pos[i] * sign); return m; };
  const [hiX, loX, hiY, hiZ, loZ] = [most(0, 1), most(0, -1), most(1, 1), most(2, 1), most(2, -1)];
  for (let i = 0; i < pos.length; i += 3) { // out to the box on each side, and no deeper than its foot
    pos[i] *= pos[i] > 0 ? GORSE_BOX.maxX / hiX : -GORSE_BOX.minX / loX;
    pos[i + 1] = Math.max(GORSE_BOX.foot, pos[i + 1] > 0 ? (pos[i + 1] * GORSE_BOX.top) / hiY : pos[i + 1]);
    pos[i + 2] *= pos[i + 2] > 0 ? GORSE_BOX.maxZ / hiZ : -GORSE_BOX.minZ / loZ;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** Leans a plant's matrix to the ground under it, in place, so its foot meets a bank all the way round: each part of it goes up or down with the slope over `reach` m, and nothing of it moves sideways or changes size or turn. */
export function leanToSlope(m: THREE.Matrix4, heightAt: (x: number, z: number) => number, reach: number): THREE.Matrix4 {
  const e = m.elements;
  const [x, z] = [e[12], e[14]];
  const [gx, gz] = [(heightAt(x + reach, z) - heightAt(x - reach, z)) / (2 * reach), (heightAt(x, z + reach) - heightAt(x, z - reach)) / (2 * reach)];
  for (const i of [0, 4, 8]) e[i + 1] += gx * e[i] + gz * e[i + 2];
  return m;
}

/** What bedding is planted in the village's tubs and window boxes (#1511), each a whole sprig from the side: three that stand up and one that hangs. */
export type BeddingKind = 'geranium' | 'marigold' | 'petunia' | 'daisy' | 'trail';
/** The bedding page's columns, across: the sprigs, then what they are planted in (a terracotta pot's clay, a half barrel's staves and hoops) and their soil. */
export const BEDDING_PAGE: Record<BeddingKind | 'clay' | 'staves' | 'soil', readonly [number, number]> = {
  geranium: [0, 160 / 1024], marigold: [160 / 1024, 320 / 1024], petunia: [320 / 1024, 480 / 1024], daisy: [480 / 1024, 640 / 1024], trail: [640 / 1024, 800 / 1024],
  clay: [800 / 1024, 880 / 1024], staves: [880 / 1024, 992 / 1024], soil: [992 / 1024, 1],
};
/** A bedding sprig's card, in metres. */
export const BEDDING_CARD = { w: 0.3, h: 0.36 } as const;
/** How far in from a column's edge its card or pot is cut, so its neighbour doesn't bleed in: the sprigs' gutter is clear, the pots' is their own paint. */
export const BEDDING_INSET = 5 / 1024;

/** A round, scalloped leaf (a pelargonium's) of radius `r`, with the darker ring it has. */
function roundLeaf(g: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, fill: string, light: string, ring: string): void {
  const edge = (k: number): Pt[] => Array.from({ length: 28 }, (_, i): Pt => {
    const a = turn + (i / 28) * TAU;
    const notch = 1 - 0.75 * Math.max(0, 1 - Math.abs(((i / 28 + 0.5) % 1) - 0.5) * 14); // the slit to its stalk
    const rr = r * k * notch * (1 + 0.06 * Math.cos(i * TAU / 4));
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85];
  });
  fillPts(g, edge(1), fill);
  fillPts(g, edge(0.86), light);
  fillPts(g, edge(0.62), ring);
  fillPts(g, edge(0.48), light);
}

/** A flower's stalk, from the middle of its plant up to its head at (x, y): thick enough to be seen from the path, where a true one is lost. */
function stalk(g: CanvasRenderingContext2D, x: number, y: number): void {
  const [x0, y0] = [x * 0.4, y * 0.3];
  band(g, bentLine(x0, y0, Math.atan2(y - y0, x - x0), Math.hypot(x - x0, y - y0), 0, 3), 0.008, 0.006, '#54743c');
}

/** The bedding sprigs, each on a card `BEDDING_CARD` in metres from the middle of its foot, y up. After the RHS's summer container bedding. */
const BEDDING_PAINT: Record<BeddingKind, (g: CanvasRenderingContext2D, rnd: () => number) => void> = {
  // A zonal pelargonium: a mound of round ringed leaves, and heads of red florets held over it on bare stalks.
  geranium: (g, rnd) => {
    for (let i = 0; i < 26; i++) {
      const f = i / 26;
      roundLeaf(g, (rnd() - 0.5) * 0.2, 0.02 + f * 0.17 * (0.7 + rnd() * 0.4), 0.026 + rnd() * 0.014, rnd() * TAU, ...pickOf<readonly [string, string, string]>(rnd, [['#2c4a22', '#35592a', '#24401c'], ['#3a5f2c', '#477038', '#2f4f24'], ['#446b33', '#52793f', '#375a2a']]));
    }
    for (const [hx, hy] of [[-0.085, 0.21], [0.09, 0.225], [-0.02, 0.3], [0.04, 0.25], [-0.055, 0.265]] as const) {
      band(g, bentLine(hx * 0.4, 0.1, Math.PI / 2 - hx * 2, hy - 0.1, 0, 4), 0.008, 0.006, '#5a7a40');
      for (let k = 0; k < 22; k++) {
        const a = rnd() * TAU;
        const r = Math.sqrt(rnd()) * 0.034;
        const x = hx + Math.cos(a) * r;
        const y = hy + Math.sin(a) * r * 0.8;
        const tone = pick(rnd, r > 0.026 ? ['#8e2a2a', '#9c3230'] : ['#ae3a36', '#bc4a42', '#a23432', '#c65c50']);
        for (let q = 0; q < 5; q++) dot(g, x + Math.cos(a + q * TAU / 5) * 0.0065, y + Math.sin(a + q * TAU / 5) * 0.0055, 0.0055, tone);
      }
    }
  },
  // French marigolds: ferny dark leaves and ruffled gold and orange heads at a few heights.
  marigold: (g, rnd) => {
    for (let i = 0; i < 34; i++) {
      const line = bentLine((rnd() - 0.5) * 0.12, 0, Math.PI / 2 + (rnd() - 0.5) * 1.7, 0.1 + rnd() * 0.12, 0.5, 6);
      band(g, line, 0.004, 0.002, '#3a5226');
      for (let t = 0.25; t <= 1; t += 0.15) for (const side of [-1, 1]) {
        const { p: [x, y], a } = sprigAt(line, t);
        const l = 0.022 + rnd() * 0.01;
        leaf(g, bentLine(x, y, a + side * 0.9, l, 0.3, 4), (u) => l * 0.2 * Math.sin(Math.PI * u), { fill: pick(rnd, ['#2c4a20', '#365826', '#426630']), light: pick(rnd, ['#44682f', '#507638']), rib: '#5a7c40' });
      }
    }
    for (const [x, y] of [[-0.1, 0.15], [0.095, 0.17], [-0.045, 0.215], [0.035, 0.24], [0.0, 0.16], [0.075, 0.105], [-0.085, 0.09]] as const) {
      stalk(g, x, y);
      const [outer, mid, inner] = pickOf(rnd, [['#a8702a', '#c88f34', '#d9ae4c'], ['#b08030', '#d0a040', '#dcbc62']] as const);
      const r = 0.026 + rnd() * 0.006;
      for (const [k, tone] of [[1, outer], [0.72, mid], [0.4, inner]] as const) for (let q = 0; q < 11; q++) dot(g, x + Math.cos((q / 11) * TAU + k) * r * k * 0.72, y + Math.sin((q / 11) * TAU + k) * r * k * 0.6, r * 0.32, q % 3 ? tone : mid);
      dot(g, x, y, r * 0.22, '#c47a14');
    }
  },
  // Petunias: soft oval leaves and open purple trumpets, five-lobed, dark in the throat, facing every way.
  petunia: (g, rnd) => {
    for (let i = 0; i < 40; i++) {
      const y = rnd() * 0.17;
      const l = 0.045 + rnd() * 0.02;
      leaf(g, bentLine((rnd() - 0.5) * 0.18, y, Math.PI / 2 + (rnd() - 0.5) * 2.6, l, 0.4, 6), (t) => l * 0.27 * Math.sin(Math.PI * t ** 0.8), { fill: pick(rnd, ['#3a5a2c', '#446634', '#4e703a']), light: pick(rnd, ['#577a42', '#62854a']), rib: '#7a9a5c' });
    }
    for (const [x, y, sq] of [[-0.09, 0.12, 0.8], [0.085, 0.135, 0.75], [-0.03, 0.19, 0.95], [0.05, 0.215, 0.7], [0.005, 0.1, 0.9], [-0.075, 0.205, 0.6], [0.1, 0.06, 0.8]] as const) {
      const r = 0.03 + rnd() * 0.006;
      const turn = rnd() * TAU;
      const [edge, body, vein] = pickOf(rnd, [['#85589a', '#75488a', '#4a2a5c'], ['#9468a6', '#815496', '#543264']] as const);
      const lobes = (k: number, fill: string): void => fillPts(g, Array.from({ length: 40 }, (_, i): Pt => {
        const a = (i / 40) * TAU;
        const rr = r * k * (0.86 + 0.14 * Math.cos(5 * a));
        return [x + Math.cos(a + turn) * rr, y + Math.sin(a + turn) * rr * sq];
      }), fill);
      lobes(1, edge);
      lobes(0.88, body);
      for (let q = 0; q < 5; q++) band(g, bentLine(x, y, turn + (q / 5) * TAU, r * 0.75, 0, 2), 0.003, 0.001, vein);
      dot(g, x, y, r * 0.24, '#3a1650');
      dot(g, x, y - r * 0.05, r * 0.09, '#c8b450');
    }
  },
  // Marguerites: fine grey-green leaves and white daisies with yellow eyes on thin stalks.
  daisy: (g, rnd) => {
    for (let i = 0; i < 70; i++) band(g, bentLine((rnd() - 0.5) * 0.16, rnd() * 0.05, Math.PI / 2 + (rnd() - 0.5) * 2.2, 0.06 + rnd() * 0.11, 0.5, 5), 0.007, 0.001, pick(rnd, ['#4c6844', '#587650', '#64825a', '#3e5a38']));
    for (const [x, y, sq] of [[-0.1, 0.17, 0.8], [0.09, 0.19, 0.9], [-0.05, 0.25, 0.85], [0.03, 0.285, 0.7], [0.0, 0.18, 0.95], [0.1, 0.105, 0.8], [-0.09, 0.09, 0.75], [0.055, 0.235, 0.9], [-0.01, 0.22, 0.6]] as const) {
      stalk(g, x, y);
      const r = 0.022 + rnd() * 0.005;
      const turn = rnd() * TAU;
      for (let q = 0; q < 14; q++) {
        const a = turn + (q / 14) * TAU;
        g.fillStyle = q % 2 ? '#f2f0e8' : '#dedcd2';
        g.beginPath();
        g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62 * sq, r * 0.4, r * 0.14, Math.atan2(Math.sin(a) * sq, Math.cos(a)), 0, TAU);
        g.fill();
      }
      dot(g, x, y, r * 0.3, '#d8a020');
      dot(g, x - r * 0.06, y + r * 0.08, r * 0.17, '#eec040');
    }
  },
  // Trailing lobelia with a little ivy: strands from the foot, thick at first and thinning to loose ends, painted as they hang, their ends at the card's top.
  trail: (g, rnd) => {
    for (let s = 0; s < 13; s++) {
      const x0 = -0.125 + (s / 12) * 0.25;
      const ivy = s % 6 === 3;
      const line = bentLine(x0, 0, Math.PI / 2 + (rnd() - 0.5) * 0.3, 0.17 + rnd() * 0.17, (rnd() - 0.5) * 0.6, 8);
      band(g, line, 0.004, 0.0015, '#4a6238');
      for (let t = 0.03; t <= 1; t += ivy ? 0.1 : 0.055) {
        const { p: [x, y], a } = sprigAt(line, t);
        const side = rnd() < 0.5 ? -1 : 1;
        const l = ivy ? 0.034 - t * 0.012 : 0.024 - t * 0.008;
        leaf(g, bentLine(x, y, a + side * 1.0, l, 0.3, 4), (u) => l * (ivy ? 0.46 : 0.2) * Math.sin(Math.PI * u ** 0.6), { fill: pick(rnd, ['#2e4a26', '#3a5a2e']), light: pick(rnd, ['#4a6c3a', '#557844']), rib: ivy ? '#a8b888' : '#6a8a52' });
        if (!ivy && rnd() < 0.62) {
          const fx = x + (rnd() - 0.5) * 0.022;
          const tone = pick(rnd, ['#5c66a8', '#6c76b6', '#4e5896', '#838cc4']);
          for (const [dx, dy] of [[-0.005, -0.003], [0, -0.006], [0.005, -0.003], [-0.0025, 0.005], [0.0025, 0.005]] as const) dot(g, fx + dx, y + dy, 0.0042, tone);
          dot(g, fx, y, 0.0022, '#eef0f8');
        }
      }
    }
  },
};
const BEDDING_KINDS: readonly BeddingKind[] = ['geranium', 'marigold', 'petunia', 'daisy', 'trail'];

/** One of `list`, whatever its things are. */
function pickOf<T>(rnd: () => number, list: readonly [T, ...T[]]): T {
  return list[Math.floor(rnd() * list.length)] ?? list[0];
}

/** Paints the bedding page (#1511), each column clipped to itself, on numbers of its own so nothing dealt from a place's stream moves. */
export function drawBeddingPage(g: CanvasRenderingContext2D, w = 1024, h = 256): void {
  g.clearRect(0, 0, w, h);
  const px = w / 1024;
  const column = (k: keyof typeof BEDDING_PAGE, gutter: number, draw: (x0: number, cw: number, rnd: () => number) => void): void => {
    const [u0, u1] = BEDDING_PAGE[k];
    let seed = 1511 + k.length * 131 + k.charCodeAt(0);
    g.save();
    g.beginPath();
    g.rect(u0 * w + gutter, gutter, (u1 - u0) * w - gutter * 2, h - gutter);
    g.clip();
    draw(u0 * w, (u1 - u0) * w, () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646);
    g.restore();
  };
  for (const k of BEDDING_KINDS) column(k, 4 * px, (x0, cw, rnd) => {
    g.translate(x0 + cw / 2, h);
    g.scale(cw / BEDDING_CARD.w, -h / BEDDING_CARD.h);
    BEDDING_PAINT[k](g, rnd);
    if (k === 'trail') return;
    const shade = g.createLinearGradient(0, 0, 0, BEDDING_CARD.h * 0.4); // its heart is in its own shade
    shade.addColorStop(0, 'rgba(12,18,8,0.6)');
    shade.addColorStop(1, 'rgba(12,18,8,0)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = shade;
    g.fillRect(-BEDDING_CARD.w / 2, 0, BEDDING_CARD.w, BEDDING_CARD.h);
  });
  // Old terracotta: warm clay in soft blotches, white with lime where the damp dries out of it, green at its foot.
  column('clay', 0, (x0, cw, rnd) => {
    g.fillStyle = '#a4623f';
    g.fillRect(x0, 0, cw, h);
    for (let i = 0; i < 420; i++) {
      const y = rnd() * h;
      const lime = rnd() < 0.3 && y < h * 0.75;
      g.fillStyle = lime ? `rgba(222,206,184,${0.04 + rnd() * 0.09})` : y > h * 0.7 && rnd() < 0.5 ? `rgba(70,84,44,${0.05 + rnd() * 0.1})` : `rgba(${rnd() < 0.5 ? '70,34,18' : '206,136,96'},${0.03 + rnd() * 0.08})`;
      g.beginPath();
      g.ellipse(x0 + rnd() * cw, y, (1 + rnd() * 4) * px, (3 + rnd() * 10) * px, 0, 0, TAU); // the page is drawn three times as wide as it is tall round a pot, so these come out round
      g.fill();
    }
  });
  // A half barrel: weathered oak staves with dark joints between them, and two rusting hoops.
  column('staves', 0, (x0, cw, rnd) => {
    for (let s = 0; s < 7; s++) {
      const sx = x0 + (s * cw) / 7;
      const t = Math.floor(rnd() * 26);
      g.fillStyle = `rgb(${104 + t},${82 + t},${58 + t})`;
      g.fillRect(sx, 0, cw / 7, h);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = `rgba(${rnd() < 0.55 ? '40,28,18' : '176,156,128'},${0.08 + rnd() * 0.14})`;
        g.fillRect(sx + rnd() * (cw / 7), rnd() * h * 0.4, px, h * (0.3 + rnd() * 0.6));
      }
      g.fillStyle = 'rgba(20,14,9,0.85)';
      g.fillRect(sx, 0, 1.6 * px, h);
    }
    for (const y of [0.13, 0.66]) {
      const hh = h * 0.12;
      g.fillStyle = 'rgba(16,11,8,0.5)';
      g.fillRect(x0, y * h + hh, cw, h * 0.02);
      g.fillStyle = '#4e4640';
      g.fillRect(x0, y * h, cw, hh);
      g.fillStyle = 'rgba(160,152,144,0.45)';
      g.fillRect(x0, y * h, cw, h * 0.014);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(${rnd() < 0.6 ? '122,66,34' : '40,32,28'},${0.15 + rnd() * 0.3})`;
        g.fillRect(x0 + rnd() * cw, y * h + rnd() * hh, (2 + rnd() * 7) * px, (1 + rnd() * 5) * px);
      }
    }
    const damp = g.createLinearGradient(0, h * 0.7, 0, h);
    damp.addColorStop(0, 'rgba(30,30,16,0)');
    damp.addColorStop(1, 'rgba(30,30,16,0.5)');
    g.fillStyle = damp;
    g.fillRect(x0, h * 0.7, cw, h * 0.3);
  });
  column('soil', 0, (x0, cw, rnd) => {
    g.fillStyle = '#33261b';
    g.fillRect(x0, 0, cw, h);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = pick(rnd, ['#241a12', '#463526', '#2c2018', '#58452f']);
      g.fillRect(x0 + rnd() * cw, rnd() * h, (1 + rnd() * 2) * px, (1 + rnd() * 2) * px);
    }
  });
}

let bedding: THREE.MeshLambertMaterial | null = null;
/** The one material of every tub, pot and window box's planting (#1511), its pot and soil with it: the plants' material on the bedding page, so the same shader. */
export function beddingMaterial(): THREE.MeshLambertMaterial {
  if (!bedding) {
    let map: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      map = canvasTexture(1024, 256, (g, w, h) => drawBeddingPage(g, w, h));
      map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; // a card's top row would take in the page's bottom row
    }
    bedding = litFromAbove(new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  }
  return bedding;
}

const WHITE_UV = [(ATLAS.white[0] + ATLAS.white[1]) / 2, 0.5];

/** A part with no texture of its own: its colour on every vertex and its uvs on the white patch. Non-indexed. */
function coloured(geo: THREE.BufferGeometry, hex: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    c.toArray(colors, i * 3);
    uv[i * 2] = WHITE_UV[0];
    uv[i * 2 + 1] = WHITE_UV[1];
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  return g;
}

/**
 * One textured strip: `segs` pieces from its foot at (x, 0, z) out along `yaw`, `len` long, `width` wide at its widest, rising at `lean` from upright and
 * bowing over by `droop` (0 straight, 1 its tip at its foot's height). `col` names the atlas column; `taper` 1 to a point, 0 the same width all along.
 * `face` turns its flat about its own length, so a clump's stems don't all show their edge at once (#1680). `root` carries its foot that far on down, so it is still in the ground where the ground bends away.
 */
export function strip(
  { x = 0, z = 0, y = 0, yaw = 0, len, width, lean = 0.1, droop = 0.1, segs = 4, col = 'blade', taper = 1, shade = '#ffffff', face = 0, root = 0 }: {
    x?: number, z?: number, y?: number, yaw?: number, len: number, width: number, lean?: number, droop?: number, segs?: number, col?: PlantColumn,
    taper?: number, shade?: THREE.ColorRepresentation, face?: number, root?: number,
  },
): THREE.BufferGeometry {
  const [u0, u1] = columnSpan(col).map((u, i) => u + (i ? -STRIP_INSET : STRIP_INSET)); // a little in from the column's edges, so its neighbour doesn't bleed in
  const pos: number[] = [];
  const uv: number[] = [];
  const ca = Math.cos(yaw);
  const sa = Math.sin(yaw);
  const pts: Array<{ px: number, py: number, pz: number, sx: number, sy: number, sz: number, t: number }> = [];
  const [across, over] = [Math.cos(face), Math.sin(face)];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = lean + droop * t * 1.6; // it bends further over as it goes
    const out = len * t * Math.sin(a);
    const up = len * t * Math.cos(a) - len * droop * t * t * 0.5;
    const w = (width / 2) * (taper ? 1 - t * taper * 0.92 : 1);
    pts.push({ px: x + ca * out, py: y + Math.max(-0.02, up), pz: z + sa * out, sx: (-sa * across + ca * Math.cos(a) * over) * w, sy: -Math.sin(a) * over * w, sz: (ca * across + sa * Math.cos(a) * over) * w, t });
  }
  if (root && pts[0]) pts[0].py -= root;
  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const quad = [[a, -1], [a, 1], [b, 1], [a, -1], [b, 1], [b, -1]] as const;
    for (const [p, s] of quad) {
      pos.push(p.px + p.sx * s, p.py + p.sy * s, p.pz + p.sz * s);
      uv.push(s < 0 ? u0 : u1, p.t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const c = new THREE.Color(shade);
  const colors = new Float32Array(pos.length);
  for (let i = 0; i < pos.length / 3; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));

/** How far each plant's stems go on into the ground under its foot, m: a bank bends under a clump, and its foot is one plane (#1680). Less for the ones that lean out from the foot. */
export const PLANT_ROOT = { reed: 0.28, rush: 0.1, sedge: 0.06, tussock: 0.06 } as const;
/** 0..1, a spread of numbers off one already dealt (#1680): what a plant's model has more of than it had takes none from its stream, or what is dealt after it would move. */
const spread = (dealt: number, k: number): number => (((dealt * 7.13 + k * 0.618034) % 1) + 1) % 1;

/**
 * A reed clump (common reed, #1680): `blades` tall stiff stems `height` m tall, each with three long streaked leaves off it at different heights, turned
 * about it and arching out, a purple-brown plume that carries on the end of the stem on `seeds` of them, and `dead` bent straw ones. Three heights are
 * made by the props, so a drift is not one clump over and over.
 */
export function reedModel(
  random: Random, { height = 1.6, blades = 14, seeds = 0.5, dead = 2 }: { height?: number, blades?: number, seeds?: number, dead?: number } = {},
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const green = ['#eef4ea', '#dfe9dc', '#fbf8e6']; // over the blade's own green: greyer, bluer and one going yellow
  for (let i = 0; i < blades; i++) {
    const isDead = i < dead;
    const h = height * (isDead ? 0.6 + random() * 0.25 : 0.75 + random() * 0.35);
    const yaw = random() * Math.PI * 2;
    const r = random() * 0.16;
    const x = Math.cos(yaw) * r;
    const z = Math.sin(yaw) * r;
    const lean = 0.04 + random() * 0.08;
    const droop = isDead ? 0.5 + random() * 0.3 : 0.06;
    const shade = isDead ? '#a98f5c' : green[i % 3]; // (a dead one straw, on the plain white, as the blade's green shows through any tint)
    const col = isDead ? 'white' : 'blade';
    const face = spread(yaw, 0) * Math.PI;
    const onStem = (t: number): { x: number, y: number, z: number } => {
      const at = alongStrip(h, lean, droop, 2, t);
      return { x: x + Math.cos(yaw) * at.out, y: at.up, z: z + Math.sin(yaw) * at.out };
    };
    parts.push(strip({ x, z, yaw, len: h, width: 0.02, lean, droop, segs: 2, col, taper: 0.55, shade, face, root: PLANT_ROOT.reed }));
    if (isDead) {
      parts.push(strip({ ...onStem(0.5), yaw: yaw + 2 + spread(yaw, 1) * 2, len: h * 0.4, width: 0.026, lean: 0.9 + spread(yaw, 2) * 0.5, droop: 0.3, segs: 2, col, shade }));
      continue;
    }
    const [low, turn, out, arch] = [random(), random(), random(), random()];
    const flowers = random() < seeds;
    for (let k = 0; k < 2; k++) { // one leaf above another, each round the far side of the stem from the last, in three pieces so it arches
      const t = 0.26 + low * 0.14 + k * 0.3;
      parts.push(strip({
        ...onStem(t), yaw: yaw + (turn - 0.5) * 1.5 + k * 2.6, len: h * (0.54 - k * 0.08), width: 0.042 - k * 0.005, lean: 0.25 + spread(out, k) * 0.35, droop: 0.14 + spread(arch, k) * 0.3,
        segs: flowers && k ? 2 : 3, col: 'blade', taper: 0.9, shade, face: (k % 2 ? -1 : 1) * (0.4 + spread(out, k + 3) * 0.7),
      }));
    }
    if (flowers) { // from just under the stem's end, the way the end is going and nodding over, two cards crossed on the one line
      const plume = { ...onStem(0.94), yaw, len: 0.26 + random() * 0.08, width: 0.1, lean: lean + droop * 1.6 + 0.08, droop: 0.28, segs: 2, col: 'plume', taper: 0.35, shade: '#dcc4b6' } as const;
      const [mid, end] = [alongStrip(h, lean, droop, 2, 0.5), alongStrip(h, lean, droop, 2, 1)]; // and the stem's upper half crossed under it, so from edge-on the plume is still on something
      parts.push(strip({ ...onStem(0.5), yaw, len: h * 0.47, width: 0.015, lean: Math.atan2(end.out - mid.out, end.up - mid.up), droop: 0, segs: 1, col: 'blade', taper: 0.3, shade, face: face + Math.PI / 2 }));
      parts.push(leanNormalsUp(merge([strip(plume), strip({ ...plume, face: Math.PI / 2 })]), 1.4)); // lit as a lump, all round
    }
  }
  return leanNormalsUp(merge(parts), 0.9, true); // lit as a clump, from both faces (`litFromAbove`)
}

/** Where a `strip` of `segs` pieces is `t` of the way along (0 to 1), out from its foot and up, on the straight pieces it is drawn with. */
function alongStrip(len: number, lean: number, droop: number, segs: number, t: number): { out: number, up: number } {
  const at = (k: number): { out: number, up: number } => {
    const a = lean + droop * k * 1.6;
    return { out: len * k * Math.sin(a), up: Math.max(-0.02, len * k * Math.cos(a) - len * droop * k * k * 0.5) };
  };
  const i = Math.min(segs - 1, Math.floor(t * segs));
  const p = at(i / segs);
  const q = at((i + 1) / segs);
  const f = t * segs - i;
  return { out: p.out + (q.out - p.out) * f, up: p.up + (q.up - p.up) * f };
}

/**
 * A soft rush tuft: a dense fan of round dark stems, nearly upright, splaying out, some with a brown flower cluster on the stem itself a little below
 * its tip, a small cluster of crossed brown cards round it, the stem drawn thick enough there to carry it, so no tuft floats beside a stem too thin to
 * draw. `onStem` is the Moor's (#1430). The river's and the pit's (#1680) is thicker at the heart, a young stem more for each that flowers, with every
 * stem's flat turned its own way.
 */
export function rushModel(
  random: Random, { height = 0.95, stems = 40, onStem = false }: { height?: number, stems?: number, onStem?: boolean } = {},
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < stems; i++) {
    const yaw = random() * Math.PI * 2;
    const h = height * (0.7 + random() * 0.4);
    const lean = 0.05 + random() * 0.35;
    const x = Math.cos(yaw) * random() * 0.12;
    const z = Math.sin(yaw) * random() * 0.12;
    const droop = 0.08 + random() * 0.15;
    const flowers = random() < (onStem ? 1 / 3 : 0.3); // decided first, as a stem that flowers is drawn thick enough to carry its tuft
    const face = onStem ? 0 : spread(yaw, 0) * Math.PI;
    parts.push(strip({ x, z, yaw, len: h, width: !flowers ? 0.017 : onStem ? 0.026 : 0.022, lean, droop, segs: 3, col: 'rush', taper: !flowers ? 0.85 : onStem ? 0.45 : 0.65, face, root: onStem ? 0 : PLANT_ROOT.rush }));
    if (!flowers) continue;
    if (!onStem) parts.push(strip({ x, z, yaw, len: h, width: 0.022, lean, droop, segs: 3, col: 'rush', taper: 0.65, face: face + Math.PI / 2, root: PLANT_ROOT.rush })); // crossed, or from edge-on its tuft hangs on nothing
    const at = alongStrip(h, lean, droop, 3, onStem ? 0.7 + random() * 0.15 : 0.76 + spread(yaw, 1) * 0.12); // where the stem is, as `strip` draws it, so the tuft is on it and not beside it
    const shade = ['#7e613b', '#725836', '#86673f'][Math.floor(random() * 3)]; // lighter and yellower than the #6b4a2a it shows, as the light on it reddens and darkens it
    const size = onStem ? { k: 1, w: 0.03, col: 'white' } as const : { k: 1.35, w: 0.044, col: 'plume' } as const; // (the river's of spikelets, off the plume's column, leaning as its stem does)
    const way = onStem ? { lean: lean * 0.5 } : { yaw, lean: lean + droop * 1.3 };
    const tuft = [0, 1, 2].map((k) => strip({
      x: x + Math.cos(yaw) * at.out, z: z + Math.sin(yaw) * at.out, y: at.up - 0.022 * size.k, yaw: yaw + (k * Math.PI) / 3, len: 0.045 * size.k, width: size.w, droop: 0, ...way, face: onStem ? 0 : (k * Math.PI) / 3, segs: 1, col: size.col, taper: 0.5, shade: onStem ? shade : '#b39a72',
    }));
    parts.push(leanNormalsUp(merge(tuft), 1)); // three crossed cards round the stem, lit as a lump, not edge-on slivers
    if (!onStem) { // a young one, upright in the middle of it
      const way = yaw + 2;
      parts.push(strip({ x: -x * 0.3, z: -z * 0.3, yaw: way, len: height * (0.68 + spread(yaw, 3) * 0.34), width: 0.016, lean: 0.03 + spread(yaw, 5) * 0.1, droop: 0.05, segs: 3, col: 'rush', taper: 0.8, face: spread(yaw, 7) * Math.PI, root: PLANT_ROOT.rush }));
    }
  }
  return onStem ? merge(parts) : leanNormalsUp(merge(parts), 0.9, true);
}

/**
 * A sedge's flower stem (#2300): a three-sided rod along the line a `strip` of three pieces takes, `across` m on a side at its foot, so it is as thick from the
 * side as from the front. One flat strip vanished from edge-on and its head hung on nothing. Plain green, off the middle of the sedge's column.
 */
function flowerStem({ yaw, len, across, lean, droop }: { yaw: number, len: number, across: number, lean: number, droop: number }): THREE.BufferGeometry {
  const [u0, u1] = columnSpan('sedge');
  const pos: number[] = [];
  const uv: number[] = [];
  const at = (i: number, side: number): number[] => {
    const { out, up } = alongStrip(len, lean, droop, 3, i / 3);
    const r = (across / Math.sqrt(3)) * (1 - 0.3 * (i / 3));
    const a = (side / 3) * TAU;
    const along = out + Math.cos(a) * r;
    return [Math.cos(yaw) * along - Math.sin(yaw) * Math.sin(a) * r, up, Math.sin(yaw) * along + Math.cos(yaw) * Math.sin(a) * r];
  };
  for (let i = 0; i < 3; i++) {
    for (let side = 0; side < 3; side++) {
      for (const [k, s] of [[i, side], [i + 1, side], [i + 1, side + 1], [i, side], [i + 1, side + 1], [i, side + 1]] as const) {
        pos.push(...at(k, s));
        uv.push(u0 + (u1 - u0) * (0.4 + 0.2 * (s - side)), k / 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  g.computeVertexNormals();
  return g;
}

/** A shape without the triangles that have no width, as a turned one has at a point. */
function withoutSlivers(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.toNonIndexed();
  const p = g.getAttribute('position');
  const t = new THREE.Triangle();
  const keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) if (t.setFromAttributeAndIndices(p, i, i + 1, i + 2).getArea() > 1e-9) keep.push(i, i + 1, i + 2);
  g.setIndex(keep);
  return g.toNonIndexed();
}

/** A sedge (#1680): a fountain of long arching yellow-green leaves from a tight base, each keeled down its middle (its column is lit one side of the keel and shaded the other), the inner ones standing up before they arch, and two or three stalks each with a drooping dark spike. */
export function sedgeModel(random: Random, { height = 0.8, blades = 20 }: { height?: number, blades?: number } = {}): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < blades; i++) {
    const yaw = (i / blades) * Math.PI * 2 + random() * 0.6;
    const len = height * (0.7 + random() * 0.5);
    const [lean, droop] = [random(), random()];
    const inner = i % 4 === 1; // from the heart, more upright, so the fountain has a middle
    const leaf = { x: Math.cos(yaw) * 0.03, z: Math.sin(yaw) * 0.03, yaw, len: len * (inner ? 1.2 : 1.1), lean: (inner ? 0.04 : 0.14) + lean * (inner ? 0.12 : 0.34), droop: (inner ? 0.25 : 0.42) + droop * 0.36, root: PLANT_ROOT.sedge, col: 'sedge', shade: ['#ffffff', '#f4f0d0', '#e6f0d2'][i % 3] } as const;
    parts.push(strip({ ...leaf, width: 0.046, segs: 5, face: (spread(yaw, 0) - 0.5) * 1.6 }));
  }
  const n = 2 + Math.floor(random() * 2);
  for (let i = 0; i < n; i++) {
    const yaw = random() * Math.PI * 2;
    const h = height * (1 + random() * 0.3);
    parts.push(flowerStem({ yaw, len: h, across: 0.007, lean: 0.12, droop: 0.15 }));
    // The flower head, a slim spike pointed at both ends, carrying on the way the stem's end is going from just under the end of it (`alongStrip` at this lean and droop).
    const tip = new THREE.LatheGeometry([new THREE.Vector2(0, -0.015), new THREE.Vector2(0.0085, 0.018), new THREE.Vector2(0, 0.075)], 4);
    tip.rotateZ(-0.59);
    tip.rotateY(-yaw);
    tip.translate(Math.cos(yaw) * h * 0.352, h * 0.861, Math.sin(yaw) * h * 0.352);
    parts.push(coloured(withoutSlivers(tip), '#4a3a24'));
  }
  return leanNormalsUp(merge(parts), 0.9, true);
}

/**
 * A meadow tussock: a rough clump of coarse grass, green with old straw blades through it, a little higher in the middle. The Moor's (#1430), with
 * a raised `base`, is `raisedTussock`: fine blades (`width`) in a dome over `straw` dead ones.
 */
export function tussockModel(
  random: Random, { height = 0.48, blades = 32, width = 0.05, straw = 0, base = false, root = 0 }: { height?: number, blades?: number, width?: number, straw?: number, base?: boolean, root?: number } = {},
): THREE.BufferGeometry {
  if (base) return raisedTussock(random, { height, blades, width, straw });
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < blades; i++) {
    const yaw = random() * Math.PI * 2;
    const r = random() * 0.2;
    const old = random() < 0.3;
    parts.push(strip({ x: Math.cos(yaw) * r, z: Math.sin(yaw) * r, yaw, len: height * (0.6 + random() * 0.6) * (1 - r * 1.5), width, lean: 0.12 + r * 2, droop: 0.15 + random() * 0.3, segs: 3, col: 'sedge', shade: old ? '#d9c690' : '#c8d8a0', root }));
  }
  for (let i = 0; i < straw; i++) { // last year's blades, dead and bleached, flopped over every which way and tangled round the foot, not spokes
    const yaw = random() * TAU;
    const r = 0.04 + random() * 0.12;
    parts.push(strip({ x: Math.cos(yaw) * r, z: Math.sin(yaw) * r, y: 0, yaw: yaw + (random() - 0.5) * 1.4, len: height * (0.3 + random() * 0.6), width: width * 0.9, lean: 0.6 + random() * 0.8, droop: 0.3 + random() * 0.6, segs: 3, col: 'sedge', taper: 0.8, shade: random() < 0.5 ? '#e8d8a8' : '#cdb784' }));
  }
  return merge(parts);
}

/**
 * Lights both faces of a two-sided plant by the normals it was given (#1430), so a card's back is not lit as facing the ground and drawn near black
 * (three.js turns a back face's normal over). Where those normals are leaned up too, its place says so to the snow with `snowPlant`.
 */
export function litFromAbove<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (shader): void => { shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  mat.customProgramCacheKey = (): string => 'litFromAbove';
  return mat;
}

/** How nearly edge-on to you, as the cosine between a card's own face and the way you look at it, its first leaves go and its last. */
export const CARD_EDGE = [0.05, 0.24] as const;
/** Chains a fade onto a plant's material for a card seen from along it, which has no thickness and would show as a pale line: its leaves go one at a time as it turns. Given `leavesTo`, only what is cut from left of there on the atlas, where a tree's bark shares its material; `edge` is for a plant so dense that its cards can go sooner. */
export function fadesEdgeOn<T extends THREE.Material>(mat: T, leavesTo?: number, [last, first]: readonly [number, number] = CARD_EDGE): T {
  const prior = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer): void => {
    prior.call(mat, shader, renderer);
    if (leavesTo !== undefined) { // told from the bark at the corners, all of a card's alike, so it holds over the whole card however it is seen
      shader.vertexShader = `varying float vCardLeaf;\n${shader.vertexShader}`.replace('#include <uv_vertex>', `#include <uv_vertex>\nvCardLeaf = uv.x < ${leavesTo.toFixed(4)} ? 1.0 : 0.0;`);
      shader.fragmentShader = `varying float vCardLeaf;\n${shader.fragmentShader}`;
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `#ifdef USE_MAP
${leavesTo === undefined ? '' : `if (vCardLeaf > 0.5 && vMapUv.x > ${leavesTo.toFixed(4)}) discard; // the smoothed edge of a card seen exactly along it, read past its own column
if (vCardLeaf > 0.5)
`}{
  vec3 cardFace = cross(dFdx(vViewPosition), dFdy(vViewPosition));
  float cardFacing = abs(dot(cardFace, normalize(vViewPosition))) / max(length(cardFace), 1e-20);
  float cardLeaf = 0.5 + 0.5 * sin(vMapUv.x * 97.0 + vMapUv.y * 31.0) * sin(vMapUv.y * 53.0 - vMapUv.x * 41.0);
  float cardGone = mix(${(last + 0.03).toFixed(3)}, ${(first - 0.03).toFixed(3)}, cardLeaf);
  diffuseColor.a *= smoothstep(cardGone - 0.03, cardGone + 0.03, cardFacing);
}
#endif
#include <alphatest_fragment>`);
  };
  mat.customProgramCacheKey = (): string => `${key}|edgeOn${leavesTo ?? ''}${last === CARD_EDGE[0] && first === CARD_EDGE[1] ? '' : `|${last},${first}`}`;
  return mat;
}

/** The Moor's tussock (#1430): many fine blades from a raised crown, with last year's straw round its foot. */
export const MOOR_TUSSOCK = { height: 0.5, blades: 120, width: 0.008, straw: 36, base: true } as const;

/** Leans a plant's normals up by `k` (#1430), so the heart of a dense clump is lit nearly as its top and not drawn near black. `turned` takes the upper face of a leaf hung over past level, whose own points down, and leans an upright stem's less, so the snow
 * (`snowPlant`) lies on the leaves and hardly on the stems (#1680). */
function leanNormalsUp(geo: THREE.BufferGeometry, k: number, turned = false): THREE.BufferGeometry {
  const n = geo.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i);
    if (turned && v.y < 0) v.negate();
    v.y += turned ? k * (0.3 + 0.7 * Math.max(0, Math.min(1, (v.y - 0.15) / 0.55))) : k;
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

/**
 * A moor tussock (#1430): `blades` fine live blades close packed in a raised crown, arching over the further the further out they lean so the
 * clump is a dome, over a stool of `straw` short bleached blades bent down and crossing round its foot, and a few long dead ones leaning out on the
 * green, the straw on the plain white column in bleached tones.
 */
function raisedTussock(random: Random, { height, blades, width, straw }: { height: number, blades: number, width: number, straw: number }): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const crown = 0.08;
  const bleached = ['#dccb98', '#e4d6a8', '#cfbc88']; // on the plain white, as the blade column's tip is still green
  for (let i = 0; i < straw; i++) {
    const at = random() * TAU;
    const r = 0.05 + random() * 0.1;
    parts.push(strip({ x: Math.cos(at) * r, z: Math.sin(at) * r, y: crown * (0.5 + random() * 0.7), yaw: at + (random() - 0.5) * 2.6, len: 0.14 + random() * 0.2, width: width * 1.6, lean: 0.8 + random() * 0.5, droop: 0.8 + random() * 0.5, segs: 3, col: 'white', taper: 0.3, shade: bleached[Math.floor(random() * 3)] }));
  }
  for (let i = 0; i < straw / 3; i++) {
    const at = random() * TAU;
    parts.push(strip({ x: Math.cos(at) * 0.03, z: Math.sin(at) * 0.03, y: crown, yaw: at, len: height * (0.6 + random() * 0.4), width, lean: 0.4 + random() * 0.4, droop: 0.6 + random() * 0.4, segs: 3, col: 'white', taper: 0.5, shade: bleached[Math.floor(random() * 3)] }));
  }
  for (let i = 0; i < blades; i++) {
    const at = random() * TAU;
    const r = random() * 0.06;
    const u = random(); // how far out it leans, and so how far over it arches
    parts.push(strip({ x: Math.cos(at) * r, z: Math.sin(at) * r, y: crown, yaw: at + (random() - 0.5) * 0.6, len: height * (0.75 + random() * 0.45) * (1 - u * 0.3), width, lean: 0.06 + u * 0.9, droop: 0.35 + u * 0.5 + random() * 0.15, segs: 3, col: 'blade', taper: 0.7 }));
  }
  return merge(parts);
}

/**
 * A cotton grass head (#1430): three crossed cards of the Moor page's cotton column, a soft tuft of white hairs, 2 m across before its instance
 * scales it to a few centimetres, centred on its middle, on a thin green stalk long enough to reach the ground under the highest head at the smallest scale. Lit as a top from both faces.
 */
export function cottonHeadModel(): THREE.BufferGeometry {
  const heads = [0, 1, 2].map((k) => strip({ y: -1, yaw: (k * Math.PI) / 3, len: 2, width: 2, lean: 0, droop: 0, segs: 1, col: 'cotton', taper: 0 }));
  const stalk = strip({ y: -12, len: 11.2, width: 0.07, lean: 0, droop: 0, segs: 1, col: 'white', taper: 0, shade: '#6f7f3c' }); // down to the tuft it stands over
  const plain = stalk.getAttribute('uv');
  for (let i = 0; i < plain.count; i++) plain.setXY(i, WHITE_UV[0], WHITE_UV[1]); // one point of the white patch, as `coloured` has it, not up its whole column (#1567)
  const geo = merge([...heads, stalk]);
  const normal = geo.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return geo;
}

/** A spear thistle: a flat rosette of spiny leaves, and a stem with two or three side shoots, each with a green spiny bulb and a purple tuft. */
export function thistleModel(random: Random, { height = 0.95 }: { height?: number } = {}): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const yaw = (i / 8) * Math.PI * 2 + random() * 0.4;
    parts.push(strip({ yaw, len: 0.3 + random() * 0.08, width: 0.11, lean: 1.2, droop: 0.15, segs: 3, col: 'thistle', taper: 0.5 }));
  }
  const stem = new THREE.CylinderGeometry(0.008, 0.014, height, 5);
  stem.translate(0, height / 2, 0);
  parts.push(coloured(stem, '#5c6e34'));
  const heads = [[0, height, 0]];
  for (let i = 0; i < 2 + Math.floor(random() * 2); i++) {
    const yaw = random() * Math.PI * 2;
    const y0 = height * (0.55 + random() * 0.25);
    const len = 0.14 + random() * 0.1;
    const shoot = new THREE.CylinderGeometry(0.005, 0.007, len, 4);
    shoot.translate(0, len / 2, 0);
    shoot.rotateZ(-0.6);
    shoot.rotateY(-yaw);
    shoot.translate(0, y0, 0);
    parts.push(coloured(shoot, '#5c6e34'));
    heads.push([Math.cos(yaw) * len * 0.56, y0 + len * 0.82, Math.sin(yaw) * len * 0.56]);
    // A spiny leaf on the stem.
    parts.push(strip({ y: y0 - 0.08, yaw: yaw + Math.PI, len: 0.12, width: 0.05, lean: 0.9, droop: 0.2, segs: 2, col: 'thistle' }));
  }
  for (const [x, y, z] of heads) {
    const bulb = new THREE.IcosahedronGeometry(0.03, 0).scale(1, 1.25, 1);
    bulb.translate(x, y, z);
    parts.push(coloured(bulb, '#6d7a3a'));
    const tuft = new THREE.ConeGeometry(0.026, 0.04, 6, 1, true);
    tuft.rotateX(Math.PI);
    tuft.translate(x, y + 0.05, z);
    parts.push(coloured(tuft, random() < 0.8 ? '#8e3f86' : '#a5938a'));
  }
  return merge(parts);
}

/** A broad-leaved dock: a rosette of big oval leaves, raised a little, and a tall stem of rusty-brown seed whorls. */
export function dockModel(random: Random, { height = 0.9 }: { height?: number } = {}): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const leaves = 6 + Math.floor(random() * 3);
  for (let i = 0; i < leaves; i++) {
    const yaw = (i / leaves) * Math.PI * 2 + random() * 0.5;
    parts.push(strip({ yaw, len: 0.38 + random() * 0.14, width: 0.19 + random() * 0.04, lean: 0.6 + random() * 0.35, droop: 0.35, segs: 3, col: 'dock', taper: 0 }));
  }
  const h = height * (0.8 + random() * 0.4);
  const stem = new THREE.CylinderGeometry(0.008, 0.016, h, 5);
  stem.translate(0, h / 2, 0);
  parts.push(coloured(stem, '#6a4a2c'));
  for (let y = h * 0.45; y < h; y += 0.06) {
    for (let k = 0; k < 4; k++) {
      const a = random() * Math.PI * 2;
      const seed = new THREE.IcosahedronGeometry(0.018, 0).scale(1, 0.7, 1);
      seed.translate(Math.cos(a) * 0.02, y, Math.sin(a) * 0.02);
      parts.push(coloured(seed, ['#8a4a26', '#7a3e20', '#9b5a2e'][Math.floor(random() * 3)]));
    }
  }
  return merge(parts);
}

/** The weeds of a rough corner (#1422): every place's nettles, docks, grass tufts, thistles and cow parsley come from here. */
export type WeedKind = 'nettle' | 'dock' | 'grass' | 'thistle' | 'parsley';
export const WEED_KINDS: readonly WeedKind[] = ['nettle', 'dock', 'grass', 'thistle', 'parsley'];

/**
 * How each weed is built from its sprig card (#1422). `col` is its column on the Moor's page and `w` by `h` the card in metres the sprig is painted
 * on. A clump is `cards` whole sprigs (`light` where a place stands thousands) round its foot at many angles, within `spread` of it, `size` of the
 * painted height and leaning out by `lean`, and `low` more cut off at `lowV` of the way up and lying further out, the foot of the sprig only, so its
 * foot is thick with leaves. `lightLean` is how far a light clump's cards lean in place of `lean`, where the bend they lack would have stood them up
 * (the nettle's). A dock's rosette is `leaves` cards of `DOCK_LEAF` lying out from its root instead.
 */
interface Sprig {
  col: MoorColumn; w: number; h: number; cards: number; light: number; low: number; lowV: number; spread: number; lean: readonly [number, number];
  size: readonly [number, number]; leaves: number; lightLean?: readonly [number, number];
}
const SPRIG: Record<WeedKind, Sprig> = {
  nettle: { col: 'nettleSprig', w: 0.5, h: 0.85, cards: 12, light: 7, low: 0, lowV: 0, spread: 0.12, lean: [0.15, 0.8], size: [0.5, 1.1], leaves: 0, lightLean: [0.02, 0.26] },
  dock: { col: 'dockSprig', w: 0.3, h: 1, cards: 3, light: 2, low: 0, lowV: 0, spread: 0.02, lean: [0.02, 0.12], size: [0.85, 1.05], leaves: 8 },
  grass: { col: 'grassSprig', w: 0.6, h: 0.5, cards: 10, light: 6, low: 0, lowV: 0, spread: 0.12, lean: [0.05, 0.4], size: [0.75, 1.05], leaves: 0 },
  thistle: { col: 'thistleSprig', w: 0.7, h: 0.95, cards: 7, light: 4, low: 5, lowV: 0.3, spread: 0.05, lean: [0.02, 0.2], size: [0.8, 1.05], leaves: 0 },
  parsley: { col: 'parsleySprig', w: 0.8, h: 1, cards: 5, light: 4, low: 4, lowV: 0.35, spread: 0.08, lean: [0.1, 0.4], size: [0.78, 1.08], leaves: 0 },
};
/** A dock's leaf (#1422), on its own column of the Moor's page: `w` by `h` m, lying out from the root. */
const DOCK_LEAF = { col: 'dockLeaf', w: 0.24, h: 0.42 } as const;
/** The clear gutter in pixels round each sprig on the Moor's page, so a card's edge, mipmapped, never takes in its neighbour's paint. */
const SPRIG_GUTTER = 8;

/**
 * A weed as a clump of its painted sprig (#1422): whole sprigs on cards round its foot, each turned its own way, tilted a little and leaning out, at a
 * few heights, so leaves face every way and its outline is ragged, and the foot's leaves again on shorter cards lying further out. Each card bends
 * back a little in two pieces (one where `light`), and the clump's normals lean up so a card's back is lit as its front, not drawn near black.
 */
function sprigClump(kind: WeedKind, random: Random, light: boolean, top = 1): THREE.BufferGeometry {
  const s = SPRIG[kind];
  const [c0, c1] = MOOR_PAGE[s.col];
  const inset = SPRIG_GUTTER / MOOR_PAGE_WIDTH; // the painted part of the column, as `drawWeedSprigs` clips it
  const vMax = 1 - SPRIG_GUTTER / MOOR_PAGE_HEIGHT;
  const segs = light ? 1 : 2;
  const pos: number[] = [];
  const uv: number[] = [];
  const colors: number[] = [];
  const card = (at: number, r: number, face: number, lean: number, k: number, vTop: number): void => {
    const flip = random() < 0.5;
    const [u0, u1] = flip ? [c1 - inset, c0 + inset] : [c0 + inset, c1 - inset];
    const half = (s.w * k) / 2;
    const tall = s.h * k * vTop;
    const ox = Math.cos(at);
    const oz = Math.sin(at);
    const sx = Math.cos(face) * half;
    const sz = Math.sin(face) * half;
    const g = 0.82 + random() * 0.18;
    const rows: Array<[number, number, number, number]> = [];
    let x = ox * r;
    let y = -0.02;
    let z = oz * r;
    rows.push([x, y, z, 0]);
    for (let i = 1; i <= segs; i++) {
      const a = lean * (segs === 1 ? 1 : (i - 0.5) / segs * 1.6); // leaning further out the higher it goes
      x += (ox * Math.sin(a) * tall) / segs;
      y += (Math.cos(a) * tall) / segs;
      z += (oz * Math.sin(a) * tall) / segs;
      rows.push([x, y, z, (vTop * vMax * i) / segs]);
    }
    for (let i = 0; i < segs; i++) {
      const [ax, ay, az, av] = rows[i] ?? [0, 0, 0, 0];
      const [bx, by, bz, bv] = rows[i + 1] ?? [0, 0, 0, 0];
      const quad: Array<[number, number, number, number, number]> = [[ax - sx, ay, az - sz, u0, av], [ax + sx, ay, az + sz, u1, av], [bx + sx, by, bz + sz, u1, bv], [bx - sx, by, bz - sz, u0, bv]];
      for (const v of [0, 1, 2, 0, 2, 3]) {
        const q = quad[v] ?? quad[0];
        if (!q) continue;
        pos.push(q[0], q[1], q[2]);
        uv.push(q[3], q[4]);
        colors.push(g, g, g * 0.96);
      }
    }
  };
  const n = light ? s.light : s.cards;
  const lean = (light && s.lightLean) || s.lean;
  const spread = light && s.lightLean ? s.spread * 0.4 : s.spread; // close in, so the few there are cross at its heart and it is thick at the foot
  for (let i = 0; i < n; i++) {
    const at = (i / n) * TAU + random() * 0.6;
    const jitter = (random() - 0.5) * 0.4;
    // Spread evenly over a half turn, so no two lie edge-on together and every way is faced. A light nettle's single pieces stand across the way they
    // lean instead: one leaning along its own width is sheared over, and those fell together on one side of the clump as flat fans. Its cards are an
    // odd number, so still no two lie the same way.
    const face = light && s.lightLean ? (i / n) * TAU + Math.PI / 2 + jitter : (i / n) * Math.PI + jitter;
    card(at, spread * (0.3 + random() * 0.7), face, lean[0] + random() * (lean[1] - lean[0]), s.size[0] + random() * (s.size[1] - s.size[0]), top);
  }
  const [l0, l1] = MOOR_PAGE[DOCK_LEAF.col];
  for (let i = 0; i < (light ? Math.ceil(s.leaves / 2) : s.leaves); i++) { // a dock's leaves, lying out from its root, rising and then laid back down
    const at = (i / s.leaves) * TAU + random() * 0.5;
    const len = DOCK_LEAF.h * (0.7 + random() * 0.3);
    const half = (DOCK_LEAF.w * len) / DOCK_LEAF.h / 2;
    const ox = Math.cos(at);
    const oz = Math.sin(at);
    const red = random() < 0.3;
    const g = 0.85 + random() * 0.15;
    const rise = [0.3 + random() * 0.15, random() * 0.1]; // never steep enough for two to meet edge-up
    const pts: Array<[number, number, number, number]> = [[ox * 0.02, 0.02, oz * 0.02, 0]];
    for (let k = 0; k < (light ? 1 : 2); k++) {
      const e = light ? 0.3 : rise[k] ?? 0;
      const [px, py, pz] = pts[k] ?? [0, 0, 0];
      const step = len / (light ? 1 : 2);
      pts.push([px + ox * Math.cos(e) * step, py + Math.sin(e) * step, pz + oz * Math.cos(e) * step, (vMax * (k + 1)) / (light ? 1 : 2)]);
    }
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, ay, az, av] = pts[k] ?? [0, 0, 0, 0];
      const [bx, by, bz, bv] = pts[k + 1] ?? [0, 0, 0, 0];
      const sx = -oz * half;
      const sz = ox * half;
      const quad: Array<[number, number, number, number, number]> = [[ax - sx, ay, az - sz, l0 + inset, av], [ax + sx, ay, az + sz, l1 - inset, av], [bx + sx, by, bz + sz, l1 - inset, bv], [bx - sx, by, bz - sz, l0 + inset, bv]];
      for (const v of [0, 1, 2, 0, 2, 3]) {
        const q = quad[v] ?? quad[0];
        if (!q) continue;
        pos.push(q[0], q[1], q[2]);
        uv.push(q[3], q[4]);
        colors.push(g, red ? g * 0.78 : g, red ? g * 0.66 : g * 0.96); // some going red
      }
    }
  }
  for (let i = 0; i < (light ? Math.ceil(s.low / 2) : s.low); i++) {
    const at = (i / s.low) * TAU + random() * 0.8;
    card(at, 0.04 + random() * 0.04, at + Math.PI / 2 + (random() - 0.5) * 0.6, 0.6 + random() * 0.4, 0.9 + random() * 0.2, s.lowV);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return leanNormalsUp(geo, kind === 'grass' || kind === 'thistle' ? 1.2 : 2.6); // the leafy ones further, or one card is lit lime and the next near black (#1567)
}

/** The height each weed is made at (m): a nettle's, a grass tuft's and a cow parsley's to their tops, a dock's and a thistle's to their flowers. */
export const WEED_HEIGHT: Record<WeedKind, number> = { nettle: 0.8, dock: 0.9, grass: 0.45, thistle: 0.9, parsley: 0.95 };

/** One weed of `kind` at its own size (#1422), a clump of its painted sprig; `light` cuts it to fewer, flatter cards for a place that stands thousands (the lanes' verges), and
 * `top` keeps only that share of each sprig from its foot: a tuft trodden or grazed short, with no flowering stalks (#1513). */
export function weedModel(kind: WeedKind, random: Random, { light = false, top = 1 }: { light?: boolean, top?: number } = {}): THREE.BufferGeometry {
  return sprigClump(kind, random, light, top);
}

/** One weed of each of `kinds`, made in that order from `random` and scaled by `scale`, as [kind, model] pairs for a place to stand with `placeInNumbers`. */
export function weedModels<K extends WeedKind>(random: Random, kinds: readonly K[], { scale = 1, light = false }: { scale?: number, light?: boolean } = {}): Array<[K, THREE.BufferGeometry]> {
  return kinds.map((k) => [k, weedModel(k, random, { light }).scale(scale, scale, scale)]);
}

/** The kind a catalogue name means, a dock for one it doesn't know. */
const weedKind = (name?: string): WeedKind => WEED_KINDS.find((w) => w === name) ?? 'dock';

let weedPage: THREE.MeshLambertMaterial | null = null;
/** A weed's material: the second page's (`moorPlantMaterial`), where every kind's sprig is painted, one for every place's weeds so the page is drawn once. */
export function weedMaterial(kind: WeedKind): THREE.MeshLambertMaterial {
  void kind; // every kind is on the one page; a place still names its kind, so a kind could move page without a place changing
  return (weedPage ??= fadesEdgeOn(moorPlantMaterial()));
}

/** How old a cowpat is (#1686): just dropped, skinned over, or weeks old with the grass grown up round it. Each has a shape of its own. */
export type PatAge = 'fresh' | 'crusted' | 'old';
export const PAT_AGES: readonly PatAge[] = ['fresh', 'crusted', 'old'];
const PAT_PAGE_WIDTH = 1024;
/** Where each age is painted across the cowpats' page, as seen from above: a page of their own, as the plants' two are full. The last third is clear for what comes next. */
export const PAT_PAGE: Record<PatAge, readonly [number, number]> = { fresh: [0, 192 / PAT_PAGE_WIDTH], crusted: [192 / PAT_PAGE_WIDTH, 448 / PAT_PAGE_WIDTH], old: [448 / PAT_PAGE_WIDTH, 704 / PAT_PAGE_WIDTH] };
/** How much of the ground a pat's picture takes in, m a side, and the white patch in the first one's corner, clear of it, that its blades of grass are coloured on. */
const PAT_SPAN = 0.56;
const PAT_WHITE = [10 / PAT_PAGE_WIDTH, 1 - 10 / 256] as const;

/** One fall of dung: where it landed, how far it spread, how high it stands at its middle, how many folds it lies in and the turn they start from, which is the way they are crowded to. */
interface Plop { x: number; z: number; r: number; top: number; folds: number; turn: number }
/** Each age: its plops, the later on top of the earlier; how each lies, full to its edge or `slump`ed out to nothing; how deep its folds stand (m); how ragged its rim; and its grass: blades round it, blades up through it and how long (m). */
const PATS: Record<PatAge, { plops: Plop[]; slump?: boolean; fold: number; ragged: number; round: number; through: number; blade: number }> = {
  fresh: {
    plops: [
      { x: 0, z: 0, r: 0.175, top: 0.015, folds: 2.1, turn: 0.4 }, { x: 0.08, z: 0.05, r: 0.118, top: 0.022, folds: 2.1, turn: 3.9 }, { x: -0.075, z: 0.035, r: 0.11, top: 0.026, folds: 2.2, turn: 5.6 },
      { x: 0.02, z: -0.05, r: 0.112, top: 0.034, folds: 2.5, turn: 1.5 }, { x: 0.005, z: 0.02, r: 0.07, top: 0.043, folds: 1.7, turn: 4.4 },
    ],
    slump: true, fold: 0.007, ragged: 1.5, round: 190, through: 8, blade: 0.07,
  },
  crusted: {
    plops: [
      { x: -0.02, z: 0, r: 0.145, top: 0.02, folds: 3.1, turn: 1.9 }, { x: 0.095, z: -0.045, r: 0.095, top: 0.024, folds: 2.2, turn: 0.3 }, { x: -0.075, z: 0.05, r: 0.1, top: 0.029, folds: 2.5, turn: 4.1 },
      { x: 0.015, z: -0.02, r: 0.085, top: 0.035, folds: 2.1, turn: 5.3 }, { x: 0.05, z: 0.06, r: 0.075, top: 0.026, folds: 1.9, turn: 2.7 },
    ],
    fold: 0.007, ragged: 1.3, round: 105, through: 4, blade: 0.085,
  },
  old: {
    plops: [{ x: 0, z: 0, r: 0.185, top: 0.018, folds: 0, turn: 0.9 }], // dried to one crust, its folds gone: see `patCrust`
    fold: 0, ragged: 2.4, round: 110, through: 16, blade: 0.16,
  },
};

/** How far plop `p`'s rim is from its middle along `a`: wandering in and out, the more the more `ragged`. */
const plopRim = (p: Plop, a: number, ragged: number): number =>
  p.r * (1 + 0.1 * Math.sin(a * 2 + p.turn) + 0.055 * Math.sin(a * 3 + p.turn * 2.3) + ragged * (0.022 * Math.sin(a * 7 + p.turn * 5) + 0.018 * Math.sin(a * 13 + p.turn * 3)));

/** The old crust's lumps and its pits, and the cracks it split along as it dried: a few that wander across it, each a line of points a step apart and how wide it gapes (m). */
const CRUST_LUMPS = lumpyNoise(seeded(1688), 11);
const CRUST_PITS = lumpyNoise(seeded(1689), 34);
const CRUST_CRACKS: ReadonlyArray<{ wide: number; line: ReadonlyArray<readonly [number, number]> }> = ([
  [-0.15, 0.035, -0.35, 19, 0.0052], [0.055, -0.15, 1.9, 13, 0.0044], [0.05, -0.03, 1.7, 10, 0.0044], [-0.07, -0.02, -1.9, 8, 0.0034],
] as const).map(([x0, z0, turn, steps, wide], n) => {
  const random = seeded(1690 + n);
  let [x, z, way] = [x0, z0, turn];
  const line: Array<[number, number]> = [[x, z]];
  for (let i = 0; i < steps; i++) {
    way += (random() - 0.5) * 1.5 + (turn - way) * 0.25; // turning about, but on across
    line.push([(x += Math.cos(way) * 0.014), (z += Math.sin(way) * 0.014)]);
  }
  return { wide, line };
});

/** How far into a crack of the old crust (x, z) is, 0 to 1: each narrows to nothing at its ends and gapes here and there on the way. */
function crustCrack(x: number, z: number): number {
  let most = 0;
  for (const { wide, line } of CRUST_CRACKS) {
    for (let i = 1; i < line.length; i++) {
      const [[ax, az], [bx, bz]] = [line[i - 1] ?? [9, 9], line[i] ?? [9, 9]];
      if (Math.abs(x - ax) > 0.03 || Math.abs(z - az) > 0.03) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / 0.000196));
      const along = (i - 1 + t) / (line.length - 1);
      const gape = wide * Math.sin(Math.PI * Math.min(1, along * 0.94 + 0.03)) ** 0.6 * (0.7 + 0.3 * Math.sin(along * 17 + wide * 9000));
      most = Math.max(most, 1 - Math.max(0, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) / gape - 0.45) / 0.55);
    }
  }
  return Math.max(0, most);
}

/** The old one's crust at (x, z), as `patHeight` gives it: dried flat, lumpy and pitted, a few cracks across it and its outline crumbled. It has no folds, so nothing in it runs in rings. */
function patCrust(x: number, z: number): { h: number; groove: number; rim: number } {
  const { plops: [p], ragged } = PATS.old;
  if (!p) return { h: 0, groove: 0, rim: 0 };
  const [u, v] = [x / PAT_SPAN + 0.5, z / PAT_SPAN + 0.5];
  const q = u < 0 || u >= 1 || v < 0 || v >= 1 ? 1 : Math.hypot(x - p.x, z - p.z) / (plopRim(p, Math.atan2(z - p.z, x - p.x), ragged) * (1 + 0.1 * CRUST_LUMPS(u, v)));
  if (q >= 1) return { h: 0, groove: 0, rim: 0 };
  const [lump, pit, crack] = [CRUST_LUMPS(u, v), Math.max(0, -CRUST_PITS(u, v) - 0.35) / 0.65, crustCrack(x, z)];
  const h = p.top * Math.sqrt(1 - q ** 5) + (0.006 * lump + 0.002 * CRUST_PITS(u, v)) * (1 - q ** 4) - 0.007 * crack - 0.003 * pit;
  return { h: Math.max(0.0008, h), groove: Math.max(crack, pit * 0.7), rim: Math.min(1, (1 - q) * 5) };
}

/**
 * A cowpat of `age` at (x, z) m from its middle: `h` how high it stands there (0 off it), `groove` 0 to 1 how far down between two folds it is, and `rim` 0 at
 * its edge to 1 well in. Each plop's folds run round it in a coil crowded to one side, rounded on top with a narrow groove between, and a later one lies over those before it. An old one
 * is a crust with none (`patCrust`). The model and its picture are both worked out from this, so a fold is painted where it stands.
 */
export function patHeight(age: PatAge, x: number, z: number): { h: number; groove: number; rim: number } {
  if (age === 'old') return patCrust(x, z);
  const { plops, fold, ragged, slump } = PATS[age];
  const out = { h: 0, groove: 0, rim: 0 };
  for (const p of plops) {
    const a = Math.atan2(z - p.z, x - p.x);
    const q = Math.hypot(x - p.x, z - p.z) / plopRim(p, a, ragged);
    if (q >= 1) continue;
    const coil = q * p.folds * (1 + 0.38 * Math.cos(a - p.turn)) + a / TAU + 0.16 * Math.sin(a * 3 + p.turn) + 0.07 * Math.sin(a * 5 - p.turn);
    const across = Math.abs(2 * (coil - Math.floor(coil)) - 1); // 0 down the middle of a fold, 1 in the groove between two
    const h = Math.max(0.0005, p.top * (slump ? (1 - q * q) ** 1.3 : (1 - q ** 3.4) ** 0.65) + fold * (Math.sqrt(1 - across * across) - 0.7) * (1 - q ** 4));
    out.rim = Math.max(out.rim, Math.min(1, (1 - q) * 5));
    const crease = out.h ? Math.max(0, 1 - Math.abs(h - out.h) / 0.0035) * 0.8 : 0; // where one lies over another
    out.groove = Math.max(h > out.h ? across ** 5 : out.groove, crease);
    out.h = Math.max(out.h, h);
  }
  return out;
}

/** How far from a pat's middle its rim is along `a`, over all its plops. */
function patRim(age: PatAge, a: number): number {
  let r = PAT_SPAN / 2;
  while (r > 0.02 && patHeight(age, r * Math.cos(a), r * Math.sin(a)).h <= 0) r -= 0.002;
  return r;
}

/** Each age's colours, 0 to 255: down in a groove, on top of a fold, at the rim, and the chopped stalks in it. */
const PAT_TONES: Record<PatAge, { groove: Tint; top: Tint; rim: Tint; stalk: Tint; stalks: number }> = {
  fresh: { groove: [27, 24, 12], top: [86, 76, 41], rim: [76, 78, 33], stalk: [122, 116, 58], stalks: 150 },
  crusted: { groove: [38, 29, 19], top: [122, 101, 72], rim: [56, 43, 28], stalk: [156, 134, 96], stalks: 130 },
  old: { groove: [44, 34, 23], top: [172, 158, 126], rim: [84, 70, 48], stalk: [208, 194, 162], stalks: 700 },
};

/**
 * How much of a pat there is at its rim, 0 or 1, where its page is cut out (#1686): the fresh one's thin edge is torn into the grass and the old one's crumbled. A whole
 * edge, as the crusted one still has under its skin, drew as a hard dark line round a shape laid on the ground.
 */
export const patTorn = (age: PatAge, rim: number, rough: number): boolean => age !== 'crusted' && rim < Math.min(0.8, (age === 'fresh' ? 0.5 : 0.24) + 0.34 * rough); // never the whole way in, or a notch split it to its middle
/** The sky on fresh dung, which shines wet along its folds whatever the weather. */
const PAT_GLINT = [116, 120, 108] as const;

/** Paints the cowpats' page (#1686): each age from above, its folds darker in their grooves, blotched, with the chopped stalks that show as it dries, cut out along its rim (`patTorn`). */
function drawPatPage(g: CanvasRenderingContext2D, w: number, h: number): void {
  const random = seeded(1686);
  const noise = lumpyNoise(random, 24);
  const fine = lumpyNoise(random, 90);
  skipDraws(random, 52); // what the old one's cracks took before they were `CRUST_CRACKS`, so the crusted one's stalks are as they were
  paintPixels(g, w, h, (data) => {
    for (const age of PAT_AGES) {
      const [u0, u1] = [PAT_PAGE[age][0] * w, PAT_PAGE[age][1] * w];
      const tone = PAT_TONES[age];
      for (let j = 0; j < h; j++) for (let i = u0; i < u1; i++) {
        const u = (i + 0.5 - u0) / (u1 - u0);
        const v = (j + 0.5) / h;
        const [x, z] = [(u - 0.5) * PAT_SPAN, (v - 0.5) * PAT_SPAN];
        const at = patHeight(age, x, z);
        const lit = (1 - at.groove * 0.85) * (age === 'old' ? 0.84 + 0.2 * noise(u, v) + 0.24 * fine(u, v) : 0.78 + 0.34 * noise(u, v) + 0.3 * fine(u, v)); // the old one's blotches fainter, or they hid its cracks
        const around = (Math.atan2(z, x) / TAU + 1) % 1; // the fresh one's edge is torn by the blades that stand in it, so its notches run in from the rim
        const rough = age === 'fresh' ? 1.7 * fine(around, 0.5) + 0.8 * fine((around * 2.3) % 1, 0.3) : fine(u, v) + 0.5 * noise(u, v);
        const glint = age === 'fresh' ? 0.34 * at.rim * (1 - at.groove) * Math.max(0, Math.min(1, 0.55 * noise((u + 0.5) % 1, v) + 1.3 * fine(u, (v + 0.5) % 1) - 0.05)) : 0;
        const k = Math.max(0, Math.min(1, lit));
        const o = (j * w + i) * 4;
        for (let c = 0; c < 3; c++) {
          const body = (tone.groove[c] ?? 0) + ((tone.top[c] ?? 0) - (tone.groove[c] ?? 0)) * k;
          data[o + c] = ((tone.rim[c] ?? 0) * (0.8 + 0.4 * k) * (1 - at.rim) + body * at.rim) * (1 - glint) + (PAT_GLINT[c] ?? 0) * glint;
        }
        data[o + 3] = at.rim > 0 && patTorn(age, at.rim, rough) ? 90 : 255; // under the cut, and not clear: a clear texel turns black, and the edge beside it with it
      }
    }
  });
  for (const age of PAT_AGES) {
    const [u0, u1] = [PAT_PAGE[age][0] * w, PAT_PAGE[age][1] * w];
    const tone = PAT_TONES[age];
    g.lineWidth = 1;
    for (let i = 0; i < tone.stalks; i++) {
      const [x, z, turn, len] = [(random() - 0.5) * 0.4, (random() - 0.5) * 0.4, random() * TAU, 2 + random() * 7];
      const pale = random();
      if (patHeight(age, x, z).rim < 0.3) continue;
      const [px, py] = [u0 + (x / PAT_SPAN + 0.5) * (u1 - u0), (z / PAT_SPAN + 0.5) * h];
      g.strokeStyle = pale < 0.3 ? `rgba(${tone.groove.join()},0.6)` : `rgba(${tone.stalk.join()},${(0.25 + pale * 0.5).toFixed(2)})`;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + Math.cos(turn) * len, py + Math.sin(turn) * len);
      g.stroke();
    }
  }
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 20, 20);
}

/** How rough each age is, painted over the same page half the size: fresh dung wet and shining, the crust dull. */
function drawPatSheen(g: CanvasRenderingContext2D, w: number, h: number): void {
  const random = seeded(1687);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  paintPixels(g, w, h, (data) => { // the fresh one shines along the tops of its folds, in broken patches, and is dull where it has torn: one even gloss showed as a grey smudge
    const [patch, fine] = [lumpyNoise(seeded(1691), 13), lumpyNoise(seeded(1692), 46)];
    data.fill(255);
    const wide = PAT_PAGE.fresh[1] * w;
    for (let j = 0; j < h; j++) for (let i = 0; i < wide; i++) {
      const [u, v] = [(i + 0.5) / wide, (j + 0.5) / h];
      const at = patHeight('fresh', (u - 0.5) * PAT_SPAN, (v - 0.5) * PAT_SPAN);
      const wet = Math.max(0, Math.min(1, 1.1 + 2.2 * patch(u, v) + 1.6 * fine(u, v) - at.groove * 1.4)) * at.rim;
      data.fill(Math.round(205 - 165 * wet), (j * w + i) * 4, (j * w + i) * 4 + 3);
    }
  });
  for (const [age, rough] of [['crusted', 215]] as const) {
    const [u0, u1] = [PAT_PAGE[age][0] * w, PAT_PAGE[age][1] * w];
    g.fillStyle = `rgb(${rough},${rough},${rough})`;
    g.fillRect(u0, 0, u1 - u0, h);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(255,255,255,${(random() * 0.3).toFixed(2)})`;
      g.fillRect(u0 + random() * (u1 - u0 - 6), random() * h, 2 + random() * 4, 2 + random() * 4);
    }
  }
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 10, 10);
}

/** How much of the snow on a cowpat its blades of grass take. */
const PAT_GRASS_SNOW = '0.3';
let pats: THREE.MeshStandardMaterial | null = null;
/**
 * The one material of every cowpat on the farm (#1686), its grass with it. Not a plant's, so the snow covers it as it does a stone, but for the grass: its blades
 * are lit as the ground is, so the snow took each for a roof and whitened it end to end, where it now dusts them and leaves their green.
 */
export function patMaterial(): THREE.MeshStandardMaterial {
  if (!pats) {
    const page = typeof document !== 'undefined'; // with no page to draw on (a test in Node), the material without its picture, as `plantMaterial`
    const sheen = page ? canvasTexture(PAT_PAGE_WIDTH / 2, 128, drawPatSheen) : null;
    if (sheen) sheen.colorSpace = THREE.NoColorSpace;
    const map = page ? canvasTexture(PAT_PAGE_WIDTH, 256, drawPatPage) : null;
    pats = litFromAbove(new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.03, roughnessMap: sheen, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide })); // its folds stand up by how pale they are painted; lit from above, or a blade's back is near black
    const prior = pats.onBeforeCompile;
    const mat = pats;
    mat.onBeforeCompile = (shader, renderer): void => {
      prior.call(mat, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `#ifdef USE_MAP
  if (vMapUv.x < ${(20 / PAT_PAGE_WIDTH).toFixed(4)} && vMapUv.y > ${(1 - 20 / 256).toFixed(4)}) diffuseColor.rgb = mix(diffuse * vColor.rgb, diffuseColor.rgb, ${PAT_GRASS_SNOW});
#endif
#include <lights_physical_fragment>`);
    };
    mat.customProgramCacheKey = (): string => 'cowpat';
  }
  return pats;
}

/** What the cowpats took from a builder's own numbers before #1686, the meadow's lumpy disc and the neighbour's folded one: still taken, so all it deals after them is as it was. */
export const OLD_PAT_DRAWS = { lumpy: 165, folded: 5 } as const;

/** What the fresh and the old cowpat's grass took from a builder's numbers as they were first built. */
const OLD_BLADE_DRAWS: Partial<Record<PatAge, number>> = { fresh: 95 * 8, old: 110 * 8 + 12 * 7 };

/**
 * A cowpat of `age` (#1686), lying on the ground at its middle: its folds from `patHeight`, its rim let down into the ground, and the grass standing round it, which
 * grows longer and greener the older it is, leaning out of `random`. Each age is one shape, so a field of them is an age's tiles, turned and sized by where they lie.
 */
export function cowpatModel(random: Random, age: PatAge = 'fresh'): THREE.BufferGeometry {
  const { plops, round, through, blade } = PATS[age];
  const [u0, u1] = PAT_PAGE[age];
  const before = OLD_BLADE_DRAWS[age];
  if (before) { // rebuilt, with grass of its own number: what it took stays taken, so the next age's grass is as it was
    const from = random();
    skipDraws(random, before - 1);
    random = seeded(Math.floor(from * 1e6));
  }
  const parts: THREE.BufferGeometry[] = [];
  const rings = [0.001, 0.14, 0.27, 0.39, 0.5, 0.61, 0.71, 0.8, 0.88, 0.95, 0.995, 1.05];
  const segs = 48;
  const rims = Array.from({ length: segs }, (_, i) => patRim(age, (i / segs) * TAU));
  const skin: Record<'pos' | 'uv' | 'col' | 'index', number[]> = { pos: [], uv: [], col: [], index: [] };
  rings.forEach((q, j) => {
    for (let i = 0; i <= segs; i++) {
      const a = ((i % segs) / segs) * TAU;
      const r = q * (rims[i % segs] ?? 0);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      skin.pos.push(x, q > 1 ? -0.02 : patHeight(age, x, z).h, z);
      skin.uv.push(u0 + (x / PAT_SPAN + 0.5) * (u1 - u0), 0.5 - z / PAT_SPAN);
      const shade = age === 'fresh' ? 1 : q > 0.99 ? 0.6 : q > 0.9 ? 0.82 : 1; // in its own shade where it meets the ground, which a thin wet edge casts none of
      skin.col.push(shade, shade, shade);
      if (i < segs && j + 1 < rings.length) {
        const v = j * (segs + 1) + i;
        skin.index.push(v, v + 1, v + segs + 1, v + 1, v + segs + 2, v + segs + 1);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(skin.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(skin.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(skin.col, 3));
  geo.setIndex(skin.index);
  geo.computeVertexNormals();
  parts.push(geo.toNonIndexed());
  // Its grass: blades bowing over, lit as the ground they stand on is.
  const pos: number[] = [];
  const col: number[] = [];
  const tint = new THREE.Color();
  const grow = (x: number, z: number, y: number, yaw: number, len: number): void => {
    const [dx, dz] = [Math.cos(yaw), Math.sin(yaw)];
    const half = (0.0035 + random() * 0.003) * (age === 'fresh' ? 0.65 : 1);
    const bow = 0.25 + random() * 0.75;
    const lush = random();
    const at = (t: number, side: number): [number, number, number] => {
      const out = len * bow * t * t * 0.8;
      const wide = side * half * (1 - t * 0.5);
      return [x + dx * out - dz * wide, y + len * t * (1 - 0.35 * bow * t), z + dz * out + dx * wide];
    };
    const tip: [number, number, number] = [x + dx * len * bow * 0.8, y + len * (1 - 0.35 * bow), z + dz * len * bow * 0.8];
    const [a, b, c, d] = [at(0, -1), at(0, 1), at(0.55, -1), at(0.55, 1)];
    pos.push(...a, ...b, ...c, ...b, ...d, ...c, ...c, ...d, ...tip);
    for (const t of [0, 0, 0.55, 0, 0.55, 0.55, 0.55, 0.55, 1]) col.push(...tint.setHSL(0.25 + lush * 0.04, 0.72, (0.1 + 0.12 * t) * (0.8 + lush * 0.4)).toArray());
  };
  for (let i = 0; i < round; i++) {
    const a = random() * TAU;
    const r = patRim(age, a) + (age === 'fresh' ? -0.022 : 0.002) + random() ** 1.5 * (age === 'old' ? 0.09 : age === 'fresh' ? 0.05 : 0.03); // close up against the rim, and up through a fresh one's thin edge
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const len = blade * (0.55 + random() * 0.45);
    const turn = a + (random() < (age === 'fresh' ? 0.5 : 0.3) ? Math.PI : 0) + (random() - 0.5) * 1.6; // most lean away, some over it
    grow(x, z, -0.012, turn, len);
  }
  for (let i = 0; i < through; i++) {
    const a = random() * TAU;
    const r = (0.2 + random() * 0.6) * (plops[0]?.r ?? 0);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    // Rooted well down in it: the skin dips below the height between its rings, and a blade's square foot showed on top.
    grow(x, z, patHeight(age, x, z).h - 0.02, random() * TAU, blade * (0.35 + random() * 0.4));
  }
  const grass = new THREE.BufferGeometry();
  const n = pos.length / 3;
  grass.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  grass.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [...PAT_WHITE]).flat(), 2));
  grass.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  grass.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, 1, 0]).flat(), 3));
  return mergeGeometries([...parts, grass]);
}

/** A smooth value-noise-ish wobble of a direction, 0..1: a few sines of the unit vector, so two vertices at one place always agree. */
const lump = (x: number, y: number, z: number, k: number): number => 0.5 + 0.25 * Math.sin(x * 3.1 * k + y * 1.7 + z * 2.3) + 0.15 * Math.sin(y * 5.3 * k - x * 2.9 + z * 4.1) + 0.1 * Math.sin(z * 8.7 * k + x * 6.3 - y * 3.7);

/** A stone's shape (#899): a rounded boulder, a flat slab, a long stone and a blocky one. */
export type StoneShape = 'boulder' | 'slab' | 'long' | 'block';

/** Each shape as its stretch across (x), up (y) and along (z), and how far it is pushed towards a box (0 not at all). */
export const STONE_SHAPES: Record<StoneShape, readonly [number, number, number, number]> = {
  boulder: [1, 1, 1, 0],
  slab: [1.25, 0.55, 1.05, 0.15],
  long: [1.6, 0.7, 0.68, 0.1],
  block: [1, 0.85, 0.92, 0.38],
};
export const STONE_SHAPE_NAMES: StoneShape[] = ['boulder', 'slab', 'long', 'block'];

/** Whether `s` names one of the stone's shapes. */
export const isStoneShape = (s: string): s is StoneShape => STONE_SHAPE_NAMES.some((n) => n === s);

/**
 * A rock: a closed, welded icosphere (its vertices shared, so no cracks) pushed about by a smooth lump, a few flat faces cut into it where a
 * quarried stone has split, its underside flattened, smooth normals and a tint that drifts across it. About 1 m across, base near y = 0. Its `shape`
 * (#899) is one of `STONE_SHAPES`, drawn nothing more from `random` for, so a place that changes the shape deals everything after it the same; its
 * foot darkens to the soil it sits in. Its uvs only lay the texture flat from above, as a welded corner can't take it from two sides: a stone to be
 * seen is a `laidRock`, or has `layStoneUvs` run on it once it is sized.
 */
export function rockGeometry(random: Random, detail = 3, shape: StoneShape = 'boulder'): THREE.BufferGeometry {
  const [ssx, ssy, ssz, cube] = STONE_SHAPES[shape];
  let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(0.5, detail);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo, 1e-4);
  const p = geo.attributes.position;
  const seed = random() * 20;
  const planes: Array<{ n: number[], d: number }> = [];
  for (let i = 0; i < 3 + Math.floor(random() * 3); i++) {
    const t = random() * TAU;
    const u = random() * 2 - 1;
    const r = Math.sqrt(1 - u * u);
    planes.push({ n: [r * Math.cos(t), u * 0.8, r * Math.sin(t)], d: 0.27 + random() * 0.1 });
  }
  // A tint over the texture: grey, darker grey, iron-stained and pale. (They were the stone's whole colour, in linear terms, which lit pale as chalk.)
  const tint = [[0.98, 0.94, 0.88], [0.8, 0.8, 0.82], [1.0, 0.84, 0.68], [1.06, 1.02, 0.94]][Math.floor(random() * 4)];
  const squash = 0.7 + random() * 0.3;
  const colors = new Float32Array(p.count * 3);
  const uvs = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i) * 2;
    const ny = p.getY(i) * 2;
    const nz = p.getZ(i) * 2;
    const k = 0.78 + 0.5 * lump(nx + seed, ny, nz - seed, 1);
    // The shape: stretched each way, and pushed out towards a box's corners for a blocky one.
    const box = 1 + cube * (1 / Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz), 0.3) - 1);
    let x = nx * 0.5 * k * ssx * box;
    let y = ny * 0.5 * k * squash * ssy * box;
    let z = nz * 0.5 * k * ssz * box;
    for (const { n, d } of planes) {
      const over = x * n[0] + y * n[1] + z * n[2] - d;
      if (over > 0) {
        x -= n[0] * over;
        y -= n[1] * over;
        z -= n[2] * over;
      }
    }
    y = Math.max(y, -0.2);
    p.setXYZ(i, x, y + 0.2, z);
    const v = 0.88 + 0.24 * lump(x * 2.3 + seed, y * 2.3, z * 2.3, 2.2);
    // Soil at its foot: the lowest 12 cm browned and darkened, as earth is splashed up and stains the stone where it meets the ground.
    const soil = Math.max(0, 1 - (y + 0.2) / 0.12);
    const earth = [0.62, 0.5, 0.36];
    colors.set([0, 1, 2].map((c) => (tint[c] ?? 1) * v * (1 - soil + soil * (earth[c] ?? 1))), i * 3);
    uvs.set([x + seed, z], i * 2);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.userData.tile = seed; // where on the texture it is laid, for `laidRock`
  return geo;
}

/** `rockGeometry` with its stone laid on by `layStoneUvs` at its own size, a tile a metre (#1004), ready to be drawn. */
export function laidRock(random: Random, detail = 3, shape: StoneShape = 'boulder'): THREE.BufferGeometry {
  const geo = rockGeometry(random, detail, shape);
  const tile: unknown = geo.userData.tile;
  layStoneUvs(geo, typeof tile === 'number' ? tile : 0);
  return geo;
}

/**
 * Lays a stone's texture on it once it is sized (#899's recheck), a tile a metre from whichever side each triangle faces: stretched or shrunk after
 * its uvs were laid, its beds would come out stretched on a broad seat and too fine on a small cairn stone. `offset` moves the tile so no two
 * stones show the same patch. The side is the whole triangle's, and a corner between two sides is split in two that differ only in their uv. Picked
 * corner by corner, one triangle took its texture from places whole tiles apart and showed it as a pleated band (#1686).
 */
export function layStoneUvs(geo: THREE.BufferGeometry, offset: number): void {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  if (!p || !n || !geo.attributes.uv) return;
  const corner = (k: number): number => geo.index?.getX(k) ?? k;
  const from: number[] = []; // each new corner's old one, and its uv
  const uvs: number[] = [];
  const made = new Map<number, number>();
  const index = Array.from({ length: geo.index?.count ?? p.count }, () => 0);
  for (let t = 0; t + 2 < index.length; t += 3) {
    const at = [corner(t), corner(t + 1), corner(t + 2)];
    const [ax = 0, ay = 0, az = 0] = [n.getX.bind(n), n.getY.bind(n), n.getZ.bind(n)].map((get) => Math.abs(at.reduce((sum, i) => sum + get(i), 0)));
    const side = ay >= ax && ay >= az ? 0 : ax >= az ? 1 : 2;
    at.forEach((i, k) => {
      const key = i * 3 + side;
      let v = made.get(key);
      if (v === undefined) {
        v = from.length;
        from.push(i);
        made.set(key, v);
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        uvs.push(...(side === 0 ? [x + offset, z] : side === 1 ? [z + 0.37, y + offset] : [x + 0.71, y - offset]));
      }
      index[t + k] = v;
    });
  }
  for (const [name, old] of Object.entries(geo.attributes)) {
    if (name === 'uv') continue;
    const wide = old.itemSize;
    const values = new Float32Array(from.length * wide);
    from.forEach((i, v) => { for (let c = 0; c < wide; c++) values[v * wide + c] = old.getComponent(i, c); });
    geo.setAttribute(name, new THREE.BufferAttribute(values, wide));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(index);
}

/**
 * Moss on a stone's north side (#899), put into the rocks' shader before the light: the face's normal in the world (so a stone placed in numbers,
 * turned any way, still has it to the north, -z), thickest on a face looking north and a little up, a little thicker where the stone's own
 * texture, read again at eight times its scale, is darker: read any finer, the texture's beds and blotches showed through it as camouflage. `MOSS` is its colour in linear terms and how much of a face it covers at most.
 */
export const MOSS = { colour: [0.07, 0.115, 0.024], most: 0.62 };
export const MOSS_GLSL = `
  {
    vec3 mossN = inverseTransformDirection( normal, viewMatrix );
    float mossLum = dot( texture2D( map, vMapUv * 0.13 + vec2( 0.31, 0.17 ) ).rgb, vec3( 0.333 ) );
    float mossAt = smoothstep( 0.1, 0.8, - mossN.z + 0.25 * mossN.y ) * ( 0.55 + 0.45 * ( 1.0 - smoothstep( 0.1, 0.45, mossLum ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${MOSS.colour.join(', ')} ) * ( 0.8 + 0.6 * mossLum ), mossAt * ${MOSS.most} );
  }
  #include <lights_physical_fragment>`;

/** Puts `MOSS_GLSL` into a standard material's fragment shader, and keys its program so every mossy stone shares one. */
function withMoss(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', MOSS_GLSL);
  };
  m.customProgramCacheKey = () => 'mossyStone';
  return m;
}

/** Puts a river stone's look (#1679) into a standard material's shader: no moss, and a dark one (`tint` says it is wet) is glossy. Every river stone shares one program. */
function withWet(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix( 0.3, roughnessFactor, smoothstep( 0.3, 0.6, dot( vColor.rgb, vec3( 0.333 ) ) ) );`);
  };
  m.customProgramCacheKey = () => 'riverStone';
  return m;
}

/**
 * The rocks' material (#1004): the stone texture of `kind` (kits/stone.ts) under each rock's own tint, lit like the world, with moss on its north
 * side (#899). One for every stone in a place.
 */
export function rockMaterial(random: Random = streamFor('pitStoneTexture'), kind = 'pit'): THREE.MeshStandardMaterial {
  return withMoss(new THREE.MeshStandardMaterial({ map: stoneTexture(random, kind), vertexColors: true, roughness: 0.95, metalness: 0 }));
}

/** The river cobbles' material (#1679): stone the water has worn clean (`wornStoneTexture`) under each one's own tint, with no moss, and glossy where its tint is dark with wet. */
export function riverStoneMaterial(random: Random = streamFor('riverStoneTexture')): THREE.MeshStandardMaterial {
  return withWet(new THREE.MeshStandardMaterial({ map: wornStoneTexture(random), vertexColors: true, roughness: 0.95, metalness: 0 }));
}

let pitStone: THREE.MeshStandardMaterial | null = null;
/** The Old Pit's one stone material: its boulders, its loose stones and its scree share it, as the field stones share theirs. */
export function pitStoneMaterial(): THREE.MeshStandardMaterial {
  pitStone ??= rockMaterial();
  return pitStone;
}

let fieldStone: THREE.MeshStandardMaterial | null = null;
/**
 * The field stones' one material (#899): `rockMaterial` of the `field` kind (thin beds, grain and lichen, moss to the north), from a stream of its
 * own, made on first use and shared by every field stone (the flask rock, its cairn, the hut's drawbar stone), as the plants' atlas is.
 */
export function fieldStoneMaterial(): THREE.MeshStandardMaterial {
  fieldStone ??= rockMaterial(streamFor('fieldStoneTexture'), 'field');
  return fieldStone;
}

/** The river's three shapes of cobble, and how each is flattened: across, up and along, about a metre each way from its middle before it is sized, as `stoneModel` is. */
export const COBBLE_SHAPES: ReadonlyArray<readonly [StoneShape, number, number, number]> = [['boulder', 1, 0.6, 0.84], ['slab', 1.05, 0.46, 0.8], ['long', 1.12, 0.52, 0.72]];

/**
 * How much of the stone's tile a cobble's own radius takes, from its top down its sides: a tile is about as far as you see round one from any side, so nothing on it shows twice.
 */
const COBBLE_TILE = 0.42;

/**
 * A river cobble: the kit's rock with its split faces worn away towards an egg and flattened, longer than it is wide and wider than it is deep. Its stone is laid
 * on in one piece, drawn down from the top all round as a cloth is over an egg, and gathered only underneath, where it lies in the bed. Laid from whichever side
 * each corner faces, as a rock's is, the corners of one triangle took theirs from different sides, whole tiles apart, and it showed as pleats down the flank.
 */
export function cobbleGeometry(random: Random, [shape, sx, sy, sz]: (typeof COBBLE_SHAPES)[number]): THREE.BufferGeometry {
  const geo = rockGeometry(random, 2, shape);
  geo.computeBoundingBox();
  const box = geo.boundingBox ?? new THREE.Box3();
  const [mid, size] = [box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3())];
  const p = geo.getAttribute('position');
  const colour = geo.getAttribute('color');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(mid).divide(size).multiplyScalar(2);
    v.multiplyScalar(1 + 0.72 * (1 / Math.max(0.2, v.length()) - 1)); // most of the way to round: water wears the corners off
    p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
    const lit = Math.max(colour.getX(i), colour.getY(i), colour.getZ(i));
    colour.setXYZ(i, 0.85 + lit * 0.15, 0.85 + lit * 0.15, 0.85 + lit * 0.15); // no soil splashed up its foot: each stone's tone is its own
  }
  geo.computeVertexNormals();
  const at = random() * 20; // so no two shapes show the same patch
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) / sx, p.getY(i) / sy, p.getZ(i) / sz).normalize();
    const down = Math.acos(Math.max(-1, Math.min(1, v.y)));
    let far = 0; // how far down from the top over the stone, which is flatter than it is round
    for (let k = 0.5; k < 12; k++) far += Math.hypot(Math.cos((down * k) / 12), sy * Math.sin((down * k) / 12)) * (down / 12);
    const out = far / Math.max(1e-6, Math.hypot(v.x, v.z));
    uv.setXY(i, at + v.x * out * sx * COBBLE_TILE, at * 1.7 + v.z * out * sz * COBBLE_TILE);
  }
  return geo;
}

/** The stone's tones, dry: grey, buff, rust-stained, dark and pale, as multipliers over the stone's own texture. */
const TONES = [[1.02, 1.02, 1], [1.28, 1.14, 0.9], [1.2, 0.84, 0.6], [0.7, 0.72, 0.74], [1.45, 1.4, 1.26]] as const;

/** A cobble's colour from two numbers, `a` which stone it is and `b` how light: `wet` in the water or at its edge, dark and with a film of green on it. */
export function cobbleTint(a: number, b: number, wet: boolean): THREE.Color {
  const [r, g, bl] = TONES[Math.min(TONES.length - 1, Math.floor(a * TONES.length))] ?? TONES[0];
  const light = 0.85 + b * 0.35;
  const c = new THREE.Color(r * light, g * light, bl * light);
  return wet ? c.multiplyScalar(0.34).lerp(new THREE.Color(0.17, 0.24, 0.09), 0.3 + b * 0.3) : c;
}

/** A chip of stone or gravel: a 20-faced lump a metre across, to be scaled down and flattened by its instance (the Old Pit's lane entrance's chippings). */
export function chippingGeometry(): THREE.IcosahedronGeometry {
  return new THREE.IcosahedronGeometry(1, 0);
}

/** A loose stone or cobble: a rounded lump, flattened, grey-brown. */
export function stoneModel(): THREE.BufferGeometry {
  return coloured(new THREE.IcosahedronGeometry(1, 1).scale(1, 0.55, 0.8), '#ffffff');
}

/** A tapered stem from `a` to `b` ([x, y, z]), radius `r0` to `r1`, its bark from the atlas's bark column (v up it, `v0` to `v1`). Non-indexed. */
function barkStem(a: Point3, b: Point3, r0: number, r1: number, v0 = 0, v1 = 1, sides = 5): THREE.BufferGeometry {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true).toNonIndexed();
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  geo.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  const uv = geo.attributes.uv;
  const [u0, u1] = ATLAS.bark;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + BARK_INSET + uv.getX(i) * (u1 - u0 - 2 * BARK_INSET), v0 + uv.getY(i) * (v1 - v0));
  const colors = new Float32Array(geo.attributes.position.count * 3).fill(1);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * A young birch (#1003), the first tree into waste ground: a white stem `height` m tall, a little crooked, `branches` slender side shoots up its top
 * two-thirds, and sprays of small leaves along each and at the top. A seedling at half a metre or a sapling at three, the bark and the leaves from
 * the atlas; its foot at the origin. For the pit's heaps, the sleepers under its container, and anywhere ground has been left. `facing` (radians,
 * the way `strip` takes a yaw) is for one growing against a wall: it leans that way and puts its shoots out on that side only. `mature` grows the
 * wood's silver birch instead (#848, `matureBirch`): a grown tree `height` m tall with `leaf` multiplied into its leaves.
 */
export function birchModel(
  random: Random, { height = 1, branches = 4, facing = null, mature = false, leaf = NO_TINT }: {
    height?: number, branches?: number, facing?: number | null, mature?: boolean, leaf?: Tint,
  } = {},
): THREE.BufferGeometry {
  if (mature) return matureBirch(random, height, leaf);
  const parts: THREE.BufferGeometry[] = [];
  const r0 = 0.006 + height * 0.012;
  const lean = facing === null ? (random() - 0.5) * 0.12 : 0.1 + random() * 0.06;
  const yaw0 = facing ?? random() * Math.PI * 2;
  const bend = [Math.cos(yaw0) * lean * height, Math.sin(yaw0) * lean * height];
  const stemAt = (t: number): number[] => [bend[0] * t * t + 0.03 * height * Math.sin(t * 7), height * t, bend[1] * t * t];
  const steps = 4;
  for (let i = 0; i < steps; i++) parts.push(barkStem(stemAt(i / steps), stemAt((i + 1) / steps), r0 * (1 - (i / steps) * 0.8), r0 * (1 - ((i + 1) / steps) * 0.8), i / steps, (i + 1) / steps));
  // A spray of leaves: two strips crossed, so it reads from the side as well as from above.
  const spray = (at: Point3, yaw: number, len: number, lean2: number): void => {
    for (const roll of [0, Math.PI / 2]) parts.push(strip({ x: at[0], y: at[1], z: at[2], yaw: yaw + roll * 0.25, len, width: Math.min(0.22, 0.1 + len * 0.35), lean: lean2 + (roll ? 0.35 : 0), droop: 0.35, segs: 3, col: 'birch', taper: 0.2 }));
  };
  for (let k = 0; k < branches; k++) {
    const t = 0.35 + (k / Math.max(1, branches)) * 0.55 + random() * 0.05;
    const from = stemAt(t);
    const yaw = facing === null ? yaw0 + k * 2.4 + random() * 0.6 : facing + (random() - 0.5) * 2.2;
    const blen = height * (0.25 + random() * 0.2) * (1.2 - t);
    const to = [from[0] + Math.cos(yaw) * blen, from[1] + blen * 0.55, from[2] + Math.sin(yaw) * blen];
    parts.push(barkStem(from, to, r0 * 0.35, r0 * 0.12, 0.6, 0.95, 4));
    spray(to, yaw, Math.min(0.4, 0.12 + height * 0.15), 0.9);
    spray([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], yaw + 1.2, Math.min(0.32, 0.1 + height * 0.12), 1.2);
  }
  for (let t = 0.45; t < 0.97; t += 0.13) spray(stemAt(t), facing === null ? random() * Math.PI * 2 : facing + (random() - 0.5) * 1.6, Math.min(0.34, 0.1 + height * 0.12), 1.0); // short shoots off the stem itself
  const top = stemAt(1);
  for (let k = 0; k < 3; k++) spray(top, facing === null ? yaw0 + (k * Math.PI * 2) / 3 : facing + (k - 1) * 0.9, Math.min(0.36, 0.12 + height * 0.14), 0.45);
  return merge(parts);
}

/**
 * Roots hanging out of a cut bank's topsoil (#1004): a tangle of seven or so brown roots, thick where they leave the soil and thinning to hair, coming
 * out along a metre of the edge and trailing down the face, lifting off it a little and curling, with a few fine strands among them. In a face's own
 * frame: x along the edge, +z down the face, +y out of it, the edge at the origin. The bark and hair from the atlas, browned by vertex colour.
 */
export function rootTangleModel(
  random: Random, { roots = 7, length = 0.75, steps = 3 }: { roots?: number, length?: number, steps?: number } = {},
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const brown = (g: THREE.BufferGeometry, shade: number): THREE.BufferGeometry => {
    const c = g.attributes.color;
    for (let i = 0; i < c.count; i++) c.setXYZ(i, 0.42 * shade, 0.3 * shade, 0.2 * shade);
    return g;
  };
  for (let i = 0; i < roots; i++) {
    const x0 = (random() - 0.5) * 1.0;
    const len = length * (0.4 + random() * 0.8);
    const r0 = 0.01 + random() * 0.016;
    const curl = (random() - 0.5) * 0.5;
    const lift = 0.05 + random() * 0.16;
    const at = (t: number): number[] => [x0 + curl * t * t * len, lift * Math.sin(t * Math.PI) - 0.01, -0.06 + t * len];
    const shade = 0.75 + random() * 0.5;
    for (let s = 0; s < steps; s++) parts.push(brown(barkStem(at(s / steps), at((s + 1) / steps), r0 * (1 - (s / steps) * 0.7), r0 * (1 - ((s + 1) / steps) * 0.7), s / steps, (s + 1) / steps, 3), shade));
  }
  for (let i = 0; i < 4; i++) {
    const g = strip({ x: (random() - 0.5) * 0.9, y: 0.01, yaw: Math.PI / 2 + (random() - 0.5) * 0.4, len: 0.2 + random() * 0.25, width: 0.03, lean: 1.45, droop: 0.05, segs: 2, col: 'blade', shade: '#6b5238' });
    parts.push(g);
  }
  return merge(parts);
}

// ---- The wood's trees (#848) ----
// Each is one geometry in the plants' material, so a tile of them is one draw: its stems and solid parts first (`userData.solid` triangles of them),
// then its leaf sprays, each a strip of `userData.spray` triangles, so `farTreeModel` can thin them. Their foot is at the origin.

/** A colour multiplied into a tree's leaves, [r, g, b]: 1 leaves the atlas's green as it is, and above 1 in red turns it gold (the autumn's, autumnView.ts). */
export type Tint = readonly [number, number, number];
const NO_TINT: Tint = [1, 1, 1];
const UP = new THREE.Vector3(0, 1, 0);
/** Segments along a leaf spray: two bend it enough and keep it to four triangles. */
const SPRAY_SEGS = 2;

/**
 * A tapered stem from `a` to `b`, radius `r0` to `r1`, `sides` faces round, with the bark column `col` laid across each face rather than once round it,
 * so a trunk half a metre across still shows its grain; v up it from `v0` to `v1`, its vertex colour `shade`. Non-indexed.
 */
function trunkStem(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, col: AtlasColumn, v0 = 0, v1 = 1, sides = 7, shade: THREE.ColorRepresentation = '#ffffff'): THREE.BufferGeometry {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true).toNonIndexed();
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  geo.translate(mid.x, mid.y, mid.z);
  const uv = geo.attributes.uv;
  const [u0, u1] = ATLAS[col];
  for (let t = 0; t < uv.count; t += 3) {
    const face = Math.floor(Math.min(uv.getX(t), uv.getX(t + 1), uv.getX(t + 2)) * sides + 1e-4);
    // Kept off the atlas's top and bottom rows, which the filtering blends with the other end of the column into a dark ring at a join.
    for (let i = t; i < t + 3; i++) uv.setXY(i, u0 + BARK_INSET + (uv.getX(i) * sides - face) * (u1 - u0 - 2 * BARK_INSET), 0.01 + (v0 + uv.getY(i) * (v1 - v0)) * 0.98);
  }
  const c = new THREE.Color(shade);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < geo.attributes.position.count; i++) c.toArray(colors, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * A stem through `points` (Vector3s) from radius `r0` to `r1`, its bark mirrored up it every `every` m so the joins don't show; `whole` lays the
 * column once up all of it. `flare` widens the foot of the first stretch, so a trunk spreads into the ground in one piece rather than a collar.
 */
function stemRun(
  points: THREE.Vector3[], r0: number, r1: number, col: AtlasColumn,
  { every = 2.2, whole = false, sides = 7, shade = '#ffffff', flare = 1 }: {
    every?: number, whole?: boolean, sides?: number, shade?: THREE.ColorRepresentation, flare?: number,
  } = {},
): THREE.BufferGeometry[] {
  const total = points.reduce((s, p, i) => s + (i ? p.distanceTo(points[i - 1]) : 0), 0);
  const out: THREE.BufferGeometry[] = [];
  let along = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const len = points[i].distanceTo(points[i + 1]);
    const ra = (r0 + (r1 - r0) * (along / total)) * (i ? 1 : flare);
    const rb = r0 + (r1 - r0) * ((along + len) / total);
    const v = (m: number): number => {
      if (whole) return m / total;
      const k = m / every;
      const f = k - Math.floor(k);
      return Math.floor(k) % 2 ? 1 - f : f; // up the column, then back down it, so each join meets its own row of pixels
    };
    // Each stretch runs a few centimetres into the next, so where the stem bends the two rims overlap rather than open a crack. Its bark and its taper run on
    // with it, a hair thinner, so it ends inside the next one: with its bark squeezed to end early, it jumped there in a line round the trunk.
    const past = i + 2 < points.length ? Math.min(0.05, rb * 0.3) : 0;
    const run = len + past;
    const at = (m: number): THREE.Vector3 => points[i].clone().lerp(points[i + 1], m / len);
    const thick = (m: number): number => (ra + ((rb - ra) * m) / len) * (past && m === run ? 0.99 : 1);
    // Cut where the bark turns back down the column, so a stretch never runs its texture from one side of a turn to the other squeezed flat.
    const cuts = [0];
    if (!whole) for (let m = (Math.floor(along / every + 1e-6) + 1) * every - along; m < run - 0.01; m += every) cuts.push(m);
    cuts.push(run);
    for (let j = 0; j + 1 < cuts.length; j++) {
      const [m0, m1] = [cuts[j], cuts[j + 1]];
      const from = along + m0;
      const rising = Math.floor(from / every + 1e-6) % 2 === 0;
      const to = j + 2 < cuts.length ? (rising ? 1 : 0) : v(along + run);
      out.push(trunkStem(at(m0), at(m1), thick(m0), thick(m1), col, v(from), to, sides, shade));
    }
    along += len;
  }
  return out;
}

/** `points` with one more `rise` m up the first stretch, so a `flare` spreads only the foot of the trunk. */
function withFoot(points: THREE.Vector3[], rise: number): THREE.Vector3[] {
  const [a, b] = points;
  return [a, a.clone().lerp(b, Math.min(0.5, rise / a.distanceTo(b))), ...points.slice(1)];
}

/** A bough of a tree: from `a` to `b`, radius `r0` to `r1`, `depth` forks from the trunk; `tip` where it ends in a twig with nothing growing on from it. */
interface Bough { a: THREE.Vector3; b: THREE.Vector3; r0: number; r1: number; depth: number; tip?: boolean }

/** `d` turned `angle` away from itself, round it by `az`. */
function kick(d: THREE.Vector3, angle: number, az: number): THREE.Vector3 {
  const side = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize().applyAxisAngle(d, az);
  return d.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle)).normalize();
}

/**
 * Boughs from `from` going `dir`: `fork` of them, `len` m and `radius` thick, then two or three from the end of each for `levels` more, each `shrink`
 * as long, turned out by `spread` and drawn up to the sky by `upward` (negative arches them over). Each is two pieces with a bend between.
 */
function branchOut(
  random: Random, from: THREE.Vector3, dir: THREE.Vector3,
  { fork, len, radius, levels, spread, upward, shrink, bend = 0.15, depth = 1 }: { fork: number, len: number, radius: number, levels: number, spread: number, upward: number, shrink: number, bend?: number, depth?: number },
  out: Bough[],
): void {
  for (let i = 0; i < fork; i++) {
    const d = kick(dir, spread * (0.7 + random() * 0.6), (i / fork) * TAU + random() * 1.1).lerp(UP, Math.max(0, upward)).normalize();
    if (upward < 0) d.y += upward; // arching over
    d.normalize();
    const l = len * (0.8 + random() * 0.4);
    const mid = from.clone().addScaledVector(d, l * 0.5);
    const d2 = kick(d, bend * random(), random() * TAU).lerp(UP, Math.max(0, upward) * 0.5).normalize();
    if (upward < 0) d2.y += upward * 1.5;
    d2.normalize();
    const end = mid.clone().addScaledVector(d2, l * 0.5);
    out.push({ a: from, b: mid, r0: radius, r1: radius * 0.82, depth }, { a: mid, b: end, r0: radius * 0.82, r1: radius * 0.62, depth, tip: levels === 0 });
    if (levels > 0) branchOut(random, end, d2, { fork: 2 + (random() < 0.4 ? 1 : 0), len: l * shrink, radius: radius * 0.6, levels: levels - 1, spread, upward, shrink, bend, depth: depth + 1 }, out);
  }
}

/** The boughs as bark, in the column `col`, mirrored every `every` m. */
const boughBark = (boughs: Bough[], col: AtlasColumn, every: number, shade: THREE.ColorRepresentation = '#ffffff'): THREE.BufferGeometry[] =>
  boughs.map((b) => trunkStem(b.a, b.b, b.r0, b.r1, col, 0, Math.min(1, b.a.distanceTo(b.b) / every), b.r0 > 0.08 ? 6 : 4, shade));

/**
 * A leaf spray's colour: the atlas's green times `leaf`, turned by a share of it that varies spray to spray, darker deeper in the crown (`inner` 0 out,
 * 1 in). Over 1 on the outside: a spray is lit on one face only, so it is brightened to stand with the farm's oaks, whose crowns are lit all over.
 */
function leafShade(random: Random, leaf: Tint, inner = 0): THREE.Color {
  const k = (1.12 + random() * 0.26) * (1 - inner * 0.25);
  const turn = 0.65 + random() * 0.35;
  return new THREE.Color(k * (1 + (leaf[0] - 1) * turn), k * (1 + (leaf[1] - 1) * turn), k * (1 + (leaf[2] - 1) * turn));
}

/** How far a spray is rolled about its own length from lying flat: well up from flat, so a crown seen from under it or beside it shows its leaves' faces. */
export const SPRAY_ROLL = 1.05;

/**
 * One spray from `at`, out towards `yaw`, `lean` from upright, rolled about its length by `SPRAY_ROLL` one way or the other (by its yaw, so the same
 * tree comes out the same): a strip lying flat on a level spray is seen from below as its dark back and from beside as a sliver, the shards that
 * made a crown look scribbled; rolled up, each spray shows a leafy face to someone on the ground, as the pit's crossed crown cards do.
 */
const spray = (at: THREE.Vector3, yaw: number, lean: number, len: number, width: number, droop: number, col: AtlasColumn, shade: THREE.Color): THREE.BufferGeometry => {
  const g = strip({ len, width, lean, droop, segs: SPRAY_SEGS, col, taper: 0.25, shade });
  const roll = Math.sin(yaw * 7.3 + lean * 3.1) > 0 ? SPRAY_ROLL : -SPRAY_ROLL;
  g.applyMatrix4(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.sin(lean), Math.cos(lean), 0), roll));
  g.rotateY(-yaw);
  g.translate(at.x, at.y, at.z);
  return g;
};

/** The way a bough points, as a yaw for `strip` and how far it leans from upright. */
const aim = (d: THREE.Vector3): { yaw: number, lean: number } => ({ yaw: Math.atan2(d.z, d.x), lean: Math.acos(Math.max(-1, Math.min(1, d.y))) });

/** A tree from its solid parts and its sprays, the sprays last, with how many triangles each is for the far version. */
function tree(solid: THREE.BufferGeometry[], sprays: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const body = merge(solid);
  const geo = sprays.length ? merge([body, ...sprays]) : body;
  geo.userData.solid = body.attributes.position.count / 3;
  geo.userData.spray = SPRAY_SEGS * 2;
  return geo;
}

/** Points along a bough, `share` of the way from its start. */
const along = (b: Bough, share: number): THREE.Vector3 => b.a.clone().lerp(b.b, share);

/**
 * An ash of the wood (#848), about `height` m: a straight pale trunk clear for a third of it, flared at the foot, four limbs curving up into a tall
 * open crown, its compound leaves in airy sprays at the ends of the twigs so the sky shows through, and bunches of keys. `leaf` tints the leaves.
 */
export function ashModel(random: Random, { height = 15, leaf = NO_TINT }: { height?: number, leaf?: Tint } = {}): THREE.BufferGeometry {
  const k = height / 15;
  const lean = new THREE.Vector3((random() - 0.5) * 0.3, 0, (random() - 0.5) * 0.3);
  const bole = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3(lean.x * t * t * 2, -0.25 + t * height * 0.4, lean.z * t * t * 2));
  const top = bole[bole.length - 1];
  const solid = stemRun(withFoot(bole, 1.1), 0.34 * k, 0.24 * k, 'ashBark', { flare: 1.45 });
  const boughs: Bough[] = [];
  branchOut(random, top, UP, { fork: 4, len: height * 0.3, radius: 0.2 * k, levels: 2, spread: 0.8, upward: 0.28, shrink: 0.72 }, boughs);
  solid.push(...boughBark(boughs, 'ashBark', 2.2));
  const sprays: THREE.BufferGeometry[] = [];
  const reach = height * 0.35;
  for (const b of boughs) {
    const out = b.b.clone().sub(b.a).normalize();
    const inner = 1 - Math.min(1, Math.hypot(b.b.x, b.b.z) / reach);
    const tip = b.tip === true;
    const n = tip ? 6 : b.depth >= 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const at = tip ? b.b : along(b, 0.4 + random() * 0.6);
      const { yaw } = aim(out);
      sprays.push(spray(at, yaw + (random() - 0.5) * 2.6, 0.5 + random() * 1.2, 1.7 * k, 0.85 * k, 0.35, 'ash', leafShade(random, leaf, inner)));
    }
    if (tip && random() < 0.3) { // a bunch of keys hanging from the twig's end
      for (let j = 0; j < 3; j++) solid.push(coloured(strip({ x: b.b.x, y: b.b.y, z: b.b.z, yaw: random() * TAU, len: 0.28, width: 0.07, lean: Math.PI - 0.3, droop: 0.1, segs: 1, col: 'white', taper: 0.4 }), '#a79a62'));
    }
  }
  return tree(solid, sprays);
}

/**
 * A beech of the wood (#848), about `height` m: a stout smooth grey trunk, limbs spreading wide from low down, and a dense crown of flat layered
 * sprays of dark glossy leaves that leaves little light under it. `leaf` tints the leaves (copper in autumn).
 */
export function beechModel(random: Random, { height = 18, leaf = NO_TINT }: { height?: number, leaf?: Tint } = {}): THREE.BufferGeometry {
  const k = height / 18;
  const bole = [0, 0.5, 1].map((t) => new THREE.Vector3((random() - 0.5) * 0.15 * t, -0.25 + t * height * 0.3, (random() - 0.5) * 0.15 * t));
  const leader = [bole[2], new THREE.Vector3(0.2, height * 0.5, -0.1), new THREE.Vector3(0.1, height * 0.68, 0.15)];
  const solid = [
    ...stemRun(withFoot(bole, 1.3), 0.52 * k, 0.42 * k, 'beechBark', { sides: 9, flare: 1.5 }),
    ...stemRun(leader, 0.4 * k, 0.16 * k, 'beechBark', { sides: 8 }),
  ];
  const boughs: Bough[] = [];
  branchOut(random, bole[2], UP, { fork: 4, len: height * 0.26, radius: 0.28 * k, levels: 2, spread: 1.0, upward: 0.08, shrink: 0.7, bend: 0.3 }, boughs);
  branchOut(random, leader[1], UP, { fork: 3, len: height * 0.22, radius: 0.17 * k, levels: 1, spread: 0.8, upward: 0.2, shrink: 0.75 }, boughs);
  solid.push(...boughBark(boughs, 'beechBark', 2.4));
  const sprays: THREE.BufferGeometry[] = [];
  const reach = height * 0.42;
  for (const b of boughs) {
    if (b.depth < 1) continue;
    const out = b.b.clone().sub(b.a).normalize();
    const inner = 1 - Math.min(1, Math.hypot(b.b.x, b.b.z) / reach);
    const n = b.tip === true ? 6 : b.depth >= 2 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const at = b.tip === true && i < 3 ? b.b : along(b, 0.3 + random() * 0.7);
      const { yaw } = aim(out);
      // Beech holds its leaves in fans near level, layer over layer, each drooping at its end: a flat one seen edge on was a blade.
      sprays.push(spray(at, yaw + (random() - 0.5) * 2.2, 1.15 + random() * 0.45, 2.3 * k, 1.3 * k, 0.35, 'beech', leafShade(random, leaf, inner)));
    }
  }
  return tree(solid, sprays);
}

/**
 * The wood's silver birch (#848), about `height` m: a slender white trunk to the top, black at its foot and marked black up it, a light crown of thin
 * branches rising then arching, and twigs hanging from them with their small leaves, so it is thin and lets the light through.
 */
function matureBirch(random: Random, height: number, leaf: Tint): THREE.BufferGeometry {
  const k = height / 12;
  const sway = random() * TAU;
  const trunk = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => new THREE.Vector3(Math.cos(sway) * 0.35 * t * t + 0.04 * Math.sin(t * 9), -0.2 + t * height, Math.sin(sway) * 0.35 * t * t));
  const solid = stemRun(trunk, 0.17 * k, 0.025, 'silverBark', { whole: true, sides: 7 });
  const sprays: THREE.BufferGeometry[] = [];
  const boughs: Bough[] = [];
  for (let i = 0; i < 11; i++) {
    const t = 0.32 + (i / 11) * 0.62;
    const seg = Math.min(trunk.length - 2, Math.floor(t * (trunk.length - 1)));
    const from = trunk[seg].clone().lerp(trunk[seg + 1], t * (trunk.length - 1) - seg);
    const d = kick(UP, 0.7 + random() * 0.3, i * 2.4 + random() * 0.6);
    branchOut(random, from, d, { fork: 1, len: height * 0.2 * (1.25 - t), radius: 0.035 * k, levels: 1, spread: 0.35, upward: -0.25, shrink: 0.7, bend: 0.4 }, boughs);
  }
  solid.push(...boughs.map((b) => trunkStem(b.a, b.b, b.r0, b.r1, 'silverBark', 0.55, 0.9, 4)));
  for (const b of boughs) {
    for (let i = 0; i < 4; i++) { // twigs hanging off it, the leaves along them
      const at = along(b, 0.2 + random() * 0.8);
      sprays.push(spray(at, random() * TAU, Math.PI - 0.25 - random() * 0.5, 1.4 * k, 0.7 * k, 0.05, 'birchSpray', leafShade(random, leaf, 0)));
    }
  }
  for (let i = 0; i < 6; i++) sprays.push(spray(trunk[5], random() * TAU, 0.5 + random() * 1.2, 1.2 * k, 0.6 * k, 0.4, 'birchSpray', leafShade(random, leaf, 0))); // the leader's tip
  // Twigs hanging all up the leader above the last bough, so the stem ends in leaves rather than standing bare above the crown.
  for (let i = 0; i < 8; i++) {
    const at = trunk[4].clone().lerp(trunk[5], 0.1 + (i / 8) * 0.85);
    sprays.push(spray(at, random() * TAU, Math.PI - 0.6 - random() * 0.7, 1.1 * k, 0.55 * k, 0.1, 'birchSpray', leafShade(random, leaf, 0)));
  }
  return tree(solid, sprays);
}

/**
 * A hazel of the wood (#848), about `height` m: a coppice stool with six to nine smooth brown stems leaning out from it, side shoots up them, sprays
 * of broad round toothed leaves, and catkins hanging in twos and threes. `leaf` tints the leaves (butter yellow in autumn).
 */
export function hazelModel(random: Random, { height = 4.5, leaf = NO_TINT }: { height?: number, leaf?: Tint } = {}): THREE.BufferGeometry {
  const bark = '#a88a74'; // the grey column browned, as hazel's shiny bark is
  // The stool: a low knuckled mound of old wood the stems rise out of, closed at the top. An upright ring of the same width read as a pot.
  const solid = [
    ...stemRun([new THREE.Vector3(0, -0.15, 0), new THREE.Vector3(0.02, 0.16, 0)], 0.48, 0.14, 'beechBark', { sides: 9, shade: '#8a7462' }),
    coloured(new THREE.CircleGeometry(0.14, 9).rotateX(-Math.PI / 2).translate(0.02, 0.16, 0).toNonIndexed(), '#5e4c3e'),
  ];
  const sprays: THREE.BufferGeometry[] = [];
  const stems = 6 + Math.floor(random() * 4);
  for (let s = 0; s < stems; s++) {
    const a = (s / stems) * TAU + random() * 0.6;
    const lean = 0.12 + random() * 0.35;
    const len = height * (0.75 + random() * 0.3);
    const r = 0.03 + random() * 0.028;
    const base = new THREE.Vector3(Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2);
    const pts = [0, 0.35, 0.7, 1].map((t) => base.clone().add(new THREE.Vector3(Math.cos(a) * Math.sin(lean) * len * t * (1 + t * 0.4), Math.cos(lean) * len * t, Math.sin(a) * Math.sin(lean) * len * t * (1 + t * 0.4))));
    solid.push(...stemRun(pts, r, r * 0.35, 'beechBark', { every: 6, sides: 5, shade: bark }));
    const top = pts[3];
    const boughs: Bough[] = [];
    branchOut(random, pts[1].clone().lerp(pts[2], 0.5), new THREE.Vector3(Math.cos(a), 0.9, Math.sin(a)).normalize(), { fork: 2, len: len * 0.3, radius: r * 0.5, levels: 0, spread: 0.7, upward: 0.2, shrink: 0.7 }, boughs);
    solid.push(...boughBark(boughs, 'beechBark', 6, bark));
    const shoots = [{ a: pts[1], b: pts[2] }, { a: pts[2], b: top }, ...boughs];
    for (const sh of shoots) {
      for (let i = 0; i < 3; i++) {
        const at = sh.a.clone().lerp(sh.b, 0.25 + random() * 0.75);
        sprays.push(spray(at, a + (random() - 0.5) * 3, 0.9 + random() * 0.7, 1.0, 0.5, 0.3, 'hazel', leafShade(random, leaf, 0.2)));
      }
    }
    for (let c = 0; c < 2 + Math.floor(random() * 3); c++) { // catkins, in twos and threes off a shoot
      const at = top.clone().lerp(pts[2], random() * 0.6);
      for (let j = 0; j < 2; j++) solid.push(coloured(strip({ x: at.x, y: at.y, z: at.z, yaw: random() * TAU, len: 0.07, width: 0.016, lean: Math.PI - 0.15 - random() * 0.3, droop: 0, segs: 1, col: 'white', taper: 0.2 }), '#b9b46a'));
    }
  }
  return tree(solid, sprays);
}

/**
 * A holly of the wood (#848), about `height` m: a smooth grey stem with short branches all the way up, shorter towards the top, and a dense dark cone
 * of glossy spined leaves with red berries. Evergreen: `leaf` is there for a tint, and autumn hands it none.
 */
export function hollyModel(random: Random, { height = 5, leaf = NO_TINT }: { height?: number, leaf?: Tint } = {}): THREE.BufferGeometry {
  const stem = [0, 0.5, 1].map((t) => new THREE.Vector3(0.05 * Math.sin(t * 5), -0.15 + t * height * 0.95, 0.04 * Math.cos(t * 4)));
  const grey = '#c9cdc2';
  const solid = stemRun(stem, 0.12 * (height / 5), 0.03, 'beechBark', { sides: 6, shade: grey });
  const sprays: THREE.BufferGeometry[] = [];
  const boughs: Bough[] = [];
  const n = 18;
  for (let i = 0; i < n; i++) {
    const t = 0.14 + (i / n) * 0.8;
    const from = stem[t < 0.5 ? 0 : 1].clone().lerp(stem[t < 0.5 ? 1 : 2], t < 0.5 ? t * 2 : t * 2 - 1);
    const d = kick(UP, 1.05 + random() * 0.3, i * 2.4 + random() * 0.5);
    branchOut(random, from, d, { fork: 1, len: height * 0.3 * (1.05 - t), radius: 0.03, levels: 0, spread: 0.3, upward: 0.1, shrink: 0.7 }, boughs);
  }
  solid.push(...boughBark(boughs, 'beechBark', 6, grey));
  for (const b of boughs) {
    const out = b.b.clone().sub(b.a).normalize();
    for (let i = 0; i < 6; i++) {
      // Thickest towards the bough's end and one spray on its tip, so the leaves hide the bare rod rather than hang off it.
      const at = i === 0 ? b.b : along(b, 0.3 + Math.sqrt(random()) * 0.7);
      sprays.push(spray(at, aim(out).yaw + (random() - 0.5) * 2.4, 0.6 + random() * 1.0, 0.9, 0.5, 0.1, 'holly', leafShade(random, leaf, 0.15)));
    }
  }
  for (let i = 0; i < 8; i++) sprays.push(spray(stem[2], random() * TAU, 0.2 + random() * 0.8, 0.8, 0.4, 0.15, 'holly', leafShade(random, leaf, 0)));
  return tree(solid, sprays);
}

/**
 * An old apple tree of a cottage garden (#1516), about `height` m: a short leaning trunk, four or five limbs spreading from head height into a low round crown of broad
 * leaves, and red and yellow apples hanging in it. Its foot is at the origin.
 */
export function appleModel(random: Random, { height = 3.6, leaf = NO_TINT }: { height?: number, leaf?: Tint } = {}): THREE.BufferGeometry {
  const lean = random() * TAU;
  const fork = new THREE.Vector3(Math.cos(lean) * 0.14, height * 0.3, Math.sin(lean) * 0.14);
  const bark = '#8f7d6c';
  const r = height * 0.03;
  const solid = stemRun(withFoot([new THREE.Vector3(0, -0.15, 0), new THREE.Vector3(fork.x * 0.3, height * 0.16, fork.z * 0.3), fork], 0.2), r, r * 0.8, 'ashBark', { sides: 7, shade: bark, flare: 1.35 });
  const boughs: Bough[] = [];
  branchOut(random, fork, UP, { fork: 5, len: height * 0.3, radius: r * 0.6, levels: 1, spread: 1.05, upward: 0.16, shrink: 0.72, bend: 0.5 }, boughs);
  solid.push(...boughBark(boughs, 'ashBark', 3, bark));
  const middle = new THREE.Vector3(fork.x, height * 0.62, fork.z);
  const sprays: THREE.BufferGeometry[] = [];
  for (const b of boughs.filter((q) => q.depth > 1 || q.a !== fork)) {
    for (let i = 0; i < 7; i++) {
      const at = along(b, 0.1 + random() * 0.9);
      const out = at.clone().sub(middle).normalize();
      sprays.push(spray(at, aim(out).yaw + (random() - 0.5) * 2.4, 0.2 + random() * 1.5, height * (0.15 + random() * 0.06), height * 0.15, 0.25, 'hazel', leafShade(random, leaf, at.distanceTo(middle) < height * 0.22 ? 0.7 : 0.1)));
    }
  }
  const tips = boughs.filter((b) => b.depth > 1);
  for (let i = 0; i < 16; i++) { // apples, a stalk's length under a twig
    const b = tips[Math.floor(random() * tips.length)];
    if (!b) continue;
    const at = along(b, 0.3 + random() * 0.7);
    solid.push(coloured(new THREE.SphereGeometry(0.038, 5, 4).translate(at.x + (random() - 0.5) * 0.12, at.y - 0.07, at.z + (random() - 0.5) * 0.12), random() < 0.65 ? '#b8322a' : '#c9b04a'));
  }
  return tree(solid, sprays);
}

/**
 * A garden shrub (#1516) about `height` m tall and nearly as wide: a dense dome of leaves from the ground up on a few hidden stems, its new growth lighter at the top,
 * with heads of blossom in `flower`'s colour over the outside of it, or none. `leaf` tints it, so a border's differ. Its foot is at the origin.
 */
export function gardenShrubModel(random: Random, { height = 1, leaf = NO_TINT, flower = null, column = 'hazel' }: { height?: number, leaf?: Tint, flower?: THREE.ColorRepresentation | null, column?: 'hazel' | 'alder' } = {}): THREE.BufferGeometry {
  const solid: THREE.BufferGeometry[] = [];
  const sprays: THREE.BufferGeometry[] = [];
  const turn = random() * TAU;
  for (let i = 0; i < 3; i++) {
    const a = turn + (i / 3) * TAU;
    solid.push(...stemRun([new THREE.Vector3(Math.cos(a) * 0.04, -0.08, Math.sin(a) * 0.04), new THREE.Vector3(Math.cos(a) * height * 0.2, height * 0.5, Math.sin(a) * height * 0.2)], 0.016, 0.008, 'beechBark', { sides: 4, shade: '#7c6a58' }));
  }
  const heads: THREE.Vector3[] = [];
  const n = 36;
  for (let i = 0; i < n; i++) {
    // Round and up the dome by the golden angle, so no side of it is left thin; the lowest lie out over the soil.
    const t = (i + 0.5) / n;
    const a = turn + i * 2.4 + random() * 0.4;
    const out = height * 0.42 * Math.sqrt(1 - t * t * 0.85);
    const at = new THREE.Vector3(Math.cos(a) * out * 0.6, height * (t < 0.45 ? t * 0.35 : 0.16 + (t - 0.45) * 0.95), Math.sin(a) * out * 0.6);
    const yaw = a + (random() - 0.5) * 0.7;
    const lean = 0.95 - t * 0.75 + (random() - 0.5) * 0.5;
    const len = height * (0.34 + random() * 0.1);
    sprays.push(spray(at, yaw, lean, len, height * 0.34, 0.12, column, leafShade(random, leaf, 0.7 * (1 - t))));
    // A head of blossom sits on its own spray's leaves, two thirds of the way up it.
    if (t > 0.12 && i % 3) heads.push(new THREE.Vector3(at.x + Math.cos(yaw) * Math.sin(lean) * len * 0.66, at.y + Math.cos(lean) * len * 0.66, at.z + Math.sin(yaw) * Math.sin(lean) * len * 0.66));
  }
  if (flower !== null) {
    const c = new THREE.Color(flower);
    for (const at of heads) {
      // A head of blossom is five petals' facets on a shallow cone, looking out and up from the bush.
      const out = new THREE.Vector3(at.x, height * 0.35, at.z).normalize();
      const head = new THREE.ConeGeometry(0.026 + random() * 0.014, 0.018, 5, 1, true).rotateY(random() * TAU).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, out));
      solid.push(coloured(head.translate(at.x, at.y, at.z), c.clone().offsetHSL(0, 0, (random() - 0.5) * 0.1)));
    }
  }
  return tree(solid, sprays);
}

/**
 * The wood's snag (#848): an oak dead on its feet, about `height` m, its bark mostly gone to bleached grey wood, the top snapped off in splinters,
 * a few broken limbs and one bare fork left, bracket fungus on its lower trunk, and a woodpecker's round hole that goes into it, facing +x (turn it to face
 * the way you'll see it from). No leaves.
 */
export function snagModel(random: Random, { height = 8 }: { height?: number } = {}): THREE.BufferGeometry {
  const k = height / 8;
  const R = 0.4 * k;
  const trunk = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3(0.12 * t * t, -0.2 + t * height, -0.06 * t));
  const radiusAt = (y: number): number => R * (1 - 0.35 * Math.min(1, y / height));
  const solid = [
    ...stemRun(withFoot(trunk, 1), R, R * 0.64, 'deadBark', { sides: 9, flare: 1.45 }),
  ];
  const top = trunk[3];
  // The snapped top: a stump of torn wood closing the trunk and splinters standing up round its rim.
  solid.push(trunkStem(top, top.clone().add(new THREE.Vector3(0.05, 0.3, 0)), R * 0.64, R * 0.2, 'deadBark', 0.2, 0.5, 9));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + random() * 0.5;
    const r = R * 0.55;
    const foot = top.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    solid.push(trunkStem(foot, foot.clone().add(new THREE.Vector3(Math.cos(a) * 0.08, 0.3 + random() * 0.7, Math.sin(a) * 0.08)), 0.07 * k, 0.008, 'deadBark', 0.3, 0.7, 4));
  }
  // Roots into the ground round its foot.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + random() * 0.6;
    const out = (0.9 + random() * 0.5) * k;
    solid.push(trunkStem(new THREE.Vector3(Math.cos(a) * R * 0.7, 0.3, Math.sin(a) * R * 0.7), new THREE.Vector3(Math.cos(a) * out, -0.2, Math.sin(a) * out), R * 0.45, R * 0.12, 'deadBark', 0, 0.4, 5));
  }
  // Broken limbs up it, snapped short, and one bare fork high up.
  const boughs: Bough[] = [];
  for (let i = 0; i < 5; i++) {
    const y = height * (0.3 + i * 0.13);
    const a = 0.6 + i * 2.3 + random() * 0.5; // never on the hole's side, +x
    const d = kick(UP, 0.9 + random() * 0.4, a);
    const from = new THREE.Vector3(Math.cos(a) * radiusAt(y) * 0.5, y, Math.sin(a) * radiusAt(y) * 0.5);
    const r = 0.1 * k * (1 - i * 0.1);
    boughs.push({ a: from, b: from.clone().addScaledVector(d, (0.4 + random() * 0.7) * k), r0: r, r1: r * 0.75, depth: 1 });
  }
  const forkAt = new THREE.Vector3(-0.1, height * 0.74, 0.05);
  branchOut(random, forkAt, new THREE.Vector3(-0.7, 0.7, 0.2).normalize(), { fork: 1, len: 2.2 * k, radius: 0.13 * k, levels: 1, spread: 0.5, upward: 0.2, shrink: 0.6 }, boughs);
  solid.push(...boughBark(boughs, 'deadBark', 1.8));
  // The woodpecker's hole: round, about 5 cm across, the pale chiselled rim round it and dark going into the wood.
  // The trunk's nine faces: the one nearest +x is the flat between its corners at 80 and 120 degrees (three's cylinder starts its corners at +z), so the
  // hole sits on that flat's middle, facing out of it, 3 mm proud, its rim set into it.
  const hy = height * 0.48;
  const ht = (hy + 0.2) / height;
  const turn = (100 * Math.PI) / 180;
  const n = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));
  const at = new THREE.Vector3(0.12 * ht * ht, hy, -0.06 * ht).addScaledVector(n, radiusAt(hy) * Math.cos(Math.PI / 9));
  const facing = (g: THREE.BufferGeometry, out: number): THREE.BufferGeometry => g.scale(1, 1.15, 1).rotateY(turn - Math.PI / 2).translate(at.x + n.x * out, at.y, at.z + n.z * out);
  solid.push(coloured(facing(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12, 1, false).rotateZ(Math.PI / 2), 0.003 - 0.06), '#0b0907'));
  solid.push(coloured(facing(new THREE.TorusGeometry(0.036, 0.01, 5, 14).rotateY(Math.PI / 2), 0.002), '#9a8768')); // chiselled wood, weathered: a bright rim read as a bolt hole
  // Bracket fungus: shelves low on the trunk, brown and banded on top, cream beneath, set into the wood.
  for (let i = 0; i < 3; i++) {
    const y = height * (0.12 + i * 0.07) + random() * 0.1;
    const a = Math.PI * 0.38 + i * 0.4; // round from the side the hole faces, so a shelf shows in profile from the track
    const w = (0.2 + random() * 0.08) * k;
    const r = radiusAt(y);
    const at = new THREE.Vector3(Math.cos(a) * (r - 0.03), y, Math.sin(a) * (r - 0.03));
    const shelf = (thick: number, lift: number, hex: string): THREE.BufferGeometry =>
      coloured(new THREE.CylinderGeometry(w, w * 0.9, thick, 10, 1, false, 0, Math.PI).scale(1, 1, 0.75).rotateY(-a).translate(at.x, at.y + lift, at.z), hex);
    solid.push(shelf(0.035, 0.02, '#7a5a38'), shelf(0.02, -0.005, '#e3d6b4'));
  }
  return tree(solid, []);
}

// ---- The landmark trees' crowns (#955) ----

/** The kinds of leaf a landmark tree's crown is cut from (landmarkProps.ts): each its own column of the atlas and its own material. */
export type LeafKind = 'oak' | 'ash' | 'alder';
export const LEAF_KINDS: readonly LeafKind[] = ['oak', 'ash', 'alder'];

/**
 * How each kind's sprays are cut: its atlas column (the ash's is the wood's, #848), a spray's length in metres (it is half as wide, `SPRAY_SHAPE`),
 * the pieces along it and how far it bends down over them, how far its length may tip out of the crown's surface (radians), how far it is drawn
 * towards level (0 not at all, 1 flat: an oak holds its shoots out level), and how much darker a spray in the middle of the crown is than one outside.
 */
export const LEAF_SPRAYS: Record<LeafKind, {
  col: AtlasColumn, len: number, segs: number, bend: number, tip: number, level: number, dark: number, shape?: number,
}> = {
  // The oak's card nearly square (`shape`, its length over its width; SPRAY_SHAPE otherwise): a rounded clump, where a long one read as a frond.
  oak: { col: 'oak', len: 2.3, segs: 1, bend: 0, tip: 0.5, level: 0.5, dark: 0.5, shape: 1.3 },
  ash: { col: 'ash', len: 1.7, segs: 2, bend: 0.25, tip: 0.7, level: 0.2, dark: 0.3 },
  alder: { col: 'alder', len: 1.3, segs: 1, bend: 0, tip: 0.5, level: 0.3, dark: 0.35 },
};

const leafMaterials = new Map<LeafKind, THREE.MeshLambertMaterial>();
/**
 * A kind of landmark leaf's material: the plants' material (the one shader program the atlas's plants share), one for each kind, made once and shared
 * by every tree of it, so the autumn turns each its own colour by the farm's own call (autumnView.ts `applyAutumnTint`, `AUTUMN_TINTS`).
 */
export function treeLeafMaterial(kind: LeafKind): THREE.MeshLambertMaterial {
  const made = leafMaterials.get(kind);
  if (made) return made;
  const m = keepsFullFarOff(crownLit(plantMaterial()));
  m.name = `${kind}Leaves`;
  leafMaterials.set(kind, m);
  return m;
}

/** Has a tree's material lit by its crown's shape from both faces: the landmark trees' leaves, and the willow's leaves and bark together (kits/willow.ts). */
export function crownLit(m: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
  // Lit by the crown's normal from whichever side a spray is seen: both faces drawn, a spray seen from behind would otherwise be lit as facing into
  // the crown, and the sprays on top of a crown, seen from the ground, came out black. One program for all four kinds.
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  m.customProgramCacheKey = (): string => 'crownLeaves';
  return m;
}

/** A clump of a crown: where it is, and how far round it its sprays reach. */
export interface LeafClump { at: THREE.Vector3; r: number }

/** A point in the unit ball, from three draws, the same three every time. */
function inBall(random: Random): THREE.Vector3 {
  const v = new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
  return v.lengthSq() > 1 ? v.normalize() : v;
}

/** A unit direction at right angles to `n`, turned `turn` (0..1 of a circle) round it. */
function across(n: THREE.Vector3, turn: number): THREE.Vector3 {
  return new THREE.Vector3().crossVectors(n, Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize().applyAxisAngle(n, turn * TAU);
}

/** A leaf card's corners, uvs, colour and normal, as `CardBuffer` collects them: each triangle wound so its front is the side its normal is on. */
export interface CardBuffer { pos: number[]; uv: number[]; col: number[]; nrm: number[] }

/**
 * A card from `foot` along `along`, its width along `side`, `len` long and `width` wide at its foot, in `segs` pieces bending down by `bend`, cut from
 * column `col`, or from u to u (v 0 at its foot, 1 at its tip), coloured `shade` and lit as `light`: a triangle whose front faced away from `light` is turned over,
 * so the side the light reaches is the side that is lit, whichever way round the card was laid.
 */
export function addCard(out: CardBuffer, foot: THREE.Vector3, along: THREE.Vector3, side: THREE.Vector3, len: number, width: number, segs: number, bend: number, col: AtlasColumn | readonly [number, number], shade: THREE.Color, light: THREE.Vector3): void {
  const [u0, u1] = (typeof col === 'string' ? ATLAS[col] : col).map((u, i) => u + (i ? -STRIP_INSET : STRIP_INSET));
  const at = (t: number): THREE.Vector3 => foot.clone().addScaledVector(along, len * t).add(new THREE.Vector3(0, -bend * len * t * t, 0));
  const half = (t: number): number => (width / 2) * (1 - 0.25 * t);
  const face = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  for (let i = 0; i < segs; i++) {
    const [ta, tb] = [i / segs, (i + 1) / segs];
    const a = at(ta);
    const b = at(tb);
    const corner = (p: THREE.Vector3, w: number, t: number): { p: THREE.Vector3, u: number, v: number } => ({ p: p.clone().addScaledVector(side, w), u: w < 0 ? u0 ?? NaN : u1 ?? NaN, v: t });
    const c = [corner(a, -half(ta), ta), corner(a, half(ta), ta), corner(b, half(tb), tb), corner(b, -half(tb), tb)];
    for (const [i0, i1, i2] of [[0, 1, 2], [0, 2, 3]]) {
      const p0 = c[i0 ?? 0];
      const p1 = c[i1 ?? 0];
      const p2 = c[i2 ?? 0];
      if (!p0 || !p1 || !p2) continue;
      face.crossVectors(e1.subVectors(p1.p, p0.p), e2.subVectors(p2.p, p0.p));
      for (const q of face.dot(light) < 0 ? [p0, p2, p1] : [p0, p1, p2]) {
        out.pos.push(q.p.x, q.p.y, q.p.z);
        out.uv.push(q.u, q.v);
        out.col.push(shade.r, shade.g, shade.b);
        out.nrm.push(light.x, light.y, light.z);
      }
    }
  }
}

/** The cards gathered as one non-indexed geometry. */
export function cardGeometry(b: CardBuffer): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
  return geo;
}

/** A spray's colour: `leaf` multiplied into the atlas's green, by a share that varies spray to spray, times `k` (how light it is here). */
export function sprayShade(random: Random, leaf: Tint, k: number): THREE.Color {
  const turn = 0.65 + random() * 0.35;
  return new THREE.Color(k * (1 + (leaf[0] - 1) * turn), k * (1 + (leaf[1] - 1) * turn), k * (1 + (leaf[2] - 1) * turn));
}

/**
 * A landmark tree's crown (#955): `cards` leaf sprays of `kind` (`LEAF_SPRAYS`) scattered through `clumps`, more in a bigger clump, each laid
 * across the crown's surface at a slant of its own rather than fanned from a point (a fan reads as a starburst) and rolled to face out of the crown
 * give or take, so from below and beside as well as above you see leaves' faces. No solid mass inside (it showed through as a faceted lump, #899):
 * the inside is sprays too, darker the deeper they are (`dark`), and lower down. Each spray is lit as the crown's outside is where it stands, so
 * the sun side of the crown is bright and the far side in shade. `size` scales a spray, `flat` how far the clumps reach up and down against
 * across, and `leaf` tints the leaves. Draws 13 from `random` a spray. One geometry for `treeLeafMaterial(kind)`, in the clumps' own space.
 */
export function leafCrown(
  random: Random, kind: LeafKind, clumps: LeafClump[],
  { cards, size = 1, flat = 0.75, leaf = NO_TINT }: { cards: number, size?: number, flat?: number, leaf?: Tint },
): THREE.BufferGeometry {
  const spec = LEAF_SPRAYS[kind];
  const out: CardBuffer = { pos: [], uv: [], col: [], nrm: [] };
  if (!clumps.length) return cardGeometry(out);
  const box = new THREE.Box3();
  for (const c of clumps) {
    box.expandByPoint(c.at.clone().add(new THREE.Vector3(c.r, c.r * flat, c.r)));
    box.expandByPoint(c.at.clone().sub(new THREE.Vector3(c.r, c.r * flat, c.r)));
  }
  const mid = box.getCenter(new THREE.Vector3());
  const R = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(0.5, 0.5, 0.5));
  const total = clumps.reduce((n, c) => n + c.r * c.r, 0);
  for (let i = 0; i < cards; i++) {
    let pick = random() * total;
    const clump = clumps.find((c) => (pick -= c.r * c.r) <= 0) ?? clumps[clumps.length - 1] ?? clumps[0];
    if (!clump) break;
    const toward = inBall(random);
    toward.setLength(0.4 + 0.6 * toward.length()); // most of a clump's sprays out towards its surface, where they are seen, a few further in
    const p = toward.multiply(new THREE.Vector3(clump.r, clump.r * flat, clump.r)).add(clump.at);
    const e = p.clone().sub(mid).divide(R); // where it is in the crown, the outside at 1
    const outward = e.clone().divide(R);
    if (outward.lengthSq() < 1e-6) outward.copy(UP);
    outward.normalize();
    const light = outward.clone().addScaledVector(UP, 0.25).normalize();
    // Turned towards facing out of the crown, but less up than out: a spray on top facing the sky is a streak from the ground, where it is seen from.
    const facing = outward.clone().addScaledVector(inBall(random), 0.6);
    facing.y *= 0.6;
    facing.normalize();
    const lie = across(facing, random());
    const tip = (random() * 2 - 1) * spec.tip;
    const along = lie.multiplyScalar(Math.cos(tip)).addScaledVector(facing, Math.sin(tip));
    along.y *= 1 - spec.level;
    along.normalize();
    const side = new THREE.Vector3().crossVectors(facing, along).normalize();
    const len = spec.len * size * (0.75 + random() * 0.5);
    const depth = Math.min(1, e.length());
    const low = Math.min(1, Math.max(0, (e.y + 1) / 2));
    const k = (1 - spec.dark * (1 - depth)) * (0.86 + 0.14 * low) * (0.88 + random() * 0.24);
    addCard(out, p.clone().addScaledVector(along, -len * 0.45), along, side, len, len / SPRAY_SHAPE, spec.segs, spec.bend, spec.col, sprayShade(random, leaf, k), light);
  }
  return cardGeometry(out);
}

/** A twig a crown's sprays hang from: from `a` (on its branch) to `b` (its tip). */
export interface Twig { a: THREE.Vector3; b: THREE.Vector3 }

/**
 * A crown of leaf sprays that grow from twigs (#955, the oaks' rebuild): `cards` sprays of `kind`, shared out among `twigs` evenly, each with its foot
 * on its twig (most towards the tip, as an oak's leaves crowd at the ends of its shoots) and reaching on out of the crown, so no spray floats off
 * a limb and every one is held by wood. The crown is the twigs' own box: a spray faces out of it give or take, less up than out (one facing the
 * sky is a streak from the ground), is lit as the crown's outside is where it grows, and is darker the deeper in and the lower it is, never black.
 * `size` scales a spray and `leaf` tints the leaves. One geometry for `treeLeafMaterial(kind)`, in the twigs' space.
 */
export function twigSprays(
  random: Random, kind: LeafKind, twigs: Twig[], { cards, size = 1, leaf = NO_TINT }: { cards: number, size?: number, leaf?: Tint },
): THREE.BufferGeometry {
  const spec = LEAF_SPRAYS[kind];
  const out: CardBuffer = { pos: [], uv: [], col: [], nrm: [] };
  if (!twigs.length) return cardGeometry(out);
  const box = new THREE.Box3();
  for (const t of twigs) box.expandByPoint(t.b);
  const mid = box.getCenter(new THREE.Vector3());
  const R = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(1, 1, 1));
  for (let i = 0; i < cards; i++) {
    const twig = twigs[i % twigs.length] ?? twigs[0];
    if (!twig) break;
    const dir = twig.b.clone().sub(twig.a).normalize();
    const foot = twig.a.clone().lerp(twig.b, 0.3 + 0.7 * Math.sqrt(random()));
    const e = foot.clone().sub(mid).divide(R); // where it is in the crown, the outside at 1
    const outward = e.clone().divide(R);
    if (outward.lengthSq() < 1e-6) outward.copy(UP);
    outward.normalize();
    const light = outward.clone().addScaledVector(UP, 0.9).normalize(); // up enough that the sprays under the rim are shaded, not black
    // Facing out level from the trunk, where the crown is seen from (the ground, round about), the low ones tipped down to be seen from under it.
    const level = e.clone().setY(0);
    if (level.lengthSq() < 1e-6) level.set(1, 0, 0);
    level.normalize();
    // Turned more at the rim, where facing straight out they were edge-on streaks seen along the outline.
    const turn = 0.45 + 0.35 * Math.max(0, Math.min(1, (e.length() - 0.75) / 0.25));
    const facing = level.clone().add(new THREE.Vector3(0, Math.min(0, e.y) * 1.4, 0)).addScaledVector(inBall(random), turn).normalize();
    // Along the twig and out level, laid in the plane the spray faces, turned a little either way: never all pointing at the sky (a starburst).
    // At the rim they droop and are shorter, so the outline rounds off rather than bristling with fronds.
    const depth = Math.min(1, e.length());
    const rim = Math.max(0, (depth - 0.75) / 0.25);
    const droop = rim * Math.max(0, Math.min(1, e.y * 3)); // the upper rim only: drooping below the middle they hung as a fringe under the crown
    const reach = dir.clone().multiplyScalar(0.5).addScaledVector(level, 0.8).addScaledVector(across(facing, random()), 0.6).addScaledVector(UP, -0.6 * droop);
    const along = reach.addScaledVector(facing, -reach.dot(facing)).normalize();
    along.y *= 1 - spec.level;
    along.normalize();
    const side = new THREE.Vector3().crossVectors(facing, along).normalize();
    const len = spec.len * size * (0.7 + random() * 0.5) * (1 - 0.3 * rim);
    const low = Math.min(1, Math.max(0, (e.y + 1) / 2));
    const k = Math.max(0.72, 1 - spec.dark * (1 - depth)) * (0.84 + 0.16 * low) * (0.9 + random() * 0.2);
    const wide = len / (spec.shape ?? SPRAY_SHAPE);
    addCard(out, foot.addScaledVector(along, -len * 0.08), along, side, len, wide, spec.segs, spec.bend, spec.col, sprayShade(random, leaf, k), light);
  }
  return cardGeometry(out);
}

/** Triangles a far tree's stems and solid parts are simplified to at most. */
export const FAR_STEM_TRIANGLES = 90;
/** One leaf spray in this many is kept in a far tree, each grown by `FAR_SPRAY_GROW` about its middle, so the crown keeps its mass. */
export const FAR_SPRAY_KEEP = 4;
export const FAR_SPRAY_GROW = 1.95;

/**
 * The far version of one of the wood's trees (#848): its stems and solid parts simplified by clustering (treeFar.ts `simplifyGeometry`, as the far
 * oak's trunk is), and one leaf spray in four grown about its middle to keep the crown's mass, in the same material, so a far tile is one draw.
 * The sprays kept are taken evenly from top to bottom of the crown, so the far tree keeps its height and its spread whatever order they were made in.
 */
export function farTreeModel(
  geo: THREE.BufferGeometry, { keep = FAR_SPRAY_KEEP, grow = FAR_SPRAY_GROW, stems = true }: { keep?: number, grow?: number, stems?: boolean } = {},
): THREE.BufferGeometry {
  const solid: unknown = geo.userData.solid;
  const sprayTris: unknown = geo.userData.spray;
  if (typeof solid !== 'number' || typeof sprayTris !== 'number') throw new TypeError('not one of the wood\'s trees'); // reading its parts threw
  const all = geo.attributes.position.count / 3;
  // A tree that stands alone keeps its trunk as it is (`userData.trunk`, how many of its first triangles are), as simplified it can go altogether (#1490).
  const trunk: unknown = geo.userData.trunk;
  const parts = !stems ? [] : typeof trunk === 'number' ? [sliceTriangles(geo, 0, trunk)] : [simplifyGeometry(sliceTriangles(geo, 0, solid), FAR_STEM_TRIANGLES).toNonIndexed()];
  const p = new THREE.Vector3();
  const sprays: Array<{ one: THREE.BufferGeometry, centre: THREE.Vector3 }> = [];
  for (let s = solid; s + sprayTris <= all; s += sprayTris) {
    const one = sliceTriangles(geo, s, s + sprayTris);
    const pos = one.attributes.position;
    const centre = new THREE.Vector3();
    for (let v = 0; v < pos.count; v++) centre.add(p.fromBufferAttribute(pos, v));
    sprays.push({ one, centre: centre.divideScalar(pos.count) });
  }
  // Highest first, then out from the middle at each height, so taking every `keep`th keeps the top, the edges and the skirt.
  sprays.sort((a, b) => b.centre.y - a.centre.y || Math.hypot(b.centre.x, b.centre.z) - Math.hypot(a.centre.x, a.centre.z));
  for (let i = 0; i < sprays.length; i += keep) {
    const { one, centre } = sprays[i];
    const pos = one.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      p.fromBufferAttribute(pos, v).sub(centre).multiplyScalar(grow).add(centre);
      pos.setXYZ(v, p.x, p.y, p.z);
    }
    parts.push(one);
  }
  const far = merge(parts);
  far.userData.solid = stems ? parts[0].attributes.position.count / 3 : 0;
  return far;
}

/** A shrub's far version keeps one spray in this many, grown by `FAR_SHRUB_GROW`, and no stems: seen past 60 m under the canopy it is a dark mass. */
export const FAR_SHRUB_KEEP = 8;
export const FAR_SHRUB_GROW = 2.6;

/**
 * The far version of one of the wood's shrubs, the hazel and the holly (#848): only a few of its sprays, grown to keep its mass, and none of its stems,
 * so the understorey seen from across the farm costs a quarter of what the trees' far versions do.
 */
export function farShrubModel(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  return farTreeModel(geo, { keep: FAR_SHRUB_KEEP, grow: FAR_SHRUB_GROW, stems: false });
}

/** How many leaf cards a hedge's ash has, four triangles each. */
const HEDGE_ASH_CARDS = 760;

/**
 * An ash standing in a hedge (#1490), about `height` m: grown in the open, so its trunk is short and its limbs start low and go on up round a leader
 * into a full domed crown with only chinks of sky through it, where the wood's `ashModel` is drawn up thin between its neighbours. Its crown is the lone
 * ash's (`leafCrown`), so it takes `treeLeafMaterial('ash')`, bark and all, one draw, and turns with the season.
 */
export function hedgeAshModel(random: Random, { height = 15 }: { height?: number } = {}): THREE.BufferGeometry {
  const k = height / 15;
  const sway = (): number => (random() - 0.5) * 0.3 * k;
  const stem = [
    new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(sway(), height * 0.13, sway()), new THREE.Vector3(sway(), height * 0.27, sway()),
    new THREE.Vector3(sway() * 2, height * 0.45, sway() * 2), new THREE.Vector3(sway() * 3, height * 0.64, sway() * 3), new THREE.Vector3(sway() * 3, height * 0.8, sway() * 3),
  ];
  const solid = stemRun(withFoot(stem, 1.1), 0.36 * k, 0.05 * k, 'ashBark', { flare: 1.45 }); // one run from root to top, so there is no step where the limbs leave it
  const trunk = merge(solid).attributes.position.count / 3;
  const boughs: Bough[] = [];
  branchOut(random, stem[2], UP, { fork: 5, len: height * 0.2, radius: 0.17 * k, levels: 2, spread: 0.95, upward: 0.24, shrink: 0.7 }, boughs);
  branchOut(random, stem[3], UP, { fork: 4, len: height * 0.17, radius: 0.12 * k, levels: 1, spread: 0.85, upward: 0.26, shrink: 0.7 }, boughs);
  branchOut(random, stem[4], UP, { fork: 3, len: height * 0.13, radius: 0.08 * k, levels: 1, spread: 0.7, upward: 0.3, shrink: 0.7 }, boughs);
  solid.push(...boughBark(boughs, 'ashBark', 2.2));
  // A dome: a skirt of clumps round the lower limbs, another higher and further in, its heart and its top, each a little out of true.
  const clumps: LeafClump[] = [];
  const ring = (n: number, out: number, y: number, r: number): void => {
    const turn = random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = turn + ((i + (random() - 0.5) * 0.5) / n) * TAU;
      const d = height * out * (0.88 + random() * 0.24);
      clumps.push({ at: new THREE.Vector3(Math.cos(a) * d, height * (y + (random() - 0.5) * 0.05), Math.sin(a) * d), r: height * r * (0.9 + random() * 0.2) });
    }
  };
  ring(8, 0.26, 0.45, 0.14);
  ring(6, 0.2, 0.63, 0.15);
  ring(3, 0.08, 0.79, 0.14);
  clumps.push({ at: new THREE.Vector3(0, height * 0.58, 0), r: height * 0.17 }, { at: new THREE.Vector3(stem[5].x, height * 0.87, stem[5].z), r: height * 0.1 });
  const crown = leanNormalsUp(leafCrown(random, 'ash', clumps, { cards: HEDGE_ASH_CARDS, size: 1.15 * k, flat: 0.85 }), 0.5); // its skirt lit a little by the sky, or it is black from the lane
  const body = merge(solid);
  const geo = merge([body, crown.index ? crown.toNonIndexed() : crown]);
  geo.userData.solid = body.attributes.position.count / 3;
  geo.userData.trunk = trunk;
  geo.userData.spray = LEAF_SPRAYS.ash.segs * 2;
  return geo;
}

/** The plants' material, for a sample of a plant geometry. */
const plantSample = (geo: THREE.BufferGeometry): THREE.Mesh => sampleMesh(geo, plantMaterial());
/** And of a plant whose model is lit as a clump, as the reed, the rush and the sedge are. */
const clumpSample = (geo: THREE.BufferGeometry): THREE.Mesh => sampleMesh(geo, litFromAbove(plantMaterial()));
const isLeafKind = (k: unknown): k is LeafKind => LEAF_KINDS.some((l) => l === k);
/** A ring of `n` points `r` out at height `y`, each with the way out there: where a sample's twigs start. */
const sampleRing = (n: number, r: number, y: number): Array<{ at: THREE.Vector3, out: THREE.Vector3 }> => Array.from({ length: n }, (_, i) => {
  const out = new THREE.Vector3(Math.cos((i / n) * Math.PI * 2), 0, Math.sin((i / n) * Math.PI * 2));
  return { at: out.clone().multiplyScalar(r).setY(y), out };
});
/** A sample crown of `kind`'s sprays: two clumps of leaves 4 m across. */
function crownSample(kind: LeafKind): THREE.Mesh {
  const clumps = [{ at: new THREE.Vector3(-0.8, 4, 0), r: 1.6 }, { at: new THREE.Vector3(0.9, 4.4, 0.3), r: 1.4 }];
  return sampleMesh(leafCrown(sampleRandom(), kind, clumps, { cards: 160 }), treeLeafMaterial(kind));
}
/** Sample sprays on twigs: a ring of twenty twigs reaching out and up from a point 3 m up. */
function twigSample(): THREE.Mesh {
  const twigs = sampleRing(20, 1.4, 3.6).map(({ at, out }) => ({ a: at.clone().multiplyScalar(0.3).setY(3), b: at.clone().addScaledVector(out, 0.4) }));
  return sampleMesh(twigSprays(sampleRandom(), 'oak', twigs, { cards: 120, size: 0.6 }), treeLeafMaterial('oak'));
}

/** What the nature kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Nature',
  about: 'Reeds, rushes, thistles, birch, rocks and the other plants and lumps of ground a place scatters, from one plant atlas',
  helpers: {
    patHeight: 'how high a cowpat stands at a point and where its folds and rim are, which its model and its picture are both worked out from',
    patTorn: 'whether a cowpat is torn away at a point of its rim, where its picture is cut out',
    patMaterial: 'the one material of every cowpat on the farm, its picture with it; cowpatModel is the piece',
    lingBends: 'packs how the ground bends under a clump of heather into its instance\'s colour, for heatherMaterial',
    brackenHeight: 'how high up a patch of bracken stands for the size it was dealt, as its material has it',
    brackenDown: 'how far down into the mat a frond of bracken has come, as its material has it',
    dressBracken: 'colours and stands every bed of bracken for a day, as brackenStands has it',
    gorseBloom: 'how much of a spray of gorse is in flower for the way it faces, as its material has it',
    leanToSlope: 'leans a plant\'s matrix to the ground under it, so its foot meets a bank all the way round',
    onSlope: 'packs the slope under a patch of bracken into its instance\'s colour, for brackenMaterial',
    drawPlantAtlas: 'paints the atlas onto a canvas handed in; plantAtlas is the piece',
    addCard: 'adds one leaf card to a buffer, for a tree of another kit that grows its own way (the willow)',
    cardGeometry: 'the cards of such a buffer as a geometry',
    sprayShade: 'a spray\'s colour, a little different each time',
    crownLit: 'has a tree\'s material lit by its crown\'s shape from both faces',
    fadesEdgeOn: 'fades a plant\'s cards out as they turn edge on to you, so none shows as a line',
    farTreeModel: 'makes the far version of one of the wood\'s trees from its geometry; each tree names it as its far version',
    farShrubModel: 'makes the lighter far version of one of the wood\'s shrubs (hazel, holly): a few sprays, no stems',
    weedModels: 'makes one of each weed a place asks for as [kind, model] pairs; weedModel is the piece',
    weedMaterial: 'hands a place the one shared material for a weed of a kind, so each page is drawn once',
    cobbleTint: 'a river cobble\'s tone, dry or wet',
    isStoneShape: 'says whether a name is one of rockGeometry\'s shapes',
    layStoneUvs: 'lays a stone\'s texture on it, a metre a tile, once a place has sized it',
    drawMoorPage: 'paints the Moor\'s page onto a canvas handed in; moorPlantAtlas is the piece',
    drawBeddingPage: 'paints the bedding page onto a canvas handed in; beddingMaterial is the piece',
    litFromAbove: 'lights both faces of a two-sided plant by its own normals, so a card\'s back is not drawn near black',
    bentLine: 'a stem\'s or a leaf\'s line on a painted sprig, for what paints one',
    sprigAt: 'where a painted line is part of the way along, for what paints a sprig',
    band: 'paints a stem or a blade along a line',
    leaf: 'paints a leaf along a line, its lighter half, its midrib and its teeth',
    dot: 'paints a seed or a floret',
    columnSpan: 'says where a column is across its page of the atlas',
  },
  pieces: [
    {
      name: 'plantAtlas', about: 'The one texture every plant is cut from: blades, plumes, rushes, thistles, docks, bark and birch leaves, the wood\'s barks and leaves (#848), and the landmark oaks\' and alders\' leaves (#955)',
      takes: 'nothing', sample: () => texturePanel(plantAtlas(), 3, 0.75),
    },
    {
      name: 'treeLeafMaterial', about: 'One kind of tree\'s leaves: the plants\' material on its own so the season tints it, lit by the crown\'s shape from both faces', takes: 'kind',
      kinds: LEAF_KINDS, sample: (kind = 'oak') => materialBall(treeLeafMaterial(isLeafKind(kind) ? kind : 'oak')),
    },
    {
      name: 'leafCrown', about: 'A tree\'s crown of leaf sprays filling clumps round its boughs\' ends, lit as the crown\'s outside, darker within, with no solid mass in it (the ash\'s and the alders\')', takes: 'random, kind, clumps, { cards, size, flat, leaf }',
      kinds: ['ash', 'alder'], sample: (kind = 'ash') => crownSample(isLeafKind(kind) ? kind : 'ash'),
    },
    {
      name: 'twigSprays', about: 'Leaf sprays growing from a tree\'s twigs, each with its foot on one and reaching out of the crown, lit as the crown\'s outside (the oaks\')',
      takes: 'random, kind, twigs, { cards, size, leaf }', sample: () => twigSample(),
    },
    { name: 'plantMaterial', about: 'The plants\' material: the atlas cut out, both faces, tinted by vertex colour', takes: 'nothing', sample: () => materialBall(plantMaterial()) },
    {
      name: 'strip', about: 'One textured strip of a plant, bowing over, from its foot at the origin', takes: '{ x, z, y, yaw, len, width, lean, droop, segs, col, taper, shade, face, root }',
      sample: () => plantSample(strip({ len: 0.8, width: 0.08 })),
    },
    { name: 'reedModel', about: 'A clump of common reed with plumes and dead stalks, about 1.6 m', takes: 'random, { height, blades, seeds, dead }', sample: () => clumpSample(reedModel(sampleRandom())) },
    { name: 'rushModel', about: 'A clump of rushes, the Moor\'s with its flowers on its stems', takes: 'random, { height, stems, onStem }', kinds: ['river', 'moor'], sample: (kind) => clumpSample(rushModel(sampleRandom(), { onStem: kind === 'moor' })) },
    { name: 'sedgeModel', about: 'A clump of sedge', takes: 'random, { height, blades }', sample: () => clumpSample(sedgeModel(sampleRandom())) },
    {
      name: 'tussockModel', about: 'A low tussock of grass, or the Moor\'s with fine blades, a straw skirt and a raised base', takes: 'random, { height, blades, width, straw, base, root }',
      kinds: ['meadow', 'moor'], sample: (kind) => plantSample(kind === 'moor' ? tussockModel(sampleRandom(), MOOR_TUSSOCK) : tussockModel(sampleRandom())),
    },
    { name: 'moorPlantAtlas', about: 'The Moor\'s page of the plants\' atlas: a cotton grass head (#1430)', takes: 'nothing', sample: () => texturePanel(moorPlantAtlas(), 1, 1) },
    { name: 'cottonHeadModel', about: 'A cotton grass head: a soft tuft of white hairs on crossed cards, the Moor\'s in June', takes: 'nothing', sample: () => sampleMesh(cottonHeadModel().scale(0.05, 0.065, 0.05), moorPlantMaterial()) },
    { name: 'moorPlantMaterial', about: 'The plants\' material on the Moor\'s page, for the cotton grass', takes: 'nothing', sample: () => materialBall(moorPlantMaterial()) },
    { name: 'heatherModel', about: 'A clump of ling heather, about 3 m across and knee high: fine-shooted sprigs standing on low bare branches, young, middling or old and leggy', takes: 'random, one of HEATHER_SHAPES', kinds: ['young', 'middling', 'old'],
      sample: (kind) => sampleMesh(heatherModel(sampleRandom(), HEATHER_SHAPES[kind === 'young' ? 0 : kind === 'old' ? 2 : 1]), heatherMaterial()) },
    { name: 'heatherMaterial', about: 'The heather\'s material on its own page: dark wood, the day\'s leaf colour and the day\'s colour on the shoots\' tops', takes: 'nothing', sample: () => materialBall(heatherMaterial()) },
    { name: 'brackenModel', about: 'A patch of a bracken bed, about 4 m across and waist high: overlapping fronds held near flat over their stalks, with where each lies once the bed has gone down', takes: 'random', sample: () => sampleMesh(brackenModel(sampleRandom()), brackenMaterial()) },
    { name: 'brackenMaterial', about: 'The bracken\'s one material on its own page, shared by every bed: green, turning or a brown mat as `dressBracken` has it for the day', takes: 'nothing', sample: () => materialBall(brackenMaterial()) },
    { name: 'gorseModel', about: 'A clump of gorse, about 1.9 m across and 1.3 m high: billows of spiny sprays over old stems in the shade, closed at the ground with the grass grown into it, filling GORSE_BOX', takes: 'random', sample: () => sampleMesh(gorseModel(sampleRandom()), gorseMaterial()) },
    { name: 'gorseMaterial', about: 'The gorse\'s one material on its own page: each spray flowers by how far it faces south where its clump stands', takes: 'nothing', sample: () => materialBall(gorseMaterial()) },
    { name: 'beddingMaterial', about: 'The village tubs\' and window boxes\' planting, one shared material with their clay, staves and soil on the same page (#1511); flowerClump and flowerTub plant with it', takes: 'nothing', sample: () => materialBall(beddingMaterial()) },
    { name: 'thistleModel', about: 'A thistle with its flower', takes: 'random, { height }', sample: () => plantSample(thistleModel(sampleRandom())) },
    { name: 'dockModel', about: 'A dock plant with its broad leaves and seed spike', takes: 'random, { height }', sample: () => plantSample(dockModel(sampleRandom())) },
    { name: 'weedModel', about: 'Any of the weeds every place grows (nettle, dock, grass, thistle, parsley), as the places make them (#1422)', takes: 'kind, random, { light, top }',
      kinds: [...WEED_KINDS], sample: (kind) => sampleMesh(weedModel(weedKind(kind), sampleRandom()), weedMaterial(weedKind(kind))) },
    {
      name: 'cowpatModel', about: 'A cowpat with grass at its rim: fresh, wet and slumped in folds, crusted over, or an old flat crust, pale and cracked, with the grass grown up round it', takes: 'random, age', kinds: [...PAT_AGES],
      sample: (kind) => sampleMesh(cowpatModel(sampleRandom(), PAT_AGES.find((a) => a === kind) ?? 'fresh'), patMaterial()),
    },
    {
      name: 'rockGeometry', about: 'A rock about 1 m across, base near y = 0, in one of four shapes, soil at its foot: the shape alone, for a place that sizes it and then lays its stone on with `layStoneUvs`', takes: 'random, detail, shape',
      kinds: STONE_SHAPE_NAMES, sample: (shape = 'boulder') => sampleMesh(laidRock(sampleRandom(), 3, isStoneShape(shape) ? shape : 'boulder'), fieldStoneMaterial()),
    },
    {
      name: 'laidRock', about: 'The same rock with its stone texture laid on, a tile a metre from the side each face looks, ready to be drawn', takes: 'random, detail, shape',
      kinds: STONE_SHAPE_NAMES, sample: (shape = 'boulder') => sampleMesh(laidRock(sampleRandom(), 3, isStoneShape(shape) ? shape : 'boulder'), fieldStoneMaterial()),
    },
    { name: 'rockMaterial', about: 'The rocks\' material: a stone texture under each rock\'s own tint, with moss on its north side', takes: 'random, kind', sample: () => materialBall(rockMaterial(sampleRandom())) },
    { name: 'pitStoneMaterial', about: 'The Old Pit\'s one stone material: flint and gravel set in sand, moss to the north', takes: 'nothing', sample: () => materialBall(pitStoneMaterial()) },
    { name: 'riverStoneMaterial', about: 'The river cobbles\' material: stone worn clean by water under each one\'s own tint, with no moss, and glossy where its tint is dark with wet', takes: 'random', sample: () => materialBall(riverStoneMaterial(sampleRandom())) },
    { name: 'fieldStoneMaterial', about: 'The field stones\' one material: thin beds, grain and lichen, moss to the north', takes: 'nothing', sample: () => materialBall(fieldStoneMaterial()) },
    { name: 'chippingGeometry', about: 'A chip of stone or gravel a metre across, scaled down by its instance', takes: 'nothing', sample: () => sampleMesh(chippingGeometry().translate(0, 1, 0)) },
    {
      name: 'cobbleGeometry', about: 'A river cobble: a rock worn round, flattened and longer than it is wide, about a metre each way from its middle, in `riverStoneMaterial`', takes: 'random, one of COBBLE_SHAPES',
      sample: () => sampleMesh(cobbleGeometry(sampleRandom(), COBBLE_SHAPES[0]).translate(0, 0.6, 0), riverStoneMaterial(sampleRandom())),
    },
    { name: 'stoneModel', about: 'A loose stone or cobble, flattened', takes: 'nothing', sample: () => plantSample(stoneModel().translate(0, 0.55, 0)) },
    {
      name: 'birchModel', about: 'A young birch with its white stem and sprays of leaves, its foot at the origin, or with `mature` a grown silver birch of the wood (the wood places that one with its far version)',
      takes: 'random, { height, branches, facing, mature, leaf }', kinds: ['young', 'grown'], far: 'farTreeModel',
      sample: (kind) => plantSample(kind === 'grown' ? birchModel(sampleRandom(), { height: 12, mature: true }) : birchModel(sampleRandom(), { height: 2 })),
    },
    { name: 'hedgeAshModel', about: 'An ash standing in a hedge, about 15 m: a short trunk and a full domed crown of the lone ash\'s leaves', takes: 'random, { height }', far: 'farTreeModel', sample: () => sampleMesh(hedgeAshModel(sampleRandom()), treeLeafMaterial('ash')) },
    { name: 'ashModel', about: 'An ash of the wood, about 15 m: a pale straight trunk and an open crown of compound leaves and keys', takes: 'random, { height, leaf }', far: 'farTreeModel', sample: () => plantSample(ashModel(sampleRandom())) },
    { name: 'beechModel', about: 'A beech of the wood, about 18 m: a smooth grey trunk, spreading limbs and a dense crown of dark glossy leaves', takes: 'random, { height, leaf }', far: 'farTreeModel', sample: () => plantSample(beechModel(sampleRandom())) },
    { name: 'hazelModel', about: 'A coppiced hazel, about 4.5 m: a stool of brown stems, round toothed leaves and catkins', takes: 'random, { height, leaf }', far: 'farShrubModel', sample: () => plantSample(hazelModel(sampleRandom())) },
    { name: 'appleModel', about: 'A cottage garden\'s apple tree: a short trunk, a low round crown and red apples in it', takes: 'random, { height, leaf }', sample: () => plantSample(appleModel(sampleRandom())) },
    {
      name: 'gardenShrubModel', about: 'A garden shrub: a dome of leaves from the ground up, in flower or not', takes: 'random, { height, leaf, flower, column }', kinds: ['flowering', 'green'],
      sample: (kind) => plantSample(gardenShrubModel(sampleRandom(), { flower: kind === 'green' ? null : '#c0568c', column: kind === 'green' ? 'alder' : 'hazel' })),
    },
    { name: 'hollyModel', about: 'A holly, about 5 m: a grey stem and a dense dark cone of spined glossy leaves with berries', takes: 'random, { height, leaf }', far: 'farShrubModel', sample: () => plantSample(hollyModel(sampleRandom())) },
    { name: 'snagModel', about: 'A dead standing oak, about 8 m: bleached wood, a snapped top, broken limbs, bracket fungus and a woodpecker hole facing +x', takes: 'random, { height }', far: 'farTreeModel', sample: () => plantSample(snagModel(sampleRandom())) },
    { name: 'rootTangleModel', about: 'Roots hanging from a cut bank\'s edge, x along the edge and +z down the face', takes: 'random, { roots, length, steps }', sample: () => plantSample(rootTangleModel(sampleRandom())) },
  ],
};
