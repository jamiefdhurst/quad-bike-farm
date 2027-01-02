// The farm's stone, by kind (#1414): one maker, `stoneTexture(random, kind)`, for every stone face and stone the farm has, so no place draws its own
// copy (the rule of two, .claude/rules/looks.md). Each kind is the texture its first place drew, unchanged: its colours, its marks and its tile.
//
//   rubble     rough walling in lime mortar, damp at the foot (the field shed, the garden wall, the bridges, the lane's walls and the yard's gateposts)
//   dressed    squared pale gritstone for lintels, mullions, copings and surrounds (the neighbour's farmhouse)
//   tooled     the face of one dressed block, no joints in it: for a quoin, a jamb or a long lintel built as stones of their own (the small farm's barn, #1510)
//   old        rough dark gritstone of the 1700s in uneven courses (the neighbour's farmhouse)
//   new        the later wing's paler, squarer stone (the neighbour's farmhouse)
//   slate      stone slates for a roof, courses shrinking to the ridge (the neighbour's farmhouse)
//   gritstone  a weathered gritstone block or boulder with lichen and moss (the field landmarks, the Moor)
//   pit        flint and gravel in a sandy matrix for the Old Pit's stones and boulders
//   gravel     loose gravel on the ground, packed stones of a few centimetres with the fines between (the beds the village's pavements end in, #1531)
//   field      a weathered field stone in thin beds with lichen, for the hill's flask rock, its cairn and the hut's drawbar stone (#899)
//   hardcore   crushed limestone compacted into a stone track, as a strip across it with its wheel lines, crown and grassy edges (the stone tracks, #1447)
//
// `roadGritMaterial()` (#1744) is the loose grit along the outer edge of Back Lane's passing places with the turf creeping in over it, a strip 0.8 m across.

import { canvasTexture, paintPixels } from '../outbuildingProps.ts';
import { MeshStandardMaterial, RepeatWrapping, type ShaderMaterial, type CanvasTexture } from 'three';
import { detailLayerMaterial } from './detailLayer.ts';
import { materialBall, texturePanel, sampleRandom, type Kit } from './catalogue.ts';

type Texture = CanvasTexture<HTMLCanvasElement>;

/** What a kind takes: rubble's `damp` at its foot and its `long` tile. */
export interface StoneOptions { damp?: boolean; long?: boolean }

