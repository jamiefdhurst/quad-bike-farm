// The bale spike (#1420): the spike and its carriage plate, drawn once for the tractor's mast (vehicle/tractorModel.ts, items/baleSpike.ts) and for
// the spare that stands parked in the stackyard (yardKit.ts `buildStackyardKit`), so the two are one thing and can't drift apart (the rule of two, #1413).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paintedSteelTexture } from './metal.ts';
import { canvasTexture } from '../outbuildingProps.ts';
import type { Random } from '../../core/saveData.ts';
import { sampleRandom, texturePanel, type Kit } from './catalogue.ts';

export const SPIKE_RAIL_Z = -1.78; // the bale spike's mast, behind the tractor's lift housing (in the tractor's frame, the back at -z)
export const SPIKE_PLATE_Z = -1.85; // and its plate on the carriage, where the spike starts (it points out of the back)

/** What the carriage is drawn in: the plate, the blocks that run on the mast's rails, the spike and the boss it screws into. */
export interface SpikeMaterials { plate: THREE.Material; block: THREE.Material; spike: THREE.Material; boss: THREE.Material }
/** And the spare's stand, and the pins its legs hang on. */
export interface SpareMaterials extends SpikeMaterials { stand: THREE.Material; pin: THREE.Material }

function add(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  parent.add(m);
  return m;
}

function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D): THREE.Mesh {
  const m = add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat, parent);
  m.position.set(x, y, z);
  return m;
}

/**
 * The spike and its carriage, built into `parent` in the tractor's frame (the plate at z `SPIKE_PLATE_Z`, its middle at y 0): a plate wide enough to
 * reach the blocks either side that run on the mast's rails, a 1.5 m spike tapering out of the back and the boss it screws into.
 */
export function baleSpikeCarriage(parent: THREE.Object3D, m: SpikeMaterials): void {
  rbox(0.64, 0.34, 0.05, 0.02, m.plate, 0, 0, SPIKE_PLATE_Z, parent);
  for (const s of [-1, 1]) rbox(0.07, 0.5, 0.1, 0.02, m.block, s * 0.3, 0, SPIKE_RAIL_Z - 0.05, parent);
  add(new THREE.CylinderGeometry(0.014, 0.05, 1.5, 12).rotateX(-Math.PI / 2), m.spike, parent).position.set(0, 0, SPIKE_PLATE_Z - 0.75);
  add(new THREE.CylinderGeometry(0.065, 0.065, 0.08, 12).rotateX(-Math.PI / 2), m.boss, parent).position.set(0, 0, SPIKE_PLATE_Z - 0.06);
}

/** The spike's steel: matt black with faint mottling and a few bright scuffs along it where bales have slid on, and no rust (the tractor's is clean). */
export function spikeSteelTexture(random: Random): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2b2d2e';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      const x = random() * w;
      const y = random() * h;
      const r = 6 + random() * 24;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const c = random() < 0.5 ? '0,0,0' : '255,255,255';
      g.addColorStop(0, `rgba(${c},0.06)`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 18; i++) { // scuffs along the spike (v runs along it)
      ctx.fillStyle = `rgba(150,152,150,${0.08 + random() * 0.1})`;
      ctx.fillRect(random() * w, random() * h, 1, 6 + random() * 30);
    }
  });
}

/** The spare's materials: the tractor's red, its rusty plate, the bare steel spike and the dark boss, each painted steel weathered as a spare left out. */
export function spikeMaterials(random: Random): SpareMaterials {
  const painted = (base: string, rust: number, roughness: number, metalness: number): THREE.MeshStandardMaterial => {
    const map = paintedSteelTexture(random, base, rust);
    map.anisotropy = 8; // the skids' long thin tops are seen edge on, and stippled without it
    return new THREE.MeshStandardMaterial({ map, roughness, metalness });
  };
  const red = painted('#b02a20', 0.35, 0.5, 0.1); // the canvas wear (chalk, grime) read as wood grain and stippled at range, so it stays as round 3 had it
  const spike = new THREE.MeshStandardMaterial({ map: spikeSteelTexture(random), roughness: 0.55, metalness: 0.6 }); // clean matt black, as the tractor's is
  return { plate: painted('#4b3a2e', 0.9, 0.7, 0.5), block: red, spike, boss: painted('#353738', 0.1, 0.65, 0.35), stand: red, pin: spike };
}

