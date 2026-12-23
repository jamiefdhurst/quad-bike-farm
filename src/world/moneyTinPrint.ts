// The money in the tin, drawn (#1390): one canvas for every coin's faces and edges and one for both notes and the paper edges of a bundle, each
// made once and shared by every coin and note, and the coins', stacks', notes' and bundles' shapes with their texture coordinates pointed at
// their part of the canvas. Made up, never copied: an invented head and a crest of wheatsheaves on the coins, an invented portrait and no
// bank's wording on the notes. The materials are moneyTin.ts's; this only draws and shapes.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from './outbuildingProps.ts';
import { boardFont } from './boardFont.ts';

/** The three coins: small copper, larger silver and the two-tone pound. Real sizes, in metres: radius, thickness, sides (0 round). */
export const COINS = {
  copper: { r: 0.0102, t: 0.00165, sides: 0 }, // a penny, 20.3 mm
  silver: { r: 0.01225, t: 0.00185, sides: 0 }, // a ten pence, 24.5 mm
  pound: { r: 0.0117, t: 0.0028, sides: 12 }, // the twelve-sided pound, 23.4 mm
} as const;
export type CoinKind = keyof typeof COINS;

/** The two notes: a brown ten and a blue five. */
export type NoteKind = 'brown' | 'blue';

/** A loose note's size, in metres: a little under a real one, as the tin's notes always were, so each lies where it did. */
// A sheet is drawn 0.8 mm thick (a real note is about 0.1), so a bundle reads as a block of notes and the top step's three still pile under the lid.
export const NOTE = { long: 0.108, wide: 0.058, sheet: 0.0008 };

interface Metal { light: string; base: string; dark: string; ink: string }
const METALS: Record<'copper' | 'silver' | 'gold', Metal> = {
  copper: { light: '#f2b88f', base: '#b66a3e', dark: '#5e2e14', ink: 'rgba(72,30,10,0.6)' },
  silver: { light: '#fbfcfd', base: '#c2c6cc', dark: '#6c7178', ink: 'rgba(48,52,58,0.55)' },
  gold: { light: '#f8e6a0', base: '#cda645', dark: '#755716', ink: 'rgba(88,58,10,0.6)' },
};

// The coin canvas: 512 by 256, cells of 128. Row one: copper head, copper crest, silver head, silver crest; row two: the pound's head and crest,
// then the three edges, a strip each.
const COIN_W = 512;
const COIN_H = 256;
const CELL = 128;
const FACES: Record<CoinKind, { head: [number, number], crest: [number, number], edge: number }> = {
  copper: { head: [0, 0], crest: [1, 0], edge: 0 },
  silver: { head: [2, 0], crest: [3, 0], edge: 1 },
  pound: { head: [0, 1], crest: [1, 1], edge: 2 },
};
const EDGE_H = 42;

/** An invented head in profile, facing right, in a unit box about 2 high: a bust with its hair tied back, no one in particular. */
function headPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-0.62, 1.0);
  ctx.bezierCurveTo(-0.6, 0.65, -0.55, 0.45, -0.62, 0.28);
  ctx.bezierCurveTo(-0.95, 0.05, -0.92, -0.62, -0.42, -0.9);
  ctx.bezierCurveTo(-0.05, -1.08, 0.38, -0.92, 0.46, -0.58);
  ctx.bezierCurveTo(0.5, -0.42, 0.5, -0.3, 0.56, -0.2);
  ctx.lineTo(0.74, 0.04);
  ctx.lineTo(0.56, 0.12);
  ctx.bezierCurveTo(0.6, 0.2, 0.6, 0.26, 0.55, 0.3);
  ctx.bezierCurveTo(0.6, 0.36, 0.56, 0.5, 0.46, 0.56);
  ctx.bezierCurveTo(0.3, 0.62, 0.18, 0.62, 0.14, 0.66);
  ctx.bezierCurveTo(0.12, 0.8, 0.2, 0.92, 0.3, 1.0);
  ctx.closePath();
}

/** A shield of the farm's own crest: a chevron between three wheatsheaves, in a unit box about 2 high. */
function shieldPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-0.72, -0.9);
  ctx.lineTo(0.72, -0.9);
  ctx.lineTo(0.72, 0.15);
  ctx.quadraticCurveTo(0.68, 0.75, 0, 1.0);
  ctx.quadraticCurveTo(-0.68, 0.75, -0.72, 0.15);
  ctx.closePath();
}

