// The brook's wet edge by the lane's bridge (#1535). The water is a level strip and the ground beside it 1 m triangles, so where the bank is steep the two met in a
// saw's edge. A strip of wet mud is laid over the join on either side: it follows the drawn triangles up the bank, fading into them, and goes under
// the water along one smooth line, just inside the furthest tooth. The ground itself is as it was. The heights are pure; `buildBrookEdge` draws them.

import * as THREE from 'three';
import { GroundGrid } from './groundTiles.ts';
import { wetEarthMaterial } from './kits/ground.ts';
import { WATER_ORDER } from './kits/water.ts';
import type { Brook } from './brook.ts';

/** Metres: from how far out from the lane's middle to how far, a step along, how many times its line is smoothed, how far up the bank it fades out,
 * and how near the bridge its teeth are looked for: nearer, the ground comes up under the lane. */
export const BROOK_EDGE = { from: 4, to: 18, step: 0.5, passes: 6, up: 0.85, clear: 5 } as const;
/** Its cross-section: metres out from its line, metres over the drawn ground, or under the water for the first, and how much shows. */
const ACROSS = [[-0.22, -0.07, 1], [0, 0.012, 1], [0.14, 0.02, 1], [0.3, 0.02, 1], [0.5, 0.02, 0.9], [BROOK_EDGE.up, 0.015, 0]] as const;

/** One bank's strip, a run of cross-sections of [x, y, z, how much shows] from the water up. */
export type EdgeRun = number[][][];

/** Every triangle of a strip as it is drawn, from the `k`th row up, at a spread of places inside it: its corners, the row each is in, and the share each has of the place. */
function eachPlace(run: EdgeRun, from: number, at: (corners: number[][], rows: readonly number[], share: readonly number[]) => void): void {
  for (let i = 1; i < run.length; i++) for (let k = Math.max(2, from); k < (run[i]?.length ?? 0); k++) {
    const [a, b, c, d] = [run[i - 1]?.[k - 1], run[i - 1]?.[k], run[i]?.[k - 1], run[i]?.[k]];
    if (!a || !b || !c || !d) continue;
    for (const [corners, rows] of [[[a, b, c], [k - 1, k, k - 1]], [[d, c, b], [k, k - 1, k]]] as const) for (let u = 0; u <= 6; u++) for (let v = 0; u + v <= 6; v++) at([...corners], rows, [(6 - u - v) / 6, u / 6, v / 6]);
  }
}
/** What the strip lacks at such a place to stand clear of the ground: below 0 where it has height to spare. */
function lacking(corners: readonly number[][], share: readonly number[], surfaceAt: (x: number, z: number) => number): number {
  const [x = NaN, y = NaN, z = NaN] = [0, 1, 2].map((axis) => corners.reduce((t, p, n) => t + (p[axis] ?? NaN) * (share[n] ?? 0), 0));
  return surfaceAt(x, z) + 0.006 - y;
}

/** Raises the strip's points until none of the ground comes through between them: each triangle of it, as it is drawn, is looked at every few centimetres, and its corners
 * lifted by what it lacks there, the nearest most. The points before the `from`th of each section stay as they are, and close by
 * them it is let be: what those lack there, the next would have to be lifted several times over to make up. */
export function lift(run: EdgeRun, surfaceAt: (x: number, z: number) => number, from = 0): void {
  for (let pass = 0; pass < 6; pass++) eachPlace(run, from, (corners, rows, share) => {
    const lacks = lacking(corners, share, surfaceAt);
    if (lacks <= 0) return;
    const whole = share.reduce((t, w, n) => t + ((rows[n] ?? 0) < from ? 0 : w * w), 0);
    if (whole > 0.1) corners.forEach((p, n) => { if ((rows[n] ?? 0) >= from) p[1] = (p[1] ?? NaN) + (lacks * (share[n] ?? 0)) / whole; });
  });
}

/** Lets each point a strip was lifted at (`lift`) back down as far as the ground under its triangles allows, and never below where it was made, `was`: lifted one after another, they end higher than they need. */
export function settle(run: EdgeRun, was: readonly (readonly number[])[], surfaceAt: (x: number, z: number) => number, from = 0): void {
  for (let k = (was[0]?.length ?? 0) - 1; k >= from; k--) for (let i = 0; i < run.length; i++) {
    const p = run[i]?.[k];
    if (!p) continue;
    let spare = (p[1] ?? NaN) - (was[i]?.[k] ?? NaN);
    if (spare <= 0) continue;
    eachPlace(run.slice(Math.max(0, i - 1), i + 2).map((section) => section.slice(0, k + 2)), Math.max(from, k), (corners, _, share) => {
      const mine = share[corners.indexOf(p)] ?? 0;
      if (mine) spare = Math.min(spare, Math.max(0, -lacking(corners, share, surfaceAt)) / mine);
    });
    p[1] = (p[1] ?? NaN) - spare;
  }
}

