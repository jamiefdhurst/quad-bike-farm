// The farm's concrete, by kind (#1414): one maker, `concreteTexture(random, kind)`, for every concrete surface, so no place draws its own copy (the rule of
// two, .claude/rules/looks.md). Each kind is the texture its first place drew, unchanged. The worn slab's marks are painted by concretePaint.js beside it.
//
//   floor     a barn floor: grit, a few oil stains and an expansion joint (`repeat` sets the tiling; the barn)
//   slab      a worn yard slab, joints every 4 m, stains, tread and blade marks, cracks and a patch (`metres` a tile; the neighbour's yard, the village)
//   poured    pale poured concrete with pits, a hairline crack and damp at the foot (the village, the lane, the bridges, the Moor)
//   precast   weathered precast with air holes, damp streaks, algae at the foot and a shutter seam (the yard's kit, the entrance, the bays, the fuel tank)
//   scraped   scraped and hosed every day, the blade's ridges and long damp streaks (the dairy)

import { canvasTexture } from '../outbuildingProps.js';
import { paintConcrete } from './concretePaint.js';

const rgb = (r, g, b) => `rgb(${r},${g},${b})`;
const grain = (ctx, w, h, random, n, alpha = 0.08) => {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${alpha * (0.4 + random())})`;
    ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
  }
};

function floor(random, { repeat = [1, 1] } = {}) {
  const tex = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8b8a85';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const v = 100 + random() * 60;
        ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.18 + random() * 0.25})`;
        ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 3);
      }
      // A few oil stains and an expansion joint.
      for (let i = 0; i < 5; i++) {
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 8 + random() * 20);
        g.addColorStop(0, 'rgba(40,36,30,0.45)');
        g.addColorStop(1, 'rgba(40,36,30,0)');
        ctx.save();
        ctx.translate(random() * w, random() * h);
        ctx.fillStyle = g;
        ctx.fillRect(-30, -30, 60, 60);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(30,30,30,0.5)';
      ctx.fillRect(0, h / 2 - 1, w, 2);
    },
  );
  tex.repeat.set(...repeat);
  return tex;
}

/**
 * Worn concrete (concretePaint.js): joints every 4 m, ragged oil and diesel stains, damp, slime, tread and blade marks, cracks and a patched square.
 * One tile is `metres` square, 4 to begin with; the yard's slab takes four of 16 m so no mark repeats within sight.
 */
function slab(random, { metres = 4 } = {}) {
  const px = metres > 8 ? 1024 : 512;
  return canvasTexture(px, px, (ctx) => paintConcrete(ctx, px, metres, random));
}

/** Poured concrete, one tile 1 m square: pale grey, mottled, with a few pits, a hairline crack and a green-black stain of damp along the bottom edge. */
function poured(random) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9b9a93';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '70,70,64' : '200,198,188'},${0.05 + random() * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 8 + random() * 26, 6 + random() * 18, random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    grain(ctx, w, h, random, 700, 0.14);
    ctx.fillStyle = 'rgba(40,40,36,0.6)';
    for (let i = 0; i < 18; i++) ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2); // pits
    ctx.strokeStyle = 'rgba(50,50,46,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    let x = random() * w;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < h * 0.7) {
      x += (random() - 0.5) * 18;
      y += 8 + random() * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    const damp = ctx.createLinearGradient(0, h * 0.72, 0, h);
    damp.addColorStop(0, 'rgba(48,58,40,0)');
    damp.addColorStop(1, 'rgba(48,58,40,0.55)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  });
}

/** Weathered precast concrete: mid grey with fine grit, a few air holes, damp streaks down it and green at the foot, a shuttering seam across the middle. */
function precast(random) {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = rgb(136, 135, 130);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? '190,188,180' : '70,70,68'},${0.08 + random() * 0.2})`;
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
    }
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = 'rgba(40,40,38,0.45)';
      ctx.beginPath();
      ctx.arc(random() * w, random() * h, 0.6 + random() * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 6; i++) {
      const x = random() * w;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(60,60,56,0)');
      g.addColorStop(1, 'rgba(60,64,52,0.35)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + random() * 5, h);
    }
    ctx.fillStyle = 'rgba(70,92,56,0.3)'; // algae at the foot
    ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = 'rgba(30,30,28,0.35)'; // the seam where the shutter was
    ctx.fillRect(0, h / 2, w, 1);
  });
}

/**
 * Concrete scraped and hosed down every day: grey with shallow ridges along z where the scraper's blade has run, long damp streaks (drawn as strokes, not
 * blobs, #912) darker where the water lies, pale where it dries, and a joint round the tile. One tile is 4 m.
 */
function scraped(random) {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#8e8c85';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4 + random() * 4) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,250' : '40,38,32'},${0.04 + random() * 0.06})`;
      ctx.fillRect(x, 0, 1 + random() * 2, h);
    }
    for (let i = 0; i < 46; i++) {
      const x = random() * w;
      const len = 60 + random() * 260;
      const y = random() * h;
      ctx.fillStyle = `rgba(${random() < 0.65 ? '48,42,30' : '215,212,200'},${0.06 + random() * 0.12})`;
      ctx.fillRect(x, y, 3 + random() * 14, len);
    }
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(35,30,22,${0.05 + random() * 0.08})`;
      ctx.fillRect(random() * w, random() * h, 6 + random() * 40, 1 + random() * 3);
    }
    ctx.strokeStyle = 'rgba(40,38,34,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, w, h);
  });
}

const KINDS = { floor, slab, poured, precast, scraped };
export const CONCRETE_KINDS = Object.keys(KINDS);

/** A concrete texture of `kind` (one of `CONCRETE_KINDS`), drawn from `random`; `options` go to the kind (floor's `repeat`, slab's `metres`). */
export function concreteTexture(random, kind, options) {
  const make = KINDS[kind];
  if (!make) throw new Error(`no concrete of kind "${kind}": ${CONCRETE_KINDS.join(', ')}`);
  return make(random, options);
}
