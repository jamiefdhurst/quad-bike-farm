import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { OUTFITS, withShirt, cullRays } from '../src/npc/outfit.js';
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
});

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

  const shown = (rig, re) =>
    rig.outfitParts.filter((m) => {
      if (!re.test(m.name) || !m.isMesh) return false;
      for (let p = m; p; p = p.parent) if (!p.visible) return false;
      return true;
    });
  // A plain mesh of a piece as she stands, hit from both sides, drawing only the triangles it draws.
  const flat = (mesh) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posedPoints(mesh), 3));
    if (mesh.geometry.index) geo.setIndex(mesh.geometry.index.clone());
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
  const through = (rig, outerRe, innerRe, { angles, from, to, outside = true, within = 0.03 }) => {
    const outer = shown(rig, outerRe).map(flat);
    const inner = shown(rig, innerRe).map(flat);
    const own = flat(lib.bodyMesh(rig));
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
        for (let s = -0.26; s <= 0.26; s += 0.006) {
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
          // Where the band falls away under her bust, a point or two of a rim can be past it, as at a turned-down edge (layOnCloth):
          // most of every rim is on it.
          const hits = rim.map((q) => rayHit(placket, new THREE.Vector3(...q.rest).addScaledVector(n, 0.01).toArray(), n.clone().negate().toArray()));
          expect(hits.filter(Boolean).length, `${girl.id} ${JSON.stringify(style)}, button ${k + 1}: rim on its band`).toBeGreaterThanOrEqual(14);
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
