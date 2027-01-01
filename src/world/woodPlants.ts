// The wood's low plants (#561, folded into #683): the Fern Trail's ferns and brambles and the thorn and bramble edge at the wood's hedges. Each leaf is a
// textured card (a fern frond with its pinnae and midrib, a toothed bramble leaf with veins, alpha-tested) tinted by vertex colours, so one grey-green leaf
// painting serves every colour: in summer a green that varies leaf to leaf and lightens to the young tips, in autumn a plant that goes green at the heart
// and yellow, orange and brown out along its canes and fronds, not one russet. Both are instanced by the caller; the triangles in a plant are capped.

import * as THREE from 'three';
import { canvasTexture } from './outbuildingProps.ts';
import type { Random } from '../core/saveData.ts';

/** Triangles in one fern and in one bramble clump, at most (a test holds them to it: there are thousands along the trail and the edge). */
export const FERN_TRIANGLES = 130;
export const BRAMBLE_TRIANGLES = 150;

/** A colour as [r, g, b], each 0..1. */
export type Rgb = [number, number, number];

/** A point as [x, y, z]. */
type Vec3 = readonly number[];

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * The colour of a leaf at `t` (0 at the plant's heart, 1 at its tip) of a plant that is `turn` (0 green .. 1 well on) through its autumn, as [r, g, b] in
 * the working colour space. Summer is a green that varies from leaf to leaf (`random`) and lightens a little with `t`. Autumn mixes each leaf towards a
 * yellow, an orange or a brown (its own, from `random`) by how far the plant has turned and how far out the leaf is, so a plant is green, yellow, orange and brown at once.
 */
export function leafColour(random: Random, autumn: boolean, t: number, turn = 0): Rgb {
  const green = new THREE.Color().setHSL(0.24 + random() * 0.07, 0.4 + random() * 0.18, 0.2 + t * 0.07 + random() * 0.1);
  if (!autumn) return [green.r, green.g, green.b];
  const pick = random();
  const rust = pick < 0.4 ? new THREE.Color().setHSL(0.13 + random() * 0.03, 0.7, 0.4 + random() * 0.08) // yellow
    : pick < 0.75 ? new THREE.Color().setHSL(0.06 + random() * 0.03, 0.75, 0.36 + random() * 0.06) // orange
      : new THREE.Color().setHSL(0.07 + random() * 0.02, 0.45, 0.22 + random() * 0.06); // brown
  const k = clamp01(turn * 0.8 + (t - 0.4) * 0.9 + (random() - 0.5) * 0.35);
  green.lerp(rust, k);
  return [green.r, green.g, green.b];
}

/** A fern frond, 128 by 256: a midrib and pairs of pinnae along it that shorten to the tip, in light greys for the vertex colours to tint, clear between. */
export function fernTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgb(255,255,255)';
    ctx.fillRect(0, 0, 6, 6); // an opaque patch, for the canes and stems of the plants sharing a texture
    ctx.strokeStyle = 'rgb(150,150,140)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w / 2, h);
    ctx.lineTo(w / 2, 6);
    ctx.stroke();
    for (let y = h - 6; y > 14; y -= 9) {
      const t = 1 - y / h;
      const len = (w / 2 - 6) * (1 - 0.72 * t ** 1.3) * (0.9 + random() * 0.2);
      const wide = 7 * (1 - t * 0.55);
      for (const side of [-1, 1]) {
        const tipX = w / 2 + side * len;
        const tipY = y - len * 0.45;
        const lum = 205 + random() * 40;
        ctx.fillStyle = `rgb(${lum},${lum},${lum - 8})`;
        ctx.beginPath();
        ctx.moveTo(w / 2, y);
        ctx.quadraticCurveTo(w / 2 + side * len * 0.55, y - wide, tipX, tipY);
        ctx.quadraticCurveTo(w / 2 + side * len * 0.5, y + wide * 0.5, w / 2, y + 3);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,120,110,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(w / 2, y);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }
    }
  });
}

