// The marks on the farm's hard ground (#1416): oil stains and drain grates, so no place draws or builds its own copy (the rule of two,
// .claude/rules/looks.md). Each kind is what its first place made, unchanged.
//
//   oilStainTexture(random, kind):
//     pool   a dark pool with a ragged edge and drips running off it (the barn's bays)
//     blot   a soft dark blot, drawn without a random stream (the rolling road's deck)
//   gratePieces(kind):
//     road   a cast-iron grating of seven slotted bars in a concrete frame, 0.6 by 0.4 m, flush with a road's edge (Back Lane's drains)
//     gully  a kerbed square frame flush with the concrete, a dark sump and six slots across it, 0.64 m square (the yard's gully)
//   buildDrainGrate()   the road grate as a group, in its own materials
//   earthTexture(kind), earthMaterial(kind) (#1358):
//     ramp   a packed earth jump's face, tyre tracks worn up it and its lip packed hard (the jump in Home Ground)
//     bank   rough earth for a bank's sides, a metre a tile
//     ruts   the two tracks alone, see-through round them, where they run on into the grass
//
// A grate is a list of pieces, `{ role, geo }` lying flat in its own frame with the ground at y = 0, each `role` naming a material, as the gates
// kit's are, and `addPieces` (kits/gates.ts) puts them into a `Parts` or a bag.

import * as THREE from 'three';
import { canvasTexture, worldBox } from '../outbuildingProps.ts';
import type { Random } from '../../core/saveData.ts';
import { streamFor } from '../propStreams.ts';
import { grassStripTexture } from '../roadMesh.ts';
import { materialBall, rolePieces, sampleRandom, texturePanel, type Kit } from './catalogue.ts';

/** A piece of a grate: its geometry, lying flat in the grate's frame, and the material it takes by role. */
export interface GratePiece { role: string; geo: THREE.BufferGeometry }

export const STAIN_KINDS = ['pool', 'blot'];
export const GRATE_KINDS = ['road', 'gully'];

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

export const EARTH_KINDS = ['ramp', 'bank', 'ruts'];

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
 * the grass. Each drawn once from its own stream.
 */
export function earthTexture(kind = 'ramp'): THREE.CanvasTexture {
  const old = earths.get(kind);
  if (old) return old;
  const random = streamFor(`earth ${kind}`);
  let tex: THREE.CanvasTexture;
  if (kind === 'ramp') {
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

/** The verge's grass (`grassStripTexture`, world/roadMesh.ts) as a ground of its own, a tile every `tile` m over a patch `across` m wide: the look bench's ground (#2155). */
export function grassMaterial(across: number, tile = 1.5): THREE.MeshStandardMaterial {
  const t = new THREE.CanvasTexture(grassStripTexture());
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(across / tile, across / tile);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
}

const at = (role: string, geo: THREE.BufferGeometry, x: number, y: number, z: number): GratePiece => ({ role, geo: geo.translate(x, y, z) });

/** The road grate: roles frame (its concrete), sump (the dark below the bars) and bars (cast iron). Its slots run across +x. */
function roadGrate(): GratePiece[] {
  const out = [at('frame', new THREE.BoxGeometry(0.7, 0.04, 0.5), 0, 0, 0), at('sump', new THREE.BoxGeometry(0.6, 0.02, 0.4), 0, 0.022, 0)];
  for (let i = 0; i < 7; i++) out.push(at('bars', new THREE.BoxGeometry(0.045, 0.025, 0.4), -0.27 + i * 0.09, 0.04, 0));
  for (const z of [-0.19, 0.19]) out.push(at('bars', new THREE.BoxGeometry(0.6, 0.025, 0.03), 0, 0.04, z));
  return out;
}

/** The yard's gully grate: roles sump (the dark plate under it) and bars (its kerbed frame and the slots across it). */
function gullyGrate(): GratePiece[] {
  const out = [at('sump', worldBox(0.64, 0.012, 0.64, 1), 0, 0.001, 0)];
  for (const [dx, dz, sx, sz] of [[0, -0.33, 0.7, 0.05], [0, 0.33, 0.7, 0.05], [-0.33, 0, 0.05, 0.6], [0.33, 0, 0.05, 0.6]]) out.push(at('bars', worldBox(sx, 0.03, sz, 0.5), dx, 0.014, dz));
  for (let i = 0; i < 6; i++) out.push(at('bars', worldBox(0.04, 0.022, 0.62, 0.5), -0.25 + i * 0.1, 0.012, 0));
  return out;
}

/** A drain grate of `kind` (GRATE_KINDS) as pieces. */
export function gratePieces(kind: string): GratePiece[] {
  if (kind === 'road') return roadGrate();
  if (kind === 'gully') return gullyGrate();
  throw new Error(`no grate of kind "${kind}": the kinds are ${GRATE_KINDS.join(', ')}`);
}

/** A road drain: the road grate, 0.6 by 0.4 m in a 0.7 by 0.5 m frame, flush with the carriageway's edge, as a group of meshes. Lies flat, its slots across +x. */
export function buildDrainGrate(): THREE.Group {
  const g = new THREE.Group();
  const grit = canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#8f8d86';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = i % 3 ? 'rgba(60,58,52,0.35)' : 'rgba(190,188,178,0.4)';
      ctx.fillRect((i * 37) % w, (i * 53) % h, 2, 2);
    }
    ctx.fillStyle = 'rgba(70,64,50,0.3)'; // silt in the corners
    ctx.fillRect(0, 0, 10, h);
  });
  const mats: Partial<Record<string, THREE.Material>> = {
    frame: new THREE.MeshStandardMaterial({ map: grit, roughness: 1 }),
    sump: new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 1 }),
    bars: new THREE.MeshStandardMaterial({ color: 0x23262a, metalness: 0.5, roughness: 0.55 }),
  };
  for (const p of gratePieces('road')) g.add(new THREE.Mesh(p.geo, mats[p.role]));
  return g;
}

/** What the ground kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'Ground',
  about: 'Oil stains and drain grates for yards and roads, by kind',
  pieces: [
    {
      name: 'oilStainTexture', about: 'An oil stain on a transparent ground, laid flat on the yard', takes: 'random, kind', kinds: STAIN_KINDS,
      sample: (kind = 'pool') => texturePanel(oilStainTexture(sampleRandom(), kind), 1.5, 1.5),
    },
    {
      name: 'gratePieces', about: 'A drain grate as pieces by role (frame, sump, bars), lying flat with its slots across +x', takes: 'kind', kinds: GRATE_KINDS,
      sample: (kind = 'road') => rolePieces(gratePieces(kind)),
    },
    { name: 'buildDrainGrate', about: 'A road drain: the road grate in its concrete frame, flat, its slots across +x', takes: 'nothing', sample: () => buildDrainGrate() },
    {
      name: 'earthTexture', about: 'Earth by kind: a jump\'s packed face with its tyre tracks and hard lip, a bank\'s rough side, or the tracks alone', takes: 'kind', kinds: EARTH_KINDS,
      sample: (kind = 'ramp') => texturePanel(earthTexture(kind), 1, kind === 'ramp' ? 2 : 1),
    },
    { name: 'earthMaterial', about: 'Earth\'s shared material of a kind, the tracks alone see-through', takes: 'kind', sample: () => materialBall(earthMaterial('bank')) },
    { name: 'grassMaterial', about: 'The verge\'s grass as a ground of its own, a tile every 1.5 m: the look bench stands a piece on it', takes: 'across, tile', sample: () => materialBall(grassMaterial(2)) },
  ],
};
