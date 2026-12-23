// The workshop manual's drawings and its printed spread (#221): black-ink line drawings with numbered callouts, as a workshop manual has,
// one for each kind of part a job works on (manual.ts DRAWINGS), and the open spread as the book on the bench shows it, oil stains and a
// torn corner on an old copy. Everything draws on a canvas 2D context, so the screen and the model's texture share it.

import { SPECS_HEADS, SPECS_SUB, specsNotes, yearsText, type ManualChapter, type ManualPage } from './manual.ts';

const INK = '#1d1a16';
const PAPER = '#ecdcb4'; // a yellowed cream: a paler one reads blue-grey in the barn's daylight

type Ctx = CanvasRenderingContext2D;

/** A drawing, in a 100 by 100 box that `u` scales to the page. */
type Sketch = (ctx: Ctx, u: (v: number) => number) => void;

/** A callout: a numbered ring and its leader to a point on the drawing. */
function callout(ctx: Ctx, n: number, x: number, y: number, tx: number, ty: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 7 * s, 0, Math.PI * 2);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = `bold ${9 * s}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), x, y + 0.5);
}

function hexagon(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.stroke();
}

function circle(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

const SKETCHES: Record<string, Sketch | undefined> & { engine: Sketch } = {
  // A plug laid on its side: terminal, ribbed insulator, hex, washer, thread, the electrode and its gap.
  plug(ctx, u) {
    const y = 50;
    ctx.strokeRect(u(6), u(y - 4), u(10), u(8));
    for (let i = 0; i < 5; i++) ctx.strokeRect(u(16 + i * 5), u(y - 7), u(5), u(14));
    hexagon(ctx, u(48), u(y), u(12));
    ctx.strokeRect(u(42), u(y - 12), u(12), u(24));
    ctx.strokeRect(u(54), u(y - 10), u(3), u(20));
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.moveTo(u(57 + i * 3.5), u(y - 8));
      ctx.lineTo(u(59 + i * 3.5), u(y + 8));
      ctx.stroke();
    }
    ctx.strokeRect(u(57), u(y - 8), u(25), u(16));
    ctx.beginPath();
    ctx.moveTo(u(82), u(y));
    ctx.lineTo(u(88), u(y));
    ctx.moveTo(u(82), u(y + 7));
    ctx.lineTo(u(92), u(y + 7));
    ctx.lineTo(u(92), u(y + 2));
    ctx.stroke();
    callout(ctx, 1, u(12), u(22), u(11), u(y - 4), u(1) / 1);
    callout(ctx, 2, u(48), u(18), u(48), u(y - 12), u(1));
    callout(ctx, 3, u(70), u(80), u(70), u(y + 8), u(1));
    callout(ctx, 4, u(92), u(28), u(90), u(y + 1), u(1));
  },
  // Contact breaker points: the base plate, the fixed contact and the moving one on its arm, the cam that opens them, and the gap.
  points(ctx, u) {
    circle(ctx, u(50), u(50), u(40));
    ctx.beginPath();
    ctx.ellipse(u(50), u(50), u(10), u(8), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(u(62), u(20), u(8), u(26));
    ctx.beginPath();
    ctx.moveTo(u(30), u(78));
    ctx.lineTo(u(56), u(38));
    ctx.lineTo(u(64), u(34));
    ctx.stroke();
    circle(ctx, u(30), u(78), u(3));
    ctx.strokeRect(u(58), u(30), u(4), u(8));
    circle(ctx, u(76), u(66), u(3));
    callout(ctx, 1, u(90), u(12), u(68), u(24), u(1));
    callout(ctx, 2, u(14), u(22), u(56), u(38), u(1));
    callout(ctx, 3, u(50), u(96), u(50), u(58), u(1));
    callout(ctx, 4, u(92), u(84), u(78), u(68), u(1));
  },
  // A carburettor: the body, its slide on top, the float bowl under, the jets inside in dashes.
  carb(ctx, u) {
    ctx.strokeRect(u(30), u(30), u(40), u(26));
    ctx.strokeRect(u(40), u(14), u(20), u(16));
    ctx.strokeRect(u(36), u(56), u(28), u(20));
    ctx.strokeRect(u(10), u(36), u(20), u(14));
    ctx.strokeRect(u(70), u(36), u(20), u(14));
    ctx.setLineDash([u(2), u(2)]);
    ctx.strokeRect(u(47), u(48), u(6), u(22));
    ctx.strokeRect(u(56), u(52), u(4), u(16));
    ctx.setLineDash([]);
    for (const x of [38, 62]) circle(ctx, u(x), u(73), u(2));
    callout(ctx, 1, u(50), u(6), u(50), u(14), u(1));
    callout(ctx, 2, u(20), u(84), u(37), u(70), u(1));
    callout(ctx, 3, u(84), u(84), u(50), u(66), u(1));
  },
  // A wheel: tyre, rim, the hub and its nuts, the valve.
  wheel(ctx, u) {
    circle(ctx, u(50), u(50), u(40));
    circle(ctx, u(50), u(50), u(28));
    circle(ctx, u(50), u(50), u(12));
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI / 2) * i + Math.PI / 4;
      hexagon(ctx, u(50 + Math.cos(a) * 8), u(50 + Math.sin(a) * 8), u(2.4));
    }
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24;
      ctx.beginPath();
      ctx.moveTo(u(50 + Math.cos(a) * 35), u(50 + Math.sin(a) * 35));
      ctx.lineTo(u(50 + Math.cos(a) * 40), u(50 + Math.sin(a) * 40));
      ctx.stroke();
    }
    ctx.strokeRect(u(72), u(56), u(3), u(8));
    callout(ctx, 1, u(92), u(10), u(78), u(24), u(1));
    callout(ctx, 2, u(8), u(90), u(30), u(70), u(1));
    callout(ctx, 3, u(50), u(96), u(56), u(56), u(1));
    callout(ctx, 4, u(94), u(72), u(75), u(62), u(1));
  },
  // A chain over two sprockets, the adjuster at the axle.
  chain(ctx, u) {
    circle(ctx, u(22), u(50), u(10));
    circle(ctx, u(74), u(50), u(20));
    circle(ctx, u(74), u(50), u(5));
    ctx.setLineDash([u(3), u(1.5)]);
    ctx.beginPath();
    ctx.moveTo(u(22), u(40));
    ctx.lineTo(u(74), u(30));
    ctx.moveTo(u(22), u(60));
    ctx.quadraticCurveTo(u(48), u(76), u(74), u(70));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeRect(u(88), u(46), u(10), u(8));
    ctx.beginPath();
    ctx.moveTo(u(48), u(70));
    ctx.lineTo(u(48), u(80));
    ctx.moveTo(u(44), u(80));
    ctx.lineTo(u(52), u(80));
    ctx.stroke();
    callout(ctx, 1, u(10), u(20), u(20), u(42), u(1));
    callout(ctx, 2, u(48), u(94), u(48), u(80), u(1));
    callout(ctx, 3, u(94), u(24), u(92), u(46), u(1));
  },
  // A single-cylinder top end: head with fins and its nuts, barrel, piston in dashes, crankcase.
  engine(ctx, u) {
    ctx.strokeRect(u(30), u(10), u(40), u(16));
    for (let i = 0; i < 4; i++) ctx.strokeRect(u(26), u(30 + i * 7), u(48), u(4));
    ctx.strokeRect(u(34), u(26), u(32), u(32));
    ctx.setLineDash([u(2), u(2)]);
    ctx.strokeRect(u(40), u(34), u(20), u(16));
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(u(22), u(58));
    ctx.lineTo(u(78), u(58));
    ctx.lineTo(u(84), u(88));
    ctx.lineTo(u(16), u(88));
    ctx.closePath();
    ctx.stroke();
    for (const x of [33, 67]) hexagon(ctx, u(x), u(12), u(2.4));
    callout(ctx, 1, u(14), u(8), u(32), u(12), u(1));
    callout(ctx, 2, u(90), u(36), u(74), u(36), u(1));
    callout(ctx, 3, u(50), u(70), u(50), u(48), u(1));
  },
  // An air box with its foam filter lifted out over it.
  filter(ctx, u) {
    ctx.strokeRect(u(16), u(54), u(68), u(32));
    ctx.strokeRect(u(12), u(48), u(76), u(6));
    ctx.beginPath();
    ctx.ellipse(u(50), u(26), u(26), u(10), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(u(50), u(26), u(14), u(5), 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.moveTo(u(30 + i * 5), u(22));
      ctx.lineTo(u(31 + i * 5), u(30));
      ctx.stroke();
    }
    ctx.setLineDash([u(2), u(2)]);
    ctx.beginPath();
    ctx.moveTo(u(50), u(36));
    ctx.lineTo(u(50), u(48));
    ctx.stroke();
    ctx.setLineDash([]);
    callout(ctx, 1, u(88), u(14), u(74), u(24), u(1));
    callout(ctx, 2, u(8), u(30), u(12), u(50), u(1));
    callout(ctx, 3, u(90), u(78), u(84), u(70), u(1));
  },
  // Two pulleys and a drive belt, a cover's outline.
  belt(ctx, u) {
    circle(ctx, u(28), u(50), u(16));
    circle(ctx, u(28), u(50), u(4));
    circle(ctx, u(74), u(50), u(20));
    circle(ctx, u(74), u(50), u(5));
    ctx.beginPath();
    ctx.moveTo(u(28), u(34));
    ctx.lineTo(u(74), u(30));
    ctx.moveTo(u(28), u(66));
    ctx.lineTo(u(74), u(70));
    ctx.stroke();
    ctx.setLineDash([u(3), u(2)]);
    ctx.beginPath();
    ctx.roundRect?.(u(6), u(24), u(92), u(54), u(20));
    ctx.stroke();
    ctx.setLineDash([]);
    callout(ctx, 1, u(28), u(92), u(28), u(66), u(1));
    callout(ctx, 2, u(50), u(14), u(50), u(32), u(1));
    callout(ctx, 3, u(92), u(92), u(80), u(66), u(1));
  },
  // A battery, its terminals and the leads.
  battery(ctx, u) {
    ctx.strokeRect(u(20), u(36), u(60), u(44));
    ctx.strokeRect(u(20), u(30), u(60), u(6));
    ctx.strokeRect(u(28), u(22), u(8), u(8));
    ctx.strokeRect(u(64), u(22), u(8), u(8));
    ctx.font = `bold ${u(10)}px Georgia, serif`;
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.fillText('+', u(68), u(48));
    ctx.fillText('−', u(32), u(48));
    ctx.beginPath();
    ctx.moveTo(u(32), u(22));
    ctx.bezierCurveTo(u(32), u(8), u(10), u(10), u(8), u(20));
    ctx.moveTo(u(68), u(22));
    ctx.bezierCurveTo(u(68), u(8), u(90), u(10), u(92), u(20));
    ctx.stroke();
    callout(ctx, 1, u(18), u(92), u(30), u(76), u(1));
    callout(ctx, 2, u(84), u(92), u(68), u(30), u(1));
  },
  // A lamp: its shell, the bulb, the lens's lines.
  lamp(ctx, u) {
    circle(ctx, u(46), u(50), u(30));
    circle(ctx, u(46), u(50), u(24));
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(u(26), u(50 + i * 8));
      ctx.lineTo(u(66), u(50 + i * 8));
      ctx.stroke();
    }
    circle(ctx, u(88), u(50), u(6));
    ctx.strokeRect(u(85), u(56), u(6), u(8));
    ctx.beginPath();
    ctx.moveTo(u(46), u(80));
    ctx.lineTo(u(46), u(94));
    ctx.stroke();
    callout(ctx, 1, u(12), u(14), u(26), u(30), u(1));
    callout(ctx, 2, u(88), u(28), u(88), u(44), u(1));
    callout(ctx, 3, u(64), u(94), u(46), u(90), u(1));
  },
  // A body panel with the crack and the ties across it.
  body(ctx, u) {
    ctx.beginPath();
    ctx.moveTo(u(8), u(70));
    ctx.quadraticCurveTo(u(20), u(20), u(60), u(24));
    ctx.lineTo(u(92), u(30));
    ctx.lineTo(u(92), u(78));
    ctx.lineTo(u(8), u(78));
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(u(50), u(26));
    ctx.lineTo(u(54), u(40));
    ctx.lineTo(u(48), u(52));
    ctx.lineTo(u(53), u(64));
    ctx.stroke();
    for (const y of [36, 50, 62]) {
      circle(ctx, u(43), u(y), u(1.4));
      circle(ctx, u(60), u(y), u(1.4));
    }
    callout(ctx, 1, u(70), u(12), u(54), u(36), u(1));
    callout(ctx, 2, u(24), u(92), u(43), u(62), u(1));
  },
};

/** Draws drawing `kind` in the box x, y, w, h (square: the smaller side). */
export function drawSketch(ctx: Ctx, kind: string, x: number, y: number, w: number, h: number): void {
  const side = Math.min(w, h);
  const ox = x + (w - side) / 2;
  const oy = y + (h - side) / 2;
  const k = side / 100;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, k * 0.9);
  ctx.lineJoin = 'round';
  (SKETCHES[kind] ?? SKETCHES.engine)(ctx, (v) => v * k);
  ctx.restore();
}

/** A small seeded random, so an old copy's stains are the same every time you open it. */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Oil thumbprints and a mug ring over a page, for an old copy. */
export function drawStains(ctx: Ctx, w: number, h: number, seed: number): void {
  const r = seeded(seed);
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const x = w * (0.15 + r() * 0.7);
    const y = h * (0.2 + r() * 0.65);
    const rad = Math.min(w, h) * (0.05 + r() * 0.05);
    const g = ctx.createRadialGradient(x, y, rad * 0.1, x, y, rad);
    g.addColorStop(0, 'rgba(60,45,20,0.28)');
    g.addColorStop(0.7, 'rgba(70,55,25,0.16)');
    g.addColorStop(1, 'rgba(70,55,25,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * 1.3, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    // A thumb's whorl in the stain.
    ctx.strokeStyle = 'rgba(40,30,12,0.18)';
    ctx.lineWidth = 1;
    for (let k = 1; k < 5; k++) {
      ctx.beginPath();
      ctx.ellipse(x, y, rad * 0.16 * k, rad * 0.2 * k, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const mx = w * (0.55 + r() * 0.3);
  const my = h * (0.6 + r() * 0.25);
  const mr = Math.min(w, h) * 0.13;
  ctx.strokeStyle = 'rgba(110,70,30,0.3)';
  ctx.lineWidth = Math.max(2, mr * 0.08);
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0.3, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
}

/** Writes `text` wrapped to `width`, from x, y; returns the y under the last line. */
function wrap(ctx: Ctx, text: string, x: number, y: number, width: number, line: number) {
  const words = text.split(' ');
  let row = '';
  for (const w of words) {
    const next = row ? `${row} ${w}` : w;
    if (ctx.measureText(next).width > width && row) {
      ctx.fillText(row, x, y);
      y += line;
      row = w;
    } else row = next;
  }
  if (row) ctx.fillText(row, x, y);
  return y + line;
}

/** A figure kept on one line with its unit (and the pre-mix with its ratio), so a cell never wraps "rpm" or "°C" onto a line of its own. */
export const keepUnits = (text: string): string => text.replace(/(\d) (?=rpm|psi|bar|°C)/g, '$1\u00a0').replace(/pre-mix /g, 'pre-mix\u00a0');

/** `text` broken into lines no wider than `width` in the context's font. */
function linesOf(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = [];
  let row = '';
  for (const w of text.split(' ')) {
    const next = row ? `${row} ${w}` : w;
    if (ctx.measureText(next).width > width && row) {
      out.push(row);
      row = w;
    } else row = next;
  }
  if (row) out.push(row);
  return out;
}

/**
 * The specifications page (#2123): its title and the line under it, then the table on the left page (what, as it left the factory, its
 * tolerance), ruled, each cell wrapped in its column; the drawing and the notes on how they are read on the right.
 */
function drawSpecs(ctx: Ctx, page: ManualPage, m: number, top: number, half: number, h: number, body: number): void {
  const rows = page.specs ?? [];
  const width = half - m * 2;
  ctx.font = `bold ${Math.round(h * 0.036)}px Georgia, serif`;
  let y = wrap(ctx, page.title, m, top + h * 0.02, width, h * 0.042);
  ctx.font = `italic ${body}px Georgia, serif`;
  y = wrap(ctx, SPECS_SUB, m, y, width, body * 1.25) + body * 0.4;
  const cols = [m, m + width * 0.34, m + width * 0.65, m + width]; // what, factory, tolerance: the last two take the longer words
  const line = body * 1.2;
  const rule = (at: number, thick: number) => ctx.fillRect(m, at, width, thick);
  ctx.font = `bold ${body}px Georgia, serif`;
  SPECS_HEADS.forEach((t, i) => ctx.fillText(t, cols[i], y));
  rule(y + body * 0.4, 1.2);
  y += body * 0.4;
  for (const r of rows) {
    const cells = [r.what, r.factory, r.tolerance].map((t, i) => {
      ctx.font = `${i ? '' : 'bold '}${body}px Georgia, serif`;
      return linesOf(ctx, keepUnits(t), cols[i + 1] - cols[i] - body * 0.6);
    });
    const tall = Math.max(...cells.map((c) => c.length));
    cells.forEach((c, i) => {
      ctx.font = `${i ? '' : 'bold '}${body}px Georgia, serif`;
      c.forEach((t, k) => ctx.fillText(t, cols[i], y + line * (k + 1)));
    });
    y += line * tall + body * 0.45;
    rule(y, 0.6);
  }
  drawSketch(ctx, page.drawing, half + m, top - body, width, h * 0.42);
  let ny = h * 0.6;
  ctx.font = `bold ${body}px Georgia, serif`;
  ctx.fillText('Notes', half + m, ny);
  ctx.font = `${body}px Georgia, serif`;
  for (const n of specsNotes(page)) ny = wrap(ctx, n, half + m, ny + body * 1.5, width, body * 1.25) - body * 0.5;
}

/**
 * The open spread as the book on the bench shows it, on a w by h canvas (the left page then the right): the running head, the job's
 * title, tools and steps on the left, the drawing and figures on the right; a contents page lists the chapter's jobs. An old copy is
 * stained and its top right corner torn off (left transparent, for the model to show the page under it).
 */
export function drawSpread(ctx: Ctx, w: number, h: number, chapter: ManualChapter | null | undefined, page: ManualPage | null | undefined, folio: number): void {
  const half = w / 2;
  const m = w * 0.04;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  // The gutter's shadow, where the pages curve into the spine.
  const g = ctx.createLinearGradient(half - w * 0.06, 0, half + w * 0.06, 0);
  g.addColorStop(0, 'rgba(60,45,25,0)');
  g.addColorStop(0.5, 'rgba(60,45,25,0.35)');
  g.addColorStop(1, 'rgba(60,45,25,0)');
  ctx.fillStyle = g;
  ctx.fillRect(half - w * 0.06, 0, w * 0.12, h);
  if (!chapter) return;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const small = Math.round(h * 0.024);
  ctx.font = `italic ${small}px Georgia, serif`;
  ctx.fillText(`${chapter.name}  ${yearsText(chapter.years)}`, m, m + small);
  ctx.textAlign = 'right';
  ctx.fillText(page ? page.title : 'Contents', w - m - (chapter.older ? w * 0.08 : 0), m + small); // clear of an old copy's torn corner
  ctx.fillRect(m, m + small * 1.5, w - m * 2, 1.5);
  ctx.textAlign = 'center';
  ctx.fillText(String(folio), half / 2, h - m * 0.6);
  ctx.fillText(String(folio + 1), half * 1.5, h - m * 0.6);
  ctx.textAlign = 'left';
  const body = Math.round(h * 0.026);
  let y = m + small * 3.4;
  if (!page) {
    ctx.font = `bold ${Math.round(h * 0.05)}px Georgia, serif`;
    ctx.fillText(chapter.name, m, y + h * 0.03);
    y += h * 0.09;
    ctx.font = `${body}px Georgia, serif`;
    chapter.pages.forEach((p, i) => {
      const col = i < Math.ceil(chapter.pages.length / 2) ? 0 : 1;
      const row = col ? i - Math.ceil(chapter.pages.length / 2) : i;
      ctx.fillText(`${i + 1}  ${p.title}`, m + col * half, y + row * body * 1.35);
    });
  } else if (page.specs) {
    drawSpecs(ctx, page, m, y, half, h, body);
  } else {
    ctx.font = `bold ${Math.round(h * 0.036)}px Georgia, serif`;
    y = wrap(ctx, page.title, m, y + h * 0.02, half - m * 2, h * 0.042);
    ctx.font = `bold ${body}px Georgia, serif`;
    ctx.fillText('Tools', m, y + body * 0.4);
    ctx.font = `${body}px Georgia, serif`;
    y = wrap(ctx, page.tools.join(', '), m, y + body * 1.6, half - m * 2, body * 1.25);
    const hang = body * 1.3; // each step's number in the margin, its words hung clear of it
    page.steps.forEach((s, i) => {
      ctx.fillText(String(i + 1), m, y + body * 0.3);
      y = wrap(ctx, s, m + hang, y + body * 0.3, half - m * 2 - hang, body * 1.25);
    });
    drawSketch(ctx, page.drawing, half + m, m + small * 2.6, half - m * 2, h * 0.5);
    let fy = h * 0.66;
    ctx.font = `bold ${body}px Georgia, serif`;
    ctx.fillText('Figures', half + m, fy);
    ctx.font = `${body}px Georgia, serif`;
    for (const [what, value] of page.figures) {
      fy += body * 1.4;
      ctx.fillText(what, half + m, fy);
      ctx.textAlign = 'right';
      ctx.fillText(value, w - m, fy);
      ctx.textAlign = 'left';
      ctx.fillRect(half + m, fy + body * 0.35, half - m * 2, 0.6);
    }
  }
  if (chapter.older) {
    if (page?.specs) {
      // On the specifications the thumbprints and the mug ring are on the right page, beside the table, never over a figure (#2123).
      ctx.save();
      ctx.translate(half, 0);
      drawStains(ctx, half, h, folio * 977 + chapter.id.length * 131);
      ctx.restore();
    } else drawStains(ctx, w, h, folio * 977 + chapter.id.length * 131);
    // The top right corner torn off in a ragged line: the page under it shows, a shade darker, with the torn edge's white fibres.
    const c = w * 0.09;
    const edge: [number, number][] = [[w - c, 0]];
    for (let i = 1; i < 8; i++) edge.push([w - c + (c * i) / 8 + ((i * 37) % 5) - 2, (c * i) / 8 + ((i * 53) % 4) - 1.5]);
    edge.push([w, c]);
    ctx.save();
    ctx.beginPath();
    edge.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.lineTo(w, 0);
    ctx.closePath();
    ctx.fillStyle = '#d6c398';
    ctx.fill();
    ctx.beginPath();
    edge.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.strokeStyle = '#fbf7ea';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}
