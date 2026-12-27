// The one sheet for what is lettered or cut out on the village green (#1547): the papers pinned on the notice board, the plate on the bench, the dog bin's label, and the white chain,
// seen from its side and from over it. A thing's place is a rectangle in px (`GREEN_PATCHES`), its uv from `onSheet` (shopFrontTextures.ts).

import type { MeshStandardMaterial } from 'three';
import { stream } from '../core/random.ts';
import { canvasTexture } from './outbuildingProps.ts';
import { NOTICE_BOARD, PLAQUE } from './villageGreen.ts';
import { cutSheetMaterial } from './villageTextures.ts';
import type { Patch } from './shopFrontTextures.ts';

type Ctx = CanvasRenderingContext2D;
type Random = () => number;

export const GREEN_SHEET = { w: 1024, h: 512 };
const PAPERS_W = 716;
/** Where each thing is on the sheet. */
export const GREEN_PATCHES = {
  papers: { x: 4, y: 4, w: PAPERS_W, h: Math.round((PAPERS_W * NOTICE_BOARD.h) / NOTICE_BOARD.w) }, plaque: { x: 732, y: 4, w: 284, h: Math.round((284 * PLAQUE.h) / PLAQUE.w) },
  dog: { x: 732, y: 88, w: 120, h: 156 }, brass: { x: 880, y: 96, w: 40, h: 40 }, side: { x: 732, y: 260, w: 288, h: 36 }, over: { x: 732, y: 312, w: 288, h: 36 },
} satisfies Record<string, Patch>;
/** How many links the chain's patches have, and how long that is, m. */
export const CHAIN_PATCH = { links: 4, long: 0.3 };

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'Arial, Helvetica, sans-serif';

/** A line of a notice: what it says, its size in px, and its face. */
type Line = readonly [text: string, size: number, face?: string];
/** What is pinned up, each on its own paper, px from the board's top left, turned a little: nothing here is anybody real. */
export const NOTICES: ReadonlyArray<{ x: number, y: number, w: number, h: number, turn: number, paper: string, ink: string, lines: readonly Line[] }> = [
  { x: 26, y: 76, w: 196, h: 262, turn: -0.012, paper: '#f4f1e6', ink: '#1d2a44', lines: [['PARISH COUNCIL', 20, `bold ${SERIF}`], ['Next meeting', 17], ['Tuesday, 7.30 pm', 20, `bold ${SERIF}`], ['at the Plough & Harrow', 16], ['1. The brook', 15], ['2. Potholes', 15], ['3. The other potholes', 15], ['All welcome', 18, `italic ${SERIF}`]] },
  { x: 244, y: 88, w: 216, h: 296, turn: 0.016, paper: '#f3d95a', ink: '#7a1420', lines: [['VILLAGE SHOW', 27, `bold ${SANS}`], ['on the green', 19, `italic ${SERIF}`], ['Saturday, 2 pm', 24, `bold ${SANS}`], ['Marrows, jam', 19], ['and sponges', 19], ['Dog with the', 19], ['waggiest tail', 19], ['Teas 50p', 24, `bold ${SANS}`]] },
  { x: 486, y: 74, w: 200, h: 196, turn: 0.022, paper: '#bfe0ea', ink: '#123a4a', lines: [['JUMBLE SALE', 24, `bold ${SANS}`], ['Sunday, 11 am', 20, `bold ${SANS}`], ['outside the shop', 17], ['Bring a bag', 17, `italic ${SERIF}`], ['and take some home', 17, `italic ${SERIF}`]] },
  { x: 498, y: 300, w: 176, h: 142, turn: -0.03, paper: '#fbfaf4', ink: '#22242a', lines: [['LOST', 28, `bold ${SANS}`], ['One wellington.', 17], ['Left foot, green.', 17], ['Ask in the shop', 17, `italic ${SERIF}`]] },
  { x: 40, y: 362, w: 170, h: 98, turn: 0.018, paper: '#f7f2dc', ink: '#2a4a2a', lines: [['Eggs, £1.50', 21, `bold ${SERIF}`], ['honesty box', 17], ['by the bridge', 17]] },
];

