// Ground the neighbour's herd has poached (#1490), painted into the ground: the mud in each of her gateways, spreading out into the fields either side
// and narrowing to the two lines the tractor runs in, pocked by hooves with water standing in the deeper ones, and the trodden ring round each ring
// feeder and trough, with hay pulled out and lost in it. After a real one (David Kennard, "Muddy gateway, East Farndon", named on the issue). All of
// it is soft daubs that fade to nothing, so no edge shows, and every daub is a function of its number, never of the order painted in, so a window
// painted twice is the same. `c` is the paint context of `groundTexture.ts`, `item` its `itemRandom`.

import { landGateways, type LandGatewayLayout, type LandStock } from './neighbourLand.ts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Random = () => number;

/** What this painter reads of groundTexture.ts's paint context (declared here, as it imports this file). */
export interface PoachContext {
  toPx(x: number, z: number): [number, number];
  inWin(x: number, z: number, m?: number): boolean;
  fine: boolean;
}

/** What of the layout it reads: her gateways, and her troughs and feeders. */
export type PoachLayout = Omit<LandGatewayLayout, 'neighbourLand'> & { neighbourLand?: (NonNullable<LandGatewayLayout['neighbourLand']> & { stock?: LandStock[] }) | null };

/** A patch of poached ground: a gateway's, along the way through it (`ux`, `uz`), `half` m either side of its middle and `reach` m on (`back` the other way), or a ring round a feeder or trough. */
export type PoachSpot =
  | { kind: 'gateway', x: number, z: number, ux: number, uz: number, half: number, reach: number, back: number }
  | { kind: 'feeder' | 'trough', x: number, z: number, reach: number };

/** m the mud runs out from a gateway's middle, over the lane's verge as far as its tarmac, and round a feeder and a trough. */
export const POACH_REACH = { gateway: 12, verge: 4, feeder: 5.5, trough: 3.4 };

/** Everywhere on her land the ground is poached: every gateway but her track's, which is tarmac, and round each feeder and trough. */
export function poachSpots(layout: PoachLayout): PoachSpot[] {
  const out: PoachSpot[] = [];
  for (const g of landGateways(layout)) {
    if (g.kind === 'track') continue;
    const [ux, uz] = g.axis === 'x' ? [1, 0] : [0, 1]; // through the hedge
    out.push({ kind: 'gateway', x: g.x, z: g.z, ux, uz, half: g.width / 2, reach: POACH_REACH.gateway, back: g.kind === 'field' ? POACH_REACH.gateway : POACH_REACH.verge }); // (the lane is on the near side of the other two)
  }
  for (const k of layout.neighbourLand?.stock ?? []) {
    out.push({ kind: 'feeder', x: k.feeder.x, z: k.feeder.z, reach: POACH_REACH.feeder }, { kind: 'trough', x: k.trough.x, z: k.trough.z, reach: POACH_REACH.trough });
  }
  return out;
}

const SALT = { mud: 320, churn: 321, green: 322, pock: 323, water: 324, rut: 325, hay: 326 };

/** Where a daub `t` (0 at the middle, 1 at the edge) of the way out goes, from its own numbers: in a gateway a fan either side, elsewhere a ring. */
function place(p: PoachSpot, t: number, random: Random): [number, number] {
  if (p.kind !== 'gateway') {
    const a = random() * Math.PI * 2;
    const r = 0.4 + t * (p.reach - 0.4);
    return [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r];
  }
  const along = t * (random() < 0.5 ? -p.back : p.reach);
  // Through between the posts, widest a couple of metres out where they bunch, then drawing in to the line the herd strings out along.
  const wide = p.half * 0.75 * (1 - t * 0.55) + Math.sin(Math.min(1, t * 2.2) * Math.PI) * 1.9;
  const across = (random() + random() - 1) * wide;
  return [p.x + p.ux * along - p.uz * across, p.z + p.uz * along + p.ux * across];
}

/** How many daubs are laid between pauses: about half a millisecond's, as the ground is painted a little a frame while you ride. */
export const POACH_STEP = 250;

