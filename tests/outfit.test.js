import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import * as THREE from 'three';
import { OUTFITS, withShirt, cullRays, bodyMesh } from '../src/npc/outfit.js';
import { QUAD_SPECS } from '../src/vehicle/quadSpecs.js';
import { buildAllGirls } from './helpers/girlModels.js';
import { posedPoints } from './helpers/clothesThrough.js';
import { quickRays } from './helpers/rays.js';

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

  // What the swap does after the fitting (#1642): her mud, her shake's weights and the open shirt's wind, done for every piece at every change.
  it("does her mud, her shake's weights and the open shirt's wind only for what is new or has moved", async () => {
    const { GirlMud } = await import('../src/effects/girlMud.js');
    const { BodyShake } = await import('../src/npc/bodyShakeView.js');
    const { ClothWind } = await import('../src/npc/clothWindView.js');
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

// A change of clothes fitted in a worker (#1641), the worker's handler run in the test's own thread with its messages copied each way as a
// worker's are, and no page to make anything with while it runs (no `document`): one Amy fitted through it, one on the page to hold it to.
describe('a change of clothes fitted in a worker', () => {
  let amy;
  let ref;
  let lib;
  let fit;
  let base;
  beforeAll(async () => {
    [amy] = await buildAllGirls({ paint: true, only: 'amy' });
    [ref] = await buildAllGirls({ paint: true, only: 'amy' });
    lib = await import('../src/npc/outfit.js');
    fit = await import('../src/npc/fitter.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    base = (kind, more = {}) => ({ ...lib.OUTFITS[CHARACTERS.find((c) => c.id === 'amy').params.outfit], style: completeStyle({ kind, ...more }) });
  }, 120000);

  // The handler with no document while it runs, so anything in the worker that would need the page fails here.
  const pageless = () => {
    const handle = fit.makeFittingHandler();
    return fit.inThreadLink((msg) => {
      const page = globalThis.document;
      delete globalThis.document;
      try {
        return handle(msg);
      } finally {
        globalThis.document = page;
      }
    });
  };
  const part = (rig, name) => rig.outfitParts.find((m) => m.name === name);
  // Every mesh she has on, by name: where its points are, the triangles it draws, whether it shows and whether it is on her; and her own.
  const snapshot = (rig) => {
    const seen = {};
    const out = {};
    rig.root.updateMatrixWorld(true);
    for (const p of rig.outfitParts) {
      p.traverse((o) => {
        if (!o.isMesh) return;
        const n = (seen[o.name] = (seen[o.name] ?? 0) + 1);
        out[`${o.name}#${n}`] = { pos: Array.from(o.geometry.attributes.position.array), index: o.geometry.index ? Array.from(o.geometry.index.array) : null, visible: o.visible, on: !!o.parent };
      });
    }
    rig.model.traverse((o) => {
      if (o.isSkinnedMesh && !rig.outfitParts.includes(o)) out[`own ${o.name}`] = { pos: Array.from(o.geometry.attributes.position.array), index: null, visible: o.visible };
    });
    return out;
  };
  const same = (a, b, label) => {
    expect(Object.keys(a).sort(), label).toEqual(Object.keys(b).sort());
    const differ = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    expect(differ.map((k) => `${k}: ${['pos', 'index', 'visible', 'on'].filter((f) => JSON.stringify(a[k][f]) !== JSON.stringify(b[k][f])).join()}`), label).toEqual([]);
  };
  // A fitter whose swaps are looked at just before each happens.
  const fitterFor = (rig) => {
    const fitter = new fit.Fitter(rig, { link: pageless() });
    fitter.swaps = [];
    const swapIn = fitter.swapIn.bind(fitter);
    fitter.swapIn = (outfit, r) => {
      fitter.swaps.push({ outfit, before: snapshot(rig), waiting: [...fitter.meshes.values()].filter((m) => !m.parent) });
      swapIn(outfit, r);
    };
    return fitter;
  };

  it("puts a jumper on over her polo keeping the polo's mesh, and nothing new shows until the swap", async () => {
    const outfit = base('polo');
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const fitter = fitterFor(amy.rig);
    await fitter.adopt(outfit);
    const polo = part(amy.rig, 'polo');
    const was = snapshot(amy.rig);
    const asked = fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
    same(snapshot(amy.rig), was, 'as it is asked for');
    await asked;
    const [swap] = fitter.swaps;
    same(swap.before, was, 'just before the swap'); // the jumper made, and the polo's tuck under it held back
    expect(swap.waiting.map((m) => m.name).sort()).toEqual(['jumper', 'poloCollar']); // made, not on her
    expect(part(amy.rig, 'polo')).toBe(polo);
    expect(part(amy.rig, 'jumper').parent).toBe(polo.parent);
    expect(amy.rig.lastFitting.built).toEqual(['jumper', 'poloCollar']);
    expect(amy.rig.lastFitting.kept).toEqual(['ponytail', 'polo', 'shorts', 'wellies']);
    expect(fitter.pending.size).toBe(0);
    lib.refitOutfit(ref.rig, lib.withJumper(outfit, '#3b5a7a'), { fresh: true });
    same(snapshot(amy.rig), snapshot(ref.rig), 'after');
  }, 60000);

  it('fits only her body garments in the worker: her hair, what is on her head and hands, her feet and the hood stay on the page', async () => {
    const day = base('polo', { ponytail: true, band: '#151515', hat: '#7a2e2e', gloves: '#3a3a3a' });
    const outfit = { ...lib.withCoat(day, '#4b4a32'), jumperTied: '#3b5a7a' };
    lib.refitOutfit(amy.rig, day, { fresh: true });
    const fitter = fitterFor(amy.rig);
    await fitter.adopt(day);
    let ahead;
    const swapIn = fitter.swapIn.bind(fitter);
    fitter.swapIn = (o, r) => ((ahead = amy.rig.hoodAhead?.hood), swapIn(o, r)); // as the swap finds it, built ahead (#1642)
    await fitter.refit(outfit);
    expect(ahead?.up).toBeTruthy();
    expect(amy.rig.hood).toBe(ahead); // built before the swap (#1642), and the very one she has on
    expect(ahead.up.parent).toBeTruthy();
    const names = fitter.last.entries.map((e) => e.name);
    expect(names).toEqual(expect.arrayContaining(['polo', 'coat', 'coatCollar', 'shorts']));
    for (const own of ['ponytail', 'hat', 'sunglasses', 'hairBand', 'gloves', 'tiedJumper', 'wellies', 'trainers', 'boots', 'kneePockets', 'rulePocket', 'hood']) expect(names).not.toContain(own);
    expect(amy.rig.hood?.up).toBeTruthy(); // made on the page, with her head as measured there
    lib.refitOutfit(ref.rig, outfit, { fresh: true });
    same(snapshot(amy.rig), snapshot(ref.rig), 'coat on');
  }, 60000);

  it('puts on only the newest of changes asked for while one is building', async () => {
    const outfit = base('polo');
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const fitter = fitterFor(amy.rig);
    await fitter.adopt(outfit);
    const first = fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
    const second = fitter.refit(lib.withCoat(outfit, '#4b4a32')); // asked for while the jumper is in the worker
    await Promise.all([first, second]);
    expect(fitter.swaps).toHaveLength(1);
    expect(part(amy.rig, 'jumper')).toBeUndefined();
    expect(part(amy.rig, 'coat')).toBeTruthy();
    expect([...fitter.meshes.values()].every((m) => m.parent)).toBe(true); // the jumper made for the first, never on her, let go
    lib.refitOutfit(ref.rig, lib.withCoat(outfit, '#4b4a32'), { fresh: true });
    same(snapshot(amy.rig), snapshot(ref.rig), 'coat on');
  }, 60000);

  it('fits her on the page when what the worker sent cannot be made, rather than losing the change', async () => {
    const outfit = base('polo');
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const link = pageless();
    // A reply whose new mesh names a material there is no recipe for: making it on the page throws.
    const spoilt = { post: (msg) => link.post(msg).then((r) => (msg.type === 'fit' && r.meshes?.length ? { ...r, meshes: r.meshes.map((d) => ({ ...d, recipe: ['nonsense'] })) } : r)) };
    const fitter = new fit.Fitter(amy.rig, { link: spoilt });
    await fitter.adopt(outfit);
    const warn = console.warn;
    console.warn = () => {};
    try {
      await fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
    } finally {
      console.warn = warn;
    }
    expect(fitter.working).toBe(false);
    lib.refitOutfit(ref.rig, lib.withJumper(outfit, '#3b5a7a'), { fresh: true });
    same(snapshot(amy.rig), snapshot(ref.rig), 'jumper on, fitted on the page');
  }, 60000);

  it('leaves her exactly as a fresh fitting on the page would, through a day of changes', async () => {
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
      base('cardigan', style),
      { ...base('rugby', { ...style, dungarees: true, bottoms: 'jeans' }), jumper: '#3b5a7a' },
      { ...base('polo', { ...style, gilet: '#556b2f' }), overalls: '#2b3a55' },
      base('polo', { ...style, gilet: '#556b2f' }),
      base('shirtTie', { ...style, shirtOverPolo: true }),
      lib.withCoat(base('shirtTie', { ...style, shirtOverPolo: true }), '#4b4a32'),
    ];
    amy.rig.hoodIsUp = ref.rig.hoodIsUp = true;
    lib.refitOutfit(amy.rig, steps[0], { fresh: true });
    const fitter = fitterFor(amy.rig);
    await fitter.adopt(steps[0]);
    for (const outfit of steps.slice(1)) {
      await fitter.refit(outfit);
      lib.refitOutfit(ref.rig, outfit, { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), `${steps.indexOf(outfit)}`);
    }
    expect(fitter.swaps).toHaveLength(steps.length - 1);
    amy.rig.hoodIsUp = ref.rig.hoodIsUp = false;
  }, 240000);

  // Layers on and off over dungarees (#1761): a top kept from her last fitting was tucked under them while they were still drawn in under a
  // jumper since taken off, so she ended unlike a fresh fitting; and each tuck and hide is kept by the shapes it was worked out from.
  it('leaves her exactly as a fresh fitting would, through layers on and off over dungarees', async () => {
    const plaid = base('plaid', { plaidOpen: true, bottoms: 'jeans', dungarees: true, strapDown: true });
    const polo = base('polo', { bottoms: 'jeans', dungarees: true });
    const jumper = (o) => lib.withJumper(o, '#3b5a7a');
    const coat = (o) => lib.withCoat(o, '#4b4a32');
    const steps = [plaid, jumper(plaid), plaid, coat(plaid), coat(jumper(plaid)), jumper(plaid), plaid, polo, jumper(polo), polo];
    lib.refitOutfit(amy.rig, steps[0], { fresh: true });
    const fitter = fitterFor(amy.rig);
    await fitter.adopt(steps[0]);
    for (const [i, outfit] of steps.entries()) {
      if (i === 0) continue;
      await fitter.refit(outfit);
      lib.refitOutfit(ref.rig, outfit, { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), `${i}`);
    }
  }, 240000);

  // A button over dungarees (#1834): they are laid over her polo as it would be done up, so they are kept through its buttons, and she ends
  // exactly as a fresh fitting would. Her own polo, under a plaid shirt, and the second polo over hers, its buttons the ones done and undone.
  // One test for each top, so each has its own time: the three in one ran past 240 s on a CI runner (#1883).
  for (const kind of ['polo', 'plaid', 'doublePolo']) {
    it(`keeps her dungarees through a button done and undone, as a fresh fitting would have her (${kind})`, async () => {
      const day = base(kind, { bottoms: 'jeans', dungarees: true, plaidOpen: false });
      const steps = [0, 2, 3, 1, 0].map((poloOpen) => ({ ...day, poloOpen }));
      lib.refitOutfit(amy.rig, steps[0], { fresh: true });
      const fitter = fitterFor(amy.rig);
      await fitter.adopt(steps[0]);
      for (const [i, outfit] of steps.entries()) {
        if (i === 0) continue;
        await fitter.refit(outfit);
        expect(amy.rig.lastFitting.kept, `${kind} ${outfit.poloOpen}`).toContain('dungarees');
        lib.refitOutfit(ref.rig, outfit, { fresh: true });
        same(snapshot(amy.rig), snapshot(ref.rig), `${kind} ${outfit.poloOpen}`);
      }
    }, 240000);
  }

  // A layer taken off kept built (#1835): the same jumper put back on is the same build, its mesh and all, and she is still exactly as a
  // fresh fitting would have her; a different jumper lets the kept one go, and is kept in its place when it comes off.
  it('puts a jumper back on as it was kept, and lets it go for a different one', async () => {
    const day = base('polo', { bottoms: 'jeans', dungarees: true });
    const [blue, green] = [lib.withJumper(day, '#3b5a7a'), lib.withJumper(day, '#3f5a2e')];
    lib.refitOutfit(amy.rig, day, { fresh: true });
    const fitter = fitterFor(amy.rig);
    await fitter.adopt(day);
    const check = (outfit, label) => {
      lib.refitOutfit(ref.rig, outfit, { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), label);
    };
    await fitter.refit(blue);
    const first = part(amy.rig, 'jumper');
    await fitter.refit(day);
    expect(first.parent, 'off her').toBeNull();
    expect(amy.rig.keptOff.get('jumper').parts).toEqual([first]);
    check(day, 'taken off');
    await fitter.refit(blue);
    expect(part(amy.rig, 'jumper'), 'the same mesh').toBe(first);
    expect(amy.rig.lastFitting.kept).toContain('jumper');
    expect(amy.rig.lastFitting.built).not.toContain('jumper');
    expect(amy.rig.keptOff.has('jumper')).toBe(false);
    expect(fitter.last.meshes.map((d) => d.name), 'no new mesh sent for it').not.toContain('jumper');
    check(blue, 'put back on');
    await fitter.refit(day);
    let gone = 0;
    first.geometry.addEventListener('dispose', () => gone++);
    await fitter.refit(green);
    const second = part(amy.rig, 'jumper');
    expect(second).not.toBe(first);
    expect(amy.rig.lastFitting.built).toContain('jumper');
    expect(gone, 'the kept one let go').toBe(1);
    expect(amy.rig.keptOff.has('jumper')).toBe(false);
    expect([...fitter.meshes.values()]).not.toContain(first);
    check(green, 'a different one');
    await fitter.refit(day);
    expect(amy.rig.keptOff.get('jumper').parts).toEqual([second]);
    check(day, 'that one off');
  }, 240000);

  // The hood kept through a change under the coat (#1642): sized to her own head and hair, so a button or a jumper under the coat leaves it
  // as it is, and she is still exactly as a fresh fitting would have her.
  it('keeps her hood through a button and a jumper under her coat', async () => {
    const outfit = lib.withCoat(base('polo', { ponytail: true, band: '#151515' }), '#4b4a32');
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const fitter = fitterFor(amy.rig);
    await fitter.adopt(outfit);
    const hood = amy.rig.hood;
    expect(hood?.up).toBeTruthy();
    for (const next of [{ ...outfit, poloOpen: 3 }, lib.withJumper({ ...outfit, poloOpen: 3 }, '#3b5a7a')]) {
      await fitter.refit(next);
      expect(amy.rig.lastFitting.kept).toContain('hood');
      expect(amy.rig.hood).toBe(hood);
      lib.refitOutfit(ref.rig, next, { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), JSON.stringify(next.poloOpen) + (next.jumper ?? ''));
    }
  }, 120000);

  // A garment readied before the swap (#1642): its mud and its shake's weights on it out of sight, and its shader the very one it would
  // have had put on her at the swap (another one is built in the frame she first shows in it).
  it('readies a new garment before the swap with the same shader it would have had', async () => {
    const { GirlMud } = await import('../src/effects/girlMud.js');
    const { BodyShake } = await import('../src/npc/bodyShakeView.js');
    const outfit = base('polo');
    const keys = {};
    for (const [g, ahead] of [[amy, true], [ref, false]]) {
      new GirlMud(g.rig);
      g.rig.bodyShake = new BodyShake(g.rig, { figure: () => ({ bust: 1 }) });
      lib.refitOutfit(g.rig, outfit, { fresh: true });
      g.rig.bodyShake.update(1 / 60);
      if (ahead) {
        const fitter = new fit.Fitter(g.rig, { link: pageless() });
        await fitter.adopt(outfit);
        const made = [];
        const swapIn = fitter.swapIn.bind(fitter);
        fitter.swapIn = (o, r) => (made.push(...[...fitter.meshes.values()].filter((m) => !m.parent)), swapIn(o, r));
        await fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
        expect(made.map((m) => m.name)).toContain('jumper');
        for (const m of made) expect(m.geometry.attributes.shakeA, m.name).toBeTruthy(); // weighed before she wore it
      } else lib.refitOutfit(g.rig, lib.withJumper(outfit, '#3b5a7a'));
      g.rig.bodyShake.update(1 / 60);
      keys[ahead] = Object.fromEntries(g.rig.outfitParts.map((m) => [m.name, m.material.customProgramCacheKey()]));
      g.rig.onDressed = g.rig.mudAhead = g.rig.bodyShake = null;
    }
    expect(keys.true).toEqual(keys.false);
  }, 120000);

  // Her new meshes drawn ahead out of sight (#1832): each put on the stage as the first turn of a frame of its own, writing no colour or
  // depth and casting no shadow until the swap puts it on her, as a fresh fitting has her, and nothing left on the stage.
  it('draws a change ahead a mesh a frame, writing nothing and casting no shadow, until the swap puts it on her', async () => {
    const { DrawAhead } = await import('../src/npc/drawAhead.js');
    const { SwapQueue } = await import('../src/npc/swapQueue.js');
    const outfit = base('polo');
    lib.refitOutfit(amy.rig, outfit, { fresh: true });
    const stage = new THREE.Group();
    amy.rig.drawAhead = new DrawAhead(stage);
    const queue = new SwapQueue({ params: { budgetMs: 100 } }); // a budget nothing fills, so only the frames' first turns part them
    try {
      const fitter = new fit.Fitter(amy.rig, { link: pageless(), queue });
      await fitter.adopt(outfit);
      let done = false;
      const asked = fitter.refit(lib.withJumper(outfit, '#3b5a7a')).then(() => (done = true));
      const frames = [];
      let staged = [];
      while (!done && frames.length < 500) {
        await new Promise((r) => setTimeout(r, 0));
        const was = stage.children.length;
        const wasOn = amy.rig.lastFitting;
        if (!queue.run()) continue;
        const swapped = amy.rig.lastFitting !== wasOn;
        if (!swapped) staged = stage.children.map((m) => ({ m, writes: [m.material.colorWrite, m.material.depthWrite, m.castShadow] }));
        frames.push({ put: stage.children.length - was, swapped });
      }
      await asked;
      expect(staged.map((x) => x.m.name)).toEqual(expect.arrayContaining(['jumper']));
      for (const { m, writes } of staged) expect(writes, m.name).toEqual([false, false, false]);
      const putting = frames.filter((f) => f.put > 0);
      expect(putting.length).toBe(staged.length); // a frame each: the jumper and its collar
      for (const f of putting) expect(f.put).toBe(1);
      expect(frames.findIndex((f) => f.swapped)).toBeGreaterThan(frames.findLastIndex((f) => f.put > 0)); // after each had a frame drawn
      expect(stage.children).toHaveLength(0);
      for (const { m } of staged) {
        expect(amy.rig.outfitParts, m.name).toContain(m);
        expect([m.material.colorWrite, m.material.depthWrite, m.castShadow], m.name).toEqual([true, true, true]);
      }
      lib.refitOutfit(ref.rig, lib.withJumper(outfit, '#3b5a7a'), { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), 'in her jumper');
    } finally {
      amy.rig.drawAhead = null;
    }
  }, 120000);

  // What is on the stage is always taken off (#1832), however the change ends: a newer change asked for mid-way, a fitting on the page,
  // a hood waiting on the stage when she is fitted on the page, or the worker failing. Nothing is left on it drawn every frame, and
  // nothing goes on her still writing nothing.
  describe('a change drawn ahead, however it ends (#1832)', () => {
    let DrawAhead;
    let SwapQueue;
    beforeAll(async () => {
      ({ DrawAhead } = await import('../src/npc/drawAhead.js'));
      ({ SwapQueue } = await import('../src/npc/swapQueue.js'));
    });
    // Amy in her polo with a stage and a queue, and a way to run frames until something holds.
    const staged = (link = pageless()) => {
      const outfit = base('polo');
      lib.refitOutfit(amy.rig, outfit, { fresh: true });
      const stage = new THREE.Group();
      amy.rig.drawAhead = new DrawAhead(stage);
      const queue = new SwapQueue({ params: { budgetMs: 100 } });
      const fitter = new fit.Fitter(amy.rig, { link, queue });
      const until = async (done, most = 500) => {
        for (let i = 0; i < most && !done(); i++) {
          await new Promise((r) => setTimeout(r, 0));
          queue.run();
        }
        expect(done()).toBe(true);
      };
      return { outfit, stage, fitter, until };
    };
    // Every mesh she wears draws as it should: none still writing nothing or casting no shadow from the stage.
    const drawsAll = (rig) => {
      const off = [];
      for (const p of rig.outfitParts)
        p.traverse((o) => o.isMesh && (!o.material.colorWrite || !o.material.depthWrite) && off.push(o.name));
      return off;
    };
    afterEach(() => (amy.rig.drawAhead = null));

    it('takes off what a newer change no longer wants, and puts the coat and its hood on her drawing', async () => {
      const { outfit, stage, fitter, until } = staged();
      await fitter.adopt(outfit);
      const first = fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
      await until(() => stage.children.length > 0); // the jumper on the stage
      const dropped = [...stage.children];
      const letGo = new Set();
      for (const m of dropped) m.geometry.addEventListener('dispose', () => letGo.add(m));
      const second = fitter.refit(lib.withCoat(outfit, '#4b4a32'));
      let done = false;
      const both = Promise.all([first, second]).then(() => (done = true));
      let hoodStaged = false;
      await until(() => ((hoodStaged ||= (amy.rig.hoodAhead?.parts ?? []).some((p) => amy.rig.drawAhead.has(p))), done));
      await both;
      expect(hoodStaged).toBe(true); // the coat's hood was drawn ahead too
      expect(stage.children).toHaveLength(0);
      expect(part(amy.rig, 'jumper')).toBeUndefined();
      expect(dropped.filter((m) => !letGo.has(m)).map((m) => m.name)).toEqual([]); // the jumper's pieces let go, not left for good
      expect(drawsAll(amy.rig)).toEqual([]);
      lib.refitOutfit(ref.rig, lib.withCoat(outfit, '#4b4a32'), { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), 'coat on');
    }, 120000);

    it('takes everything off when she is fitted on the page mid-way, a hood waiting on the stage included', async () => {
      const { outfit, stage, fitter, until } = staged();
      await fitter.adopt(outfit);
      const coat = lib.withCoat(outfit, '#4b4a32');
      const asked = fitter.refit(coat);
      await until(() => (amy.rig.hoodAhead?.parts ?? []).some((p) => amy.rig.drawAhead.has(p)));
      lib.refitOutfit(amy.rig, coat); // fitted on the page while the hood is on the stage (a figure or hair change): it is the hood she gets
      let done = false;
      const both = Promise.all([asked, fitter.adopt(coat)]).then(() => (done = true));
      await until(() => done);
      await both;
      expect(stage.children).toHaveLength(0);
      expect(amy.rig.drawAhead.on.size).toBe(0);
      expect(drawsAll(amy.rig)).toEqual([]);
      const hood = amy.rig.outfitParts.filter((p) => /hood/i.test(p.name));
      expect(hood.length).toBeGreaterThan(0);
      for (const p of hood) p.traverse((o) => o.isMesh && expect(o.castShadow, o.name).toBe(true));
      lib.refitOutfit(ref.rig, coat, { fresh: true });
      same(snapshot(amy.rig), snapshot(ref.rig), 'coat on, fitted on the page');
    }, 120000);

    it('takes everything off when the worker fails mid-way, and fits her on the page', async () => {
      const link = pageless();
      let fits = 0;
      // The second change's fitting fails in the worker.
      const failing = { post: (msg) => (msg.type === 'fit' && ++fits === 3 ? Promise.resolve({ type: 'fit', error: 'gone' }) : link.post(msg)) };
      const { outfit, stage, fitter, until } = staged(failing);
      await fitter.adopt(outfit);
      const first = fitter.refit(lib.withJumper(outfit, '#3b5a7a'));
      await until(() => stage.children.length > 0);
      const warn = console.warn;
      console.warn = () => {};
      try {
        const second = fitter.refit(lib.withCoat(outfit, '#4b4a32'));
        await until(() => !fitter.working);
        await Promise.all([first, second]);
      } finally {
        console.warn = warn;
      }
      expect(fitter.link).toBe(null);
      expect(stage.children).toHaveLength(0);
      expect(amy.rig.drawAhead.on.size).toBe(0);
      expect(fitter.meshes.size).toBe(0);
      expect(drawsAll(amy.rig)).toEqual([]);
    }, 120000);
  });

  // Both girls putting jumpers on in the same second (#1642): one queue, its turns run a frame at a time on a clock each turn moves.
  it("shares one frame's budget between two girls' changes, a few meshes a frame and never both swaps in one frame", async () => {
    const { SwapQueue } = await import('../src/npc/swapQueue.js');
    const outfit = base('polo');
    let t = 0;
    const queue = new SwapQueue({ params: { budgetMs: 2.5 }, now: () => t });
    const log = [];
    // Each girl's turns through the one queue, named, a mesh taking 1 ms of the clock and a swap 3.
    const theirs = (who) => ({
      add: (turn, o) =>
        queue.add(() => {
          const r = turn();
          t += o?.first ? 3 : 1;
          log.push(`${who} ${o?.first ? 'swap' : 'mesh'}`);
          return r;
        }, o),
    });
    const fitters = [amy, ref].map((g, i) => {
      lib.refitOutfit(g.rig, outfit, { fresh: true });
      return new fit.Fitter(g.rig, { link: pageless(), queue: theirs(['amy', 'jess'][i]) });
    });
    await Promise.all(fitters.map((f) => f.adopt(outfit)));
    let done = false;
    const asked = Promise.all(fitters.map((f) => f.refit(lib.withJumper(outfit, '#3b5a7a')))).then(() => (done = true));
    const frames = [];
    while (!done && frames.length < 500) {
      await new Promise((r) => setTimeout(r, 0)); // the worker's answers come in between frames
      const from = log.length;
      queue.run();
      if (log.length > from) frames.push(log.slice(from));
    }
    await asked;
    expect(log.filter((x) => x.endsWith('mesh')).sort()).toEqual(['amy mesh', 'amy mesh', 'jess mesh', 'jess mesh']); // the jumper and its collar each
    expect(frames.every((f) => f.length <= 3)).toBe(true); // the budget and one turn over it at most
    const swaps = frames.map((f, i) => [f, i]).filter(([f]) => f.some((x) => x.endsWith('swap')));
    expect(swaps).toHaveLength(2); // in two frames, not one
    for (const [f] of swaps) expect(f[0]).toMatch(/swap$/); // each the first of its frame
    for (const g of [amy, ref]) expect(part(g.rig, 'jumper')?.parent).toBeTruthy();
    same(snapshot(amy.rig), snapshot(ref.rig), 'both in their jumpers');
  }, 120000);
});

// Looking at what she has on with rays as she stands (the cardigan's tests, #868, and the rugby shirt's, #869).
const shown = (rig, re) =>
  rig.outfitParts.filter((m) => {
    if (!re.test(m.name) || !m.isMesh) return false;
    for (let p = m; p; p = p.parent) if (!p.visible) return false;
    return true;
  });
// A plain mesh of a piece as she stands, hit from both sides, drawing only the triangles it draws (or, `whole`, all of it: the cloth of a
// top under dungarees is left undrawn where the bib covers it, #870).
const flat = (mesh, whole = false) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posedPoints(mesh), 3));
  if (whole && mesh.userData.shellIndex) geo.setIndex(mesh.userData.shellIndex.slice());
  else if (mesh.geometry.index) geo.setIndex(mesh.geometry.index.clone());
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.updateMatrixWorld(true);
  return quickRays(m);
};
/**
 * Rays at her from round about her (`angles`, degrees from straight in front, at heights `from` to `to` metres above her Neck bone),
 * stopped by her body: where one meets the outside of the outer pieces and the inner within 3 cm of each other, how often the inner is
 * nearer by over 1 mm (showing through the outer), out of how many met both. The outer's inside, met first, is the far side of an
 * opening the inner is seen through, not the inner coming through it.
 */
