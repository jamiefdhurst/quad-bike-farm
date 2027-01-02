import { describe, it, expect, vi, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeCanvas } from './helpers/vehicleModels.js';
import { buildOne, heights, fields } from './helpers/pitHillWood.js';
import { LAYOUT } from '../src/world/layout.ts';
import { seeded, streamFor } from '../src/world/propStreams.ts';
import { matrixAt } from '../src/world/tiledInstances.ts';
import { skipDraws } from '../src/world/lanePlaces.ts';
import { GORSE_GEOMETRY_DRAWS, GORSE_HALF, gorseSpots, hillWoodDeal } from '../src/world/hillPlaces.ts';
import { coatMaterial, snowUniforms } from '../src/world/snowCoat.ts';
import { GORSE_BOX, GORSE_CARDS, GORSE_CLUMP_TRIANGLES, gorseBloom, gorseMaterial, gorseModel } from '../src/world/kits/nature.ts';

// The hill's gorse (#2114): one model, closed at the ground all the way round on whatever slope it stands, in flower on the side that faces south in the world whichever way
// its clump was turned, and standing where the old clumps stood.

const CORNERS = 6; // to a card, laid foot, foot, tip, foot, tip, tip
/** The clumps of a built place: each instance's matrix, out of its tiles. */
function clumps(builder, name) {
  const group = buildOne(builder).scene.getObjectByName(name);
  const out = [];
  group.traverse((o) => { if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { const m = new THREE.Matrix4(); o.getMatrixAt(i, m); out.push({ m, geo: o.geometry }); } });
  return out;
}
/** A matrix with the lean to the ground taken out of it. */
const upright = (m) => { const u = m.clone(); for (const i of [1, 9]) u.elements[i] = 0; return u; };
/** As the material works out how far south a card faces, from its clump's matrix and its own normal. */
function southOf(m, n) {
  const e = m.elements;
  const [kx, kz] = [n.x / Math.hypot(e[0], e[2]), n.z / Math.hypot(e[8], e[10])];
  const [wx, wz] = [e[0] * kx + e[8] * kz, e[2] * kx + e[10] * kz];
  return wz / Math.max(Math.hypot(wx, wz), 0.05);
}
const clumpChance = (m) => { const fract = (v) => v - Math.floor(v); return fract(52.9829 * fract(fract(m.elements[12] * 0.731) * 0.6711 + fract(m.elements[14] * 0.731) * 0.5837)); };
/** Of the sprays on a clump's `side` (1 south, -1 north), the share in flower. */
function inFlower({ m, geo }, side) {
  const [n, c] = [geo.getAttribute('normal'), geo.getAttribute('color')];
  let [sprays, out] = [0, 0];
  for (let i = 0; i < n.count; i += CORNERS) {
    if (c.getZ(i) < 0) continue; // never in flower
    const south = southOf(m, new THREE.Vector3().fromBufferAttribute(n, i));
    if (south * side < 0.4) continue;
    sprays++;
    if (gorseBloom(south, c.getZ(i), c.getY(i), clumpChance(m))) out++;
  }
  return out / sprays;
}

let hill;
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
  hill = clumps('buildHill', 'gorse');
});

