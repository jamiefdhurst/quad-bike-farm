import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PAT_AGES, PAT_PAGE, cowpatModel, patHeight, patMaterial, patTorn } from '../src/world/kits/nature.ts';
import { seeded } from '../src/world/propStreams.ts';

// What the fresh and the old cowpat's look rests on (#1686): a fresh one slumps out to nothing with the grass up through its edge, and an old one is a cracked crust
// with no folds, so nothing in it runs in rings.

const SKIN = 48 * 11 * 6; // the dung's own corners come first, then its blades', nine each
const along = (age, a, step = 0.001) => {
  const out = [];
  for (let r = 0; r < 0.28; r += step) out.push(patHeight(age, r * Math.cos(a), r * Math.sin(a)));
  return out;
};
const ways = Array.from({ length: 36 }, (_, i) => (i / 36) * Math.PI * 2);

describe('a fresh cowpat (#1686)', () => {
  it('slumps out to nothing: a finger\'s width in from its rim it is under 7 mm high, all the way round', () => {
    for (const a of ways) {
      const h = along('fresh', a).map((p) => p.h);
      const rim = h.findLastIndex((v) => v > 0);
      expect(h[rim - 15], `at ${a.toFixed(2)}`).toBeLessThan(0.007);
    }
  });

  it('has grass up through its edge all the way round, and some of it over the dung', () => {
    const p = cowpatModel(seeded(3), 'fresh').getAttribute('position');
    const round = new Set();
    let over = 0;
    for (let v = SKIN; v < p.count; v += 9) {
      const [x, z] = [(p.getX(v) + p.getX(v + 1)) / 2, (p.getZ(v) + p.getZ(v + 1)) / 2];
      if (patHeight('fresh', x, z).h > 0) round.add(Math.floor(((Math.atan2(z, x) / Math.PI + 1) / 2) * 16) % 16);
      if (patHeight('fresh', p.getX(v + 8), p.getZ(v + 8)).h > 0) over++;
    }
    expect(round.size).toBe(16);
    expect(over).toBeGreaterThan(30);
  });

  it('is torn at its edge and never split through to its middle, nor is the crusted one torn at all', () => {
    const roughs = [-3, -1, 0, 1, 3];
    expect(roughs.some((r) => patTorn('fresh', 0.3, r))).toBe(true);
    for (const r of roughs) for (const rim of [0.8, 1]) expect(patTorn('fresh', rim, r)).toBe(false);
    for (const r of roughs) expect(patTorn('crusted', 0.01, r)).toBe(false);
  });

  it('is painted from its own part of the page and its grass from the white patch, neither straying into the other', () => {
    const uv = cowpatModel(seeded(3), 'fresh').getAttribute('uv');
    const [u0, u1] = PAT_PAGE.fresh;
    for (let i = 0; i < uv.count; i++) {
      const white = uv.getX(i) * 1024 > 2 && uv.getX(i) * 1024 < 18 && (1 - uv.getY(i)) * 256 > 2 && (1 - uv.getY(i)) * 256 < 18;
      expect(white, `corner ${i}`).toBe(i >= SKIN);
      expect(uv.getX(i)).toBeGreaterThanOrEqual(u0);
      expect(uv.getX(i)).toBeLessThanOrEqual(u1);
    }
  });
});

describe('an old cowpat (#1686)', () => {
  it('has no rings: going out from its middle you cross a crack or two at most, where its folds were', () => {
    const crossed = ways.map((a) => {
      const g = along('old', a).map((p) => p.groove > 0.75);
      return g.filter((on, i) => on && !g[i - 1]).length;
    });
    expect(crossed.reduce((n, c) => n + c, 0) / ways.length).toBeLessThan(1.6);
    expect(Math.max(...crossed)).toBeLessThanOrEqual(4);
  });

  it('is split by a few cracks, and flat and lumpy between them', () => {
    let [cracked, all] = [0, 0];
    const tops = [];
    for (let x = -0.13; x < 0.13; x += 0.004) for (let z = -0.13; z < 0.13; z += 0.004) {
      const at = patHeight('old', x, z);
      if (at.rim < 1) continue;
      all++;
      if (at.groove > 0.75) cracked++;
      else tops.push(at.h);
    }
    expect(cracked / all).toBeGreaterThan(0.01);
    expect(cracked / all).toBeLessThan(0.12);
    expect(Math.max(...tops)).toBeLessThan(0.028);
    expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(0.006);
  });
});

describe('the grass round a cowpat in snow (#1686)', () => {
  it('keeps its green: the material hands its blades only part of the snow the dung takes', () => {
    const mat = patMaterial();
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader, null);
    const snow = shader.fragmentShader.indexOf('#include <normal_fragment_maps>'); // where the snow is laid on (snowCoat.ts)
    const blades = shader.fragmentShader.indexOf('diffuseColor.rgb = mix(diffuse * vColor.rgb, diffuseColor.rgb');
    expect(blades).toBeGreaterThan(snow);
    expect(PAT_AGES).toHaveLength(3);
  });
});
