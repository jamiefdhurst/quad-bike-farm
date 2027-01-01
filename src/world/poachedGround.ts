// Ground the neighbour's herd has poached (#1490), painted into the ground: the mud in each of her gateways, spreading out into the fields either side
// and narrowing to the two lines the tractor runs in, pocked by hooves with water standing in the deeper ones, and the trodden ring round each ring
// feeder and trough, with hay pulled out and lost in it. After a real one (David Kennard, "Muddy gateway, East Farndon", named on the issue). All of
// it is soft daubs that fade to nothing, so no edge shows, and every daub is a function of its number, never of the order painted in, so a window
// painted twice is the same. `c` is the paint context of `groundTexture.ts`, `item` its `itemRandom`.

import { gatewayFlare, laneGatewaySpots } from './laneGateways.ts';
import { roadNetwork, type RoadDef } from './roads.ts';
import { landGateways, type LandGatewayLayout, type LandStock } from './neighbourLand.ts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Random = () => number;

/** What this painter reads of groundTexture.ts's paint context (declared here, as it imports this file). */
export interface PoachContext {
  toPx(x: number, z: number): [number, number];
  inWin(x: number, z: number, m?: number): boolean;
  fine: boolean;
}

/** What of the layout it reads: the roads (Back Lane's gates), her gateways, and her troughs and feeders. */
export type PoachLayout = Omit<LandGatewayLayout, 'neighbourLand' | 'roads'> & { roads?: RoadDef[] | null,  neighbourLand?: (NonNullable<LandGatewayLayout['neighbourLand']> & { stock?: LandStock[] }) | null };

/** A patch of poached ground: a gateway's, along the way through it (`ux`, `uz`), `half` m either side of its middle and `reach` m on (`back` the other way: over Back Lane's verge to its tarmac for one of its gates, `lane`), or a ring round a feeder or trough. */
export type PoachSpot =
  | { kind: 'gateway', x: number, z: number, ux: number, uz: number, half: number, reach: number, back: number, lane?: boolean }
  | { kind: 'feeder' | 'trough', x: number, z: number, reach: number };

/** m the mud runs out from a gateway's middle (into the pasture from the moor gate in its wall, and back along the way to the lane), over the lane's verge as far as its tarmac, and round a feeder and a trough. */
export const POACH_REACH = { gateway: 12, verge: 4, feeder: 5.5, trough: 3.4, moorGate: { reach: 6, back: 5 } };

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

/** How far out on its fade a daub `t` of the way out is: over Back Lane's verge the ground is worn all the way to the tarmac, so there it hardly fades. */
const fading = (p: PoachSpot, x: number, z: number, t: number): number => (p.kind === 'gateway' && p.lane && (x - p.x) * p.ux + (z - p.z) * p.uz < 0 ? t * 0.35 : t);

/** The gateways in Back Lane's hedge (#1747), worn by the tractor and the quads on their way off the lane, and the gate in the pasture's wall at the other end of the way to the moor's (#1648). */
export function lanePoachSpots(layout: { roads?: RoadDef[] | null }): PoachSpot[] {
  const net = layout.roads?.some((r) => r.id === 'backLane') ? roadNetwork(layout) : null;
  const [road, from] = [net?.road('backLane'), net?.road('moorWay')?.samples[0]];
  return [
    ...(road ? laneGatewaySpots(road) : []),
    ...(from ? [{ kind: 'gateway', x: from.x, z: from.z, ux: -from.tx, uz: -from.tz, half: 2, ...POACH_REACH.moorGate } satisfies PoachSpot] : []),
  ];
}

const SALT = { stone: 327, crown: 328, mud: 320, churn: 321, green: 322, pock: 323, water: 324, rut: 325, hay: 326 };

/** Where a daub `t` (0 at the middle, 1 at the edge) of the way out goes, from its own numbers: in a gateway a fan either side, elsewhere a ring. */
function place(p: PoachSpot, t: number, random: Random): [number, number] {
  if (p.kind !== 'gateway') {
    const a = random() * Math.PI * 2;
    const r = 0.4 + t * (p.reach - 0.4);
    return [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r];
  }
  const along = t * (random() < 0.5 ? -p.back : p.reach);
  if (p.lane && along < 0) { // over the verge, wider towards the tarmac where the wheels swing in and out
    const over = (random() + random() - 1) * (p.half * 0.95 + gatewayFlare(t));
    return [p.x + p.ux * along - p.uz * over, p.z + p.uz * along + p.ux * over];
  }
  // Through between the posts, widest a couple of metres out where they bunch, then drawing in to the line the herd strings out along.
  const wide = p.half * 0.75 * (1 - t * 0.55) + Math.sin(Math.min(1, t * 2.2) * Math.PI) * 1.9;
  const across = (random() + random() - 1) * wide;
  return [p.x + p.ux * along - p.uz * across, p.z + p.uz * along + p.ux * across];
}