const through = (rig, outerRe, innerRe, { angles, from, to, outside = true, within = 0.03, whole = false, span = 0.26 }) => {
  const outer = shown(rig, outerRe).map((m) => flat(m));
  const inner = shown(rig, innerRe).map((m) => flat(m, whole));
  const own = flat(bodyMesh(rig));
  const isOuter = new Set(outer);
  const caster = new THREE.Raycaster();
  const neck = rig.bones.Neck.getWorldPosition(new THREE.Vector3());
  const turn = rig.root.getWorldQuaternion(new THREE.Quaternion());
  const up = new THREE.Vector3(0, 1, 0);
  let both = 0;
  let wrong = 0;
  for (const deg of angles) {
    const dir = new THREE.Vector3(0, 0, -1).applyAxisAngle(up, (deg * Math.PI) / 180).applyQuaternion(turn); // towards her
    const side = new THREE.Vector3().crossVectors(dir, up).normalize();
    for (let h = from; h <= to; h += 0.006) {
      for (let s = -span; s <= span; s += 0.006) {
        caster.set(neck.clone().addScaledVector(up, h).addScaledVector(side, s).addScaledVector(dir, -1), dir);
        caster.far = 2;
        const all = caster.intersectObjects([...outer, ...inner, own], false);
        const stop = all.findIndex((x) => x.object === own);
        const hits = stop < 0 ? all : all.slice(0, stop);
        const o = hits.find((x) => isOuter.has(x.object));
        const i = hits.find((x) => !isOuter.has(x.object));
        if (!o || !i || Math.abs(o.distance - i.distance) > within) continue;
        if (outside && o.face.normal.clone().transformDirection(o.object.matrixWorld).dot(dir) > 0) continue;
        both++;
        if (i.distance < o.distance - 0.001) wrong++;
      }
    }
  }
  return { both, wrong };
};