const rgb = (r: number, g: number, b: number): string => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
const rgba = (r: number, g: number, b: number, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

/**
 * Rough stone walling, one tile 2 m square: courses of irregular grey-buff stones in pale lime mortar, darker and greener low down (`damp`).
 * `long` makes the tile 4 m along and joins it to itself there, for a long wall seen whole.
 * The damp is in the tile, so a wall taller than the tile gets a second dark band part way up: leave it out (`damp: false`) for one that is.
 */
function rubble(random: () => number, { damp = true, long = false }: StoneOptions = {}): Texture {
  return canvasTexture(long ? 1024 : 512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#9a9384';
    ctx.fillRect(0, 0, w, h);
    let y = 0;
    while (y < h) {
      const ch = 22 + random() * 26;
      let x = -random() * 40;
      const end = long ? w + x : w; // a long tile's course ends where its next tile's first stone starts
      while (x < end) {
        let sw = 30 + random() * 70;
        if (long && end - x - sw < 30) sw = end - x;
        const shade = 95 + random() * 60;
        const warm = random() * 18;
        ctx.fillStyle = `rgb(${shade + warm},${shade + warm * 0.6},${shade - 6})`;
        const inset = 2.5;
        const l0 = x + inset + random() * 3, t0 = y + inset + random() * 3;
        const r0 = x + sw - inset - random() * 3, t1 = y + inset + random() * 3;
        const r1 = x + sw - inset - random() * 3, b0 = y + ch - inset - random() * 3;
        const l1 = x + inset + random() * 3, b1 = y + ch - inset - random() * 3;
        const ends = long && x < 0 ? [0, w] : [0]; // the stone across the join is drawn at both ends
        for (const dx of ends) {
          ctx.beginPath();
          ctx.moveTo(l0 + dx, t0);
          ctx.lineTo(r0 + dx, t1);
          ctx.lineTo(r1 + dx, b0);
          ctx.lineTo(l1 + dx, b1);
          ctx.closePath();
          ctx.fill();
        }
        if (long) weather(ctx, random, [l0, t0, r0, t1, r1, b0, l1, b1], ends);
        x += sw;
      }
      y += ch;
    }
    if (long) return crusts(ctx, w, h, random);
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

/** A laid stone's own face, for the long tile: its grain, its top edge catching the light and its foot in shade, inside its corners `q` (x and y, clockwise from the top left), the same at each of its `ends`. */
function weather(ctx: CanvasRenderingContext2D, random: () => number, q: readonly number[], ends: readonly number[]): void {
  const [ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0, dx = 0, dy = 0] = q;
  for (let i = (bx - ax) * (dy - ay) / 34; i > 0; i--) {
    const l = random() < 0.5 ? 60 + random() * 30 : 170 + random() * 40;
    ctx.fillStyle = rgba(l + 6, l, l - 10, 0.1 + random() * 0.2);
    const x = ax + 2 + random() * (Math.min(bx, cx) - ax - 6), y = Math.max(ay, by) + random() * (Math.min(cy, dy) - Math.max(ay, by) - 2);
    const wide = 1 + random() * 4, high = 1 + random() * 1.6;
    for (const end of ends) ctx.fillRect(x + end, y, wide, high);
  }
  const edge = (x0: number, y0: number, x1: number, y1: number, style: string, width: number): void => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    for (const end of ends) {
      ctx.beginPath();
      ctx.moveTo(x0 + end, y0);
      ctx.lineTo(x1 + end, y1);
      ctx.stroke();
    }
  };
  edge(ax, ay + 0.8, bx, by + 0.8, 'rgba(226,220,200,0.4)', 1.4);
  edge(dx, dy, cx, cy, 'rgba(34,30,24,0.6)', 2);
  edge(bx, by, cx, cy, 'rgba(40,36,30,0.3)', 1.2);
}

/** Lichen and dirt on the long tile: loose patches of small crusts, no two alike and none with an edge you can follow, whole across the tile's joins. */
function crusts(ctx: CanvasRenderingContext2D, w: number, h: number, random: () => number): void {
  for (let i = 0; i < 120; i++) {
    const x = random() * w;
    const y = random() * h;
    const reach = 8 + random() * 26;
    const pale = random() < 0.45;
    for (let k = 0; k < 26; k++) {
      const a = random() * Math.PI * 2;
      const d = random() * random() * reach;
      const r = 0.8 + random() * 3;
      ctx.fillStyle = pale ? rgba(166, 172, 122, 0.12 + random() * 0.2) : rgba(44, 42, 32, 0.07 + random() * 0.12);
      for (const mx of [-w, 0, w]) {
        for (const my of [-h, 0, h]) {
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * d * 1.4 + mx, y + Math.sin(a) * d + my, r * (1 + random()), r, random() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

/** One dressed block's face with no joints (#1510): grey-buff stone, a mason's slanting tool marks across it, pits, soot and a little pale lichen. One tile is two metres and joins itself. */
function tooled(random: () => number): Texture {
  return canvasTexture(512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = rgb(148, 142, 128);
    ctx.fillRect(0, 0, w, h);
    const around = (x: number, y: number, draw: (x: number, y: number) => void): void => {
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) draw(x + dx, y + dy);
    };
    const daub = (x: number, y: number, rx: number, ry: number, style: string): void => around(x, y, (px, py) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    for (let i = 0; i < 90; i++) daub(random() * w, random() * h, 10 + random() * 46, 8 + random() * 30, `rgba(${random() < 0.5 ? '92,86,74' : '188,180,160'},${0.05 + random() * 0.08})`);
    for (let i = 0; i < 1500; i++) { // the chisel's strokes, slanting one way
      const l = random() < 0.5 ? 84 + random() * 30 : 176 + random() * 30;
      const len = 5 + random() * 13;
      ctx.strokeStyle = rgba(l + 6, l, l - 12, 0.12 + random() * 0.16);
      ctx.lineWidth = 0.8 + random();
      around(random() * w, random() * h, (x, y) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len * 0.5, y - len);
        ctx.stroke();
      });
    }
    for (let i = 0; i < 260; i++) daub(random() * w, random() * h, 0.6 + random() * 1.5, 0.6 + random() * 1.2, rgba(58, 52, 44, 0.3 + random() * 0.3));
    for (let i = 0; i < 70; i++) { // lichen, small pale crusts in loose patches
      const x = random() * w;
      const y = random() * h;
      for (let k = 0; k < 6; k++) daub(x + (random() - 0.5) * 22, y + (random() - 0.5) * 18, 1 + random() * 4, 1 + random() * 3, rgba(182, 184, 158, 0.14 + random() * 0.2));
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

/** Draws something near a tile's edge again across it, so the tile meets itself: `draw` is called at each place a thing `r` across its middle shows. */
function acrossEdges(w: number, h: number, x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) if (x + dx > -r && x + dx < w + r && y + dy > -r && y + dy < h + r) draw(x + dx, y + dy);
}

/** A soft round patch of `colour` (r,g,b), `alpha` at its middle and nothing at its rim. */
function softPatch(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${colour},${alpha})`);
  g.addColorStop(0.6, `rgba(${colour},${alpha * 0.55})`);
  g.addColorStop(1, `rgba(${colour},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/**
 * A stone's surface for the pit's stones and boulders (#1004), one tile about a metre across: flint and gravel cemented in a sandy matrix, after the
 * weathered puddingstone at The Lee in Buckinghamshire (geograph 1492773). Most of what shows is the rough matrix and the hollows pebbles have dropped out of.
 * The pebbles lie in drifts, ragged in outline and near the matrix's own tone, each sunk in a soft shadow with the sand lapping over it, and
 * a few are broken through to the dark flint (#1686). The stone's own tint goes over it (its vertex colours). Drawn to tile both ways.
 */
function pit(random: () => number): Texture {
  return canvasTexture(512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = rgb(136, 128, 113);
    ctx.fillRect(0, 0, w, h);
    const patches = (n: number, least: number, most: number, alpha: number, colours: readonly string[]): void => {
      for (let i = 0; i < n; i++) {
        const [x, y, r] = [random() * w, random() * h, least + random() * (most - least)];
        const colour = colours[Math.floor(random() * colours.length)] ?? '136,128,113';
        acrossEdges(w, h, x, y, r, (px, py) => softPatch(ctx, px, py, r, colour, alpha));
      }
    };
    patches(50, 30, 110, 0.4, ['108,102,92', '156,146,126', '128,112,90', '146,140,128']);
    patches(260, 5, 18, 0.28, ['92,85,74', '170,160,139', '116,104,86']);
    // The matrix's sand, coarse and fine.
    for (let i = 0; i < 15000; i++) {
      const l = random() < 0.6 ? 74 + random() * 40 : 148 + random() * 36;
      const d = 1 + random() * 1.4;
      ctx.fillStyle = rgba(l + 5, l, l - 11, 0.16 + random() * 0.24);
      ctx.fillRect(random() * w, random() * h, d, d);
    }
    /** An outline about a middle, `rx` by `ry`, knocked about so no two are one oval; `grow` is for its shadow. */
    const outline = (rx: number, ry: number, turn: number): ((x: number, y: number, grow: number) => void) => {
      const n = 7 + Math.floor(random() * 4);
      const pts = Array.from({ length: n }, (_, i) => {
        const a = ((i + (random() - 0.5) * 0.5) / n) * Math.PI * 2;
        const k = 0.64 + random() * 0.5;
        const [u, v] = [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
        return [u * Math.cos(turn) - v * Math.sin(turn), u * Math.sin(turn) + v * Math.cos(turn)] as const;
      });
      return (x, y, grow) => {
        ctx.beginPath();
        pts.forEach(([u, v], i) => {
          const [nu, nv] = pts[(i + 1) % n] ?? [u, v];
          const [mx, my] = [x + ((u + nu) / 2) * grow, y + ((v + nv) / 2) * grow];
          if (i) ctx.quadraticCurveTo(x + u * grow, y + v * grow, mx, my);
          else ctx.moveTo(mx, my);
        });
        const [u, v] = pts[0] ?? [0, 0];
        const [nu, nv] = pts[1] ?? [0, 0];
        ctx.quadraticCurveTo(x + u * grow, y + v * grow, x + ((u + nu) / 2) * grow, y + ((v + nv) / 2) * grow);
        ctx.closePath();
      };
    };
    // Where they lie: in drifts along a few rough beds, thin between them.
    const drifts = Array.from({ length: 9 }, () => ({ x: random() * w, y: random() * h, long: 50 + random() * 80, deep: 16 + random() * 26 }));
    const place = (): readonly [number, number] => {
      const d = drifts[Math.floor(random() * drifts.length)];
      if (!d || random() < 0.25) return [random() * w, random() * h];
      const spread = (): number => random() + random() + random() - 1.5;
      return [(d.x + spread() * d.long + w) % w, (d.y + spread() * d.deep + h) % h];
    };
    // Hollows a pebble has dropped out of: dark in the top where it is undercut, the lower lip catching the light.
    for (let i = 0; i < 130; i++) {
      const [x, y] = place();
      const r = 2 + random() * random() * 9;
      const path = outline(r, r * (0.55 + random() * 0.4), random() * Math.PI);
      const deep = 0.2 + random() * 0.25;
      acrossEdges(w, h, x, y, r * 2, (px, py) => {
        softPatch(ctx, px, py + r * 0.5, r * 1.5, '178,168,146', 0.3);
        path(px, py, 1);
        ctx.fillStyle = rgba(66, 58, 48, deep);
        ctx.fill();
        softPatch(ctx, px, py - r * 0.25, r, '44,38,32', deep);
      });
    }
    // The pebbles, the smallest first.
    const TONES = [[146, 138, 122], [128, 120, 106], [156, 143, 119], [138, 120, 97], [118, 114, 107], [166, 157, 138]] as const;
    const n = 420;
    for (let i = 0; i < n; i++) {
      const [x, y] = place();
      const rx = 2 + (i / n) ** 3 * 9 + random() * 2.5;
      const ry = rx * (0.6 + random() * 0.35);
      const path = outline(rx, ry, random() * Math.PI);
      const [r, g, b] = TONES[Math.floor(random() * TONES.length)] ?? TONES[0];
      const shade = 0.9 + random() * 0.18;
      const broken = rx > 5 && random() < 0.14;
      const heart = outline(rx * 0.86, ry * 0.8, random() * Math.PI);
      const lap = [random() * Math.PI * 2, 0.5 + random() * 0.5] as const;
      const faint = 0.4 + random() * 0.45;
      acrossEdges(w, h, x, y, rx * 2.2, (px, py) => {
        softPatch(ctx, px + rx * 0.3, py + ry * 0.55, rx * 1.35, '52,45,37', 0.42); // on its low side alone: all round, it was an eye
        path(px, py, 1);
        ctx.fillStyle = rgba(r * shade, g * shade, b * shade, faint);
        ctx.fill();
        softPatch(ctx, px - rx * 0.2, py - ry * 0.3, rx * 0.8, '190,181,160', 0.22);
        if (broken) { // through its rind to the flint
          heart(px, py, 1);
          ctx.fillStyle = rgba(92, 87, 82, 0.5);
          ctx.fill();
          softPatch(ctx, px + rx * 0.15, py + ry * 0.1, rx * 0.5, '66,62,60', 0.35);
        }
        // The sand lapping over one side of it, so it is in the stone and not on it.
        softPatch(ctx, px + Math.cos(lap[0]) * rx * 0.95, py + Math.sin(lap[0]) * ry * 0.95, rx * lap[1], '136,127,111', 0.75);
      });
    }
    // Flints broken off flush with the face: small, angular and dark, each with a pale edge of rind.
    for (let i = 0; i < 26; i++) {
      const [x, y] = place();
      const r = 2.5 + random() * 5;
      const pts = Array.from({ length: 5 }, (_, k) => [((k + random() * 0.7) / 5) * Math.PI * 2, r * (0.6 + random() * 0.6)] as const);
      const tone = 62 + random() * 26;
      acrossEdges(w, h, x, y, r * 2, (px, py) => {
        ctx.beginPath();
        pts.forEach(([a, d], k) => (k ? ctx.lineTo(px + Math.cos(a) * d, py + Math.sin(a) * d) : ctx.moveTo(px + Math.cos(a) * d, py + Math.sin(a) * d)));
        ctx.closePath();
        ctx.fillStyle = rgba(tone, tone - 2, tone - 3, 0.7);
        ctx.fill();
        ctx.strokeStyle = rgba(170, 161, 142, 0.35);
        ctx.lineWidth = 0.9;
        ctx.stroke();
        softPatch(ctx, px - r * 0.3, py - r * 0.3, r * 0.6, '128,124,120', 0.3);
      });
    }
    // Sand over the lot, and a few cracks, wandering.
    for (let i = 0; i < 6000; i++) {
      const l = random() < 0.65 ? 70 + random() * 36 : 154 + random() * 30;
      ctx.fillStyle = rgba(l + 4, l, l - 9, 0.12 + random() * 0.18);
      ctx.fillRect(random() * w, random() * h, 1 + random(), 1 + random());
    }
    for (let i = 0; i < 5; i++) {
      let [x, y, d] = [random() * w, random() * h, random() * Math.PI * 2];
      for (let s = 0; s < 26; s++) {
        d += (random() - 0.5) * 1.1;
        const [x1, y1] = [x + Math.cos(d) * 6, y + Math.sin(d) * 6];
        ctx.strokeStyle = rgba(48, 42, 35, 0.18 + random() * 0.24);
        ctx.lineWidth = 0.6 + random() * 1.3;
        acrossEdges(w, h, x, y, 10, (px, py) => { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + x1 - x, py + y1 - y); ctx.stroke(); });
        [x, y] = [(x1 + w) % w, (y1 + h) % h];
      }
    }
    // Lichen: thin grey-green crusts of small ragged dots, and the odd small orange one.
    for (let i = 0; i < 30; i++) {
      const [x, y] = [random() * w, random() * h];
      const orange = random() < 0.12;
      const r = orange ? 4 + random() * 5 : 7 + random() * 18;
      const dots = Array.from({ length: Math.round(r * 3) }, () => {
        const [a, d] = [random() * Math.PI * 2, Math.sqrt(random()) * r];
        return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, s: 0.7 + random() * 1.7, alpha: 0.14 + random() * 0.24 };
      });
      acrossEdges(w, h, x, y, r + 3, (px, py) => {
        for (const d of dots) {
          ctx.fillStyle = orange ? rgba(182, 132, 66, d.alpha) : rgba(172, 176, 148, d.alpha);
          ctx.beginPath();
          ctx.arc(px + d.dx, py + d.dy, d.s, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  });
}

/**
 * A river cobble's surface (#1686): one stone and not a mass of them, sandstone or flint worn smooth, after the cobbles at Nash Point in
 * Glamorgan (Wikimedia Commons, "Cobbles Nash Point"). A fine even grain, tones that drift softly across it, its bedding left as a band or two
 * you can hardly see, a thin pale vein here and there and a few small pits where it has been knocked. No pebbles set in it, and no lichen, which
 * the water keeps off. Each stone's own tone is its tint.
 */
export function wornStoneTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = rgb(129, 125, 116);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const [x, y, r] = [random() * w, random() * h, 16 + random() * 52];
      const colour = ['106,103,97', '149,143,130', '136,124,104', '119,118,115'][Math.floor(random() * 4)] ?? '129,125,116';
      acrossEdges(w, h, x, y, r, (px, py) => softPatch(ctx, px, py, r, colour, 0.34));
    }
    for (let i = 0; i < 170; i++) { // blotches a few millimetres across
      const [x, y, r] = [random() * w, random() * h, 3 + random() * random() * 20];
      const colour = random() < 0.55 ? '92,88,81' : '156,150,136';
      acrossEdges(w, h, x, y, r, (px, py) => softPatch(ctx, px, py, r, colour, 0.2));
    }
    // The bedding: three uneven bands, each fading in and out along a part of the tile. Right across it they read as a scallop's ribs.
    const lie = (random() - 0.5) * 0.3;
    for (let i = 0; i < 3; i++) {
      const [x0, y0, long, wide] = [random() * w, random() * h, 60 + random() * 90, 5 + random() * 9];
      const colour = random() < 0.5 ? '160,154,140' : '88,83,75';
      for (let u = 0; u <= long; u += 4) {
        const [x, y] = [(x0 + u) % w, (y0 + u * lie + Math.sin(u / 30) * 2 + h) % h];
        const r = wide * (0.8 + random() * 0.5);
        acrossEdges(w, h, x, y, r, (px, py) => softPatch(ctx, px, py, r, colour, 0.07 * Math.sin((u / long) * Math.PI)));
      }
    }
    // The grain.
    for (let i = 0; i < 15000; i++) {
      const l = random() < 0.6 ? 74 + random() * 34 : 148 + random() * 40;
      const d = random() < 0.12 ? 2 : 1;
      ctx.fillStyle = rgba(l + 3, l, l - 6, 0.14 + random() * 0.22);
      ctx.fillRect(random() * w, random() * h, d, d);
    }
    // A vein or two of quartz, thin, broken and nearly straight.
    for (let i = 0; i < 2; i++) {
      let [x, y] = [random() * w, random() * h];
      let d = random() * Math.PI * 2;
      for (let s = 0; s < 18; s++) {
        d += (random() - 0.5) * 0.2;
        const [dx, dy] = [Math.cos(d) * 5, Math.sin(d) * 5];
        ctx.strokeStyle = rgba(206, 201, 188, random() < 0.25 ? 0 : 0.1 + random() * 0.2);
        ctx.lineWidth = 0.5 + random() * 0.9;
        acrossEdges(w, h, x, y, 8, (px, py) => { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx, py + dy); ctx.stroke(); });
        [x, y] = [(x + dx + w) % w, (y + dy + h) % h];
      }
    }
    // Pits and knocks.
    for (let i = 0; i < 60; i++) {
      const [x, y, r] = [random() * w, random() * h, 0.7 + random() * random() * 3.2];
      const deep = 0.2 + random() * 0.25;
      acrossEdges(w, h, x, y, r * 2 + 1, (px, py) => {
        softPatch(ctx, px, py + r * 0.6, r * 1.6, '168,161,147', 0.3);
        softPatch(ctx, px, py, r * 1.3, '58,53,46', deep);
      });
    }
  });
}

/**
 * Loose gravel, one tile a metre: brown fines packed with stones of 1 to 5 cm, grey, buff and a few near black, each with its own shadow under it and a
 * lit side. A stone over an edge is drawn again at the other, so it tiles without a seam.
 */
function gravel(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#6f675a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) {
      const [x, y] = [random() * w, random() * h];
      ctx.fillStyle = random() < 0.5 ? rgba(52, 47, 40, 0.35) : rgba(150, 141, 122, 0.35);
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    const TONES = [[142, 137, 126], [120, 117, 111], [158, 146, 122], [132, 116, 94], [96, 94, 92]];
    for (let i = 0; i < 620; i++) {
      const big = i / 620; // the smallest first, so the larger lie on them
      const rx = 1.6 + big * big * 4.2 * (0.6 + random() * 0.6);
      const ry = rx * (0.6 + random() * 0.35);
      const [cx, cy, turn, shade] = [random() * w, random() * h, random() * Math.PI, 0.85 + random() * 0.3];
      const [r, g, b] = TONES[Math.floor(random() * TONES.length)];
      for (const x of [cx, cx - Math.sign(cx - w / 2) * w]) {
        for (const y of [cy, cy - Math.sign(cy - h / 2) * h]) {
          if (x < -8 || x > w + 8 || y < -8 || y > h + 8) continue;
          for (const [dx, dy, k, colour] of [[0.7, 1, 1.08, rgba(34, 30, 26, 0.6)], [0, 0, 1, rgb(r * shade, g * shade, b * shade)], [-rx * 0.2, -ry * 0.25, 0.55, rgba(214, 206, 188, 0.28)]] as const) {
            ctx.fillStyle = colour;
            ctx.beginPath();
            ctx.ellipse(x + dx, y + dy, rx * k, ry * k, turn, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  });
}

/** m to one tile of the river's pebbles. */
export const PEBBLE_TILE = 1.6;

/**
 * A river bar's pebbles and cobbles as seen from above (#1678), `PEBBLE_TILE` m a tile: rounded, from a fingernail to a fist and the odd one bigger, grey, buff,
 * rust-stained and nearly white, packed on coarse sand with the dark between them and the light from one side. Drawn to tile both ways.
 */
function pebble(random: () => number): Texture {
  return canvasTexture(512, 512, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#6a6252';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = random() < 0.5 ? rgba(44, 39, 31, 0.45) : rgba(158, 146, 120, 0.4);
      ctx.fillRect(random() * w, random() * h, 1 + random() * 1.5, 1 + random() * 1.5);
    }
    const TONES = [[132, 130, 124], [116, 114, 110], [156, 142, 116], [146, 130, 102], [142, 100, 70], [92, 90, 88], [178, 172, 158]];
    const n = 1500;
    for (let i = 0; i < n; i++) {
      const t = i / n; // the smallest first, the few big ones lying on them
      const rx = 3 + t ** 2.5 * 9 + (t > 0.985 ? 8 : 0) * (0.5 + random() * 0.5);
      const ry = rx * (0.6 + random() * 0.32);
      const [cx, cy, turn, shade] = [random() * w, random() * h, random() * Math.PI, 0.82 + random() * 0.34];
      const [r = 0, g = 0, b = 0] = TONES[Math.floor(random() * TONES.length)] ?? [];
      const vein = random();
      for (const x of [cx, cx - Math.sign(cx - w / 2) * w]) {
        for (const y of [cy, cy - Math.sign(cy - h / 2) * h]) {
          if (x < -24 || x > w + 24 || y < -24 || y > h + 24) continue;
          const oval = (dx: number, dy: number, k: number, colour: string): void => {
            ctx.fillStyle = colour;
            ctx.beginPath();
            ctx.ellipse(x + dx, y + dy, rx * k, ry * k, turn, 0, Math.PI * 2);
            ctx.fill();
          };
          oval(1, 1.6, 1.08, rgba(26, 22, 17, 0.72));
          oval(0, 0, 1, rgb(r * shade * 0.8, g * shade * 0.8, b * shade * 0.8));
          oval(-rx * 0.08, -ry * 0.1, 0.84, rgb(r * shade, g * shade, b * shade));
          oval(-rx * 0.2, -ry * 0.28, 0.5, rgba(255, 248, 232, 0.16));
          if (rx > 7 && vein < 0.35) { // a quartz vein across one of the bigger ones
            ctx.strokeStyle = rgba(214, 208, 194, 0.55);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x - rx * 0.6 * Math.cos(turn + 1), y - ry * 0.6 * Math.sin(turn + 1));
            ctx.lineTo(x + rx * 0.6 * Math.cos(turn + 1), y + ry * 0.6 * Math.sin(turn + 1));
            ctx.stroke();
          }
        }
      }
    }
  });
}

/**
 * A weathered field stone (#899), one tile about a metre across, for the hill's stones (the flask rock, its cairn, the hut's drawbar stone): grey
 * sandstone in beds a few centimetres thick, each its own shade with a fine dark line where it parts from the next and a fine grain along it,
 * pitting, and lichen in pale grey-white crusts with a dark rim, yellow-green rosettes and the odd small orange one. Drawn to tile both ways; the
 * moss on its north side is the rocks' material's (`rockMaterial` in kits/nature.ts), as it is the way the stone faces. Not the `gritstone` kind,
 * which is a coarse block with no beds and its own moss painted on, where these take their moss from the way they face.
 */
function field(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = rgb(134, 130, 120);
    ctx.fillRect(0, 0, w, h);
    // Anything near an edge is drawn again across it, so the tile meets itself.
    const wrapped = (x: number, y: number, r: number, draw: (x: number, y: number) => void): void => {
      for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) if (x + dx > -r && x + dx < w + r && y + dy > -r && y + dy < h + r) draw(x + dx, y + dy);
    };
    // The beds: bands across the tile, wavy (a whole number of waves across, so they meet at its edges), each a shade of its own.
    let y = 0;
    const lines: Array<{ y: number, amp: number, waves: number, phase: number }> = [];
    while (y < h - 10) {
      const thick = 14 + random() * 34;
      const l = 118 + random() * 22;
      const warm = random() * 10;
      const amp = 1 + random() * 3;
      const waves = 1 + Math.floor(random() * 3);
      const phase = random() * Math.PI * 2;
      const edge = (x: number, at: number): number => at + Math.sin((x / w) * Math.PI * 2 * waves + phase) * amp;
      // Faint: a stone's beds show only close to, so a rounded stone doesn't read as a map's contours (the critic, #899).
      ctx.fillStyle = rgba(l + warm, l + warm * 0.5, l - 8, 0.35);
      ctx.beginPath();
      ctx.moveTo(0, edge(0, y));
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, edge(x, y));
      for (let x = w; x >= 0; x -= 8) ctx.lineTo(x, edge(x, Math.min(h, y + thick)));
      ctx.closePath();
      ctx.fill();
      lines.push({ y, amp, waves, phase });
      y += thick;
    }
    // The grain: fine flecks drawn out along the beds.
    for (let i = 0; i < 1500; i++) {
      const l = 80 + random() * 110;
      ctx.fillStyle = rgba(l + 6, l, l - 10, 0.14 + random() * 0.2);
      ctx.fillRect(random() * w, random() * h, 2 + random() * 5, 1);
    }
    // The bedding lines, where one bed parts from the next: fine, dark, broken in places.
    for (const b of lines) {
      if (b.y === 0) continue;
      ctx.strokeStyle = rgba(58, 54, 46, 0.16 + random() * 0.14);
      ctx.lineWidth = 0.8 + random() * 1.1;
      ctx.beginPath();
      let down = true;
      for (let x = 0; x <= w; x += 4) {
        const yy = b.y + Math.sin((x / w) * Math.PI * 2 * b.waves + b.phase) * b.amp;
        if (down) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
        down = random() < 0.25; // broken often, so it is a parting here and there and not a drawn line
      }
      ctx.stroke();
    }
    // Speckle: the grit the stone is made of, light and dark grains all over.
    for (let i = 0; i < 1400; i++) {
      const l = random() < 0.5 ? 70 + random() * 30 : 170 + random() * 40;
      ctx.fillStyle = rgba(l, l - 2, l - 8, 0.2 + random() * 0.25);
      ctx.fillRect(random() * w, random() * h, 1 + random(), 1 + random());
    }
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = rgba(46, 42, 36, 0.12 + random() * 0.2);
      const x = random() * w;
      const yy = random() * h;
      const r = 0.5 + random() * 1.1;
      wrapped(x, yy, r, (px, py) => { ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); });
    }
    // Lichen: crusts of small overlapping dots, ragged at the edge and see-through to the stone, pale grey-white (some with a darker edge where
    // the crust meets the next), yellow-green, and the odd small orange.
    for (let i = 0; i < 34; i++) {
      const x = random() * w;
      const yy = random() * h;
      const pick = random();
      const r = pick < 0.9 ? 4 + random() * 9 : 2 + random() * 3;
      const col: [number, number, number] = pick < 0.55 ? [184, 186, 172] : pick < 0.9 ? [160, 164, 96] : [192, 128, 60];
      const rim = random() < 0.6;
      const dots = Array.from({ length: 16 }, () => {
        const a = random() * Math.PI * 2;
        const d = Math.sqrt(random()) * r;
        return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, s: 0.7 + random() * 1.6, alpha: 0.25 + random() * 0.3 };
      });
      wrapped(x, yy, r + 4, (px, py) => {
        if (rim) {
          // A darker edge: the same dots again, darker and a little out from the crust, so it is ragged rather than a drawn ring.
          ctx.fillStyle = rgba(70, 66, 54, 0.18);
          for (const d of dots) {
            ctx.beginPath();
            ctx.arc(px + d.dx * 1.15, py + d.dy * 1.15, d.s, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        for (const d of dots) {
          ctx.fillStyle = rgba(col[0], col[1], col[2], d.alpha);
          ctx.beginPath();
          ctx.arc(px + d.dx, py + d.dy, d.s, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
  });
}

/** The hardcore's tile in metres: across the stone track and its ragged edges (the track is 3.5 m), and along it before it repeats. */
export const HARDCORE_TILE = { across: 4.2, along: 8.4 };

/**
 * Hardcore (#1447): a stone track of crushed grey and buff limestone compacted hard, as a strip across the track that repeats along it (u across,
 * v along). Two smoother, darker wheel lines 0.8 m either side of the middle, a crown of looser stone between them with grass in broken runs, and
 * the edges ragged where the verge's grass creeps over the stone. 512 by 1024, about 8 mm a texel.
 */
function hardcore(random: () => number): Texture {
  const w = 512;
  const h = Math.round(w * (HARDCORE_TILE.along / HARDCORE_TILE.across));
  const P = w / HARDCORE_TILE.across; // texels a metre
  const mid = w / 2;
  const acrossOf = (x: number): number => (x - mid) / P;
  const wheelness = (x: number): number => Math.max(0, 1 - Math.abs(Math.abs(acrossOf(x)) - 0.8) / 0.31); // 1 in the middle of a wheel line
  // The verge's edge, the same at the top and the bottom of the tile so it repeats without a seam: whole waves down the tile.
  const waves = [0, 1, 2].map(() => ({ k: 2 + Math.floor(random() * 9), a: 0.04 + random() * 0.1, f: random() * Math.PI * 2 }));
  const edgeAt = (y: number, side: number): number => 1.72 + waves.reduce((t, v) => t + v.a * Math.sin((v.k * Math.PI * 2 * y) / h + v.f + side), 0);
  return canvasTexture(w, h, (ctx: CanvasRenderingContext2D) => {
    /** Draws `fn` at y, and again a tile up or down where it runs over an end, so the tile repeats along. */
    const wrapped = (y: number, r: number, fn: (y: number) => void): void => {
      fn(y);
      if (y - r < 0) fn(y + h);
      if (y + r > h) fn(y - h);
    };
    const chip = (x: number, y: number, r: number, col: string, shade: string): void => wrapped(y, r + 2, (yy) => {
      const n = 4 + Math.floor(random() * 3);
      const turn = random() * Math.PI * 2;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * Math.PI * 2;
        const rr = r * (0.6 + random() * 0.55);
        pts.push([x + Math.cos(a) * rr, yy + Math.sin(a) * rr * 0.85]);
      }
      const poly = (dx: number, dy: number, style: string): void => {
        ctx.fillStyle = style;
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy)));
        ctx.closePath();
        ctx.fill();
      };
      poly(1, 1.2, shade); // its shadow, down and to the right
      poly(0, 0, col);
    });
    // The bed: fine crushed stone, grey with a buff cast.
    ctx.fillStyle = rgb(146, 140, 124);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      const x = random() * w;
      const y = random() * h;
      const v = 104 + random() * 84;
      const warm = random() * 22;
      ctx.fillStyle = rgb(v + warm, v + warm * 0.75, v - 4);
      ctx.fillRect(x, y, 1 + random() * 1.6, 1 + random() * 1.4);
    }
    // The chippings: angular stones 2 to 7 cm across, fewer and smaller in the wheel lines, bigger and looser on the crown.
    for (let i = 0; i < 5200; i++) {
      const x = random() * w;
      const y = random() * h;
      const wheel = wheelness(x);
      const crown = Math.abs(acrossOf(x)) < 0.42 ? 1 : 0;
      const roll = random();
      if (roll < wheel * 0.55) continue;
      const r = (1.2 + random() * (2.6 + crown * 2.4)) * (1 - wheel * 0.45);
      const v = 108 + random() * 70;
      const buff = random() < 0.5 ? 18 + random() * 18 : random() * 8;
      chip(x, y, r, rgb(v + buff, v + buff * 0.8, v - 6 + buff * 0.2), rgba(52, 48, 40, 0.45));
    }
    // The wheel lines: packed smooth and darker, a fine even grain with the odd fleck, soft at their sides.
    for (const side of [-1, 1]) {
      const cx = mid + side * 0.8 * P;
      const band = ctx.createLinearGradient(cx - 0.36 * P, 0, cx + 0.36 * P, 0);
      band.addColorStop(0, rgba(80, 74, 62, 0));
      band.addColorStop(0.25, rgba(86, 80, 68, 0.42));
      band.addColorStop(0.5, rgba(92, 86, 74, 0.5));
      band.addColorStop(0.75, rgba(86, 80, 68, 0.42));
      band.addColorStop(1, rgba(80, 74, 62, 0));
      ctx.fillStyle = band;
      ctx.fillRect(cx - 0.36 * P, 0, 0.72 * P, h);
      for (let i = 0; i < 3800; i++) {
        const x = cx + (random() + random() - 1) * 0.3 * P;
        const v = 84 + random() * 80;
        ctx.fillStyle = rgba(v, v - 3, v - 10, 0.6);
        ctx.fillRect(x, random() * h, 1 + random(), 1 + random());
      }
    }
    // Grass up the crown in broken runs, thickest in the middle, blades and tufts over the stone.
    const blades = (x: number, y: number, n: number, spread: number, light: number): void => {
      for (let i = 0; i < n; i++) {
        const bx = x + (random() - 0.5) * spread;
        const by = y + (random() - 0.5) * spread * 1.6;
        const len = 4 + random() * 9;
        const a = -Math.PI / 2 + (random() - 0.5) * 2.2;
        const g = 92 + random() * 50 + light;
        const col = rgba(g * 0.6, g, g * 0.38, 0.9);
        wrapped(by, len + 1, (yy) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = 1 + random() * 0.8;
          ctx.beginPath();
          ctx.moveTo(bx, yy);
          ctx.lineTo(bx + Math.cos(a) * len, yy + Math.sin(a) * len);
          ctx.stroke();
        });
      }
    };
    for (let y = random() * 60; y < h; y += 40 + random() * 160) {
      const len = 60 + random() * 260;
      const width = 0.12 + random() * 0.24;
      for (let t = 0; t < len; t += 5) blades(mid + (random() - 0.5) * 0.1 * P, y + t, 7, width * P, 0);
    }
    // The ragged edges: the verge's grass grown over the stone, and the bigger stones the wheels have thrown out to lie along it.
    for (const side of [-1, 1]) {
      for (let y = 0; y < h; y += 2) {
        const edge = edgeAt(y, side) * P;
        const from = side < 0 ? 0 : mid + edge;
        const to = side < 0 ? mid - edge : w;
        ctx.fillStyle = rgba(64, 92, 40, 0.62);
        ctx.fillRect(from, y, to - from, 2);
        if (random() < 0.7) blades(mid + side * (edge + (random() - 0.35) * 0.18 * P), y, 3, 0.12 * P, 10);
      }
      for (let i = 0; i < 160; i++) {
        const y = random() * h;
        const x = mid + side * (edgeAt(y, side) - 0.1 - random() * 0.32) * P;
        const v = 130 + random() * 70;
        chip(x, y, 3 + random() * 6, rgb(v + 10, v + 6, v - 6), rgba(40, 38, 30, 0.5));
      }
    }
  });
}

/**
 * The water standing in a stone track's pothole (#1447): the farm's puddle water (props.ts `buildPuddles`), brown and glossy so it takes the sky,
 * one for each pothole so the ice on one can crack while the next is sound (puddleIceView.ts).
 */
export function potholeWaterMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: 0x4a4236, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.88 });
}

