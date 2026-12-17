// A gilet, the farm's sleeveless quilted layer over her polo or plaid, dealt each morning with the rest of what she wears for the
// weather (accessories.js, weatherWear) on a cool day. It goes on between the jumper and the wax jacket: a jumper fetched later goes under it
// and the wax jacket over it, in the one order below. Each girl's odds are in characters.js (giletOdds). Pure.
// docs/decisions/girls.md, "A gilet (#184, was TODO 293)".

import { unskin, applySkinDir, vec, type GarmentMesh, type V3 } from './garmentMesh.ts';

/** Today's gilet: its colour or null, how it is quilted, and whether it has a chest pocket. */
export interface GiletStyle { gilet: string | null, quilt: string, giletChest: boolean }

/** The colours a farm gilet comes in: navy, bottle green and dark olive. */
export const GILET_COLOURS = [
  { name: 'navy', colour: '#232c40' },
  { name: 'bottle green', colour: '#1f3a2c' },
  { name: 'dark olive', colour: '#46472f' },
];

/** How it is quilted: diamonds, or horizontal channels. */
export const QUILTS = ['diamond', 'channel'];

/** What she wears on top, from the inside out: her top (a polo, a plaid, a shirt), then each layer over it. */
export const TOP_LAYERS = ['top', 'jumper', 'gilet', 'coat'];

export const DEFAULT_GILET_PARAMS = {
  giletBelow: 14, // degrees C: a day this cool at its warmest, or cooler, may be a day for a gilet
};

export const GILET_PARAM_RANGES = {
  giletBelow: [0, 25, 0.5],
};

/** Whether the day is cool enough for a gilet: `peak` is the day's warmest, degrees C. */
export function giletDay({ peak }: { peak: number }, p = DEFAULT_GILET_PARAMS): { cool: boolean } {
  return { cool: peak <= p.giletBelow };
}

const pick = <T>(list: T[], x: number): T => list[Math.min(list.length - 1, Math.floor(x * list.length))];

/**
 * Today's gilet for a girl. `day`: giletDay's. `odds`: { gilet (her chance of one on a cool day), chest (its chance of a chest pocket) }.
 * Always draws the same number of randoms, so one girl's deal doesn't move the other's. Returns { gilet, quilt, giletChest }: a colour or
 * null, a QUILTS entry, and whether it has a chest pocket.
 */
export function dealGilet(random: () => number, day: { cool: boolean }, odds: { gilet?: number, chest?: number } = {}): GiletStyle {
  const r = Array.from({ length: 4 }, () => random());
  const worn = day.cool && r[0] < (odds.gilet ?? 0);
  return {
    gilet: worn ? pick(GILET_COLOURS, r[1]).colour : null,
    quilt: pick(QUILTS, r[2]),
    giletChest: r[3] < (odds.chest ?? 0),
  };
}

/** No gilet: what a style dealt before gilets existed has. */
export const NO_GILET: GiletStyle = { gilet: null, quilt: QUILTS[0], giletChest: false };

/**
 * The layers she has on over her top, from the inside out (TOP_LAYERS' order): `jumper` and `coat` whether she has each on, `gilet` whether
 * today's style has one. Each layer is fitted over the one before it.
 */
export function layersOn({ jumper = false, gilet = false, coat = false }: { jumper?: boolean, gilet?: boolean, coat?: boolean } = {}): string[] {
  const on: Record<string, boolean> = { top: true, jumper, gilet, coat };
  return TOP_LAYERS.filter((k) => on[k]);
}

/** A short description for the debug panel and the console, or null with none. */
export function describeGilet(style: { gilet?: string | null, quilt?: string } = {}): string | null {
  if (!style.gilet) return null;
  const name = GILET_COLOURS.find((c) => c.colour === style.gilet)?.name ?? '';
  return `a ${name ? `${name} ` : ''}${style.quilt === 'channel' ? 'channel-quilted' : 'diamond-quilted'} gilet`;
}


/** Straw: a pale dry yellow, a little green in it. */
export const STRAW_COLOUR = '#c9b26a';

/**
 * A few bits of straw caught on a gilet's cloth, as from loading bales: `count` thin strips lying on the shell (`{ verts, tris }`, each vert
 * with bind, rest, weights, skin and normal, as polo.js builds them), lifted a little off it and skinned as the cloth under them. Placed by
 * a fixed sequence from `seed`, mostly low on her front and on her back, never on a turned-in edge. Returns { verts, tris, shade }.
 */
export function buildStraw(shell: GarmentMesh, { seed = 7, count = 7, lift = 0.0026 } = {}): { verts: { rest: V3, bind: V3, weights: number[][], skin: number[] }[], tris: number[][], shade: number[] } {
  const { add, scale, norm, cross, dot } = vec;
  let s = seed >>> 0 || 1;
  const random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const ys = shell.verts.map((v) => v.rest[1]);
  const low = Math.min(...ys);
  const high = Math.max(...ys);
  // Triangles of the outside of the cloth, in the lower two thirds of it.
  const outside = shell.tris.filter((t) => t.every((i) => !shell.verts[i].apart) && t.every((i) => shell.verts[i].rest[1] < low + (high - low) * 0.7));
  const verts: { rest: V3, bind: V3, weights: number[][], skin: number[] }[] = [];
  const tris: number[][] = [];
  const shade: number[] = [];
  for (let k = 0; k < count && outside.length; k++) {
    const t = outside[Math.floor(random() * outside.length)];
    const [a, b, c] = t.map((i) => shell.verts[i]);
    const centre = scale(add(add(a.rest, b.rest), c.rest), 1 / 3);
    const n = norm(applySkinDir(a.skin, a.normal));
    // A direction along the cloth, mostly hanging down a little off upright or lying across, as straw catches.
    const angle = random() * Math.PI;
    const across = norm(cross([0, 1, 0], n));
    const up = norm(cross(n, across));
    const along = norm(add(scale(across, Math.cos(angle)), scale(up, Math.sin(angle))));
    const side = norm(cross(n, along));
    const length = 0.025 + random() * 0.025;
    const width = 0.0022 + random() * 0.0014; // a stalk, flattened
    const bend = (random() - 0.5) * 0.006; // a slight curve along it
    const base = verts.length;
    const steps = 4;
    for (let j = 0; j <= steps; j++) {
      const u = j / steps - 0.5;
      const mid = add(add(centre, scale(along, u * length)), add(scale(side, bend * (1 - 4 * u * u)), scale(n, lift - 0.0008 * 4 * u * u)));
      for (const w of [-0.5, 0.5]) {
        const rest = add(mid, scale(side, w * width * (1 - 0.5 * Math.abs(u))));
        verts.push({ rest, bind: unskin(a.skin, rest), weights: a.weights, skin: a.skin });
        shade.push(0.7 + 0.3 * random() - (w > 0 ? 0.12 : 0) + (dot(along, [0, 1, 0]) > 0 ? 0 : -0.05)); // one edge in its own shadow
      }
    }
    for (let j = 0; j < steps; j++) {
      const q = base + j * 2;
      tris.push([q, q + 2, q + 1], [q + 1, q + 2, q + 3]);
    }
  }
  return { verts, tris, shade };
}