/** Where the spare's spike rides: its middle above the ground, and the plate's z (the spike points to -z), so the spare's footprint centres on its origin. */
export const SPARE = { height: 0.6, plateZ: 0.72 };

/**
 * A spare bale spike parked off the tractor, as a three-point linkage tool stands: the carriage from `baleSpikeCarriage`, the spike level at
 * `SPARE.height`, on a parking stand of two legs pinned under the blocks and a foot (a skid under each leg running forward beneath the spike, so it
 * can't tip on its nose, and a bar across their backs). The ground at y 0, the spike pointing to -z.
 */
export function spareBaleSpike(m: SpareMaterials): THREE.Group {
  const g = new THREE.Group();
  g.name = 'spareBaleSpike';
  const carriage = new THREE.Group();
  carriage.name = 'spikeCarriage';
  baleSpikeCarriage(carriage, m);
  carriage.position.set(0, SPARE.height, SPARE.plateZ - SPIKE_PLATE_Z);
  g.add(carriage);
  const stand = new THREE.Group();
  stand.name = 'spikeStand';
  const legZ = SPARE.plateZ + (SPIKE_RAIL_Z - 0.05 - SPIKE_PLATE_Z); // under the blocks
  const blockFoot = SPARE.height - 0.25;
  for (const s of [-1, 1]) {
    const top = blockFoot + 0.04; // up inside the block's foot, where it is pinned
    rbox(0.05, top - 0.045, 0.05, 0.008, m.stand, s * 0.3, (top + 0.045) / 2, legZ, stand); // the leg, from inside the skid up into the block
    const pinY = blockFoot + 0.025; // high enough that the head and washer sit wholly on the block's side, and still through the leg's top
    add(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 8).rotateZ(Math.PI / 2), m.pin, stand).position.set(s * 0.3, pinY, legZ); // its pin through block and leg
    for (const e of [-1, 1]) { // a head one end and a washer the other, each 1 mm into the block's side
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 10).rotateZ(Math.PI / 2), m.pin, stand).position.set(s * 0.3 + e * 0.04, pinY, legZ);
    }
    rbox(0.08, 0.05, 1.45, 0.01, m.stand, s * 0.3, 0.025, 0.125, stand); // the skid, back past the leg and forward under most of the spike, so it looks as steady as it is
  }
  rbox(0.52, 0.04, 0.06, 0.008, m.stand, 0, 0.02, legZ, stand); // the bar across, its ends inside the skids and its top below theirs
  g.add(stand);
  g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); // as the yard's merged groups do, so it stands on its shadow on the bench too
  return g;
}

/** What the bale spike kit holds (#1895, catalogue.ts). */
export const KIT: Kit = {
  name: 'The bale spike',
  about: 'The tractor\'s bale spike on its carriage, and a spare of it parked on a stand',
  helpers: {
    spikeMaterials: 'the spare\'s materials in the tractor\'s colours, for the stackyard (the tractor hands in its own)',
  },
  pieces: [
    { name: 'spikeSteelTexture', about: 'A bale spike\'s clean matt black steel, mottled and scuffed along it', takes: 'random', sample: () => texturePanel(spikeSteelTexture(sampleRandom())) },
    {
      name: 'baleSpikeCarriage', about: 'The spike and its carriage plate, built into a group in the tractor\'s frame: the tractor\'s mast and the spare both use it',
      takes: 'parent, materials',
      sample: (): THREE.Group => {
        const g = new THREE.Group();
        baleSpikeCarriage(g, spikeMaterials(sampleRandom()));
        return g;
      },
    },
    {
      name: 'spareBaleSpike', about: 'A spare of the tractor\'s bale spike parked on a stand of two legs and a foot, for the stackyard',
      takes: 'materials', sample: () => spareBaleSpike(spikeMaterials(sampleRandom())),
    },
  ],
};
