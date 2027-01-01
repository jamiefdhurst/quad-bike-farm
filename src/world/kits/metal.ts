// The farm's sheet metal (#1414): galvanised steel by kind, painted steel gone to rust, and the trailers' galvanised materials, so no place draws its own
// copy (the rule of two, .claude/rules/looks.md). Each kind is the texture its first place drew, unchanged.
//
//   galvanisedTexture(random, kind):
//     spangle   hot-dipped, the crystal spangle in patches and a few scuffs (the dairy)
//     plain     a dull grey with a few water stains (the Old Pit's cabin)
//     bright    spangled silver-grey with darker streaks and a little white and red rust (the village, the drive, the Moor)
//     dull      gone dull, streaked along its length, rust where it has been knocked (the yard's kit, the barn's trim, the bays, the yard's lights, the fuel tank)
//     field     mottled and chalky with thin runs down it, no tile edge (the troughs and ring feeders out in the fields)
//     weathered an even grey, mottled and freckled, with nothing drawn out along it, for a small box or a pipe (the Old Pit's junction box)
//   ribbedWall(random, base)   a cabin's whole ribbed wall, rusting from its screws, laps and foot (the Old Pit's cabin)
//   paintedSteelTexture   painted steel rusting from the foot (the Old Pit's container, cabin and screening plant)
//   galvanised(), rustedGalvanised()   the trailers' galvanised materials, clean and left out (the trailers, the sprayer, the rolling road)
//   rustRunsMaterial()    rust along a painted side's welded seam and up from its foot, see-through between, for a plane off it (#1358: the fuel tank)

import * as THREE from 'three';
import { canvasTexture } from '../outbuildingProps.ts';
import { streamFor } from '../propStreams.ts';
import { weatherPaint } from '../quarryTextures.ts';
import { context2d } from '../../core/pageElement.ts';
import type { Random } from '../../core/saveData.ts';
import { materialBall, sampleMesh, texturePanel, sampleRandom, type Kit } from './catalogue.ts';

const rgb = (r: number, g: number, b: number): string => `rgb(${r},${g},${b})`;