/**
 * The hardcore laid over the stone track's own ground (#1447): the ground keeps its paint, its light, its puddles, mud, frost and snow, and this
 * brings it up or down by how much lighter or darker each texel of the hardcore is than the texture's mean (its smallest mipmap), so the track
 * is as sharp from the seat as the texture. It is the old two-times-modulate detail layer: it draws `2 x texel x ground`, a mid-grey texel
 * leaving the ground as it was, so it gives no light of its own and needs none. It fades to nothing by `far` metres, where the ground's
 * paint is sharp enough, and at the strip's sides into the verge.
 */
export function hardcoreMaterial(map: Texture, { near = 35, far = 80 }: { near?: number, far?: number } = {}): ShaderMaterial {
  return detailLayerMaterial(map, { name: 'hardcore', near, far });
}

/**
 * The grit a passing place gathers along its outer edge as pixels, `size` square RGBA: loose chippings and crumbs of earth, `x` across the strip and `y` along it,
 * thickest a little in from the tarmac's edge and thinning out to either side, and the verge's turf creeping in over that edge in bites. Each is there or not
 * there, so snow lies on it as on the road. Seeded, pure.
 */
export function gritPixels({ size = 128, seed = 1744 }: { size?: number, seed?: number } = {}): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);
  let s = seed;
  const rand = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const put = (x: number, y: number, [r, g, b]: number[], lit: number): void => data.set([r + lit, g + lit, b + lit * 0.9, 255], ((y % size) * size + x) * 4);
  const waves = [1, 2, 5].map((n) => ({ n, at: rand() * Math.PI * 2 }));
  /** How much has drifted together at `y`, 0 to 1, the same at the strip's two ends so it repeats without a line. */
  const drift = (y: number): number => 0.5 + waves.reduce((sum, w) => sum + Math.sin((y / size) * Math.PI * 2 * w.n + w.at), 0) / 6;
  for (let n = 0; n < size * size * 0.3; n++) {
    const across = rand();
    const y = Math.floor(rand() * size);
    const thin = Math.abs(across - 0.62) / (across < 0.62 ? 0.62 : 0.38); // 0 where it is thickest, 1 at the strip's two sides
    if (rand() < thin ** 0.5 || rand() > 0.15 + drift(y)) continue;
    const pick = rand();
    const stuff = pick < 0.55 ? [64, 55, 42] : pick < 0.88 ? [80, 79, 75] : [122, 119, 110]; // crumbs of earth, chippings of the road's own stone, a pale one here and there
    const big = pick < 0.5 ? 1 : 1 + Math.floor(rand() * 3);
    const tone = rand() * 30;
    for (let a = 0; a < big; a++) for (let b = 0; b < big; b++) put(Math.floor(across * (size - 4)) + 1 + a, y + b, stuff, tone - (a + b) * 7);
  }
  // The verge's turf creeping in over the tarmac's edge, in bites, as it does along the rest of the road.
  let bite = 0;
  for (let y = 0; y < size; y++) {
    if (rand() < 0.35) bite = rand() * rand() * 0.3 * (1.2 - drift(y));
    for (let x = Math.floor((0.76 - bite) * size); x < 0.76 * size; x++) if (rand() < 0.9) put(x, y, [0x56, 0x62, 0x38], rand() * 16);
  }
  return data;
}

