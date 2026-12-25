// Painted canvases for a dairy yard (dairyKit.ts, #569): brushed stainless, the slurry store's crust, a roller shutter and a
// lettered label (its galvanised steel, scraped concrete and the slurry store's panels are kinds in kits/metal.ts and kits/concrete.ts). Nothing is loaded: each is
// drawn once at build time from the props' seeded random, one tile being the size its comment gives so worldBox can lay it over any shape. Lettering
// is made up and sits on flat faces.

import { canvasTexture } from './outbuildingProps.ts';

type Texture = ReturnType<typeof canvasTexture>;

/** Brushed stainless: fine horizontal grain, a soft sheen down the middle of each tile and a few milk smears. One tile is half a metre. */
export function stainlessTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#a9aeb2');
    g.addColorStop(0.35, '#e3e7ea');
    g.addColorStop(0.5, '#f1f3f4');
    g.addColorStop(0.7, '#cfd4d8');
    g.addColorStop(1, '#a3a8ac');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '70,78,84'},${0.04 + random() * 0.07})`;
      ctx.fillRect(0, random() * h, w, 1);
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(245,244,236,0.2)';
      ctx.fillRect(random() * w * 0.8, random() * h, 20 + random() * 80, 2 + random() * 5);
    }
  });
}

/**
 * The crust on a slurry store (#1489): dried brown skin cracked into plates that fit one another, paler where it is driest and black where it is still wet,
 * with straw in it. One tile is 6 m, and everything carries on over its edges, so no seam or grid shows from the top of the ladder.
 */
export function slurryCrustTexture(random: () => number): Texture {
  return canvasTexture(1024, 1024, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const rnd = (a: number, b: number): number => a + random() * (b - a);
    /** Draws at (x, y) and again a tile over wherever `reach` crosses the edge. */
    const wrapped = (x: number, y: number, reach: number, draw: (x: number, y: number) => void): void => {
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        if (x + dx > -reach && x + dx < w + reach && y + dy > -reach && y + dy < h + reach) draw(x + dx, y + dy);
      }
    };
    const patch = (r: number, colour: string, alpha: number): void => wrapped(random() * w, random() * h, r, (x, y) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${colour},${alpha})`);
      g.addColorStop(0.6, `rgba(${colour},${alpha * 0.5})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    ctx.fillStyle = '#4f3f29';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 34; i++) patch(rnd(70, 210), random() < 0.55 ? '122,102,70' : '34,26,15', rnd(0.14, 0.34));
    // The plates: a honeycomb with every corner pushed about, each cell its own shade and each edge a crack of its own width, some of them closed.
    const cols = 20; // even, and a whole number to the tile, so the last row and column meet the first
    const rows = 22;
    const [cw, ch] = [w / cols, h / rows];
    const push = Array.from({ length: cols * rows * 2 }, () => [rnd(-0.34, 0.34) * cw, rnd(-0.3, 0.3) * ch] satisfies [number, number]);
    /** Corner `k` (0 the upper, 1 the lower) of the upright edge left of cell (i, j). */
    const corner = (i: number, j: number, k: number): [number, number] => {
      const p = push[((((j % rows) + rows) % rows) * cols + (((i % cols) + cols) % cols)) * 2 + k] ?? [0, 0];
      return [(i + (j % 2 ? 0.5 : 0)) * cw + p[0], (j + (k ? 0.72 : 0.28)) * ch + p[1]];
    };
    for (let j = 0; j < rows; j++) {
      const odd = j % 2;
      for (let i = 0; i < cols; i++) {
        const cell = [corner(i, j, 0), corner(i + odd, j - 1, 1), corner(i + 1, j, 0), corner(i + 1, j, 1), corner(i + odd, j + 1, 0), corner(i, j, 1)];
        // Rows above and below are half a cell over: their corners are read a row on, which past the tile's edge is the first row again.
        const shade = random() < 0.5 ? '138,116,80' : '30,22,12';
        const tone = rnd(0.02, 0.15);
        const edges = [0, 1, 2].map(() => (random() < 0.42 ? 0 : rnd(0.6, 3.6)));
        const bend = [0, 1, 2].map(() => [rnd(-6, 6), rnd(-6, 6)] satisfies [number, number]);
        const [x0, y0] = cell[0];
        wrapped(x0, y0, cw * 2, (x, y) => {
          const at = cell.map(([cx, cy]) => [cx + x - x0, cy + y - y0] satisfies [number, number]);
          ctx.fillStyle = `rgba(${shade},${tone})`;
          ctx.beginPath();
          at.forEach(([cx, cy], n) => (n ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy)));
          ctx.closePath();
          ctx.fill();
          ctx.lineCap = 'round';
          edges.forEach((wide, n) => { // three of its six edges: the others are its neighbours'
            if (!wide) return;
            const [ax, ay] = at[(n + 5) % 6];
            const [bx, by] = at[n];
            ctx.strokeStyle = 'rgba(20,14,7,0.7)';
            ctx.lineWidth = wide;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.quadraticCurveTo((ax + bx) / 2 + bend[n][0], (ay + by) / 2 + bend[n][1], bx, by);
            ctx.stroke();
          });
        });
      }
    }
    for (let i = 0; i < 16; i++) patch(rnd(40, 130), '104,84,54', rnd(0.2, 0.45)); // skinned over again since it cracked
    for (let i = 0; i < 12; i++) patch(rnd(30, 90), '18,13,8', rnd(0.25, 0.5)); // still wet
    for (let i = 0; i < 900; i++) { // straw and chaff, trodden in flat
      const turn = random() * Math.PI;
      const long = rnd(3, 13);
      ctx.strokeStyle = `rgba(${random() < 0.7 ? '176,148,88' : '112,90,54'},${rnd(0.2, 0.6)})`;
      ctx.lineWidth = rnd(0.7, 1.5);
      wrapped(random() * w, random() * h, 14, (x, y) => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
        ctx.stroke();
      });
    }
  });
}

/** A roller shutter's slats, one tile 1 m across and 1 m down: horizontal ribs in galvanised grey, dirt in the grooves and a scuffed bottom. */
export function rollerShutterTexture(random: () => number): Texture {
  return canvasTexture(128, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#a4a9ab';
    ctx.fillRect(0, 0, w, h);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const y = (i * h) / n;
      const g = ctx.createLinearGradient(0, y, 0, y + h / n);
      g.addColorStop(0, 'rgba(255,255,255,0.3)');
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, h / n);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(60,55,45,${0.05 + random() * 0.08})`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 12, 1 + random() * 20);
    }
  });
}