/** Something raised on a coin: its shadow to the lower right, its lit face, and an edge of light to the upper left. */
function raised(ctx: CanvasRenderingContext2D, path: () => void, m: Metal, px: number): void {
  ctx.save();
  ctx.translate(px * 0.9, px * 0.9);
  path();
  ctx.fillStyle = m.dark;
  ctx.globalAlpha = 0.55;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(-px * 0.5, -px * 0.5);
  path();
  ctx.fillStyle = m.light;
  ctx.globalAlpha = 0.7;
  ctx.fill();
  ctx.restore();
  path();
  ctx.fillStyle = m.base;
  ctx.fill();
}

/** A ring of tiny raised letters round a coin's face, with a gap at the foot, standing for its legend. */
function legend(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, m: Metal, seed: number): void {
  for (let a = 0.62 * Math.PI; a < 2.38 * Math.PI; a += 0.115) {
    const gap = (Math.sin(a * 7.3 + seed) + 1) * 0.5;
    if (gap > 0.86) continue; // a space between words
    const w = 2 + gap * 3;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = m.ink;
    ctx.fillRect(-w / 2, -3.5, w, 7);
    ctx.fillStyle = m.light;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(-w / 2 - 0.8, -4.3, w, 1.2);
    ctx.restore();
  }
}

