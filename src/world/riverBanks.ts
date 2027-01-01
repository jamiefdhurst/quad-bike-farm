// The river's steep cut banks as they are drawn (#563). The ground is 1 m triangles, so a steep bank was a folded sheet that met the water in a saw's edge.
// A strip of earth under its turf is laid over each, as the brook has by the lane's bridge (brookEdge.ts): it comes up out of the water along one smooth line, just
// in front of the furthest tooth, and climbs the bank on its own even face to the lip. The ground itself, and what drives on it, is as it was. It narrows
// to nothing where the bank is not steep: the landings, the gravel bars and the drinking places. The heights are pure; `buildRiverBanks` draws them.

import * as THREE from 'three';
import { edgeGeometry, lift, settle, type EdgeRun } from './brookEdge.ts';
import { cutBankMaterial } from './kits/ground.ts';
import { STEEP, steepBank } from './riverWater.ts';
import type { Brook } from './brook.ts';

type Height = (x: number, z: number) => number;

/** Metres: a step along; how far along the bank its face is evened out, and its line; how far past the steep part it runs on; how long a stretch is drawn as one;
 * and how far past the farm bridge it begins. */
export const RIVER_BANKS = { step: 0.5, even: 1, curve: 1.5, past: 1.5, tile: 40, bridge: 3 } as const;
/** Its cross-section: metres out from its line, how far up the picture (kits/ground.ts, `cut`) each is, and the most it may stand over the ground, so that it
 * fills the hollows between the teeth by the water and buries no fence or plant up the bank. The first two are under the water. */
const ACROSS = [[-0.9, 0, 0], [-0.35, 0.1, 0], [0, 0.18, 0], [0.18, 0.27, 0.45], [0.42, 0.4, 0.32], [0.8, 0.56, 0.18], [1.25, 0.74, 0.08], [1.9, 0.98, 0.03]] as const;
/** Which of them is the waterline. */
export const BANK_LINE = 2;
const PICTURE = 5; // m of bank to a picture

const SAMPLE = 0.25; // m along the river between the places the drawn edge is found
const ease = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Each of a list evened out with those within `n` of it, the nearest most. */
const evened = (list: readonly number[], n: number): number[] => list.map((_, i) => {
  let [sum, all] = [0, 0];
  for (let k = Math.max(0, i - n); k <= Math.min(list.length - 1, i + n); k++) {
    const w = n + 1 - Math.abs(k - i);
    sum += w * (list[k] ?? 0);
    all += w;
  }
  return sum / all;
});
/** The most or the least (`pick`) of a list within `n` of each. */
const within = (list: readonly number[], n: number, pick: (...of: number[]) => number): number[] => list.map((_, i) => pick(...list.slice(Math.max(0, i - n), i + n + 1)));

/** m from the river's middle at x, its water at `level`, to where the drawn ground (`surface`) first stands out of its water on `side`. */
export function drawnShore(brook: Brook, surface: Height, x: number, side: number, level: number): number {
  const [z, far] = [brook.zAt(x), brook.halfAt(x) + 3];
  let r = 0.2;
  while (r < far && surface(x, z + side * r) < level) r += 0.04;
  return r;
}

/** The strips, both banks, a run for each steep stretch: sections of [x, y, z, how much of the strip there is, less than 1 only at its ends] from under the water to over the lip. `surface` is the ground as
 * it is drawn and `levelAt` the water's. */