/** Hot-dipped galvanised steel: pale grey with the crystal spangle in patches a little lighter and darker, and a few scuffs. One tile is a metre. */
function spangle(random: Random): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#aeb3b5';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 6 + random() * 22;
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '60,70,75'},${0.04 + random() * 0.07})`;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r * 0.9, y - r * 0.2);
      ctx.lineTo(x + r * 0.5, y + r * 0.8);
      ctx.lineTo(x - r * 0.7, y + r * 0.6);
      ctx.lineTo(x - r, y - r * 0.3);
      ctx.fill();
    }
    for (let i = 0; i < 40; i++) {
      ctx.strokeStyle = `rgba(${random() < 0.6 ? '90,95,95' : '235,238,238'},${0.2 + random() * 0.3})`;
      ctx.lineWidth = 1;
      const x = random() * w;
      const y = random() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 30, y + (random() - 0.5) * 10);
      ctx.stroke();
    }
  });
}

/** Plain galvanised steel, one tile 1 m square: a dull grey with a few water stains. */
function plain(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8b9093';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 8 + random() * 30;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${random() < 0.5 ? '60,60,56' : '200,204,206'},0.18)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(110,70,40,0.2)';
      ctx.fillRect(random() * w, random() * h * 0.5, 1 + random() * 2, 14 + random() * 50);
    }
  });
}

/** Hot-dip galvanised steel, one tile 1 m square: spangled silver-grey with darker streaks and a little white and red rust at the edges. */
function bright(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#a9aeb0';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '230,234,235' : '110,116,120'},${0.1 + random() * 0.25})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 3 + random() * 11, 2 + random() * 8, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(${random() < 0.7 ? '150,104,64' : '236,236,230'},${0.2 + random() * 0.3})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 3 + random() * 14);
    }
  });
}

/** Galvanised steel gone dull: streaked along its length, with orange rust where it has been knocked. */
function dull(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = rgb(148, 152, 154);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      const shade = (random() - 0.5) * 70;
      ctx.fillStyle = `rgba(${shade > 0 ? '235,238,240' : '40,42,44'},${Math.abs(shade) / 200})`;
      ctx.fillRect(random() * w, random() * h, 8 + random() * 40, 1 + random() * 2);
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(${150 + random() * 40},${70 + random() * 30},30,${0.25 + random() * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 1 + random() * 4, 1 + random() * 3, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/**
 * Galvanised sheet that has stood out in a field for years (#1490): dull mottled grey gone chalky in clouds, thin runs down it and rust begun in pin
 * pricks and a few scrapes. No tile edge shows, as everything near one is painted again across it; two metres a tile, v up.
 */
function field(random: Random): THREE.CanvasTexture {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = rgb(140, 145, 146);
    ctx.fillRect(0, 0, w, h);
    const wrapped = (x: number, y: number, rx: number, ry: number, draw: () => void): void => {
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        if (x + ox + rx < 0 || x + ox - rx > w || y + oy + ry < 0 || y + oy - ry > h) continue;
        ctx.save();
        ctx.translate(x + ox, y + oy);
        draw();
        ctx.restore();
      }
    };
    const cloud = (rx: number, ry: number, colour: string, alpha: number): void => wrapped(random() * w, random() * h, rx, ry, () => {
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(${colour},${alpha})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    });
    for (let i = 0; i < 90; i++) cloud(20 + random() * 60, 16 + random() * 50, random() < 0.55 ? '182,187,186' : '98,104,106', 0.1 + random() * 0.16);
    for (let i = 0; i < 260; i++) cloud(2 + random() * 6, 2 + random() * 6, random() < 0.5 ? '205,208,205' : '84,90,92', 0.12 + random() * 0.2); // the last of its spangle
    for (let i = 0; i < 46; i++) cloud(0.8 + random() * 2, 30 + random() * 70, random() < 0.6 ? '88,86,80' : '196,199,196', 0.12 + random() * 0.16); // runs down it
    for (let i = 0; i < 70; i++) cloud(0.8 + random() * 1.8, 0.8 + random() * 2.6, '134,78,40', 0.35 + random() * 0.4);
    for (let i = 0; i < 9; i++) {
      const [rx, ry] = [4 + random() * 9, 3 + random() * 6];
      cloud(rx, ry, '128,76,42', 0.4 + random() * 0.2);
    }
  });
}

/** Galvanised steel weathered flat (#1594), one tile half a metre square: an even grey, mottled, freckled and a little dirty, with nothing drawn out along it. */
function weathered(r: Random): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#868b8b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const [x, y, s] = [r() * w, r() * h, 8 + r() * 26];
      const colour = r() < 0.5 ? '112,118,120' : '164,168,164';
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s);
        g.addColorStop(0, `rgba(${colour},0.3)`);
        g.addColorStop(1, `rgba(${colour},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - s, y + dy - s, s * 2, s * 2);
      }
    }
    for (let i = 0; i < 1500; i++) {
      ctx.fillStyle = r() < 0.55 ? `rgba(70,68,62,${0.08 + r() * 0.2})` : `rgba(206,208,200,${0.08 + r() * 0.2})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6);
    }
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(112,70,42,${0.2 + r() * 0.3})`;
      ctx.beginPath();
      ctx.arc(r() * w, r() * h, 0.8 + r() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

const GALVANISED: Partial<Record<string, (random: Random) => THREE.CanvasTexture>> = { spangle, plain, bright, dull, field, weathered };
export const GALVANISED_KINDS = Object.keys(GALVANISED);

/** A galvanised steel texture of `kind` (one of `GALVANISED_KINDS`), drawn from `random`. */
export function galvanisedTexture(random: Random, kind: string): THREE.CanvasTexture {
  const make = GALVANISED[kind];
  if (!make) throw new Error(`no galvanised steel of kind "${kind}": ${GALVANISED_KINDS.join(', ')}`);
  return make(random);
}

/** The cabin's ribbed wall as its texture covers it, in metres: a whole long wall wide and its height, so nothing on it is drawn out of shape or comes round again. */
export const RIBBED_WALL = { wide: 3.6, high: 2.65, foot: 0.47 };

/**
 * A portable office's ribbed steel wall left for years (#1594), `RIBBED_WALL` across: a rib every 15 cm, a lap between sheets with its row of screws, rust run
 * down from some of the screws and come up along the laps and the foot, and dirt washed down from the eaves. All of it drawn from `r`.
 */
export function ribbedWall(r: Random, base = '#aba48a'): THREE.CanvasTexture {
  const { wide, high, foot } = RIBBED_WALL;
  return canvasTexture(1536, 1024, (ctx, w, h) => {
    const [px, py] = [w / wide, h / high];
    const ground = (high - foot) * py; // where its bottom edge is
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const soft = (x: number, y: number, size: number, colour: string, alpha: number, tall = 1): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, tall);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
      g.addColorStop(0, `rgba(${colour},${alpha})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.restore();
    };
    for (let i = 0; i < 90; i++) soft(r() * w, r() * h, 40 + r() * 130, r() < 0.55 ? '222,216,192' : '112,104,78', 0.06 + r() * 0.13, 0.7 + r());
    for (let x = 0; x < w; x += 0.15 * px) { // the ribs, lit from one side
      const g = ctx.createLinearGradient(x, 0, x + 0.15 * px, 0);
      for (const [at, c] of [[0, 'rgba(255,255,255,0.17)'], [0.45, 'rgba(255,255,255,0.03)'], [0.5, 'rgba(0,0,0,0.24)'], [1, 'rgba(0,0,0,0.04)']] as const) g.addColorStop(at, c);
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 0.15 * px, h);
    }
    for (let i = 0; i < 70; i++) { // dirt and green washed down from the eaves, mostly in the ribs
      const x = (Math.floor(r() * 24) * 0.15 + 0.075 + r() * 0.05) * px;
      const len = (0.15 + r() ** 2 * 1.6) * py;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      const colour = r() < 0.5 ? '70,76,50' : '78,68,48';
      g.addColorStop(0, `rgba(${colour},${0.14 + r() * 0.24})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + r() * 12, len);
    }
    const run = (x: number, y: number, len: number, thick: number, strong: number): void => { // rust run down from a place, wandering, narrowing and fading
      let at = x;
      for (let k = 0; k < len; k += 4) {
        const t = k / len;
        at += (r() - 0.5) * 0.9;
        ctx.fillStyle = `rgba(${t < 0.3 ? '104,54,28' : '124,76,42'},${strong * (1 - t) ** 1.3})`;
        ctx.fillRect(at - (thick * (1 - t * 0.6)) / 2, y + k, thick * (1 - t * 0.6), 4.5);
      }
    };
    for (const row of [0.07, 0.95, 1.5, high - foot - 0.1]) for (let n = 0; n < 24; n++) { // the screws, every other rib but along the top and the foot
      if (row > 0.5 && row < 2 && n % 2) continue;
      const [x, y] = [(n * 0.15 + 0.036) * px, row * py];
      const bad = r();
      if (bad > 0.42) soft(x, y, 7 + bad * 12, '118,64,34', 0.35 + bad * 0.3);
      if (bad > 0.55) run(x, y, (0.05 + (bad - 0.55) ** 1.5 * 2.6 * r()) * py, 2 + bad * 3, 0.4 + r() * 0.3);
      ctx.fillStyle = bad > 0.3 ? '#5b4031' : '#76746a';
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const lap of [0.9, 1.8, 2.7]) { // the laps between its sheets
      ctx.fillStyle = 'rgba(52,44,34,0.55)';
      ctx.fillRect(lap * px, 0, 2, h);
      for (let y = r() * 60; y < ground; y += 20 + r() * 190) {
        const long = 8 + r() ** 2 * 120;
        for (let k = 0; k < long; k += 5) soft(lap * px + r() * 5, y + k, 3 + r() * 9, '112,60,32', 0.4);
      }
    }
    let [deep, to] = [0.06, 0.06]; // the foot, rusted in a ragged band: a hand deep here and hardly at all there
    for (let x = 0; x < w; x += 3) {
      if (r() < 0.05) to = 0.015 + r() ** 2.2 * 0.24;
      deep += (to - deep) * 0.08 + (r() - 0.5) * 0.008;
      const d = Math.max(0.006, deep) * py;
      const g = ctx.createLinearGradient(0, ground - d * 1.9, 0, ground);
      g.addColorStop(0, 'rgba(128,76,42,0)');
      g.addColorStop(0.5, 'rgba(116,64,34,0.5)');
      g.addColorStop(1, 'rgba(84,46,28,0.9)');
      ctx.fillStyle = g;
      ctx.fillRect(x, ground - d * 1.9, 3.5, d * 1.9 + (h - ground));
    }
    for (let i = 0; i < 44; i++) { // and where a knock took the coat off, more of them low down
      const [x, y, s] = [r() * w, ground * (1 - r() ** 1.8), 1.5 + r() ** 3 * 9];
      for (const [k, c] of [[1.4, 'rgba(150,140,116,0.6)'], [1, 'rgba(104,56,32,0.85)']] as const) {
        ctx.fillStyle = c;
        ctx.beginPath();
        for (let a = 0; a < 9; a++) ctx.lineTo(x + Math.cos(a * 0.7) * s * k * (0.6 + r() * 0.7), y + Math.sin(a * 0.7) * s * k * (0.6 + r() * 0.7));
        ctx.closePath();
        ctx.fill();
      }
      if (s > 4) run(x, y, 20 + r() * 110, 2 + r() * 2, 0.4);
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = r() < 0.5 ? `rgba(236,230,208,${0.05 + r() * 0.12})` : `rgba(74,60,40,${0.05 + r() * 0.14})`;
      ctx.fillRect(r() * w, r() * h, 1 + r(), 1 + r());
    }
  });
}

