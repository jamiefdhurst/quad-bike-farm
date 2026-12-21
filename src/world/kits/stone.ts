// The farm's stone, by kind (#1414): one maker, `stoneTexture(random, kind)`, for every stone face and stone the farm has, so no place draws its own
// copy (the rule of two, .claude/rules/looks.md). Each kind is the texture its first place drew, unchanged: its colours, its marks and its tile.
//
//   rubble     rough walling in lime mortar, damp at the foot (the field shed, the garden wall, the bridges, the lane's walls and the yard's gateposts)
//   dressed    squared pale gritstone for lintels, mullions, copings and surrounds (the neighbour's farmhouse)
//   old        rough dark gritstone of the 1700s in uneven courses (the neighbour's farmhouse)
//   new        the later wing's paler, squarer stone (the neighbour's farmhouse)
//   slate      stone slates for a roof, courses shrinking to the ridge (the neighbour's farmhouse)
//   gritstone  a weathered gritstone block or boulder with lichen and moss (the field landmarks, the Moor)
//   pit        flint and gravel in a sandy matrix for the Old Pit's stones and boulders

import { canvasTexture } from '../outbuildingProps.ts';
import type { CanvasTexture } from 'three';
import { texturePanel, sampleRandom, type Kit } from './catalogue.ts';

type Texture = CanvasTexture<HTMLCanvasElement>;

const rgb = (r: number, g: number, b: number): string => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
const rgba = (r: number, g: number, b: number, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

/**
 * Rough stone walling, one tile 2 m square: courses of irregular grey-buff stones in pale lime mortar, darker and greener low down (`damp`).
 * The damp is in the tile, so a wall taller than the tile gets a second dark band part way up: leave it out (`damp: false`) for one that is.
 */
function rubble(random: () => number, { damp = true }: { damp?: boolean } = {}): Texture {
  return canvasTexture(512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#9a9384';
    ctx.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const ch = 22 + random() * 26;
      let x = -random() * 40;
      while (x < w) {
        const sw = 30 + random() * 70;
        const shade = 95 + random() * 60;
        const warm = random() * 18;
        ctx.fillStyle = `rgb(${shade + warm},${shade + warm * 0.6},${shade - 6})`;
        ctx.beginPath();
        const inset = 2.5;
        ctx.moveTo(x + inset + random() * 3, y + inset + random() * 3);
        ctx.lineTo(x + sw - inset - random() * 3, y + inset + random() * 3);
        ctx.lineTo(x + sw - inset - random() * 3, y + ch - inset - random() * 3);
        ctx.lineTo(x + inset + random() * 3, y + ch - inset - random() * 3);
        ctx.closePath();
        ctx.fill();
        x += sw;
      }
      y += ch;
    }
    // Lichen and grime.
    for (let i = 0; i < 160; i++) {
      const x = random() * w;
      const yy = random() * h;
      const r = 3 + random() * 14;
      ctx.fillStyle = random() < 0.4 ? `rgba(160,170,110,${0.2 + random() * 0.25})` : `rgba(40,40,30,${0.08 + random() * 0.12})`;
      ctx.beginPath();
      ctx.arc(x, yy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!damp) return;
    const rise = ctx.createLinearGradient(0, h * 0.6, 0, h);
    rise.addColorStop(0, 'rgba(50,60,35,0)');
    rise.addColorStop(1, 'rgba(50,60,35,0.35)');
    ctx.fillStyle = rise;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Dressed gritstone: the squared, paler blocks of lintels, mullions, drip hoods, copings and surrounds, with fine tooling lines and a little soot. One tile is a metre. */
function dressed(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#b3ab99';
    ctx.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const ch = 40 + random() * 30;
      let x = -random() * 50;
      while (x < w) {
        const sw = 70 + random() * 80;
        const s = 150 + random() * 32;
        ctx.fillStyle = rgb(s + 8, s + 2, s - 14);
        ctx.fillRect(x + 1.5, y + 1.5, sw - 3, ch - 3);
        ctx.strokeStyle = 'rgba(70,64,50,0.16)'; // the chisel's lines
        for (let k = 0; k < 7; k++) {
          const ly = y + 5 + random() * (ch - 10);
          ctx.beginPath();
          ctx.moveTo(x + 4, ly);
          ctx.lineTo(x + sw - 4, ly + random() * 2 - 1);
          ctx.stroke();
        }
        x += sw;
      }
      y += ch;
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(30,28,22,${0.05 + random() * 0.1})`; // soot and rain streaks
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 10 + random() * 40);
    }
  });
}

/** Rough, darker gritstone of the 1700s, in uneven courses with lichen. One tile is two metres. */
function old(random: () => number): Texture {
  return canvasTexture(512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#6f695c';
    ctx.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const ch = 26 + random() * 34;
      let x = -random() * 60;
      while (x < w) {
        const sw = 40 + random() * 90;
        const s = 92 + random() * 52;
        ctx.fillStyle = rgb(s + random() * 12, s + random() * 6, s - 10);
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, sw - 4, ch - 4, 4);
        ctx.fill();
        x += sw;
      }
      y += ch;
    }
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = random() < 0.5 ? `rgba(150,160,95,${0.15 + random() * 0.2})` : `rgba(30,30,20,${0.08 + random() * 0.12})`;
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 3 + random() * 13, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** The later wing's stone: paler, yellower, squarer and tidier than the old wall. One tile is two metres. */
function newer(random: () => number): Texture {
  return canvasTexture(512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#a79d82';
    ctx.fillRect(0, 0, w, h);
    const ch = 34;
    for (let y = 0; y < h; y += ch) {
      let x = -((y / ch) % 2) * 40;
      while (x < w) {
        const sw = 70 + random() * 40;
        const s = 160 + random() * 26;
        ctx.fillStyle = rgb(s + 12, s + 4, s - 28);
        ctx.fillRect(x + 1.5, y + 1.5, sw - 3, ch - 3);
        x += sw;
      }
    }
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(60,55,40,${0.04 + random() * 0.08})`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 3, 20 + random() * 60);
    }
  });
}

