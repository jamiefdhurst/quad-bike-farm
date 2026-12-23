// The drawing of autumn (autumn.js): the trees' leaves turned, conkers under the oaks, and leaves coming down round the camera.

import * as THREE from 'three';
import { tiledInstances } from './tiledInstances.ts';
import { AUTUMN_TINTS, LEAF_COLOURS, conkerSpots } from './autumn.ts';
import { matrixAt } from './hillProps.ts';
import { meshMaterials, hasMapAndColour, type LoadedModels } from './assets.ts';
import { LEAF_KINDS, treeLeafMaterial } from './kits/nature.ts';
import type { BuildContext } from './buildContext.ts';
import type { DrawDistance } from './tiledInstances.ts';

/**
 * Turns the leaves of the oaks, bushes and hedges: the cut-out leaf materials (assets.ts) get an orange or gold tint, each model its own. A name
 * that is a kind of landmark leaf with `Leaves` after it (`oakLeaves`) tints that kind's one material in the nature kit (#955), which every
 * landmark tree of the kind is built with afterwards.
 */
export function applyAutumnTint(models: LoadedModels, tints: Record<string, number[]> = AUTUMN_TINTS): void {
  const done = new Set<THREE.Material>();
  for (const [name, [r, g, b]] of Object.entries(tints)) {
    const kind = LEAF_KINDS.find((k) => `${k}Leaves` === name);
    if (kind) {
      treeLeafMaterial(kind).color.setRGB(r, g, b);
      continue;
    }
    models[name]?.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of meshMaterials(o)) {
        if (!m || done.has(m) || !hasMapAndColour(m) || !m.map || m.alphaTest !== 0.5) continue; // the leaves, not the bark
        m.color.setRGB(r, g, b);
        done.add(m);
      }
    });
  }
}

/** The wood's trees from the nature kit (#848), each by its kind. */
export type WoodKind = 'ash' | 'beech' | 'birch' | 'hazel' | 'holly';

/**
 * Each of the wood's new kinds turning its own colour (#848), multiplied into its leaf sprays as the wood is built on an autumn day (the atlas's
 * leaves are green, so gold is well over 1 in red): birch butter yellow, beech copper, ash late and still green, hazel yellow, holly evergreen. The
 * oaks keep `AUTUMN_TINTS`' gold and orange.
 */
export const WOOD_AUTUMN: Record<WoodKind, readonly [number, number, number]> = {
  birch: [2.7, 1.6, 0.4],
  beech: [2.7, 1.0, 0.32],
  ash: [1.15, 1.06, 0.8],
  hazel: [2.4, 1.5, 0.45],
  holly: [1, 1, 1],
};
/** And in winter, dull and dark as the oaks are (`WINTER_TINTS`), the holly as it always is. */
export const WOOD_WINTER: Record<WoodKind, readonly [number, number, number]> = {
  birch: [0.8, 0.66, 0.45],
  beech: [0.85, 0.55, 0.35],
  ash: [0.72, 0.62, 0.44],
  hazel: [0.72, 0.62, 0.44],
  holly: [1, 1, 1],
};

/** Conkers lying round the foot of each oak in the wood: tiny shiny brown spheres, one tiled mesh set (so they cull and hide with distance). */
export function buildConkers(
  { scene, heights, drawDistance }: Pick<BuildContext, 'scene' | 'heights'> & { drawDistance?: DrawDistance | null },
  woods: Parameters<typeof conkerSpots>[1], trees: Parameters<typeof conkerSpots>[0], perTree: number, random: () => number,
): THREE.Group | null {
  const spots = conkerSpots(trees, woods, perTree, random);
  if (!spots.length) return null;
  const geo = new THREE.SphereGeometry(0.032, 6, 4);
  geo.scale(1, 0.85, 1);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const matrices = spots.map(([x, z]) => matrixAt(x, heights.heightAt(x, z) + 0.01, z, random() * Math.PI * 2, 0.8 + random() * 0.5));
  const colors = spots.map(() => new THREE.Color().setHSL(0.05 + random() * 0.03, 0.65, 0.12 + random() * 0.1));
  const group = tiledInstances(geo, material, matrices, { colors, name: 'conkers' });
  scene.add(drawDistance ? drawDistance.add(group, 'coverDistance') : group);
  return group;
}

const LEAVES = 300;
const RADIUS = 14; // metres round the camera
const HEIGHT = 9;
const FALL = 0.9; // m/s: leaves come down slower than snow, tumbling

/** Leaves drifting down round the camera, in a cylinder that moves with you. How many show is how many are in the air here (autumn.js). Snow's cousin (effects/snow.ts). */
export class LeafFall {
  declare pos: Float32Array;
  declare leaves: Float32Array;
  declare material: THREE.PointsMaterial;
  declare points: THREE.Points;
  declare time: number;
  declare random: () => number;

  constructor(scene: THREE.Object3D, random: () => number) {
    this.random = random; // where each leaf starts again, and its sway
    this.pos = new Float32Array(LEAVES * 3);
    this.leaves = new Float32Array(LEAVES * 4); // each leaf's x, y, z relative to the camera, and its own sway phase
    const colours = new Float32Array(LEAVES * 3);
    for (let i = 0; i < LEAVES; i++) {
      this.respawn(i, this.random() * HEIGHT);
      colours.set(LEAF_COLOURS[i % LEAF_COLOURS.length], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    this.material = new THREE.PointsMaterial({ size: 0.16, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
    this.time = 0;
  }

  respawn(i: number, y = HEIGHT): void {
    const a = this.random() * Math.PI * 2;
    const r = Math.sqrt(this.random()) * RADIUS;
    this.leaves[i * 4] = Math.cos(a) * r;
    this.leaves[i * 4 + 1] = y - HEIGHT * 0.4;
    this.leaves[i * 4 + 2] = Math.sin(a) * r;
    this.leaves[i * 4 + 3] = this.random() * Math.PI * 2;
  }

  /** `count` how many leaves are in the air, `wind` how windy (1 normal), `light` 0..1 how bright it is (the leaves darken at night). */
  update(dt: number, camera: { position: THREE.Vector3 }, count: number, wind = 1, light = 1): void {
    const n = Math.min(LEAVES, count);
    this.points.visible = n > 0;
    this.material.color.setScalar(0.25 + 0.75 * light);
    if (!n) return;
    this.time += dt;
    const { x: cx, y: cy, z: cz } = camera.position;
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      const phase = this.leaves[k + 3];
      this.leaves[k] += (0.5 * wind + Math.cos(this.time * 1.7 + phase) * 0.9) * dt;
      this.leaves[k + 1] -= FALL * (0.6 + 0.8 * ((phase * 7) % 1)) * dt;
      this.leaves[k + 2] += (0.2 * wind + Math.sin(this.time * 1.3 + phase) * 0.9) * dt;
      if (this.leaves[k + 1] < -HEIGHT * 0.4 || Math.hypot(this.leaves[k], this.leaves[k + 2]) > RADIUS) this.respawn(i);
      this.pos.set([cx + this.leaves[k], cy + this.leaves[k + 1], cz + this.leaves[k + 2]], i * 3);
    }
    this.points.geometry.setDrawRange(0, n);
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
