// Painted canvases for the field landmarks (landmarkProps.ts): the worn earth under a tree or a gate. The gritstone is kits/stone.ts, the cast iron is
// quarryTextures.js `rustTexture` and the barks are neighbourTextures.js `barkTexture`. Each is drawn once at build time from the props' seeded
// random; one tile is a metre across, so `limb` and `worldBox` lay it over any shape.

import { canvasTexture } from './outbuildingProps.ts';

const rgb = (r: number, g: number, b: number, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

/**
 * The worn ground under a tree or a gate: a soft round patch of bare earth and dung going to nothing at its rim, over the grass. `bare` wears it
 * harder, a darker earth nearly opaque out to about two thirds of its radius, for ground worn bare by wheels (the bin stand's front, #1474); its
 * flecks are dealt the same either way.
 */
export function wornEarthTexture(random: () => number, { bare = false }: { bare?: boolean } = {}): ReturnType<typeof canvasTexture> {
  return canvasTexture(128, 128, (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
    if (bare) {
      g.addColorStop(0, 'rgba(110,88,58,0.88)');
      g.addColorStop(0.6, 'rgba(118,96,64,0.8)');
      g.addColorStop(0.85, 'rgba(120,100,68,0.35)');
    } else {
      g.addColorStop(0, 'rgba(122,98,66,0.8)');
      g.addColorStop(0.5, 'rgba(126,104,72,0.55)');
    }
    g.addColorStop(1, 'rgba(126,104,72,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) {
      const a = random() * Math.PI * 2;
      const r = random() * w * 0.4;
      ctx.fillStyle = random() < 0.5 ? rgb(52, 40, 28, 0.35) : rgb(138, 116, 84, 0.3);
      ctx.fillRect(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1 + random() * 3, 1 + random() * 2);
    }
    for (let i = 0; i < 16; i++) {
      const a = random() * Math.PI * 2;
      const r = random() * w * 0.34;
      ctx.fillStyle = rgb(60, 78, 34, 0.5);
      ctx.fillRect(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 2, 3 + random() * 3);
    }
  });
}
