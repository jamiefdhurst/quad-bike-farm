// The farm's oaks as the world stands them (#2463): four shapes grown once a season from the oak kit, near and far, and dealt to the places the builders hand over.
// A builder still chooses between two, as it did when they were two downloaded models, so every draw from its stream is as it was; each of its two lists is
// shared between two shapes by where a tree stands, so no place, size or turn depends on how many shapes there are.

import * as THREE from 'three';
import { swayMaterials } from '../effects/windSway.ts';
import { AUTUMN_TINTS, WINTER_TINTS } from './autumn.ts';
import { FIELD_OAKS, fieldOakMaterial, fieldOakModel, fieldOakStream } from './kits/oak.ts';

/** How the oaks' leaves are coloured: green, turned, or dull. */
export type OakSeason = 'green' | 'autumn' | 'winter';
/** The season's oaks, from what a builder is told of the day. */
export const oakSeason = ({ autumn = false, winter = false }: { autumn?: boolean, winter?: boolean }): OakSeason => (autumn ? 'autumn' : winter ? 'winter' : 'green');

/** One shape of oak: the whole tree, and the light one drawn in its place far off. */
export interface FieldOak { near: THREE.Mesh; far: THREE.Mesh }

/** How many shapes each of a builder's two lists is dealt into. */
const SHARE = FIELD_OAKS.length / 2;
const grown = new Map<OakSeason, FieldOak[]>();

/** The leaves' colour for shape `i`, by turns burnt orange and gold in autumn, so a wood is not one colour. */
function leafTint(i: number, season: OakSeason): readonly [number, number, number] {
  if (season === 'green') return i % 2 ? [1.12, 1.06, 0.92] : [1.18, 1.1, 0.96]; // a little over the atlas's own green, and not all one
  const tints = season === 'autumn' ? AUTUMN_TINTS : WINTER_TINTS;
  const [r = 1, g = 1, b = 1] = i % 2 ? tints.fieldOakGold : tints.fieldOak;
  return [r, g, b];
}

/** The farm's oaks in `season`'s leaves, each grown the first time they are asked for, all in one material that leans in the wind. */
export function fieldOaks(season: OakSeason = 'green'): FieldOak[] {
  let oaks = grown.get(season);
  if (oaks) return oaks;
  const material = fieldOakMaterial();
  oaks = FIELD_OAKS.map(({ name }, i) => {
    const { near, far } = fieldOakModel(fieldOakStream(i), i, { leaf: leafTint(i, season) });
    const mesh = (geometry: THREE.BufferGeometry, called: string): THREE.Mesh => Object.assign(new THREE.Mesh(geometry, material), { name: called });
    return { near: mesh(near, `oak ${name}`), far: mesh(far, `far oak ${name}`) };
  });
  const [first] = oaks;
  if (first) swayMaterials(first.near, 'tree', 8); // the metres are at the top in an ordinary wind (wind.ts); one material, patched once
  grown.set(season, oaks);
  return oaks;
}

/** Which of `count` the tree standing at (x, z) is: from the place alone, so nothing is drawn for it. */
export function oakShareAt(x: number, z: number, count = SHARE): number {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return Math.floor((v - Math.floor(v)) * count) % count;
}

/** A builder's two lists of placed oaks as one list for each shape of `FIELD_OAKS`, every matrix in one of them as it was. */
export function dealOaks(lists: ReadonlyArray<readonly THREE.Matrix4[]>): THREE.Matrix4[][] {
  const dealt = FIELD_OAKS.map((): THREE.Matrix4[] => []);
  lists.forEach((list, v) => {
    for (const m of list) dealt[v * SHARE + oakShareAt(m.elements[12], m.elements[14])]?.push(m);
  });
  return dealt;
}
