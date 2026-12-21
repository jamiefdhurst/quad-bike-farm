import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { OUTFITS, withShirt, cullRays } from '../src/npc/outfit.ts';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.ts';
import { buildAllGirls } from './helpers/girlModels.js';

// The outfit's own helpers, and a refit building only what changed. The rest of what she wears is tested in files that run side by side
// (#2008): the day of changes on the page in outfitRefitDay*, a change fitted in a worker in outfitWorker*, the cardigan, rugby shirt and
// dungarees in outfitCardigan*, outfitRugby* and outfitDungarees*, and the skin in an open polo's V in outfitVee.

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
    lib = await import('../src/npc/outfit.ts');
    const { completeStyle } = await import('../src/npc/outfits.ts');
    const { CHARACTERS } = await import('../src/npc/characters.ts');
    base = (kind, more = {}) => ({ ...lib.OUTFITS[CHARACTERS.find((c) => c.id === 'amy').params.outfit], style: completeStyle({ kind, ...more }) });
  }, 60000);

  const part = (rig, name) => rig.outfitParts.find((m) => m.name === name);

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
    const { GirlMud } = await import('../src/effects/girlMud.ts');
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

  // What the swap does after the fitting (#1642): her mud, her shake's weights and the open shirt's wind, done for every piece at every change.
  it("does her mud, her shake's weights and the open shirt's wind only for what is new or has moved", async () => {
    const { GirlMud } = await import('../src/effects/girlMud.ts');
    const { BodyShake } = await import('../src/npc/bodyShakeView.ts');
    const { ClothWind } = await import('../src/npc/clothWindView.ts');
    const rig = amy.rig;
    new GirlMud(rig);
    const shake = new BodyShake(rig, { figure: () => ({ bust: 1 }) });
    const wind = new ClothWind(rig);
    rig.hairAir = () => ({ wind: { heading: 0, strength: 2 }, sheltered: false });
    const settle = () => {
      shake.update(1 / 60);
      wind.update(1 / 60);
    };
    const outfit = base('plaid', { plaidOpen: true });
    lib.refitOutfit(rig, outfit, { fresh: true });
    settle();
    const body = shake.body();
    const was = (name) => {
      const m = part(rig, name);
      return { m, shakeA: m.geometry.attributes.shakeA, flapW: m.geometry.attributes.flapW, version: m.material.version };
    };
    const [bodyA, plaid, polo] = [body.geometry.attributes.shakeA, was('plaid'), was('polo')];
    expect(plaid.flapW).toBeTruthy();
    // Her wellies changed: nothing she kept is weighed, blown or muddied again, and no shader of hers is asked for afresh.
    lib.refitOutfit(rig, { ...outfit, wellies: '#2f4f2f' });
    settle();
    expect(rig.lastFitting.built).toEqual(['wellies']);
    expect(body.geometry.attributes.shakeA).toBe(bodyA);
    for (const k of [plaid, polo]) {
      expect(part(rig, k.m.name)).toBe(k.m);
      expect(k.m.geometry.attributes.shakeA, k.m.name).toBe(k.shakeA);
      expect(k.m.material.version, k.m.name).toBe(k.version);
    }
    expect(plaid.m.geometry.attributes.flapW).toBe(plaid.flapW);
    expect(wind.meshes).toContain(plaid.m);
    expect(part(rig, 'leftWelly').geometry.attributes.girlPos).toBeTruthy(); // the new ones muddied
    // Her figure changed: her body and everything on her weighed again.
    shake.figure = () => ({ bust: 1.1 });
    lib.refitOutfit(rig, { ...outfit, wellies: '#3a2a1a' });
    settle();
    expect(body.geometry.attributes.shakeA).not.toBe(bodyA);
    expect(plaid.m.geometry.attributes.shakeA).not.toBe(plaid.shakeA);
    // A jumper over her: what is new is weighed, and the plaid it closes is no longer blown.
    lib.refitOutfit(rig, lib.withJumper(outfit, '#3b5a7a'));
    settle();
    expect(part(rig, 'jumper').geometry.attributes.shakeA).toBeTruthy();
    expect(wind.meshes).toEqual([]);
    rig.onDressed = null;
    rig.hairAir = null;
  });
});