// A cardigan (#868), on the stand-in body: both girls dressed as the game dresses them, and looked at with rays as she stands.
describe('a cardigan', () => {
  let girls;
  let lib;
  let polo;
  let garment;
  let dress;
  beforeAll(async () => {
    lib = await import('../src/npc/outfit.js');
    polo = await import('../src/npc/polo.js');
    garment = await import('../src/npc/garmentMesh.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    girls = await buildAllGirls({ paint: true });
    dress = (girl, style, layers = {}) => {
      const base = lib.OUTFITS[CHARACTERS.find((c) => c.id === girl.id).params.outfit];
      lib.restyle(girl.rig, lib.withCoat(lib.withJumper(base, layers.jumper ?? null), layers.coat ?? null), completeStyle({ kind: 'cardigan', ...style }));
      girl.rig.root.updateMatrixWorld(true);
    };
  }, 120000);

  const LOOKS = [
    ['buttoned over her polo', { cardiganOver: 'polo', cardiganButtons: 1 }],
    ['buttoned over a shirt', { cardiganOver: 'shirt', cardiganButtons: 2, shirtButtons: 1 }],
    ['buttoned over a plaid', { cardiganOver: 'plaid', cardiganButtons: 1 }],
    ['open over her polo', { cardiganOver: 'polo', cardiganOpen: true }],
    ['open over a shirt, its sleeves pushed up', { cardiganOver: 'shirt', cardiganOpen: true, cardiganPushed: true }],
    ['open over a plaid', { cardiganOver: 'plaid', cardiganOpen: true }],
  ];
  const UNDER = { polo: /^polo$/, shirt: /^shirt$/, plaid: /^(plaid|polo)$/ };

  it('is cut to her bust, with five big horn buttons on her left band and a buttonhole for each undone one in the right, and Jess\'s sleeves pushed up', () => {
    expect(polo.CARDIGAN.studs).toBe(5);
    expect(polo.CARDIGAN.buttonRadius * 2).toBeCloseTo(0.016, 3);
    expect(polo.cardiganCut({ cardiganPushed: true }).sleeveLength).toBeLessThan(0.4);
    expect(polo.cardiganCut({ cardiganPushed: false }).sleeveLength).toBeGreaterThan(0.8);
    expect(polo.cardiganCut({ cardiganOpen: true }).open).toBeGreaterThanOrEqual(polo.CARDIGAN.studs);
    for (const girl of girls) {
      dress(girl, { cardiganOver: 'polo', cardiganButtons: 2 });
      const { placket, vee, pockets } = girl.rig.wardrobe.get('cardigan').made.built;
      expect(placket.buttons).toHaveLength(5);
      expect(placket.slits).toHaveLength(2);
      expect(pockets).toHaveLength(2);
      for (const s of placket.slits) expect(s.centre[0]).toBeLessThan(vee.mid(s.centre[1])); // buttonholes on her right (-x)
      for (const b of placket.buttons.slice(0, 2)) expect(b.centre[0]).toBeGreaterThan(vee.mid(b.centre[1])); // the undone on her left
      dress(girl, { cardiganOver: 'polo', cardiganOpen: true });
      const open = girl.rig.wardrobe.get('cardigan').made.built;
      expect(open.placket.buttons).toHaveLength(5);
      expect(open.placket.slits).toHaveLength(5);
      expect(open.pockets).toHaveLength(2);
    }
  }, 60000);

  for (const [name, style] of LOOKS) {
    it(`is outside the top under it, ${name}, on both girls`, async () => {
      for (const girl of girls) {
        dress(girl, style);
        let r;
        // From her hips to 5 cm under her Neck bone: above that what she has on under it stands up out of its neck, as it should.
        girl.rig.withRestPose(() => {
          r = through(girl.rig, /^cardigan(Placket|Pockets)?$/, UNDER[style.cardiganOver], { angles: [0, 45, 90, 135, 180, 225, 270, 315], from: -0.5, to: -0.05 });
        });
        expect(r.both, `${girl.id}: rays meeting both`).toBeGreaterThan(1000);
        expect(r.wrong / r.both, `${girl.id}: ${r.wrong} of ${r.both} rays met what she has on under it first`).toBeLessThanOrEqual(0.002);
      }
    }, 60000);
  }

  for (const [name, style, layers, outerRe] of [
    ['under a jumper', { cardiganOver: 'polo', cardiganButtons: 1 }, { jumper: '#5a4636' }, /^jumper$/],
    ['under a jumper, open and pushed up', { cardiganOver: 'shirt', cardiganOpen: true, cardiganPushed: true }, { jumper: '#5a4636' }, /^jumper$/],
    ['under the wax jacket', { cardiganOver: 'plaid', cardiganButtons: 2 }, { coat: '#4a4a32' }, /^coat(Placket)?$/],
    ['under a jumper and the wax jacket', { cardiganOver: 'polo', cardiganOpen: true }, { jumper: '#5a4636', coat: '#4a4a32' }, /^(jumper|coat|coatPlacket)$/],
  ]) {
    it(`does not come through a layer over it, ${name}, at her shoulders, cuffs or anywhere`, () => {
      for (const girl of girls) {
        dress(girl, style, layers);
        let r;
        girl.rig.withRestPose(() => {
          r = through(girl.rig, outerRe, /^cardigan(Placket|Pockets|Buttons)?$/, { angles: [0, 45, 90, 135, 180, 225, 270, 315], from: -0.5, to: -0.02 });
        });
        expect(r.both, `${girl.id}: rays meeting both`).toBeGreaterThan(500);
        expect(r.wrong / r.both, `${girl.id}: ${r.wrong} of ${r.both} rays met the cardigan first`).toBeLessThanOrEqual(0.002);
      }
    }, 60000);
  }

  it('lays the collar of what is under it out over its V, buttoned and open, over a polo, a shirt and a plaid', () => {
    // From in front, where the collar and the cardigan's V or its bands lie within a centimetre of each other, the collar is the nearer.
    // (Round her sides the collar's stand is inside its wide neck, as it should be: seen from a little to one side at the height of her
    // Neck bone, up to 9% of the rays meet the band rising round the stand first, by up to 7 mm.)
    for (const girl of girls) {
      for (const [name, style] of LOOKS) {
        dress(girl, style);
        let r;
        girl.rig.withRestPose(() => {
          r = through(girl.rig, /Collar$/, /^cardigan(Placket)?$/, { angles: [-20, 0, 20], from: -0.12, to: 0.05, outside: false, within: 0.01 }); // a collar is a thin fold, met from either side
        });
        expect(r.both, `${girl.id} ${name}: rays meeting the collar over the cardigan`).toBeGreaterThan(10);
        expect(r.wrong / r.both, `${girl.id} ${name}: ${r.wrong} of ${r.both} rays met the cardigan first`).toBeLessThanOrEqual(0.1);
      }
    }
  }, 120000);

  it('lays every button 0.3 mm off its band, as made', () => {
    // Each button laid on its band as the game lays it (layOnCloth), and the rim of its underside (every 7th point of its profile, from the
    // 7th) measured as she stands, back along the way the button faces, to the band. As made, not as skinned: blended skin moves the polo's
    // own buttons a few tenths of a millimetre either way at her waist, the cloth under them too.
    const { rayHit } = garment;
    for (const girl of girls) {
      for (const style of [{ cardiganButtons: 1 }, { cardiganButtons: 2 }, { cardiganOpen: true }]) {
        dress(girl, { cardiganOver: 'polo', ...style });
        const { placket } = girl.rig.wardrobe.get('cardigan').made.built;
        expect(placket.buttons).toHaveLength(5);
        placket.buttons.forEach((b, k) => {
          const { shape, lay } = polo.layOnCloth(b, (centre, normal) => polo.buttonShape(centre, normal, polo.CARDIGAN.buttonRadius));
          const rim = lay(shape.points).filter((_, i) => i % 7 === 6);
          expect(rim).toHaveLength(18);
          // The way it faces: from its unlaid underside's middle out to its dish.
          const under = shape.points.filter((_, i) => i % 7 === 6).reduce((s, q) => s.add(new THREE.Vector3(...q)), new THREE.Vector3()).divideScalar(18);
          const n = new THREE.Vector3(...shape.points[0]).sub(under).normalize();
          // Every point of every rim on its band.
          const hits = rim.map((q) => rayHit(placket, new THREE.Vector3(...q.rest).addScaledVector(n, 0.01).toArray(), n.clone().negate().toArray()));
          expect(hits.filter(Boolean).length, `${girl.id} ${JSON.stringify(style)}, button ${k + 1}: rim on its band`).toBe(18);
          for (const hit of hits.filter(Boolean)) {
            // To within 0.2 mm: a band lying on her curves under a rim is met a little nearer or further along the button's own facing
            // (measured 0.23 to 0.45 mm).
            expect(hit.t - 0.01, `${girl.id} ${JSON.stringify(style)}, button ${k + 1}`).toBeGreaterThan(0.0001);
            expect(hit.t - 0.01, `${girl.id} ${JSON.stringify(style)}, button ${k + 1}`).toBeLessThan(0.0005);
          }
        });
      }
    }
  }, 60000);

  it('draws its rib round her body and round each arm, as she stands, the same way on both girls', () => {
    for (const girl of girls) {
      dress(girl, { cardiganOver: 'polo' });
      const { mesh, built } = girl.rig.wardrobe.get('cardigan').made;
      expect(mesh.geometry.attributes.ribAt.count).toBe(mesh.geometry.attributes.position.count);
      const body = built.shell.verts.filter((v) => v.rib[2] === polo.RIBS.body);
      const arms = built.shell.verts.filter((v) => v.rib[2] === polo.RIBS.arm);
      expect(arms.length).toBeGreaterThan(100);
      // Her front is +z as she stands, her left +x: at her front the angle is 0, at her back half a turn, at her left a quarter.
      const most = (list, f) => list.reduce((a, v) => (f(v) > f(a) ? v : a));
      const x0 = built.vee.mid(built.vee.bottom);
      const middle = body.filter((v) => Math.abs(v.rest[0] - x0) < 0.015);
      expect(most(middle, (v) => v.rest[2]).rib[0]).toBeGreaterThan(0.95);
      expect(most(middle, (v) => -v.rest[2]).rib[0]).toBeLessThan(-0.95);
      const left = most(body, (v) => v.rest[0] - 2 * Math.abs(v.rest[2]));
      expect(left.rib[1]).toBeGreaterThan(0.7);
      // Round each arm the angle runs all the way round.
      const angles = arms.map((v) => Math.atan2(v.rib[1], v.rib[0]));
      expect(Math.min(...angles)).toBeLessThan(-2.8);
      expect(Math.max(...angles)).toBeGreaterThan(2.8);
      // Its bands and pockets carry it from the cloth under them.
      expect(shown(girl.rig, /^cardigan(Placket|Pockets)$/).every((m) => m.geometry.attributes.ribAt)).toBe(true);
    }
  }, 60000);

  it('takes mud as the other cloth does, over its own rib', async () => {
    const { GirlMud, mudKindOfPart } = await import('../src/effects/girlMud.js');
    expect(mudKindOfPart('cardigan', true)).toBe('cloth');
    expect(mudKindOfPart('cardiganPockets', true)).toBe('cloth');
    const [amy] = girls;
    new GirlMud(amy.rig);
    dress(amy, { cardiganOver: 'polo' });
    const cardigan = amy.rig.outfitParts.find((m) => m.name === 'cardigan');
    expect(cardigan.material.userData.girlMud).toBe(true);
    expect(cardigan.geometry.attributes.girlPos).toBeTruthy();
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    cardigan.material.onBeforeCompile(shader, null);
    expect(shader.vertexShader).toMatch(/vRibAt = ribAt/);
    expect(shader.vertexShader).toMatch(/vGirlPos = girlPos/);
    expect(shader.fragmentShader).toMatch(/ribPhase/);
    expect(shader.fragmentShader).toMatch(/uGirlMud/);
    amy.rig.onDressed = null;
  });
});

// A hooped rugby shirt in place of her polo (#869), on the stand-in body: both girls dressed as the game dresses them.
describe('a rugby shirt', () => {
  let girls;
  let lib;
  let polo;
  let collar;
  let garment;
  let dress;
  beforeAll(async () => {
    lib = await import('../src/npc/outfit.js');
    polo = await import('../src/npc/polo.js');
    collar = await import('../src/npc/collar.js');
    garment = await import('../src/npc/garmentMesh.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    girls = await buildAllGirls({ paint: true });
    dress = (girl, style, layers = {}) => {
      const base = lib.OUTFITS[CHARACTERS.find((c) => c.id === girl.id).params.outfit];
      lib.restyle(girl.rig, lib.withCoat(lib.withJumper(base, layers.jumper ?? null), layers.coat ?? null), completeStyle({ kind: 'rugby', ...style }));
      girl.rig.root.updateMatrixWorld(true);
    };
  }, 120000);

  const made = (girl) => girl.rig.wardrobe.get('rugby').made;
  // How much of a point's skin is her arm's, by the mesh's own skin weights.
  const armShare = (mesh, i, re = /^(Left|Right)(Arm|ForeArm|Hand)/) => {
    const si = mesh.geometry.attributes.skinIndex;
    const sw = mesh.geometry.attributes.skinWeight;
    let s = 0;
    for (let k = 0; k < 4; k++) if (re.test(mesh.skeleton.bones[si.getComponent(i, k)].name)) s += sw.getComponent(i, k);
    return s;
  };

  it('is cut with its sleeves pushed up to mid forearm, untucked with side vents, a 14 cm placket with two buttons, and a stiffer, squarer collar', () => {
    const { RUGBY } = polo;
    expect(RUGBY.sleeveFrom).toBe('ForeArm');
    expect(RUGBY.sleeveLength).toBeGreaterThan(0.35);
    expect(RUGBY.sleeveLength).toBeLessThan(0.65);
    expect(RUGBY.tucked).toBe(false);
    expect(RUGBY.placketLength).toBeCloseTo(0.14, 2);
    expect(RUGBY.buttons).toHaveLength(2);
    expect(RUGBY.hoop).toBeCloseTo(0.08, 3); // each hoop about 8 cm deep
    const { RUGBY_COLLAR, COLLAR } = collar;
    expect(RUGBY_COLLAR.stand).toBeGreaterThan(COLLAR.stand); // standing up a little at the back
    expect(RUGBY_COLLAR.stand - RUGBY_COLLAR.standFront).toBeGreaterThan(0.01);
    expect(RUGBY_COLLAR.tipRound).toBeLessThan(COLLAR.tipRound); // squarer points
    expect(RUGBY_COLLAR.thickness).toBeGreaterThan(COLLAR.thickness); // stiffer twill
    expect(RUGBY_COLLAR.lean).toBeLessThan(COLLAR.lean);
    for (const girl of girls) {
      dress(girl, { rugbyButtons: 0 });
      const done = made(girl).built;
      expect(done.placket.buttons, `${girl.id} done up`).toHaveLength(2);
      expect(done.placket.slits).toHaveLength(0);
      dress(girl, { rugbyButtons: 2 });
      const { built, data } = made(girl);
      expect(built.placket.buttons, `${girl.id} undone`).toHaveLength(2);
      expect(built.placket.slits).toHaveLength(2);
      for (const b of built.placket.buttons) expect(b.centre[0]).toBeGreaterThan(built.vee.mid(b.centre[1])); // the undone on her left
      // Untucked, its hem a little below her shorts' waistband at her front and back, and higher at each side, where it is vented.
      const mid = data.bones.Spine ?? data.bones.Neck;
      const hem = built.shell.verts.filter((v) => v.edge === 'hem' && !v.apart);
      const angle = (v) => Math.atan2(v.rest[0] - mid[0], v.rest[2] - mid[2]);
      const at = (a, w) => hem.filter((v) => Math.abs(Math.atan2(Math.sin(angle(v) - a), Math.cos(angle(v) - a))) < w).map((v) => v.rest[1]);
      const front = Math.min(...at(0, 0.3));
      expect(front).toBeLessThan(data.waist - 0.03);
      expect(front).toBeGreaterThan(data.waist - 0.1);
      for (const side of [Math.PI / 2, -Math.PI / 2]) expect(Math.max(...at(side, 0.3)), `${girl.id} vent at ${side}`).toBeGreaterThan(front + 0.02);
      // Its badge on her left chest.
      const x0 = built.vee.mid(built.logo.verts[0].rest[1]);
      expect(built.logo.verts.every((v) => v.rest[0] > x0 + 0.03)).toBe(true);
      expect(shown(girl.rig, /^rugbyLogo$/)).toHaveLength(1);
    }
  }, 60000);

  it('draws its hoops level round her body and round each arm as she stands, with its cuffs plain', () => {
    for (const girl of girls) {
      dress(girl, { rugbyButtons: 0 });
      const { mesh, built } = made(girl);
      const hoop = mesh.geometry.attributes.hoopAt;
      expect(hoop.count).toBe(mesh.geometry.attributes.position.count);
      let pts;
      girl.rig.withRestPose(() => {
        girl.rig.root.updateMatrixWorld(true);
        pts = posedPoints(mesh);
      });
      // Its face, not the strips turned in at its edges, which carry the hoop of the edge they are turned in from.
      const used = [...new Set(mesh.geometry.index.array)].filter((i) => !built.shell.verts[i].apart);
      // Round her body: points carried by no arm, in 4 mm bands of height as she stands, all at one place in the hoops.
      const bands = new Map();
      for (const i of used) {
        if (armShare(mesh, i) > 0.02 || hoop.getY(i) > 0.5) continue;
        const k = Math.round(pts[i * 3 + 1] / 0.004);
        bands.set(k, [...(bands.get(k) ?? []), hoop.getX(i)]);
      }
      const full = [...bands.entries()].filter(([, l]) => l.length >= 12);
      expect(full.length, `${girl.id}: bands round her body`).toBeGreaterThan(40);
      for (const [k, l] of full) expect(Math.max(...l) - Math.min(...l), `${girl.id}: band at ${(k * 0.004).toFixed(3)} m`).toBeLessThan(0.008);
      // And it goes down her as her height does: two bands 10 cm apart are 10 cm apart in the hoops.
      const keys = full.map(([k]) => k).sort((a, b) => a - b);
      const avg = (k) => bands.get(k).reduce((s, x) => s + x, 0) / bands.get(k).length;
      const lo = keys[5];
      const hi = keys.find((k) => k >= lo + 25);
      expect(Math.abs(avg(lo) - avg(hi)) / ((hi - lo) * 0.004)).toBeCloseTo(1, 1);
      // Round each arm: points her arm carries alone are as far down the hoops as they are along her arm, give or take a few millimetres,
      // so each hoop goes round the arm square to it.
      for (const side of ['Left', 'Right']) {
        const from = girl.rig.bones[`${side}Arm`].getWorldPosition(new THREE.Vector3());
        let along;
        girl.rig.withRestPose(() => {
          girl.rig.root.updateMatrixWorld(true);
          from.copy(girl.rig.bones[`${side}Arm`].getWorldPosition(new THREE.Vector3()));
          along = girl.rig.bones[`${side}Hand`].getWorldPosition(new THREE.Vector3()).sub(from).normalize();
        });
        const offsets = [];
        let cuffs = 0;
        let plainCuffs = 0;
        const reach = Math.max(...used.filter((i) => armShare(mesh, i, new RegExp(`^${side}(Arm|ForeArm|Hand)`)) > 0.98).map((i) => new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]).sub(from).dot(along)));
        for (const i of used) {
          if (armShare(mesh, i, new RegExp(`^${side}(Arm|ForeArm|Hand)`)) < 0.98) continue;
          const s = new THREE.Vector3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]).sub(from).dot(along);
          if (s > reach - 0.012) {
            cuffs++;
            if (hoop.getY(i) > 0.5) plainCuffs++;
            continue;
          }
          if (hoop.getY(i) > 0.5) continue;
          offsets.push(hoop.getX(i) - s);
        }
        expect(offsets.length, `${girl.id}: points round her ${side} arm`).toBeGreaterThan(60);
        expect(Math.max(...offsets) - Math.min(...offsets), `${girl.id}: her ${side} arm`).toBeLessThan(0.006);
        expect(cuffs).toBeGreaterThan(10);
        expect(plainCuffs / cuffs, `${girl.id}: her ${side} cuff in plain white`).toBeGreaterThan(0.9);
      }
    }
  }, 60000);

  it('is hooped in its two colours by its material, its collar and placket plain white', () => {
    const [amy] = girls;
    dress(amy, { rugby: ['#1f2d4f', '#d8a93a'] });
    const mesh = amy.rig.outfitParts.find((m) => m.name === 'rugby');
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mesh.material.onBeforeCompile(shader, null);
    expect(shader.vertexShader).toMatch(/hoopAt/);
    expect(shader.fragmentShader).toMatch(/hoopA/);
    expect('#' + shader.uniforms.hoopA.value.getHexString()).toBe('#1f2d4f');
    expect('#' + shader.uniforms.hoopB.value.getHexString()).toBe('#d8a93a');
    for (const name of ['rugbyCollar', 'rugbyPlacket']) {
      const part = amy.rig.outfitParts.find((m) => m.name === name);
      expect(part, name).toBeTruthy();
      expect(part.material.customProgramCacheKey?.() ?? '', name).not.toMatch(/hoop/);
      const tone = part.geometry.attributes.color ? new THREE.Color().fromBufferAttribute(part.geometry.attributes.color, 0) : part.material.color;
      expect(Math.min(tone.r, tone.g, tone.b), `${name} white`).toBeGreaterThan(0.7);
    }
  });

  it('lays both buttons 0.3 mm off the placket, white rubber with grey in their holes', () => {
    const { rayHit } = garment;
    expect(polo.RUGBY.buttonMetal).toBe(0);
    const face = new THREE.Color(polo.RUGBY.buttonColour);
    expect(Math.min(face.r, face.g, face.b)).toBeGreaterThan(0.8);
    for (const girl of girls) {
      for (const rugbyButtons of [0, 2]) {
        dress(girl, { rugbyButtons });
        const { placket } = made(girl).built;
        expect(placket.buttons).toHaveLength(2);
        placket.buttons.forEach((b, k) => {
          const { shape, lay } = polo.layOnCloth(b, (centre, normal) => polo.buttonShape(centre, normal, polo.RUGBY.buttonRadius));
          const rim = lay(shape.points).filter((_, i) => i % 7 === 6);
          expect(rim).toHaveLength(18);
          const under = shape.points.filter((_, i) => i % 7 === 6).reduce((s, q) => s.add(new THREE.Vector3(...q)), new THREE.Vector3()).divideScalar(18);
          const n = new THREE.Vector3(...shape.points[0]).sub(under).normalize();
          const hits = rim.map((q) => rayHit(placket, new THREE.Vector3(...q.rest).addScaledVector(n, 0.01).toArray(), n.clone().negate().toArray()));
          expect(hits.filter(Boolean).length, `${girl.id} ${rugbyButtons} undone, button ${k + 1}: rim on the placket`).toBe(18);
          for (const hit of hits.filter(Boolean)) {
            expect(hit.t - 0.01, `${girl.id} ${rugbyButtons} undone, button ${k + 1}`).toBeGreaterThan(0.0001);
            expect(hit.t - 0.01, `${girl.id} ${rugbyButtons} undone, button ${k + 1}`).toBeLessThan(0.0005);
          }
        });
        // Its holes a shade of grey.
        const buttons = girl.rig.outfitParts.find((m) => m.name === 'rugbyButtons');
        const colours = buttons.geometry.attributes.color;
        const greys = Array.from({ length: colours.count }, (_, i) => new THREE.Color().fromBufferAttribute(colours, i)).filter((c) => Math.abs(c.r - c.g) < 0.02 && Math.abs(c.g - c.b) < 0.02 && c.r > 0.1 && c.r < 0.5);
        expect(greys.length).toBeGreaterThan(0);
      }
    }
  }, 60000);

  it("lays its collar out over a jumper's neck", () => {
    // From in front and behind, where the collar and the jumper lie within a centimetre of each other, the collar is the nearer.
    for (const girl of girls) {
      for (const rugbyButtons of [0, 2]) {
        dress(girl, { rugbyButtons }, { jumper: '#5a4636' });
        let r;
        girl.rig.withRestPose(() => {
          r = through(girl.rig, /^rugbyCollar$/, /^jumper$/, { angles: [-30, 0, 30, 150, 180, 210], from: -0.12, to: 0.06, outside: false, within: 0.01 });
        });
        expect(r.both, `${girl.id} ${rugbyButtons} undone: rays meeting the collar over the jumper`).toBeGreaterThan(10);
        expect(r.wrong / r.both, `${girl.id} ${rugbyButtons} undone: ${r.wrong} of ${r.both} rays met the jumper first`).toBeLessThanOrEqual(0.05);
      }
    }
  }, 60000);

  for (const [name, layers, outerRe] of [
    ['a jumper', { jumper: '#5a4636' }, /^jumper$/],
    ['the wax jacket', { coat: '#4a4a32' }, /^coat(Placket)?$/],
  ]) {
    it(`does not come through ${name} over it`, () => {
      for (const girl of girls) {
        dress(girl, { rugbyButtons: 2 }, layers);
        let r;
        girl.rig.withRestPose(() => {
          r = through(girl.rig, outerRe, /^rugby(Placket|Buttons|Logo)?$/, { angles: [0, 45, 90, 135, 180, 225, 270, 315], from: -0.5, to: -0.02 });
        });
        expect(r.both, `${girl.id}: rays meeting both`).toBeGreaterThan(500);
        expect(r.wrong / r.both, `${girl.id}: ${r.wrong} of ${r.both} rays met the rugby shirt first`).toBeLessThanOrEqual(0.002);
      }
    }, 60000);
  }

  it('takes mud as the other cloth does, over its hoops', async () => {
    const { GirlMud, mudKindOfPart } = await import('../src/effects/girlMud.js');
    expect(mudKindOfPart('rugby', true)).toBe('cloth');
    expect(mudKindOfPart('rugbyLogo', true)).toBe(null);
    const [amy] = girls;
    new GirlMud(amy.rig);
    dress(amy, { rugbyButtons: 0 });
    const shirt = amy.rig.outfitParts.find((m) => m.name === 'rugby');
    expect(shirt.material.userData.girlMud).toBe(true);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    shirt.material.onBeforeCompile(shader, null);
    expect(shader.vertexShader).toMatch(/hoopAt/);
    expect(shader.fragmentShader).toMatch(/uGirlMud/);
    amy.rig.onDressed = null;
  });
});