/** The grit a road's edge gathers (#1744), one shared material: see-through round each chipping, laid over the tarmac. Never change or dispose of it. */
export function roadGritMaterial(): MeshStandardMaterial {
  if (!roadGrit) {
    const size = 128;
    const map = canvasTexture(size, size, (ctx) => paintPixels(ctx, size, size, (data) => data.set(gritPixels({ size }))));
    map.wrapT = RepeatWrapping;
    roadGrit = new MeshStandardMaterial({ map, roughness: 1, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    roadGrit.name = 'road grit';
  }
  return roadGrit;
}
let roadGrit: MeshStandardMaterial | null = null;

const KINDS: Record<string, ((random: () => number, options?: StoneOptions) => Texture) | undefined> = { rubble, dressed, tooled, old, new: newer, slate, gritstone, pit, gravel, field, hardcore, pebble };
export const STONE_KINDS = Object.keys(KINDS);

/** A stone texture of `kind` (one of `STONE_KINDS`, rubble to begin with), drawn from `random`; `options` go to the kind (rubble's `damp`). */
export function stoneTexture(random: () => number, kind = 'rubble', options?: StoneOptions): Texture {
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
      name: 'stoneTexture', about: 'A stone texture of a kind, drawn from a random stream', takes: 'random, kind, { damp, long }',
      kinds: STONE_KINDS, sample: (kind = 'rubble') => texturePanel(stoneTexture(sampleRandom(), kind), 2, 2),
    },
    { name: 'wornStoneTexture', about: 'A river cobble\'s surface: one stone worn smooth, its grain and bands faint, a thin vein or two and a few pits', takes: 'random', sample: () => texturePanel(wornStoneTexture(sampleRandom()), 2, 2) },
    { name: 'roadGritMaterial', about: 'Loose chippings and crumbs of earth gathered along a road\'s edge with the verge\'s turf creeping in over it, see-through between them, one shared material', takes: 'nothing', sample: () => materialBall(roadGritMaterial()) },
  ],
  helpers: { gritPixels: 'The pixels of `roadGritMaterial`, apart so a test can read them without a canvas', potholeWaterMaterial: 'The water in a stone track\'s pothole (#1447): the farm\'s puddle water, one a pothole for its ice; water, not stone, so it has no sample', hardcoreMaterial: 'The stone tracks\' hardcore laid over the ground\'s own paint as a detail layer (#1447): a look over the ground, not a thing, so the hardcore kind is its sample' },
};