/** One face of a coin in its cell: the disc lit from the upper left, a raised rim, the legend, and the head or the crest. */
function coinFace(ctx: CanvasRenderingContext2D, col: number, row: number, kind: CoinKind, face: 'head' | 'crest'): void {
  const cx = col * CELL + CELL / 2;
  const cy = row * CELL + CELL / 2;
  const R = CELL / 2 - 2;
  const outer = kind === 'pound' ? METALS.gold : METALS[kind];
  const inner = kind === 'pound' ? METALS.silver : outer;
  const disc = (r: number, m: Metal): void => {
    const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.1, cx, cy, r * 1.25);
    g.addColorStop(0, m.light);
    g.addColorStop(0.45, m.base);
    g.addColorStop(1, m.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  disc(R, outer);
  const field = kind === 'pound' ? R * 0.66 : R - 9; // the flat field inside the rim (the pound's silver middle)
  if (kind === 'pound') {
    disc(field, inner);
    ctx.strokeStyle = METALS.gold.dark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, field, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The raised rim: light on the upper left, shadow on the lower right, and a fine line where it meets the field.
  ctx.lineWidth = 4;
  ctx.strokeStyle = outer.light;
  ctx.beginPath();
  ctx.arc(cx, cy, R - 3, Math.PI * 0.75, Math.PI * 1.75);
  ctx.stroke();
  ctx.strokeStyle = outer.dark;
  ctx.beginPath();
  ctx.arc(cx, cy, R - 3, Math.PI * 1.75, Math.PI * 2.75);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = outer.ink;
  ctx.beginPath();
  ctx.arc(cx, cy, R - 7, 0, Math.PI * 2);
  ctx.stroke();
  legend(ctx, cx, cy, kind === 'pound' ? R * 0.83 : R - 14, outer, col * 3 + row);
  const s = kind === 'pound' ? field * 0.62 : R * 0.42;
  ctx.save();
  if (face === 'head') {
    ctx.translate(cx, cy + s * 0.05);
    ctx.scale(s, s);
    raised(ctx, () => headPath(ctx), inner, 3 / s);
    headPath(ctx); // its outline, so the head reads at arm's length
    ctx.strokeStyle = inner.ink;
    ctx.lineWidth = 2.4 / s;
    ctx.stroke();
    // The eye, the ear, the hair tied back with a ribbon, and the cut of the bust.
    ctx.strokeStyle = inner.ink;
    ctx.lineWidth = 1.6 / s;
    ctx.beginPath();
    ctx.moveTo(0.28, -0.32);
    ctx.lineTo(0.4, -0.3);
    ctx.moveTo(-0.12, -0.18);
    ctx.arc(-0.18, -0.12, 0.1, -1.2, 2);
    for (let k = 0; k < 5; k++) {
      ctx.moveTo(0.3 - k * 0.16, -0.82 + k * 0.05);
      ctx.quadraticCurveTo(-0.4 - k * 0.04, -0.6 + k * 0.12, -0.7 + k * 0.03, -0.05 + k * 0.08);
    }
    ctx.moveTo(-0.62, 0.22);
    ctx.lineTo(-0.82, 0.42);
    ctx.moveTo(-0.6, 0.24);
    ctx.lineTo(-0.72, 0.5);
    ctx.moveTo(-0.62, 1.0);
    ctx.lineTo(0.3, 1.0);
    ctx.stroke();
  } else {
    ctx.translate(cx, cy - s * 0.25);
    ctx.scale(s * 0.85, s * 0.85);
    raised(ctx, () => shieldPath(ctx), inner, 3 / s);
    ctx.strokeStyle = inner.ink;
    ctx.lineWidth = 2.2 / s;
    shieldPath(ctx);
    ctx.stroke();
    ctx.beginPath(); // the chevron
    ctx.moveTo(-0.6, 0.35);
    ctx.lineTo(0, -0.2);
    ctx.lineTo(0.6, 0.35);
    ctx.lineWidth = 5 / s;
    ctx.stroke();
    for (const [x, y] of [[-0.38, -0.55], [0.38, -0.55], [0, 0.48]]) { // three wheatsheaves: a bound bunch of stalks
      ctx.lineWidth = 1.4 / s;
      ctx.beginPath();
      for (let k = -2; k <= 2; k++) {
        ctx.moveTo(x + k * 0.03, y + 0.2);
        ctx.lineTo(x + k * 0.07, y - 0.18);
      }
      ctx.moveTo(x - 0.08, y + 0.02);
      ctx.lineTo(x + 0.08, y + 0.02);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.fillStyle = inner.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = boardFont('label', Math.round(s * 0.62), 'bold');
    ctx.fillText(kind === 'silver' ? '10' : '1', cx, cy + s * 0.78);
  }
  ctx.restore();
  // Wear: fine scratches and a little tarnish, so no two cells read as new.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  for (let k = 0; k < 14; k++) {
    const a = k * 2.39 + col;
    const d = ((k * 37) % 50) / 50;
    ctx.strokeStyle = k % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R * d, cy + Math.sin(a) * R * d);
    ctx.lineTo(cx + Math.cos(a + 0.6) * R * (d + 0.2), cy + Math.sin(a + 0.4) * R * (d + 0.15));
    ctx.stroke();
  }
  const tarnish = ctx.createRadialGradient(cx + R * 0.3, cy + R * 0.35, R * 0.1, cx + R * 0.3, cy + R * 0.35, R * 0.9);
  tarnish.addColorStop(0, kind === 'copper' ? 'rgba(60,30,15,0.28)' : 'rgba(40,40,30,0.16)');
  tarnish.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tarnish;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();
}

/** A coin's edge as a strip: milled all round, the pound's milled and plain by turns on its twelve sides. */
function coinEdge(ctx: CanvasRenderingContext2D, k: number, m: Metal, pound: boolean): void {
  const x0 = 2 * CELL;
  const y0 = CELL + k * EDGE_H;
  const g = ctx.createLinearGradient(0, y0, 0, y0 + EDGE_H);
  g.addColorStop(0, m.dark);
  g.addColorStop(0.35, m.light);
  g.addColorStop(0.6, m.base);
  g.addColorStop(1, m.dark);
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, CELL, EDGE_H);
  const side = CELL / 12;
  for (let x = 0; x < CELL; x += 3) {
    if (pound && Math.floor(x / side) % 2) continue; // the plain sides
    ctx.fillStyle = m.ink;
    ctx.fillRect(x0 + x, y0 + 4, 1.3, EDGE_H - 8);
  }
}

let coinCanvas: THREE.CanvasTexture | null = null;

/** Every coin's faces and edges on one canvas, made the first time it is asked for and shared by every coin after. */
export function coinSheet(): THREE.CanvasTexture {
  coinCanvas ??= canvasTexture(COIN_W, COIN_H, (ctx) => {
    ctx.fillStyle = '#777';
    ctx.fillRect(0, 0, COIN_W, COIN_H);
    for (const kind of ['copper', 'silver', 'pound'] as const) {
      const f = FACES[kind];
      coinFace(ctx, f.head[0], f.head[1], kind, 'head');
      coinFace(ctx, f.crest[0], f.crest[1], kind, 'crest');
    }
    coinEdge(ctx, 0, METALS.copper, false);
    coinEdge(ctx, 1, METALS.silver, false);
    coinEdge(ctx, 2, METALS.gold, true);
  });
  coinCanvas.wrapS = coinCanvas.wrapT = THREE.ClampToEdgeWrapping;
  return coinCanvas;
}

