// The farm's timber (#1416): one maker for its boards, planks and painted wood by kind, and the builders for boarding, so no place draws or builds
// its own copy (the rule of two, .claude/rules/looks.md). Each kind is the texture its first place drew, unchanged.
//
//   timberTexture(random, kind, colour):
//     bare      sawn timber, long grain streaks, a few knots and a plank joint every quarter metre, `colour` [r, g, b] (posts, rails, cladding, sheds,
//               benches, the neighbour's, the village's, the lanes', the Old Pit's, the workshop's desk)
//     painted   gloss paint on wood, brush streaks along the grain and the wood through where it has flaked, `colour` a CSS colour (doors, trims,
//               the village's render, the dairy, the shepherd's hut)
//     boards    vertical boards with dark gaps and the odd grain line, `colour` a CSS colour and `repeat` how often it tiles (the barn's walls)
//     treated   a round treated post weathered green-grey: grain, drying splits, knots, algae low down, and four split sawn ends (#1535: the stock fence)
//     bark      a cut log's bark with its grain and lichen along it (#738: the wood's logs, the log yard's, the neighbour's, the brushwood)
//   plank(w, h, d, tile)                    a plank or board as a box, its grain in metres over `tile` (the shepherd's hut, the biscuit shelf)
//   barkMaterial(), cutEndMaterial()        the bark kind as one shared material, and a stick's pale cut end (#738: the brushwood)
//   cladMaterial(), feltMaterial()          a shed's weathered overlap boards and its roofing felt, each one shared material (#1358: the village's sheds)
//   paintedDoorMaterial()                   a working barn door's painted boards, muddy at the foot, a leaf a page (#1510: the small farm's barn)
//   addPallet(parts, wood, random, nail)     a pallet's boards and bearers, one split, one gone and one sprung (#1004: the Old Pit's), and usedPallet, one
//                                           weathered board by board (#1514: the small farm's)
//   boardedWindow(mats, w, h, random, opts)  a window boarded with a ply sheet or nailed planks, and addBoards to put it in place (the Old Pit's cabin)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture, worldBox } from '../outbuildingProps.ts';
import { streamFor } from '../propStreams.ts';
import { addBolts } from '../entranceKit.ts';
import type { Random } from '../../core/saveData.ts';
import { Parts } from '../parts.ts';
import { sampleMaterial, sampleMesh, sampleRandom, texturePanel, type Kit } from './catalogue.ts';

/** A board of a boarded window: its material, geometry, place and turn in the window's frame. */
type Board = [THREE.Material, THREE.BufferGeometry, number, number, number, number, number, number];

/** A boarded window's boards, the screws or nails through them and the way its face looks, in the window's own frame (`boardedWindow`). */
export interface BoardedWindow { list: Board[]; screws: number[][]; normal: number[] }

/** What a boarded window is made of: the sheet, the planks and the screws or nails (relicKit.ts `relicMaterials`). */
export interface BoardMaterials { ply: THREE.Material; plank: THREE.Material; fixing: THREE.Material }

export const TIMBER_KINDS = ['bare', 'painted', 'boards', 'bark', 'treated'];

/** Where the treated kind's page keeps its four sawn ends, in uv: a strip along the top, each end `r` across from its middle at ((i + 0.5) / 4, `v`). The side is below `side`. */
export const TREATED_ENDS = { side: 0.88, v: 1 - 28 / 512, ru: 25 / 256, rv: 25 / 512 } as const;

const rgb = (r: number, g: number, b: number): string => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;

/** Bare timber: long grain streaks, a few knots and a darker weathered cast. `base` is [r, g, b]. One tile is a metre across. */
function bare(random: Random, base: readonly number[] = [112, 86, 58]): THREE.CanvasTexture {
  const [r = NaN, g = NaN, b = NaN] = base;
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = rgb(r, g, b);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i++) {
      const x = random() * w;
      const shade = (random() - 0.5) * 46;
      ctx.fillStyle = `rgba(${shade > 0 ? '255,240,215' : '30,20,10'},${Math.abs(shade) / 160})`;
      ctx.fillRect(x, 0, 1 + random() * 2, h);
    }
    for (let i = 0; i < 4; i++) {
      const x = random() * w;
      const y = random() * h;
      ctx.strokeStyle = 'rgba(40,26,14,0.5)';
      ctx.lineWidth = 1;
      for (let r = 2; r < 9; r += 2) {
        ctx.beginPath();
        ctx.ellipse(x, y, r * 0.7, r * 1.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(30,22,14,0.35)'; // plank joints every quarter metre across
    for (let x = 0; x < w; x += w / 4) ctx.fillRect(x, 0, 2, h);
  });
}

/**
 * A round post of treated softwood, years out (#1535): green-grey, its grain along it with darker summer rings, long drying splits that open towards the
 * top, knots, and algae on the lower half. One tile is once round and a post's whole length, its foot at v 0; the strip above `TREATED_ENDS.side` has its
 * sawn ends, ringed and split.
 */