// Dungarees in place of her bottoms (#870), on the stand-in body: both girls dressed as the game dresses them.
describe('dungarees', () => {
  let girls;
  let lib;
  let polo;
  let garment;
  let dress;
  beforeAll(async () => {
    lib = await import('../src/npc/outfit.js');
    polo = await import('../src/npc/polo.js');
    garment = await import('../src/npc/garmentMesh.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    girls = await buildAllGirls({ paint: true });
    dress = (girl, style, layers = {}) => {
      const base = lib.OUTFITS[CHARACTERS.find((c) => c.id === girl.id).params.outfit];
      lib.restyle(girl.rig, lib.withCoat(lib.withJumper(base, layers.jumper ?? null), layers.coat ?? null), completeStyle({ kind: 'polo', bottoms: 'jeans', dungarees: true, ...style }));
      girl.rig.root.updateMatrixWorld(true);
    };
  }, 120000);

  const made = (girl) => girl.rig.wardrobe.get('dungarees')?.made;

  // A jumper over dungarees no slower than over jeans (#1761): tucking and hiding against their 11,000 to 13,000 triangles took a jumper
  // put on 2.1 s and taken off 1.2 s over them on Jess, against 1.4 and 0.7 over jeans. The best of three rounds of each, on the same top.
  it('put a jumper on and take it off no slower than jeans do', async () => {
    const { completeStyle } = await import('../src/npc/outfits.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    const jess = girls.find((g) => g.id === 'jess');
    const base = lib.OUTFITS[CHARACTERS.find((c) => c.id === 'jess').params.outfit];
    const best = { jeans: { on: Infinity, off: Infinity }, dungarees: { on: Infinity, off: Infinity } };
    for (let round = 0; round < 3; round++) {
      for (const day of ['jeans', 'dungarees']) {
        const style = completeStyle({ kind: 'plaid', plaidOpen: true, bottoms: 'jeans', dungarees: day === 'dungarees', strapDown: true });
        lib.restyle(jess.rig, base, style);
        for (const [change, outfit] of [['on', lib.withJumper(base, '#3b5a7a')], ['off', base]]) {
          const t = performance.now();
          lib.restyle(jess.rig, outfit, style);
          best[day][change] = Math.min(best[day][change], performance.now() - t);
        }
      }
    }
    for (const change of ['on', 'off']) expect(best.dungarees[change], `jumper ${change}: ${JSON.stringify(best)}`).toBeLessThanOrEqual(best.jeans[change]);
  }, 120000);

  it('are the jeans\' legs with a bib to the middle of her chest, two 3.5 cm straps crossing behind her, clasps, buttons and pockets', async () => {
    const { DUNGAREES, JEANS } = await import('../src/npc/shorts.js');
    expect(DUNGAREES.tuckAt).toBe(JEANS.tuckAt); // tucked into her wellies as the jeans are
    for (const girl of girls) {
      dress(girl, {});
      const d = made(girl);
      expect(d, girl.id).toBeTruthy();
      const { built, data } = d;
      expect(girl.rig.outfitParts.some((m) => /^(jeans|shorts|leggings|joggers)$/.test(m.name))).toBe(false); // in place of her bottoms
      // Its bib's top a little above the fullest of her bust, well below her neck.
      const { bust, top } = built.fields.bib;
      expect(top - bust.y).toBeCloseTo(DUNGAREES.bib.top, 3);
      expect(data.bones.Neck[1] - top).toBeGreaterThan(0.1);
      const used = [...new Set(built.cloth.tris.flat())].map((i) => built.cloth.verts[i]);
      const bibTop = Math.max(...used.filter((v) => v.rest[2] > data.bones.Hips[2]).map((v) => v.rest[1]));
      // (stood out over the top under it, along the way her bust's upper slope faces, it rises a little)
      expect(Math.abs(bibTop - top), `${girl.id}: the bib's top edge`).toBeLessThan(0.025);
      // Two straps, each 3.5 cm across, from her front over her shoulder to the other side of her middle at her back.
      expect(built.straps).toHaveLength(2);
      for (const s of built.straps) {
        const across = s.verts.length / s.path.length;
        const mid = Math.floor(s.path.length / 2) * across;
        expect(Math.hypot(...garment.vec.sub(s.verts[mid].rest, s.verts[mid + across - 1].rest)), `${girl.id}: strap width`).toBeCloseTo(0.035, 2);
        const [first, last] = [s.path[0].p, s.path.at(-1).p];
        expect(Math.sign(first[0] - data.bones.Neck[0])).toBe(s.side);
        expect(Math.sign(last[0] - data.bones.Neck[0])).toBe(-s.side); // crossed over to her other side
        expect(last[2]).toBeLessThan(data.bones.Hips[2]); // at her back
        expect(Math.max(...s.path.map((q) => q.p[1]))).toBeGreaterThan(data.bones.Neck[1] - 0.08); // over her shoulder
        // Laid all the way, never a straight run across a gap (inside her top's neckline the rays met nothing, and it cut through her shoulder).
        const steps = s.path.slice(1).map((q, i) => Math.hypot(...garment.vec.sub(q.p, s.path[i].p)));
        expect(Math.max(...steps), `${girl.id}: the longest step along the strap`).toBeLessThan(0.03);
      }
      const kinds = built.hardware.map((h) => h.kind).sort();
      expect(kinds).toEqual(['bibButton', 'bibButton', 'clasp', 'clasp', 'sideButton', 'sideButton', 'sideButton', 'sideButton']);
      expect(built.pockets.bib && built.pockets.rule && built.pockets.hammerLoop).toBeTruthy();
      // The rule pocket and the hammer loop on her right leg (-x), the pocket on the bib.
      for (const p of [built.pockets.rule, built.pockets.hammerLoop]) for (const v of p.verts) expect(v.rest[0]).toBeLessThan(data.bones.Hips[0] - 0.05);
      for (const v of built.pockets.bib.verts) expect(v.rest[1]).toBeGreaterThan(data.waist);
      // One mesh, as her jeans are.
      expect(girl.rig.outfitParts.filter((m) => /dungarees/i.test(m.name))).toHaveLength(1);
    }
  }, 60000);

  const LOOKS = [
    ['over her polo', { kind: 'polo' }, /^polo$/],
    ['over an open plaid', { kind: 'plaid', plaidOpen: true, strapDown: true, sideOpen: true }, /^(plaid|polo)$/],
    ['over a buttoned plaid', { kind: 'plaid' }, /^(plaid|polo)$/],
    ['over two polos', { kind: 'doublePolo' }, /^(overPolo|polo)$/],
    ['over a rugby shirt', { kind: 'rugby', rugbyButtons: 2 }, /^rugby$/],
  ];
  for (const [name, style, under] of LOOKS) {
    it(`have their bib outside the top under it, ${name}, on both girls`, () => {
      // From in front and a little to either side, over her bust and belly within the bib's width: rays meeting the bib and the top within
      // 3 cm of each other meet the bib first. (Past its edges the top over the outer side of her bust, and bloused over the waistband at her
      // sides, is rightly in front of it.) All of the top, as made: under the bib it is left undrawn.
      for (const girl of girls) {
        dress(girl, style);
        let r;
        girl.rig.withRestPose(() => {
          r = through(girl.rig, /^dungarees$/, under, { angles: [-15, 0, 15], from: -0.42, to: -0.15, whole: true, span: 0.1 }); // to the bib's top
        });
        expect(r.both, `${girl.id}: rays meeting both`).toBeGreaterThan(300);
        expect(r.wrong / r.both, `${girl.id}: ${r.wrong} of ${r.both} rays met the top first`).toBeLessThanOrEqual(0.002);
      }
    }, 60000);
  }

  it('lay every clasp and button 0.3 mm off the cloth, as made', () => {
    // Each laid as the game lays it (layOnCloth), the rim of its underside measured back along the way it faces to the cloth under it: the
    // bib or the hips for the buttons and a strap's clasp, the hanging strap for the clasp of one let down.
    const { rayHit } = garment;
    for (const girl of girls) {
      for (const style of [{}, { strapDown: true, sideOpen: true }]) {
        dress(girl, style);
        const { hardware } = made(girl).built;
        expect(hardware.length).toBe(8);
        hardware.forEach((h, k) => {
          const { shape, lay } = polo.layOnCloth(h.b, h.make, h.lift, h.options);
          const laid = lay(shape.points);
          const rim = shape.rim.map((i) => laid[i]);
          const centre = (list) => list.reduce((s, q) => s.add(new THREE.Vector3(...q)), new THREE.Vector3()).divideScalar(list.length);
          const n = centre(shape.points).sub(centre(shape.rim.map((i) => shape.points[i]))).normalize();
          const hits = rim.map((q) => rayHit(h.b.on, new THREE.Vector3(...q.rest).addScaledVector(n, 0.01).toArray(), n.clone().negate().toArray()));
          const label = `${girl.id} ${JSON.stringify(style)} ${h.kind} ${k}`;
          expect(hits.filter(Boolean).length, `${label}: rim on the cloth`).toBe(rim.length);
          for (const hit of hits) {
            expect(hit.t - 0.01, label).toBeGreaterThan(0.0001);
            expect(hit.t - 0.01, label).toBeLessThan(0.0005);
          }
        });
      }
    }
  }, 60000);

  it('hang a strap let down from the back of the waistband, inside her outline from behind, skinned to her hips, its clasp on its end', () => {
    for (const girl of girls) {
      dress(girl, { strapDown: true });
      const { built, data } = made(girl);
      expect(built.straps).toHaveLength(1);
      const { hanging } = built;
      expect(hanging).toBeTruthy();
      // Her outline from behind at a height: where her body's faces (not her arms' or hands', which hang beside her) cross it, across her,
      // as spans joined where they overlap: her seat, then each leg with the gap between them outside it.
      const own = lib.bodyData(girl.rig, lib.bodyMesh(girl.rig));
      const limb = (i) => /Arm|Hand/.test(own.boneNames[own.verts[i].weights.reduce((a, b) => (b[1] > a[1] ? b : a))[0]] ?? '');
      const spans = (y) => {
        const out = [];
        for (let t = 0; t < own.index.length; t += 3) {
          const tri = [own.index[t], own.index[t + 1], own.index[t + 2]];
          if (tri.some(limb)) continue;
          const xs = [];
          for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
            const [p, q] = [own.verts[tri[a]].rest, own.verts[tri[b]].rest];
            if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) continue;
            xs.push(p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]));
          }
          if (xs.length >= 2) out.push([Math.min(...xs), Math.max(...xs)]);
        }
        out.sort((a, b) => a[0] - b[0]);
        const joined = [];
        for (const s of out) {
          if (joined.length && s[0] <= joined.at(-1)[1] + 1e-4) joined.at(-1)[1] = Math.max(joined.at(-1)[1], s[1]);
          else joined.push([...s]);
        }
        return joined;
      };
      for (const v of hanging.verts) {
        const inside = spans(v.rest[1]).some(([a, b]) => v.rest[0] > a && v.rest[0] < b);
        expect(inside, `${girl.id}: at ${v.rest[1].toFixed(3)}, x ${v.rest[0].toFixed(3)} outside ${JSON.stringify(spans(v.rest[1]))}`).toBe(true);
        expect(v.rest[2]).toBeLessThan(data.bones.Hips[2] - 0.05); // behind her
      }
      const ys = hanging.verts.map((v) => v.rest[1]);
      expect(Math.max(...ys)).toBeGreaterThan(data.waist - 0.02); // from the waistband
      expect(Math.min(...ys)).toBeLessThan(data.waist - 0.35); // hanging down behind her thigh
      const hips = data.boneNames.indexOf('Hips');
      expect(hanging.verts[0].weights).toEqual([[hips, 1]]);
      expect(built.hardware.filter((h) => h.kind === 'clasp' && h.b.on === hanging)).toHaveLength(1);
    }
  }, 60000);

  it('gape at her left hip with its button undone, her top showing through', () => {
    // Rays at her left hip, from the waistband down the opening: how many meet her polo before the dungarees.
    for (const girl of girls) {
      const count = () => {
        let n = 0;
        girl.rig.withRestPose(() => {
          const rig = girl.rig;
          const [top] = shown(rig, /^polo$/).map((m) => flat(m));
          const cloth = shown(rig, /^dungarees$/).map((m) => flat(m));
          const own = flat(bodyMesh(rig));
          const neck = rig.bones.Neck.getWorldPosition(new THREE.Vector3());
          const turn = rig.root.getWorldQuaternion(new THREE.Quaternion());
          const up = new THREE.Vector3(0, 1, 0);
          const caster = new THREE.Raycaster();
          for (const deg of [70, 90, 110]) {
            const dir = new THREE.Vector3(0, 0, -1).applyAxisAngle(up, (deg * Math.PI) / 180).applyQuaternion(turn); // from her left
            const side = new THREE.Vector3().crossVectors(dir, up).normalize();
            for (let h = -0.6; h <= -0.25; h += 0.004) {
              for (let s = -0.15; s <= 0.15; s += 0.004) {
                caster.set(neck.clone().addScaledVector(up, h).addScaledVector(side, s).addScaledVector(dir, -1), dir);
                caster.far = 2;
                const [first] = caster.intersectObjects([top, ...cloth, own], false);
                if (first?.object === top) n++;
              }
            }
          }
        });
        return n;
      };
      dress(girl, { sideOpen: false });
      const shut = count();
      dress(girl, { sideOpen: true });
      const open = count();
      expect(open, `${girl.id}: rays meeting her polo first, ${shut} done up and ${open} undone`).toBeGreaterThan(shut + 20);
    }
  }, 60000);

  for (const [name, layers, outerRe] of [
    ['a jumper', { jumper: '#5a4636' }, /^jumper$/],
    ['the wax jacket', { coat: '#4a4a32' }, /^coat(Placket)?$/],
  ]) {
    it(`do not come through ${name} over them, bib or straps`, () => {
      for (const girl of girls) {
        for (const style of [{}, { kind: 'plaid', plaidOpen: true, strapDown: true }]) {
          dress(girl, style, layers);
          let r;
          // From her shoulders down to just above the jumper's hem, as the bib and straps are: at the hem itself the legs below show out past
          // it, as jeans do.
          girl.rig.withRestPose(() => {
            r = through(girl.rig, outerRe, /^dungarees$/, { angles: [0, 45, 90, 135, 180, 225, 270, 315], from: -0.41, to: -0.02 });
          });
          expect(r.both, `${girl.id}: rays meeting both`).toBeGreaterThan(500);
          expect(r.wrong / r.both, `${girl.id} ${JSON.stringify(style)}: ${r.wrong} of ${r.both} rays met the dungarees first`).toBeLessThanOrEqual(0.002);
        }
      }
    }, 60000);
  }

  it('take mud and wet as the other cloth does, their metal shiny and its own colour', async () => {
    const { GirlMud, mudKindOfPart } = await import('../src/effects/girlMud.js');
    expect(mudKindOfPart('dungarees', true)).toBe('cloth');
    const [amy] = girls;
    new GirlMud(amy.rig);
    dress(amy, {});
    const d = amy.rig.outfitParts.find((m) => m.name === 'dungarees');
    expect(d.material.userData.girlMud).toBe(true);
    expect(d.geometry.attributes.girlPos).toBeTruthy();
    expect(d.geometry.attributes.metalAt.count).toBe(d.geometry.attributes.position.count);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    d.material.onBeforeCompile(shader, null);
    expect(shader.vertexShader).toMatch(/vMetalAt = metalAt/);
    expect(shader.fragmentShader).toMatch(/metalnessFactor = mix\(metalnessFactor/);
    expect(shader.fragmentShader).toMatch(/uGirlMud/);
    amy.rig.onDressed = null;
  });
});

