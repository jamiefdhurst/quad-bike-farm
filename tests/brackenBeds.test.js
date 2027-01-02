import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createHash } from 'node:crypto';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { headlessContext } from './helpers/worldModels.js';
import { buildOne } from './helpers/pitHillWood.js';
import { seeded } from '../src/world/propStreams.ts';
import { brackenModel, brackenHeight, brackenDown, OLD_BRACKEN_DRAWS } from '../src/world/kits/nature.ts';
import { frondGeometry } from '../src/world/hillProps.ts';
import { brackenStands, moorColours } from '../src/world/moorCover.ts';

// The bracken as beds of overlapping fronds on the Moor and the hill (#2210): each patch stands where its old plant stood, for no more triangles, and its shape follows the date.

const on = (month, dom = 15) => brackenStands({ month, dom });
/** Every height a patch's corners stand at on a day, m, for an instance sized `tall` up and down, by the same sums as the material's vertex shader, which has them written out in GLSL: change one with the other. */
const heightsOn = (geo, date, tall) => {
  const { grown, fallen } = brackenStands(date);
  const [p, f] = [geo.getAttribute('position'), geo.getAttribute('fallen')];
  return Array.from({ length: p.count }, (_, i) => { const d = brackenDown(f.getW(i), fallen); return brackenHeight(p.getY(i) * grown * (1 - d) + f.getY(i) * d, tall); });
};
const SIZES = [0.56, 0.8, 1, 1.25, 1.56]; // what the Moor and the hill deal, up and down: 0.7 to 1.3, by 0.8 to 1.2

describe('a patch of a bracken bed (#2210)', () => {
  const geo = brackenModel(seeded(5));
  it('costs no more triangles than the plant of four fronds it takes the place of', () => {
    const old = frondGeometry(seeded(5), 4, 0.95, 0.17, 0.45).getAttribute('position').count / 3;
    expect(old).toBe(64);
    expect(geo.getAttribute('position').count / 3).toBeLessThanOrEqual(old);
  });
  it('skips as many numbers as the old plant drew', () => {
    let n = 0;
    frondGeometry(() => (n++, 0.5), 4, 0.95, 0.17, 0.45);
    expect(n).toBe(OLD_BRACKEN_DRAWS);
  });
  it('stands 0.6 to 1.2 m at midsummer and lies in a mat 20 to 40 cm deep in winter, at every size dealt', () => {
    for (const tall of SIZES) {
      const summer = Math.max(...heightsOn(geo, { month: 6, dom: 15 }, tall));
      expect(summer).toBeGreaterThanOrEqual(0.6);
      expect(summer).toBeLessThanOrEqual(1.2);
      const winter = heightsOn(geo, { month: 0, dom: 15 }, tall);
      expect(Math.max(...winter)).toBeGreaterThanOrEqual(0.2);
      expect(Math.max(...winter)).toBeLessThanOrEqual(0.4);
      expect(winter.filter((y) => y > 0.08).length).toBeGreaterThan(winter.length * 0.4); // humped, not flat on the ground
    }
  });
  it('holds its fronds near flat, tilted every way, and reaches far enough to run into the next patch', () => {
    const p = geo.getAttribute('position');
    const at = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
    const first = 14 * 2 * 3; // the whole fronds, after the three cards of stalks and the eleven sprays
    const flat = [];
    let reach = 0;
    for (let i = first; i < p.count; i += 9) flat.push(Math.abs(at(i + 1).sub(at(i)).cross(at(i + 2).sub(at(i))).normalize().y));
    for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)));
    expect(flat.length).toBe(12);
    expect(Math.min(...flat)).toBeGreaterThan(0.6); // none on its edge
    expect(Math.min(...flat)).toBeLessThan(0.95);
    expect(reach).toBeGreaterThan(1.45); // half way to the next, at 45 patches within 8 m, and over it
  });
});

