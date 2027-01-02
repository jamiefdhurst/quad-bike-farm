// The marks on the farm's hard ground (#1416): oil stains and drain grates, so no place draws or builds its own copy (the rule of two,
// .claude/rules/looks.md). Each kind is what its first place made, unchanged.
//
//   oilStainTexture(random, kind):
//     pool   a dark pool with a ragged edge and drips running off it (the barn's bays)
//     blot   a soft dark blot, drawn without a random stream (the rolling road's deck)
//   slurrySpillTexture(random)   slurry spilt and dried, a ragged pool with drops thrown out (under the slurry store's loading pipe, #1489)
//   gratePieces(kind):
//     road   a cast-iron grating of nine bars in a square frame, 0.7 by 0.5 m, bedded in a ring of newer tarmac over a well, silt and leaves against it (Back Lane's
//            drains, #1759)
//     gully  a kerbed square frame flush with the concrete, a dark sump and six slots across it, 0.64 m square (the yard's gully)
//     trap   a downpipe's gully (#1512): a stone kerb 0.34 m square round a dark sump, four bars over it, few enough triangles for one at every pipe
//   buildDrainGrate(lie)   the road grate as a group, in its own materials, laid to the road's surface; `drainHole` is what to cut out of the road for it
//   cattleGridPieces(size, random) (#1480): a cattle grid over its pit, the kerbs and sills its walls, bars kerb to kerb on bearers, silt and leaves
//                       on its floor (the drive's grid; the Moor's, #1760)
//   earthTexture(kind), earthMaterial(kind) (#1358):
//     ramp   a packed earth jump's face, tyre tracks worn up it and its lip packed hard (the jump in Home Ground)
//     bank   rough earth for a bank's sides, a metre a tile
//     wet    olive mud with a few stones and no grass, a metre a tile (#1535)
//     cut    a river's cut bank (#563), 5 m along it by the height of it: wet earth at the foot, drier above, and the turf's ragged lip hanging over it, nothing over that
//     ruts   the two tracks alone, see-through round them, where they run on into the grass
//   wetEarthMaterial() (#1535): the wet kind, laid over the ground and fading into it by its vertices (the brook's edge by the lane's bridge)
//   cutBankMaterial() (#563): the cut kind, cut out along its lip, shaded by its vertices (the river's steep banks)
//
// A grate is a list of pieces, `{ role, geo }` lying flat in its own frame with the ground at y = 0, each `role` naming a material, as the gates
// kit's are, and `addPieces` (kits/gates.ts) puts them into a `Parts` or a bag.

import * as THREE from 'three';
import { canvasTexture, lumpyNoise, paintPixels, worldBox } from '../outbuildingProps.ts';
import type { Random } from '../../core/saveData.ts';
import { streamFor } from '../propStreams.ts';
import { edgeChips, grassStripTexture } from '../roadMesh.ts';
import { chippingGeometry } from './nature.ts';
import { paletteMaterial } from './palette.ts';
import { BED_PICTURE, BED_SHEET, bedPiece, paintDrainBed } from '../drainBed.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { materialBall, rolePieces, sampleRandom, texturePanel, type Kit } from './catalogue.ts';