describe("the skin in an open polo's V", () => {
  // Only the points it draws are sent to the GPU (#1858): the cuts left two in three to four in five behind, made again at every button.
  it('keeps no point its triangles do not use, and draws the same triangles in the same places', async () => {
    const lib = await import('../src/npc/outfit.js');
    const { insetPatch } = await import('../src/npc/polo.js');
    const { completeStyle } = await import('../src/npc/outfits.js');
    const { CHARACTERS } = await import('../src/npc/characters.js');
    for (const { id, rig } of await buildAllGirls({ paint: true })) {
      const params = CHARACTERS.find((c) => c.id === id).params;
      for (const poloOpen of [1, 3]) {
        lib.refitOutfit(rig, { ...lib.OUTFITS[params.outfit], style: completeStyle({ kind: 'polo' }), poloOpen });
        const vees = rig.outfitParts.filter((m) => m.name === 'poloVee');
        expect(vees, `${id}, ${poloOpen} undone`).toHaveLength(1);
        const geo = vees[0].geometry;
        const used = new Set(geo.index.array);
        expect(used.size, `${id}, ${poloOpen} undone`).toBe(geo.attributes.position.count);
        // The same triangles as the patch before it was compacted, corner by corner, in the same order.
        const made = [...rig.wardrobe.values()].find((w) => w.made?.inset)?.made;
        const patch = insetPatch(lib.bodyData(rig, lib.bodyMesh(rig)), made.built.vee, made.spec);
        // The mesh is made from the inset as built, its index the inset's own.
        expect(Array.from(geo.index.array), `${id}, ${poloOpen} undone`).toEqual(made.inset.tris.flat());
        expect(geo.attributes.position.count, `${id}, ${poloOpen} undone`).toBe(made.inset.verts.length);
        expect(vees[0].userData.shakeFrom, `${id}, ${poloOpen} undone`).toEqual(made.inset.verts.map((q) => q.from));
        // Corner by corner, the same place, shading, weights and point of her it shakes with as before it was compacted.
        const corners = (m) => m.tris.flat().map((i) => [m.verts[i].bind, m.shade[i], m.verts[i].weights, m.verts[i].from]);
        expect(corners(made.inset), `${id}, ${poloOpen} undone`).toEqual(corners(patch));
        expect(patch.verts.length, `${id}, ${poloOpen} undone: the patch had points to spare`).toBeGreaterThan(geo.attributes.position.count);
      }
    }
  }, 90000);
});
