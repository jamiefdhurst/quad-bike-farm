// The brook's and the river's water as it is drawn (#1678), as numbers: cross-sections along its line, each side's edge a smooth curve that lies a little under
// the bank, and how much of the water shows at each point across, by how deep it is there, so it shallows away over a gravel bar rather than stopping on a line.
// Pure: no Three.js. hillProps.ts makes the ribbon of it. What stands by the water (reeds, the fence, the drinking places) is still placed from `waterEdge`
// (riverPlaces.ts), which says where it is a few centimetres deep.

import { waterShade, type FoamSection } from './riverPlaces.ts';
import type { Brook } from './brook.ts';

type Height = (x: number, z: number) => number;

/** A cross-section of the water: its middle, its level, how dark it is, each side's edge (m from the middle) and how much of it shows at each of `offs` in from that edge. */
export interface WaterSection { x: number; z: number; y: number; shade: number; hn: number; hs: number; n: number[]; s: number[]; offs: number[] }
/** A strip of a section, from `hn` north of its middle to `hs` south of it, with how much shows at each side. */
export interface WaterStrip { x: number; z: number; y: number; shade: number; hn: number; hs: number; an: number; as: number }

/** How the water is drawn. */
export const RIVER_WATER = {
  clear: 0.14, // m of water under which it thins away to nothing, over a bar or up a landing
  under: 0.15, // m its edge runs on under the bank
  reach: 0.3, // m towards the middle the depth is read, so the water still shows right up to a steep bank
  sample: 0.25, // m along the line between the places the edge is found
  widen: 0.5, // m either way the widest edge is taken, so the curve never cuts a corner off the water
  smooth: 0.7, // m, how far the curve is smoothed along the line
  step: 0.24, // m the edge may move between two sections before another goes between them
  offs: [0, 0.5, 1.1, 2], // m in from the edge across the river, where how much shows is set
  brookOffs: [0, 0.5], // and across the brook past it
};

/**
 * The ground as it is drawn: the terrain's 1 m squares, each split as its finest tiles are (groundTiles.ts `tileIndices`), which is what the water meets, not the
 * sum behind it. Each corner's height is worked out once.
 */
export function drawnGround(heightAt: Height): Height {
  const seen = new Map<number, number>();
  const corner = (x: number, z: number): number => {
    const key = (x + 4096) * 8192 + z + 4096;
    const had = seen.get(key);
    if (had !== undefined) return had;
    const h = heightAt(x, z);
    seen.set(key, h);
    return h;
  };
  return (x, z) => {
    const [x0, z0] = [Math.floor(x), Math.floor(z)];
    const [u, v] = [x - x0, z - z0];
    const [b, c] = [corner(x0, z0 + 1), corner(x0 + 1, z0)];
    if (u + v < 1) {
      const a = corner(x0, z0);
      return a + (c - a) * u + (b - a) * v;
    }
    const d = corner(x0 + 1, z0 + 1);
    return d + (b - d) * (1 - u) + (c - d) * (1 - v);
  };
}

const smoothstep = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The brook's water as runs of sections, a new run where it goes dry under a culvert and comes out again. */
export function waterSections(brook: Brook, heightAt: Height): WaterSection[][] {
  const W = RIVER_WATER;
  const ground = drawnGround(heightAt);
  const arch = brook.span();
  // Under the lane's bridge (#1724) the ground has no channel, but the water runs on between the arch's feet.
  const underAt = (x: number): typeof arch => (arch && Math.abs(x - arch.x) < arch.face + 0.6 ? arch : null);
  const middle = (x: number): number => {
    const under = underAt(x);
    return under ? under.z + under.slope * (x - under.x) : brook.zAt(x);
  };
  const levelAt = (x: number): number => (underAt(x) ? brook.levelAt(x) : heightAt(x, brook.zAt(x)) + brook.waterDepthAt(x));
  const wet = (x: number): boolean => brook.waterDepthAt(x) >= 0.04 || underAt(x) !== null;

  /** Where the drawn ground comes out of the water on `side` at x, m from the middle. */
  const shore = (x: number, side: number): number => {
    const under = underAt(x);
    if (under) return under.open;
    if (!brook.banks) return brook.halfAt(x) * 0.95 - W.under;
    const [z, y, far] = [middle(x), levelAt(x), brook.halfAt(x) + 3];
    for (let r = 0.2; r < far; r += 0.05) if (ground(x, z + side * r) > y) return r;
    return far;
  };

  const from = brook.minX + 3;
  const n = Math.ceil((brook.maxX - from) / W.sample);
  const curve = (side: number): ((x: number) => number) => {
    const raw = Array.from({ length: n + 1 }, (_, i) => shore(Math.min(brook.maxX, from + i * W.sample), side));
    const r = Math.round(W.widen / W.sample);
    const wide = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - r), i + r + 1)));
    const reach = Math.ceil((W.smooth * 2.5) / W.sample);
    const out = wide.map((_, i) => {
      let [sum, all] = [0, 0];
      for (let k = Math.max(0, i - reach); k <= Math.min(n, i + reach); k++) {
        const g = Math.exp(-0.5 * (((k - i) * W.sample) / W.smooth) ** 2);
        sum += g * (wide[k] ?? 0);
        all += g;
      }
      return sum / all + W.under;
    });
    return (x) => {
      const t = Math.max(0, Math.min(n, (x - from) / W.sample));
      const i = Math.min(n - 1, Math.floor(t));
      return (out[i] ?? 0) + ((out[i + 1] ?? 0) - (out[i] ?? 0)) * (t - i);
    };
  };
  const [north, south] = [curve(-1), curve(1)];

  const section = (x: number): WaterSection => {
    const [z, y, hn, hs] = [middle(x), levelAt(x), north(x), south(x)];
    const offs = brook.river && x < brook.river.toX + brook.river.rampOut ? W.offs : W.brookOffs;
    /** How much shows `off` in from the edge: by its depth a little nearer the middle. */
    const shows = (side: number, half: number, off: number): number => {
      if (underAt(x) || !brook.banks) return 1;
      return smoothstep(0, W.clear, y - ground(x, z + side * Math.max(0, half - Math.min(off, half * 0.85) - W.reach)));
    };
    return { x, z, y, shade: waterShade(brook, x), hn, hs, n: offs.map((o) => shows(-1, hn, o)), s: offs.map((o) => shows(1, hs, o)), offs };
  };
  const moves = (a: WaterSection, b: WaterSection): boolean => Math.max(Math.abs(a.z - a.hn - b.z + b.hn), Math.abs(a.z + a.hs - b.z - b.hs)) > W.step;
  const runs: WaterSection[][] = [];
  let run: WaterSection[] = [];
  const close = (): void => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  const upTo = (a: WaterSection, b: WaterSection, deep = 0): void => {
    if (deep < 6 && moves(a, b)) {
      const mid = section((a.x + b.x) / 2);
      upTo(a, mid, deep + 1);
      upTo(mid, b, deep + 1);
    } else run.push(b);
  };
  for (let x = from; x <= brook.maxX; x += 1) {
    if (!wet(x)) {
      close();
      continue;
    }
    const next = section(x);
    const last = run.at(-1);
    if (last && last.offs === next.offs) upTo(last, next);
    else {
      if (last) { // the river gives way to the brook, which has fewer strips: the same section ends the one and begins the other
        const joint = { ...next, offs: last.offs, n: last.offs.map((_, i) => next.n[i] ?? 1), s: last.offs.map((_, i) => next.s[i] ?? 1) };
        upTo(last, joint);
        close();
      }
      run.push(next);
    }
  }
  close();
  return runs;
}