/** How many daubs are laid between pauses: about half a millisecond's, as the ground is painted a little a frame while you ride. */
export const POACH_STEP = 250;

/** Paints her poached ground in the window `c`, `s` pixels a metre, pausing every `POACH_STEP` daubs: or `spots`, numbered from `first`, in place of hers (Back Lane's, #1747). */
export function* paintPoached(c: PoachContext, ctx: Ctx, s: number, layout: PoachLayout, item: (salt: number, i: number) => Random, { spots = poachSpots(layout), first = 0 }: { spots?: PoachSpot[], first?: number } = {}): Generator<undefined, void, unknown> {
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
  for (const [i0, p] of spots.entries()) {
    const n = first + i0;
    const lane = p.kind === 'gateway' && !!p.lane;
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
      daub(x, z, (0.8 + random() * 0.9) * Math.min(1.3, size), 0.6 + random() * 0.4, random() * Math.PI, random() < 0.5 ? '92,74,50' : '78,62,42', 0.62 * (1 - fading(p, x, z, t) ** 1.6));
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
        const fade = (1 - (lane && k < 0 ? 0.25 : 1) * Math.abs(k) ** 2) * (0.75 + random() * 0.25);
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
      daub(x, z, 0.2 + random() * 0.4, 0.5 + random() * 0.5, random() * Math.PI, wet ? '48,37,25' : '126,106,76', (wet ? 0.55 : 0.4) * (1 - fading(p, x, z, t) * 0.7));
    }
    if (lane && p.kind === 'gateway') {
      // Grass left up the middle between the wheels, and the stone tipped in to firm it, trodden into the mud and thrown to its sides.
      for (let i = 0; i < 260; i++) {
        if (due()) yield;
        const random = at(SALT.crown, i);
        const along = -p.back * 0.9 + random() * (p.back * 0.9 + p.reach);
        const bare = Math.exp(-((along / 0.9) ** 2)); // none under the gate itself
        const across = (random() + random() - 1) * 0.42;
        daub(p.x + p.ux * along - p.uz * across, p.z + p.uz * along + p.ux * across, 0.12 + random() * 0.2, 0.6 + random() * 0.4, random() * Math.PI, `${80 + random() * 24},${102 + random() * 22},${46 + random() * 14}`, 0.7 * (1 - bare));
      }
      if (c.fine) for (let i = 0; i < 1100; i++) {
        if (due()) yield;
        const random = at(SALT.stone, i);
        const [x, z] = place(p, random() * 0.75, random);
        const tone = random() * 44;
        const r = 0.02 + random() ** 3 * 0.035;
        daub(x + r * 0.4, z + r * 0.5, r * 1.5, 0.7, random() * Math.PI, '40,31,22', 0.6); // pressed into the mud, its shadow round it
        daub(x, z, r * 1.25, 0.6 + random() * 0.4, random() * Math.PI, `${104 + tone},${97 + tone},${82 + tone}`, 0.6);
      }
      // Puddles lying long in the two lines the wheels run in, brown water with a little of the sky in it.
      if (c.fine) for (let i = 0; i < 7; i++) {
        if (due()) yield;
        const random = at(SALT.water, 500 + i);
        const along = -p.back * 0.8 + ((i + random() * 0.9) / 7) * (p.back * 0.8 + p.reach * 0.75);
        const across = (random() < 0.5 ? 1 : -1) * 0.85 + Math.sin(along * 0.22 + n) * 0.3; // as the lines are laid, above
        const turn = Math.atan2(p.uz, p.ux);
        const wet = (off: number, r: number, squash: number, rgb: string, alpha: number): void =>
          daub(p.x + p.ux * (along + off) - p.uz * across, p.z + p.uz * (along + off) + p.ux * across, r, squash, turn, rgb, alpha);
        const long = 0.26 + random() ** 2 * 0.5;
        wet(0, long * 1.35, 0.6, '36,27,18', 0.9);
        for (let j = 0; j < 5; j++) wet((j / 4 - 0.5) * long * 1.2, 0.14 + random() * 0.14, 0.75, '80,70,54', 0.75);
        wet((random() - 0.5) * long * 0.5, long * 0.55, 0.3, '118,122,118', 0.45);
      }
    }
    for (let i = 0; i < many; i++) {
      if (due()) yield;
      if (lane) break; // (its own are up the middle, above)
      const random = at(SALT.green, i);
      const [x, z] = place(p, 0.55 + random() * 0.45, random);
      daub(x, z, 0.15 + random() * 0.3, 0.6 + random() * 0.4, random() * Math.PI, `${84 + random() * 26},${108 + random() * 24},${50 + random() * 14}`, 0.6);
    }
    if (!c.fine) continue;
    // Hoof pocks: a dark hollow with the mud it threw up pale on one side.
    for (let i = 0; i < many * (lane ? 2 : 9); i++) {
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