/** A bramble leaf, 128 square: a toothed oval with its midrib and side veins, base at the bottom middle, in greys for the tint, clear round it; an opaque patch for the canes. */
export function brambleLeafTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgb(255,255,255)';
    ctx.fillRect(0, 0, 6, 6);
    const cx = w / 2;
    ctx.beginPath();
    const teeth = 26;
    for (let i = 0; i <= teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const rx = 52 + (i % 2) * 6;
      const ry = 56 + (i % 2) * 6;
      const x = cx + Math.cos(a) * rx * (1 - 0.1 * Math.sin(a));
      const y = h / 2 - Math.sin(a) * ry;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, 'rgb(190,190,180)');
    g.addColorStop(1, 'rgb(245,245,238)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,110,100,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, h - 6);
    ctx.lineTo(cx, 8);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (let y = h - 26; y > 24; y -= 16) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(cx + side * (34 - (h - y) * 0.12), y - 20 - random() * 4);
        ctx.stroke();
      }
    }
  });
}

/** The leaf material: lit, alpha-tested, double-sided (the back of a leaf takes the light the other way, so its underside is darker), tinted by the geometry's vertex colours. */
export function plantMaterial(map: THREE.Texture): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
}

/** A BufferGeometry from flat arrays; every normal points up, so a plant is lit from above as the ground it stands in is. */
function finish(pos: number[], uv: number[], colors: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geo;
}

/**
 * A fern: `fronds` fronds arching out from the crown, each a curved strip of four segments (eight triangles, seen from both sides by the material) with the
 * fern texture across it, so it shows its pinnae. A plant `turn` (0..1) through its autumn: its fronds turn from their tips in, each its own colour.
 */
export function fernGeometry(
  random: Random,
  { autumn = false, turn = 0, fronds = 13, length = 0.8, width = 0.11, droop = 0.8 }: { autumn?: boolean, turn?: number, fronds?: number, length?: number, width?: number, droop?: number } = {},
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const colors: number[] = [];
  for (let f = 0; f < fronds; f++) {
    const yaw = (f / fronds) * Math.PI * 2 + random() * 0.8;
    const lean = 0.5 + random() * 0.5;
    const len = length * (0.75 + random() * 0.5);
    const segs = 4;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const out = len * t * lean;
      const up = len * (t * (1 - lean * 0.3) - droop * t * t);
      pts.push({ x: Math.cos(yaw) * out, y: up, z: Math.sin(yaw) * out, sx: -Math.sin(yaw) * width, sz: Math.cos(yaw) * width, t });
    }
    const frondTurn = clamp01(turn + (random() - 0.5) * 0.5);
    const tint = pts.map((p) => leafColour(random, autumn, p.t, frondTurn));
    for (let i = 0; i < segs; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const v = [
        { x: a.x - a.sx, y: a.y, z: a.z - a.sz, u: 0, t: a.t, c: tint[i] },
        { x: a.x + a.sx, y: a.y, z: a.z + a.sz, u: 1, t: a.t, c: tint[i] },
        { x: b.x + b.sx, y: b.y, z: b.z + b.sz, u: 1, t: b.t, c: tint[i + 1] },
        { x: b.x - b.sx, y: b.y, z: b.z - b.sz, u: 0, t: b.t, c: tint[i + 1] },
      ];
      for (const tri of [[0, 1, 2], [0, 2, 3]]) {
        for (const k of tri) {
          const q = v[k];
          pos.push(q.x, q.y, q.z);
          uv.push(q.u, 0.03 + q.t * 0.97);
          colors.push(...q.c);
        }
      }
    }
  }
  return finish(pos, uv, colors);
}

/**
 * A clump of arching bramble canes, a metre or so high: dark red-brown canes and, on each side of the cane, a leaf card with the bramble leaf's veins and teeth,
 * its colour its own and turning with the plant's autumn (`turn`), more out along the cane. The canes are the texture's opaque patch, brown by vertex colour.
 */
