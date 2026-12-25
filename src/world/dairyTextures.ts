// Painted canvases for a dairy yard (dairyKit.ts, #569): brushed stainless, the slurry store's crust, a roller shutter and a
// lettered label (its galvanised steel, scraped concrete and the slurry store's panels are kinds in kits/metal.ts and kits/concrete.ts). Nothing is loaded: each is
// drawn once at build time from the props' seeded random, one tile being the size its comment gives so worldBox can lay it over any shape. Lettering
// is made up and sits on flat faces.

import { canvasTexture, paintPixels } from './outbuildingProps.ts';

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
 * The crust on a slurry store (#1489): a dried brown skin, lumpy and gritty, split into plates by cracks that all run into one another, wide in places and
 * closed to a hair in others, with straw in it. Worked out a pixel at a time, as plates drawn as shapes read as crazy paving. One tile is 6 m and it
 * carries on over its edges; what is wet and what is dry is laid over the whole store by `crustDisc` (dairyKit.ts), so no patch comes round again.
 */
export function slurryCrustTexture(random: () => number): Texture {
  return canvasTexture(1024, 1024, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const rnd = (a: number, b: number): number => a + random() * (b - a);
    /** Smooth noise of `n` lumps to the tile each way, -1 to 1, that carries on over the tile's edges. */
    const lumps = (n: number): ((x: number, y: number) => number) => {
      const at = Float32Array.from({ length: n * n }, () => rnd(-1, 1));
      return (x, y) => {
        const u = (x / w) * n; // plain sums and no arrays: a million pixels ask seven of these each
        const v = (y / h) * n;
        const i = Math.floor(u);
        const j = Math.floor(v);
        const i2 = (i + 1) % n;
        const j2 = (j + 1) % n;
        const s = (u - i) * (u - i) * (3 - 2 * (u - i));
        const t = (v - j) * (v - j) * (3 - 2 * (v - j));
        const top = at[j * n + i] * (1 - s) + at[j * n + i2] * s;
        return top * (1 - t) + (at[j2 * n + i] * (1 - s) + at[j2 * n + i2] * s) * t;
      };
    };
    const [broad, bump, fine, bendX, bendY, wander, open] = [9, 60, 200, 26, 26, 90, 14].map(lumps);
    const n = 22; // plates to the tile each way: 27 cm or so
    const size = w / n;
    const mid = Array.from({ length: n * n }, () => [rnd(0.08, 0.92), rnd(0.08, 0.92), rnd(-1, 1)]);
    paintPixels(ctx, w, h, (data) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const k = wander(x, y) * 3.5;
          const px = (x + bendX(x, y) * 13 + k) / size;
          const py = (y + bendY(x, y) * 13 - k) / size;
          const ci = Math.floor(px);
          const cj = Math.floor(py);
          let near = 9;
          let next = 9;
          let tone = 0;
          for (let dj = -1; dj <= 1; dj++) {
            for (let di = -1; di <= 1; di++) {
              const cell = mid[((cj + dj + n) % n) * n + ((ci + di + n) % n)];
              const ex = ci + di + cell[0] - px;
              const ey = cj + dj + cell[1] - py;
              const d = Math.sqrt(ex * ex + ey * ey);
              if (d < near) {
                next = near;
                near = d;
                tone = cell[2];
              } else if (d < next) next = d;
            }
          }
          const edge = (next - near) * size * 0.5; // px in from the crack
          const wide = Math.max(0, 1 + open(x, y) * 3.4); // where it has pulled apart, and where it is still one skin
          const crack = Math.max(0, 1 - edge / (wide + 0.9)) * Math.min(1, wide + 0.12);
          const curl = Math.max(0, 1 - Math.abs(edge - wide - 3) / 4) * Math.min(1, wide / 2.5); // the plate's edge dried up paler
          const fade = Math.min(1, edge / 9) * Math.min(1, wide / 1.6); // a plate's own shade only where a crack parts it from the next
          const light = 1 + broad(x, y) * 0.12 + bump(x, y) * 0.15 + fine(x, y) * 0.12 + (random() - 0.5) * 0.2 + tone * 0.1 * fade + curl * 0.16;
          const lit = light * (1 - crack * (0.45 + 0.35 * Math.min(1, wide / 2)));
          const o = (y * w + x) * 4;
          data[o] = 72 * lit;
          data[o + 1] = 58 * lit;
          data[o + 2] = 38 * lit;
          data[o + 3] = 255;
        }
      }
    });
    for (let i = 0; i < 1100; i++) { // straw and chaff, trodden in flat
      const turn = random() * Math.PI;
      const long = rnd(3, 13);
      const [x, y] = [random() * w, random() * h];
      ctx.strokeStyle = `rgba(${random() < 0.7 ? '176,148,88' : '112,90,54'},${rnd(0.2, 0.6)})`;
      ctx.lineWidth = rnd(0.7, 1.5);
      ctx.beginPath();
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { // over the tile's edges too
        if (x + dx < -14 || x + dx > w + 14 || y + dy < -14 || y + dy > h + 14) continue;
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo(x + dx + Math.cos(turn) * long, y + dy + Math.sin(turn) * long);
      }
      ctx.stroke();
    }
  });
}

/** Slurry spilt on concrete and dried where it lay, see-through round it: a pool with a ragged edge, thin and thick in it, and drops thrown out. One tile, laid once. */
export function slurrySpillTexture(random: () => number): Texture {
  return canvasTexture(256, 256, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    // Splashes that run together: the biggest where the hose drips, smaller ones off it.
    const pools = Array.from({ length: 13 }, (_, i) => {
      const a = random() * Math.PI * 2;
      const out = i ? 0.07 + random() * 0.19 : 0;
      return { x: Math.cos(a) * out, y: Math.sin(a) * out * 0.8, r: i ? 0.02 + random() * 0.05 : 0.11 };
    });
    paintPixels(ctx, w, h, (data) => {
      for (let i = 0; i < w * h; i++) {
        const x = (i % w) / w - 0.5;
        const y = Math.floor(i / w) / h - 0.5;
        const bx = x + 0.012 * Math.sin(y * 70) + 0.006 * Math.sin(y * 151 + 1);
        const by = y + 0.012 * Math.sin(x * 63 + 2) + 0.006 * Math.sin(x * 139);
        const wet = pools.reduce((sum, p) => sum + (p.r * p.r) / ((bx - p.x) * (bx - p.x) + (by - p.y) * (by - p.y) + 1e-4), 0);
        const inside = Math.min(1, Math.max(0, (wet - 0.95) / 0.35)) * Math.min(1, Math.max(0, (0.48 - Math.max(Math.abs(x), Math.abs(y))) / 0.06)); // how far in from its edge
        const thick = 0.7 + 0.18 * Math.sin(x * 31 + Math.sin(y * 19) * 2) + 0.12 * Math.sin(y * 47 + Math.sin(x * 27) * 2) + (random() - 0.5) * 0.24;
        data.set([62, 50, 31, 255 * 0.72 * inside * (1.5 - inside * 0.5) * thick], i * 4); // darker at the rim, where it dried last
      }
    });
    for (let i = 0; i < 70; i++) {
      const a = random() * Math.PI * 2;
      const out = 0.26 + random() * 0.21;
      ctx.fillStyle = `rgba(62,50,31,${0.35 + random() * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(w * (0.5 + Math.cos(a) * out), h * (0.5 + Math.sin(a) * out), 0.8 + random() * 3.2, 0.7 + random() * 1.4, a, 0, Math.PI * 2);
      ctx.fill();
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