/**
 * Painted steel gone to rust from the bottom: one tile (v up; the container's walls stretch it to their own height). `base` is the paint; the rust creeps up from the foot and the edges,
 * with a few streaks running down from higher up. `rusting` false leaves the rust out and draws only the paint and its mottling, for thin parts
 * that stretch the tile along them, where the band at the foot and the streaks squash into stripes and stipple (the spare bale spike's stand, #1420).
 */
export function paintedSteelTexture(
  random: Random, base: string, rustAmount = 0.5,
  { wear = null, chalk = 0, rust = 0, grime = 0, rusting = true }: { wear?: Random | null, chalk?: number, rust?: number, grime?: number, rusting?: boolean } = {},
): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 14 + random() * 50;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = random() < 0.5 ? '0,0,0' : '255,255,255';
      g.addColorStop(0, `rgba(${c},0.07)`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    if (!rusting) return;
    // The foot of the sheet (canvas y grows downwards, and v up means the bottom of the tile is the foot of a wall).
    const foot = ctx.createLinearGradient(0, h * 0.78, 0, h);
    foot.addColorStop(0, 'rgba(126,64,28,0)');
    foot.addColorStop(1, `rgba(126,64,28,${0.55 * rustAmount + 0.15})`);
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
    for (let i = 0; i < 26; i++) {
      const x = random() * w;
      const y = random() * h * 0.7;
      const len = 20 + random() * 110;
      const g = ctx.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, `rgba(120,58,24,${0.35 * rustAmount + 0.1})`);
      g.addColorStop(1, 'rgba(120,58,24,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 1 + random() * 4, len);
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(150,76,30,${0.25 + random() * 0.3})`;
      ctx.beginPath();
      ctx.arc(random() * w, h * (0.7 + random() * 0.3), 2 + random() * 9, 0, Math.PI * 2);
      ctx.fill();
    }
    if (wear) weatherPaint(ctx, w, h, wear, { chalk, rust, grime });
  });
}

/** Plain galvanised steel with no texture: the trailers' parts that merge into one mesh, and `galvanised()` where there is no canvas. */
export const GALVANISED_FALLBACK = new THREE.MeshStandardMaterial({ color: 0x9aa3a6, roughness: 0.45, metalness: 0.6 });

let galvTex: THREE.MeshStandardMaterial | null = null;

/**
 * Hot-dip galvanised steel for a trailer's front metalwork: a pale zinc grey with the crystal "spangle" of the coating (lighter and darker flakes
 * in patches), a few scratches and the odd dull patch, on a canvas. Falls back to the plain steel where there is no canvas (a test without one).
 */
export function galvanised(): THREE.MeshStandardMaterial {
  if (galvTex) return galvTex;
  if (typeof document === 'undefined') return (galvTex = GALVANISED_FALLBACK);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = context2d(c, 'galvanised steel');
  let seed = 41;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#8f979a';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) { // the spangle: little angular flakes of slightly different brightness
    const x = rand() * 128;
    const y = rand() * 128;
    const r = 3 + rand() * 9;
    g.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${0.05 + rand() * 0.13})` : `rgba(40,48,52,${0.06 + rand() * 0.14})`;
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + rand() * 0.5;
      g.lineTo(x + Math.cos(a) * r * (0.6 + rand() * 0.6), y + Math.sin(a) * r * (0.6 + rand() * 0.6));
    }
    g.fill();
  }
  g.strokeStyle = 'rgba(30,34,36,0.25)'; // scratches
  g.lineWidth = 0.7;
  for (let i = 0; i < 14; i++) {
    g.beginPath();
    const x = rand() * 128;
    const y = rand() * 128;
    g.moveTo(x, y);
    g.lineTo(x + (rand() - 0.5) * 40, y + (rand() - 0.5) * 12);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  galvTex = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.5, metalness: 0.55 });
  return galvTex;
}