export function riverBankRuns(brook: Brook, surface: Height, levelAt: (x: number) => number): EdgeRun[] {
  const [B, river] = [RIVER_BANKS, brook.river];
  if (!river) return [];
  const from = river.fromX + B.bridge;
  const n = Math.round((river.toX - from) / SAMPLE);
  const xs = Array.from({ length: n + 1 }, (_, i) => from + i * SAMPLE);
  const reach = Math.round(B.even / SAMPLE);
  const curve = Math.round(B.curve / SAMPLE);
  const runs: EdgeRun[] = [];
  for (const side of [-1, 1]) {
    const shore = xs.map((x) => drawnShore(brook, surface, x, side, levelAt(x)));
    const over = (x: number, r: number): number => surface(x, brook.zAt(x) + side * r) - levelAt(x);
    const raw = evened(xs.map((x, i) => steepBank(over(x, (shore[i] ?? 0) + STEEP.rise))), 3).map((s) => Math.min(1, s * 1.6)); // (a tooth itself may rise slowly behind its point)
    const steep = evened(within(raw, Math.round(B.past / SAMPLE) - 3, Math.max), 4);
    // Where the bank is not steep the line goes back to its own shore, as a landing's does, or, where a gravel bar's would draw it out into the river, stays with the bank.
    const own = shore.map((r, i) => {
      for (let k = 0; k <= curve * 2; k++) for (const j of [i - k, i + k]) if ((raw[j] ?? 0) > 0.3) return Math.max(r, shore[j] ?? r);
      return r;
    });
    // The nearest of the teeth round about, evened out no further than they were looked for, so it is never behind one.
    const curved = evened(within(own, curve, Math.min), curve).map((r) => r - 0.1);
    // It narrows to nothing at its ends, along the water, and somewhat where the river runs slantwise over the ground's squares: their teeth are deepest there, and it would stand over the foot of the stock fence.
    // It narrows to nothing at its ends, along the water, and somewhat where the river runs slantwise over the ground's squares: their teeth are deepest there, and it would stand over the foot of the stock fence.
    const whole = steep.map((s, i) => ease(0, 0.9, Math.min(s, i / 8, (n - i) / 8)));
    const wide = whole.map((w, i) => {
      const slant = brook.zAt((xs[i] ?? NaN) + 0.5) - brook.zAt((xs[i] ?? NaN) - 0.5);
      return (0.12 + 0.88 * w) / Math.hypot(1, slant);
    });
    const landing = evened(shore, 3);
    const line = curved.map((r, i) => Math.max(r, r + ((landing[i] ?? r) + 0.05 - r) * (1 - (whole[i] ?? 1)))); // and turns in with a landing's shore there
    // The bank's height so far out from that line, evened along the river, and never a shelf at the water where the drawn bank stands back.
    const faces = ACROSS.slice(BANK_LINE).map(([out]) => evened(xs.map((x, i) => Math.max(Math.min(0.3, out * 0.6) * (wide[i] ?? 1), over(x, (line[i] ?? 0) + out * (wide[i] ?? 1)))), reach));
    let run: EdgeRun = [];
    const close = (): void => {
      if (run.length > 3) {
        const made = run.map((section) => section.map(([, y = NaN]) => y));
        const clear = (x: number, z: number): number => surface(x, z) + 0.03;
        lift(run, clear, BANK_LINE + 1); // (but never at the waterline, which it would draw in and out)
        settle(run, made, clear, BANK_LINE + 1);
        for (const p of run.flat()) p[1] = (p[1] ?? NaN) - 0.4 * (1 - ease(0.1, 0.8, p[3] ?? 1)); // and the last of it goes down into the ground, so it stops on no edge
        runs.push(run);
      }
      run = [];
    };
    for (let i = 0; i <= n; i += Math.round(B.step / SAMPLE)) {
      const [x, shows] = [xs[i] ?? NaN, Math.min(steep[i] ?? 0, i / 6, (n - i) / 6)];
      if (shows < 0.02) {
        close();
        continue;
      }
      const [z, level, at] = [brook.zAt(x), levelAt(x), line[i] ?? NaN];
      // (Under the water it goes down with the bed, over it: in the shallows by a landing the old corner of the bank showed through as a pale sheet.)
      run.push(ACROSS.map(([full, , most], k) => {
        const out = full * (wide[i] ?? 1);
        const zz = z + side * (at + out);
        const y = k < BANK_LINE ? Math.min(level - 0.04, Math.max(level + full * 0.8, surface(x, zz) + 0.03)) : k === BANK_LINE ? level + 0.012 : Math.max(level + 0.03, Math.min(level + (faces[k - BANK_LINE]?.[i] ?? 0) + 0.02, surface(x, zz) + most));
        return [x, y, zz, whole[i] ?? 1];
      }));
    }
    close();
  }
  return runs;
}

/** The strips in stretches `RIVER_BANKS.tile` m long, both banks in one mesh, each with its tile for the draw distance. */
export function buildRiverBanks(brook: Brook, surface: Height, levelAt: (x: number) => number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'riverBanks';
  const runs = riverBankRuns(brook, surface, levelAt);
  const tiles = new Map<number, EdgeRun[]>();
  for (const run of runs) for (let i = 1, from = 0; i < run.length; i++) {
    const tile = Math.floor((run[i - 1]?.[0]?.[0] ?? 0) / RIVER_BANKS.tile);
    if (i < run.length - 1 && Math.floor((run[i]?.[0]?.[0] ?? 0) / RIVER_BANKS.tile) === tile) continue;
    tiles.set(tile, [...(tiles.get(tile) ?? []), run.slice(from, i + 1)]);
    from = i;
  }
  /** How far up the picture a point is, the turf hanging lower in some places than others, and none of it where the strip has narrowed to a landing's mud. */
  const up = (x: number, side: number, k: number, wide: number): number => {
    const v = ACROSS[k]?.[1] ?? 0;
    return Math.min(0.985, v + 0.09 * ease(0.2, 0.7, v) * (Math.sin(x * 0.83 + side * 2) + 0.6 * Math.sin(x * 2.1 + side))) * (0.5 + 0.5 * ease(0.2, 0.8, wide));
  };
  for (const cut of tiles.values()) {
    const geo = edgeGeometry(cut, ([x = NaN, , z = NaN, wide = 1], k) => {
      const side = z > brook.zAt(x) ? 1 : -1;
      const tone = (0.92 + 0.08 * Math.sin(x * 0.47) + 0.05 * Math.sin(x * 1.3)) * (0.7 + 0.3 * wide);
      return { uv: [x / PICTURE + side * 0.19, up(x, side, k, wide)], tone, shows: 1 };
    });
    const mesh = new THREE.Mesh(geo, cutBankMaterial());
    mesh.name = 'cutBank';
    mesh.receiveShadow = true;
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox ?? new THREE.Box3();
    mesh.userData.tile = { minX: min.x, maxX: max.x, minZ: min.z, maxZ: max.z };
    group.add(mesh);
  }
  return group;
}