export function brambleGeometry(random: Random, { autumn = false, turn = 0 }: { autumn?: boolean, turn?: number } = {}): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const colors: number[] = [];
  const stem = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, col: readonly number[]): void => {
    for (const tri of [[a, b, c], [a, c, d]]) {
      for (const v of tri) {
        pos.push(...v);
        uv.push(0.02, 0.02);
        colors.push(...col);
      }
    }
  };
  const leaf = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, col: readonly number[]): void => {
    const uvs = [[0.5, 0.02], [0.02, 0.5], [0.5, 0.98], [0.98, 0.5]];
    for (const tri of [[0, 1, 2], [0, 2, 3]]) {
      for (const k of tri) {
        pos.push(...[a, b, c, d][k]);
        uv.push(...uvs[k]);
        colors.push(...col);
      }
    }
  };
  for (let k = 0; k < 5; k++) {
    const yaw = (k / 5) * Math.PI * 2 + random() * 0.6;
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const reach = 0.6 + random() * 0.5;
    const rise = 0.45 + random() * 0.35;
    const caneTurn = clamp01(turn + (random() - 0.5) * 0.5);
    let prev = null;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const p = [dx * reach * t, rise * Math.sin(t * Math.PI * 0.8) - t * t * 0.25, dz * reach * t];
      if (prev) {
        const w = 0.016 * (1 - t * 0.5);
        stem([prev[0] - dz * w, prev[1], prev[2] + dx * w], [prev[0] + dz * w, prev[1], prev[2] - dx * w], [p[0] + dz * w, p[1], p[2] - dx * w], [p[0] - dz * w, p[1], p[2] + dx * w], [0.2 + random() * 0.08, 0.1, 0.07]);
        if (i > 1) {
          for (const side of [-1, 1]) {
            const lx = p[0] - dz * side * 0.1;
            const lz = p[2] + dx * side * 0.1;
            const s = 0.12 + random() * 0.05;
            leaf([p[0], p[1], p[2]], [lx - dx * s, p[1] + 0.02, lz - dz * s], [lx + dz * s * 0.3, p[1] + 0.05, lz - dx * s * 0.3 + 0.0], [lx + dx * s, p[1] + 0.02, lz + dz * s], leafColour(random, autumn, t, caneTurn));
          }
        }
      }
      prev = p;
    }
  }
  return finish(pos, uv, colors);
}

/** Where the hawthorn's bark and its two leafy twigs are across `hawthornTexture`, each a share of its width, kept off its neighbours. */
export const HAWTHORN_PAGE = { bark: { u0: 0.004, u1: 0.105 }, sprays: [[0.125, 0.555], [0.565, 0.995]] } as const;

/**
 * A hawthorn's bark and two of its twigs (#1569), 1024 by 512, in their own colours, clear round the twigs. The bark, down the left: grey-brown plates in long narrow
 * strips that wander and part, orange-brown in the cracks. The twigs: crooked, with side shoots all up them, thorns, and crowded tufts of small glossy leaves cut
 * into lobes, darker at the back and lighter in front; with `haws`, bunches of red haws on their stalks. For landmarkProps.ts `hawthornModel`.
 */