function treated(random: Random): THREE.CanvasTexture {
  return canvasTexture(256, 512, (ctx, w, h) => {
    const top = h * (1 - TREATED_ENDS.side);
    ctx.fillStyle = rgb(132, 130, 110);
    ctx.fillRect(0, 0, w, h);
    const algae = ctx.createLinearGradient(0, top, 0, h);
    algae.addColorStop(0, 'rgba(158,156,142,0.55)'); // bleached at the top
    algae.addColorStop(0.35, 'rgba(120,124,98,0.2)');
    algae.addColorStop(0.75, 'rgba(82,98,58,0.55)'); // green towards the turf
    algae.addColorStop(1, 'rgba(64,72,44,0.7)');
    ctx.fillStyle = algae;
    ctx.fillRect(0, top, w, h - top);
    for (let i = 0; i < 620; i++) {
      const shade = random() < 0.55 ? '46,42,30' : '196,194,176';
      ctx.fillStyle = `rgba(${shade},${0.1 + random() * 0.24})`;
      ctx.fillRect(random() * w, top + random() ** 1.5 * (h - top) * 0.9, 0.7 + random() * 1.8, 40 + random() * 260);
    }
    for (let i = 0; i < 26; i++) { // algae in soft patches
      const [x, y, r] = [random() * w, top + (0.35 + random() * 0.65) * (h - top), 8 + random() * 26];
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(92,112,58,${0.15 + random() * 0.2})`);
      g.addColorStop(1, 'rgba(92,112,58,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 4; i++) { // a dark knot in each quarter, each at its own height, the grain drawn out round it
      const [x, y, r] = [(i + 0.25 + random() * 0.5) * (w / 4), top + (0.12 + ((i * 3) % 4) * 0.17 + random() * 0.08) * (h - top), 2.4 + random() * 1.6];
      ctx.fillStyle = 'rgba(58,46,30,0.75)';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(58,50,34,0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.7, r * 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 9; i++) { // drying splits, most of them down from the sawn top
      let x = (i + 0.2 + random() * 0.6) * (w / 9);
      const from = i % 3 ? top : top + random() * (h - top) * 0.4;
      const len = 60 + random() * 200;
      ctx.fillStyle = 'rgba(26,22,14,0.85)';
      for (let y = 0; y < len; y += 4) {
        x += (random() - 0.5) * 0.9;
        ctx.fillRect(x, from + y, 0.6 + 2.6 * (1 - y / len), 4.5);
      }
    }
    ctx.fillStyle = rgb(120, 116, 98); // the sawn ends' strip
    ctx.fillRect(0, 0, w, top - 2);
    for (let i = 0; i < 4; i++) {
      const [x, y] = [(i + 0.5) * (w / 4), 28];
      for (let r = 25; r > 1; r -= 3) {
        ctx.fillStyle = Math.round(r) % 2 ? 'rgb(150,144,122)' : 'rgb(112,104,82)';
        ctx.beginPath();
        ctx.ellipse(x, y, r, r, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const turn = random() * Math.PI * 2;
      for (let k = 0; k < 5; k++) { // split from the heart outwards, one of them right through to the edge
        const a = turn + k * 1.26 + random() * 0.5;
        const reach = k ? 9 + random() * 14 : 26;
        ctx.strokeStyle = 'rgba(28,22,14,0.9)';
        ctx.lineWidth = k ? 1.1 : 2.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
        ctx.stroke();
      }
    }
  });
}

/** Gloss paint on wood: the colour with brush streaks along the grain, the wood showing through where it has flaked and at the edges. */
function painted(random: Random, colour = '#e9e6dc'): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + random() * 0.06})`;
      ctx.fillRect(random() * w, 0, 1 + random() * 2, h);
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(${96 + random() * 30},${78 + random() * 24},${56},${0.35 + random() * 0.3})`;
      ctx.fillRect(random() * w, random() * h, 2 + random() * 5, 3 + random() * 14);
    }
    ctx.fillStyle = 'rgba(70,60,45,0.4)';
    ctx.fillRect(0, 0, 3, h);
    ctx.fillRect(w - 3, 0, 3, h);
  });
}

/** Vertical boards, with a few darker gaps and the odd grain line, `repeat` times across and up. */
function boards(random: Random, base: string | undefined, repeat: readonly number[] = [1, 1]): THREE.CanvasTexture {
  const tex = canvasTexture(256, 64, (ctx, w, h) => {
    if (base !== undefined) ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x, 0, 2, h);
      ctx.fillStyle = `rgba(${random() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + random() * 0.06})`;
      ctx.fillRect(x + 2, 0, 30, h);
    }
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = 'rgba(0,0,0,0.09)';
      const x = random() * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (random() - 0.5) * 3, h);
      ctx.stroke();
    }
  });
  tex.repeat.set(repeat[0] ?? NaN, repeat[1] ?? NaN);
  return tex;
}

/**
 * A cut log's bark (#738), one tile round a log and along a metre of it: fissures and grain in brown and grey along its length, and patches of
 * lichen, grey-green crusts and the odd orange one, along it. The fissures are the old log bark's, drawn from `random` as it was, so a builder's
 * draws after it don't move; the grain and the lichen come from the kit's own stream.
 */
function bark(random: Random): THREE.CanvasTexture {
  const own = streamFor('timber bark');
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2a2018'; // the dark of the fissures, between the ridges
    ctx.fillRect(0, 0, w, h);
    // The ridges: long corky strands running along the log (canvas y), wandering side to side so they meet and part in a net, as oak's do,
    // thick in the middle of a run and thinning to its ends, lit on one flank. Drawn again a tile over at each side so the texture wraps round.
    ctx.lineCap = 'round';
    for (let i = 0; i < 60; i++) {
      const x0 = own() * w;
      const y0 = own() * h;
      const run = 50 + own() * 130;
      const width = 9 + own() * 10;
      const sway = 3 + own() * 7;
      const phase = own() * 6;
      const tone = 74 + own() * 36;
      const grey = own() * 12;
      const points: [number, number][] = [];
      for (let s = 0; s <= 8; s++) points.push([x0 + Math.sin(phase + s * 0.8) * sway * (s / 8), y0 + (run * s) / 8]);
      for (const dx of [-w, 0, w]) {
        for (const dy of [-h, 0, h]) {
          for (let s = 0; s < 8; s++) {
            const [ax = 0, ay = 0] = points[s] ?? [];
            const [bx = 0, by = 0] = points[s + 1] ?? [];
            const swell = Math.sin(((s + 0.5) / 8) * Math.PI);
            ctx.lineWidth = width * (0.35 + 0.65 * swell);
            ctx.strokeStyle = `rgb(${tone + grey},${tone * 0.86 + grey},${tone * 0.72 + grey})`;
            ctx.beginPath();
            ctx.moveTo(ax + dx, ay + dy);
            ctx.lineTo(bx + dx, by + dy);
            ctx.stroke();
            ctx.lineWidth = Math.max(1, width * 0.3 * swell);
            ctx.strokeStyle = 'rgba(206,188,160,0.1)'; // the lit flank
            ctx.beginPath();
            ctx.moveTo(ax + dx - width * 0.25, ay + dy);
            ctx.lineTo(bx + dx - width * 0.25, by + dy);
            ctx.stroke();
          }
        }
      }
    }
    // The corky surface of a ridge: fine specks lighter and darker, so a plate isn't one flat brown up close.
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = own() < 0.5 ? `rgba(20,14,8,${0.12 + own() * 0.18})` : `rgba(190,172,146,${0.08 + own() * 0.12})`;
      ctx.fillRect(own() * w, own() * h, 1 + own() * 1.5, 1 + own() * 2.5);
    }
    // The old bark's streaks, from the props' own stream as they always were: deeper cracks and paler weathered runs over the plates.
    for (let i = 0; i < 90; i++) {
      const sx = random() * w;
      const dark = random() < 0.6;
      ctx.fillStyle = dark ? `rgba(20,13,8,${(0.3 + random() * 0.3) * 0.35})` : `rgba(170,150,120,${(0.15 + random() * 0.2) * 0.35})`;
      ctx.fillRect(sx, random() * h * 0.5, 1 + random() * 1.5, 30 + random() * h * 0.5);
    }
    const flecks: number[][] = [];
    for (let i = 0; i < 14; i++) flecks.push([random(), random() * w, random() * h, 1 + random() * 3]);
    // Lichen: soft crusts in patches along the log, grey-green mostly and now and then the orange one, each a cloud of faint overlapping
    // spots so its edge is ragged, with moss deeper in the fissures under it.
    for (let p = 0; p < 9; p++) {
      const px = own() * w;
      const py = own() * h;
      const size = 10 + own() * 22;
      const orange = own() < 0.2;
      for (let k = 0; k < 70; k++) {
        const a = own() * Math.PI * 2;
        const d = Math.sqrt(own()) * size;
        const sx = (px + Math.cos(a) * d + w) % w;
        const sy = (py + Math.sin(a) * d * 1.8 + h) % h;
        ctx.fillStyle = orange ? `rgba(200,158,70,${0.12 + own() * 0.18})` : `rgba(${148 + own() * 24},${158 + own() * 20},${124 + own() * 16},${0.14 + own() * 0.2})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 1.5 + own() * 3, 1 + own() * 2, own() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const [alpha = 0, fx = 0, fy = 0, r = 1] of flecks) {
      ctx.fillStyle = `rgba(150,160,120,${0.1 + alpha * 0.15})`;
      ctx.beginPath();
      ctx.arc(fx, fy, r * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** A sheet of ply left in the weather, drawn from `random`, one tile the whole sheet (#1593): broad pale figure along it, fine checks, a patch let in, and damp up from its foot. */
export function plyTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx, w, h) => {
    ctx.fillStyle = 'rgb(150,136,108)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { // the peeled veneer's figure: long flat ovals, one inside the next
      const [x, y, r] = [random() * w, random() * h, 50 + random() * 130];
      ctx.strokeStyle = random() < 0.6 ? 'rgba(96,78,50,0.22)' : 'rgba(196,182,150,0.25)';
      ctx.lineWidth = 1.5 + random() * 2.5;
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.ellipse(x, y, r * k * 0.5, 4 + k * (4 + random() * 4), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 240; i++) { // checks opened along the grain
      ctx.fillStyle = `rgba(62,50,34,${0.12 + random() * 0.25})`;
      ctx.fillRect(random() * w, random() * h, 12 + random() * 60, 1);
    }
    ctx.fillStyle = 'rgba(112,92,60,0.6)';
    ctx.beginPath();
    ctx.ellipse(w * (0.2 + random() * 0.6), h * (0.3 + random() * 0.4), 17, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    const damp = ctx.createLinearGradient(0, h * 0.7, 0, h);
    damp.addColorStop(0, 'rgba(66,70,48,0)');
    damp.addColorStop(1, 'rgba(66,70,48,0.55)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
  });
}

/** The farm's timber of `kind` (TIMBER_KINDS), drawn from `random`, in `colour` (each kind's own default if left out); `repeat` for boards. */
export function timberTexture(random: Random, kind: string, colour?: string | readonly number[], { repeat }: { repeat?: readonly number[] } = {}): THREE.CanvasTexture {
  if (kind === 'bark') return bark(random);
  if (kind === 'bare') return bare(random, typeof colour === 'string' ? undefined : colour);
  if (kind === 'painted') return painted(random, typeof colour === 'string' ? colour : undefined);
  if (kind === 'treated') return treated(random);
  if (kind === 'boards') return boards(random, typeof colour === 'string' ? colour : undefined, repeat);
  throw new Error(`no timber of kind "${kind}": the kinds are ${TIMBER_KINDS.join(', ')}`);
}

let sharedBark: THREE.MeshStandardMaterial | null = null;
let cutEnd: THREE.MeshStandardMaterial | null = null;

/**
 * Bark for sticks and branches (#738): the bark kind above as one shared material, drawn from its own stream so taking it moves no
 * builder's draws; plain brown where there is no page to draw on. Lay it on a cylinder with its UVs in metres of half a metre a tile.
 */
export function barkMaterial(): THREE.MeshStandardMaterial {
  if (sharedBark) return sharedBark;
  const page = typeof document !== 'undefined';
  sharedBark = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : 0x4a3828, map: page ? timberTexture(streamFor('bark material'), 'bark') : null, roughness: 0.95 });
  sharedBark.name = 'timber bark';
  return sharedBark;
}

/** A pallet's sizes (#1004): a 1.2 by 1.0 m one, its bearers along its length and its deck boards across them. */
export const PALLET = { length: 1.2, width: 1.0, bearer: { w: 0.1, h: 0.08 }, board: { w: 0.12, t: 0.022 }, top: 7, bottom: 3 };

/**
 * An old pallet into `parts` (parts.ts), standing on y = 0 with its length along x (#1004): three bearers, the deck boards across them and resting on
 * them (each board's underside 2 mm into its bearers' tops, so nothing floats or flickers), three bottom boards under the bearers, a board split, one
 * gone and one sprung loose at an end, and a nail head over every bearer. `random` says which. One with another
 * on top of it is not `sprung`: its loose board is pressed flat.
 */
export function addPallet(parts: Parts, wood: THREE.Material, random: Random, nail?: THREE.Material | null, { sprung = true }: { sprung?: boolean } = {}): void {
  const P = PALLET;
  const b = P.bearer;
  const t = P.board.t;
  const y0 = t; // the bearers sit on the bottom boards
  // The bearers a few millimetres in from the deck's edges and ends, so no face of one lies in the plane of a board's.
  const zs = [-(P.width / 2 - b.w / 2 - 0.005), 0, P.width / 2 - b.w / 2 - 0.005];
  for (const z of zs) parts.box(wood, P.length - 0.012, b.h, b.w, 0, y0 + b.h / 2, z, 0, 1);
  for (const x of [-(P.length / 2 - P.board.w / 2), 0, P.length / 2 - P.board.w / 2]) parts.box(wood, P.board.w, t, P.width, x, t / 2 - 0.002, 0, 0, 1);
  const top = y0 + b.h - 0.002; // the top boards' undersides, just into the bearers
  const gone = 1 + Math.floor(random() * (P.top - 2));
  const loose = random() < 0.5 ? 0 : P.top - 1;
  for (let i = 0; i < P.top; i++) {
    if (i === gone) continue;
    const x = -P.length / 2 + P.board.w / 2 + (i * (P.length - P.board.w)) / (P.top - 1);
    if (sprung && i === loose) {
      parts.add(wood, new THREE.BoxGeometry(P.board.w, t, P.width), x, top + t / 2 + 0.017, 0, 0.065, 0, 0); // sprung off one bearer at its end, still nailed at the other
      continue;
    }
    const split = random() < 0.3;
    const w = split ? P.board.w * 0.55 : P.board.w;
    parts.box(wood, w, t, P.width, x - (P.board.w - w) / 2, top + t / 2, 0, 0, 1);
    if (split) parts.box(wood, P.board.w * 0.4, t, P.width * 0.7, x + P.board.w * 0.3, top + t / 2, -P.width * 0.15, 0, 1);
    if (nail) for (const z of zs) parts.add(nail, new THREE.CylinderGeometry(0.006, 0.006, 0.004, 6), x, top + t + 0.001, z);
  }
}

/**
 * A pallet that has been used and left out (#1514): `addPallet`'s as one geometry for `shadedTimberMaterial`, each board weathered its own shade, some gone green, and
 * dirt worked into it unevenly along the grain. On y = 0, its length along x.
 */
export function usedPallet(random: Random, { sprung = true }: { sprung?: boolean } = {}): THREE.BufferGeometry {
  const parts = new Parts();
  const wood = cutEndMaterial(); // (any material will do: it only gathers the boards)
  addPallet(parts, wood, random, null, { sprung });
  const boards = parts.byMaterial.get(wood) ?? [];
  for (const geo of boards) weatherBoard(geo, random);
  return mergeGeometries(boards);
}

/** Gives a board, square to the axes, its own weathered shade in its vertices, each corner a little dirtier or cleaner than the next, and its grain along its length. */
export function weatherBoard(geo: THREE.BufferGeometry, random: Random): THREE.BufferGeometry {
  const shade = 0.5 + random() * 0.5;
  const green = random() < 0.3 ? 0.07 : 0;
  geo.computeBoundingBox();
  const pos = geo.getAttribute('position');
  const [normal, uv] = [geo.getAttribute('normal'), geo.getAttribute('uv')];
  const n = pos.count;
  const size = (geo.boundingBox ?? new THREE.Box3()).getSize(new THREE.Vector3());
  const along = size.x > size.z ? 0 : 2;
  for (let i = 0; i < n; i++) { // the grain is the texture's v; each board is cut from its own part of it
    const across = Math.abs(normal.getComponent(i, 1)) > 0.7 ? 2 - along : 1;
    const end = Math.abs(normal.getComponent(i, along)) > 0.7;
    uv.setXY(i, pos.getComponent(i, end ? 2 - along : across) + shade * 7, end ? pos.getY(i) : pos.getComponent(i, along) + shade * 3);
  }
  const colour = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = shade * (0.82 + random() * 0.3);
    colour.set([v * (1 - green), v, v * (0.94 - green)], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return geo;
}

/**
 * Bare timber for a piece of many boards in one mesh (#1474), each board's shade in its vertices over the grain, drawn from `random` so a builder
 * whose timber always came from its own stream deals what it did after it.
 */
export function shadedTimberMaterial(random: Random, colour: readonly number[]): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: timberTexture(random, 'bare', colour), roughness: 0.95, vertexColors: true });
  m.name = 'timber shaded';
  return m;
}

/** A fresh cut end of a stick (#738): pale wood with a darker heart and a ring of bark round it, for a disc on the end of a cylinder (UVs 0..1). */
export function cutEndMaterial(): THREE.MeshStandardMaterial {
  if (cutEnd) return cutEnd;
  const page = typeof document !== 'undefined';
  const map = page ? canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#3a2a1c'; // the bark's ring
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.42);
    g.addColorStop(0, '#a88456');
    g.addColorStop(0.25, '#d6bf92');
    g.addColorStop(1, '#e2cfa6');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,56,0.35)'; // a ring or two
    ctx.lineWidth = 1;
    for (const r of [0.18, 0.3]) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }) : null;
  cutEnd = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : 0xd6bf92, map, roughness: 0.9 });
  cutEnd.name = 'timber cut end';
  return cutEnd;
}

