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

/** The crust on a slurry store: dark brown, cracked into plates, with straw and a wet gleam in the cracks. One tile is 3 m. */
export function slurryCrustTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = '#4b3a24';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '90,70,40' : '30,22,12'},${0.2 + random() * 0.3})`;
      const [x, y, rx, ry] = [random() * w, random() * h, 3 + random() * 15, 2 + random() * 9];
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { // carried on over the tile's edges, so no seam shows where two meet
        ctx.beginPath();
        ctx.ellipse(x + rx + dx, y + ry + dy, rx, ry, i, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let i = 0; i < 160; i++) {
      ctx.strokeStyle = `rgba(170,140,75,${0.25 + random() * 0.35})`;
      const x = random() * w;
      const y = random() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 24, y + (random() - 0.5) * 24);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(15,10,5,0.7)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 70; i++) {
      // Short, forking cracks between plates, not lines right across.
      let x = random() * w;
      let y = random() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        x += (random() - 0.5) * 22;
        y += (random() - 0.5) * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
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
