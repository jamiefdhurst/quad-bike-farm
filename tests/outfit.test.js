import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { OUTFITS, withShirt, cullRays } from '../src/npc/outfit.js';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.js';
import { buildAllGirls } from './helpers/girlModels.js';

describe('withShirt', () => {
  it('recolours the shirt and the polo together and leaves the rest alone', () => {
    const out = withShirt(OUTFITS.farmPolo, 0xe9c21b);
    expect(out.colors.shirt).toBe('#e9c21b');
    expect(out.polo).toBe('#e9c21b');
    expect(out.colors.shoes).toBe(OUTFITS.farmPolo.colors.shoes);
    expect(out.shorts).toBe(OUTFITS.farmPolo.shorts);
  });

  it('pads short hex numbers and does not change the original', () => {
    expect(withShirt(OUTFITS.jessPolo, 0x2e6b30).colors.shirt).toBe('#2e6b30');
    expect(withShirt(OUTFITS.jessPolo, 0x0000ff).colors.shirt).toBe('#0000ff');
    expect(OUTFITS.jessPolo.colors.shirt).toBe('#8e2238');
  });

  it('works for every quad colour', () => {
    for (const spec of Object.values(QUAD_SPECS)) expect(withShirt(OUTFITS.farmPolo, spec.bodyColor).colors.shirt).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('cullRays', () => {
  const body = () => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshBasicMaterial());
    mesh.position.set(0.4, 1.1, -0.2);
    mesh.rotation.set(0.3, 0.8, 0.1);
    mesh.scale.setScalar(1.5);
    mesh.updateMatrixWorld(true);
    return mesh;
  };

  it('finds the same hits as three does on its own, from every side', () => {
    const plain = body();
    const culled = cullRays(body());
    const caster = new THREE.Raycaster();
    let hit = 0;
    for (let i = 0; i < 200; i++) {
      const from = new THREE.Vector3().setFromSphericalCoords(0.9, Math.acos(1 - ((i * 0.618) % 1) * 2), i * 2.4).add(new THREE.Vector3(0.4, 1.1, -0.2));
      const to = new THREE.Vector3(0.4, 1.1, -0.2).add(new THREE.Vector3((i % 7) * 0.02 - 0.06, (i % 5) * 0.02 - 0.04, 0));
      caster.set(from, to.clone().sub(from).normalize());
      caster.far = from.distanceTo(to);
      const a = caster.intersectObject(plain, false).map((h) => h.distance);
      const b = caster.intersectObject(culled, false).map((h) => h.distance);
      expect(b).toEqual(a);
      hit += a.length;
    }
    expect(hit).toBeGreaterThan(150);
  });

  it('keeps every triangle for the next ray', () => {
    const culled = cullRays(body());
    const caster = new THREE.Raycaster(new THREE.Vector3(5, 5, 5), new THREE.Vector3(0, 1, 0), 0, 0.1);
    expect(caster.intersectObject(culled, false)).toHaveLength(0);
    caster.set(new THREE.Vector3(0.4, 3, -0.2), new THREE.Vector3(0, -1, 0));
    caster.far = 5;
    expect(caster.intersectObject(culled, false).length).toBeGreaterThan(0);
  });

  it('leaves the index it was given alone, as the real body shares it with the copy', () => {
    const mesh = body();
    const shared = mesh.geometry.index;
    const before = Array.from(shared.array);
    const culled = cullRays(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', mesh.geometry.attributes.position).setIndex(shared), mesh.material));
    const caster = new THREE.Raycaster(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0), 0, 20);
    caster.intersectObject(culled, false);
    expect(Array.from(shared.array)).toEqual(before);
    expect(mesh.geometry.index).toBe(shared);
  });
});

// A refit builds only what changed and what lies on it (#872), on the real model dressed as the game dresses her.
describe('refitOutfit keeps what did not change', () => {
  let amy;
  let base;
  let lib;
  beforeAll(async () => {
    [amy] = await buildAllGirls({ paint: true, only: 'amy' });
    lib = await import('../src/npc/outfit.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    base = (kind, more = {}) => ({ ...lib.OUTFITS[CHARACTERS.find((c) => c.id === 'amy').params.outfit], style: completeStyle({ kind, ...more }) });
  }, 60000);

  const part = (rig, name) => rig.outfitParts.find((m) => m.name === name);
  // Every mesh she has on, by name, as numbers: where its points are, the triangles it draws, and whether it shows.
  const snapshot = (rig) => {
    const seen = {};
    const out = {};
    rig.root.updateMatrixWorld(true);
    for (const p of rig.outfitParts) {
      p.traverse((o) => {
        if (!o.isMesh) return;
        const n = (seen[o.name] = (seen[o.name] ?? 0) + 1);
        out[`${o.name}#${n}`] = { pos: Array.from(o.geometry.attributes.position.array), index: o.geometry.index ? Array.from(o.geometry.index.array) : null, visible: o.visible };
      });
    }
    // and her own meshes (her hair, squashed under a hood that's up)
    amy.rig.model.traverse((o) => {
      if (o.isSkinnedMesh && !rig.outfitParts.includes(o)) out[`own ${o.name}`] = { pos: Array.from(o.geometry.attributes.position.array), index: null, visible: o.visible };
    });
    return out;
  };

  it('puts a jumper on over the polo without building the polo again', () => {
    const outfit = base('polo');
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const polo = part(amy.rig, 'polo');
    const shorts = part(amy.rig, 'shorts');
    lib.refitOutfit(amy.rig, lib.withJumper(outfit, '#3b5a7a'));
    expect(part(amy.rig, 'polo')).toBe(polo);
    expect(part(amy.rig, 'shorts')).toBe(shorts);
    expect(amy.rig.lastFitting.built).toEqual(['jumper', 'poloCollar']);
    expect(lib.describeFitting(amy.rig)).toMatch(/^\d+ ms: built jumper, poloCollar; kept ponytail, polo, shorts, wellies$/);
    expect(polo.parent).toBeTruthy();
  });

  it('builds only the top whose buttons changed and what lies on it', () => {
    const outfit = { ...base('polo'), poloOpen: 1 };
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const old = part(amy.rig, 'polo');
    const shorts = part(amy.rig, 'shorts');
    lib.refitOutfit(amy.rig, { ...outfit, poloOpen: 2 });
    expect(amy.rig.lastFitting.built).toEqual(['polo', 'poloCollar']);
    expect(part(amy.rig, 'shorts')).toBe(shorts);
    expect(old.parent).toBeNull(); // the old one taken off
    expect(amy.rig.outfitParts).not.toContain(old);
  });

  it('in a double polo, builds the polo over hers and the collars, as hers is tucked under it, but not hers', () => {
    const outfit = { ...base('doublePolo'), poloOpen: 1 };
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const polo = part(amy.rig, 'polo');
    lib.refitOutfit(amy.rig, { ...outfit, poloOpen: 2 });
    expect(amy.rig.lastFitting.built).toEqual(['overPolo', 'poloCollar', 'doublePoloCollar']);
    expect(part(amy.rig, 'polo')).toBe(polo);
  });

  it('leaves her exactly as a fresh fitting would, through a day of changes', () => {
    const style = { ponytail: true, band: '#151515' };
    const steps = [
      base('doublePolo', style),
      lib.withJumper(base('doublePolo', style), '#3b5a7a'),
      lib.withCoat(lib.withJumper(base('doublePolo', style), '#3b5a7a'), '#4b4a32'),
      lib.withCoat(base('doublePolo', style), '#4b4a32'),
      { ...lib.withCoat(base('doublePolo', style), '#4b4a32'), poloOpen: 3 },
      { ...base('doublePolo', style), poloOpen: 3 },
      base('plaid', { ...style, plaidOpen: true }),
      lib.withJumper(base('plaid', { ...style, plaidOpen: true }), '#3b5a7a'),
      base('shirtTie', { ...style, shirtOverPolo: true }),
      lib.withCoat(base('shirtTie', { ...style, shirtOverPolo: true }), '#4b4a32'),
    ];
    amy.rig.hoodIsUp = true;
    lib.refitOutfit(amy.rig, steps[0], { fresh: true });
    for (const outfit of steps.slice(1)) {
      lib.refitOutfit(amy.rig, outfit);
      const kept = snapshot(amy.rig);
      lib.refitOutfit(amy.rig, outfit, { fresh: true });
      expect(Object.keys(kept).sort()).toEqual(Object.keys(snapshot(amy.rig)).sort());
      const fresh = snapshot(amy.rig);
      const differ = Object.keys(kept).filter((k) => JSON.stringify(kept[k]) !== JSON.stringify(fresh[k]));
      expect(differ.map((k) => `${k}: ${['pos', 'index', 'visible'].filter((f) => JSON.stringify(kept[k][f]) !== JSON.stringify(fresh[k][f])).join()}`), `${steps.indexOf(outfit)}`).toEqual([]);
    }
    amy.rig.hoodIsUp = false;
  }, 120000);

  it('after a fitting that fails part-way, fits her afresh rather than keeping pieces left off her', () => {
    const outfit = base('polo');
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    // A colour that can't be written down fails the fitting after her top half has been kept.
    expect(() => lib.refitOutfit(amy.rig, { ...outfit, wellies: 1n })).toThrow();
    lib.refitOutfit(amy.rig, outfit);
    expect(amy.rig.lastFitting.kept).toEqual([]);
    expect(amy.rig.outfitParts.length).toBeGreaterThan(0);
    for (const p of amy.rig.outfitParts) expect(p.parent).toBeTruthy();
  });

  it('keeps the mud on a kept garment and patches a new one', async () => {
    const { GirlMud } = await import('../src/effects/girlMud.js');
    const outfit = base('polo');
    new GirlMud(amy.rig);
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const polo = part(amy.rig, 'polo');
    const marks = polo.geometry.attributes.girlPos;
    const material = polo.material;
    expect(material.userData.girlMud).toBe(true);
    lib.refitOutfit(amy.rig, lib.withJumper(outfit, '#3b5a7a'));
    expect(polo.geometry.attributes.girlPos).toBe(marks);
    expect(Array.from(marks.array)).toEqual(Array.from(polo.geometry.attributes.position.array)); // tucked under the jumper, its marks moved with it
    expect(polo.material).toBe(material);
    const jumper = part(amy.rig, 'jumper');
    expect(jumper.material.userData.girlMud).toBe(true);
    expect(jumper.geometry.attributes.girlPos).toBeTruthy();
    amy.rig.onDressed = null;
  });
});
