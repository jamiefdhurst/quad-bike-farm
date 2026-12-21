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
//
// A grate is a list of pieces, `{ role, geo }` lying flat in its own frame with the ground at y = 0, each `role` naming a material, as the gates
// kit's are, and `addPieces` (kits/gates.ts) puts them into a `Parts` or a bag.

import * as THREE from 'three';
import { canvasTexture, worldBox } from '../outbuildingProps.ts';
import type { Random } from '../../core/saveData.ts';
import { rolePieces, sampleRandom, texturePanel, type Kit } from './catalogue.ts';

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
  ],
};
