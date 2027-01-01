// The brook's and the river's water as it is drawn (#1678), as numbers: cross-sections along its line, each side's edge a smooth curve that lies a little under
// the bank, and how much of the water shows at each point across, by how deep it is there, so it shallows away over a gravel bar rather than stopping on a line.
// Pure: no Three.js. hillProps.ts makes the ribbon of it. What stands by the water (reeds, the fence, the drinking places) is still placed from `waterEdge`
// (riverPlaces.ts), which says where it is a few centimetres deep.

import { waterShade, type FoamSection } from './riverPlaces.ts';
import { onTriangles } from './groundTiles.ts';
import type { Brook } from './brook.ts';

type Height = (x: number, z: number) => number;

/** A cross-section of the water: its middle, its level, how dark it is, each side's edge (m from the middle) and how much of it shows at each of `offs` in from that edge and in the middle. */
export interface WaterSection { x: number; z: number; y: number; shade: number; hn: number; hs: number; n: number[]; s: number[]; offs: number[]; mid: number }
/** A strip of a section, from `hn` north of its middle to `hs` south of it, with how much shows at each side, and how far out the whole of the water's edges are, `north` and `south`. */
export interface WaterStrip { x: number; z: number; y: number; shade: number; hn: number; hs: number; an: number; as: number; north: number; south: number }

/** How the water is drawn. */
export const RIVER_WATER = {
  clear: 0.14, // m of water under which it thins away to nothing, over a bar or up a landing
  under: 0.15, // m its edge runs on under the bank
  reach: 0.3, // m towards the middle the depth is read, so the water still shows right up to a steep bank
  sample: 0.25, // m along the line between the places the edge is found
  widen: 0.5, // m either way the widest edge is taken, so the curve never cuts a corner off the water
  smooth: 0.7, // m, how far the curve is smoothed along the line
  bend: 0.01, // m the surface may stand off the straight line between two sections before another goes between them, or the water creases at the lip of a riffle
  step: 0.24, // m the edge may move between two sections before another goes between them
  offs: [0, 0.5, 1.1, 2, 3.2], // m in from the edge across the river, where how much shows is set
  brookOffs: [0, 0.5], // and across the brook past it
};

/**
 * The ground as it is drawn: the terrain's 1 m squares, each split as its finest tiles are (`onTriangles`), which is what the water meets, not the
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
    return onTriangles(corner(x0, z0), corner(x0, z0 + 1), corner(x0 + 1, z0), corner(x0 + 1, z0 + 1), x - x0, z - z0);
  };
}

const smoothstep = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0..1 how much of a steep cut bank one is that stands `over` m above the water `STEEP.rise` m back from it: none of a landing or a bar, all of a wall (#563). */
export const STEEP = { rise: 0.6, from: 0.24, full: 0.42 } as const;
export const steepBank = (over: number): number => smoothstep(STEEP.from, STEEP.full, over);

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
      // By a steep bank it is all there, right up to it: thinned over each of the drawn ground's teeth, it let the bank's foot show through in notches.
      // Only on the river, where the strips are (riverBanks.ts): the brook beyond it has no strip, and its shore thins out as it did.
      const steep = brook.river && x < brook.river.toX ? smoothstep(0, 2, brook.river.toX - x) * steepBank(ground(x, z + side * (shore(x, side) + STEEP.rise)) - y) : 0;
      return Math.max(steep, smoothstep(0, W.clear, y - ground(x, z + side * Math.max(0, half - Math.min(off, half * 0.85) - W.reach))));
    };
    return { x, z, y, shade: waterShade(brook, x), hn, hs, n: offs.map((o) => shows(-1, hn, o)), s: offs.map((o) => shows(1, hs, o)), offs, mid: underAt(x) || !brook.banks ? 1 : smoothstep(0, W.clear, y - ground(x, z)) };
  };
  const moves = (a: WaterSection, b: WaterSection): boolean => Math.abs(levelAt((a.x + b.x) / 2) - (a.y + b.y) / 2) > W.bend || Math.max(Math.abs(a.z - a.hn - b.z + b.hn), Math.abs(a.z + a.hs - b.z - b.hs)) > W.step;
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

/** The pasture's stream's last sections brought over `reach` m onto the brook's first, so the two are one water at the hedge: the same middle, edges and level (#1675). */
export function joinedOnto<C extends { x: number; z: number; half: number; y: number }>(run: readonly C[], on: WaterSection | undefined, reach = 6): Array<C & { hn: number; hs: number }> {
  return run.map((c) => {
    const t = on ? smoothstep(on.x - reach, on.x, c.x) : 0;
    const to = (from: number, end: number | undefined): number => from + ((end ?? from) - from) * t;
    return { ...c, z: to(c.z, on?.z), y: to(c.y, on?.y), hn: to(c.half, on?.hn), hs: to(c.half, on?.hs) };
  });
}