/** The silvered timber's two kinds (#1448): a field gate's leaf, and the darker posts it hangs on. */
export const SILVERED_KINDS = ['leaf', 'post'] as const;
const SILVERED: Record<(typeof SILVERED_KINDS)[number], { colour: readonly number[], roughness: number }> = {
  leaf: { colour: [164, 156, 142], roughness: 0.95 },
  post: { colour: [136, 128, 114], roughness: 0.97 },
};
const silvered = new Map<string, THREE.MeshStandardMaterial>();

/**
 * Bare oak gone silver-grey from years out in the weather, its grain showing (#1448): an old field gate's, lighter and greyer than the palette's
 * brown timber, the posts darker. One shared material a kind, from its own stream; never change it.
 */
export function silveredTimberMaterial(kind: (typeof SILVERED_KINDS)[number]): THREE.MeshStandardMaterial {
  const old = silvered.get(kind);
  if (old) return old;
  const { colour, roughness } = SILVERED[kind];
  const page = typeof document !== 'undefined';
  const [r = 0, g = 0, b = 0] = colour;
  const m = new THREE.MeshStandardMaterial({
    color: page ? 0xffffff : new THREE.Color(r / 255, g / 255, b / 255), map: page ? timberTexture(kind === 'leaf' ? streamFor('timber silvered leaf') : streamFor('timber silvered post'), 'bare', colour) : null, roughness,
  });
  m.name = `timber silvered ${kind}`;
  silvered.set(kind, m);
  return m;
}