/**
 * Galvanised steel that has been left out: the same spangle as `galvanised()` with rust blooming from the low edges, the seams and a few chips (`rust` 0 to 1, `seed`
 * picks where), and the dull white of zinc salts between. A material of its own, so the player's trailer keeps its clean one. Plain steel colour where there is no canvas.
 */
export function rustedGalvanised(rust = 0.5, seed = 7): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial({ color: 0x8a6a52, roughness: 0.75, metalness: 0.4 });
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = context2d(c, 'rusted galvanised steel');
  let n = (seed * 2654435761) % 2147483647 || 1;
  const rand = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#868d8f';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 200; i++) { // the spangle, dulled
    const x = rand() * 128;
    const y = rand() * 128;
    const r = 3 + rand() * 9;
    g.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${0.04 + rand() * 0.1})` : `rgba(40,48,52,${0.08 + rand() * 0.16})`;
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + rand() * 0.5;
      g.lineTo(x + Math.cos(a) * r * (0.6 + rand() * 0.6), y + Math.sin(a) * r * (0.6 + rand() * 0.6));
    }
    g.fill();
  }
  for (let i = 0; i < 30 * rust + 4; i++) { // white zinc bloom
    g.fillStyle = `rgba(215,220,214,${0.1 + rand() * 0.14})`;
    g.beginPath();
    g.ellipse(rand() * 128, rand() * 128, 3 + rand() * 9, 2 + rand() * 6, rand() * 3, 0, 7);
    g.fill();
  }
  // Rust comes up from the bottom edge (the texture's bottom is the panel's foot) and runs in streaks, then in freckles over the rest.
  const rusts = ['#7a3b1c', '#9b4d22', '#b8652d', '#5e2e17'];
  for (let i = 0; i < 70 * rust; i++) {
    const x = rand() * 128;
    const reach = (0.15 + rand() * 0.55) * rust * 128;
    const y0 = 128 - rand() * 6;
    g.strokeStyle = rusts[(rand() * rusts.length) | 0];
    g.globalAlpha = 0.25 + rand() * 0.4;
    g.lineWidth = 0.8 + rand() * 3;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x + (rand() - 0.5) * 6, y0 - reach);
    g.stroke();
  }
  for (let i = 0; i < 160 * rust; i++) {
    g.fillStyle = rusts[(rand() * rusts.length) | 0];
    g.globalAlpha = 0.2 + rand() * 0.5;
    g.beginPath();
    g.arc(rand() * 128, rand() * 128, 0.6 + rand() * 2.6, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.78, metalness: 0.35 });
}

let rustRuns: THREE.MeshStandardMaterial | null = null;

/**
 * Rust on painted steel at its seams and its foot (#1358), for a plane laid a couple of millimetres off a side with its top (v = 1) at a welded
 * seam and its foot (v = 0) where it stands: a ragged brown bloom along the seam with streaks run down from it, and rust creeping up from the
 * foot where the wet sits. A tile is a metre along (u); see-through between. One shared material from its own stream; never change it.
 */
export function rustRunsMaterial(): THREE.MeshStandardMaterial {
  if (rustRuns) return rustRuns;
  const page = typeof document !== 'undefined';
  const random = streamFor('metal rust runs');
  const map = page ? canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const blot = (x: number, y: number, r: number, alpha: number): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${110 + random() * 30},${54 + random() * 16},${24},${alpha})`);
      g.addColorStop(1, 'rgba(110,54,24,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (let c = 0; c < 7; c++) { // along the seam, in clusters where the paint over the weld has cracked
      const cx = random() * w;
      for (let i = 0; i < 2 + random() * 6; i++) blot(cx + (random() - 0.5) * 30, random() * 5, 2 + random() * 7 * random(), 0.3 + random() * 0.4);
    }
    for (let i = 0; i < 26; i++) { // the runs down from it, thin and fading
      const x = random() * w;
      const len = h * (0.08 + random() * random() * 0.5);
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(122,62,26,${0.3 + random() * 0.3})`);
      g.addColorStop(1, 'rgba(122,62,26,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 2, 1 + random() * 2.5, len);
    }
    for (let i = 0; i < 60; i++) blot(random() * w, h - random() * random() * h * 0.16, 3 + random() * 10, 0.3 + random() * 0.4); // up from the foot
    for (let i = 0; i < 120; i++) { // flakes where it has blistered through
      ctx.fillStyle = `rgba(${70 + random() * 40},${36 + random() * 16},18,${0.4 + random() * 0.4})`;
      ctx.fillRect(random() * w, random() < 0.5 ? random() * 8 : h - random() * h * 0.12, 1 + random() * 2, 1 + random() * 2);
    }
  }) : null;
  if (map) map.wrapT = THREE.ClampToEdgeWrapping;
  rustRuns = new THREE.MeshStandardMaterial({
    color: page ? 0xffffff : 0x7a3e1a, map, transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  rustRuns.name = 'metal rust runs';
  return rustRuns;
}

let chequerMat: THREE.MeshStandardMaterial | null = null;

/**
 * Aluminium chequer plate for a walking face (the trailers' ramps and decks, the pickup's step, the rolling road, the inspection pit's cover): lozenge-shaped raised bars in rows turned a quarter turn from each other, bright on their tops and
 * shaded at their lower edges, on a brushed grey with scuffs worn through the pattern, tiling every 12 cm. Falls back to plain aluminium without a canvas.
 */
export function chequerPlate(): THREE.MeshStandardMaterial {
  if (chequerMat) return chequerMat;
  if (typeof document === 'undefined') return (chequerMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.45, metalness: 0.7 }));
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = context2d(c, 'chequer plate');
  g.fillStyle = '#8d9498';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) { // brushing
    g.fillStyle = y % 4 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
    g.fillRect(0, y, 128, 1);
  }
  const bar = (cx: number, cy: number, angle: number) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(angle);
    g.fillStyle = 'rgba(30,34,38,0.55)'; // the shaded lower edge
    g.beginPath();
    g.ellipse(1.5, 2, 15, 4.2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c4cacd'; // the bar's top
    g.beginPath();
    g.ellipse(0, 0, 15, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.ellipse(-1, -1, 10, 1.4, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
    bar(16 + col * 64 + (row ? 32 : 0), 16 + row * 64, ((row + col) % 2 ? 1 : -1) * Math.PI / 4);
    bar(48 + col * 64 + (row ? 32 : 0), 48 + row * 64 - (row ? 0 : 0), ((row + col) % 2 ? -1 : 1) * Math.PI / 4);
  }
  let seed = 17;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = 'rgba(40,44,48,0.3)'; // scuffs worn across the pattern
  g.lineWidth = 0.8;
  for (let i = 0; i < 16; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rand() - 0.5) * 50, y + (rand() - 0.5) * 14);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  chequerMat = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.42, metalness: 0.65 });
  return chequerMat;
}

/**
 * Pushes a dent into a can's side: round about `angle` (radians round from +z towards +x) and `y`, deepest at its middle and easing out over
 * `reach`, as a tin dropped on its side keeps. The oil can on the bench
 * and the scrap bin by it (#2190) take it from here.
 */
export function dentIn(geo: THREE.BufferGeometry, angle: number, y: number, depth: number, reach: number): void {
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    let d = Math.atan2(x, z) - angle;
    d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
    const k = 1 - Math.hypot(d * r, pos.getY(i) - y) / reach;
    if (k <= 0) continue;
    const s = (r - depth * k * k * (3 - 2 * k)) / r;
    pos.setXYZ(i, x * s, pos.getY(i), z * s);
  }
  geo.computeVertexNormals();
}

/** What the metal kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Metal',
  about: 'Galvanised and painted steel, new and rusted',
  pieces: [
    {
      name: 'galvanisedTexture', about: 'A galvanised steel texture of a kind', takes: 'random, kind', kinds: GALVANISED_KINDS,
      sample: (kind = 'spangle') => texturePanel(galvanisedTexture(sampleRandom(), kind), 2, 2),
    },
    {
      name: 'ribbedWall', about: 'A portable cabin\'s ribbed steel wall, whole, rusting from its screws, its laps and its foot (`RIBBED_WALL` is its size)', takes: 'random, base colour',
      sample: () => texturePanel(ribbedWall(sampleRandom()), RIBBED_WALL.wide, RIBBED_WALL.high),
    },
    {
      name: 'paintedSteelTexture', about: 'Painted steel gone to rust from the foot, one tile that stretches to the wall\'s height', takes: 'random, base colour, rustAmount, { wear, chalk, rust, grime }',
      sample: () => texturePanel(paintedSteelTexture(sampleRandom(), '#3c5a7a', 0.5), 2, 2),
    },
    {
      name: 'dentIn', about: 'A dent pushed into a round side, deepest at its middle and easing out, as a tin dropped on its side keeps', takes: 'geometry, angle, y, depth, reach',
      sample: (): THREE.Mesh => {
        const geo = new THREE.CylinderGeometry(0.15, 0.15, 0.45, 48, 18, true).translate(0, 0.225, 0);
        dentIn(geo, 0, 0.22, 0.02, 0.07);
        return sampleMesh(geo, galvanised());
      },
    },
    { name: 'galvanised', about: 'Hot-dip galvanised steel for the trailers\' metalwork, one shared material', takes: 'nothing', sample: () => materialBall(galvanised()) },
    {
      name: 'rustedGalvanised', about: 'Galvanised steel left out, with rust blooming from the low edges', takes: 'rust 0 to 1, seed',
      sample: () => materialBall(rustedGalvanised()),
    },
    {
      name: 'chequerPlate', about: 'Aluminium chequer plate, raised bars tiling every 12 cm in metre UVs, one shared material (a walking face, a pit cover)', takes: 'nothing',
      sample: () => materialBall(chequerPlate()),
    },
    {
      name: 'rustRunsMaterial', about: 'Rust at a painted side\'s seam and foot, see-through between, for a plane laid off the side', takes: 'nothing',
      sample: () => sampleMesh(new THREE.PlaneGeometry(2, 1.2).translate(0, 0.6, 0), rustRunsMaterial()),
    },
  ],
};
