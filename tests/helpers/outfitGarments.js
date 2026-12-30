import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { bodyMesh } from '../../src/npc/outfit.ts';
import { posedPoints } from './clothesThrough.js';
import { dressedGirls, shown, flat, through } from './outfitCheck.js';

// A cardigan (#868), a hooped rugby shirt (#869) and dungarees (#870), on the stand-in body: both girls dressed as the game dresses them, and
// looked at with rays as she stands. Split between files that run side by side (#2008): `want` names the tests a file runs, its looks and
// layers by their place in the lists here, and a test that looks at each girl in turn by the girls it looks at.

/** The cardigan's tests named in `want`: `basics`, `looks` and `under` (by their place in the lists), `collar` (the girls). */
export function cardiganSuite(want) {
  describe('a cardigan', () => {
    let girls;
    let polo;
    let garment;
    let dress;
    beforeAll(async () => {
      ({ girls, dress } = await dressedGirls({ kind: 'cardigan' }));
      polo = await import('../../src/npc/polo.ts');
      garment = await import('../../src/npc/garmentMesh.ts');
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

    if (want.basics) it('is cut to her bust, with five big horn buttons on her left band and a buttonhole for each undone one in the right, and Jess\'s sleeves pushed up', () => {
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

    for (const [name, style] of (want.looks ?? []).map((i) => LOOKS[i])) {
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
    ].filter((_, i) => want.under?.includes(i))) {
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

    for (const id of want.collar ?? []) it(`lays the collar of what is under it out over its V, buttoned and open, over a polo, a shirt and a plaid (${id})`, () => {
      // From in front, where the collar and the cardigan's V or its bands lie within a centimetre of each other, the collar is the nearer.
      // (Round her sides the collar's stand is inside its wide neck, as it should be: seen from a little to one side at the height of her
      // Neck bone, up to 9% of the rays meet the band rising round the stand first, by up to 7 mm.)
      expect(girls.filter((g) => g.id === id), id).toHaveLength(1);
      for (const girl of girls.filter((g) => g.id === id)) {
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

    if (want.basics) it('lays every button 0.3 mm off its band, as made', () => {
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

    if (want.basics) it('draws its rib round her body and round each arm, as she stands, the same way on both girls', () => {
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

    if (want.basics) it('takes mud as the other cloth does, over its own rib', async () => {
      const { GirlMud, mudKindOfPart } = await import('../../src/effects/girlMud.ts');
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
}

/** The rugby shirt's tests named in `want`: `basics`, `collar`, and `through` (the layers over it, by their place in the list). */
export function rugbySuite(want) {
  describe('a rugby shirt', () => {
    let girls;
    let polo;
    let collar;
    let garment;
    let dress;
    beforeAll(async () => {
      ({ girls, dress } = await dressedGirls({ kind: 'rugby' }));
      polo = await import('../../src/npc/polo.ts');
      collar = await import('../../src/npc/collar.ts');
      garment = await import('../../src/npc/garmentMesh.ts');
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

    if (want.basics) it('is cut with its sleeves pushed up to mid forearm, untucked with side vents, a 14 cm placket with two buttons, and a stiffer, squarer collar', () => {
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

    if (want.basics) it('draws its hoops level round her body and round each arm as she stands, with its cuffs plain', () => {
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

    if (want.basics) it('is hooped in its two colours by its material, its collar and placket plain white', () => {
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

    if (want.basics) it('lays both buttons 0.3 mm off the placket, white rubber with grey in their holes', () => {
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

    if (want.collar) it("lays its collar out over a jumper's neck", () => {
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
    ].filter((_, i) => want.through?.includes(i))) {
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

    if (want.basics) it('takes mud as the other cloth does, over its hoops', async () => {
      const { GirlMud, mudKindOfPart } = await import('../../src/effects/girlMud.ts');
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
}

/** The dungarees' tests named in `want`: `speed`, `basics`, `looks` (the tops under them, by place), `gape`, and `through` (for each layer over them by place, the girls). */
export function dungareesSuite(want) {
  describe('dungarees', () => {
    let girls;
    let lib;
    let polo;
    let garment;
    let dress;
    beforeAll(async () => {
      ({ girls, lib, dress } = await dressedGirls({ kind: 'polo', bottoms: 'jeans', dungarees: true }));
      polo = await import('../../src/npc/polo.ts');
      garment = await import('../../src/npc/garmentMesh.ts');
    }, 120000);

    const made = (girl) => girl.rig.wardrobe.get('dungarees')?.made;

    // A jumper over dungarees no slower than over jeans (#1761): tucking and hiding against their 11,000 to 13,000 triangles took a jumper
    // put on 2.1 s and taken off 1.2 s over them on Jess, against 1.4 and 0.7 over jeans. The best of three rounds of each, on the same top,
    // turn about which goes first. Each starts from her polo and jeans: straight after a round of its own day, the dungarees met the tucks
    // and hides kept from it and put the jumper on in 60 ms, which jeans never do, as an open plaid is built again over them.
    if (want.speed) it('put a jumper on and take it off no slower than jeans do', async () => {
      const { completeStyle } = await import('../../src/npc/outfits.ts');
      const { CHARACTERS } = await import('../../src/npc/characters.ts');
      const jess = girls.find((g) => g.id === 'jess');
      const base = lib.OUTFITS[CHARACTERS.find((c) => c.id === 'jess').params.outfit];
      const best = { jeans: { on: Infinity, off: Infinity }, dungarees: { on: Infinity, off: Infinity } };
      for (let round = 0; round < 3; round++) {
        for (const day of round % 2 ? ['dungarees', 'jeans'] : ['jeans', 'dungarees']) {
          lib.restyle(jess.rig, base, completeStyle({ kind: 'polo', bottoms: 'jeans' }));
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

    if (want.basics) it('are the jeans\' legs with a bib to the middle of her chest, two 3.5 cm straps crossing behind her, clasps, buttons and pockets', async () => {
      const { DUNGAREES, JEANS } = await import('../../src/npc/shorts.ts');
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
        expect(data.bones.Neck[1] - top).toBeGreaterThan(0.085); // (10 cm until #2302: a smaller bust is fullest a little higher up her)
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
    for (const [name, style, under] of (want.looks ?? []).map((i) => LOOKS[i])) {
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

    if (want.basics) it('lay every clasp and button 0.3 mm off the cloth, as made', () => {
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

    if (want.basics) it('hang a strap let down from the back of the waistband, inside her outline from behind, skinned to her hips, its clasp on its end', () => {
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

    if (want.gape) it('gape at her left hip with its button undone, her top showing through', () => {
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

    for (const [k, [name, layers, outerRe]] of [
      ['a jumper', { jumper: '#5a4636' }, /^jumper$/],
      ['the wax jacket', { coat: '#4a4a32' }, /^coat(Placket)?$/],
    ].entries()) {
      for (const id of want.through?.[k] ?? []) it(`do not come through ${name} over them, bib or straps (${id})`, () => {
        expect(girls.filter((g) => g.id === id), id).toHaveLength(1);
        for (const girl of girls.filter((g) => g.id === id)) {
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

    if (want.basics) it('take mud and wet as the other cloth does, their metal shiny and its own colour', async () => {
      const { GirlMud, mudKindOfPart } = await import('../../src/effects/girlMud.ts');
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
}
