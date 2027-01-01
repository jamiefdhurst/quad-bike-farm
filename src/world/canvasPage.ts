// A texture painted on a canvas, and the two tools for working one out a pixel at a time: what every kit draws its pages with, in a module of their own so that a
// kit that only paints (kits/heapStone.ts) needn't import the buildings they began in (outbuildingProps.ts, which still hands them on).

import * as THREE from 'three';
import { context2d } from '../core/pageElement.ts';
import type { Random } from '../core/saveData.ts';

/**
 * A tiling texture `w` by `h` texels, painted by `draw`.
 */
export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(context2d(c, 'a texture'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Paints a `w` by `h` canvas a pixel at a time: `pixels` is handed its RGBA bytes to fill. A test's stand-in canvas has no pixels, and is left as it is. */
export function paintPixels(ctx: CanvasRenderingContext2D, w: number, h: number, pixels: (data: Uint8ClampedArray) => void): void {
  const img: ImageData | undefined = ctx.createImageData(w, h);
  if (!img?.data) return;
  pixels(img.data);
  ctx.putImageData(img, 0, 0);
}

/**
 * Smooth noise of `n` lumps to a tile each way, -1 to 1, that carries on over the tile's edges: asked at `u`, `v` from 0 up to 1 across it. For a texture
 * worked out a pixel at a time (`paintPixels`), so it is plain sums and no arrays.
 */
export function lumpyNoise(random: Random, n: number): (u: number, v: number) => number {
  const at = Float32Array.from({ length: n * n }, () => random() * 2 - 1);
  return (u, v) => {
    const i = Math.floor(u * n);
    const j = Math.floor(v * n);
    const i2 = (i + 1) % n;
    const j2 = (j + 1) % n;
    const s = (u * n - i) * (u * n - i) * (3 - 2 * (u * n - i));
    const t = (v * n - j) * (v * n - j) * (3 - 2 * (v * n - j));
    const top = at[j * n + i] * (1 - s) + at[j * n + i2] * s;
    return top * (1 - t) + (at[j2 * n + i] * (1 - s) + at[j2 * n + i2] * s) * t;
  };
}