describe('a clump of gorse (#2114)', () => {
  it('costs at most 200 triangles and fills its box', () => {
    const box = GORSE_BOX;
    const geo = gorseModel(seeded(4));
    expect(geo.getAttribute('position').count / 3).toBeLessThanOrEqual(GORSE_CLUMP_TRIANGLES);
    expect(GORSE_CLUMP_TRIANGLES).toBe(200);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    for (const [got, want] of [[min.x, box.minX], [max.x, box.maxX], [min.z, box.minZ], [max.z, box.maxZ], [max.y, box.top]]) expect(got).toBeCloseTo(want, 5);
    expect(min.y).toBeGreaterThanOrEqual(box.foot);
  });

  it('is as wide across as the clump the colliders and the placement list go by', () => {
    expect(GORSE_HALF.x - (GORSE_BOX.maxX - GORSE_BOX.minX) / 2).toBeGreaterThanOrEqual(0);
    expect(GORSE_HALF.x - (GORSE_BOX.maxX - GORSE_BOX.minX) / 2).toBeLessThan(1e-4);
    expect(GORSE_HALF.z - (GORSE_BOX.maxZ - GORSE_BOX.minZ) / 2).toBeGreaterThanOrEqual(0);
    expect(GORSE_HALF.z - (GORSE_BOX.maxZ - GORSE_BOX.minZ) / 2).toBeLessThan(1e-4);
  });

  it('is one material, which picks the sprays in flower by where south is', () => {
    expect(gorseMaterial()).toBe(gorseMaterial());
    const { vertexShader, fragmentShader } = THREE.ShaderLib.lambert;
    const shader = { vertexShader, fragmentShader, uniforms: {} };
    gorseMaterial().onBeforeCompile(shader, {});
    expect(shader.vertexShader).toContain('gorseSouth');
    expect(shader.vertexShader).toContain('not in flower');
    expect(shader.fragmentShader).toContain('gorseMip');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb *= vGorse.x');
  });

  it('takes its snow by a card\'s near way across, so none stands out grey for being seen from along it', () => {
    const coated = gorseMaterial().clone();
    expect(coatMaterial(coated, snowUniforms())).toBe(true);
    const shader = { vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader, uniforms: {} };
    coated.onBeforeCompile(shader, {});
    expect(shader.fragmentShader).toContain('min(length(snowPx), length(snowPy))');
  });
});

describe('the gorse where it stands (#2114)', () => {
  it('flowers thicker to the south than to the north, in the world, whichever way each clump was turned', () => {
    const mean = (side) => hill.reduce((sum, c) => sum + inFlower(c, side), 0) / hill.length;
    expect(mean(1)).toBeGreaterThan(0.45);
    expect(mean(1)).toBeLessThan(0.9);
    expect(mean(-1)).toBeLessThan(mean(1) / 3);
    expect(hill.filter((c) => inFlower(c, 1) > inFlower(c, -1)).length / hill.length).toBeGreaterThan(0.95);
  });

  it('stands every clump of the hill\'s where it was dealt, at its size, its turn and its stretch, only leant to the bank', () => {
    const random = streamFor('buildHill');
    hillWoodDeal(LAYOUT.hill.wood, fields.hill.pasture, LAYOUT.hill.hedgeOaks, random);
    const dealt = gorseSpots(fields.hill, skipDraws(random, GORSE_GEOMETRY_DRAWS));
    expect(dealt).toHaveLength(248);
    const key = (m) => upright(m).elements.map((v) => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3)).join(',');
    const main = dealt.map(({ x, z, s, yaw, wx, wz }) => key(new THREE.Matrix4().fromArray(new Float32Array(matrixAt(x, heights.heightAt(x, z) - 0.1, z, yaw, s * wx, s, s * wz).elements))));
    expect(hill.map(({ m }) => key(m)).sort()).toEqual(main.sort());
  });

  it('is closed at the ground from every side, on a slope too: the growth round its foot laps all the way round, starts in the ground and stands over it', () => {
    const at = new THREE.Vector3();
    for (const { m, geo } of hill) {
      const p = geo.getAttribute('position');
      const [ex, ez] = [m.elements[12], m.elements[14]];
      const arcs = [];
      for (let k = GORSE_CARDS.shade; k < GORSE_CARDS.shade + GORSE_CARDS.foot; k++) {
        const corner = (i) => at.fromBufferAttribute(p, k * CORNERS + i).applyMatrix4(m).clone();
        const [a, b, c, d] = [0, 1, 2, 5].map(corner);
        for (const foot of [a, b]) expect(foot.y).toBeLessThan(heights.heightAt(foot.x, foot.z) - 0.02);
        for (const tip of [c, d]) expect(tip.y).toBeGreaterThan(heights.heightAt(tip.x, tip.z) + 0.1);
        const [l, r] = [a.clone().lerp(b, 0.08), a.clone().lerp(b, 0.92)].map((v) => Math.atan2(v.z - ez, v.x - ex)); // the painted part of its foot
        const span = Math.atan2(Math.sin(r - l), Math.cos(r - l));
        arcs.push(span > 0 ? [l, span] : [r, -span]);
      }
      for (let way = -Math.PI; way < Math.PI; way += Math.PI / 36) {
        expect(arcs.some(([from, span]) => (((way - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) <= span), `a gap under the clump at ${ex.toFixed(1)}, ${ez.toFixed(1)}`).toBe(true);
      }
    }
  });
});