/** A run of sections as strips side by side, each a run of its own two vertices a section, so the rise after rain lifts them all alike. */
export function waterStrips(run: readonly WaterSection[]): WaterStrip[][] {
  const count = run[0]?.offs.length ?? 0;
  const at = (half: number, off: number): number => half - Math.min(off, half * 0.85);
  const strip = (pick: (c: WaterSection) => Pick<WaterStrip, 'hn' | 'hs' | 'an' | 'as'>): WaterStrip[] => run.map((c) => ({ x: c.x, z: c.z, y: c.y, shade: c.shade, ...pick(c) }));
  const out: WaterStrip[][] = [];
  for (let i = 0; i + 1 < count; i++) {
    const shows = (list: number[], k: number): number => list[k] ?? 1;
    const off = (c: WaterSection, k: number): number => c.offs[k] ?? 0;
    out.push(strip((c) => ({ hn: at(c.hn, off(c, i)), hs: -at(c.hn, off(c, i + 1)), an: shows(c.n, i), as: shows(c.n, i + 1) })));
    out.push(strip((c) => ({ hn: -at(c.hs, off(c, i + 1)), hs: at(c.hs, off(c, i)), an: shows(c.s, i + 1), as: shows(c.s, i) })));
  }
  out.push(strip((c) => ({ hn: at(c.hn, c.offs.at(-1) ?? 0), hs: at(c.hs, c.offs.at(-1) ?? 0), an: c.n.at(-1) ?? 1, as: c.s.at(-1) ?? 1 })));
  return out;
}

/**
 * A riffle's foam (`riffleFoam`) as strips side by side (#1678), its edge eased along the run and gone by the time it reaches it: a band of pale flecks cut off on
 * a line showed every corner its edge turned round a bar. Never wider than it was.
 */
export function foamStrips(run: readonly FoamSection[]): Array<Array<FoamSection & { an: number; as: number }>> {
  const eased = (pick: (c: FoamSection) => number): number[] => {
    const least = run.map((_, i) => Math.min(...run.slice(Math.max(0, i - 1), i + 2).map(pick)));
    return least.map((v, i) => Math.min(pick(run[i] ?? run[0]), ((least[i - 1] ?? v) + 2 * v + (least[i + 1] ?? v)) / 4));
  };
  const [n, s] = [eased((c) => c.hn), eased((c) => c.hs)];
  const inner = 0.45; // of the way in from each edge to where all of it shows
  const strip = (pick: (i: number) => [number, number, number, number]): Array<FoamSection & { an: number; as: number }> => run.map((c, i) => {
    const [hn, hs, an, as] = pick(i);
    return { ...c, hn, hs, an: an * c.a, as: as * c.a };
  });
  return [
    strip((i) => [n[i] ?? 0, -(n[i] ?? 0) * (1 - inner), 0, 1]),
    strip((i) => [(n[i] ?? 0) * (1 - inner), (s[i] ?? 0) * (1 - inner), 1, 1]),
    strip((i) => [-(s[i] ?? 0) * (1 - inner), s[i] ?? 0, 1, 0]),
  ];
}