let clad: THREE.MeshStandardMaterial | null = null;
let felt: THREE.MeshStandardMaterial | null = null;

/**
 * A garden shed's overlap cladding (#1358), a metre a tile each way: eight sawn boards laid along it, each lapping over the one below, so a dark
 * shadow line runs under every lap and the board's lower edge is lit; the timber greyed by the weather, darker and greener towards the foot,
 * with grain, a few knots and the nail heads where the boards cross the frame. One shared material from its own stream; never change it.
 */
export function cladMaterial(): THREE.MeshStandardMaterial {
  if (clad) return clad;
  const page = typeof document !== 'undefined';
  const random = streamFor('timber clad');
  const map = page ? canvasTexture(256, 256, (ctx, w, h) => {
    const board = h / 8;
    for (let i = 0; i < 8; i++) {
      const y = i * board;
      const tone = 118 + random() * 22;
      const g = ctx.createLinearGradient(0, y, 0, y + board); // each board lit at its foot, where it stands proud of the next, and shaded under the lap above
      g.addColorStop(0, `rgb(${tone - 34},${tone - 38},${tone - 42})`);
      g.addColorStop(0.18, `rgb(${tone},${tone - 6},${tone - 14})`);
      g.addColorStop(0.92, `rgb(${tone + 14},${tone + 8},${tone - 2})`);
      g.addColorStop(1, `rgb(${tone + 24},${tone + 18},${tone + 6})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, y, w, board);
      for (let k = 0; k < 16; k++) { // the grain along the board
        ctx.strokeStyle = `rgba(${random() < 0.5 ? '40,34,28' : '200,192,176'},${0.08 + random() * 0.1})`;
        ctx.lineWidth = 0.6 + random() * 0.8;
        const gy = y + 3 + random() * (board - 5);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.3, gy + (random() - 0.5) * 3, w * 0.7, gy + (random() - 0.5) * 3, w, gy);
        ctx.stroke();
      }
      if (random() < 0.6) { // a knot
        const kx = random() * w;
        ctx.fillStyle = 'rgba(52,40,30,0.55)';
        ctx.beginPath();
        ctx.ellipse(kx, y + board * (0.35 + random() * 0.4), 3 + random() * 3, 1.5 + random() * 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(26,22,18,0.7)'; // the lap's shadow line
      ctx.fillRect(0, y, w, 1.6);
      for (const nx of [0.02, 0.52]) { // the nails at the uprights, rusting
        ctx.fillStyle = 'rgba(70,52,38,0.9)';
        ctx.fillRect(nx * w, y + board - 6, 2, 2);
        ctx.fillStyle = 'rgba(120,70,40,0.25)';
        ctx.fillRect(nx * w, y + board - 4, 2, 6);
      }
    }
    const foot = ctx.createLinearGradient(0, h * 0.75, 0, h); // the bottom boards darker and green where the rain splashes up
    foot.addColorStop(0, 'rgba(60,72,40,0)');
    foot.addColorStop(1, 'rgba(60,72,40,0.45)');
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.75, w, h * 0.25);
  }) : null;
  clad = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : 0x7f776c, map, roughness: 0.95 });
  clad.name = 'timber clad';
  return clad;
}

/**
 * A shed's mineral roofing felt (#1358), a metre a tile each way: dark grey grit in strips laid along the roof, each lapping the one below with
 * a line of clout nails along its edge, bleached and mossy here and there. One shared material from its own stream; never change it.
 */
export function feltMaterial(): THREE.MeshStandardMaterial {
  if (felt) return felt;
  const page = typeof document !== 'undefined';
  const random = streamFor('timber felt');
  const map = page ? canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3a3c3d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { // the grit
      const v = 40 + random() * 50;
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.8)`;
      ctx.fillRect(random() * w, random() * h, 1 + random(), 1 + random());
    }
    for (const y of [0, h / 2]) { // two strips a tile, half a metre each, the lap's lip and its nails
      ctx.fillStyle = 'rgba(16,16,16,0.6)';
      ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = 'rgba(110,112,112,0.35)';
      ctx.fillRect(0, y + 2, w, 1);
      for (let x = 6; x < w; x += 18) {
        ctx.fillStyle = 'rgba(150,150,146,0.75)';
        ctx.fillRect(x, y + 6, 2, 2);
      }
    }
    for (let i = 0; i < 6; i++) { // bleached patches and moss in the laps
      const x = random() * w;
      const y = random() * h;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 20 + random() * 30);
      g.addColorStop(0, random() < 0.5 ? 'rgba(120,118,110,0.25)' : 'rgba(70,90,40,0.3)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 50, y - 50, 100, 100);
    }
  }) : null;
  felt = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : 0x3a3c3d, map, roughness: 1 });
  felt.name = 'timber felt';
  return felt;
}