export function hawthornTexture(random: Random, { haws = false }: { haws?: boolean } = {}): THREE.CanvasTexture {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const between = (a: number, b: number): number => a + (b - a) * random();
    // The bark.
    const wide = 0.11 * w;
    ctx.fillStyle = 'rgb(106,91,76)';
    ctx.fillRect(0, 0, wide, h);
    for (let i = 0; i < 46; i++) {
      const x0 = between(0, wide);
      const y0 = between(-60, h);
      const long = between(70, 230);
      const half = between(2.5, 6.5);
      const wander = between(-7, 7);
      const g = between(0.82, 1.22);
      const strip = (grow: number, fill: string): void => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + half + grow, y0 + long * 0.3, x0 + wander + half + grow, y0 + long * 0.6);
        ctx.quadraticCurveTo(x0 + wander + half * 0.6, y0 + long * 0.85, x0 + wander, y0 + long);
        ctx.quadraticCurveTo(x0 + wander - half - grow, y0 + long * 0.75, x0 + wander * 0.5 - half - grow, y0 + long * 0.45);
        ctx.quadraticCurveTo(x0 - half - grow, y0 + long * 0.15, x0, y0);
        ctx.fill();
      };
      strip(2.2, random() < 0.3 ? 'rgb(124,88,60)' : 'rgb(74,61,50)'); // the crack round it
      strip(0, `rgb(${Math.round(122 * g)},${Math.round(110 * g)},${Math.round(95 * g)})`);
      strip(-1.6, `rgba(${Math.round(144 * g)},${Math.round(133 * g)},${Math.round(117 * g)},0.5)`);
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = random() < 0.5 ? 'rgba(150,158,120,0.5)' : 'rgba(44,36,30,0.5)'; // lichen, and pits
      ctx.fillRect(between(0, wide - 3), between(0, h), between(1, 4), between(1, 5));
    }
    // A hawthorn leaf from its stalk at (x, y): a wedge cut into five lobes, its rib and the light on one half of it.
    const half = [[0.05, 0], [0.1, 0.2], [0.44, 0.34], [0.2, 0.46], [0.46, 0.64], [0.2, 0.72], [0.24, 0.9], [0, 1]] as const;
    const leaf = (x: number, y: number, len: number, a: number, light: number): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      const side = (s: number, fill: string): void => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (const [px, py] of half) ctx.lineTo(px * len * s, -py * len);
        ctx.fill();
      };
      const tone = (k: number): string => `rgb(${Math.round(70 * k)},${Math.round(98 * k)},${Math.round(44 * k)})`;
      side(1, tone(light));
      side(-1, tone(light * 1.2));
      ctx.strokeStyle = tone(light * 1.55);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, len * 0.12);
      ctx.lineTo(0, -len * 0.85);
      ctx.stroke();
      ctx.restore();
    };
    const twig = (x0: number, y0: number, x1: number, y1: number, thick: number): void => {
      ctx.strokeStyle = 'rgb(78,62,48)';
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    for (const [u0, u1] of HAWTHORN_PAGE.sprays) {
      const [left, right] = [u0 * w + 26, u1 * w - 26];
      const inside = (x: number): number => Math.max(left, Math.min(right, x));
      const tufts: Array<[number, number]> = [];
      let [x, y] = [(left + right) / 2, h];
      for (let i = 0; i < 9; i++) { // the twig, a little crooked at every shoot, and its shoots to one side and the other
        const [nx, ny] = [inside(x + between(-22, 22)), y - 50];
        twig(x, y, nx, ny, 9 - i * 0.8);
        const way = i % 2 ? 1 : -1;
        const long = between(95, 185) * (i < 2 ? 0.8 : 1.1 - i * 0.06);
        const [ex, ey] = [inside(nx + way * long), Math.max(34, ny - long * between(0.25, 0.7))];
        twig(nx, ny, ex, ey, 4);
        twig(nx, ny, nx - way * between(14, 24), ny - between(8, 18), 2); // a thorn
        for (const t of [0.3, 0.52, 0.76, 1]) tufts.push([nx + (ex - nx) * t, ny + (ey - ny) * t]);
        tufts.push([nx, Math.max(34, ny)]);
        [x, y] = [nx, ny];
      }
      for (const [count, light] of [[15, 0.62], [13, 0.9], [9, 1.16]] as const) { // the leaves at the back, then those over them
        for (const [tx, ty] of tufts) {
          for (let k = 0; k < count; k++) leaf(inside(tx + between(-15, 15)), Math.max(34, Math.min(h - 8, ty + between(-15, 15))), between(12, 18), between(-2.3, 2.3), light * between(0.86, 1.14));
        }
      }
      if (!haws) continue;
      for (let i = 0; i < 10; i++) {
        const [tx = left, ty = h / 2] = tufts[Math.floor(random() * tufts.length)] ?? [];
        for (let k = 0; k < 5; k++) {
          const [hx, hy] = [inside(tx + between(-10, 10)), Math.min(h - 10, ty + between(10, 24))];
          twig(tx, ty, hx, hy, 1.4);
          ctx.fillStyle = 'rgb(138,22,20)';
          ctx.beginPath();
          ctx.arc(hx, hy, 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgb(214,92,74)';
          ctx.fillRect(hx - 3, hy - 3, 2, 2);
        }
      }
    }
  });
}

/** The middles of a clump's `count` cards over a dome, as ways out from its foot: round and up it by the golden angle, so no side of it is left thin. `lowest` below 0 carries it under the ground, which falls away on one side by the lip. */
function domeWays(random: Random, count: number, lowest: number): THREE.Vector3[] {
  return Array.from({ length: count }, (_, i) => {
    const up = lowest + (1 - lowest) * ((i + random() * 0.7) / count);
    const a = i * 2.4 + random() * 0.6;
    const out = Math.sqrt(1 - up * up);
    return new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out);
  });
}