/** Stone slates: thick, uneven, in courses that shrink to the ridge, grey with ochre and green lichen and a few that have slipped. One tile is two metres, courses running across. */
function slate(random: () => number): Texture {
  return canvasTexture(512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#2f3234';
    ctx.fillRect(0, 0, w, h);
    let y = 0;
    let n = 0;
    while (y < h) {
      const ch = 38 - n * 1.6 + random() * 6;
      let x = -random() * 50;
      while (x < w) {
        const sw = 46 + random() * 56;
        const s = 62 + random() * 36;
        const lichen = random() < 0.22;
        ctx.fillStyle = lichen ? rgb(s + 30, s + 28, s - 6) : rgb(s, s + 4, s + 7);
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 2 + random() * 3);
        ctx.lineTo(x + sw - 2, y + 2 + random() * 3);
        ctx.lineTo(x + sw - 1, y + ch + random() * 3);
        ctx.lineTo(x + 1, y + ch + random() * 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; // the shadow under each course's lip
        ctx.fillRect(x + 2, y + ch - 3, sw - 4, 3);
        x += sw;
      }
      y += ch;
      n = (n + 1) % 10;
    }
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(140,150,80,${0.1 + random() * 0.2})`;
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 4 + random() * 12, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Weathered gritstone: buff and grey grain, dark pitting, lichen in yellow-green and grey-white patches, damp moss and a stain running down. */
function gritstone(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = rgba(138, 130, 116);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const l = 90 + random() * 90;
      ctx.fillStyle = rgba(l + 8, l, l - 14, 0.18 + random() * 0.22);
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 2);
    }
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rgba(48, 42, 36, 0.25 + random() * 0.3);
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 0.6 + random() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lichen: rounded rosettes of crusts, yellow-green and a pale grey, some with a dark rim.
    for (let i = 0; i < 46; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 3 + random() * 10;
      const yellow = random() < 0.55;
      ctx.fillStyle = yellow ? rgba(168, 170, 70, 0.55) : rgba(196, 198, 180, 0.5);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(60, 56, 40, 0.35);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Damp green along the lower quarter, and a few long stains down the face.
    const moss = ctx.createLinearGradient(0, h * 0.72, 0, h);
    moss.addColorStop(0, 'rgba(70,92,40,0)');
    moss.addColorStop(1, 'rgba(70,92,40,0.45)');
    ctx.fillStyle = moss;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = rgba(40, 38, 32, 0.12 + random() * 0.1);
      ctx.fillRect(random() * w, random() * h * 0.4, 2 + random() * 5, h * (0.3 + random() * 0.6));
    }
  });
}

/**
 * A stone's surface for the pit's stones and boulders (#1004), one tile about a metre across: flint and gravel in a sandy matrix, grey-brown with
 * pebbles set in it, dark cracks, and lichen in pale grey-green and orange patches. The stone's own tint goes over it (its vertex colours).
 */
function pit(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#8a8274';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 10 + random() * 46;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const col = random() < 0.4 ? '104,98,88' : random() < 0.5 ? '150,140,120' : '120,104,84';
      g.addColorStop(0, `rgba(${col},0.45)`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Pebbles and flints set in the matrix: rounded, each with a lit edge and a shadowed one.
    for (let i = 0; i < 160; i++) {
      const x = random() * w;
      const y = random() * h;
      const rx = 2 + random() * random() * 12;
      const ry = rx * (0.5 + random() * 0.5);
      const t = random() * Math.PI;
      const tone = random() < 0.3 ? [68, 64, 62] : random() < 0.5 ? [176, 168, 150] : [138, 116, 90];
      ctx.fillStyle = `rgba(${tone.join(',')},0.8)`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, t, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(30,28,26,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + 1, y + 1.2, rx, ry * 0.5, t, 0, Math.PI);
      ctx.fill();
    }
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? '200,192,172' : '60,56,50'},${0.1 + random() * 0.25})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 1.5, 1 + random() * 1.5);
    }
    // Cracks, wandering and forking.
    ctx.strokeStyle = 'rgba(40,36,32,0.55)';
    for (let i = 0; i < 6; i++) {
      let x = random() * w;
      let y = random() * h;
      let d = random() * Math.PI * 2;
      ctx.lineWidth = 0.8 + random() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 14; s++) {
        d += (random() - 0.5) * 0.9;
        x += Math.cos(d) * 6;
        y += Math.sin(d) * 6;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Lichen: crusty pale grey-green rosettes and a few orange ones.
    for (let i = 0; i < 26; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 4 + random() * 14;
      const col = random() < 0.75 ? '176,184,150' : '196,140,60';
      for (let k = 0; k < 14; k++) {
        const a = random() * Math.PI * 2;
        const d = random() * r;
        ctx.fillStyle = `rgba(${col},${0.35 + random() * 0.35})`;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + random() * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

const KINDS: Record<string, ((random: () => number, options?: { damp?: boolean }) => Texture) | undefined> = { rubble, dressed, old, new: newer, slate, gritstone, pit };
export const STONE_KINDS = Object.keys(KINDS);

/** A stone texture of `kind` (one of `STONE_KINDS`, rubble to begin with), drawn from `random`; `options` go to the kind (rubble's `damp`). */
export function stoneTexture(random: () => number, kind = 'rubble', options?: { damp?: boolean }): Texture {
  const make = KINDS[kind];
  if (!make) throw new Error(`no stone of kind "${kind}": ${STONE_KINDS.join(', ')}`);
  return make(random, options);
}

/** What the stone kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Stone',
  about: 'Stone textures for walls, buildings and the pit, by kind',
  pieces: [
    {
      name: 'stoneTexture', about: 'A stone texture of a kind, drawn from a random stream', takes: 'random, kind, { damp }',
      kinds: STONE_KINDS, sample: (kind = 'rubble') => texturePanel(stoneTexture(sampleRandom(), kind), 2, 2),
    },
  ],
};
