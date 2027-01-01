// Where the brook leaves the farm (#1534): at the A-road's verge it goes into a concrete pipe under the road, through a poured headwall across its
// channel as a highway's culvert has, with a screen of bars over the mouth to catch what floats down, a rail along its top over the drop, and stones and
// rushes where the banks close in on it. The ground's channel stops in the metre behind the wall (brook.ts `BROOK_PIPE`), so the culvert's concrete roof
// lies over that metre, level with the bank, back to the foot of the road's hedge. The pipe is real for as far as you can see in: it isn't painted on.
// Local to here `u` is along the wall (game z), `v` up, and the wall looks west, back up the brook.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BROOK_PIPE, type Brook } from './brook.ts';
import { enableShadows } from './assets.ts';
import { Parts } from './parts.ts';
import { streamFor } from './propStreams.ts';
import { paletteMaterial } from './kits/palette.ts';
import { fieldStoneMaterial, litFromAbove, plantMaterial, rockGeometry, rushModel, sedgeModel, tussockModel } from './kits/nature.ts';
import type { BuildContext } from './buildContext.ts';
import type { Random } from '../core/saveData.ts';
import { snowPlant } from './snowCoat.ts';

/** The headwall, metres: its face `out` west of the end of the brook's line and `thick` through, `half` its length, standing `up` over the higher bank; the coping `cap` high and `lip` proud. */
export const HEADWALL = { out: 1.7, thick: 0.3, half: 2.45, up: 0.2, cap: 0.13, lip: 0.05, rail: 1.05 } as const;

/** Where the headwall stands: its face's `x`, its middle's `z`, the water's `level`, the brook's `bed` and the wall's `top`, and the roof behind it as far as `back`. */
export interface PipeEnd { x: number; z: number; level: number; bed: number; top: number; back: number; roofAt(x: number, z: number): number }

/** The headwall's place, from the brook and the ground as the land lies (`naturalAt`, without the channel). */
export function pipeEnd(brook: Brook, naturalAt: (x: number, z: number) => number): PipeEnd {
  const end = brook.maxX;
  const z = brook.zAt(end - 1);
  const level = brook.levelAt(end - 1);
  const roofAt = (x: number, zz: number): number => naturalAt(x, zz) + 0.04;
  let bank = -Infinity;
  for (let u = -HEADWALL.half; u <= HEADWALL.half; u += 0.35) bank = Math.max(bank, naturalAt(end - HEADWALL.out, z + u), naturalAt(end, z + u));
  return { x: end - HEADWALL.out, z, level, bed: level - brook.waterDepthAt(end - 1), top: bank + HEADWALL.up, back: end + 0.12, roofAt };
}

/** The culvert's roof: a slab lying as the bank does from the wall back to the hedge's foot, with its edges let into the ground. */
function roof({ x, z, back, roofAt }: PipeEnd): THREE.BufferGeometry {
  const xs = [x + HEADWALL.thick - 0.02, x + 0.9, back];
  const us = Array.from({ length: 9 }, (_, i) => -HEADWALL.half + 0.02 + (i / 8) * (HEADWALL.half * 2 - 0.04));
  const pos: number[] = [];
  const quad = (...q: Array<readonly [number, number, number]>): void => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const p = q[k];
      if (!p) continue;
      pos.push(...p);
    }
  };
  const at = (px: number, u: number, down = 0): readonly [number, number, number] => [px, roofAt(px, z + u) - down, z + u];
  for (let j = 0; j + 1 < us.length; j++) {
    const [a, b] = [us[j] ?? 0, us[j + 1] ?? 0];
    for (let i = 0; i + 1 < xs.length; i++) {
      const [p, q] = [xs[i] ?? x, xs[i + 1] ?? back];
      quad(at(p, a), at(p, b), at(q, b), at(q, a));
    }
    quad(at(back, a), at(back, b), at(back, b, 0.3), at(back, a, 0.3));
  }
  for (let i = 0; i + 1 < xs.length; i++) {
    const [p, q] = [xs[i] ?? x, xs[i + 1] ?? back];
    const [n, s] = [us[0] ?? 0, us[us.length - 1] ?? 0];
    quad(at(q, n), at(q, n, 0.3), at(p, n, 0.3), at(p, n));
    quad(at(p, s), at(p, s, 0.3), at(q, s, 0.3), at(q, s));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** `geo`'s texture laid once over its height, so the damp at the foot of the concrete's tile is at the foot of the wall and nowhere up it: `u` and `v` from each point, the tile 1 across and 0 to 1 up. */
function laid(geo: THREE.BufferGeometry, at: (x: number, y: number, z: number) => readonly [number, number]): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) uv.set(at(pos.getX(i), pos.getY(i), pos.getZ(i)), i * 2);
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** A shape on the wall's face, `deep` through, turned to look west: `u` along z and `v` up. */
function upright(shape: THREE.Shape, deep: number, round = 24): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false, curveSegments: round }).rotateY(-Math.PI / 2);
}