/** A card of a bush from `foot` along `along`, `face` the way it looks, as two triangles with v 0 at its foot, lit as the round bush about `heart` is. */
function bushCard(out: { pos: number[], uv: number[], nrm: number[], col: number[] }, foot: THREE.Vector3, along: THREE.Vector3, face: THREE.Vector3, len: number, wide: number, [u0, u1]: readonly [number, number], shade: Rgb, heart: number): void {
  const side = new THREE.Vector3().crossVectors(face, along).normalize().multiplyScalar(wide / 2);
  const p = new THREE.Vector3();
  for (const [x, t] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const) {
    p.copy(foot).addScaledVector(along, len * t).addScaledVector(side, x);
    out.pos.push(p.x, p.y, p.z);
    p.y -= heart;
    p.normalize().setY(p.y * 0.8 + 0.5).normalize();
    out.nrm.push(p.x, p.y, p.z);
    out.uv.push(x < 0 ? u0 : u1, 0.01 + 0.98 * t);
    out.col.push(...shade);
  }
}

function bushGeometry(b: { pos: number[], uv: number[], nrm: number[], col: number[] }): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  return geo;
}

/** Triangles in one gorse bush, at most (#1004): the pit's field has a hundred or so of them. */
export const GORSE_TRIANGLES = 200;
/** Of its sprays, how many stand upright round its foot, deep in the ground, so there is no gap under it on a slope (#1569). */
const GORSE_SKIRT = 14;

/**
 * Gorse, 512 by 256 (#1004, painted again in #1569), in its own colours, clear between: two sprays side by side, each several stiff shoots from one foot bristling
 * with spines from end to end, the left one in flower (yellow pea flowers crowded up its shoots), the right one not.
 */
export function gorseTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const between = (a: number, b: number): number => a + (b - a) * random();
    for (const [x0, flowers] of [[0, true], [w / 2, false]] as const) {
      const inside = (x: number): number => Math.max(x0 + 6, Math.min(x0 + w / 2 - 6, x));
      const mid = x0 + w / 4;
      const shoots = Array.from({ length: 9 }, (_, i) => {
        const lean = (i - 4) / 4 + between(-0.1, 0.1);
        return { lean, long: h * (0.97 - Math.abs(lean) * 0.22) * between(0.86, 1) };
      });
      const at = (s: { lean: number, long: number }, t: number): [number, number] => [mid + s.lean * (16 + 88 * t ** 0.8), h - s.long * t];
      for (const layer of [0, 1]) {
        for (const s of shoots) {
          for (let i = 0; i < 120; i++) { // the spines: short and stiff, all the way up, each shoot a bottle brush of them
            const t = between(0.02, 0.97);
            const [x, y] = at(s, t);
            const a = -Math.PI / 2 + s.lean * 0.5 + between(-1.25, 1.25);
            const len = between(9, 20) * (1.1 - t * 0.5);
            const g = layer ? between(0.95, 1.45) : between(0.5, 0.8);
            ctx.strokeStyle = `rgb(${Math.round(62 * g)},${Math.round(88 * g)},${Math.round(42 * g)})`;
            ctx.lineWidth = between(1.2, 2.6);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(inside(x + Math.cos(a) * len), Math.max(3, y + Math.sin(a) * len));
            ctx.stroke();
          }
        }
      }
      if (!flowers) continue;
      for (const s of shoots) {
        for (let i = 0; i < 17; i++) {
          const [x, y] = at(s, between(0.34, 0.93));
          for (let k = 0; k < 3; k++) {
            ctx.fillStyle = ['rgb(188,134,18)', 'rgb(232,186,28)', 'rgb(246,210,52)'][k] ?? '';
            ctx.beginPath();
            ctx.ellipse(inside(x + between(-6, 6)), Math.max(6, y + between(-4, 4) - k), between(2.6, 4.4), between(2, 3.2), between(0, Math.PI), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  });
}

/**
 * A gorse bush (#1004, built again in #1569), about a metre and a half across and a metre high at scale 1: a dense dome of spiny sprays, each with its foot down in
 * the bush and its shoots standing up and out of it, `flowering` of them in flower and most of those on top. Its foot at the origin. For the pit's field, and
 * anywhere rough ground has gone to gorse. Its texture is `gorseTexture`.
 */
export function gorseBushGeometry(random: Random, { sprays = 96, flowering = 0.45 }: { sprays?: number, flowering?: number } = {}): THREE.BufferGeometry {
  const out = { pos: [], uv: [], nrm: [], col: [] };
  for (const way of domeWays(random, sprays - GORSE_SKIRT, -0.05)) {
    const level = way.clone().setY(0).normalize();
    const along = new THREE.Vector3(0, 0.75, 0).addScaledVector(level, 0.25 + 0.6 * (1 - way.y)).add(new THREE.Vector3(random() - 0.5, 0, random() - 0.5).multiplyScalar(0.7)).normalize();
    const face = way.clone().add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.9));
    face.addScaledVector(along, -face.dot(along)).normalize();
    const long = 0.4 + random() * 0.18;
    const tip = new THREE.Vector3(way.x * 0.72, way.y * 1.07 - 0.1, way.z * 0.72).multiplyScalar(0.84 + random() * 0.2);
    const foot = tip.addScaledVector(along, -long * 0.86);
    foot.y = Math.max(-0.35, foot.y); // well down in the ground, which falls away under it by the lip
    const k = (0.72 + 0.3 * way.y) * (0.88 + random() * 0.24);
    bushCard(out, foot, along, face, long, long * 1.05, random() < flowering * (0.5 + way.y) ? [0.005, 0.495] : [0.505, 0.995], [k, k, k * 0.95], 0.2);
  }
  for (let i = 0; i < GORSE_SKIRT; i++) {
    const a = ((i + random() * 0.4) / GORSE_SKIRT) * Math.PI * 2;
    const away = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const k = 0.66 + random() * 0.16;
    bushCard(out, away.clone().multiplyScalar(0.5 + random() * 0.1).setY(-0.32), new THREE.Vector3(0, 1, 0).addScaledVector(away, 0.3).normalize(), away, 0.8, 0.6, i % 4 ? [0.505, 0.995] : [0.005, 0.495], [k, k, k * 0.95], 0.2);
  }
  return bushGeometry(out);
}