/** A parlour window's dirty glass, one tile the pane (#1482): dark with the dim inside, filmed grey with dust, thickest in the corners and along the bottom, cobweb in a corner and rain-runs down it. */
export function dirtyGlassTexture(random: () => number): Texture {
  return canvasTexture(128, 64, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2b3336');
    g.addColorStop(1, '#3b403d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const edge = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.62);
    edge.addColorStop(0, 'rgba(150,146,132,0)');
    edge.addColorStop(1, 'rgba(150,146,132,0.55)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(120,112,96,0.45)';
    ctx.fillRect(0, h - 9, w, 9); // the dust settled along the bottom
    for (let i = 0; i < 14; i++) { // rain-runs, cleaner streaks through the film
      ctx.fillStyle = `rgba(30,36,38,${0.25 + random() * 0.3})`;
      ctx.fillRect(random() * w, random() * h * 0.4, 1 + random() * 2, h * (0.3 + random() * 0.6));
    }
    ctx.strokeStyle = 'rgba(210,210,200,0.35)'; // a cobweb in the top corner
    ctx.lineWidth = 0.7;
    for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4 + k * 5, 22 - k * 3.5); ctx.stroke(); }
  });
}

/** The stain run down a wall from under a fan's housing (#1482): see-through but for a brown-grey wash, widest at the top and fading out down the wall. Tile is the stain. */
export function fanDripTexture(random: () => number): Texture {
  return canvasTexture(64, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 22; i++) {
      const x = w * 0.15 + random() * w * 0.7;
      const len = h * (0.25 + random() * 0.75);
      const grad = ctx.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, `rgba(58,50,36,${0.55 + random() * 0.35})`);
      grad.addColorStop(1, 'rgba(58,50,36,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 1 + random() * 4, len);
    }
  });
}

/** A board of `lines` of lettering on `ground` with a black border, the lines' sizes `sizes` px, for the collection point's and the teat dip's. Tile is the board. */
export function lettered(lines: string[], { ground = '#f2c40f', ink = '#161412', sizes = [], w = 256, h = 192 }: {
  ground?: string, ink?: string, sizes?: number[], w?: number, h?: number,
} = {}): Texture {
  return canvasTexture(w, h, (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 8;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    const gap = (h - 24) / lines.length;
    lines.forEach((t, i) => {
      ctx.font = `bold ${sizes[i] ?? 30}px sans-serif`;
      ctx.fillText(t, w / 2, 20 + gap * (i + 0.7), w - 30);
    });
  });
}