function speckle(ctx: Ctx, random: Random, p: Patch, n: number, rgb: string, a: number): void {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${rgb},${a * (0.3 + random() * 0.7)})`;
    ctx.fillRect(p.x + random() * p.w, p.y + random() * p.h, 1 + random() * 3, 1 + random() * 2);
  }
}

/** The board's cork behind its glassless front, the parish's name along its head, and the papers pinned to it. */
function papers(ctx: Ctx, random: Random, p: Patch): void {
  ctx.fillStyle = '#a98456';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  speckle(ctx, random, p, 2600, '74,48,22', 0.42);
  speckle(ctx, random, p, 1400, '226,190,136', 0.4);
  ctx.fillStyle = '#23402f';
  ctx.fillRect(p.x, p.y, p.w, 54);
  ctx.fillStyle = '#f0e6c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 34px ${SERIF}`;
  ctx.fillText('NETHER THORNBY', p.x + p.w / 2, p.y + 29);
  for (const { x, y, w, h, turn, paper, ink, lines } of NOTICES) {
    ctx.save();
    ctx.translate(p.x + x + w / 2, p.y + y + h / 2);
    ctx.rotate(turn);
    ctx.fillStyle = 'rgba(30,18,8,0.35)';
    ctx.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);
    ctx.fillStyle = paper;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); // weather, up from its foot
    g.addColorStop(0, 'rgba(120,96,50,0)');
    g.addColorStop(1, 'rgba(120,96,50,0.2)');
    ctx.fillStyle = g;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = ink;
    const step = (h - 30) / lines.length;
    lines.forEach(([text, size, face = SERIF], i) => {
      const [style, family] = /^(bold|italic) /.test(face) ? [face.split(' ')[0], face.slice(face.indexOf(' ') + 1)] : ['', face];
      ctx.font = `${style} ${size}px ${family}`.trim();
      ctx.fillText(text, 0, -h / 2 + 20 + (i + 0.5) * step, w - 18);
    });
    for (const sx of [-1, 1]) { // a drawing pin at each top corner
      ctx.fillStyle = sx < 0 ? '#b8252b' : '#2e5fa8';
      ctx.beginPath();
      ctx.arc(sx * (w / 2 - 9), -h / 2 + 9, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(sx * (w / 2 - 9) - 2, -h / 2 + 6, 2, 2);
    }
    ctx.restore();
  }
}

/** The bench's plate: brass gone brown at its edges, its words cut in and blacked, a screw at each end. */
function plaque(ctx: Ctx, random: Random, p: Patch): void {
  const g = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h);
  g.addColorStop(0, '#b8974a');
  g.addColorStop(0.45, '#d8bd72');
  g.addColorStop(1, '#a68238');
  ctx.fillStyle = g;
  ctx.fillRect(p.x - 3, p.y - 3, p.w + 6, p.h + 6);
  speckle(ctx, random, p, 260, '84,56,16', 0.3);
  ctx.strokeStyle = 'rgba(58,38,12,0.7)';
  ctx.lineWidth = 2;
  ctx.strokeRect(p.x + 5, p.y + 5, p.w - 10, p.h - 10);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 18px ${SERIF}`;
  PLAQUE.lines.forEach((text, i) => {
    const y = p.y + p.h * (i ? 0.68 : 0.34);
    ctx.fillStyle = 'rgba(255,240,190,0.55)';
    ctx.fillText(text, p.x + p.w / 2, y + 1.2, p.w - 58);
    ctx.fillStyle = '#2c1d0a';
    ctx.fillText(text, p.x + p.w / 2, y, p.w - 58);
  });
  for (const x of [p.x + 15, p.x + p.w - 15]) {
    ctx.fillStyle = '#6d5220';
    ctx.beginPath();
    ctx.arc(x, p.y + p.h / 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e6cf8c';
    ctx.beginPath();
    ctx.arc(x - 0.6, p.y + p.h / 2 - 0.6, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3512';
    ctx.fillRect(x - 5, p.y + p.h / 2 - 1.4, 9, 1.8);
  }
}

/** The dog bin's label: a white dog sitting, over DOG WASTE ONLY. */
function dog(ctx: Ctx, random: Random, p: Patch): void {
  ctx.fillStyle = '#f2f0e8';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = '#a9191f';
  ctx.fillRect(p.x + 6, p.y + 6, p.w - 12, p.h - 54);
  const at = (x: number, y: number): readonly [number, number] => [p.x + 6 + x, p.y + 6 + y];
  ctx.fillStyle = '#f6f4ec';
  ctx.beginPath(); // sitting, facing left: nose, brow, ear, neck, back, tail, haunch, feet, chest, jaw
  for (const [x, y] of [[20, 32], [32, 24], [38, 14], [47, 16], [50, 28], [64, 46], [74, 66], [84, 64], [95, 54], [92, 72], [80, 84], [76, 92], [50, 92], [52, 82], [46, 74], [44, 92], [30, 92], [35, 86], [35, 58], [33, 42], [21, 39]]) ctx.lineTo(...at(x, y));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1c1c1c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 21px ${SANS}`;
  ctx.fillText('DOG WASTE', p.x + p.w / 2, p.y + p.h - 34, p.w - 10);
  ctx.fillText('ONLY', p.x + p.w / 2, p.y + p.h - 13, p.w - 10);
  speckle(ctx, random, p, 120, '70,58,40', 0.22);
}