/** Triangles in one of the pit's bramble bushes, at most (#1569): it has forty in its field and some round each relic. */
export const BRAMBLE_BUSH_TRIANGLES = 280;

/**
 * Bramble, 512 by 256 (#1569), in its own colours, clear between: on the left a length of arching cane, purple-red and thorny, with its leaves out to both sides,
 * each of three or five toothed leaflets on a stalk; on the right a spray of the same leaves crowded together, for filling the bush between its canes.
 */
export function brambleSprayTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const between = (a: number, b: number): number => a + (b - a) * random();
    const line = (x0: number, y0: number, x1: number, y1: number, wide: number, fill: string): void => {
      ctx.strokeStyle = fill;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    const leaflet = (x: number, y: number, len: number, a: number, light: number): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      const tone = (k: number): string => `rgb(${Math.round(60 * k)},${Math.round(92 * k)},${Math.round(42 * k)})`;
      for (const s of [1, -1]) {
        ctx.fillStyle = tone(s > 0 ? light : light * 1.18);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let i = 1; i <= 14; i++) { // its edge, toothed
          const t = i / 14;
          ctx.lineTo(s * len * 0.31 * Math.sin(Math.PI * t ** 0.8) * (i % 2 ? 1.1 : 0.9), -len * t);
        }
        ctx.fill();
      }
      for (let i = 1; i < 5; i++) for (const s of [1, -1]) line(0, -len * i * 0.17, s * len * 0.24, -len * (i * 0.17 + 0.16), 0.8, tone(light * 0.72));
      line(0, 0, 0, -len * 0.92, 1.3, tone(light * 1.5));
      ctx.restore();
    };
    /** A leaf of three or five leaflets, its stalk from (x, y) out along `a` (0 up). */
    const leaf = (x: number, y: number, a: number, len: number, light: number): void => {
      const [ex, ey] = [x + Math.sin(a) * len * 0.5, y - Math.cos(a) * len * 0.5];
      line(x, y, ex, ey, 2, 'rgb(104,84,58)');
      const fan = random() < 0.55 ? [-1.15, 1.15, 0] : [-1.9, 1.9, -0.95, 0.95, 0];
      for (const f of fan) leaflet(ex, ey, len * (f ? 0.72 : 0.95), a + f, light * between(0.84, 1.16));
    };
    const mid = w / 4;
    for (const light of [0.72, 1.1]) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) leaf(mid, h - 6 - i * 27 - (s > 0 ? 13 : 0) + between(-7, 7), s * between(0.6, 1.9), between(28, 50), light * between(0.9, 1.1));
    line(mid, h, mid, 0, 6, 'rgb(92,46,44)');
    line(mid - 1.5, h, mid - 1.5, 0, 2, 'rgb(136,78,66)');
    for (let y = 6; y < h; y += 13) { const s = y % 2 ? 1 : -1; line(mid, y, mid + s * 9, y + 5, 2, 'rgb(150,96,74)'); } // thorns
    const fill = (3 * w) / 4;
    for (const light of [0.62, 0.9, 1.16]) {
      for (let i = 0; i < 38; i++) {
        const [x, y] = [fill + between(-82, 82), h * between(0.2, 0.94)];
        leaf(x, y, (x - fill) / 70 + between(-0.5, 0.5), between(25, 35), light * between(0.9, 1.1));
      }
    }
  });
}