/** Paints her poached ground in the window `c`, `s` pixels a metre, pausing every `POACH_STEP` daubs. */
export function* paintPoached(c: PoachContext, ctx: Ctx, s: number, layout: PoachLayout, item: (salt: number, i: number) => Random): Generator<undefined, void, unknown> {
  let laid = 0;
  /** Whether it is time to pause. */
  const due = (): boolean => laid >= POACH_STEP && ((laid = 0), true);
  /** A daub of `rgb` at (x, z), `r` m across its longer half and `squash` of it the other way, turned `turn`, strongest in its middle and fading to nothing. */
  const daub = (x: number, z: number, r: number, squash: number, turn: number, rgb: string, alpha: number): void => {
    if (!c.inWin(x, z, r) || alpha <= 0.01) return;
    laid++;
    const [px, pz] = c.toPx(x, z);
    const R = r * s;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.45, `rgba(${rgb},${alpha * 0.75})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(turn);
    ctx.scale(1, squash);
    ctx.fillStyle = g;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();
  };
  for (const [n, p] of poachSpots(layout).entries()) {
    if (!c.inWin(p.x, p.z, p.reach + 8)) continue;
    const size = p.reach / 6;
    const many = p.kind === 'gateway' ? 90 : p.kind === 'feeder' ? 90 : 80;
    const at = (salt: number, i: number): Random => item(salt, n * 1000 + i);
    // The mud, laid in broad daubs, thick in the middle and thinning out into the grass.
    for (let i = 0; i < many; i++) {
      if (due()) yield;
      const random = at(SALT.mud, i);
      const t = random() ** 0.8;
      const [x, z] = place(p, t, random);
      daub(x, z, (0.8 + random() * 0.9) * Math.min(1.3, size), 0.6 + random() * 0.4, random() * Math.PI, random() < 0.5 ? '92,74,50' : '78,62,42', 0.62 * (1 - t ** 1.6));
    }
    if (p.kind === 'gateway') {
      // Barest right under the gate, where everything goes over the one line.
      for (let i = 0; i < 18; i++) {
        if (due()) yield;
        const random = at(SALT.mud, many + i);
        const along = (random() - 0.5) * 2.4;
        const across = (random() - 0.5) * 2 * p.half * 0.86;
        daub(p.x + p.ux * along - p.uz * across, p.z + p.uz * along + p.ux * across, 0.6 + random() * 0.4, 0.7, random() * Math.PI, '80,63,42', 0.5);
      }
      // Two lines a tractor runs in, on through the gateway and out into each field, each with the earth it squeezed up along its outer edge.
      const steps = 120;
      for (let i = 0; i < steps * 2; i++) {
        if (due()) yield;
        const random = at(SALT.rut, i);
        const k = ((i % steps) / (steps - 1) - 0.5) * 2;
        const along = k * (k < 0 ? p.back : p.reach + 6); // further out into the field than the hooves go
        const side = i < steps ? -1 : 1;
        const across = side * 0.85 + Math.sin(along * 0.22 + n) * 0.3;
        const fade = (1 - Math.abs(k) ** 2) * (0.75 + random() * 0.25);
        const put = (off: number, r: number, rgb: string, alpha: number): void =>
          daub(p.x + p.ux * along - p.uz * (across + off), p.z + p.uz * along + p.ux * (across + off), r, 0.8, random() * Math.PI, rgb, alpha * fade);
        put(side * 0.3, 0.2 + random() * 0.1, '124,104,74', 0.4);
        put(0, 0.24 + random() * 0.08, '44,33,21', 0.72);
      }
    }
    // Churned darker and lighter over it, and tufts of grass still holding on at its edge.
    for (let i = 0; i < many * 2; i++) {
      if (due()) yield;
      const random = at(SALT.churn, i);
      const t = random();
      const [x, z] = place(p, t * 0.85, random);
      const wet = random() < 0.6;
      daub(x, z, 0.2 + random() * 0.4, 0.5 + random() * 0.5, random() * Math.PI, wet ? '48,37,25' : '126,106,76', (wet ? 0.55 : 0.4) * (1 - t * 0.7));
    }
    for (let i = 0; i < many; i++) {
      if (due()) yield;
      const random = at(SALT.green, i);
      const [x, z] = place(p, 0.55 + random() * 0.45, random);
      daub(x, z, 0.15 + random() * 0.3, 0.6 + random() * 0.4, random() * Math.PI, `${84 + random() * 26},${108 + random() * 24},${50 + random() * 14}`, 0.6);
    }
    if (!c.fine) continue;
    // Hoof pocks: a dark hollow with the mud it threw up pale on one side.
    for (let i = 0; i < many * 9; i++) {
      if (due()) yield;
      const random = at(SALT.pock, i);
      const t = random();
      const [x, z] = place(p, t, random);
      const turn = random() * Math.PI;
      const fade = 1 - t * 0.6;
      daub(x + 0.05, z + 0.04, 0.13, 0.7, turn, '138,118,86', 0.45 * fade);
      daub(x, z, 0.09 + random() * 0.05, 0.7, turn, '34,26,17', 0.75 * fade);
    }
    // Water standing in the deepest of it, the sky in it.
    for (let i = 0; i < many / 5; i++) {
      if (due()) yield;
      const random = at(SALT.water, i);
      const [x, z] = place(p, random() * 0.6, random);
      const r = 0.12 + random() * 0.18;
      const turn = random() * Math.PI;
      daub(x, z, r * 2.1, 0.7, turn, '38,29,19', 0.85);
      for (let j = 0; j < 4; j++) daub(x + (random() - 0.5) * r * 1.8, z + (random() - 0.5) * r * 1.8, r * (0.6 + random() * 0.5), 0.6, random() * Math.PI, '78,65,47', 0.7); // brown water, run together so no two are one shape
      daub(x + r * (random() - 0.5), z + r * (random() - 0.5), r * 0.8, 0.3, turn, '118,112,98', 0.35); // and a little light on it
    }
    if (p.kind !== 'feeder') continue;
    // Hay pulled out between the bars and trodden in, thick at the ring and thinning away from it.
    ctx.lineCap = 'round';
    for (let i = 0; i < 900; i++) {
      if (due()) yield;
      const random = at(SALT.hay, i);
      const a = random() * Math.PI * 2;
      const r = 1 + random() ** 2.2 * 2.8;
      const x = p.x + Math.cos(a) * r;
      const z = p.z + Math.sin(a) * r;
      const turn = random() * Math.PI * 2;
      const len = 0.12 + random() * 0.25;
      const tone = random() * 40;
      if (!c.inWin(x, z, len)) continue;
      const [px, pz] = c.toPx(x, z);
      ctx.strokeStyle = `rgba(${168 + tone},${142 + tone},${84 + tone},${0.35 + random() * 0.35})`;
      ctx.lineWidth = Math.max(1, 0.03 * s);
      ctx.beginPath();
      ctx.moveTo(px, pz);
      ctx.lineTo(px + Math.cos(turn) * len * s, pz + Math.sin(turn) * len * s);
      ctx.stroke();
      laid++;
    }
  }
}