/** The headwall, its pipe, its screen and its rail, in the palette's concrete, steel and iron. */
function wallParts(place: PipeEnd): THREE.Group {
  const { x, z, level, bed, top } = place;
  const W = HEADWALL;
  const R = BROOK_PIPE.radius;
  const eye = bed + R + 0.02; // the pipe's middle
  const parts = new Parts();
  const concrete = paletteMaterial('concrete', { colour: 0xc9c6b6, wear: 0.6 });
  const steel = paletteMaterial('galvanised', { wear: 0.4 });
  const iron = paletteMaterial('castIron', { wear: 0.6 });
  // The wall, a hole through it for the pipe.
  const face = new THREE.Shape([[-W.half, bed - 0.5], [W.half, bed - 0.5], [W.half, top], [-W.half, top]].map(([u = 0, v = 0]) => new THREE.Vector2(u, v)));
  face.holes.push(new THREE.Path().absarc(0, eye, R + 0.06, 0, Math.PI * 2, true));
  const foot = bed - 0.5;
  parts.add(concrete, laid(upright(face, W.thick), (px, py, pz) => [(pz + px) / (top - foot), 0.02 + 0.96 * (py - foot) / (top - foot)]), x + W.thick, 0, z);
  // Its coping, chamfered along both top edges, standing out over the face with a drip under it.
  const [a, b, c] = [-W.lip, W.thick + W.lip, 0.03];
  const cap = new THREE.Shape([[a, 0], [b, 0], [b, W.cap - c], [b - c, W.cap], [a + c, W.cap], [a, W.cap - c]].map(([u = 0, v = 0]) => new THREE.Vector2(u, v)));
  const coping = new THREE.ExtrudeGeometry(cap, { depth: W.half * 2 + 0.1, bevelEnabled: false });
  parts.add(concrete, laid(coping, (px, py, pz) => [pz / 1.7, 0.45 + px * 0.6 + py * 0.6]), x, top - 0.01, z - W.half - 0.05);
  parts.add(concrete, laid(roof(place), (px, py, pz) => [pz / 2, 0.42 + (px - x) * 0.25 - (py - top) * 0.1]));
  // The pipe: its collar standing out of the face, and its barrel in as far as the ground lets it, the dark of the road's middle beyond.
  const barrel = [[R + 0.11, -0.02], [R + 0.11, 0.07], [R + 0.095, 0.085], [R + 0.015, 0.085], [R, 0.07], [R, -0.3], [R, -0.68]].map(([r = 0, d = 0]) => new THREE.Vector2(r, d));
  parts.add(concrete, new THREE.LatheGeometry(barrel, 28), x, eye, z, 0, 0, Math.PI / 2);
  parts.add(paletteMaterial('castIron', { colour: 0x14150f, wear: 0 }), new THREE.CircleGeometry(R + 0.02, 24), x + 0.67, eye, z, 0, -Math.PI / 2);
  // The screen: upright bars leaning back on to the wall over the mouth, on two flats, bolted to it at the top.
  const [low, high] = [[x - 0.42, level - 0.28], [x - 0.07, eye + R + 0.24]] as const;
  const on = (k: number, u: number, off = 0): [number, number, number] => [low[0] + (high[0] - low[0]) * k - off, low[1] + (high[1] - low[1]) * k, z + u];
  for (let i = 0; i < 11; i++) parts.rod(iron, on(0, -0.65 + i * 0.13), on(1, -0.65 + i * 0.13), 0.011, 0.011, 5);
  for (const k of [0.42, 0.97]) parts.rod(iron, on(k, -0.71, -0.02), on(k, 0.71, -0.02), 0.017, 0.017, 6);
  for (const s of [-1, 1]) parts.rod(iron, on(0.97, s * 0.6, -0.02), [x + 0.02, on(0.97, 0)[1], z + s * 0.6], 0.016, 0.016, 6);
  // The rail over the drop: tube on three posts, their feet on plates on the coping.
  const cope = top - 0.01 + W.cap;
  const line = x + W.thick / 2;
  for (const u of [-W.half + 0.2, 0, W.half - 0.2]) {
    parts.rod(steel, [line, cope, z + u], [line, cope + W.rail, z + u], 0.024, 0.024, 8);
    parts.add(steel, new THREE.BoxGeometry(0.13, 0.012, 0.13), line, cope + 0.006, z + u);
    for (const h of [0.55, W.rail]) parts.add(steel, new THREE.CylinderGeometry(0.034, 0.034, 0.085, 8), line, cope + h - (h === W.rail ? 0.03 : 0), z + u);
  }
  for (const h of [0.55, W.rail]) parts.rod(steel, [line, cope + h, z - W.half + 0.12], [line, cope + h, z + W.half - 0.12], 0.024, 0.024, 8);
  const group = parts.build();
  for (const m of group.children) if (m instanceof THREE.Mesh && m.material === steel) m.castShadow = false;
  return group;
}