/**
 * A bramble bush (#1569) for waste ground, a metre and a half across and two thirds of a metre high at scale 1: a mound of leaves with five long canes out of it,
 * each arching over to touch the ground where it would root. `brambleGeometry` is the thin trail's-edge one. Its foot at the origin; its texture is `brambleSprayTexture`.
 */
export function brambleBushGeometry(random: Random): THREE.BufferGeometry {
  const out = { pos: [], uv: [], nrm: [], col: [] };
  for (const way of domeWays(random, 78, -0.3)) {
    const face = way.clone().add(new THREE.Vector3(random() - 0.5, random() - 0.3, random() - 0.5).multiplyScalar(0.8)).normalize();
    const along = new THREE.Vector3(random() - 0.5, 0.7, random() - 0.5);
    along.addScaledVector(face, -along.dot(face)).normalize();
    const long = 0.42 + random() * 0.14;
    const foot = new THREE.Vector3(way.x * 0.68, way.y * 0.66 - 0.1, way.z * 0.68).multiplyScalar(0.8 + random() * 0.25).addScaledVector(along, -long * 0.5);
    foot.y = Math.max(-0.4, foot.y);
    const k = (0.68 + 0.36 * way.y) * (0.88 + random() * 0.24);
    bushCard(out, foot, along, face, long, long, [0.505, 0.995], [k, k, k], 0);
  }
  const canes = 5;
  for (let i = 0; i < canes; i++) {
    const a = i * 2.4 + random() * 1.1;
    const reach = 0.5 + random() * 0.6;
    const rise = 0.3 + random() * 0.26;
    const turn = a + (random() - 0.5) * 0.8; // it swings round a little as it goes out
    const at = (t: number): THREE.Vector3 => {
      const way = a + (turn - a) * t;
      return new THREE.Vector3(Math.cos(way) * (0.1 + reach * t), 0.1 + rise * 4.2 * t * (1 - t) + rise * 0.25 * (1 - t) - 0.3 * t, Math.sin(way) * (0.1 + reach * t));
    };
    const roll = (random() - 0.5) * 2; // some lie flat over the bush and some stand on edge, so they are seen from beside it too
    const shade = 0.88 + random() * 0.26;
    for (let j = 0; j < 6; j++) {
      const [p, q] = [at(0.1 + j * 0.16), at(0.1 + (j + 1) * 0.16)];
      const along = q.clone().sub(p);
      const len = along.length();
      along.normalize();
      const across = new THREE.Vector3(-along.z, 0, along.x).normalize();
      const face = new THREE.Vector3().crossVectors(across, along).applyAxisAngle(along, roll);
      if (face.y < 0) face.negate();
      const wide = 0.28 * (1 - j * 0.13);
      bushCard(out, p, along, face, len * 1.05, wide, [0.005, 0.495], [shade, shade, shade], 0);
      bushCard(out, p, along, new THREE.Vector3().crossVectors(along, face), len * 1.05, wide * 0.8, [0.005, 0.495], [shade * 0.9, shade * 0.9, shade * 0.9], 0); // and one across it, so it has leaves from every side
    }
  }
  return bushGeometry(out);
}