/** Points a cell's own 0..1 coordinates at a rectangle of a canvas w by h (in its pixels, y down), a little in from its edges. */
const toCell = (w: number, h: number, x: number, y: number, cw: number, ch: number, inset = 2) => (u: number, v: number): [number, number] => [
  (x + inset + u * (cw - 2 * inset)) / w,
  1 - (y + inset + (1 - v) * (ch - 2 * inset)) / h,
];

const coinShapes = new Map<CoinKind, THREE.CylinderGeometry>();

/** A coin of a kind, lying flat, its head up (+y) and its crest down: shared by every coin of the kind. */
export function coinGeometry(kind: CoinKind): THREE.CylinderGeometry {
  const had = coinShapes.get(kind);
  if (had) return had;
  const { r, t, sides } = COINS[kind];
  const g = new THREE.CylinderGeometry(r, r, t, sides || 28, 1);
  const f = FACES[kind];
  const head = toCell(COIN_W, COIN_H, f.head[0] * CELL, f.head[1] * CELL, CELL, CELL, 4);
  const crest = toCell(COIN_W, COIN_H, f.crest[0] * CELL, f.crest[1] * CELL, CELL, CELL, 4);
  const edge = toCell(COIN_W, COIN_H, 2 * CELL, CELL + f.edge * EDGE_H, CELL, EDGE_H, 3);
  const uv = g.getAttribute('uv');
  const normal = g.getAttribute('normal');
  for (let i = 0; i < uv.count; i++) {
    const ny = normal.getY(i);
    const [u, v] = (ny > 0.5 ? head : ny < -0.5 ? crest : edge)(uv.getX(i), uv.getY(i));
    uv.setXY(i, u, v);
  }
  coinShapes.set(kind, g);
  return g;
}

/**
 * A short stack of `n` coins standing on its foot at the origin, a little uneven: each coin pushed off the one under it and turned, by a fixed
 * pattern so the same stack always stands the same way. One shape, so the stack is one mesh.
 */
export function stackGeometry(kind: CoinKind, n: number, lean = 1): THREE.BufferGeometry {
  const { t } = COINS[kind];
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const off = 0.0011 * lean + (i === n - 1 ? 0.0018 : 0); // the top coin slid a little further, as it was put on last
    const tip = i === n - 1 ? 0.07 : 0.03; // and the top one tipped on the edge of the one under it
    e.set(Math.sin(i * 1.7) * tip, i * 1.13, Math.cos(i * 2.1) * tip);
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(Math.sin(i * 2.3 + n) * off, t * (i + 0.5), Math.cos(i * 1.9 + n) * off), q, new THREE.Vector3(1, 1, 1));
    parts.push(coinGeometry(kind).clone().applyMatrix4(m));
  }
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('a stack of coins did not merge');
  for (const p of parts) p.dispose();
  return merged;
}

// The note canvas: 512 wide, a note 276 high for each of the two, then the paper edges of a bundle of each.
const NOTE_W = 512;
const NOTE_H = 276;
const NOTE_CANVAS_H = 640;
const EDGES_Y = 2 * 280;
const NOTES: Record<NoteKind, { y: number, value: string, word: string, paper: string, tint: string, ink: string, accent: string }> = {
  brown: { y: 0, value: '10', word: 'TEN POUNDS', paper: '#efe2c9', tint: '#c39062', ink: '#4f2d14', accent: '#9a5a2a' },
  blue: { y: 280, value: '5', word: 'FIVE POUNDS', paper: '#e2ebef', tint: '#86abc2', ink: '#1d3c59', accent: '#3a6d8f' },
};

