// The texture the barn's tin is drawn with (barnWide.ts); its boards are kits/timber.js and its floor kits/concrete.ts. Canvas, so no files.

import * as THREE from 'three';
import { context2d } from '../core/pageElement.ts';

export function canvasTexture(
  w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeat: readonly number[] = [1, 1],
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(context2d(c, 'a barn texture'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0] ?? NaN, repeat[1] ?? NaN);
  tex.anisotropy = 4;
  return tex;
}

/** Corrugated tin: light and dark ribs across the sheet, a little rust. */
export function tinTexture(random: () => number, repeat?: readonly number[]): THREE.CanvasTexture {
  return canvasTexture(
    128,
    128,
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      for (let x = 0; x < w; x += 16) {
        const g = ctx.createLinearGradient(x, 0, x + 16, 0);
        g.addColorStop(0, '#6e7478');
        g.addColorStop(0.5, '#a9aeb1');
        g.addColorStop(1, '#6e7478');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 16, h);
      }
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(120,70,40,${0.05 + random() * 0.1})`;
        ctx.fillRect(random() * w, random() * h, 2 + random() * 6, 6 + random() * 30);
      }
    },
    repeat,
  );
}