describe('the bracken through the year (#2210)', () => {
  it('is a mat in winter, short in May, full grown in summer, and turning with some of it down in October', () => {
    expect(on(0)).toEqual({ grown: 0.35, fallen: 1, turned: 1 });
    expect(on(6)).toEqual({ grown: 1, fallen: 0, turned: 0 });
    expect(on(4, 10).grown).toBeLessThan(0.7);
    expect(on(4, 10).fallen).toBe(0);
    const october = on(9);
    expect(october.fallen).toBeGreaterThan(0.1);
    expect(october.fallen).toBeLessThan(0.6);
    expect(october.turned).toBeGreaterThan(0.3);
    expect(on(11)).toMatchObject({ fallen: 1, turned: 1 });
  });
  it('brings every frond down by winter and none in summer, a few at a time between', () => {
    for (const turn of [0, 0.3, 0.7, 1]) { expect(brackenDown(turn, 0)).toBe(0); expect(brackenDown(turn, 1)).toBe(1); }
    expect(brackenDown(0, 0.4)).toBe(1);
    expect(brackenDown(1, 0.4)).toBe(0);
  });
});

describe('the bracken on the Moor and the hill (#2210)', () => {
  let hill;
  let moor;
  let ground;
  const params = { roughDistance: 75 };
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: () => fakeCanvas() });
    hill = buildOne('buildHill').scene.getObjectByName('bracken');
    const { buildMoorProps } = await import('../src/world/moorProps.ts');
    const stub = new Proxy(function () {}, { get: () => stub, apply: () => stub });
    const c = { ...headlessContext(), fixedBox: () => {}, physics: stub, RAPIER: stub, drawDistance: { params, add: (g) => g } };
    moor = buildMoorProps(c);
    ground = c.scene.getObjectByName('moor bracken');
  });
  const tiles = (group) => { const out = []; group.traverse((o) => { if (o instanceof THREE.InstancedMesh) out.push(o); }); return out; };
  it('stands every patch on the hill where main had its plant, the same size and turned the same way', () => {
    const at = tiles(hill).flatMap((o) => Array.from({ length: o.count }, (_, i) => Array.from(o.instanceMatrix.array.slice(i * 16, i * 16 + 16), (v) => v.toFixed(4)).join()));
    expect(at.length).toBe(4492); // the 4,500 dealt, without the 8 on the ground worn round the moor gate
    expect(createHash('sha1').update(at.sort().join('\n')).digest('hex').slice(0, 12)).toBe('52f22408677d');
  });
  it('colours and stands the hill\'s beds by the date, with the Moor\'s', () => {
    const [onHill, onMoor] = [hill, ground].map((g) => [...new Set(tiles(g).map((o) => o.material))]);
    expect(onHill.length).toBe(1);
    expect(onHill).toEqual(onMoor);
    const seen = [[6, 15], [9, 15], [0, 15]].map(([month, dom]) => {
      moor.setDate({ month, dom });
      expect(onHill[0].color.getHex()).toBe(moorColours({ month, dom }).bracken);
      const { grown, fallen, turned } = brackenStands({ month, dom });
      expect(onHill[0].userData.stand.value.toArray()).toEqual([grown, fallen, turned]);
      return onHill[0].color.getHex();
    });
    expect(new Set(seen).size).toBe(3);
  });
  it('takes the snow as a plant does, and is drawn to the Moor\'s draw distance', () => {
    const [mesh] = tiles(hill);
    expect(mesh.material.userData.snowPlant).toBe(true);
    expect(mesh.material.userData.snowLeaf).toBeLessThan(5); // in drifts over the mat, not leaf by leaf
    const reach = () => mesh.material.userData.reach.value.value;
    expect(reach()).toBe(75);
    params.roughDistance = 150; // the slider's own, not a number of the material's
    expect(reach()).toBe(150);
    params.roughDistance = 0; // off: drawn however far
    expect(reach()).toBeGreaterThan(1000);
    params.roughDistance = 75;
  });
});