/** The strips either side of the lane's middle `laneX`, both banks: four runs. */
export function brookEdgeRuns(brook: Brook, heightAt: (x: number, z: number) => number, laneX: number): EdgeRun[] {
  const E = BROOK_EDGE;
  const runs: EdgeRun[] = [];
  for (const s of [-1, 1]) {
    const [x0, x1] = [Math.min(laneX + s * E.from, laneX + s * E.to), Math.max(laneX + s * E.from, laneX + s * E.to)];
    const mid = Math.round(brook.zAt((x0 + x1) / 2));
    const grid = new GroundGrid({ minX: Math.floor(x0) - 3, maxX: Math.ceil(x1) + 3, minZ: mid - 14, maxZ: mid + 14 }, heightAt); // the triangles as terrain.ts draws them
    for (const side of [-1, 1]) {
      /** Where the drawn ground first stands out of the water. */
      const tooth = (at: number): number => {
        const x = s < 0 ? Math.min(at, laneX - E.clear) : Math.max(at, laneX + E.clear);
        const [z, level] = [brook.zAt(x), brook.levelAt(x)];
        let r = 0;
        while (r < 4 && grid.surfaceAt(x, z + side * r) < level) r += 0.04;
        return r;
      };
      const n = Math.round((x1 - x0) / E.step);
      const xs = Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n);
      // The furthest tooth within half a metre of each, smoothed along the bank.
      let line = xs.map((x) => Math.min(...[-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((dx) => tooth(x + dx))) - 0.1);
      for (let pass = 0; pass < E.passes; pass++) line = line.map((r, i) => ((line[i - 1] ?? r) + 2 * r + (line[i + 1] ?? r)) / 4);
      const run: EdgeRun = xs.map((x, i) => {
        const [z, level] = [brook.zAt(x), brook.levelAt(x)];
        // Away to nothing over 2 m at its far end and half a metre by the bridge's foot, where it draws back up the bank to be off the water.
        const [far, near] = s < 0 ? [i, n - i] : [n - i, i];
        const end = Math.min(1, far / 4, near);
        const at = (line[i] ?? NaN) * end + (tooth(x) + 0.3) * (1 - end);
        return ACROSS.map(([out, over, shows], k) => {
          const zz = z + side * (at + out);
          // Over the highest of the ground just along the bank: between two sections the strip runs straight, and the triangles don't.
          // Not nearer the lane than its own end, where the ground climbs to the road.
          const ground = Math.max(...[-0.25, 0, 0.25].map((dx) => (s < 0 ? Math.min(x + dx, x1) : Math.max(x + dx, x0))).map((to) => grid.surfaceAt(to, zz + brook.zAt(to) - z)));
          const y = k ? Math.max(level, ground) + over : level + over;
          return [x, y, zz, shows * end];
        });
      });
      lift(run, (x, z) => grid.surfaceAt(x, z));
      runs.push(run);
    }
  }
  return runs;
}

/** Runs as one geometry, lit smoothly along each: `look` is how a point, the `k`th of its section up from the water, is painted, how light it is and how much of it shows. */
export function edgeGeometry(runs: readonly EdgeRun[], look: (point: readonly number[], k: number) => { uv: [number, number], tone: number, shows: number }): THREE.BufferGeometry {
  const [position, uv, colour, index]: number[][] = [[], [], [], []];
  for (const run of runs) {
    const first = position.length / 3;
    const wide = run[0]?.length ?? 0;
    const turned = (run[0]?.[1]?.[2] ?? 0) > (run[0]?.[0]?.[2] ?? 0); // up the south bank or the north, so its faces look up on both
    run.forEach((section, i) => section.forEach((point, k) => {
      const { uv: at, tone, shows } = look(point, k);
      position.push(...point.slice(0, 3));
      uv.push(...at);
      colour.push(tone, tone, tone, shows);
      if (!i || !k) return;
      const [a, b, c, d] = [first + (i - 1) * wide + k - 1, first + (i - 1) * wide + k, first + i * wide + k - 1, first + i * wide + k];
      index.push(...(turned ? [a, b, c, c, b, d] : [a, c, b, b, c, d]));
    }));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** The strips as one mesh, a tile of its own for the draw distance to cut off. */
export function buildBrookEdge(brook: Brook, heightAt: (x: number, z: number) => number, laneX: number): THREE.Group {
  const geo = edgeGeometry(brookEdgeRuns(brook, heightAt, laneX), ([x = NaN, , z = NaN, shows = NaN], k) => ({ uv: [x, z], tone: 0.6 + 0.08 * k, shows })); // darkest at the water
  const mesh = new THREE.Mesh(geo, wetEarthMaterial());
  mesh.receiveShadow = true;
  mesh.renderOrder = WATER_ORDER.onBed; // before the water, which it hides where it stands over it
  const z = brook.zAt(laneX);
  mesh.userData.tile = { minX: laneX - BROOK_EDGE.to, maxX: laneX + BROOK_EDGE.to, minZ: z - 8, maxZ: z + 8 };
  const group = new THREE.Group();
  group.name = 'brookWetEdge';
  group.add(mesh);
  return group;
}
