// Safety signs (#1489): the boards that say what will hurt you, drawn on a canvas with their lettering fitted inside them. Begun with the slurry
// store's sign and the pit's DANGER boards, whose texture came here from quarryTextures.ts as it was. The electric fence's warning plate
// (electricFenceBuild.ts) is drawn by the fence itself.
//
//   board     black on yellow, a heading and up to three lines, over a strip of plain galvanised steel for the sign's back and edges (the pit's)
//   triangle  a white board, the black-edged yellow warning triangle over a yellow panel of black lettering, three wide by four tall (the slurry store's;
//             after the UK's ISO 7010 W001 farm signs)

import type * as THREE from 'three';
import { canvasTexture } from '../outbuildingProps.ts';
import { sampleRandom, texturePanel, type Kit } from './catalogue.ts';

type Texture = THREE.CanvasTexture<HTMLCanvasElement>;

/** The lettered part of a `board`'s texture is its top `face` px of the canvas; the strip under it is plain galvanised steel, for a sign's back and edges. */
export const SIGN_SIZE: { w: number; h: number; face: number } = { w: 512, h: 512, face: 360 };
/** The `triangle` sign's canvas, px: its board is three wide by four tall. */
export const TRIANGLE_SIGN: { w: number; h: number } = { w: 600, h: 800 };
/** The yellow panel under the triangle that the lettering sits in, px. */
export const TRIANGLE_PANEL: { x: number; y: number; w: number; h: number } = { x: 26, y: 430, w: 548, h: 344 };

/** One line of lettering placed: its middle, and the size it is drawn at. */
export interface SignRow { text: string; size: number; x: number; y: number }

/**
 * Lays lines of lettering out inside `panel`, one under the other with even gaps: each is made smaller until it fits across with `margin` px to
 * spare either side, and all of them until they fit down. `measure(text, size)` is a line's width in px at a size. Pure.
 */
export function layLettering(
  lines: readonly { text: string; size: number }[], panel: { x: number; y: number; w: number; h: number }, measure: (text: string, size: number) => number, margin = 22,
): SignRow[] {
  const across = panel.w - margin * 2;
  let sizes = lines.map(({ text, size }) => Math.min(size, (size * across) / Math.max(1, measure(text, size))));
  const tall = sizes.reduce((s, v) => s + v, 0);
  const most = (panel.h - margin) * 0.8; // a fifth of the height left over for the gaps
  if (tall > most) sizes = sizes.map((s) => (s * most) / tall);
  const gap = (panel.h - sizes.reduce((s, v) => s + v, 0)) / (lines.length + 1);
  let y = panel.y;
  return lines.map(({ text }, i) => {
    const size = sizes[i] ?? 0;
    y += gap + size;
    return { text, size, x: panel.x + panel.w / 2, y: y - size / 2 };
  });
}

function board(random: () => number, heading: string, lines: readonly string[]): Texture {
  const { w: W, h: H, face: F } = SIGN_SIZE;
  return canvasTexture(W, H, (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = '#d9d6cb';
    ctx.fillRect(0, 0, W, F);
    ctx.fillStyle = '#e8c52a';
    ctx.fillRect(14, 14, W - 28, F - 28);
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, W - 48, F - 48);
    ctx.fillStyle = '#1a1a1a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 70px Arial, Helvetica, sans-serif';
    ctx.fillText(heading, W / 2, 108);
    ctx.font = 'bold 40px Arial, Helvetica, sans-serif';
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 176 + i * 52));
    // Weathering and a bullet hole or two.
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(80,60,30,${0.05 + random() * 0.12})`;
      ctx.fillRect(random() * W, random() * F, 3 + random() * 30, 3 + random() * 6);
    }
    // The galvanised strip: a dull grey with water stains.
    ctx.fillStyle = '#8b9093';
    ctx.fillRect(0, F, W, H - F);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '60,60,56' : '200,204,206'},${0.05 + random() * 0.12})`;
      ctx.fillRect(random() * W, F + random() * (H - F), 6 + random() * 40, 3 + random() * 10);
    }
  });
}