/** The stones washed down against the wall's foot either side of the pipe, sunk in the bank where it comes down to them. */
function stones(place: PipeEnd, heightAt: (x: number, z: number) => number, random: Random): THREE.BufferGeometry {
  const list = [[0.3, -1.05, 0.62], [0.75, -1.3, 0.5], [0.28, 1.1, 0.55], [0.85, 1.2, 0.66], [1.5, -1.25, 0.42], [1.3, 1.45, 0.36], [0.5, -1.65, 0.34]] as const;
  return mergeGeometries(list.map(([out, u, size], i) => {
    const [px, pz] = [place.x - out, place.z + u];
    const g = rockGeometry(random, 2, i % 3 ? 'boulder' : 'block').toNonIndexed().scale(size, size * 0.8, size).rotateY(random() * 6);
    g.computeBoundingBox();
    // Its middle goes down to the lowest ground under it, as the bridge's do, so the downhill side is bedded as well as the uphill.
    const lowest = Math.min(...[[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].map(([a = 0, b = 0]) => heightAt(px + a * size * 0.4, pz + b * size * 0.4)));
    g.translate(px, lowest - ((g.boundingBox?.min.y ?? 0) + (g.boundingBox?.max.y ?? 0)) / 2, pz);
    const col = g.getAttribute('color');
    for (let k = 0; k < col.count; k++) col.setXYZ(k, col.getX(k) * 0.72, col.getY(k) * 0.72, col.getZ(k) * 0.6); // damp
    return g;
  }));
}

/** What grows where no mower gets: rushes at the water's edge by the wall, rough grass along its ends and out of the roof's back edge. */
function growth(place: PipeEnd, heightAt: (x: number, z: number) => number, random: Random): THREE.BufferGeometry {
  const { x, z, back } = place;
  const H = HEADWALL.half;
  const spots: Array<readonly [THREE.BufferGeometry, number, number, number]> = [
    [rushModel(random), x - 0.9, z - 1.45, 1], [sedgeModel(random), x - 1.8, z + 1.35, 0.9], [rushModel(random), x - 2.6, z - 1.35, 0.85], [sedgeModel(random), x - 0.55, z + 1.75, 0.7],
    [tussockModel(random), x - 0.2, z - H - 0.15, 0.8], [tussockModel(random), x - 0.25, z + H + 0.1, 0.9], [tussockModel(random), x + 0.9, z - H - 0.12, 0.7],
    [tussockModel(random), back + 0.05, z - 1.5, 0.6], [tussockModel(random), back, z + 0.4, 0.7], [tussockModel(random), back + 0.08, z + 1.9, 0.6],
  ];
  return mergeGeometries(spots.map(([g, px, pz, s]) => {
    const geo = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name);
    return geo.scale(s, s, s).rotateY(random() * 6).translate(px, heightAt(px, pz) - 0.03, pz);
  }));
}

/** Builds the headwall where the brook goes under the A-road, with a collider for its wall and one for the roof behind it. `c` is the props context (props.ts). */
export function buildBrookPipe({ scene, heights, fixedBox }: Pick<BuildContext, 'scene' | 'heights' | 'fixedBox'>): void {
  const { brook, naturalAt, heightAt } = heights;
  if (!brook?.bridge) return;
  const random = streamFor('brookPipe');
  const place = pipeEnd(brook, naturalAt);
  const group = wallParts(place);
  group.name = 'brookPipe';
  enableShadows(group);
  const add = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material): void => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add('pipeStones', stones(place, heightAt, random), fieldStoneMaterial());
  add('pipeGrowth', growth(place, heightAt, random), snowPlant(litFromAbove(plantMaterial())));
  scene.add(group);
  const { x, z, bed, top, back, roofAt } = place;
  const high = top + HEADWALL.cap + HEADWALL.rail;
  fixedBox(x + HEADWALL.thick / 2, (high + bed - 0.4) / 2, z, HEADWALL.thick / 2 + 0.03, (high - bed + 0.4) / 2, HEADWALL.half);
  const lid = roofAt((x + back) / 2, z);
  fixedBox((x + HEADWALL.thick + back) / 2, (lid + bed) / 2, z, (back - x - HEADWALL.thick) / 2, (lid - bed) / 2, HEADWALL.half - 0.1);
}