/** An invented portrait in an oval panel, head and shoulders turned a little to the left, drawn in tone and line in the note's ink. */
function portrait(ctx: CanvasRenderingContext2D, cx: number, cy: number, n: typeof NOTES.brown): void {
  const rx = 68;
  const ry = 92;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  const back = ctx.createRadialGradient(cx, cy - 10, 20, cx, cy, ry * 1.1);
  back.addColorStop(0, n.paper);
  back.addColorStop(1, n.tint);
  ctx.fillStyle = back;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  for (let y = cy - ry; y < cy + ry; y += 4) { // the engraved background's fine lines
    ctx.strokeStyle = 'rgba(0,0,0,0.07)';
    ctx.beginPath();
    ctx.moveTo(cx - rx, y);
    ctx.lineTo(cx + rx, y + 6);
    ctx.stroke();
  }
  ctx.fillStyle = n.ink;
  ctx.globalAlpha = 0.75; // the coat over the shoulders
  ctx.beginPath();
  ctx.moveTo(cx - 80, cy + ry);
  ctx.bezierCurveTo(cx - 70, cy + 40, cx - 40, cy + 28, cx - 12, cy + 26);
  ctx.lineTo(cx + 14, cy + 26);
  ctx.bezierCurveTo(cx + 44, cy + 28, cx + 70, cy + 44, cx + 80, cy + ry);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = n.paper; // a white collar
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy + 22);
  ctx.lineTo(cx, cy + 50);
  ctx.lineTo(cx + 22, cy + 22);
  ctx.lineTo(cx + 10, cy + 30);
  ctx.lineTo(cx, cy + 38);
  ctx.lineTo(cx - 10, cy + 30);
  ctx.fill();
  ctx.fillStyle = n.tint; // the neck and the face, lit from the left
  ctx.fillRect(cx - 9, cy + 4, 18, 26);
  const face = ctx.createLinearGradient(cx - 30, 0, cx + 30, 0);
  face.addColorStop(0, n.paper);
  face.addColorStop(1, n.tint);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.ellipse(cx - 2, cy - 22, 25, 33, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = n.ink; // hair swept up into a bun at the back
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy - 14);
  ctx.bezierCurveTo(cx - 34, cy - 52, cx - 4, cy - 66, cx + 22, cy - 50);
  ctx.bezierCurveTo(cx + 30, cy - 40, cx + 28, cy - 24, cx + 24, cy - 16);
  ctx.bezierCurveTo(cx + 18, cy - 36, cx - 6, cy - 44, cx - 22, cy - 34);
  ctx.bezierCurveTo(cx - 24, cy - 26, cx - 24, cy - 18, cx - 28, cy - 14);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 18, cy - 56, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = n.ink; // the features, in a few lines
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy - 26);
  ctx.lineTo(cx - 6, cy - 27);
  ctx.moveTo(cx + 4, cy - 27);
  ctx.lineTo(cx + 12, cy - 26);
  ctx.moveTo(cx - 3, cy - 24);
  ctx.lineTo(cx - 6, cy - 12);
  ctx.lineTo(cx - 1, cy - 11);
  ctx.moveTo(cx - 9, cy - 3);
  ctx.quadraticCurveTo(cx - 2, cy, cx + 6, cy - 3);
  ctx.stroke();
  for (let k = 0; k < 9; k++) { // the shading down the far cheek
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(cx + 10 + k * 1.5, cy - 40 + k * 6);
    ctx.lineTo(cx + 20 + k * 0.5, cy - 38 + k * 6);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = n.ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 5, ry + 5, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/** One note: pale paper with wavy fine lines, a rosette with the crest in it, a border of two rules and beads, the portrait, a foil strip,
 * a serial number and the value large in the corner and small in the opposite one. */
function drawNote(ctx: CanvasRenderingContext2D, kind: NoteKind): void {
  const n = NOTES[kind];
  const y0 = n.y;
  const w = NOTE_W;
  const h = NOTE_H;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y0, w, h);
  ctx.clip();
  ctx.fillStyle = n.paper;
  ctx.fillRect(0, y0, w, h);
  const wash = ctx.createLinearGradient(0, 0, w, 0);
  wash.addColorStop(0, 'rgba(255,255,255,0)');
  wash.addColorStop(0.55, n.tint + '55');
  wash.addColorStop(1, n.tint + '99');
  ctx.fillStyle = wash;
  ctx.fillRect(0, y0, w, h);
  ctx.lineWidth = 1;
  for (let k = 0; k < 20; k++) { // the fine wavy lines that cover a note
    ctx.strokeStyle = n.tint;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const y = y0 + 14 + k * 13 + Math.sin(x / 21 + k * 0.7) * 5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const rx = 118; // the rosette, with the crest in it
  const ry = y0 + 150;
  ctx.strokeStyle = n.accent;
  ctx.globalAlpha = 0.5;
  for (let k = 0; k < 24; k++) {
    ctx.beginPath();
    ctx.ellipse(rx, ry, 52, 16, (k * Math.PI) / 24, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = n.paper;
  ctx.beginPath();
  ctx.arc(rx, ry, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(rx, ry);
  ctx.scale(17, 17);
  shieldPath(ctx);
  ctx.fillStyle = n.accent;
  ctx.fill();
  ctx.strokeStyle = n.paper;
  ctx.lineWidth = 0.18;
  ctx.beginPath();
  ctx.moveTo(-0.6, 0.35);
  ctx.lineTo(0, -0.2);
  ctx.lineTo(0.6, 0.35);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = n.ink;
  ctx.textAlign = 'center';
  ctx.font = boardFont('label', 15, 'bold');
  ctx.fillText(n.word, rx, ry + 82);
  // The foil strip down the note, catching the light.
  const foil = ctx.createLinearGradient(256, 0, 284, 0);
  foil.addColorStop(0, '#9aa0a6');
  foil.addColorStop(0.4, '#f4f6f8');
  foil.addColorStop(0.7, '#b9bec4');
  foil.addColorStop(1, '#8d9399');
  ctx.fillStyle = foil;
  ctx.fillRect(256, y0, 26, h);
  ctx.fillStyle = 'rgba(80,90,100,0.35)';
  for (let y = y0 + 12; y < y0 + h; y += 28) ctx.fillRect(262, y, 14, 10);
  portrait(ctx, 384, y0 + 132, n);
  // The value: large in the top left, small in the bottom right; the serial number across the top.
  ctx.fillStyle = n.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = boardFont('label', 96, 'bold');
  ctx.fillText(n.value, 30, y0 + 104);
  ctx.textAlign = 'right';
  ctx.font = boardFont('label', 36, 'bold');
  ctx.fillText(n.value, w - 26, y0 + h - 24);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8a2a1f';
  ctx.font = boardFont('label', 15, 'bold');
  ctx.fillText(kind === 'brown' ? 'HK 52 104876' : 'DR 17 630259', 150, y0 + 44);
  // The border: two rules with a row of beads between them.
  ctx.strokeStyle = n.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(9, y0 + 9, w - 18, h - 18);
  ctx.lineWidth = 1;
  ctx.strokeRect(17, y0 + 17, w - 34, h - 34);
  ctx.fillStyle = n.accent;
  for (let x = 16; x < w - 16; x += 7) {
    ctx.fillRect(x, y0 + 12, 2.5, 2.5);
    ctx.fillRect(x, y0 + h - 14, 2.5, 2.5);
  }
  for (let y = y0 + 16; y < y0 + h - 16; y += 7) {
    ctx.fillRect(12, y, 2.5, 2.5);
    ctx.fillRect(w - 14, y, 2.5, 2.5);
  }
  // Handled: creases down the middle and across it, the ink worn pale along them, a faded patch where it was held, and grime at the corners.
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ctx.fillRect(w / 2 - 2, y0, 3, h);
  ctx.fillRect(0, y0 + h / 2 - 2, w, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(w / 2 + 1, y0, 3, h);
  ctx.fillRect(0, y0 + h / 2, w, 2);
  const held = ctx.createRadialGradient(w * 0.3, y0 + h * 0.7, 10, w * 0.3, y0 + h * 0.7, 120);
  held.addColorStop(0, 'rgba(255,250,235,0.28)');
  held.addColorStop(1, 'rgba(255,250,235,0)');
  ctx.fillStyle = held;
  ctx.fillRect(0, y0, w, h);
  for (let k = 0; k < 40; k++) { // flecks of dirt from hands and pockets
    ctx.fillStyle = `rgba(70,55,40,${0.05 + (k % 5) * 0.025})`;
    ctx.fillRect((k * 131) % w, y0 + ((k * 71) % h), 2 + (k % 3), 1 + (k % 2));
  }
  for (const [x, y] of [[0, y0], [w, y0], [0, y0 + h], [w, y0 + h]]) {
    const grime = ctx.createRadialGradient(x, y, 2, x, y, 70);
    grime.addColorStop(0, 'rgba(60,45,30,0.32)');
    grime.addColorStop(1, 'rgba(60,45,30,0)');
    ctx.fillStyle = grime;
    ctx.fillRect(x - 70, y - 70, 140, 140);
  }
  ctx.restore();
}

let noteCanvas: THREE.CanvasTexture | null = null;

/** Both notes and the paper edges of a bundle of each on one canvas, made the first time it is asked for and shared by every note after. */
export function noteSheet(): THREE.CanvasTexture {
  noteCanvas ??= canvasTexture(NOTE_W, NOTE_CANVAS_H, (ctx) => {
    ctx.fillStyle = '#e8e0cc';
    ctx.fillRect(0, 0, NOTE_W, NOTE_CANVAS_H);
    drawNote(ctx, 'brown');
    drawNote(ctx, 'blue');
    // The edges of a bundle: many sheets, each a fine line, the note's colour showing through the paper.
    for (const [k, kind] of (['brown', 'blue'] as const).entries()) {
      const y0 = EDGES_Y + k * 32;
      ctx.fillStyle = NOTES[kind].paper;
      ctx.fillRect(0, y0, NOTE_W, 32);
      for (let y = 0; y < 32; y += 2) {
        ctx.fillStyle = (y / 2) % 3 ? 'rgba(0,0,0,0.1)' : NOTES[kind].tint;
        ctx.fillRect(0, y0 + y, NOTE_W, 1);
      }
    }
  });
  noteCanvas.wrapS = noteCanvas.wrapT = THREE.ClampToEdgeWrapping;
  return noteCanvas;
}

const noteFace = (kind: NoteKind): ((u: number, v: number) => [number, number]) => toCell(NOTE_W, NOTE_CANVAS_H, 0, NOTES[kind].y, NOTE_W, NOTE_H, 3);
const paperEdge = (kind: NoteKind): ((u: number, v: number) => [number, number]) =>
  toCell(NOTE_W, NOTE_CANVAS_H, 0, EDGES_Y + (kind === 'brown' ? 0 : 32), NOTE_W, 32, 3);

/** How a loose note lies: `curl` lifts both ends (metres at the tips), `corner` lifts its +x, +z corner, `fold` lifts the +x half about the middle (radians). */
export interface NoteLie { curl?: number, corner?: number, fold?: number }

/**
 * A loose note lying along x, its face up (+y), bent as it lies: a curl along its length, one corner lifted, or folded at the middle with
 * one half sprung up. Its lowest point is at y 0.
 */
export function noteGeometry(kind: NoteKind, { curl = 0, corner = 0, fold = 0 }: NoteLie = {}): THREE.BufferGeometry {
  const L = NOTE.long;
  const W = NOTE.wide;
  const g = new THREE.PlaneGeometry(L, W, 18, 6);
  g.rotateX(-Math.PI / 2); // face up; the picture's top is towards -z
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const face = noteFace(kind);
  let low = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const a = (2 * x) / L;
    const b = Math.max(0, (2 * z) / W);
    let y = curl * a * a + corner * Math.max(0, a) ** 3 * b * b;
    let nx = x;
    if (fold && x > 0) { // the half past the crease turned up about it
      y += x * Math.sin(fold);
      nx = x * Math.cos(fold);
    }
    pos.setXYZ(i, nx, y, z);
    low = Math.min(low, y);
    const [u, v] = face(uv.getX(i), uv.getY(i));
    uv.setXY(i, u, v);
  }
  g.translate(0, -low, 0);
  g.computeVertexNormals();
  return g;
}

/**
 * A bundle of `count` notes as one block on its foot at the origin: the top note's face printed on the top and the bottom, the sheets' edges
 * round the sides.
 */
export function bundleGeometry(kind: NoteKind, count: number): THREE.BufferGeometry {
  const h = NOTE.sheet * count;
  const g = new THREE.BoxGeometry(NOTE.long, h, NOTE.wide);
  g.translate(0, h / 2, 0);
  const uv = g.getAttribute('uv');
  const normal = g.getAttribute('normal');
  const face = noteFace(kind);
  const edge = paperEdge(kind);
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = (Math.abs(normal.getY(i)) > 0.5 ? face : edge)(uv.getX(i), uv.getY(i));
    uv.setXY(i, u, v);
  }
  return g;
}