/** Four links of white chain, every other one seen face on and the rest edge on, `turned` the other way about: the two are the chain from its side and from over it. */
function chain(ctx: Ctx, p: Patch, turned: number): void {
  ctx.clearRect(p.x, p.y - 4, p.w, p.h + 8);
  ctx.fillStyle = 'rgba(236,234,224,0.03)'; // so what is cut away is white too, and the chain keeps its colour from further off
  ctx.fillRect(p.x, p.y - 4, p.w, p.h + 8);
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.w, p.h);
  ctx.clip();
  const pitch = p.w / CHAIN_PATCH.links;
  const link = (i: number, face: boolean): void => {
    const [cx, cy, half] = [p.x + (i + 0.5) * pitch, p.y + p.h / 2, pitch / 2 + 7];
    const ring = (dy: number, colour: string, wide: number): void => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = wide;
      ctx.beginPath();
      if (face) ctx.ellipse(cx, cy + dy, half - 5, 11, 0, 0, Math.PI * 2);
      else { ctx.moveTo(cx - half + 4, cy + dy); ctx.lineTo(cx + half - 4, cy + dy); }
      ctx.stroke();
    };
    ring(1.5, '#9a978a', 9);
    ring(0, '#e9e7dc', 8);
    ring(-1.6, '#fbfaf3', 3);
  };
  for (const face of [true, false]) for (let i = -1; i <= CHAIN_PATCH.links; i++) if ((((i + turned) % 2) + 2) % 2 === (face ? 0 : 1)) link(i, face);
  ctx.restore();
}

let sheet: MeshStandardMaterial | null = null;
/** The sheet's one material, what is clear on it cut away: made once. */
export function greenSheetMaterial(): MeshStandardMaterial {
  if (sheet) return sheet;
  const map = canvasTexture(GREEN_SHEET.w, GREEN_SHEET.h, (ctx, w, h) => {
    const random = stream(1547, 'greenSheet');
    ctx.fillStyle = '#c9a85c';
    ctx.fillRect(0, 0, w, h);
    papers(ctx, random, GREEN_PATCHES.papers);
    plaque(ctx, random, GREEN_PATCHES.plaque);
    dog(ctx, random, GREEN_PATCHES.dog);
    chain(ctx, GREEN_PATCHES.side, 0);
    chain(ctx, GREEN_PATCHES.over, 1);
  });
  map.anisotropy = 8;
  sheet = cutSheetMaterial(map);
  sheet.name = 'the green\'s sheet';
  return sheet;
}