function triangle(random: () => number, heading: string, lines: readonly string[]): Texture {
  const { w: W, h: H } = TRIANGLE_SIGN;
  const P = TRIANGLE_PANEL;
  return canvasTexture(W, H, (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = '#e9e8e1'; // the white board, a few winters old
    ctx.fillRect(0, 0, W, H);
    // The triangle: a thick black edge with round corners, yellow inside, and the exclamation mark.
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(W / 2, 56);
    ctx.lineTo(W / 2 + 190, 385);
    ctx.lineTo(W / 2 - 190, 385);
    ctx.closePath();
    ctx.strokeStyle = '#17150f';
    ctx.lineWidth = 46;
    ctx.stroke();
    ctx.fillStyle = '#ecc31c';
    ctx.fill();
    ctx.fillStyle = '#17150f';
    ctx.beginPath(); // the mark's stroke, wide at the top
    ctx.moveTo(W / 2 - 23, 172);
    ctx.quadraticCurveTo(W / 2, 138, W / 2 + 23, 172);
    ctx.lineTo(W / 2 + 10, 296);
    ctx.lineTo(W / 2 - 10, 296);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W / 2, 334, 19, 0, Math.PI * 2);
    ctx.fill();
    // The panel and its lettering, laid out inside it.
    ctx.fillStyle = '#ecc31c';
    ctx.fillRect(P.x, P.y, P.w, P.h);
    ctx.fillStyle = '#17150f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const font = (size: number): string => `bold ${size}px Arial, Helvetica, sans-serif`;
    const last = lines.length - 1;
    const rows = [{ text: heading, size: 66 }, ...lines.map((text, i) => ({ text, size: i === last ? 62 : 50 }))];
    for (const r of layLettering(rows, P, (text, size) => { ctx.font = font(size); return ctx.measureText(text).width; })) {
      ctx.font = font(r.size);
      ctx.fillText(r.text, r.x, r.y);
    }
    // Weather: thin runs of dirt down from the top edge, and green creeping up from the bottom one.
    for (let i = 0; i < 16; i++) {
      const x = random() * W;
      const len = H * (0.15 + random() * 0.6);
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(74,68,52,${0.1 + random() * 0.16})`);
      g.addColorStop(1, 'rgba(74,68,52,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + random() * 7, len);
    }
    for (let i = 0; i < 60; i++) {
      const x = random() * W;
      const up = 8 + random() * random() * 60;
      const g = ctx.createLinearGradient(0, H, 0, H - up);
      g.addColorStop(0, 'rgba(78,92,52,0.3)');
      g.addColorStop(1, 'rgba(78,92,52,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, H - up, 6 + random() * 22, up);
    }
  });
}

const KINDS: Record<string, ((random: () => number, heading: string, lines: readonly string[]) => Texture) | undefined> = { board, triangle };
export const DANGER_SIGN_KINDS = Object.keys(KINDS);

/** A danger sign's face of `kind` (one of `DANGER_SIGN_KINDS`): a heading and up to three lines, weathered from `random`. */
export function dangerSignTexture(random: () => number, kind: string, heading: string, lines: readonly string[]): Texture {
  const make = KINDS[kind];
  if (!make) throw new Error(`no danger sign of kind "${kind}": ${DANGER_SIGN_KINDS.join(', ')}`);
  return make(random, heading, lines);
}

/** What the safety signs kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Safety signs',
  about: 'Danger boards, drawn with their lettering inside them, by kind',
  helpers: { layLettering: 'where lines of lettering go inside a panel, as sizes and places' },
  pieces: [
    {
      name: 'dangerSignTexture', about: 'A danger sign\'s face: a black on yellow board with a galvanised strip for its back, or a warning triangle over a lettered panel',
      takes: 'random, kind, heading, lines', kinds: DANGER_SIGN_KINDS,
      sample: (kind = 'board') => texturePanel(dangerSignTexture(sampleRandom(), kind, 'DANGER', ['DEEP WATER', 'KEEP OUT']), kind === 'triangle' ? 0.6 : 0.9, kind === 'triangle' ? 0.8 : 0.9),
    },
  ],
};