/** A run with only a section every `every` m and both its ends, for water far off. */
export function thinned<C extends { x: number }>(run: readonly C[], every: number): C[] {
  const out: C[] = [];
  run.forEach((c, i) => {
    if (i === run.length - 1 || c.x - (out.at(-1)?.x ?? -Infinity) >= every) out.push(c);
  });
  return out;
}

/** A run cut into stretches about `long` m, each beginning on the section the last ended on, so each is only drawn where it is in view. */
export function stretchesOf(run: readonly WaterSection[], long: number): WaterSection[][] {
  const out: WaterSection[][] = [];
  let from = 0;
  run.forEach((c, i) => {
    if (i < run.length - 1 && c.x - (run[from]?.x ?? 0) < long) return;
    if (i > from) out.push(run.slice(from, i + 1));
    from = i;
  });
  return out;
}

/** The water from far off: two strips to a section, from just inside each edge to the middle, all of it showing. */
export function farWater(run: readonly WaterSection[]): WaterStrip[][] {
  const strip = (north: boolean): WaterStrip[] => run.map((c) => ({ x: c.x, z: c.z, y: c.y, shade: c.shade, hn: north ? c.hn - 0.3 : 0, hs: north ? 0 : c.hs - 0.3, an: 1, as: 1, north: c.hn, south: c.hs }));
  return [strip(true), strip(false)];
}

/** How far the water as it is drawn reaches from its middle at x on `side` (-1 north, 1 south), or null where there is none. */
export function drawnEdge(runs: readonly WaterSection[][]): (x: number, side: number) => number | null {
  return (x, side) => {
    const run = runs.find((r) => x >= (r[0]?.x ?? Infinity) && x <= (r.at(-1)?.x ?? -Infinity));
    const i = run?.findIndex((c) => c.x >= x) ?? -1;
    const [b, a] = [run?.[i], run?.[i - 1]];
    const half = (c: WaterSection): number => (side < 0 ? c.hn : c.hs);
    if (!b) return null;
    return a ? half(a) + ((half(b) - half(a)) * (x - a.x)) / (b.x - a.x) : half(b);
  };
}

/** A run of sections as strips side by side, each a run of its own two vertices a section, so the rise after rain lifts them all alike. */
export function waterStrips(run: readonly WaterSection[]): WaterStrip[][] {
  const count = run[0]?.offs.length ?? 0;
  const at = (half: number, off: number): number => half - Math.min(off, half * 0.85);
  const strip = (pick: (c: WaterSection) => Pick<WaterStrip, 'hn' | 'hs' | 'an' | 'as'>): WaterStrip[] => run.map((c) => ({ x: c.x, z: c.z, y: c.y, shade: c.shade, north: c.hn, south: c.hs, ...pick(c) }));
  const out: WaterStrip[][] = [];
  for (let i = 0; i + 1 < count; i++) {
    const shows = (list: number[], k: number): number => list[k] ?? 1;
    const off = (c: WaterSection, k: number): number => c.offs[k] ?? 0;
    out.push(strip((c) => ({ hn: at(c.hn, off(c, i)), hs: -at(c.hn, off(c, i + 1)), an: shows(c.n, i), as: shows(c.n, i + 1) })));
    out.push(strip((c) => ({ hn: -at(c.hs, off(c, i + 1)), hs: at(c.hs, off(c, i)), an: shows(c.s, i + 1), as: shows(c.s, i) })));
  }
  // And the two either side of the middle, which has a depth of its own: one strip from a bar's shelf to the far side drew the pool between them half clear.
  const last = (c: WaterSection): number => c.offs.at(-1) ?? 0;
  out.push(strip((c) => ({ hn: at(c.hn, last(c)), hs: 0, an: c.n.at(-1) ?? 1, as: c.mid })));
  out.push(strip((c) => ({ hn: 0, hs: at(c.hs, last(c)), an: c.mid, as: c.s.at(-1) ?? 1 })));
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
  const across = [-1, -0.6, -0.25, 0.1, 0.45, 0.7, 1]; // of the way out to each edge
  /** How much of it shows at `f` of the way across section `i`: gone at the sides and the ends, and broken up into drifts, so it has no outline of its own. */
  const shown = (i: number, f: number): number => {
    const c = run[i] ?? run[0];
    const z = c.z + f * (f < 0 ? n[i] ?? 0 : s[i] ?? 0);
    const drift = 0.5 + 0.3 * Math.sin(c.x * 1.1 + z * 2.3) + 0.2 * Math.sin(c.x * 2.7 - z * 1.7 + 1.1);
    return Math.min(1, (1 - Math.abs(f) ** 1.5) * c.a ** 2 * (0.45 + 1.2 * drift));
  };
  return across.slice(1).map((to, k) => run.map((c, i) => {
    const from = across[k] ?? -1;
    const at = (f: number): number => f * (f < 0 ? n[i] ?? 0 : s[i] ?? 0);
    return { ...c, hn: -at(from), hs: at(to), an: shown(i, from), as: shown(i, to) };
  }));
}