let yellow: THREE.MeshStandardMaterial | null = null;
/** The yellow of a road's markings, worn by tyres, drawn over the tarmac it lies on from however far off (a bus stop's box, #1548). */
export function yellowMarkingMaterial(): THREE.MeshStandardMaterial {
  yellow ??= new THREE.MeshStandardMaterial({ color: 0xd3a92c, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  yellow.name = 'yellow road marking';
  return yellow;
}

/** A piece of a grate: its geometry, lying flat in the grate's frame, and the material it takes by role. */
export interface GratePiece { role: string; geo: THREE.BufferGeometry }

export const STAIN_KINDS = ['pool', 'blot'];
export const GRATE_KINDS = ['road', 'gully', 'trap'];

/** A dark oil stain with a ragged edge: a soft pool with a few drips running off it, on a transparent ground. */
function pool(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const blob = (x: number, y: number, r: number, a: number): void => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(14,12,10,${a})`);
      g.addColorStop(0.65, `rgba(20,16,12,${a * 0.7})`);
      g.addColorStop(1, 'rgba(20,16,12,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    blob(w / 2, h / 2, 34, 0.75);
    for (let i = 0; i < 7; i++) blob(w / 2 + (random() - 0.5) * 60, h / 2 + (random() - 0.5) * 60, 6 + random() * 14, 0.45 + random() * 0.3);
    for (let i = 0; i < 18; i++) blob(random() * w, random() * h, 1.5 + random() * 3, 0.5); // the drips
  });
}

/** A soft dark blot, clamped at its edges rather than tiled. */
function blot(): THREE.CanvasTexture {
  const tex = canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(12,10,8,0.8)');
    grad.addColorStop(0.6, 'rgba(12,10,8,0.35)');
    grad.addColorStop(1, 'rgba(12,10,8,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** An oil stain of `kind` (STAIN_KINDS), drawn from `random` (which `blot` doesn't need), on a transparent ground. */
export function oilStainTexture(random: Random | null, kind = 'pool'): THREE.CanvasTexture {
  if (kind === 'pool') {
    if (!random) throw new TypeError('a pool of oil is drawn from a random stream'); // drawing it threw
    return pool(random);
  }
  if (kind === 'blot') return blot();
  throw new Error(`no oil stain of kind "${kind}": the kinds are ${STAIN_KINDS.join(', ')}`);
}

/** Slurry spilt on hard ground and dried where it lay, see-through round it: splashes run together, thin and thick in it, and drops thrown out. Laid once. */
export function slurrySpillTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const pools = Array.from({ length: 13 }, (_, i) => { // the biggest where the hose drips, smaller ones off it
      const a = random() * Math.PI * 2;
      const out = i ? 0.08 + random() * 0.2 : 0;
      return { x: 0.5 + Math.cos(a) * out, y: 0.5 + Math.sin(a) * out * 0.8, r: i ? 0.02 + random() * 0.05 : 0.1 };
    });
    const [bendX, bendY, fretX, fretY, thin, grit] = [7, 7, 24, 24, 9, 40].map((n) => lumpyNoise(random, n));
    paintPixels(ctx, w, h, (data) => {
      for (let i = 0; i < w * h; i++) {
        const u = (i % w) / w;
        const v = Math.floor(i / w) / h;
        const x = u + bendX(u, v) * 0.05 + fretX(u, v) * 0.014;
        const y = v + bendY(u, v) * 0.05 + fretY(u, v) * 0.014;
        const wet = pools.reduce((sum, p) => sum + (p.r * p.r) / ((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) + 1e-4), 0);
        const edge = Math.max(0, 0.48 - Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5))) / 0.06; // gone before the tile's edge
        const inside = Math.min(1, Math.max(0, (wet - 0.95) / 0.35)) * Math.min(1, edge); // how far in from its rim, where it dried last and darkest
        const thick = 0.68 + thin(u, v) * 0.22 + grit(u, v) * 0.12 + (random() - 0.5) * 0.2;
        data.set([62, 50, 31, 255 * 0.72 * inside * (1.5 - inside * 0.5) * thick], i * 4);
      }
    });
    for (let i = 0; i < 70; i++) {
      const a = random() * Math.PI * 2;
      const out = 0.24 + random() * random() * 0.23;
      ctx.fillStyle = `rgba(62,50,31,${0.35 + random() * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(w * (0.5 + Math.cos(a) * out), h * (0.5 + Math.sin(a) * out), 0.8 + random() * 3.2, 0.7 + random() * 1.4, a, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export const EARTH_KINDS = ['ramp', 'bank', 'ruts', 'wet', 'cut'];

/** Brown earth's grain over a canvas: mottled light and dark, crumbs, and small stones half in it. */
function earthGrain(ctx: CanvasRenderingContext2D, w: number, h: number, random: Random, base: string, n: number): void {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const x = random() * w;
    const y = random() * h;
    const r = 4 + random() * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = random() < 0.5 ? '40,28,16' : '150,126,92';
    g.addColorStop(0, `rgba(${c},${0.08 + random() * 0.12})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < n * 6; i++) { // crumbs
    ctx.fillStyle = `rgba(${random() < 0.5 ? '52,38,24' : '160,136,100'},${0.25 + random() * 0.35})`;
    ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
  }
  for (let i = 0; i < n / 4; i++) { // stones, each lit above and shadowed below
    const x = random() * w;
    const y = random() * h;
    const r = 1.2 + random() * 3.5;
    const grey = 88 + random() * 40; // stone dulled with earth, never white
    ctx.fillStyle = 'rgba(30,22,14,0.5)';
    ctx.beginPath();
    ctx.ellipse(x + 0.6, y + 0.8, r, r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgb(${grey},${grey - 6},${grey - 16})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A river's cut bank (#563), a tile that meets itself along it: the water's side at the canvas's foot, and over the turf's lip nothing at all. */
function cutBank(ctx: CanvasRenderingContext2D, w: number, h: number, random: Random): void {
  earthGrain(ctx, w, h, random, '#5e5037', 220);
  /** Where the turf's lip hangs to, `x` along: whole waves of the tile, so its ends meet. */
  const lip = (x: number): number => h * (0.27 + 0.035 * Math.sin((x / w) * Math.PI * 4 + 1) + 0.03 * Math.sin((x / w) * Math.PI * 10) + 0.018 * Math.sin((x / w) * Math.PI * 26 + 2));
  for (let i = 0; i < 16; i++) { // faint beds in the earth, level along the river
    ctx.fillStyle = i % 2 ? 'rgba(44,32,19,0.16)' : 'rgba(154,128,88,0.13)';
    for (let x = 0, y = h * (0.3 + random() * 0.5), at = random() * 6, tall = 2 + random() * 5; x < w; x += 8) ctx.fillRect(x, y + 3 * Math.sin((x / w) * Math.PI * 6 + at), 8, tall * (0.6 + 0.4 * Math.sin((x / w) * Math.PI * 8 + at)));
  }
  const damp = ctx.createLinearGradient(0, h, 0, h * 0.25); // wet at the foot, and in the turf's shade under the lip
  for (const [at, a] of [[0, 0.66], [0.25, 0.58], [0.45, 0.26], [0.75, 0], [0.9, 0.3], [1, 0.45]] as const) damp.addColorStop(at, `rgba(26,21,13,${a})`);
  ctx.fillStyle = damp;
  ctx.fillRect(0, 0, w, h);
  const blade = (x: number, y: number, long: number, lean: number, colour: string, wide: number): void => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = wide;
    for (const dx of [-w, 0, w]) {
      if (x + dx < -40 || x + dx > w + 40) continue;
      ctx.beginPath();
      ctx.moveTo(x + dx, y);
      ctx.quadraticCurveTo(x + dx + lean * 0.3, y + long * 0.5, x + dx + lean, y + long);
      ctx.stroke();
    }
  };
  for (let i = 0; i < 70; i++) blade(random() * w, h * (0.3 + random() * 0.12), 14 + random() * 34, (random() - 0.5) * 30, `rgba(${random() < 0.5 ? '128,104,70' : '46,34,21'},0.6)`, 0.8 + random()); // broken roots
  const grass = (): string => (random() < 0.07 ? `rgba(${104 + random() * 30},${104 + random() * 24},${58 + random() * 16},0.9)` : `rgba(${50 + random() * 20},${80 + random() * 24},${32 + random() * 12},0.9)`);
  for (let i = 0; i < 15; i++) { // turf slumped down the face
    const [x, y] = [random() * w, h * (0.42 + random() * 0.26)];
    for (let k = 0; k < 90; k++) blade(x + (random() + random() - 1) * 46, y + (random() + random() - 1) * 20, 6 + random() * 14, (random() - 0.5) * 22, grass(), 1 + random() * 1.4);
  }
  ctx.globalCompositeOperation = 'destination-out'; // nothing over the lip
  ctx.fillStyle = '#000';
  for (let x = 0; x < w; x += 2) ctx.fillRect(x, 0, 2, lip(x) - 10);
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 5200; i++) { // the turf itself, lying over the edge, thinning upwards into the field's own
    const x = random() * w;
    const back = random() ** 1.6;
    blade(x, lip(x) - 6 - back * h * 0.2, 8 + random() * 22, (random() - 0.5) * 34, grass(), 1 + random() * 1.6);
  }
}

/** Two tyre tracks running down a canvas (its v), at `lanes` across it (0..1), each `width` of it: worn darker and smoother, faint tread across. */
function tyreTracks(ctx: CanvasRenderingContext2D, w: number, h: number, random: Random, lanes: readonly number[], width: number, alpha = 1): void {
  for (const lane of lanes) {
    const x0 = lane * w;
    const tw = width * w;
    for (let y = 0; y < h; y += 4) {
      const wobble = Math.sin(y * 0.02 + lane * 9) * tw * 0.12;
      const g = ctx.createLinearGradient(x0 - tw / 2 + wobble, 0, x0 + tw / 2 + wobble, 0);
      g.addColorStop(0, 'rgba(38,26,14,0)');
      g.addColorStop(0.25, `rgba(52,38,22,${0.26 * alpha})`);
      g.addColorStop(0.75, `rgba(52,38,22,${0.26 * alpha})`);
      g.addColorStop(1, 'rgba(38,26,14,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x0 - tw / 2 + wobble, y, tw, 4);
      if (y % 12 === 0 && random() < 0.6) { // the tread's chevrons pressed in, here and there
        ctx.strokeStyle = `rgba(30,20,10,${(0.06 + random() * 0.08) * alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x0 - tw * 0.4 + wobble, y + 4);
        ctx.lineTo(x0 + wobble, y);
        ctx.lineTo(x0 + tw * 0.4 + wobble, y + 4);
        ctx.stroke();
      }
    }
  }
}

/**
 * Earth, by kind (#1358): `ramp` the face of a packed earth jump, one tile over the whole face (u across, v from its foot at the canvas's foot to
 * its lip at the top), smoothed by tyres with two tracks worn darker up it and the lip at the top packed hard, dry and scuffed paler; `bank` rough
 * earth for a bank's sides, clods and roots, a metre a tile; `ruts` the two tracks alone on a transparent ground, to lay where they run on into
 * the grass; `wet` olive mud with a few stones (#1535); `cut` a river's cut bank under its turf (#563). Each drawn once from its own stream.
 */
export function earthTexture(kind = 'ramp'): THREE.CanvasTexture {
  const old = earths.get(kind);
  if (old) return old;
  const random = streamFor(`earth ${kind}`);
  let tex: THREE.CanvasTexture;
  if (kind === 'wet') {
    tex = canvasTexture(256, 256, (ctx, w, h) => earthGrain(ctx, w, h, random, '#665b3b', 70));
  } else if (kind === 'cut') {
    tex = canvasTexture(1024, 256, (ctx, w, h) => cutBank(ctx, w, h, random));
  } else if (kind === 'ramp') {
    tex = canvasTexture(256, 512, (ctx, w, h) => {
      earthGrain(ctx, w, h, random, '#6f583a', 90);
      tyreTracks(ctx, w, h, random, [0.3, 0.7], 0.1);
      const lip = ctx.createLinearGradient(0, 0, 0, h * 0.09);
      lip.addColorStop(0, 'rgba(168,146,108,0.75)');
      lip.addColorStop(1, 'rgba(168,146,108,0)');
      ctx.fillStyle = lip;
      ctx.fillRect(0, 0, w, h * 0.09);
      for (let i = 0; i < 18; i++) { // scuffs and cracks in the hard lip
        ctx.strokeStyle = `rgba(${random() < 0.5 ? '60,44,28' : '200,180,140'},0.5)`;
        ctx.lineWidth = 1;
        const x = random() * w;
        ctx.beginPath();
        ctx.moveTo(x, random() * h * 0.05);
        ctx.lineTo(x + (random() - 0.5) * 16, h * (0.02 + random() * 0.06));
        ctx.stroke();
      }
      const edges = ctx.createLinearGradient(0, 0, w, 0); // looser, darker earth towards the shoulders
      edges.addColorStop(0, 'rgba(50,36,22,0.35)');
      edges.addColorStop(0.12, 'rgba(50,36,22,0)');
      edges.addColorStop(0.88, 'rgba(50,36,22,0)');
      edges.addColorStop(1, 'rgba(50,36,22,0.35)');
      ctx.fillStyle = edges;
      ctx.fillRect(0, 0, w, h);
    });
  } else if (kind === 'bank') {
    tex = canvasTexture(256, 256, (ctx, w, h) => {
      earthGrain(ctx, w, h, random, '#5e4a31', 120);
      // Grass grown up from the bank's foot (the canvas's foot, v = 0), thick at the bottom and thinning as it climbs.
      const sward = ctx.createLinearGradient(0, h, 0, h * 0.55);
      sward.addColorStop(0, 'rgba(84,112,46,0.9)');
      sward.addColorStop(0.45, 'rgba(84,112,46,0.45)');
      sward.addColorStop(1, 'rgba(84,112,46,0)');
      ctx.fillStyle = sward;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
      for (let i = 0; i < 260; i++) {
        const x = random() * w;
        const foot = h - random() * h * 0.45 * random();
        const len = 8 + random() * 26;
        ctx.strokeStyle = random() < 0.2 ? 'rgba(176,160,96,0.7)' : `rgba(${70 + random() * 40},${104 + random() * 40},${40 + random() * 20},0.8)`;
        ctx.lineWidth = 1 + random() * 1.2;
        ctx.beginPath();
        ctx.moveTo(x, foot);
        ctx.quadraticCurveTo(x + (random() - 0.5) * 10, foot - len * 0.6, x + (random() - 0.5) * 16, foot - len);
        ctx.stroke();
      }
      for (let i = 0; i < 26; i++) { // fine roots and the odd grass blade hanging in it
        ctx.strokeStyle = random() < 0.6 ? 'rgba(120,96,62,0.55)' : 'rgba(92,112,54,0.6)';
        ctx.lineWidth = 0.8 + random();
        const x = random() * w;
        const y = random() * h;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + (random() - 0.5) * 20, y + 8, x + (random() - 0.5) * 14, y + 10 + random() * 20);
        ctx.stroke();
      }
    });
    tex.wrapT = THREE.RepeatWrapping;
  } else if (kind === 'ruts') {
    tex = canvasTexture(128, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      tyreTracks(ctx, w, h, random, [0.3, 0.7], 0.22, 1.1);
      for (let i = 0; i < 40; i++) { // bare earth showing through the flattened grass in the tracks
        const x = w * (random() < 0.5 ? 0.3 : 0.7) + (random() - 0.5) * w * 0.12;
        ctx.fillStyle = `rgba(92,70,44,${0.15 + random() * 0.25})`;
        ctx.beginPath();
        ctx.ellipse(x, random() * h, 2 + random() * 5, 4 + random() * 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const fade = ctx.createLinearGradient(0, 0, 0, h); // fading out into the grass at its far end
      ctx.globalCompositeOperation = 'destination-in';
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(0.5, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    });
  } else {
    throw new Error(`no earth of kind "${kind}": the kinds are ${EARTH_KINDS.join(', ')}`);
  }
  tex.wrapS = THREE.RepeatWrapping;
  earths.set(kind, tex);
  return tex;
}
const earths = new Map<string, THREE.CanvasTexture>();

const earthMats = new Map<string, THREE.MeshStandardMaterial>();
let wetEarth: THREE.MeshStandardMaterial | null = null;
/** Wet mud to lay over the ground at the water's edge (#1535), one shared material: a vertex colour with four numbers says how dark it is and how much shows. */
export function wetEarthMaterial(): THREE.MeshStandardMaterial {
  wetEarth ??= new THREE.MeshStandardMaterial({ map: earthTexture('wet'), roughness: 0.75, vertexColors: true, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  wetEarth.name = 'wet earth';
  return wetEarth;
}

let cutEarth: THREE.MeshStandardMaterial | null = null;
/** A river's cut bank (#563), one shared material: solid, so it needs no place among the water's see-through layers. */
export function cutBankMaterial(): THREE.MeshStandardMaterial {
  cutEarth ??= new THREE.MeshStandardMaterial({ map: earthTexture('cut'), roughness: 0.95, vertexColors: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8 }); // (by its slope, each of its triangles met the water at its own height)
  cutEarth.name = 'cut bank';
  return cutEarth;
}

/** Earth's shared material of a kind (`earthTexture`), lit like the ground; `ruts` is see-through round its tracks. Never change or dispose of it. */
export function earthMaterial(kind = 'ramp'): THREE.MeshStandardMaterial {
  const old = earthMats.get(kind);
  if (old) return old;
  const ruts = kind === 'ruts';
  const m = new THREE.MeshStandardMaterial({
    map: earthTexture(kind), roughness: 0.97, transparent: ruts, depthWrite: !ruts, polygonOffset: ruts, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  earthMats.set(kind, m);
  return m;
}

/** The verge's grass (`grassStripTexture`, world/roadMesh.ts) as a ground of its own, a tile every `tile` m, `size` pixels of it, over a patch `across` m wide: the look bench's ground (#2155) and the small farmhouse's lawns (#1513). */
export function grassMaterial(across: number, tile = 1.5, size = 64): THREE.MeshStandardMaterial {
  const t = new THREE.CanvasTexture(grassStripTexture({ size }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(across / tile, across / tile);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
}

/** The same grass with the mesh's own colours over it, for a lawn's mown stripes (#1528). */
export function stripedGrass(grass: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const m = grass.clone();
  m.vertexColors = true;
  return m;
}

const at = (role: string, geo: THREE.BufferGeometry, x: number, y: number, z: number): GratePiece => ({ role, geo: geo.translate(x, y, z) });

/** m: the road drain's iron, half its length along the road and half its width, and how far past it the tarmac is cut out for its bed: along the road, in from the verge and on the verge's side. */
const ROAD_DRAIN = { hx: 0.35, hz: 0.25, ring: 0.14, verge: 0.035 };
/** m: how far the iron lies under the road's surface, and the bars under their frame. */
const SUNK = { frame: 0.006, bars: 0.005 };

/** The hole a road drain is let into, in its own frame, with the verge on its `verge` side (1 is +z). */
export function drainHole(verge: number): { minX: number, maxX: number, minZ: number, maxZ: number } {
  const { hx, hz, ring, verge: by } = ROAD_DRAIN;
  return { minX: -hx - ring, maxX: hx + ring, minZ: verge > 0 ? -hz - ring : -hz - by, maxZ: verge > 0 ? hz + by : hz + ring };
}

/**
 * How a road drain lies: which one, for its own leaves and its odd bar; the road's `surface` and the `ground` under it about its middle, in its own frame and over
 * its origin's height; which side the `verge` is (1 is +z) and which way along x the road falls (`down`).
 */
export interface DrainLie { id?: string; surface?: (x: number, z: number) => number; ground?: (x: number, z: number) => number; verge?: number; down?: number }

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * The road grate (#1759), flush in the road: roles iron (a square frame and bars across the flow) and bed (everything else, on the one sheet of drainBed.ts: the
 * ring of newer tarmac it is set in, its well with water and leaves in the bottom, the silt and leaves against it uphill, the grit fanned out downhill).
 */
function roadGrate({ id = 'bench', surface = () => 0, ground = () => -0.064, verge = 1, down = 1 }: DrainLie = {}): GratePiece[] {
  const random = streamFor(`roadDrain:${id}`);
  const { hx, hz } = ROAD_DRAIN;
  const out: GratePiece[] = [];
  /** `geo`, built flat with its own ups and downs from nought, laid on the road. */
  const lay = (role: string, geo: THREE.BufferGeometry, top: (x: number, z: number) => number = surface): void => {
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + top(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    out.push({ role, geo: geo.index ? geo.toNonIndexed() : geo });
  };
  const edge = (z: number): number => Math.min(z * verge, hz + ROAD_DRAIN.verge + 0.014) * verge; // the tarmac's own edge is a centimetre past this, so nothing is laid past it
  const onRoad = (x: number, z: number): number => surface(x, edge(z));
  /** A box of iron, rusted down its sides and worn on top. */
  const iron = (role: 'frame' | 'bars', w: number, h: number, d: number, x: number, y: number, z: number, worn: number, tone = 1): void => {
    const geo = worldBox(w, h, d, 0.3).toNonIndexed();
    const n = geo.getAttribute('normal');
    const at = geo.getAttribute('position');
    const colour = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) {
      const flat = n.getY(i) > 0.5;
      const k = flat ? 1 : at.getY(i) > 0 ? 0.55 : 0.2; // dark down between them
      const wheel = worn * (0.82 + random() * 0.3);
      colour.set(flat ? [wheel * 0.28 * tone, wheel * 0.72, wheel * 1.5] : [0.5 * k, 0.42 * k, 0.34 * k], i * 3); // (over the rust's picture: the brown taken out of it where it is worn to the iron)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    lay(role, geo.translate(x, y - h / 2, z));
  };
  for (const side of [-1, 1]) {
    iron('frame', 2 * hx, 0.05, 0.04, 0, -SUNK.frame, side * (hz - 0.02), 0.55, 1.25);
    iron('frame', 0.04, 0.05, 2 * hz - 0.08, side * (hx - 0.02), -SUNK.frame, 0, 0.55, 1.25);
  }
  const bars = 9;
  const pitch = (2 * hx - 0.08) / bars;
  const odd = 1 + Math.floor(random() * (bars - 2)); // put in since, and still red with rust
  for (let i = 0; i < bars; i++) {
    const at = -hx + 0.04 + pitch * (i + 0.5);
    iron('bars', 0.032, 0.026, 2 * hz - 0.076, at, -SUNK.frame - SUNK.bars, 0, i === odd ? 0.62 : 1, i === odd ? 1.45 : 1);
  }
  // The well: four walls down from the frame and a floor just over the ground, dark as it is so little down.
  const floor = (x: number, z: number): number => ground(x, z) + 0.009;
  const [wx, wz] = [hx - 0.03, hz - 0.03];
  lay('sump', bedPiece(new THREE.PlaneGeometry(2 * wx, 2 * wz, 4, 3).rotateX(-Math.PI / 2), 'well'), floor);
  for (const [long, x, z, turn] of [[2 * wx, 0, -wz, 0], [2 * wx, 0, wz, Math.PI], [2 * wz, -wx, 0, Math.PI / 2], [2 * wz, wx, 0, -Math.PI / 2]]) {
    const wall = bedPiece(new THREE.PlaneGeometry(long, 1, 1, 1).rotateY(turn).translate(x, 0, z), 'wall');
    const p = wall.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? surface(p.getX(i), p.getZ(i)) - 0.03 : ground(p.getX(i), p.getZ(i)));
    lay('sump', wall, () => 0);
  }
  // The ring: over the road's surface where it runs out past the hole, down in it to the iron, and raised uphill where the silt has washed up.
  const hole = drainHole(verge);
  const lines = (from: number, to: number, marks: readonly number[], step: number): number[] => {
    const all = [from, ...marks, to];
    return all.flatMap((a, i) => (i ? Array.from({ length: Math.ceil((a - all[i - 1]) / step) }, (_, k, { length } = { length: Math.ceil((a - all[i - 1]) / step) }) => all[i - 1] + ((a - all[i - 1]) * (k + 1)) / length) : [a]));
  };
  const xs = lines(BED_PICTURE.minX, BED_PICTURE.maxX, [hole.minX, -hx, hx, hole.maxX], 0.07);
  const zs = lines(BED_PICTURE.minZ, BED_PICTURE.maxZ, [-hz - ROAD_DRAIN.ring, -hz, hz], 0.07); // as it lies with the verge at +z
  const ringAt = (x: number, z: number): number => { // z the same way
    const far = Math.max(0, Math.abs(x) - hx, Math.abs(z) - hz); // m out from the iron
    const dip = 1 - clamp01(Math.max((Math.abs(x) - hx) / ROAD_DRAIN.ring, (-hz - z) / ROAD_DRAIN.ring, (z - hz) / (ROAD_DRAIN.verge + 0.02)));
    const silt = Math.exp(-(((-x * down - hx - 0.07) / 0.09) ** 2)) * Math.exp(-((z - 0.06) ** 2) / 0.05) * 0.013;
    return 0.006 - 0.017 * dip * dip * (3 - 2 * dip) + (far > 0 ? silt : 0);
  };
  const pos: number[] = [];
  const uvs: number[] = [];
  for (let i = 1; i < xs.length; i++) {
    for (let j = 1; j < zs.length; j++) {
      const [x0, x1, z0, z1] = [xs[i - 1], xs[i], zs[j - 1], zs[j]];
      if (Math.abs((x0 + x1) / 2) < hx && Math.abs((z0 + z1) / 2) < hz) continue;
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
        pos.push(x, ringAt(x, z) - (Math.abs(x) <= hx && Math.abs(z) <= hz ? 0.002 : 0), z * verge);
        uvs.push((x * down - BED_PICTURE.minX) / (BED_PICTURE.maxX - BED_PICTURE.minX), 1 - (z - BED_PICTURE.minZ) / (BED_PICTURE.maxZ - BED_PICTURE.minZ));
      }
    }
  }
  if (verge < 0) for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]];
  if (verge < 0) for (let i = 0; i < uvs.length; i += 6) for (let k = 0; k < 2; k++) [uvs[i + 2 + k], uvs[i + 4 + k]] = [uvs[i + 4 + k], uvs[i + 2 + k]];
  const ring = new THREE.BufferGeometry();
  ring.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ring.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  lay('sump', bedPiece(ring, 'ring'), onRoad);
  // Leaves: banked against the iron uphill, a few stuck on the bars and some down in the well.
  const leaf = (x: number, z: number, up: number, top: (px: number, pz: number) => number, shade = 1): void => {
    const s = 0.034 + random() * 0.026;
    const geo = bedPiece(new THREE.PlaneGeometry(s * 1.5, s, 3, 1), 'leaf', Math.floor(random() * 4), shade * (0.7 + random() * 0.4)).rotateX(-Math.PI / 2);
    const p = geo.getAttribute('position');
    const curl = 2 + random() * 9;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getX(i) ** 2 * curl);
    lay('sump', geo.rotateZ((random() - 0.5) * 0.5).rotateX((random() - 0.5) * 0.5).rotateY(random() * Math.PI * 2).translate(x, up, z), (px, pz) => top(px, edge(pz)));
  };
  for (let i = 0; i < 17; i++) leaf(-down * (hx + 0.015 + random() ** 1.6 * 0.17), (random() - 0.3) * 0.42 * verge, 0.016 + random() * 0.016, onRoad);
  for (let i = 0; i < 5; i++) leaf(-down * random() * hx * 0.9, (random() - 0.5) * 0.4, 0.001 + random() * 0.004, surface);
  for (let i = 0; i < 7; i++) leaf((random() - 0.5) * 0.56, (random() - 0.5) * 0.36, 0.005, floor, 0.5);
  // A twig that caught across the bars, and the grit washed past.
  const twig = (from: readonly [number, number], to: readonly [number, number], r: number, up: number): void => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const geo = bedPiece(new THREE.CylinderGeometry(r * 0.6, r, long, 6, 5), 'twig');
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin((p.getY(i) / long) * 7 + r * 900) * 0.006);
    geo.rotateZ(Math.PI / 2).rotateY(Math.atan2(-(from[1] - to[1]), from[0] - to[0])).translate((from[0] + to[0]) / 2, up, (from[1] + to[1]) / 2);
    lay('sump', geo);
  };
  const along = (random() - 0.5) * 0.16;
  twig([-0.2 * down, along - 0.13], [0.17 * down, along + 0.12], 0.0055, -0.0055);
  twig([0.02 * down, along + 0.01], [0.13 * down, along - 0.09], 0.0035, -0.006);
  for (let i = 0; i < 46; i++) {
    const far = random();
    const s = 0.003 + random() ** 2 * 0.006;
    const chip = bedPiece(chippingGeometry(), 'plain', 0, 0.14 + random() * 0.2).scale(s, s * 0.7, s * 0.9).rotateY(random() * 6);
    lay('sump', chip.translate(down * (hx + 0.02 + far * 0.48), 0.0055 + s * 0.3, (0.06 + (random() - 0.5) * (0.24 + far * 0.34)) * verge), onRoad);
  }
  return out;
}

/** The yard's gully grate: roles sump (the dark plate under it) and bars (its kerbed frame and the slots across it). */
function gullyGrate(): GratePiece[] {
  const out = [at('sump', worldBox(0.64, 0.012, 0.64, 1), 0, 0.001, 0)];
  for (const [dx, dz, sx, sz] of [[0, -0.33, 0.7, 0.05], [0, 0.33, 0.7, 0.05], [-0.33, 0, 0.05, 0.6], [0.33, 0, 0.05, 0.6]]) out.push(at('bars', worldBox(sx, 0.03, sz, 0.5), dx, 0.014, dz));
  for (let i = 0; i < 6; i++) out.push(at('bars', worldBox(0.04, 0.022, 0.62, 0.5), -0.25 + i * 0.1, 0.012, 0));
  return out;
}

/** A downpipe's gully: its kerb runs into the ground, so it stands on a slope, with the bars let in at its top over the dark sump, flat strips as nobody sees their undersides. */
function trapGrate(): GratePiece[] {
  const out = [at('sump', new THREE.PlaneGeometry(0.26, 0.26).rotateX(-Math.PI / 2), 0, 0.041, 0)];
  for (const s of [-1, 1]) out.push(at('kerb', worldBox(0.34, 0.2, 0.05, 1), 0, -0.05, s * 0.145), at('kerb', worldBox(0.05, 0.2, 0.24, 1), s * 0.145, -0.05, 0));
  for (let i = 0; i < 4; i++) out.push(at('bars', new THREE.PlaneGeometry(0.024, 0.238).rotateX(-Math.PI / 2), -0.09 + i * 0.06, 0.048, 0));
  return out;
}

/** A drain grate of `kind` (GRATE_KINDS) as pieces. */
export function gratePieces(kind: string): GratePiece[] {
  if (kind === 'road') return roadGrate();
  if (kind === 'gully') return gullyGrate();
  if (kind === 'trap') return trapGrate();
  throw new Error(`no grate of kind "${kind}": the kinds are ${GRATE_KINDS.join(', ')}`);
}

let drainIron: THREE.MeshStandardMaterial | null = null;
let drainBed: THREE.MeshStandardMaterial | null = null;

/** A road drain let into the road's surface, its slots across +x, as two meshes: its iron, and the bed it is set in with what has washed up to it. Cut `drainHole` out of the road for it. */
export function buildDrainGrate(lie: DrainLie = {}): THREE.Group {
  drainIron ??= new THREE.MeshStandardMaterial({ map: paletteMaterial('rust').map, metalness: 0.35, roughness: 0.6, vertexColors: true });
  drainBed ??= new THREE.MeshStandardMaterial({
    map: canvasTexture(BED_SHEET.w, BED_SHEET.h, (ctx, w, h) => paintDrainBed(ctx, w, h, streamFor('roadDrainBed'))), roughness: 0.95, alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide,
  });
  const g = new THREE.Group();
  g.name = 'roadDrain';
  const pieces = roadGrate(lie);
  for (const [name, material] of [['drainIron', drainIron], ['drainBed', drainBed]] as const) {
    const m = new THREE.Mesh(mergeGeometries(pieces.filter((p) => (p.role === 'sump') === (material === drainBed)).map((p) => p.geo)), material);
    m.name = name;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** A cattle grid's piece: its geometry in the grid's frame, the material it takes by role, and a name where a reader finds it by one. */
export interface CattleGridPiece { role: string; geo: THREE.BufferGeometry; name?: string }

/** m: how deep a cattle grid's pit is under its deck, the kerbs and sills running down to its floor as its walls (#1480). */
export const GRID_PIT_DEPTH = 0.45;

/** m: a cattle grid's bars' radius, and how far over the deck their middles are. */
export const GRID_BAR = { r: 0.035, y: 0.085 };
/** One bar of a grid `width` across, along z about its middle. */
export const gridBarGeometry = (width: number): THREE.BufferGeometry => new THREE.CylinderGeometry(GRID_BAR.r, GRID_BAR.r, width - 0.02, 8).rotateX(Math.PI / 2);
/** How far along the road from the grid's middle each of its bars is. */
export const gridBarPlaces = ({ length, pitch }: { length: number, pitch: number }): number[] => Array.from({ length: Math.floor(length / pitch) }, (_, i) => -length / 2 + (i + 0.5) * pitch);

/** Shades a piece's vertices darker and damper down into the pit (white at the deck and above), for a material with vertex colours. */
function dampDown(geo: THREE.BufferGeometry, depth: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const damp = [0.34, 0.36, 0.31];
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, -pos.getY(i) / depth));
    for (let k = 0; k < 3; k++) col[i * 3 + k] = 1 + (damp[k] - 1) * t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** The leaves blown into a pit: small diamonds in four autumn browns, their tips curled up, most of them along the walls' feet. */
function pitLeaves(random: Random, hl: number, hw: number, y: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const tones = [[0.06, 0.03, 0.01], [0.1, 0.05, 0.015], [0.14, 0.08, 0.022], [0.04, 0.024, 0.01]]; // linear: dark wet browns, not tan
  for (let i = 0; i < 150; i++) {
    const x = (random() - 0.5) * (2 * hl - 0.1);
    const z = random() < 0.6 ? (random() < 0.5 ? -1 : 1) * (hw - 0.05 - random() * 0.5) : (random() - 0.5) * (2 * hw - 0.1);
    const a = random() * Math.PI * 2;
    const long = 0.015 + random() * 0.025;
    const half = long * 0.38;
    const ly = y + 0.002 + random() * 0.004;
    const tone = tones[Math.floor(random() * tones.length)];
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const p = (u: number, v: number, lift: number): number[] => [x + u * ca - v * sa, ly + lift, z + u * sa + v * ca];
    const [stem, tip, left, right] = [p(-long, 0, 0.002), p(long, 0, 0.007), p(-long * 0.2, half, 0.001), p(-long * 0.2, -half, 0.001)];
    pos.push(...stem, ...right, ...tip, ...stem, ...tip, ...left);
    for (let k = 0; k < 6; k++) col.push(...tone);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A cattle grid over its pit (#1480), in its own frame: the road along x, the bars lying across it along z, the deck (the road's surface) at y = 0,
 * `length` along the road by `width` across, and the pit exactly that size. Kerbs along each side, their inner faces the pit's side walls, and sills at
 * each end, their inner faces its end walls, run down `depth` to its floor. The bars, one a `pitch`, reach from a centimetre off one kerb to a centimetre
 * off the other, resting on a steel angle along each side wall and on I-section bearers running sill to sill. Silt and leaves lie on
 * the floor, from `random`. Roles: kerb (box faces +x, -x, +y, -y, +z, -z, for its painted top and ends), wall (the sills), floor, steel (the bars), bearer, silt,
 * leaves; the kerbs and sills carry vertex colours, darker and damper down into the pit. The drive's grid (driveProps.ts) and the Moor's (#1760).
 */
export function cattleGridPieces({ length, width, pitch, depth = GRID_PIT_DEPTH }: { length: number, width: number, pitch: number, depth?: number }, random: Random): CattleGridPiece[] {
  const [hl, hw] = [length / 2, width / 2];
  const pieces: CattleGridPiece[] = [];
  // Kerbs from 0.2 m over the deck down past the floor; sills a hand over it, as deep. (Their bottoms 1 cm apart, so no two faces share a plane.)
  const kerbH = 0.2 + depth + 0.01;
  for (const sz of [-1, 1]) {
    const geo = dampDown(worldBox(length + 0.76, kerbH, 0.28, 1).translate(0, 0.2 - kerbH / 2, sz * (hw + 0.14)), depth);
    geo.clearGroups(); // its painted faces in one draw and its bare ones in another, not one a face
    geo.addGroup(0, 18, 0);
    geo.addGroup(18, 18, 3);
    pieces.push({ role: 'kerb', name: 'gridKerb', geo });
  }
  for (const sx of [-1, 1]) pieces.push({ role: 'wall', name: 'gridSill', geo: dampDown(worldBox(0.4, 0.11 + depth, width + 0.1, 1).translate(sx * (hl + 0.2), (0.11 - depth) / 2, 0), depth) });
  // The floor, its edges a centimetre into the walls, its top 5 cm over the walls' feet.
  const floorY = -depth + 0.05;
  pieces.push({ role: 'floor', name: 'gridPitFloor', geo: worldBox(length + 0.02, 0.04, width + 0.02, 1).translate(0, floorY - 0.02, 0) });
  // The bars, just proud of the deck, and what they lie on: each 4 mm into a bearer's top flange and the angles along the side walls.
  pieces.push({ role: 'steel', name: 'gridBars', geo: mergeGeometries(gridBarPlaces({ length, pitch }).map((x) => gridBarGeometry(width).translate(x, GRID_BAR.y, 0))) });
  const top = GRID_BAR.y - GRID_BAR.r + 0.004;
  const span = length + 0.06; // 3 cm into each sill
  const steel: THREE.BufferGeometry[] = [];
  const nb = Math.max(2, Math.round(width / 1.4));
  for (let i = 0; i < nb; i++) {
    const z = -hw + ((i + 0.5) * width) / nb;
    steel.push(worldBox(span, 0.012, 0.1, 1).translate(0, top - 0.006, z), worldBox(span, 0.106, 0.01, 1).translate(0, top - 0.06, z), worldBox(span, 0.012, 0.1, 1).translate(0, top - 0.114, z));
  }
  for (const sz of [-1, 1]) steel.push(worldBox(span, 0.01, 0.087, 1).translate(0, top - 0.005, sz * (hw - 0.0315)), worldBox(span, 0.064, 0.01, 1).translate(0, top - 0.038, sz * (hw - 0.001)));
  pieces.push({ role: 'bearer', name: 'gridBearers', geo: mergeGeometries(steel) });
  // Silt washed to the walls' feet in low mounds, a few out in the middle.
  const silt: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) {
    const r = 0.12 + random() * 0.3;
    const h = 0.025 + random() * 0.04;
    const z = random() < 0.65 ? (random() < 0.5 ? -1 : 1) * (hw - r * 0.5) : (random() - 0.5) * (width - 2 * r);
    const x = (random() - 0.5) * (length - r);
    const sr = r * (0.6 + random() * 0.6);
    silt.push(new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, h, sr).translate(x, floorY - 0.004, z));
  }
  pieces.push({ role: 'silt', name: 'gridSilt', geo: mergeGeometries(silt) });
  pieces.push({ role: 'leaves', name: 'gridLeaves', geo: pitLeaves(random, hl, hw, floorY) });
  return pieces;
}

/** A cattle grid's materials by role (`cattleGridPieces`), its kerbs and walls of the place's own drawn `concrete`: the kerbs' tops and ends painted white over it, worn to its grain. */
export function cattleGridMaterials(concrete: THREE.Texture): Record<string, THREE.Material | THREE.Material[]> {
  const paint = new THREE.MeshStandardMaterial({ map: concrete, color: 0xd8d6cc, roughness: 0.85, metalness: 0 });
  const wall = new THREE.MeshStandardMaterial({ map: concrete, vertexColors: true, roughness: 0.9, metalness: 0 }); // darker and damper down into the pit
  return {
    kerb: [paint, paint, paint, wall, wall, wall], // the tops and ends painted white
    wall,
    floor: paletteMaterial('concrete', { colour: 0x35332e }), // damp, and in shadow under the bars
    steel: paletteMaterial('galvanised'),
    bearer: paletteMaterial('rust', { colour: 0x4a3a2e }), // dark under the bars, not bright galvanised (#1480)
    silt: paletteMaterial('concrete', { colour: 0x5a4630 }),
    leaves: pitMaterial(),
  };
}

let pitLeavesMat: THREE.MeshStandardMaterial | undefined;

/** A cattle grid pit's leaves, in their vertices' browns: shared, so never change or dispose of it. */
export function pitMaterial(): THREE.MeshStandardMaterial {
  return (pitLeavesMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
}

/** A place on a bed of gravel, with where its texture lies there. */
export interface GravelSpot { x: number; y: number; z: number; u: number; v: number }

/** How far across a bed each of its columns is, and m its gravel stands over the ground there: full by the road, and under the grass at its far edge. */
const BED_ACROSS = [0, 0.3, 0.6, 0.85, 1];
const BED_UP = [0.066, 0.06, 0.045, 0.012, -0.05];

/**
 * The bed of gravel a pavement or a footway ends in (#1531, #1520): rows of places from `from` to `to` m along it, `step` apart, each from the road out, and the loose
 * chips over its ragged edge, from row `clear` on. `at` gives the place `t` of the way across the row at `d` m, and `sunk` how far that row is let down, m.
 */
export function gravelEnd(
  { from, to, step, clear, chips, at, sunk, heightAt }: {
    from: number, to: number, step: number, clear: number, chips: number, at: (d: number, t: number) => Omit<GravelSpot, 'y'>, sunk: (d: number) => number,
    heightAt: (x: number, z: number) => number,
  }, random: Random,
): { rows: GravelSpot[][], chips: THREE.BufferGeometry[] } {
  const rows: GravelSpot[][] = [];
  for (let d = from; d <= to + 0.01; d += step) {
    rows.push(BED_ACROSS.map((t, k) => {
      const p = at(d, t);
      return { ...p, y: heightAt(p.x, p.z) + (BED_UP[k] - sunk(d) + (t > 0 && t < 1 ? (random() - 0.5) * 0.012 : 0)) };
    }));
  }
  const loose = edgeChips(rows.slice(clear).map((r) => r[3]), rows.slice(clear).map((r) => r[1]), random, chips).map(({ x, z }) => {
    const size = 0.012 + random() ** 2 * 0.022;
    return chippingGeometry().scale(size, size * 0.6, size * (0.7 + random() * 0.4)).rotateY(random() * Math.PI).translate(x, heightAt(x, z) + size * 0.2, z);
  });
  return { rows, chips: loose };
}

/** A road drain as it is seen, let into a slab of the road, for the bench and the catalogue. */
function drainInRoad(): THREE.Group {
  const g = buildDrainGrate();
  const hole = drainHole(1);
  const tarmac = paletteMaterial('concrete', { colour: 0x4a4b4f });
  const slab = (minX: number, maxX: number, minZ: number, maxZ: number): void => {
    const m = new THREE.Mesh(worldBox(maxX - minX, 0.07, maxZ - minZ, 1), tarmac);
    m.position.set((minX + maxX) / 2, -0.035, (minZ + maxZ) / 2);
    g.add(m);
  };
  slab(hole.minX - 0.7, hole.minX, -1.2, hole.maxZ);
  slab(hole.maxX, hole.maxX + 0.7, -1.2, hole.maxZ);
  slab(hole.minX, hole.maxX, -1.2, hole.minZ);
  const stood = new THREE.Group();
  g.position.y = 0.07;
  return stood.add(g);
}

/** What the ground kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Ground',
  about: 'Oil stains, drain grates, cattle grids and gravel ends for yards and roads, by kind',
  pieces: [
    {
      name: 'gravelEnd', about: 'The bed of gravel a pavement or a footway ends in, as rows of places, and the loose chips over its ragged edge (shown here)',
      takes: '{ from, to, step, clear, chips, at, sunk, heightAt }, random',
      sample: (): THREE.Object3D => {
        const bed = gravelEnd({ from: -0.5, to: 1.5, step: 0.125, clear: 5, chips: 60, at: (d, t) => ({ x: t * (1.8 - d * 0.5), z: d, u: t * (1.8 - d * 0.5), v: d }), sunk: () => 0, heightAt: () => 0 }, sampleRandom());
        return new THREE.Mesh(mergeGeometries(bed.chips), paletteMaterial('gravel'));
      },
    },
    {
      name: 'oilStainTexture', about: 'An oil stain on a transparent ground, laid flat on the yard', takes: 'random, kind', kinds: STAIN_KINDS,
      sample: (kind = 'pool') => texturePanel(oilStainTexture(sampleRandom(), kind), 1.5, 1.5),
    },
    { name: 'slurrySpillTexture', about: 'Slurry spilt on hard ground and dried, on a transparent ground: a ragged pool with drops thrown out', takes: 'random', sample: () => texturePanel(slurrySpillTexture(sampleRandom()), 1.7, 2.1) },
    {
      name: 'gratePieces', about: 'A drain grate as pieces by role (frame, sump and bars, or kerb, sump and bars), lying flat with its slots across +x', takes: 'kind', kinds: GRATE_KINDS,
      sample: (kind = 'road') => rolePieces(gratePieces(kind)),
    },
    {
      name: 'cattleGridPieces', about: 'A cattle grid over its pit by role (kerb, wall, floor, steel, bearer, silt, leaves): bars across z kerb to kerb on bearers, the pit as deep as GRID_PIT_DEPTH', takes: 'size, random',
      sample: () => rolePieces(cattleGridPieces({ length: 3.6, width: 6.6, pitch: 0.16 }, sampleRandom())),
    },
    { name: 'pitMaterial', about: 'A cattle grid pit\'s leaves, coloured in their vertices', takes: 'nothing', sample: () => materialBall(pitMaterial()) },
    { name: 'buildDrainGrate', about: 'A road drain let into the road: iron bars in a frame, in a ring of newer tarmac over its well, with silt, leaves, a twig and grit', takes: '{ id, surface, ground, verge, down }', sample: () => drainInRoad() },
    {
      name: 'earthTexture', about: 'Earth by kind: a jump\'s packed face with its tyre tracks and hard lip, a bank\'s rough side, the tracks alone, or wet mud', takes: 'kind', kinds: EARTH_KINDS,
      sample: (kind = 'ramp') => texturePanel(earthTexture(kind), 1, kind === 'ramp' ? 2 : 1),
    },
    { name: 'wetEarthMaterial', about: 'Wet mud for the water\'s edge, darkened and faded into the ground by its vertices, one shared material', takes: 'nothing', sample: () => materialBall(wetEarthMaterial()) },
    { name: 'cutBankMaterial', about: 'A river\'s cut bank, wet at the foot with the turf hanging over it, cut out along its lip, one shared material', takes: 'nothing', sample: () => materialBall(cutBankMaterial()) },
    { name: 'earthMaterial', about: 'Earth\'s shared material of a kind, the tracks alone see-through', takes: 'kind', sample: () => materialBall(earthMaterial('bank')) },
    { name: 'grassMaterial', about: 'The verge\'s grass as a ground of its own, a tile every 1.5 m: the look bench stands a piece on it, and the small farmhouse\'s lawns are it', takes: 'across, tile, size', sample: () => materialBall(grassMaterial(2)) },
    { name: 'yellowMarkingMaterial', about: 'The yellow of a road\'s markings, one shared material (the bus stops\' boxes)', takes: 'nothing', sample: () => materialBall(yellowMarkingMaterial()) },
    { name: 'stripedGrass', about: '`grassMaterial` with the mesh\'s own colours over it, for a lawn\'s mown stripes (the village street\'s gardens)', takes: 'grass', sample: () => materialBall(stripedGrass(grassMaterial(2))) },
  ],
  helpers: {
    gridBarGeometry: 'one bar of cattleGridPieces, for whoever stands them in numbers',
    gridBarPlaces: 'where along the grid each of those bars lies',
    cattleGridMaterials: 'the materials cattleGridPieces\' roles are drawn in, over the place\'s own concrete',
    drainHole: 'the hole buildDrainGrate is let into, which whoever draws the road cuts out of it (roadMesh.ts cutHoles)',
  },
};
