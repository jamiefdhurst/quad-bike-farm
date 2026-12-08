import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildSlungCoat, coatProfile, SLUNG_COAT } from '../src/items/slungCoat.js';
import { coplanarOverlaps } from './helpers/coplanar.js';

// A wax jacket left over a gate's top bar or across a quad's front rack (#186).

describe('a coat slung over a bar', () => {
  it('goes up one side, over the bar and down the other, a smooth line with no jumps', () => {
    for (const opts of [{}, { flat: 0.3, rise: 0.05 }]) {
      const p = coatProfile(opts);
      for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i].z - p[i - 1].z, p[i].y - p[i - 1].y)).toBeLessThan(0.05);
      expect(p[0].z).toBeLessThan(0); // the fronts' side
      expect(p.at(-1).z).toBeGreaterThan(0); // the back's
      expect(Math.max(...p.map((q) => q.y))).toBeCloseTo(SLUNG_COAT.wrap, 3); // over the top of the bar, not floating above it
    }
  });

  it('hangs clear of a gate bar round its fold, and its back to its hem', () => {
    const g = buildSlungCoat('#4b4a32');
    const box = new THREE.Box3().setFromObject(g);
    expect(box.min.y).toBeLessThan(-SLUNG_COAT.back + 0.02);
    const body = g.getObjectByName('slungCoatBody');
    const pos = body.geometry.attributes.position;
    let closest = Infinity;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > -0.05) closest = Math.min(closest, Math.hypot(pos.getY(i), pos.getZ(i)));
    expect(closest).toBeGreaterThan(SLUNG_COAT.wrap - 0.001); // no cloth inside the bar it is over
  });

  it('has its collar, its storm flap and studs, two pockets with flaps and two sleeves', () => {
    const g = buildSlungCoat('#4b4a32', { flat: 0.3, rise: 0.05, back: 0.46, fronts: 0.34 });
    const names = [];
    g.traverse((o) => o.isMesh && names.push(o.name));
    expect(names.filter((n) => n === 'slungCoatSleeve')).toHaveLength(2);
    expect(names.filter((n) => n === 'slungCoatPocket')).toHaveLength(2);
    expect(names.filter((n) => n === 'slungCoatPocketFlap')).toHaveLength(2);
    expect(names).toContain('slungCoatCollar');
    expect(names).toContain('slungCoatFlap');
    expect(names.filter((n) => n === 'slungCoatStud').length).toBeGreaterThan(1);
  });

  it('has no faces fighting', () => {
    for (const opts of [{}, { flat: 0.3, rise: 0.05, back: 0.46, fronts: 0.34 }]) expect(coplanarOverlaps(buildSlungCoat('#4b4a32', opts), { gap: 0.003 })).toEqual([]);
  });
});