/** What the painted door's page covers (`paintedDoorMaterial`): a leaf's boards side by side across it, and its height, m. */
export const DOOR_PAGE = { boards: 9, height: 3.6 };

let doorPaint: THREE.MeshStandardMaterial | null = null;

/**
 * A working barn's door (#1510), a whole leaf a page (`DOOR_PAGE`): upright boards in a green gone chalky in the sun, each faded its own way with dark joints, the paint
 * flaked to grey timber along their edges and most of the way off near the foot, and yard mud splashed up it. One shared material from its own stream; never change it.
 */
export function paintedDoorMaterial(): THREE.MeshStandardMaterial {
  if (doorPaint) return doorPaint;
  const page = typeof document !== 'undefined';
  const random = streamFor('timber painted door');
  const map = page ? canvasTexture(512, 1024, (ctx, w, h) => {
    const board = w / DOOR_PAGE.boards;
    for (let i = 0; i < DOOR_PAGE.boards; i++) {
      const x = i * board;
      const t = (random() - 0.5) * 18;
      ctx.fillStyle = rgb(104 + t, 128 + t, 112 + t);
      ctx.fillRect(x, 0, board, h);
      for (let k = 0; k < 34; k++) { // the brush and the grain under it
        ctx.fillStyle = `rgba(${random() < 0.55 ? '196,208,194' : '44,58,48'},${0.05 + random() * 0.1})`;
        ctx.fillRect(x + random() * board, random() * h * 0.5, 1 + random() * 2, h * (0.2 + random() * 0.8));
      }
      for (let k = 0; k < 62; k++) { // paint off to the wood, long flakes up the grain: by the joints and, more and more, towards the foot
        const down = Math.sqrt(random());
        const edge = random() < 0.6;
        const fw = 1.5 + random() * (2 + down * 7);
        const fx = edge ? (random() < 0.5 ? x + 1 : x + board - fw - 1) : x + random() * (board - fw);
        const g = 116 + random() * 34;
        ctx.fillStyle = `rgba(${g + 6},${g},${g - 14},${0.45 + random() * 0.4})`;
        ctx.beginPath();
        ctx.ellipse(fx + fw / 2, down * h, fw / 2, 6 + random() * (12 + down * 46), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(18,20,17,0.8)'; // the joint
      ctx.fillRect(x, 0, 2.5, h);
      ctx.fillStyle = 'rgba(214,222,208,0.28)'; // and the lit arris beside it
      ctx.fillRect(x + 2.5, 0, 1.5, h);
    }
    const damp = ctx.createLinearGradient(0, h * 0.72, 0, h);
    damp.addColorStop(0, 'rgba(66,54,38,0)');
    damp.addColorStop(0.6, 'rgba(70,58,42,0.42)');
    damp.addColorStop(1, 'rgba(62,51,37,0.94)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    for (let k = 0; k < 620; k++) { // the splashes, thick at the foot and thinning up it
      const up = random() ** 2.6;
      const r = 0.6 + random() * (3.2 - up * 2);
      ctx.fillStyle = `rgba(${78 + random() * 24},${68 + random() * 20},${52 + random() * 14},${0.35 + random() * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(random() * w, h - up * h * 0.42, r, r * (0.8 + random() * 1.4), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }) : null;
  doorPaint = new THREE.MeshStandardMaterial({ color: page ? 0xffffff : 0x687f70, map, roughness: 0.92 });
  doorPaint.name = 'timber painted door';
  return doorPaint;
}

/** A plank or board `w` by `h` by `d`, its texture in metres over `tile` each way. */
export function plank(w: number, h: number, d: number, tile = 0.5): THREE.BoxGeometry {
  return worldBox(w, h, d, tile, tile);
}

/** A piece of sawn timber `w` by `h` by `d`, its texture in metres over `tile` with the grain along whichever side is longest, as it is cut: a beam, a rail, a slat. */
export function sawnTimber(w: number, h: number, d: number, tile = 0.5): THREE.BoxGeometry {
  const geo = plank(w, h, d, tile);
  const uv = geo.getAttribute('uv');
  // What runs across each face's texture and up it, two faces a side (`worldBox`), and the texture's grain runs up: a face with the longer of the two across is turned.
  [[d, h], [w, d], [w, h]].forEach(([across, up], side) => {
    if (across <= up) return;
    for (let i = side * 8; i < side * 8 + 8; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  });
  return geo;
}

/**
 * Boards over a window opening `w` by `h` centred on the origin in a wall plane at z = 0 (outside +z), standing `out` m off it: `kind` 'ply', one
 * 18 mm sheet a little bigger than the opening screwed round its edge, or 'planks', three or four rough planks nailed across at a slant, each `step` further out than the last (0 where none crosses the next, so
 * every one lies flat on the frame) and nailed 5 cm in from its ends, or `nails` m either side of the middle, where the frame is. `mats` has
 * `ply`, `plank` and `fixing` (relicKit.ts `relicMaterials`' do). Returns `{ list, screws, normal }` in the window's own frame (`list` [material,
 * geometry, x, y, z, rx, ry, rz] each), for `addBoards` to place.
 */
export function boardedWindow(
  mats: Pick<BoardMaterials, 'ply' | 'plank'>, w: number, h: number, random: Random, { kind = 'ply', out = 0.06, step = 0.022, nails: nailsAt = null }: { kind?: string, out?: number, step?: number, nails?: number | null } = {},
): BoardedWindow {
  const list: Board[] = [];
  const add = (m: THREE.Material, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): number => list.push([m, g, x, y, z, rx, ry, rz]);
  if (kind === 'ply') {
    const bw = w + 0.14;
    const bh = h + 0.12;
    add(mats.ply, worldBox(bw, bh, 0.018, 1.2), 0, 0, out + 0.009);
    const screws: number[][] = [];
    const head = out + 0.014; // the screw heads sunk 4 mm into the sheet, so neither end of one is within 3 mm of its face
    for (const sy of [-1, 1]) for (let i = 0; i <= 3; i++) screws.push([-bw / 2 + 0.05 + (i * (bw - 0.1)) / 3, sy * (bh / 2 - 0.04), head]);
    for (const sx of [-1, 1]) screws.push([sx * (bw / 2 - 0.04), 0, head]);
    return { list, screws, normal: [0, 0, 1] };
  }
  const n = 3 + (random() < 0.5 ? 1 : 0);
  const nails: number[][] = [];
  for (let i = 0; i < n; i++) {
    const y = -h / 2 + 0.08 + (i * (h - 0.16)) / (n - 1);
    const tilt = (random() - 0.5) * 0.14;
    const len = w + 0.22 + random() * 0.08;
    const z = out + 0.011 + i * step; // each over the last where they cross the jambs, so none shares a plane with another
    const dx = (random() - 0.5) * 0.05;
    add(mats.plank, sawnTimber(len, 0.15 + random() * 0.03, 0.022, 1), dx, y, z, 0, 0, tilt);
    for (const sx of [-1, 1]) {
      const along = nailsAt === null ? sx * (len / 2 - 0.05) : sx * nailsAt - dx;
      nails.push([dx + along * Math.cos(tilt), y + along * Math.sin(tilt), z + 0.007]);
    }
  }
  return { list, screws: nails, normal: [0, 0, 1] };
}

/** Puts `boardedWindow`'s boards into `parts` through `matrix` (the window's place), with their screws or nails (the detail kit's bolt heads). */
export function addBoards(parts: Parts, mats: Pick<BoardMaterials, 'fixing'>, boards: BoardedWindow, matrix: THREE.Matrix4): void {
  for (const [m, g, x, y, z, rx, ry, rz] of boards.list) {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    parts.add(m, g.applyMatrix4(matrix));
  }
  const local = new THREE.Vector3();
  const pts = boards.screws.map((s) => local.fromArray(s).applyMatrix4(matrix).toArray());
  const normal = new THREE.Vector3().fromArray(boards.normal).transformDirection(matrix).toArray();
  addBolts(parts, mats.fixing, pts, normal, 0.012, { washer: false }); // a 12 mm head, 8 mm proud of where it goes in, sunk 4 mm
}

/** What the timber kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Timber',
  about: 'Timber textures, planks and the boards over a window',
  helpers: { weatherBoard: 'a board\'s own weathered shade in its vertices, for a pallet or the loose board beside it' },
  pieces: [
    {
      name: 'addBoards', about: 'A boarded window\'s boards and screws (`boardedWindow`), put into a `Parts` where the matrix places them', takes: 'parts, { fixing }, boards, matrix',
      sample: (): THREE.Object3D => {
        const mat = sampleMaterial();
        const parts = new Parts();
        addBoards(parts, { fixing: mat }, boardedWindow({ ply: mat, plank: mat }, 1, 1.2, sampleRandom(), { kind: 'planks' }), new THREE.Matrix4().makeTranslation(0, 0.9, 0));
        return parts.build();
      },
    },
    {
      name: 'timberTexture', about: 'Bare, painted, boarded or round treated timber, drawn from a random stream', takes: 'random, kind, colour, { repeat }',
      kinds: TIMBER_KINDS, sample: (kind = 'bare') => texturePanel(timberTexture(sampleRandom(), kind), 2, 2),
    },
    {
      name: 'plyTexture', about: 'A whole sheet of weathered ply, one tile the sheet', takes: 'random',
      sample: () => texturePanel(plyTexture(sampleRandom()), 1, 1),
    },
    {
      name: 'addPallet', about: 'An old pallet\'s bearers and boards into a `Parts`: one split, one gone and one sprung loose', takes: 'parts, wood, random, nail, { sprung }',
      sample: (): THREE.Object3D => { const parts = new Parts(); addPallet(parts, sampleMaterial(), sampleRandom()); return parts.build(); },
    },
    {
      name: 'usedPallet', about: 'A pallet left out in a yard, each board weathered its own shade, for `shadedTimberMaterial`', takes: 'random, { sprung }',
      sample: (): THREE.Object3D => sampleMesh(usedPallet(sampleRandom()), shadedTimberMaterial(sampleRandom(), [150, 138, 120])),
    },
    {
      name: 'shadedTimberMaterial', about: 'Bare timber with each board\'s shade in its vertices, for many boards in one mesh', takes: 'random, colour',
      sample: (): THREE.Object3D => {
        const geo = plank(2, 0.2, 0.05).translate(0, 0.1, 0);
        geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(geo.getAttribute('position').count * 3).fill(0.8), 3)); // one board's shade
        return sampleMesh(geo, shadedTimberMaterial(sampleRandom(), [118, 100, 78]));
      },
    },
    {
      name: 'silveredTimberMaterial', about: 'An old field gate\'s bare oak gone silver-grey, the leaf or its darker posts, one shared material a kind', takes: 'kind',
      kinds: SILVERED_KINDS, sample: (kind = 'leaf') => sampleMesh(plank(2, 0.2, 0.05).translate(0, 0.1, 0), silveredTimberMaterial(kind === 'post' ? 'post' : 'leaf')),
    },
    { name: 'sawnTimber', about: 'A piece of sawn timber, a beam, a rail or a slat, its grain along whichever side is longest', takes: 'w, h, d, tile', sample: () => sampleMesh(sawnTimber(1.6, 0.14, 0.11).translate(0, 0.07, 0)) },
    { name: 'plank', about: 'A plank or board with its grain to scale', takes: 'w, h, d, tile', sample: () => sampleMesh(plank(2, 0.2, 0.05).translate(0, 0.1, 0)) },
    {
      name: 'barkMaterial', about: 'Bark for sticks and branches, one shared material', takes: 'nothing',
      sample: () => sampleMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 12).translate(0, 0.3, 0), barkMaterial()),
    },
    {
      name: 'cutEndMaterial', about: 'A stick\'s fresh cut end, pale wood ringed with bark, one shared material', takes: 'nothing',
      sample: () => sampleMesh(new THREE.CircleGeometry(0.15, 16).translate(0, 0.3, 0), cutEndMaterial()),
    },
    {
      name: 'paintedDoorMaterial', about: 'A working barn door\'s boards, faded green flaking to the wood and muddy at the foot, a leaf a page, one shared material', takes: 'nothing',
      sample: () => sampleMesh(new THREE.BoxGeometry(1.7, 3.3, 0.04).translate(0, 1.65, 0), paintedDoorMaterial()),
    },
    {
      name: 'cladMaterial', about: 'A shed\'s overlap boards, weathered grey, a metre a tile, one shared material', takes: 'nothing',
      sample: () => sampleMesh(worldBox(2, 1.6, 0.05, 1).translate(0, 0.8, 0), cladMaterial()),
    },
    {
      name: 'feltMaterial', about: 'A shed\'s mineral roofing felt in lapped, nailed strips, a metre a tile, one shared material', takes: 'nothing',
      sample: () => sampleMesh(worldBox(2, 0.04, 1.4, 1).rotateX(-0.4).translate(0, 0.6, 0), feltMaterial()),
    },
    {
      name: 'boardedWindow', about: 'Ply or planks over a window opening, in the wall plane at z = 0 facing +z, with its screws put in by `addBoards`',
      takes: '{ ply, plank, fixing }, w, h, random, { kind, out }', kinds: ['ply', 'planks'],
      sample: (kind = 'ply'): THREE.Object3D => {
        const mat = sampleMaterial();
        const parts = new Parts();
        const boards = boardedWindow({ ply: mat, plank: mat }, 1, 1.2, sampleRandom(), { kind });
        addBoards(parts, { fixing: mat }, boards, new THREE.Matrix4().makeTranslation(0, 0.9, 0));
        return parts.build();
      },
    },
  ],
};
